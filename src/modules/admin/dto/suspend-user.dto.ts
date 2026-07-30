import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsDateString,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';

export class SuspendUserDto {
  @ApiProperty({ example: 'Temporary suspension pending review' })
  @IsString()
  @MaxLength(500)
  reason!: string;

  @ApiPropertyOptional({
    description: 'Suspension end time (ISO). Omit for indefinite.',
    example: '2026-08-15T00:00:00.000Z',
  })
  @IsOptional()
  @IsDateString()
  until?: string;
}
