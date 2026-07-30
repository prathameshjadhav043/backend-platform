import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUES } from '../../common/constants/queues.constant';
import { MailService } from '../../mail/mail.service';

export interface EmailJobData {
  to: string | string[];
  subject: string;
  html?: string;
  text?: string;
  from?: string;
}

@Processor(QUEUES.EMAIL)
export class EmailProcessor extends WorkerHost {
  private readonly logger = new Logger(EmailProcessor.name);

  constructor(private readonly mailService: MailService) {
    super();
  }

  async process(job: Job<EmailJobData>): Promise<void> {
    const to = Array.isArray(job.data.to)
      ? job.data.to.join(', ')
      : job.data.to;
    this.logger.debug(`Processing email job ${String(job.id)} → ${to}`);
    await this.mailService.sendMail({
      to: job.data.to,
      subject: job.data.subject,
      html: job.data.html,
      text: job.data.text,
      from: job.data.from,
    });
  }
}
