import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import type { AppConfig } from '../../../config/configuration';

export const STORAGE_PROVIDER = Symbol('STORAGE_PROVIDER');

export interface UploadObjectParams {
  key: string;
  body: Buffer | Uint8Array;
  contentType: string;
  metadata?: Record<string, string>;
}

export interface SignedUrlParams {
  key: string;
  expiresIn?: number;
}

export interface SignedUploadUrlParams {
  key: string;
  contentType: string;
  expiresIn?: number;
}

export interface StorageProvider {
  upload(params: UploadObjectParams): Promise<{ key: string; url?: string }>;
  delete(key: string): Promise<void>;
  getSignedUrl(params: SignedUrlParams): Promise<string>;
  getSignedUploadUrl(params: SignedUploadUrlParams): Promise<string>;
}

@Injectable()
export class S3StorageProvider implements StorageProvider {
  private readonly logger = new Logger(S3StorageProvider.name);
  private readonly client: S3Client | null;
  private readonly bucket: string;
  private readonly publicUrl: string | undefined;
  private readonly defaultExpires: number;
  private readonly configured: boolean;

  constructor(private readonly configService: ConfigService) {
    const storage = this.configService.get<AppConfig['storage']>('storage');

    this.bucket = storage?.bucket ?? 'backend-platform';
    this.publicUrl = storage?.publicUrl;
    this.defaultExpires = storage?.signedUrlExpires ?? 3600;

    const accessKeyId = storage?.accessKeyId;
    const secretAccessKey = storage?.secretAccessKey;

    if (!accessKeyId || !secretAccessKey) {
      this.configured = false;
      this.client = null;
      this.logger.warn(
        'Storage credentials not configured — S3 operations will soft-fail until STORAGE_ACCESS_KEY_ID / STORAGE_SECRET_ACCESS_KEY are set',
      );
      return;
    }

    this.configured = true;
    this.client = new S3Client({
      region: storage?.region ?? 'auto',
      endpoint: storage?.endpoint,
      forcePathStyle: Boolean(storage?.endpoint),
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
  }

  async upload(
    params: UploadObjectParams,
  ): Promise<{ key: string; url?: string }> {
    this.assertConfigured();

    await this.client!.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: params.key,
        Body: params.body,
        ContentType: params.contentType,
        Metadata: params.metadata,
      }),
    );

    return {
      key: params.key,
      url: this.buildPublicUrl(params.key),
    };
  }

  async delete(key: string): Promise<void> {
    this.assertConfigured();

    await this.client!.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      }),
    );
  }

  async getSignedUrl(params: SignedUrlParams): Promise<string> {
    this.assertConfigured();

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
    });

    return getSignedUrl(this.client!, command, {
      expiresIn: params.expiresIn ?? this.defaultExpires,
    });
  }

  async getSignedUploadUrl(params: SignedUploadUrlParams): Promise<string> {
    this.assertConfigured();

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: params.key,
      ContentType: params.contentType,
    });

    return getSignedUrl(this.client!, command, {
      expiresIn: params.expiresIn ?? this.defaultExpires,
    });
  }

  private buildPublicUrl(key: string): string | undefined {
    if (!this.publicUrl) {
      return undefined;
    }
    return `${this.publicUrl.replace(/\/$/, '')}/${key}`;
  }

  private assertConfigured(): void {
    if (!this.configured || !this.client) {
      throw new Error(
        'Storage provider is not configured. Set STORAGE_ACCESS_KEY_ID and STORAGE_SECRET_ACCESS_KEY.',
      );
    }
  }
}
