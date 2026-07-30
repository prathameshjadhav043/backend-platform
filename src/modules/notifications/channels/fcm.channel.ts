import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AppConfig } from '../../../config/configuration';

export interface PushPayload {
  title: string;
  body: string;
  data?: Record<string, string>;
  tokens: string[];
}

@Injectable()
export class FcmChannel {
  private readonly logger = new Logger(FcmChannel.name);
  private messaging: {
    sendEachForMulticast: (message: {
      tokens: string[];
      notification: { title: string; body: string };
      data?: Record<string, string>;
    }) => Promise<{ successCount: number; failureCount: number }>;
  } | null = null;
  private initAttempted = false;

  constructor(private readonly configService: ConfigService) {}

  private ensureInitialized(): boolean {
    if (this.initAttempted) {
      return this.messaging !== null;
    }
    this.initAttempted = true;

    const firebase = this.configService.get<AppConfig['firebase']>('firebase');
    if (!firebase?.projectId || !firebase.clientEmail || !firebase.privateKey) {
      this.logger.warn(
        'Firebase not configured — FCM push notifications will be no-ops',
      );
      return false;
    }

    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const admin = require('firebase-admin') as {
        apps: unknown[];
        initializeApp: (options: { credential: unknown }) => unknown;
        credential: {
          cert: (serviceAccount: {
            projectId: string;
            clientEmail: string;
            privateKey: string;
          }) => unknown;
        };
        messaging: () => typeof this.messaging;
      };

      if (!admin.apps.length) {
        admin.initializeApp({
          credential: admin.credential.cert({
            projectId: firebase.projectId,
            clientEmail: firebase.clientEmail,
            privateKey: firebase.privateKey,
          }),
        });
      }

      // firebase-admin messaging() is loosely typed across versions
      this.messaging = admin.messaging() as typeof this.messaging;
      this.logger.log('Firebase Admin messaging initialized');
      return true;
    } catch (error) {
      this.logger.warn(
        `Firebase Admin init failed — FCM disabled: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      this.messaging = null;
      return false;
    }
  }

  async send(payload: PushPayload): Promise<{
    successCount: number;
    failureCount: number;
  }> {
    if (!payload.tokens.length) {
      return { successCount: 0, failureCount: 0 };
    }

    if (!this.ensureInitialized() || !this.messaging) {
      this.logger.warn(
        `FCM no-op: would send "${payload.title}" to ${payload.tokens.length} device(s)`,
      );
      return { successCount: 0, failureCount: payload.tokens.length };
    }

    const result = await this.messaging.sendEachForMulticast({
      tokens: payload.tokens,
      notification: {
        title: payload.title,
        body: payload.body,
      },
      data: payload.data,
    });

    return {
      successCount: result.successCount,
      failureCount: result.failureCount,
    };
  }
}
