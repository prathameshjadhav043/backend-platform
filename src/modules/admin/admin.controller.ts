import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { ROLES } from '../../common/constants/roles.constant';
import {
  CurrentUser,
  type AuthUser,
} from '../../common/decorators/current-user.decorator';
import { Roles } from '../../common/decorators/roles.decorator';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';
import { AdminService } from './admin.service';
import { AssignRoleDto } from './dto/assign-role.dto';
import { BanUserDto } from './dto/ban-user.dto';
import { SearchUsersDto } from './dto/search-users.dto';
import { SuspendUserDto } from './dto/suspend-user.dto';

@ApiTags('Admin')
@ApiBearerAuth()
@Controller('admin')
export class AdminController {
  constructor(private readonly adminService: AdminService) {}

  @Get('dashboard')
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'Admin dashboard stats' })
  async dashboard() {
    return this.adminService.getDashboardStats();
  }

  @Get('users')
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.MODERATOR)
  @ApiOperation({ summary: 'Search and list users' })
  async searchUsers(@Query() query: SearchUsersDto) {
    return this.adminService.searchUsers(query);
  }

  @Post('users/:id/ban')
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'Ban a user' })
  async banUser(
    @Param('id') id: string,
    @Body() dto: BanUserDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.adminService.banUser(id, dto, actor?.id);
  }

  @Post('users/:id/suspend')
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'Suspend a user' })
  async suspendUser(
    @Param('id') id: string,
    @Body() dto: SuspendUserDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.adminService.suspendUser(id, dto, actor?.id);
  }

  @Post('users/:id/restore')
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'Restore a banned/suspended user' })
  async restoreUser(
    @Param('id') id: string,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.adminService.restoreUser(id, actor?.id);
  }

  @Patch('users/:id/roles')
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'Assign roles to a user' })
  async assignRoles(
    @Param('id') id: string,
    @Body() dto: AssignRoleDto,
    @CurrentUser() actor: AuthUser,
  ) {
    return this.adminService.assignRoles(id, dto, actor?.id);
  }

  @Get('audit-logs')
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'List audit logs' })
  async auditLogs(@Query() query: PaginationQueryDto) {
    return this.adminService.listAuditLogs(query);
  }

  @Get('app-logs')
  @Roles(ROLES.SUPER_ADMIN, ROLES.ADMIN)
  @ApiOperation({ summary: 'List application logs' })
  async appLogs(@Query() query: PaginationQueryDto) {
    return this.adminService.listAppLogs(query);
  }
}
