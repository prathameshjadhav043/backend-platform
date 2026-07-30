import { Injectable, UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import { UserStatus } from '@prisma/client';
import { ExtractJwt, Strategy } from 'passport-jwt';
import type { AuthUser } from '../../../common/decorators/current-user.decorator';
import { PrismaService } from '../../../database/prisma/prisma.service';
import { RedisService } from '../../../redis/redis.service';

export interface JwtPayload {
  sub: string;
  email?: string | null;
  sessionId: string;
}

interface CachedAuthContext {
  id: string;
  email: string | null;
  roles: string[];
  permissions: string[];
  status: UserStatus;
}

const AUTH_CONTEXT_TTL_SECONDS = 300;
const AUTH_CONTEXT_KEY_PREFIX = 'auth:user:';

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
  constructor(
    configService: ConfigService,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {
    super({
      jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
      ignoreExpiration: false,
      secretOrKey: configService.getOrThrow<string>('jwt.accessSecret'),
    });
  }

  async validate(payload: JwtPayload): Promise<AuthUser> {
    if (!payload?.sub || !payload?.sessionId) {
      throw new UnauthorizedException('Invalid access token');
    }

    const session = await this.prisma.session.findUnique({
      where: { id: payload.sessionId },
      select: {
        id: true,
        userId: true,
        isActive: true,
        revokedAt: true,
        expiresAt: true,
      },
    });

    if (
      !session ||
      session.userId !== payload.sub ||
      !session.isActive ||
      session.revokedAt ||
      session.expiresAt.getTime() <= Date.now()
    ) {
      throw new UnauthorizedException('Session is invalid or expired');
    }

    const context = await this.resolveAuthContext(payload.sub);

    if (context.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User account is not active');
    }

    await this.prisma.session.update({
      where: { id: session.id },
      data: { lastActiveAt: new Date() },
    });

    return {
      id: context.id,
      email: context.email,
      roles: context.roles,
      permissions: context.permissions,
      sessionId: payload.sessionId,
    };
  }

  private async resolveAuthContext(userId: string): Promise<CachedAuthContext> {
    const cacheKey = `${AUTH_CONTEXT_KEY_PREFIX}${userId}`;
    const cached = await this.redis.getJson<CachedAuthContext>(cacheKey);
    if (cached) {
      return cached;
    }

    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: {
        id: true,
        email: true,
        status: true,
        roles: {
          include: {
            role: {
              include: {
                permissions: {
                  include: {
                    permission: {
                      select: { resource: true, action: true },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found');
    }

    const roles = user.roles.map((ur) => ur.role.name);
    const permissionSet = new Set<string>();
    for (const ur of user.roles) {
      for (const rp of ur.role.permissions) {
        permissionSet.add(`${rp.permission.resource}:${rp.permission.action}`);
      }
    }

    const context: CachedAuthContext = {
      id: user.id,
      email: user.email,
      roles,
      permissions: [...permissionSet],
      status: user.status,
    };

    await this.redis.setJson(cacheKey, context, AUTH_CONTEXT_TTL_SECONDS);
    return context;
  }
}
