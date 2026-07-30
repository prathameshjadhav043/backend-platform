import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma/prisma.service';

@Injectable()
export class AnalyticsService {
  constructor(private readonly prisma: PrismaService) {}

  async overview(days = 30) {
    const since = this.daysAgo(days);

    const [
      newUsers,
      uploadsCreated,
      notificationsSent,
      activeSessions,
      usersByStatus,
      uploadsByType,
      notificationsByChannel,
    ] = await Promise.all([
      this.prisma.user.count({
        where: { createdAt: { gte: since }, deletedAt: null },
      }),
      this.prisma.upload.count({
        where: { createdAt: { gte: since }, deletedAt: null },
      }),
      this.prisma.notification.count({
        where: { sentAt: { gte: since }, status: 'SENT' },
      }),
      this.prisma.session.count({
        where: { isActive: true, lastActiveAt: { gte: since } },
      }),
      this.prisma.user.groupBy({
        by: ['status'],
        _count: { _all: true },
        where: { deletedAt: null },
      }),
      this.prisma.upload.groupBy({
        by: ['type'],
        _count: { _all: true },
        where: { deletedAt: null, status: { not: 'DELETED' } },
      }),
      this.prisma.notification.groupBy({
        by: ['channel'],
        _count: { _all: true },
        where: { createdAt: { gte: since } },
      }),
    ]);

    return {
      periodDays: days,
      since: since.toISOString(),
      totals: {
        newUsers,
        uploadsCreated,
        notificationsSent,
        activeSessions,
      },
      usersByStatus: usersByStatus.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
      uploadsByType: uploadsByType.map((row) => ({
        type: row.type,
        count: row._count._all,
      })),
      notificationsByChannel: notificationsByChannel.map((row) => ({
        channel: row.channel,
        count: row._count._all,
      })),
    };
  }

  async userGrowth(days = 30) {
    const since = this.daysAgo(days);
    const users = await this.prisma.user.findMany({
      where: { createdAt: { gte: since }, deletedAt: null },
      select: { createdAt: true },
      orderBy: { createdAt: 'asc' },
    });

    const buckets = new Map<string, number>();
    for (const user of users) {
      const day = user.createdAt.toISOString().slice(0, 10);
      buckets.set(day, (buckets.get(day) ?? 0) + 1);
    }

    return {
      periodDays: days,
      series: Array.from(buckets.entries()).map(([date, count]) => ({
        date,
        count,
      })),
    };
  }

  async uploadStats(days = 30) {
    const since = this.daysAgo(days);
    const [total, byStatus, byType] = await Promise.all([
      this.prisma.upload.count({
        where: { createdAt: { gte: since }, deletedAt: null },
      }),
      this.prisma.upload.groupBy({
        by: ['status'],
        _count: { _all: true },
        where: { createdAt: { gte: since } },
      }),
      this.prisma.upload.groupBy({
        by: ['type'],
        _count: { _all: true },
        _sum: { size: true },
        where: { createdAt: { gte: since }, deletedAt: null },
      }),
    ]);

    return {
      periodDays: days,
      total,
      byStatus: byStatus.map((row) => ({
        status: row.status,
        count: row._count._all,
      })),
      byType: byType.map((row) => ({
        type: row.type,
        count: row._count._all,
        totalSizeBytes: Number(row._sum.size ?? 0n),
      })),
    };
  }

  private daysAgo(days: number): Date {
    const safeDays =
      Number.isFinite(days) && days > 0 ? Math.min(days, 365) : 30;
    const date = new Date();
    date.setUTCDate(date.getUTCDate() - safeDays);
    return date;
  }
}
