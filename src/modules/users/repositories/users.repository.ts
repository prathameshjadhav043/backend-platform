import { Injectable } from '@nestjs/common';
import { UserStatus, type Prisma } from '@prisma/client';
import { PrismaService } from '../../../database/prisma/prisma.service';
import type { UpdatePreferencesDto } from '../dto/update-preferences.dto';
import type { UpdatePrivacyDto } from '../dto/update-privacy.dto';
import type { UpdateProfileDto } from '../dto/update-profile.dto';

export const USER_PROFILE_INCLUDE = {
  profile: true,
  preferences: true,
  privacySettings: true,
  roles: {
    include: {
      role: {
        select: { id: true, name: true },
      },
    },
  },
} satisfies Prisma.UserInclude;

@Injectable()
export class UsersRepository {
  constructor(private readonly prisma: PrismaService) {}

  findById(id: string) {
    return this.prisma.user.findUnique({
      where: { id },
      include: USER_PROFILE_INCLUDE,
    });
  }

  findByEmail(email: string) {
    return this.prisma.user.findUnique({
      where: { email: email.toLowerCase().trim() },
      include: USER_PROFILE_INCLUDE,
    });
  }

  findByPhone(phone: string) {
    return this.prisma.user.findUnique({
      where: { phone },
      include: USER_PROFILE_INCLUDE,
    });
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    return this.prisma.profile.upsert({
      where: { userId },
      create: {
        userId,
        ...dto,
      },
      update: {
        ...dto,
      },
    });
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    return this.prisma.userPreference.upsert({
      where: { userId },
      create: {
        userId,
        ...dto,
      },
      update: {
        ...dto,
      },
    });
  }

  async updatePrivacy(userId: string, dto: UpdatePrivacyDto) {
    return this.prisma.privacySetting.upsert({
      where: { userId },
      create: {
        userId,
        ...dto,
      },
      update: {
        ...dto,
      },
    });
  }

  async setAvatarUrl(userId: string, avatarUrl: string) {
    return this.prisma.profile.upsert({
      where: { userId },
      create: {
        userId,
        avatarUrl,
      },
      update: {
        avatarUrl,
      },
    });
  }

  async softDelete(userId: string) {
    const now = new Date();

    return this.prisma.$transaction(async (tx) => {
      await tx.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: now },
      });

      await tx.session.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false, revokedAt: now },
      });

      return tx.user.update({
        where: { id: userId },
        data: {
          status: UserStatus.DELETED,
          deletedAt: now,
        },
        include: USER_PROFILE_INCLUDE,
      });
    });
  }
}
