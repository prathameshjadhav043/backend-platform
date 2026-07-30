import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class CompleteChunkDto {
  @ApiProperty({ description: 'Upload record ID' })
  @IsString()
  uploadId!: string;

  @ApiPropertyOptional({ description: 'Optional checksum for verification' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  checksum?: string;
}
