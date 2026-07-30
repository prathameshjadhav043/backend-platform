import { SetMetadata } from '@nestjs/common';
import type { Permission } from '../constants/permissions.constant';

export const PERMISSIONS_KEY = 'permissions';

/**
 * Requires the authenticated user to have all listed permissions.
 */
export const Permissions = (...permissions: Permission[]) =>
  SetMetadata(PERMISSIONS_KEY, permissions);
