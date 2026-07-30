import { ApiPropertyOptional } from '@nestjs/swagger';
import {
  IsEmail,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';

export class OtpRequestDto {
  @ApiPropertyOptional({ example: 'jane@example.com' })
  @ValidateIf((o: OtpRequestDto) => !o.phone)
  @IsEmail()
  @MaxLength(255)
  email?: string;

  @ApiPropertyOptional({ example: '+15551234567' })
  @ValidateIf((o: OtpRequestDto) => !o.email)
  @IsString()
  @Matches(/^\+?[1-9]\d{6,14}$/, {
    message: 'phone must be a valid E.164-ish phone number',
  })
  phone?: string;
}
