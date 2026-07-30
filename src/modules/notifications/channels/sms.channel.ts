import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../config/configuration';

export interface SmsPayload {
  to: string;
  body: string;
}

@Injectable()
export class SmsChannel {
  private readonly logger = new Logger(SmsChannel.name);
  private readonly client: {
    messages: {
      create: (params: {
        to: string;
        from: string;
        body: string;
      }) => Promise<{ sid: string }>;
    };
  } | null = null;
  private readonly fromNumber: string | undefined;

  constructor(private readonly configService: ConfigService) {
    const twilio = this.configService.get<AppConfig['twilio']>('twilio');
    this.fromNumber = twilio?.fromNumber;

    if (!twilio?.accountSid || !twilio.authToken || !twilio.fromNumber) {
      this.logger.warn(
        'Twilio not configured — SMS notifications will be logged only',
      );
      return;
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const Twilio = require('twilio') as (
        accountSid: string,
        authToken: string,
      ) => typeof this.client;
      this.client = Twilio(twilio.accountSid, twilio.authToken);
    } catch (error) {
      this.logger.warn(
        `Twilio init failed — SMS disabled: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      this.client = null;
    }
  }

  async send(payload: SmsPayload): Promise<void> {
    if (!this.client || !this.fromNumber) {
      this.logger.warn(
        `SMS no-op to ${payload.to}: ${payload.body.slice(0, 120)}`,
      );
      return;
    }

    const result = await this.client.messages.create({
      to: payload.to,
      from: this.fromNumber,
      body: payload.body,
    });

    this.logger.log(`SMS sent to ${payload.to} (${result.sid})`);
  }
}
