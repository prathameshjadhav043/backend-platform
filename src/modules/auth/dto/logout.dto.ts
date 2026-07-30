import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsOptional, IsString, MinLength } from 'class-validator';

export class LogoutDto {
  @ApiPropertyOptional({ description: 'Refresh token to revoke' })
  @IsOptional()
  @IsString()
  @MinLength(32)
  refreshToken?: string;

  @ApiPropertyOptional({
    description: 'Revoke all sessions and refresh tokens for the user',
    default: false,
  })
  @IsOptional()
  @IsBoolean()
  allDevices?: boolean;
}
