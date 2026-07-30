/**
 * Canonical permission keys as `resource:action`.
 * Align seeded DB permissions with this list.
 */
export const PERMISSIONS = {
  // Users
  USERS_CREATE: 'users:create',
  USERS_READ: 'users:read',
  USERS_UPDATE: 'users:update',
  USERS_DELETE: 'users:delete',
  USERS_MANAGE: 'users:manage',
  USERS_BAN: 'users:ban',
  USERS_SUSPEND: 'users:suspend',

  // Roles & permissions
  ROLES_CREATE: 'roles:create',
  ROLES_READ: 'roles:read',
  ROLES_UPDATE: 'roles:update',
  ROLES_DELETE: 'roles:delete',
  ROLES_MANAGE: 'roles:manage',
  PERMISSIONS_READ: 'permissions:read',
  PERMISSIONS_MANAGE: 'permissions:manage',

  // Uploads
  UPLOADS_CREATE: 'uploads:create',
  UPLOADS_READ: 'uploads:read',
  UPLOADS_UPDATE: 'uploads:update',
  UPLOADS_DELETE: 'uploads:delete',
  UPLOADS_MANAGE: 'uploads:manage',

  // Notifications
  NOTIFICATIONS_CREATE: 'notifications:create',
  NOTIFICATIONS_READ: 'notifications:read',
  NOTIFICATIONS_UPDATE: 'notifications:update',
  NOTIFICATIONS_DELETE: 'notifications:delete',
  NOTIFICATIONS_SEND: 'notifications:send',
  NOTIFICATIONS_MANAGE: 'notifications:manage',

  // Settings
  SETTINGS_READ: 'settings:read',
  SETTINGS_UPDATE: 'settings:update',
  SETTINGS_MANAGE: 'settings:manage',

  // Admin / audit / analytics
  ADMIN_ACCESS: 'admin:access',
  AUDIT_READ: 'audit:read',
  AUDIT_MANAGE: 'audit:manage',
  ANALYTICS_READ: 'analytics:read',
  ANALYTICS_MANAGE: 'analytics:manage',

  // Sessions / devices
  SESSIONS_READ: 'sessions:read',
  SESSIONS_REVOKE: 'sessions:revoke',
  SESSIONS_MANAGE: 'sessions:manage',
} as const;

export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ALL_PERMISSIONS: Permission[] = Object.values(PERMISSIONS);
