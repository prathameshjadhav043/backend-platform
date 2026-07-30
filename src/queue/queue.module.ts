import { Module } from '@nestjs/common';
import { BullModule } from '@nestjs/bullmq';
import { ConfigService } from '@nestjs/config';
import { ALL_QUEUES } from '../common/constants/queues.constant';
import type { AppConfig } from '../config/configuration';
import { MailModule } from '../mail/mail.module';
import { CleanupProcessor } from './processors/cleanup.processor';
import { EmailProcessor } from './processors/email.processor';

@Module({
  imports: [
    MailModule,
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (configService: ConfigService) => {
        const redis = configService.get<AppConfig['redis']>('redis');

        if (!redis) {
          // Soft-fail: Bull still needs a connection object; callers should
          // ensure Redis is configured in production.
          return {
            connection: {
              host: 'localhost',
              port: 6379,
              maxRetriesPerRequest: null,
            },
          };
        }

        if (redis.url) {
          return {
            connection: {
              url: redis.url,
              db: redis.db,
              password: redis.password,
              maxRetriesPerRequest: null,
            },
          };
        }

        return {
          connection: {
            host: redis.host,
            port: redis.port,
            password: redis.password,
            db: redis.db,
            maxRetriesPerRequest: null,
          },
        };
      },
    }),
    BullModule.registerQueue(
      ...ALL_QUEUES.map((name) => ({ name })),
    ),
  ],
  providers: [EmailProcessor, CleanupProcessor],
  exports: [BullModule],
})
export class QueueModule {}
