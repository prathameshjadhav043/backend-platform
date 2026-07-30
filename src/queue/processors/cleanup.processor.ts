import { Processor, WorkerHost } from '@nestjs/bullmq';
import { Logger } from '@nestjs/common';
import { Job } from 'bullmq';
import { QUEUES } from '../../common/constants/queues.constant';
import { PrismaService } from '../../database/prisma/prisma.service';

export interface CleanupJobData {
  type?: 'tokens' | 'sessions' | 'all';
}

@Processor(QUEUES.CLEANUP)
export class CleanupProcessor extends WorkerHost {
  private readonly logger = new Logger(CleanupProcessor.name);

  constructor(private readonly prisma: PrismaService) {
    super();
  }

  async process(job: Job<CleanupJobData>): Promise<{
    expiredTokens: number;
    expiredSessions: number;
    revokedInactiveSessions: number;
  }> {
    const type = job.data.type ?? 'all';
    this.logger.debug(`Running cleanup job ${job.id} (type=${type})`);

    const now = new Date();
    let expiredTokens = 0;
    let expiredSessions = 0;
    let revokedInactiveSessions = 0;

    if (type === 'tokens' || type === 'all') {
      const tokensResult = await this.prisma.token.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: now } },
            { usedAt: { not: null } },
          ],
        },
      });
      expiredTokens = tokensResult.count;

      const refreshResult = await this.prisma.refreshToken.deleteMany({
        where: {
          OR: [
            { expiresAt: { lt: now } },
            { revokedAt: { not: null } },
          ],
        },
      });
      expiredTokens += refreshResult.count;
    }

    if (type === 'sessions' || type === 'all') {
      const expired = await this.prisma.session.updateMany({
        where: {
          isActive: true,
          expiresAt: { lt: now },
        },
        data: {
          isActive: false,
          revokedAt: now,
        },
      });
      expiredSessions = expired.count;

      const revoked = await this.prisma.session.updateMany({
        where: {
          isActive: true,
          revokedAt: { not: null },
        },
        data: {
          isActive: false,
        },
      });
      revokedInactiveSessions = revoked.count;
    }

    this.logger.log(
      `Cleanup complete: tokens=${expiredTokens}, expiredSessions=${expiredSessions}, revokedSessions=${revokedInactiveSessions}`,
    );

    return {
      expiredTokens,
      expiredSessions,
      revokedInactiveSessions,
    };
  }
}
