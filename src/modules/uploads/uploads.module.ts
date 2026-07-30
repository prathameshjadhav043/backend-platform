import { Module } from '@nestjs/common';
import {
  STORAGE_PROVIDER,
  S3StorageProvider,
} from './providers/storage.provider';
import { UploadsController } from './uploads.controller';
import { UploadsService } from './uploads.service';

@Module({
  controllers: [UploadsController],
  providers: [
    UploadsService,
    S3StorageProvider,
    {
      provide: STORAGE_PROVIDER,
      useExisting: S3StorageProvider,
    },
  ],
  exports: [UploadsService, STORAGE_PROVIDER],
})
export class UploadsModule {}
