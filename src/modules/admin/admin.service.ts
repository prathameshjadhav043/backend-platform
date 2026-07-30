import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  AuditAction,
  UserStatus,
  type Prisma,
} from '@prisma/client';
import type { PaginationQueryDto } from '../../common/dto/pagination.dto';
import {
  buildPaginatedResult,
  buildPrismaPagination,
} from '../../common/utils/pagination.util';
import { PrismaService } from '../../database/prisma/prisma.service';
import { AssignRoleDto } from './dto/assign-role.dto';
import { BanUserDto } from './dto/ban-user.dto';
import { SearchUsersDto } from './dto/search-users.dto';
import { SuspendUserDto } from './dto/suspend-user.dto';

@Injectable()
export class AdminService {
  constructor(private readonly prisma: PrismaService) {}

  async getDashboardStats() {
    const [
      totalUsers,
      activeUsers,
      bannedUsers,
      suspendedUsers,
      totalUploads,
      totalNotifications,
      pendingNotifications,
    ] = await this.prisma.$transaction([
      this.prisma.user.count({ where: { deletedAt: null } }),
      this.prisma.user.count({
        where: { status: UserStatus.ACTIVE, deletedAt: null },
      }),
      this.prisma.user.count({ where: { status: UserStatus.BANNED } }),
      this.prisma.user.count({ where: { status: UserStatus.SUSPENDED } }),
      this.prisma.upload.count({
        where: { deletedAt: null, status: { not: 'DELETED' } },
      }),
      this.prisma.notification.count(),
      this.prisma.notification.count({
        where: { status: { in: ['PENDING', 'QUEUED'] } },
      }),
    ]);

    return {
      users: {
        total: totalUsers,
        active: activeUsers,
        banned: bannedUsers,
        suspended: suspendedUsers,
      },
      uploads: { total: totalUploads },
      notifications: {
        total: totalNotifications,
        pending: pendingNotifications,
      },
    };
  }

  async searchUsers(query: SearchUsersDto) {
    const pagination = buildPrismaPagination(query);

    const where: Prisma.UserWhereInput = {
      deletedAt: null,
      ...(query.status ? { status: query.status } : {}),
      ...(query.role
        ? { roles: { some: { role: { name: query.role } } } }
        : {}),
      ...(query.search
        ? {
            OR: [
              { email: { contains: query.search, mode: 'insensitive' } },
              { phone: { contains: query.search, mode: 'insensitive' } },
              {
                profile: {
                  displayName: {
                    contains: query.search,
                    mode: 'insensitive',
                  },
                },
              },
            ],
          }
        : {}),
    };

    const [items, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: pagination.orderBy,
        include: {
          profile: true,
          roles: { include: { role: true } },
        },
      }),
      this.prisma.user.count({ where }),
    ]);

    return buildPaginatedResult(
      items,
      total,
      pagination.page,
      pagination.limit,
    );
  }

  async banUser(userId: string, dto: BanUserDto, actorId?: string) {
    const user = await this.findUserOrThrow(userId);

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        status: UserStatus.BANNED,
        bannedAt: new Date(),
        bannedReason: dto.reason,
        suspendedAt: null,
        suspendedUntil: null,
        suspendedReason: null,
      },
    });

    await this.writeAudit({
      actorId,
      subjectId: userId,
      action: AuditAction.BAN,
      resource: 'users',
      resourceId: userId,
      metadata: { reason: dto.reason },
    });

    return updated;
  }

  async suspendUser(userId: string, dto: SuspendUserDto, actorId?: string) {
    const user = await this.findUserOrThrow(userId);

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        status: UserStatus.SUSPENDED,
        suspendedAt: new Date(),
        suspendedUntil: dto.until ? new Date(dto.until) : null,
        suspendedReason: dto.reason,
      },
    });

    await this.writeAudit({
      actorId,
      subjectId: userId,
      action: AuditAction.SUSPEND,
      resource: 'users',
      resourceId: userId,
      metadata: { reason: dto.reason, until: dto.until ?? null },
    });

    return updated;
  }

  async restoreUser(userId: string, actorId?: string) {
    const user = await this.findUserOrThrow(userId);

    const updated = await this.prisma.user.update({
      where: { id: user.id },
      data: {
        status: UserStatus.ACTIVE,
        bannedAt: null,
        bannedReason: null,
        suspendedAt: null,
        suspendedUntil: null,
        suspendedReason: null,
      },
    });

    await this.writeAudit({
      actorId,
      subjectId: userId,
      action: AuditAction.RESTORE,
      resource: 'users',
      resourceId: userId,
    });

    return updated;
  }

  async assignRoles(userId: string, dto: AssignRoleDto, actorId?: string) {
    await this.findUserOrThrow(userId);

    const roles = await this.prisma.role.findMany({
      where: { name: { in: dto.roles } },
    });

    if (roles.length !== dto.roles.length) {
      const found = new Set(roles.map((r) => r.name));
      const missing = dto.roles.filter((name) => !found.has(name));
      throw new BadRequestException(`Unknown roles: ${missing.join(', ')}`);
    }

    await this.prisma.$transaction([
      this.prisma.userRole.deleteMany({ where: { userId } }),
      this.prisma.userRole.createMany({
        data: roles.map((role) => ({
          userId,
          roleId: role.id,
          assignedBy: actorId,
        })),
      }),
    ]);

    await this.writeAudit({
      actorId,
      subjectId: userId,
      action: AuditAction.ROLE_CHANGE,
      resource: 'users',
      resourceId: userId,
      metadata: { roles: dto.roles },
    });

    return this.prisma.user.findUnique({
      where: { id: userId },
      include: {
        roles: { include: { role: true } },
      },
    });
  }

  async listAuditLogs(query: PaginationQueryDto = {}) {
    const pagination = buildPrismaPagination(query);
    const where: Prisma.AuditLogWhereInput = query.search
      ? {
          OR: [
            { resource: { contains: query.search, mode: 'insensitive' } },
            { resourceId: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await this.prisma.$transaction([
      this.prisma.auditLog.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: pagination.orderBy,
        include: {
          actor: {
            select: { id: true, email: true },
          },
          subject: {
            select: { id: true, email: true },
          },
        },
      }),
      this.prisma.auditLog.count({ where }),
    ]);

    return buildPaginatedResult(
      items,
      total,
      pagination.page,
      pagination.limit,
    );
  }

  async listAppLogs(query: PaginationQueryDto = {}) {
    const pagination = buildPrismaPagination(query);
    const where: Prisma.AppLogWhereInput = query.search
      ? {
          OR: [
            { message: { contains: query.search, mode: 'insensitive' } },
            { context: { contains: query.search, mode: 'insensitive' } },
            { level: { contains: query.search, mode: 'insensitive' } },
          ],
        }
      : {};

    const [items, total] = await this.prisma.$transaction([
      this.prisma.appLog.findMany({
        where,
        skip: pagination.skip,
        take: pagination.take,
        orderBy: pagination.orderBy,
      }),
      this.prisma.appLog.count({ where }),
    ]);

    return buildPaginatedResult(
      items,
      total,
      pagination.page,
      pagination.limit,
    );
  }

  private async findUserOrThrow(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private async writeAudit(params: {
    actorId?: string;
    subjectId?: string;
    action: AuditAction;
    resource: string;
    resourceId?: string;
    metadata?: Prisma.InputJsonValue;
  }) {
    await this.prisma.auditLog.create({
      data: {
        actorId: params.actorId,
        subjectId: params.subjectId,
        action: params.action,
        resource: params.resource,
        resourceId: params.resourceId,
        metadata: params.metadata,
      },
    });
  }
}
