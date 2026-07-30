import { Controller, Get, Query } from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiPropertyOptional,
  ApiTags,
} from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';
import { ROLES } from '../../common/constants/roles.constant';
import { Roles } from '../../common/decorators/roles.decorator';
import { AnalyticsService } from './analytics.service';

class AnalyticsPeriodQueryDto {
  @ApiPropertyOptional({ default: 30, minimum: 1, maximum: 365 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(365)
  days?: number = 30;
}

@ApiTags('Analytics')
@ApiBearerAuth()
@Controller('analytics')
@Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
export class AnalyticsController {
  constructor(private readonly analyticsService: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Platform analytics overview' })
  async overview(@Query() query: AnalyticsPeriodQueryDto) {
    return this.analyticsService.overview(query.days ?? 30);
  }

  @Get('user-growth')
  @ApiOperation({ summary: 'Daily new-user growth series' })
  async userGrowth(@Query() query: AnalyticsPeriodQueryDto) {
    return this.analyticsService.userGrowth(query.days ?? 30);
  }

  @Get('uploads')
  @ApiOperation({ summary: 'Upload volume and size aggregations' })
  async uploads(@Query() query: AnalyticsPeriodQueryDto) {
    return this.analyticsService.uploadStats(query.days ?? 30);
  }
}
