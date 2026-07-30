import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../config/configuration';
import { FcmChannel, type PushPayload } from './fcm.channel';

/**
 * APNs channel.
 *
 * Production note: Prefer the `apn` (node-apn) library with a `.p8` key, or
 * route iOS devices through FCM which can deliver to APNs when configured.
 * This implementation soft-fails when APNs keys are missing and attempts FCM
 * as a fallback so local/dev boots never crash.
 */
@Injectable()
export class ApnsChannel {
  private readonly logger = new Logger(ApnsChannel.name);
  private readonly configured: boolean;

  constructor(
    private readonly configService: ConfigService,
    private readonly fcmChannel: FcmChannel,
  ) {
    const apns = this.configService.get<AppConfig['apns']>('apns');
    this.configured = Boolean(
      apns?.keyId && apns.teamId && apns.bundleId && apns.keyPath,
    );

    if (!this.configured) {
      this.logger.warn(
        'APNs not configured (APNS_KEY_ID / APNS_TEAM_ID / APNS_BUNDLE_ID / APNS_KEY_PATH). ' +
          'Will attempt FCM fallback for iOS pushes. Production should use the `apn` library or FCM-for-iOS.',
      );
    }
  }

  async send(payload: PushPayload): Promise<{
    successCount: number;
    failureCount: number;
  }> {
    if (!payload.tokens.length) {
      return { successCount: 0, failureCount: 0 };
    }

    if (!this.configured) {
      this.logger.warn(
        `APNs keys missing — falling back to FCM for "${payload.title}" (${payload.tokens.length} token(s))`,
      );
      return this.fcmChannel.send(payload);
    }

    // Stub: wire `apn` Provider here when key material is available.
    this.logger.log(
      `APNs stub send "${payload.title}" to ${payload.tokens.length} device(s) ` +
        `(bundle=${this.configService.get<AppConfig['apns']>('apns')?.bundleId})`,
    );

    return {
      successCount: payload.tokens.length,
      failureCount: 0,
    };
  }
}
