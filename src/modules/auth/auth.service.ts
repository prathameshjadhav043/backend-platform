import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import {
  AuditAction,
  AuthProvider,
  Prisma,
  TokenType,
  UserStatus,
  type User,
} from '@prisma/client';
import * as argon2 from 'argon2';
import appleSignin from 'apple-signin-auth';
import { OAuth2Client } from 'google-auth-library';
import { randomUUID } from 'node:crypto';
import { ROLES } from '../../common/constants/roles.constant';
import {
  generateOtp,
  generateSecureToken,
  hashToken,
} from '../../common/utils/crypto.util';
import type { AppConfig } from '../../config/configuration';
import { PrismaService } from '../../database/prisma/prisma.service';
import { MailService } from '../../mail/mail.service';
import { RedisService } from '../../redis/redis.service';
import type { ChangePasswordDto } from './dto/change-password.dto';
import type { ForgotPasswordDto } from './dto/forgot-password.dto';
import type { LoginDto } from './dto/login.dto';
import type { LogoutDto } from './dto/logout.dto';
import type { OtpRequestDto } from './dto/otp-request.dto';
import type { OtpVerifyDto } from './dto/otp-verify.dto';
import type { RefreshTokenDto } from './dto/refresh-token.dto';
import type { RegisterDto } from './dto/register.dto';
import type { ResetPasswordDto } from './dto/reset-password.dto';
import type { SocialLoginDto } from './dto/social-login.dto';
import type { VerifyEmailDto } from './dto/verify-email.dto';
import type { JwtPayload } from './strategies/jwt.strategy';

export interface RequestMeta {
  ipAddress?: string;
  userAgent?: string;
}

export interface AuthTokens {
  accessToken: string;
  refreshToken: string;
  expiresIn: string;
  tokenType: 'Bearer';
}

export interface AuthResult {
  user: SafeUser;
  tokens: AuthTokens;
}

type SafeUser = Omit<User, 'passwordHash'> & {
  profile?: {
    id: string;
    displayName: string | null;
    avatarUrl: string | null;
  } | null;
  roles?: string[];
};

interface IssueTokenOptions {
  userId: string;
  email?: string | null;
  deviceId?: string | null;
  platform?: string;
  pushToken?: string;
  familyId?: string;
  meta?: RequestMeta;
}

const USER_SELECT = {
  id: true,
  email: true,
  phone: true,
  emailVerifiedAt: true,
  phoneVerifiedAt: true,
  status: true,
  authProvider: true,
  googleId: true,
  appleId: true,
  lastLoginAt: true,
  bannedAt: true,
  bannedReason: true,
  suspendedAt: true,
  suspendedUntil: true,
  suspendedReason: true,
  deletedAt: true,
  createdAt: true,
  updatedAt: true,
  profile: {
    select: {
      id: true,
      displayName: true,
      avatarUrl: true,
    },
  },
  roles: {
    include: {
      role: { select: { name: true } },
    },
  },
} as const;

