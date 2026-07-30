import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class SocialLoginDto {
  @ApiProperty({ description: 'Provider ID token (Google or Apple)' })
  @IsString()
  @MinLength(10)
  idToken!: string;

  @ApiProperty({ enum: ['google', 'apple'], example: 'google' })
  @IsIn(['google', 'apple'])
  provider!: 'google' | 'apple';

  @ApiPropertyOptional({ example: 'device-uuid-123' })
  @IsOptional()
  @IsString()
  @MaxLength(255)
  deviceId?: string;

  @ApiPropertyOptional({
    example: 'ios',
    description: 'ios | android | web | unity | other',
  })
  @IsOptional()
  @IsString()
  @MaxLength(50)
  platform?: string;
}
