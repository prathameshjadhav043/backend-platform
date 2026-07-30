import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsBoolean, IsIn, IsOptional } from 'class-validator';

export class UpdatePrivacyDto {
  @ApiPropertyOptional({
    enum: ['public', 'private', 'friends'],
    example: 'private',
  })
  @IsOptional()
  @IsIn(['public', 'private', 'friends'])
  profileVisibility?: 'public' | 'private' | 'friends';

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  showEmail?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  showPhone?: boolean;

  @ApiPropertyOptional({ example: true })
  @IsOptional()
  @IsBoolean()
  allowSearch?: boolean;

  @ApiPropertyOptional({ example: false })
  @IsOptional()
  @IsBoolean()
  dataSharingConsent?: boolean;
}
