export type NodeEnv = 'development' | 'production' | 'test' | 'staging';

export interface AppConfig {
  app: {
    name: string;
    url: string;
    port: number;
    apiPrefix: string;
    nodeEnv: NodeEnv;
  };
  database: {
    url: string;
  };
  redis: {
    host: string;
    port: number;
    password: string | undefined;
    db: number;
    url: string | undefined;
  };
  jwt: {
    accessSecret: string;
    refreshSecret: string;
    accessExpiresIn: string;
    refreshExpiresIn: string;
  };
  cors: {
    origins: string[];
  };
  throttle: {
    ttl: number;
    limit: number;
  };
  storage: {
    provider: string;
    bucket: string;
    region: string;
    endpoint: string | undefined;
    accessKeyId: string | undefined;
    secretAccessKey: string | undefined;
    publicUrl: string | undefined;
    signedUrlExpires: number;
    maxSizeMb: number;
  };
  firebase: {
    projectId: string | undefined;
    clientEmail: string | undefined;
    privateKey: string | undefined;
  };
  apns: {
    keyId: string | undefined;
    teamId: string | undefined;
    bundleId: string | undefined;
    keyPath: string | undefined;
    production: boolean;
  };
  google: {
    clientId: string | undefined;
    clientSecret: string | undefined;
    callbackUrl: string | undefined;
  };
  apple: {
    clientId: string | undefined;
    teamId: string | undefined;
    keyId: string | undefined;
    privateKey: string | undefined;
    callbackUrl: string | undefined;
  };
  mail: {
    host: string | undefined;
    port: number;
    user: string | undefined;
    password: string | undefined;
    from: string;
  };
  twilio: {
    accountSid: string | undefined;
    authToken: string | undefined;
    fromNumber: string | undefined;
  };
  sentry: {
    dsn: string | undefined;
    environment: string;
  };
  swagger: {
    enabled: boolean;
    path: string;
  };
  otp: {
    length: number;
    expiresInSeconds: number;
  };
  cookie: {
    secure: boolean;
    sameSite: 'lax' | 'strict' | 'none';
  };
}

function parseBoolean(value: string | undefined, fallback: boolean): boolean {
  if (value === undefined || value === '') {
    return fallback;
  }
  return ['true', '1', 'yes', 'on'].includes(value.toLowerCase());
}

