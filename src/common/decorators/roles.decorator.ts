import { SetMetadata } from '@nestjs/common';
import type { RoleName } from '../constants/roles.constant';

export const ROLES_KEY = 'roles';

/**
 * Requires the authenticated user to have at least one of the given roles.
 */
export const Roles = (...roles: RoleName[]) => SetMetadata(ROLES_KEY, roles);