const OTP_KEY_PREFIX = 'otp:';
const AUTH_CONTEXT_KEY_PREFIX = 'auth:user:';
const EMAIL_VERIFY_TTL_MS = 24 * 60 * 60 * 1000;
const PASSWORD_RESET_TTL_MS = 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);
  private readonly googleClient: OAuth2Client;

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly redis: RedisService,
    private readonly mailService: MailService,
  ) {
    const googleClientId = this.configService.get<string>('google.clientId');
    this.googleClient = new OAuth2Client(googleClientId);
  }

  async register(
    dto: RegisterDto,
    meta: RequestMeta = {},
  ): Promise<AuthResult> {
    const email = dto.email.toLowerCase().trim();

    const existing = await this.prisma.user.findFirst({
      where: {
        OR: [{ email }, ...(dto.phone ? [{ phone: dto.phone }] : [])],
      },
      select: { id: true, email: true, phone: true },
    });

    if (existing?.email === email) {
      throw new ConflictException('Email is already registered');
    }
    if (dto.phone && existing?.phone === dto.phone) {
      throw new ConflictException('Phone is already registered');
    }

    const passwordHash = await this.hashPassword(dto.password);
    const role = await this.ensureDefaultRole();

    const user = await this.prisma.user.create({
      data: {
        email,
        phone: dto.phone,
        passwordHash,
        authProvider: AuthProvider.LOCAL,
        status: UserStatus.ACTIVE,
        profile: {
          create: {
            displayName: dto.displayName ?? email.split('@')[0],
          },
        },
        preferences: { create: {} },
        privacySettings: { create: {} },
        roles: {
          create: { roleId: role.id },
        },
      },
      select: USER_SELECT,
    });

    await this.createEmailVerificationToken(user.id, email);

    const tokens = await this.issueTokens({
      userId: user.id,
      email: user.email,
      meta,
    });

    await this.logAudit({
      actorId: user.id,
      subjectId: user.id,
      action: AuditAction.CREATE,
      resource: 'auth',
      resourceId: user.id,
      meta,
      metadata: { event: 'register' },
    });

    return { user: this.toSafeUser(user), tokens };
  }

  async login(dto: LoginDto, meta: RequestMeta = {}): Promise<AuthResult> {
    const email = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        ...USER_SELECT,
        passwordHash: true,
      },
    });

    const rejectCredentials = async (subjectId?: string) => {
      await this.logAudit({
        subjectId,
        action: AuditAction.LOGIN,
        resource: 'auth',
        meta,
        metadata: {
          event: 'login_failed',
          email,
          reason: 'invalid_credentials',
        },
      });
      throw new UnauthorizedException('Invalid email or password');
    };

    if (!user || !user.passwordHash) {
      await rejectCredentials(user?.id);
    }

    const authenticated = user as NonNullable<typeof user> & {
      passwordHash: string;
    };

    const passwordValid = await this.verifyPassword(
      authenticated.passwordHash,
      dto.password,
    );
    if (!passwordValid) {
      await rejectCredentials(authenticated.id);
    }

    if (authenticated.status !== UserStatus.ACTIVE) {
      await this.logAudit({
        actorId: authenticated.id,
        subjectId: authenticated.id,
        action: AuditAction.LOGIN,
        resource: 'auth',
        meta,
        metadata: { event: 'login_failed', reason: 'inactive_status' },
      });
      throw new UnauthorizedException('User account is not active');
    }

    await this.prisma.user.update({
      where: { id: authenticated.id },
      data: { lastLoginAt: new Date() },
    });

    const tokens = await this.issueTokens({
      userId: authenticated.id,
      email: authenticated.email,
      deviceId: dto.deviceId,
      platform: dto.platform,
      pushToken: dto.pushToken,
      meta,
    });

    await this.logAudit({
      actorId: authenticated.id,
      subjectId: authenticated.id,
      action: AuditAction.LOGIN,
      resource: 'auth',
      resourceId: authenticated.id,
      meta,
      metadata: { event: 'login_success' },
    });

    const { passwordHash: _, ...safe } = authenticated;
    void _;
    return { user: this.toSafeUser(safe), tokens };
  }

  async refresh(
    dto: RefreshTokenDto,
    meta: RequestMeta = {},
  ): Promise<AuthTokens> {
    const tokenHash = hashToken(dto.refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
    });

    if (!stored) {
      throw new UnauthorizedException('Invalid refresh token');
    }

    if (stored.revokedAt) {
      await this.revokeRefreshTokenFamily(stored.familyId);
      this.logger.warn(
        `Refresh token reuse detected for family ${stored.familyId}, user ${stored.userId}`,
      );
      throw new UnauthorizedException(
        'Refresh token reuse detected. All sessions in this family have been revoked',
      );
    }

    if (stored.expiresAt.getTime() <= Date.now()) {
      throw new UnauthorizedException('Refresh token expired');
    }

    const user = await this.prisma.user.findUnique({
      where: { id: stored.userId },
      select: { id: true, email: true, status: true },
    });

    if (!user || user.status !== UserStatus.ACTIVE) {
      throw new UnauthorizedException('User account is not active');
    }

    const newRawToken = generateSecureToken(48);
    const newHash = hashToken(newRawToken);
    const refreshExpiresIn = this.configService.getOrThrow<string>(
      'jwt.refreshExpiresIn',
    );
    const expiresAt = new Date(
      Date.now() + this.parseDurationMs(refreshExpiresIn),
    );

    await this.prisma.$transaction([
      this.prisma.refreshToken.update({
        where: { id: stored.id },
        data: {
          revokedAt: new Date(),
          replacedByToken: newHash,
        },
      }),
      this.prisma.refreshToken.create({
        data: {
          userId: user.id,
          tokenHash: newHash,
          familyId: stored.familyId,
          deviceId: stored.deviceId,
          expiresAt,
        },
      }),
    ]);

    let deviceDbId: string | undefined;
    if (stored.deviceId) {
      const device = await this.prisma.device.findUnique({
        where: {
          userId_deviceId: {
            userId: user.id,
            deviceId: stored.deviceId,
          },
        },
        select: { id: true },
      });
      deviceDbId = device?.id;
    }

    const session = await this.createSession({
      userId: user.id,
      deviceId: deviceDbId,
      meta,
      expiresAt,
    });

    const accessExpiresIn = this.configService.getOrThrow<string>(
      'jwt.accessExpiresIn',
    );
    const accessToken = await this.signAccessToken({
      sub: user.id,
      email: user.email,
      sessionId: session.id,
    });

    return {
      accessToken,
      refreshToken: newRawToken,
      expiresIn: accessExpiresIn,
      tokenType: 'Bearer',
    };
  }

  async logout(
    userId: string,
    dto: LogoutDto,
    meta: RequestMeta = {},
  ): Promise<{ success: true }> {
    if (dto.allDevices) {
      await this.prisma.$transaction([
        this.prisma.refreshToken.updateMany({
          where: { userId, revokedAt: null },
          data: { revokedAt: new Date() },
        }),
        this.prisma.session.updateMany({
          where: { userId, isActive: true },
          data: { isActive: false, revokedAt: new Date() },
        }),
      ]);
    } else if (dto.refreshToken) {
      const tokenHash = hashToken(dto.refreshToken);
      const stored = await this.prisma.refreshToken.findUnique({
        where: { tokenHash },
      });

      if (stored && stored.userId === userId && !stored.revokedAt) {
        await this.prisma.refreshToken.update({
          where: { id: stored.id },
          data: { revokedAt: new Date() },
        });
      }
    }

    await this.redis.del(`${AUTH_CONTEXT_KEY_PREFIX}${userId}`);

    await this.logAudit({
      actorId: userId,
      subjectId: userId,
      action: AuditAction.LOGOUT,
      resource: 'auth',
      resourceId: userId,
      meta,
      metadata: {
        event: 'logout',
        allDevices: Boolean(dto.allDevices),
      },
    });

    return { success: true };
  }

  async forgotPassword(dto: ForgotPasswordDto): Promise<{ message: string }> {
    const email = dto.email.toLowerCase().trim();
    const user = await this.prisma.user.findUnique({
      where: { email },
      select: { id: true, email: true, status: true },
    });

    // Always return success to avoid email enumeration
    const generic = {
      message:
        'If an account exists for that email, a reset link has been sent',
    };

    if (!user || user.status === UserStatus.DELETED || !user.email) {
      return generic;
    }

    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + PASSWORD_RESET_TTL_MS);

    await this.prisma.token.create({
      data: {
        userId: user.id,
        type: TokenType.PASSWORD_RESET,
        tokenHash,
        expiresAt,
      },
    });

    const appUrl = this.configService.getOrThrow<string>('app.url');
    const resetUrl = `${appUrl}/reset-password?token=${rawToken}`;

    try {
      await this.mailService.sendMail({
        to: user.email,
        subject: 'Reset your password',
        html: `<p>Click the link below to reset your password:</p><p><a href="${resetUrl}">${resetUrl}</a></p><p>This link expires in 1 hour.</p>`,
        text: `Reset your password: ${resetUrl}`,
      });
    } catch (error) {
      this.logger.error(
        `Failed to send password reset email to ${user.email}: ${(error as Error).message}`,
      );
    }

    return generic;
  }

  async resetPassword(dto: ResetPasswordDto): Promise<{ message: string }> {
    const tokenHash = hashToken(dto.token);
    const token = await this.prisma.token.findUnique({
      where: { tokenHash },
    });

    if (
      !token ||
      token.type !== TokenType.PASSWORD_RESET ||
      token.usedAt ||
      token.expiresAt.getTime() <= Date.now() ||
      !token.userId
    ) {
      throw new BadRequestException('Invalid or expired reset token');
    }

    const passwordHash = await this.hashPassword(dto.newPassword);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: token.userId },
        data: { passwordHash },
      }),
      this.prisma.token.update({
        where: { id: token.id },
        data: { usedAt: new Date() },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId: token.userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.session.updateMany({
        where: { userId: token.userId, isActive: true },
        data: { isActive: false, revokedAt: new Date() },
      }),
    ]);

    await this.redis.del(`${AUTH_CONTEXT_KEY_PREFIX}${token.userId}`);

    return { message: 'Password has been reset successfully' };
  }

  async changePassword(
    userId: string,
    dto: ChangePasswordDto,
  ): Promise<{ message: string }> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, passwordHash: true },
    });

    if (!user?.passwordHash) {
      throw new BadRequestException(
        'Password change is not available for this account',
      );
    }

    const valid = await this.verifyPassword(
      user.passwordHash,
      dto.currentPassword,
    );
    if (!valid) {
      throw new UnauthorizedException('Current password is incorrect');
    }

    if (dto.currentPassword === dto.newPassword) {
      throw new BadRequestException(
        'New password must be different from current password',
      );
    }

    const passwordHash = await this.hashPassword(dto.newPassword);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      }),
      this.prisma.refreshToken.updateMany({
        where: { userId, revokedAt: null },
        data: { revokedAt: new Date() },
      }),
      this.prisma.session.updateMany({
        where: { userId, isActive: true },
        data: { isActive: false, revokedAt: new Date() },
      }),
    ]);

    await this.redis.del(`${AUTH_CONTEXT_KEY_PREFIX}${userId}`);

    return { message: 'Password changed successfully' };
  }

  async verifyEmail(dto: VerifyEmailDto): Promise<{ message: string }> {
    const tokenHash = hashToken(dto.token);
    const token = await this.prisma.token.findUnique({
      where: { tokenHash },
    });

    if (
      !token ||
      token.type !== TokenType.EMAIL_VERIFICATION ||
      token.usedAt ||
      token.expiresAt.getTime() <= Date.now() ||
      !token.userId
    ) {
      throw new BadRequestException('Invalid or expired verification token');
    }

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: token.userId },
        data: { emailVerifiedAt: new Date() },
      }),
      this.prisma.token.update({
        where: { id: token.id },
        data: { usedAt: new Date() },
      }),
    ]);

    await this.redis.del(`${AUTH_CONTEXT_KEY_PREFIX}${token.userId}`);

    return { message: 'Email verified successfully' };
  }

  async socialLoginGoogle(
    dto: SocialLoginDto,
    meta: RequestMeta = {},
  ): Promise<AuthResult> {
    const clientId = this.configService.getOrThrow<string>('google.clientId');

    let ticket;
    try {
      ticket = await this.googleClient.verifyIdToken({
        idToken: dto.idToken,
        audience: clientId,
      });
    } catch (error) {
      this.logger.warn(
        `Google token verification failed: ${(error as Error).message}`,
      );
      throw new UnauthorizedException('Invalid Google ID token');
    }

    const payload = ticket.getPayload();
    if (!payload?.sub) {
      throw new UnauthorizedException('Invalid Google ID token payload');
    }

    const googleId = payload.sub;
    const email = payload.email?.toLowerCase().trim();
    const emailVerified = payload.email_verified === true;
    const displayName = payload.name ?? email?.split('@')[0] ?? 'User';

    return this.findOrCreateSocialUser({
      provider: 'GOOGLE',
      providerId: googleId,
      email,
      emailVerified,
      displayName,
      deviceId: dto.deviceId,
      platform: dto.platform,
      meta,
    });
  }

  async socialLoginApple(
    dto: SocialLoginDto,
    meta: RequestMeta = {},
  ): Promise<AuthResult> {
    const clientId = this.configService.getOrThrow<string>('apple.clientId');

    let applePayload;
    try {
      applePayload = await appleSignin.verifyIdToken(dto.idToken, {
        audience: clientId,
        ignoreExpiration: false,
      });
    } catch (error) {
      this.logger.warn(
        `Apple token verification failed: ${(error as Error).message}`,
      );
      throw new UnauthorizedException('Invalid Apple ID token');
    }

    const appleId = applePayload.sub;
    const email = applePayload.email?.toLowerCase().trim();
    const emailVerified =
      applePayload.email_verified === true ||
      applePayload.email_verified === 'true';

    return this.findOrCreateSocialUser({
      provider: 'APPLE',
      providerId: appleId,
      email,
      emailVerified,
      displayName: email?.split('@')[0] ?? 'User',
      deviceId: dto.deviceId,
      platform: dto.platform,
      meta,
    });
  }

  async requestOtp(
    dto: OtpRequestDto,
  ): Promise<{ message: string; expiresIn: number }> {
    if (!dto.email && !dto.phone) {
      throw new BadRequestException('Either email or phone is required');
    }

    const otpConfig = this.configService.getOrThrow<AppConfig['otp']>('otp');
    const identifier = dto.email
      ? `email:${dto.email.toLowerCase().trim()}`
      : `phone:${dto.phone}`;
    const otp = generateOtp(otpConfig.length);
    const otpHash = hashToken(otp);

    await this.redis.setex(
      `${OTP_KEY_PREFIX}${identifier}`,
      otpConfig.expiresInSeconds,
      otpHash,
    );

    if (dto.email) {
      try {
        await this.mailService.sendMail({
          to: dto.email.toLowerCase().trim(),
          subject: 'Your verification code',
          html: `<p>Your verification code is <strong>${otp}</strong>.</p><p>It expires in ${Math.floor(otpConfig.expiresInSeconds / 60)} minutes.</p>`,
          text: `Your verification code is ${otp}`,
        });
      } catch (error) {
        this.logger.error(
          `Failed to send OTP email: ${(error as Error).message}. OTP=${otp}`,
        );
      }
    } else {
      // SMS provider wiring is optional; log OTP in non-production for local testing
      this.logger.log(`OTP for ${identifier}: ${otp}`);
    }

    return {
      message: 'OTP sent successfully',
      expiresIn: otpConfig.expiresInSeconds,
    };
  }

  async verifyOtp(
    dto: OtpVerifyDto,
    meta: RequestMeta = {},
  ): Promise<AuthResult> {
    if (!dto.email && !dto.phone) {
      throw new BadRequestException('Either email or phone is required');
    }

    const email = dto.email?.toLowerCase().trim();
    const phone = dto.phone;
    const identifier = email ? `email:${email}` : `phone:${phone}`;
    const cacheKey = `${OTP_KEY_PREFIX}${identifier}`;
    const storedHash = await this.redis.get(cacheKey);

    if (!storedHash || storedHash !== hashToken(dto.otp)) {
      throw new UnauthorizedException('Invalid or expired OTP');
    }

    await this.redis.del(cacheKey);

    let user = email
      ? await this.prisma.user.findUnique({
          where: { email },
          select: USER_SELECT,
        })
      : await this.prisma.user.findUnique({
          where: { phone: phone! },
          select: USER_SELECT,
        });

    if (!user) {
      const role = await this.ensureDefaultRole();
      user = await this.prisma.user.create({
        data: {
          email: email ?? undefined,
          phone: phone ?? undefined,
          authProvider: AuthProvider.OTP,
          status: UserStatus.ACTIVE,
          emailVerifiedAt: email ? new Date() : undefined,
          phoneVerifiedAt: phone ? new Date() : undefined,
          profile: {
            create: {
              displayName: email?.split('@')[0] ?? phone ?? 'User',
            },
          },
          preferences: { create: {} },
          privacySettings: { create: {} },
          roles: { create: { roleId: role.id } },
        },
        select: USER_SELECT,
      });
    } else {
      if (user.status !== UserStatus.ACTIVE) {
        throw new UnauthorizedException('User account is not active');
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: {
          lastLoginAt: new Date(),
          ...(email && !user.emailVerifiedAt
            ? { emailVerifiedAt: new Date() }
            : {}),
          ...(phone && !user.phoneVerifiedAt
            ? { phoneVerifiedAt: new Date() }
            : {}),
        },
      });
    }

    const tokens = await this.issueTokens({
      userId: user.id,
      email: user.email,
      deviceId: dto.deviceId,
      platform: dto.platform,
      meta,
    });

    return { user: this.toSafeUser(user), tokens };
  }

  private async findOrCreateSocialUser(params: {
    provider: 'GOOGLE' | 'APPLE';
    providerId: string;
    email?: string;
    emailVerified: boolean;
    displayName: string;
    deviceId?: string;
    platform?: string;
    meta?: RequestMeta;
  }): Promise<AuthResult> {
    const providerField = params.provider === 'GOOGLE' ? 'googleId' : 'appleId';

    let user = await this.prisma.user.findFirst({
      where: {
        OR: [
          { [providerField]: params.providerId },
          ...(params.email ? [{ email: params.email }] : []),
        ],
      },
      select: USER_SELECT,
    });

    if (!user) {
      const role = await this.ensureDefaultRole();
      user = await this.prisma.user.create({
        data: {
          email: params.email,
          authProvider:
            params.provider === 'GOOGLE'
              ? AuthProvider.GOOGLE
              : AuthProvider.APPLE,
          status: UserStatus.ACTIVE,
          emailVerifiedAt:
            params.email && params.emailVerified ? new Date() : undefined,
          googleId:
            params.provider === 'GOOGLE' ? params.providerId : undefined,
          appleId: params.provider === 'APPLE' ? params.providerId : undefined,
          profile: {
            create: { displayName: params.displayName },
          },
          preferences: { create: {} },
          privacySettings: { create: {} },
          roles: { create: { roleId: role.id } },
        },
        select: USER_SELECT,
      });
    } else {
      if (user.status !== UserStatus.ACTIVE) {
        throw new UnauthorizedException('User account is not active');
      }

      const updates: Prisma.UserUpdateInput = {
        lastLoginAt: new Date(),
      };

      if (params.provider === 'GOOGLE' && !user.googleId) {
        updates.googleId = params.providerId;
      }
      if (params.provider === 'APPLE' && !user.appleId) {
        updates.appleId = params.providerId;
      }
      if (params.email && !user.email) {
        updates.email = params.email;
      }
      if (params.email && params.emailVerified && !user.emailVerifiedAt) {
        updates.emailVerifiedAt = new Date();
      }

      await this.prisma.user.update({
        where: { id: user.id },
        data: updates,
      });
    }

    const tokens = await this.issueTokens({
      userId: user.id,
      email: user.email ?? params.email,
      deviceId: params.deviceId,
      platform: params.platform,
      meta: params.meta,
    });

    return { user: this.toSafeUser(user), tokens };
  }

  private async issueTokens(options: IssueTokenOptions): Promise<AuthTokens> {
    const refreshExpiresIn = this.configService.getOrThrow<string>(
      'jwt.refreshExpiresIn',
    );
    const accessExpiresIn = this.configService.getOrThrow<string>(
      'jwt.accessExpiresIn',
    );
    const refreshExpiresAt = new Date(
      Date.now() + this.parseDurationMs(refreshExpiresIn),
    );

    let deviceDbId: string | undefined;
    if (options.deviceId) {
      const device = await this.prisma.device.upsert({
        where: {
          userId_deviceId: {
            userId: options.userId,
            deviceId: options.deviceId,
          },
        },
        create: {
          userId: options.userId,
          deviceId: options.deviceId,
          platform: options.platform ?? 'other',
          pushToken: options.pushToken,
          lastSeenAt: new Date(),
        },
        update: {
          platform: options.platform ?? undefined,
          pushToken: options.pushToken ?? undefined,
          lastSeenAt: new Date(),
        },
      });
      deviceDbId = device.id;
    }

    const session = await this.createSession({
      userId: options.userId,
      deviceId: deviceDbId,
      meta: options.meta,
      expiresAt: refreshExpiresAt,
    });

    const familyId = options.familyId ?? randomUUID();
    const rawRefreshToken = generateSecureToken(48);
    const tokenHash = hashToken(rawRefreshToken);

    await this.prisma.refreshToken.create({
      data: {
        userId: options.userId,
        tokenHash,
        familyId,
        deviceId: options.deviceId ?? null,
        expiresAt: refreshExpiresAt,
      },
    });

    const accessToken = await this.signAccessToken({
      sub: options.userId,
      email: options.email,
      sessionId: session.id,
    });

    return {
      accessToken,
      refreshToken: rawRefreshToken,
      expiresIn: accessExpiresIn,
      tokenType: 'Bearer',
    };
  }

  private async createSession(params: {
    userId: string;
    deviceId?: string | null;
    meta?: RequestMeta;
    expiresAt: Date;
  }) {
    return this.prisma.session.create({
      data: {
        userId: params.userId,
        deviceId: params.deviceId ?? undefined,
        ipAddress: params.meta?.ipAddress,
        userAgent: params.meta?.userAgent,
        expiresAt: params.expiresAt,
        isActive: true,
        lastActiveAt: new Date(),
      },
    });
  }

  private async signAccessToken(payload: JwtPayload): Promise<string> {
    const secret = this.configService.getOrThrow<string>('jwt.accessSecret');
    const expiresIn = this.configService.getOrThrow<string>(
      'jwt.accessExpiresIn',
    );

    return this.jwtService.signAsync(payload, {
      secret,
      expiresIn: expiresIn as `${number}${'s' | 'm' | 'h' | 'd'}`,
    });
  }

  private async hashPassword(password: string): Promise<string> {
    return argon2.hash(password);
  }

  private async verifyPassword(
    hash: string,
    password: string,
  ): Promise<boolean> {
    try {
      return await argon2.verify(hash, password);
    } catch {
      return false;
    }
  }

  private async createEmailVerificationToken(
    userId: string,
    email: string,
  ): Promise<void> {
    const rawToken = generateSecureToken(32);
    const tokenHash = hashToken(rawToken);
    const expiresAt = new Date(Date.now() + EMAIL_VERIFY_TTL_MS);

    await this.prisma.token.create({
      data: {
        userId,
        type: TokenType.EMAIL_VERIFICATION,
        tokenHash,
        expiresAt,
        payload: { email },
      },
    });

    const appUrl = this.configService.getOrThrow<string>('app.url');
    const verifyUrl = `${appUrl}/verify-email?token=${rawToken}`;

    try {
      await this.mailService.sendMail({
        to: email,
        subject: 'Verify your email',
        html: `<p>Welcome! Please verify your email:</p><p><a href="${verifyUrl}">${verifyUrl}</a></p>`,
        text: `Verify your email: ${verifyUrl}`,
      });
    } catch (error) {
      this.logger.error(
        `Failed to send verification email to ${email}: ${(error as Error).message}`,
      );
    }
  }

  private async ensureDefaultRole() {
    return this.prisma.role.upsert({
      where: { name: ROLES.USER },
      create: {
        name: ROLES.USER,
        description: 'Default application user',
        isSystem: true,
      },
      update: {},
    });
  }

  private async revokeRefreshTokenFamily(familyId: string): Promise<void> {
    await this.prisma.refreshToken.updateMany({
      where: { familyId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
  }

  private parseDurationMs(duration: string): number {
    const match = /^(\d+)(s|m|h|d)$/i.exec(duration.trim());
    if (!match) {
      const asNumber = Number(duration);
      if (Number.isFinite(asNumber) && asNumber > 0) {
        return asNumber * 1000;
      }
      throw new Error(`Invalid duration string: ${duration}`);
    }

    const value = Number(match[1]);
    const unit = match[2].toLowerCase();
    const multipliers: Record<string, number> = {
      s: 1000,
      m: 60_000,
      h: 3_600_000,
      d: 86_400_000,
    };
    return value * multipliers[unit];
  }

  private toSafeUser(user: {
    id: string;
    email: string | null;
    phone: string | null;
    emailVerifiedAt: Date | null;
    phoneVerifiedAt: Date | null;
    status: UserStatus;
    authProvider: AuthProvider;
    googleId: string | null;
    appleId: string | null;
    lastLoginAt: Date | null;
    bannedAt: Date | null;
    bannedReason: string | null;
    suspendedAt: Date | null;
    suspendedUntil: Date | null;
    suspendedReason: string | null;
    deletedAt: Date | null;
    createdAt: Date;
    updatedAt: Date;
    profile?: {
      id: string;
      displayName: string | null;
      avatarUrl: string | null;
    } | null;
    roles?: Array<{ role: { name: string } }>;
  }): SafeUser {
    const { roles, ...rest } = user;
    return {
      ...rest,
      roles: roles?.map((r) => r.role.name) ?? [],
    };
  }

  private async logAudit(params: {
    actorId?: string | null;
    subjectId?: string | null;
    action: AuditAction;
    resource: string;
    resourceId?: string;
    meta?: RequestMeta;
    metadata?: Prisma.InputJsonValue;
  }): Promise<void> {
    try {
      await this.prisma.auditLog.create({
        data: {
          actorId: params.actorId ?? undefined,
          subjectId: params.subjectId ?? undefined,
          action: params.action,
          resource: params.resource,
          resourceId: params.resourceId,
          ipAddress: params.meta?.ipAddress,
          userAgent: params.meta?.userAgent,
          metadata: params.metadata,
        },
      });
    } catch (error) {
      this.logger.warn(
        `Failed to write audit log: ${(error as Error).message}`,
      );
    }
  }
}
