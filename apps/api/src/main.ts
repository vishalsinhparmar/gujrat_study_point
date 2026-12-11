import 'reflect-metadata';
import 'dotenv/config';
import type {IncomingMessage, ServerResponse} from 'node:http';
import {ConsoleLogger, Logger, ValidationPipe, VersioningType} from '@nestjs/common';
import {NestFactory} from '@nestjs/core';
import type {NestExpressApplication} from '@nestjs/platform-express';
import {DocumentBuilder, SwaggerModule} from '@nestjs/swagger';
import helmet from 'helmet';
import {AppModule} from './app.module';
import {readConfig} from './config';

export async function createApp(docs = false) {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {logger: new ConsoleLogger({json: true})});
  app.disable('x-powered-by');
  app.use(helmet());
  app.use((_request: IncomingMessage, response: ServerResponse, next: () => void) => {
    response.setHeader('X-Robots-Tag', 'noindex, nofollow');
    next();
  });
  app.setGlobalPrefix('api');
  app.enableVersioning({type: VersioningType.URI});
  app.useGlobalPipes(new ValidationPipe({transform: true, whitelist: true, forbidNonWhitelisted: true}));
  app.enableShutdownHooks();

  if (docs) {
    const config = new DocumentBuilder()
      .setTitle('Gujarati Study Point API')
      .setDescription('Read published Gujarati and English content.')
      .setVersion('1')
      .build();
    SwaggerModule.setup('api/docs', app, () => SwaggerModule.createDocument(app, config), {ui: false});
  }
  return app;
}

async function bootstrap() {
  const config = readConfig();
  const app = await createApp(config.docs);
  await app.listen(config.port, config.host);
}

if (require.main === module) {
  void bootstrap().catch((error: unknown) => {
    Logger.error(error instanceof Error ? error.message : 'API startup failed.', undefined, 'Bootstrap');
    process.exitCode = 1;
  });
}
