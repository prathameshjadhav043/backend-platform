import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsInt,
  IsMimeType,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class InitiateUploadDto {
  @ApiProperty({ example: 'photo.jpg' })
  @IsString()
  @MaxLength(255)
  filename!: string;

  @ApiProperty({ example: 'image/jpeg' })
  @IsMimeType()
  mimeType!: string;

  @ApiProperty({ example: 1048576, description: 'Total file size in bytes' })
  @IsInt()
  @Min(1)
  size!: number;

  @ApiPropertyOptional({
    example: 5,
    description: 'Total number of chunks for multipart upload',
  })
  @IsOptional()
  @IsInt()
  @Min(1)
  totalChunks?: number;
}
