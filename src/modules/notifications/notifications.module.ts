import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { QUEUES } from '../../common/constants/queues.constant';
import { MailModule } from '../../mail/mail.module';
import { QueueModule } from '../../queue/queue.module';
import { ApnsChannel } from './channels/apns.channel';
import { EmailChannel } from './channels/email.channel';
import { FcmChannel } from './channels/fcm.channel';
import { InAppChannel } from './channels/in-app.channel';
import { SmsChannel } from './channels/sms.channel';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { NotificationProcessor } from './processors/notification.processor';

@Module({
  imports: [
    MailModule,
    QueueModule,
    BullModule.registerQueue({
      name: QUEUES.NOTIFICATIONS,
    }),
  ],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationProcessor,
    FcmChannel,
    ApnsChannel,
    EmailChannel,
    SmsChannel,
    InAppChannel,
  ],
  exports: [NotificationsService],
})
export class NotificationsModule {}
