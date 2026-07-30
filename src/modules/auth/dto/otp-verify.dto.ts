import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class OtpVerifyDto {
  @ApiPropertyOptional({ example: 'jane@example.com' })
  @ValidateIf((o: OtpVerifyDto) => !o.phone)
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: '+15551234567' })
  @ValidateIf((o: OtpVerifyDto) => !o.email)
  @IsString()
  @Matches(/^\+?[1-9]\d{6,14}$/, {
    message: 'phone must be a valid E.164-ish phone number',
  })
  phone?: string;

  @ApiProperty({ example: '123456' })
  @IsString()
  @Length(4, 12)
  otp!: string;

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
