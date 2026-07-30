import { PrismaClient, type Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { ALL_PERMISSIONS } from '../src/common/constants/permissions.constant';
import { ROLES } from '../src/common/constants/roles.constant';

const prisma = new PrismaClient();

const ROLE_PERMISSION_MAP: Record<string, string[]> = {
  [ROLES.SUPER_ADMIN]: [...ALL_PERMISSIONS],
  [ROLES.ADMIN]: ALL_PERMISSIONS.filter(
    (p) => !p.startsWith('roles:') || p === 'roles:read',
  ),
  [ROLES.MODERATOR]: [
    'users:read',
    'users:update',
    'users:suspend',
    'uploads:read',
    'uploads:delete',
    'notifications:read',
    'notifications:send',
    'audit:read',
    'analytics:read',
    'admin:access',
    'sessions:read',
    'sessions:revoke',
  ],
  [ROLES.USER]: [
    'users:read',
    'users:update',
    'uploads:create',
    'uploads:read',
    'uploads:delete',
    'notifications:read',
    'notifications:update',
    'settings:read',
    'sessions:read',
    'sessions:revoke',
  ],
};

async function seedPermissions() {
  for (const key of ALL_PERMISSIONS) {
    const [resource, action] = key.split(':');
    await prisma.permission.upsert({
      where: { resource_action: { resource, action } },
      create: {
        resource,
        action,
        description: `${action} on ${resource}`,
      },
      update: {},
    });
  }
}

async function seedRoles() {
  const descriptions: Record<string, string> = {
    [ROLES.SUPER_ADMIN]: 'Full platform access',
    [ROLES.ADMIN]: 'Administrative access',
    [ROLES.MODERATOR]: 'Moderation access',
    [ROLES.USER]: 'Standard user access',
  };

  for (const name of Object.values(ROLES)) {
    const role = await prisma.role.upsert({
      where: { name },
      create: {
        name,
        description: descriptions[name],
        isSystem: true,
      },
      update: { description: descriptions[name], isSystem: true },
    });

    const permissionKeys = ROLE_PERMISSION_MAP[name] ?? [];
    for (const key of permissionKeys) {
      const [resource, action] = key.split(':');
      const permission = await prisma.permission.findUnique({
        where: { resource_action: { resource, action } },
      });
      if (!permission) continue;

      await prisma.rolePermission.upsert({
        where: {
          roleId_permissionId: {
            roleId: role.id,
            permissionId: permission.id,
          },
        },
        create: { roleId: role.id, permissionId: permission.id },
        update: {},
      });
    }
  }
}

async function seedSuperAdmin() {
  const email = process.env.SEED_SUPER_ADMIN_EMAIL ?? 'admin@example.com';
  const password = process.env.SEED_SUPER_ADMIN_PASSWORD ?? 'ChangeMeAdmin123!';

  const passwordHash = await argon2.hash(password);
  const role = await prisma.role.findUniqueOrThrow({
    where: { name: ROLES.SUPER_ADMIN },
  });

  const user = await prisma.user.upsert({
    where: { email },
    create: {
      email,
      passwordHash,
      emailVerifiedAt: new Date(),
      status: 'ACTIVE',
      authProvider: 'LOCAL',
      profile: {
        create: {
          displayName: 'Super Admin',
          firstName: 'Super',
          lastName: 'Admin',
        },
      },
      preferences: { create: {} },
      privacySettings: { create: {} },
      roles: { create: { roleId: role.id } },
    },
    update: {
      passwordHash,
      status: 'ACTIVE',
      emailVerifiedAt: new Date(),
    },
  });

  await prisma.userRole.upsert({
    where: { userId_roleId: { userId: user.id, roleId: role.id } },
    create: { userId: user.id, roleId: role.id },
    update: {},
  });

  console.log(`Super admin ready: ${email}`);
}

async function seedSettings() {
  const defaults: Array<{
    key: string;
    value: Prisma.InputJsonValue;
    description: string;
    isPublic: boolean;
  }> = [
    {
      key: 'app.maintenance_mode',
      value: false,
      description: 'Toggle maintenance mode',
      isPublic: true,
    },
    {
      key: 'app.min_client_version',
      value: '1.0.0',
      description: 'Minimum supported client version',
      isPublic: true,
    },
    {
      key: 'uploads.allowed_mime_types',
      value: [
        'image/jpeg',
        'image/png',
        'image/webp',
        'video/mp4',
        'audio/mpeg',
        'application/pdf',
      ],
      description: 'Allowed upload MIME types',
      isPublic: false,
    },
  ];

  for (const setting of defaults) {
    await prisma.setting.upsert({
      where: { key: setting.key },
      create: setting,
      update: {
        value: setting.value,
        description: setting.description,
        isPublic: setting.isPublic,
      },
    });
  }
}

async function main() {
  console.log('Seeding database...');
  await seedPermissions();
  await seedRoles();
  await seedSuperAdmin();
  await seedSettings();
  console.log('Seed complete.');
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
