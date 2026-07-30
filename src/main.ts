import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import helmet from 'helmet';
import compression from 'compression';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module';
import type { AppConfig } from './config/configuration';

async function bootstrap() {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });

  const config = app.get(ConfigService);
  const logger = app.get(Logger);
  app.useLogger(logger);

  const apiPrefix = config.get<string>('app.apiPrefix') ?? 'api/v1';
  const port = config.get<number>('app.port') ?? 3000;
  const appName = config.get<string>('app.name') ?? 'BackendPlatform';
  const corsOrigins = config.get<string[]>('cors.origins') ?? ['*'];
  const swaggerEnabled = config.get<boolean>('swagger.enabled') ?? true;
  const swaggerPath = config.get<string>('swagger.path') ?? 'docs';
  const nodeEnv = config.get<AppConfig['app']['nodeEnv']>('app.nodeEnv');

  // Version is baked into API_PREFIX (default: api/v1)
  app.setGlobalPrefix(apiPrefix);

  app.use(helmet());
  app.use(compression());
  app.use(cookieParser());

  app.enableCors({
    origin: corsOrigins.includes('*') ? true : corsOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Request-Id'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  app.enableShutdownHooks();

  if (swaggerEnabled) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle(`${appName} API`)
      .setDescription(
        'Production-ready modular backend platform for React Native, Unity, Web, Admin, and AI apps.',
      )
      .setVersion('1.0.0')
      .addBearerAuth(
        { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' },
        'access-token',
      )
      .addTag('Auth')
      .addTag('Users')
      .addTag('Uploads')
      .addTag('Notifications')
      .addTag('Admin')
      .addTag('Settings')
      .addTag('Analytics')
      .addTag('Health')
      .build();

    const document = SwaggerModule.createDocument(app, swaggerConfig);
    SwaggerModule.setup(swaggerPath, app, document, {
      swaggerOptions: { persistAuthorization: true },
    });
  }

  // Optional Sentry — soft-fail if DSN missing
  const sentryDsn = config.get<string>('sentry.dsn');
  if (sentryDsn) {
    try {
      const Sentry = await import('@sentry/node');
      Sentry.init({
        dsn: sentryDsn,
        environment:
          config.get<string>('sentry.environment') ?? nodeEnv ?? 'development',
        tracesSampleRate: nodeEnv === 'production' ? 0.1 : 1.0,
      });
      logger.log('Sentry initialized');
    } catch (err) {
      logger.warn(`Sentry init skipped: ${(err as Error).message}`);
    }
  }

  await app.listen(port);
  logger.log(`${appName} listening on :${port} [${nodeEnv}]`);
  logger.log(`API prefix: /${apiPrefix}`);
  if (swaggerEnabled) {
    logger.log(`Swagger: http://localhost:${port}/${swaggerPath}`);
  }
}

void bootstrap();
