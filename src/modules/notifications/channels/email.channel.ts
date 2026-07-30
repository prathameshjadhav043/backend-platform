import { Injectable, Logger } from '@nestjs/common';
import { MailService } from '../../../mail/mail.service';

export interface EmailNotificationPayload {
  to: string;
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

@Injectable()
export class EmailChannel {
  private readonly logger = new Logger(EmailChannel.name);

  constructor(private readonly mailService: MailService) {}

  async send(payload: EmailNotificationPayload): Promise<void> {
    try {
      await this.mailService.sendMail({
        to: payload.to,
        subject: payload.title,
        text: payload.body,
        html: `<p>${payload.body}</p>`,
      });
    } catch (error) {
      this.logger.warn(
        `Email channel failed for ${payload.to}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      throw error;
    }
  }
}
