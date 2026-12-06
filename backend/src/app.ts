import { NestFactory } from '@nestjs/core';
import { ConfigService } from '@nestjs/config';
import { ShutdownSignal } from '@nestjs/common';
import { AppModule } from './app.module';
import { OpenApiService } from './infrastructure/openapi/openapi.service';
import { BodyValidationPipe } from './infrastructure/http/body-validation.pipe';

export async function createApplication() {
  const app = await NestFactory.create(AppModule, { return503OnClosing: true });
  app.enableShutdownHooks([ShutdownSignal.SIGINT, ShutdownSignal.SIGTERM]);
  // /metrics stays at the root, where Prometheus scrapes by default.
  app.setGlobalPrefix('api/v1', { exclude: ['metrics'] });
  app.useGlobalPipes(new BodyValidationPipe());
  // The React SPA runs on another port: allow its origin(s) and let the browser send the auth_token cookie.
  app.enableCors({
    origin: app
      .get(ConfigService)
      .getOrThrow<string>('CORS_ORIGIN')
      .split(',')
      .map((origin) => origin.trim())
      .filter(Boolean),
    credentials: true,
    exposedHeaders: ['Idempotent-Replayed'],
  });

  app.get(OpenApiService).setup(app);
  return app;
}
