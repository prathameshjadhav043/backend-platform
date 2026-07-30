import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Post,
  UploadedFile,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import {
  CurrentUser,
  type AuthUser,
} from '../../common/decorators/current-user.decorator';
import { CompleteChunkDto } from './dto/complete-chunk.dto';
import { InitiateUploadDto } from './dto/initiate-upload.dto';
import { UploadsService, type MulterFile } from './uploads.service';

const multerMemory = {
  storage: memoryStorage(),
  limits: { fileSize: 100 * 1024 * 1024 },
};

@ApiTags('Uploads')
@ApiBearerAuth()
@Controller('uploads')
export class UploadsController {
  constructor(private readonly uploadsService: UploadsService) {}

  @Post()
  @ApiOperation({ summary: 'Upload a single file (multipart)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
      },
      required: ['file'],
    },
  })
  @UseInterceptors(FileInterceptor('file', multerMemory))
  async uploadSingle(
    @UploadedFile() file: MulterFile,
    @CurrentUser() user: AuthUser,
  ) {
    return this.uploadsService.uploadFile(file, user?.id);
  }

  @Post('multiple')
  @ApiOperation({ summary: 'Upload multiple files (multipart)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        files: {
          type: 'array',
          items: { type: 'string', format: 'binary' },
        },
      },
      required: ['files'],
    },
  })
  @UseInterceptors(FilesInterceptor('files', 20, multerMemory))
  async uploadMultiple(
    @UploadedFiles() files: MulterFile[],
    @CurrentUser() user: AuthUser,
  ) {
    return this.uploadsService.uploadMultiple(files, user?.id);
  }

  @Post('initiate-chunk')
  @ApiOperation({ summary: 'Initiate a chunked upload' })
  async initiateChunk(
    @Body() dto: InitiateUploadDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.uploadsService.initiateChunkUpload(dto, user?.id);
  }

  @Post('chunk')
  @ApiOperation({ summary: 'Upload a single chunk' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        uploadId: { type: 'string' },
        chunkIndex: { type: 'integer' },
      },
      required: ['file', 'uploadId', 'chunkIndex'],
    },
  })
  @UseInterceptors(FileInterceptor('file', multerMemory))
  async uploadChunk(
    @UploadedFile() file: MulterFile,
    @Body('uploadId') uploadId: string,
    @Body('chunkIndex') chunkIndex: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.uploadsService.uploadChunk(
      uploadId,
      Number(chunkIndex),
      file,
      user?.id,
    );
  }

  @Post('complete-chunk')
  @ApiOperation({ summary: 'Mark a chunked upload as complete' })
  async completeChunk(
    @Body() dto: CompleteChunkDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.uploadsService.completeChunkUpload(dto, user?.id);
  }

  @Get(':id/signed-url')
  @ApiOperation({ summary: 'Get a signed download URL for an upload' })
  async getSignedUrl(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.uploadsService.getSignedUrl(id, user?.id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Delete an upload' })
  async deleteUpload(
    @Param('id') id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.uploadsService.deleteUpload(id, user?.id);
  }
}
