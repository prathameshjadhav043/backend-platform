import {
  BadRequestException,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { UploadStatus, UploadType } from '@prisma/client';
import { randomUUID } from 'node:crypto';
import { extname } from 'node:path';
import type { AppConfig } from '../../config/configuration';
import { PrismaService } from '../../database/prisma/prisma.service';
import { CompleteChunkDto } from './dto/complete-chunk.dto';
import { InitiateUploadDto } from './dto/initiate-upload.dto';
import {
  STORAGE_PROVIDER,
  type StorageProvider,
} from './providers/storage.provider';

export interface MulterFile {
  fieldname: string;
  originalname: string;
  encoding: string;
  mimetype: string;
  size: number;
  buffer: Buffer;
}

@Injectable()
export class UploadsService {
  private readonly logger = new Logger(UploadsService.name);
  private readonly maxSizeBytes: number;
  private readonly bucket: string;
  private readonly signedUrlExpires: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly configService: ConfigService,
    @Inject(STORAGE_PROVIDER)
    private readonly storage: StorageProvider,
  ) {
    const storageConfig =
      this.configService.get<AppConfig['storage']>('storage');
    this.maxSizeBytes = (storageConfig?.maxSizeMb ?? 50) * 1024 * 1024;
    this.bucket = storageConfig?.bucket ?? 'backend-platform';
    this.signedUrlExpires = storageConfig?.signedUrlExpires ?? 3600;
  }

  async uploadFile(file: MulterFile, userId?: string) {
    this.validateFile(file);

    const type = this.detectUploadType(file.mimetype);
    let buffer = file.buffer;
    let mimeType = file.mimetype;
    let width: number | undefined;
    let height: number | undefined;
    let size = file.size;

    if (type === UploadType.IMAGE) {
      const compressed = await this.compressImage(buffer);
      if (compressed) {
        buffer = compressed.buffer;
        mimeType = compressed.mimeType;
        width = compressed.width;
        height = compressed.height;
        size = buffer.length;
      }
    }

    const key = this.buildObjectKey(userId, file.originalname);
    const stored = await this.storage.upload({
      key,
      body: buffer,
      contentType: mimeType,
    });

    const upload = await this.prisma.upload.create({
      data: {
        userId,
        key: stored.key,
        bucket: this.bucket,
        url: stored.url,
        filename: this.sanitizeFilename(file.originalname),
        originalName: file.originalname,
        mimeType,
        type,
        size: BigInt(size),
        status: UploadStatus.READY,
        width,
        height,
      },
    });

    return this.serializeUpload(upload);
  }

  async uploadMultiple(files: MulterFile[], userId?: string) {
    if (!files?.length) {
      throw new BadRequestException('At least one file is required');
    }

    const results = [];
    for (const file of files) {
      results.push(await this.uploadFile(file, userId));
    }
    return results;
  }

  async initiateChunkUpload(dto: InitiateUploadDto, userId?: string) {
    this.validateSize(dto.size);
    this.validateMimeType(dto.mimeType);

    const type = this.detectUploadType(dto.mimeType);
    const key = this.buildObjectKey(userId, dto.filename);

    const upload = await this.prisma.upload.create({
      data: {
        userId,
        key,
        bucket: this.bucket,
        filename: this.sanitizeFilename(dto.filename),
        originalName: dto.filename,
        mimeType: dto.mimeType,
        type,
        size: BigInt(dto.size),
        status: UploadStatus.PENDING,
        metadata: {
          totalChunks: dto.totalChunks ?? null,
          uploadedChunks: 0,
        },
      },
    });

    const signedUploadUrl = await this.storage.getSignedUploadUrl({
      key,
      contentType: dto.mimeType,
    });

    return {
      upload: this.serializeUpload(upload),
      signedUploadUrl,
    };
  }

  async uploadChunk(
    uploadId: string,
    chunkIndex: number,
    file: MulterFile,
    userId?: string,
  ) {
    if (!Number.isInteger(chunkIndex) || chunkIndex < 0) {
      throw new BadRequestException(
        'chunkIndex must be a non-negative integer',
      );
    }

    const upload = await this.findOwnedUpload(uploadId, userId);

    if (
      upload.status === UploadStatus.READY ||
      upload.status === UploadStatus.DELETED
    ) {
      throw new BadRequestException(
        `Cannot upload chunks for upload in status ${upload.status}`,
      );
    }

    const chunkKey = `${upload.key}.part.${chunkIndex}`;
    await this.storage.upload({
      key: chunkKey,
      body: file.buffer,
      contentType: 'application/octet-stream',
    });

    const chunk = await this.prisma.uploadChunk.upsert({
      where: {
        uploadId_chunkIndex: {
          uploadId,
          chunkIndex,
        },
      },
      create: {
        uploadId,
        chunkIndex,
        size: BigInt(file.size),
        etag: randomUUID(),
      },
      update: {
        size: BigInt(file.size),
        etag: randomUUID(),
        uploadedAt: new Date(),
      },
    });

    const uploadedChunks = await this.prisma.uploadChunk.count({
      where: { uploadId },
    });

    const metadata =
      upload.metadata && typeof upload.metadata === 'object'
        ? { ...(upload.metadata as Record<string, unknown>) }
        : {};

    await this.prisma.upload.update({
      where: { id: uploadId },
      data: {
        status: UploadStatus.UPLOADING,
        metadata: {
          ...metadata,
          uploadedChunks,
        },
      },
    });

    return {
      chunkId: chunk.id,
      uploadId,
      chunkIndex,
      size: Number(chunk.size),
      uploadedChunks,
    };
  }

  async completeChunkUpload(dto: CompleteChunkDto, userId?: string) {
    const upload = await this.findOwnedUpload(dto.uploadId, userId);
    const chunks = await this.prisma.uploadChunk.findMany({
      where: { uploadId: dto.uploadId },
      orderBy: { chunkIndex: 'asc' },
    });

    if (chunks.length === 0) {
      throw new BadRequestException('No chunks uploaded for this upload');
    }

    const metadata =
      upload.metadata && typeof upload.metadata === 'object'
        ? { ...(upload.metadata as Record<string, unknown>) }
        : {};

    const updated = await this.prisma.upload.update({
      where: { id: dto.uploadId },
      data: {
        status: UploadStatus.READY,
        checksum: dto.checksum,
        metadata: {
          ...metadata,
          uploadedChunks: chunks.length,
          completedAt: new Date().toISOString(),
        },
      },
    });

    return this.serializeUpload(updated);
  }

  async getSignedUrl(uploadId: string, userId?: string) {
    const upload = await this.findOwnedUpload(uploadId, userId);

    if (upload.status === UploadStatus.DELETED) {
      throw new NotFoundException('Upload not found');
    }

    const url = await this.storage.getSignedUrl({
      key: upload.key,
      expiresIn: this.signedUrlExpires,
    });

    return {
      uploadId: upload.id,
      url,
      expiresIn: this.signedUrlExpires,
    };
  }

  async deleteUpload(uploadId: string, userId?: string) {
    const upload = await this.findOwnedUpload(uploadId, userId);

    try {
      await this.storage.delete(upload.key);
    } catch (error) {
      this.logger.warn(
        `Failed to delete storage object ${upload.key}: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
    }

    const deleted = await this.prisma.upload.update({
      where: { id: uploadId },
      data: {
        status: UploadStatus.DELETED,
        deletedAt: new Date(),
      },
    });

    return this.serializeUpload(deleted);
  }

  detectUploadType(mimeType: string): UploadType {
    const mime = mimeType.toLowerCase();
    if (mime.startsWith('image/')) return UploadType.IMAGE;
    if (mime.startsWith('video/')) return UploadType.VIDEO;
    if (mime.startsWith('audio/')) return UploadType.AUDIO;
    if (mime === 'application/pdf') return UploadType.PDF;
    if (
      mime.includes('document') ||
      mime.includes('msword') ||
      mime.includes('officedocument') ||
      mime.includes('text/') ||
      mime.includes('spreadsheet') ||
      mime.includes('presentation')
    ) {
      return UploadType.DOCUMENT;
    }
    return UploadType.OTHER;
  }

  private validateFile(file: MulterFile): void {
    if (!file?.buffer?.length) {
      throw new BadRequestException('File is required');
    }
    this.validateSize(file.size);
    this.validateMimeType(file.mimetype);
  }

  private validateSize(size: number): void {
    if (size <= 0) {
      throw new BadRequestException('File size must be greater than 0');
    }
    if (size > this.maxSizeBytes) {
      throw new BadRequestException(
        `File exceeds maximum size of ${this.maxSizeBytes / (1024 * 1024)}MB`,
      );
    }
  }

  private validateMimeType(mimeType: string): void {
    if (!mimeType || !mimeType.includes('/')) {
      throw new BadRequestException('Invalid mime type');
    }
  }

  private async compressImage(
    buffer: Buffer,
  ): Promise<
    | { buffer: Buffer; mimeType: string; width?: number; height?: number }
    | undefined
  > {
    try {
      // Optional — skip compression if sharp is unavailable or fails at runtime.
      // eslint-disable-next-line @typescript-eslint/no-require-imports, @typescript-eslint/no-unsafe-assignment
      const sharpFn = require('sharp');
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-assignment
      const image = sharpFn(buffer);
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
      const meta = await image.metadata();
      // eslint-disable-next-line @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-assignment, @typescript-eslint/no-unsafe-member-access
      const compressed = await image.jpeg({ quality: 80 }).toBuffer();

      return {
        buffer: compressed as Buffer,
        mimeType: 'image/jpeg',
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
        width: meta.width as number | undefined,
        // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
        height: meta.height as number | undefined,
      };
    } catch (error) {
      this.logger.warn(
        `Image compression skipped: ${
          error instanceof Error ? error.message : String(error)
        }`,
      );
      return undefined;
    }
  }

  private buildObjectKey(
    userId: string | undefined,
    originalName: string,
  ): string {
    const ext = extname(originalName) || '';
    const prefix = userId ? `users/${userId}` : 'anonymous';
    return `${prefix}/${new Date().toISOString().slice(0, 10)}/${randomUUID()}${ext}`;
  }

  private sanitizeFilename(name: string): string {
    return name.replace(/[^\w.\-()+ ]+/g, '_').slice(0, 255);
  }

  private async findOwnedUpload(uploadId: string, userId?: string) {
    const upload = await this.prisma.upload.findFirst({
      where: {
        id: uploadId,
        deletedAt: null,
        ...(userId ? { userId } : {}),
      },
    });

    if (!upload) {
      throw new NotFoundException('Upload not found');
    }

    return upload;
  }

  private serializeUpload<
    T extends {
      size: bigint;
      [key: string]: unknown;
    },
  >(upload: T) {
    return {
      ...upload,
      size: Number(upload.size),
    };
  }
}
