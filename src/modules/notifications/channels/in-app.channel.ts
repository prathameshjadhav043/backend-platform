import { Injectable, Logger } from '@nestjs/common';
import {
  NotificationChannel,
  NotificationStatus,
  type Prisma,
} from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';

export interface InAppPayload {
  userId: string;
  title: string;
  body: string;
  data?: Prisma.InputJsonValue;
  notificationId?: string;
}

@Injectable()
export class InAppChannel {
  private readonly logger = new Logger(InAppChannel.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Persist-only channel. If a notification row already exists, mark it SENT;
   * otherwise create a new IN_APP notification record.
   */
  async send(payload: InAppPayload): Promise<{ id: string }> {
    if (payload.notificationId) {
      const updated = await this.prisma.notification.update({
        where: { id: payload.notificationId },
        data: {
          status: NotificationStatus.SENT,
          sentAt: new Date(),
        },
      });
      return { id: updated.id };
    }

    const created = await this.prisma.notification.create({
      data: {
        userId: payload.userId,
        title: payload.title,
        body: payload.body,
        channel: NotificationChannel.IN_APP,
        status: NotificationStatus.SENT,
        sentAt: new Date(),
        data: payload.data,
      },
    });

    this.logger.debug(`In-app notification persisted: ${created.id}`);
    return { id: created.id };
  }
}
