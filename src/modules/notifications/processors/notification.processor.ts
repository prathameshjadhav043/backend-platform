import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUES } from '../../../common/constants/queues.constant';
import {
  NotificationsService,
  type NotificationJobData,
} from '../notifications.service';

@Processor(QUEUES.NOTIFICATIONS)
export class NotificationProcessor extends WorkerHost {
  private readonly logger = new Logger(NotificationProcessor.name);

  constructor(private readonly notificationsService: NotificationsService) {
    super();
  }

  async process(job: Job<NotificationJobData>): Promise<void> {
    this.logger.debug(
      `Processing notification job ${job.id} for ${job.data.notificationId}`,
    );
    await this.notificationsService.deliver(job.data.notificationId);
  }
}
