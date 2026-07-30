import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { AuditAction, type Prisma } from '@prisma/client';
import { PrismaService } from '../../database/prisma/prisma.service';

export interface UpsertSettingDto {
  key: string;
  value: unknown;
  description?: string;
  isPublic?: boolean;
}

@Injectable()
export class SettingsService {
  constructor(private readonly prisma: PrismaService) {}

  async getPublicSettings() {
    return this.prisma.setting.findMany({
      where: { isPublic: true },
      orderBy: { key: 'asc' },
    });
  }

  async getAll() {
    return this.prisma.setting.findMany({
      orderBy: { key: 'asc' },
    });
  }

  async getByKey(key: string) {
    const setting = await this.prisma.setting.findUnique({ where: { key } });
    if (!setting) {
      throw new NotFoundException(`Setting "${key}" not found`);
    }
    return setting;
  }

  async upsert(dto: UpsertSettingDto, actorId?: string) {
    const setting = await this.prisma.setting.upsert({
      where: { key: dto.key },
      create: {
        key: dto.key,
        value: dto.value as Prisma.InputJsonValue,
        description: dto.description,
        isPublic: dto.isPublic ?? false,
      },
      update: {
        value: dto.value as Prisma.InputJsonValue,
        description: dto.description,
        ...(dto.isPublic !== undefined ? { isPublic: dto.isPublic } : {}),
      },
    });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: AuditAction.SETTINGS_UPDATE,
        resource: 'settings',
        resourceId: setting.id,
        metadata: { key: dto.key },
      },
    });

    return setting;
  }

  async remove(key: string, actorId?: string) {
    const setting = await this.getByKey(key);

    await this.prisma.setting.delete({ where: { key } });

    await this.prisma.auditLog.create({
      data: {
        actorId,
        action: AuditAction.DELETE,
        resource: 'settings',
        resourceId: setting.id,
        metadata: { key },
      },
    });

    return { deleted: true, key };
  }
}
