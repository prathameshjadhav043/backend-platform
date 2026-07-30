import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { InjectQueue } from '@nestjs/bullmq';
import {
  NotificationChannel,
  NotificationScheduleType,
  NotificationStatus,
  type Device,
  type Notification,
  type Prisma,
  type User,
} from '@prisma/client';
import { Queue } from 'bullmq';
import { QUEUES } from '../../common/constants/queues.constant';
import type { PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  buildPaginatedResult,
  buildPrismaPagination,
} from '../../common/utils/pagination.util';
import { PrismaService } from '../../database/prisma/prisma.service';
import { ApnsChannel } from './channels/apns.channel';
import { EmailChannel } from './channels/email.channel';
import { FcmChannel } from './channels/fcm.channel';
import { InAppChannel } from './channels/in-app.channel';
import { SmsChannel } from './channels/sms.channel';
import { CreateNotificationDto } from './dto/create-notification.dto';

export interface NotificationJobData {
  notificationId: string;
}

type NotificationWithUser = Notification & {
  user:
    | (User & {
        devices: Device[];
      })
    | null;
};

@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    @InjectQueue(QUEUES.NOTIFICATIONS)
    private readonly notificationsQueue: Queue<NotificationJobData>,
    private readonly fcmChannel: FcmChannel,
    private readonly apnsChannel: ApnsChannel,
    private readonly emailChannel: EmailChannel,
    private readonly smsChannel: SmsChannel,
    private readonly inAppChannel: InAppChannel,
  ) {}

  async create(dto: CreateNotificationDto) {
    this.validateSchedule(dto);

    const notification = await this.prisma.notification.create({
      data: {
        userId: dto.userId,
        title: dto.title,
        body: dto.body,
        channel: dto.channel,
        scheduleType: dto.scheduleType,
        scheduledAt: dto.scheduledAt ? new Date(dto.scheduledAt) : null,
        cronExpr: dto.cronExpr,
        data: (dto.data ?? undefined) as Prisma.InputJsonValue | undefined,
        status: NotificationStatus.PENDING,
      },
    });

    if (dto.scheduleType === NotificationScheduleType.IMMEDIATE) {
      return this.enqueue(notification.id);
    }

    if (dto.scheduleType === NotificationScheduleType.DELAYED) {
      return this.scheduleDelayed(notification.id, new Date(dto.scheduledAt!));
    }

    return this.prisma.notification.update({
      where: { id: notification.id },
      data: { status: NotificationStatus.QUEUED },
    });
  }

  async enqueue(notificationId: string) {
    await this.notificationsQueue.add(
      'send',
      { notificationId },
      { removeOnComplete: 100, removeOnFail: 50 },
    );

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { status: NotificationStatus.QUEUED },
    });
  }

  async scheduleDelayed(notificationId: string, scheduledAt: Date) {
    const delay = Math.max(0, scheduledAt.getTime() - Date.now());

    await this.notificationsQueue.add(
      'send',
      { notificationId },
      {
        delay,
        removeOnComplete: 100,
        removeOnFail: 50,
      },
    );

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: {
        status: NotificationStatus.QUEUED,
        scheduledAt,
      },
    });
  }

  async listForUser(userId: string, query: PaginationQueryDto = {}) {
    const pagination = buildPrismaPagination(query);
    const where = { userId };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.notification.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: pagination.orderBy,
      }),
      this.prisma.notification.count({ where }),
    ]);

    return buildPaginatedResult(
      items,
      total,
      pagination.page,
      pagination.limit,
    );
  }

  async markRead(notificationId: string, userId: string) {
    const notification = await this.prisma.notification.findFirst({
      where: { id: notificationId, userId },
    });

    if (!notification) {
      throw new NotFoundException('Notification not found');
    }

    return this.prisma.notification.update({
      where: { id: notificationId },
      data: { readAt: new Date() },
    });
  }

  async deliver(notificationId: string): Promise<void> {
    const notification = (await this.prisma.notification.findUnique({
      where: { id: notificationId },
      include: {
        user: {
          include: {
            devices: true,
          },
        },
      },
    })) as NotificationWithUser | null;

    if (!notification) {
      this.logger.warn(`Notification ${notificationId} not found`);
      return;
    }

    if (
      notification.status === NotificationStatus.SENT ||
      notification.status === NotificationStatus.CANCELLED
    ) {
      return;
    }

    try {
      await this.dispatch(notification);

      await this.prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.SENT,
          sentAt: new Date(),
          error: null,
        },
      });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.logger.error(
        `Failed to deliver notification ${notificationId}: ${message}`,
      );

      await this.prisma.notification.update({
        where: { id: notificationId },
        data: {
          status: NotificationStatus.FAILED,
          error: message.slice(0, 1000),
        },
      });
    }
  }

  private async dispatch(notification: NotificationWithUser): Promise<void> {
    const data = this.toStringRecord(notification.data);
    const devices = notification.user?.devices ?? [];

    switch (notification.channel) {
      case NotificationChannel.PUSH_FCM: {
        const tokens = devices
          .filter(
            (d) =>
              Boolean(d.pushToken) &&
              (d.pushProvider === 'fcm' || d.platform === 'android'),
          )
          .map((d) => d.pushToken as string);
        await this.fcmChannel.send({
          title: notification.title,
          body: notification.body,
          data,
          tokens,
        });
        break;
      }
      case NotificationChannel.PUSH_APNS: {
        const tokens = devices
          .filter(
            (d) =>
              Boolean(d.pushToken) &&
              (d.pushProvider === 'apns' || d.platform === 'ios'),
          )
          .map((d) => d.pushToken as string);
        await this.apnsChannel.send({
          title: notification.title,
          body: notification.body,
          data,
          tokens,
        });
        break;
      }
      case NotificationChannel.EMAIL: {
        const email = notification.user?.email;
        if (!email) {
          throw new BadRequestException('User has no email for EMAIL channel');
        }
        await this.emailChannel.send({
          to: email,
          title: notification.title,
          body: notification.body,
          data: (notification.data as Record<string, unknown>) ?? undefined,
        });
        break;
      }
      case NotificationChannel.SMS: {
        const phone = notification.user?.phone;
        if (!phone) {
          throw new BadRequestException('User has no phone for SMS channel');
        }
        await this.smsChannel.send({
          to: phone,
          body: `${notification.title}: ${notification.body}`,
        });
        break;
      }
      case NotificationChannel.IN_APP: {
        if (!notification.userId) {
          throw new BadRequestException('userId required for IN_APP channel');
        }
        await this.inAppChannel.send({
          userId: notification.userId,
          title: notification.title,
          body: notification.body,
          data: notification.data as Prisma.InputJsonValue | undefined,
          notificationId: notification.id,
        });
        break;
      }
      default:
        throw new BadRequestException(
          `Unsupported channel: ${String(notification.channel)}`,
        );
    }
  }

  private validateSchedule(dto: CreateNotificationDto): void {
    if (
      dto.scheduleType === NotificationScheduleType.DELAYED &&
      !dto.scheduledAt
    ) {
      throw new BadRequestException(
        'scheduledAt is required for DELAYED notifications',
      );
    }

    if (
      dto.scheduleType === NotificationScheduleType.RECURRING &&
      !dto.cronExpr
    ) {
      throw new BadRequestException(
        'cronExpr is required for RECURRING notifications',
      );
    }
  }

  private toStringRecord(
    data: Prisma.JsonValue | null,
  ): Record<string, string> | undefined {
    if (!data || typeof data !== 'object' || Array.isArray(data)) {
      return undefined;
    }

    const result: Record<string, string> = {};
    for (const [key, value] of Object.entries(data)) {
      if (value === null || value === undefined) continue;
      result[key] =
        typeof value === 'string' ? value : JSON.stringify(value);
    }
    return result;
  }
}
