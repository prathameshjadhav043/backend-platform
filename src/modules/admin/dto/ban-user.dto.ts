import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class BanUserDto {
  @ApiProperty({ example: 'Violation of terms of service' })
  @IsString()
  @MaxLength(500)
  reason!: string;
}
