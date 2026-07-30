import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import * as nodemailer from 'nodemailer';
import type { Transporter } from 'nodemailer';
import type { AppConfig } from '../config/configuration';

interface SendMailOptions {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  from?: string;
}

@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly transporter: Transporter;
  private readonly defaultFrom: string;

  constructor(private readonly configService: ConfigService) {
    const mail = this.configService.get<AppConfig['mail']>('mail');

    if (!mail) {
      throw new Error('Mail configuration is missing');
    }

    this.defaultFrom = mail.from;
    this.transporter = nodemailer.createTransport({
      host: mail.host,
      port: mail.port,
      secure: mail.port === 465,
      auth:
        mail.user && mail.password
          ? {
              user: mail.user,
              pass: mail.password,
            }
          : undefined,
    });
  }

  async sendMail(options: SendMailOptions): Promise<{ messageId?: string }> {
    const info = (await this.transporter.sendMail({
      from: options.from ?? this.defaultFrom,
      to: options.to,
      subject: options.subject,
      html: options.html,
      text: options.text,
    })) as { messageId?: string };

    this.logger.log(
      `Email sent to ${Array.isArray(options.to) ? options.to.join(', ') : options.to} (${info.messageId ?? 'no-id'})`,
    );

    return { messageId: info.messageId };
  }
}