function parseNumber(value: string | undefined, fallback: number): number {
  if (value === undefined || value === '') {
    return fallback;
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function parseOrigins(value: string | undefined): string[] {
  if (!value || value.trim() === '') {
    return [];
  }
  return value
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
}

function normalizePrivateKey(value: string | undefined): string | undefined {
  if (!value) {
    return undefined;
  }
  return value.replace(/\\n/g, '\n');
}

export default (): AppConfig => {
  const nodeEnv = (process.env.NODE_ENV ?? 'development') as NodeEnv;
  const sameSiteRaw = (process.env.COOKIE_SAME_SITE ?? 'lax').toLowerCase();
  const sameSite: AppConfig['cookie']['sameSite'] =
    sameSiteRaw === 'strict' || sameSiteRaw === 'none' ? sameSiteRaw : 'lax';

  return {
    app: {
      name: process.env.APP_NAME ?? 'BackendPlatform',
      url: process.env.APP_URL ?? 'http://localhost:3000',
      port: parseNumber(process.env.PORT, 3000),
      apiPrefix: process.env.API_PREFIX ?? 'api/v1',
      nodeEnv,
    },
    database: {
      url: process.env.DATABASE_URL ?? '',
    },
    redis: {
      host: process.env.REDIS_HOST ?? 'localhost',
      port: parseNumber(process.env.REDIS_PORT, 6379),
      password: process.env.REDIS_PASSWORD || undefined,
      db: parseNumber(process.env.REDIS_DB, 0),
      url: process.env.REDIS_URL || undefined,
    },
    jwt: {
      accessSecret: process.env.JWT_ACCESS_SECRET ?? '',
      refreshSecret: process.env.JWT_REFRESH_SECRET ?? '',
      accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN ?? '15m',
      refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN ?? '30d',
    },
    cors: {
      origins: parseOrigins(process.env.CORS_ORIGINS),
    },
    throttle: {
      ttl: parseNumber(process.env.THROTTLE_TTL, 60),
      limit: parseNumber(process.env.THROTTLE_LIMIT, 100),
    },
    storage: {
      provider: process.env.STORAGE_PROVIDER ?? 's3',
      bucket: process.env.STORAGE_BUCKET ?? 'backend-platform',
      region: process.env.STORAGE_REGION ?? 'auto',
      endpoint: process.env.STORAGE_ENDPOINT || undefined,
      accessKeyId: process.env.STORAGE_ACCESS_KEY_ID || undefined,
      secretAccessKey: process.env.STORAGE_SECRET_ACCESS_KEY || undefined,
      publicUrl: process.env.STORAGE_PUBLIC_URL || undefined,
      signedUrlExpires: parseNumber(
        process.env.STORAGE_SIGNED_URL_EXPIRES,
        3600,
      ),
      maxSizeMb: parseNumber(process.env.UPLOAD_MAX_SIZE_MB, 50),
    },
    firebase: {
      projectId: process.env.FIREBASE_PROJECT_ID || undefined,
      clientEmail: process.env.FIREBASE_CLIENT_EMAIL || undefined,
      privateKey: normalizePrivateKey(process.env.FIREBASE_PRIVATE_KEY),
    },
    apns: {
      keyId: process.env.APNS_KEY_ID || undefined,
      teamId: process.env.APNS_TEAM_ID || undefined,
      bundleId: process.env.APNS_BUNDLE_ID || undefined,
      keyPath: process.env.APNS_KEY_PATH || undefined,
      production: parseBoolean(process.env.APNS_PRODUCTION, false),
    },
    google: {
      clientId: process.env.GOOGLE_CLIENT_ID || undefined,
      clientSecret: process.env.GOOGLE_CLIENT_SECRET || undefined,
      callbackUrl: process.env.GOOGLE_CALLBACK_URL || undefined,
    },
    apple: {
      clientId: process.env.APPLE_CLIENT_ID || undefined,
      teamId: process.env.APPLE_TEAM_ID || undefined,
      keyId: process.env.APPLE_KEY_ID || undefined,
      privateKey: normalizePrivateKey(process.env.APPLE_PRIVATE_KEY),
      callbackUrl: process.env.APPLE_CALLBACK_URL || undefined,
    },
    mail: {
      host: process.env.MAIL_HOST || undefined,
      port: parseNumber(process.env.MAIL_PORT, 587),
      user: process.env.MAIL_USER || undefined,
      password: process.env.MAIL_PASSWORD || undefined,
      from: process.env.MAIL_FROM ?? 'Backend Platform <noreply@example.com>',
    },
    twilio: {
      accountSid: process.env.TWILIO_ACCOUNT_SID || undefined,
      authToken: process.env.TWILIO_AUTH_TOKEN || undefined,
      fromNumber: process.env.TWILIO_FROM_NUMBER || undefined,
    },
    sentry: {
      dsn: process.env.SENTRY_DSN || undefined,
      environment: process.env.SENTRY_ENVIRONMENT ?? nodeEnv,
    },
    swagger: {
      enabled: parseBoolean(
        process.env.SWAGGER_ENABLED,
        nodeEnv !== 'production',
      ),
      path: process.env.SWAGGER_PATH ?? 'docs',
    },
    otp: {
      length: parseNumber(process.env.OTP_LENGTH, 6),
      expiresInSeconds: parseNumber(process.env.OTP_EXPIRES_IN_SECONDS, 300),
    },
    cookie: {
      secure: parseBoolean(process.env.COOKIE_SECURE, nodeEnv === 'production'),
      sameSite,
    },
  };
};
