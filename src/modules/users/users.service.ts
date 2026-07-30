import {
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { UserStatus } from '@prisma/client';
import { RedisService } from '../../redis/redis.service';
import type { UpdatePreferencesDto } from './dto/update-preferences.dto';
import type { UpdatePrivacyDto } from './dto/update-privacy.dto';
import type { UpdateProfileDto } from './dto/update-profile.dto';
import { UsersRepository } from './repositories/users.repository';

const AUTH_CONTEXT_KEY_PREFIX = 'auth:user:';

@Injectable()
export class UsersService {
  constructor(
    private readonly usersRepository: UsersRepository,
    private readonly redis: RedisService,
  ) {}

  async getProfile(userId: string) {
    const user = await this.usersRepository.findById(userId);
    if (!user || user.status === UserStatus.DELETED) {
      throw new NotFoundException('User not found');
    }

    return this.toPublicUser(user);
  }

  async updateProfile(userId: string, dto: UpdateProfileDto) {
    await this.ensureActiveUser(userId);
    await this.usersRepository.updateProfile(userId, dto);
    return this.getProfile(userId);
  }

  async deleteAccount(userId: string) {
    await this.ensureActiveUser(userId);
    await this.usersRepository.softDelete(userId);
    await this.redis.del(`${AUTH_CONTEXT_KEY_PREFIX}${userId}`);
    return { success: true, message: 'Account deleted successfully' };
  }

  async updatePreferences(userId: string, dto: UpdatePreferencesDto) {
    await this.ensureActiveUser(userId);
    const preferences = await this.usersRepository.updatePreferences(
      userId,
      dto,
    );
    return preferences;
  }

  async updatePrivacy(userId: string, dto: UpdatePrivacyDto) {
    await this.ensureActiveUser(userId);
    const privacy = await this.usersRepository.updatePrivacy(userId, dto);
    return privacy;
  }

  async setAvatarUrl(userId: string, avatarUrl: string) {
    await this.ensureActiveUser(userId);
    return this.usersRepository.setAvatarUrl(userId, avatarUrl);
  }

  private async ensureActiveUser(userId: string) {
    const user = await this.usersRepository.findById(userId);
    if (!user || user.status === UserStatus.DELETED) {
      throw new NotFoundException('User not found');
    }
    return user;
  }

  private toPublicUser(
    user: NonNullable<Awaited<ReturnType<UsersRepository['findById']>>>,
  ) {
    const { passwordHash: _passwordHash, roles, ...rest } = user;

    return {
      ...rest,
      roles: roles.map((r) => r.role.name),
    };
  }
}
