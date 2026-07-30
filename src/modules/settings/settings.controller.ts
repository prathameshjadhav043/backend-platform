import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Put,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiProperty,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import {
  Allow,
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
} from 'class-validator';
import { ROLES } from '../../common/constants/roles.constant';
import {
  CurrentUser,
  type AuthUser,
} from '../../common/decorators/current-user.decorator';
import { Public } from '../../common/decorators/public.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { SettingsService } from './settings.service';

class UpsertSettingBodyDto {
  @ApiProperty({ example: 'app.maintenanceMode' })
  @IsString()
  @MaxLength(200)
  key!: string;

  @ApiProperty({
    description: 'JSON-serializable value',
    example: false,
  })
  @Allow()
  value!: unknown;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isPublic?: boolean;
}

@ApiTags('Settings')
@Controller('settings')
export class SettingsController {
  constructor(private readonly settingsService: SettingsService) {}

  @Get('public')
  @Public()
  @ApiOperation({ summary: 'Get publicly readable settings' })
  async getPublic() {
    return this.settingsService.getPublicSettings();
  }

  @Get()
  @ApiBearerAuth()
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'List all settings (admin)' })
  async getAll() {
    return this.settingsService.getAll();
  }

  @Get(':key')
  @ApiBearerAuth()
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'Get a setting by key (admin)' })
  async getByKey(@Param('key') key: string) {
    return this.settingsService.getByKey(key);
  }

  @Put()
  @ApiBearerAuth()
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'Create or update a setting (admin)' })
  async upsert(
    @Body() dto: UpsertSettingBodyDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.settingsService.upsert(dto, user?.id);
  }

  @Delete(':key')
  @ApiBearerAuth()
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'Delete a setting (admin)' })
  async remove(
    @Param('key') key: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.settingsService.remove(key, user?.id);
  }
}
