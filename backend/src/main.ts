import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { existsSync } from 'fs';
import { join } from 'path';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module';

function frontendDistPath() {
  return join(__dirname, '..', '..', 'frontend', 'dist');
}

/** Serve the built React app from the API process so one host deploys both. */
function attachFrontend(app: NestExpressApplication) {
  const dist = frontendDistPath();
  const indexFile = join(dist, 'index.html');
  if (!existsSync(indexFile)) {
    return false;
  }

  app.useStaticAssets(dist);
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return next();
    }
    if (req.path.startsWith('/api')) {
      return next();
    }
    res.sendFile(indexFile);
  });
  return true;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  const allowedOrigins = (
    process.env.FRONTEND_URL || 'http://localhost:5173'
  )
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

  app.enableCors({
    origin: allowedOrigins,
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: true,
    }),
  );

  app.setGlobalPrefix('api');

  const config = new DocumentBuilder()
    .setTitle('Diil TMT WhatsApp Campaign API')
    .setDescription(
      'API for Diil TMT (Hyderabad) WhatsApp campaigns — payment reminders, live steel prices, and custom messages.',
    )
    .setVersion('1.0')
    .addBearerAuth()
    .build();

  const document = SwaggerModule.createDocument(app, config);
  SwaggerModule.setup('api/docs', app, document);

  const frontendAttached = attachFrontend(app);

  const port = process.env.PORT || 3000;
  await app.listen(port, '0.0.0.0');
  console.log(`Diil TMT API running on http://localhost:${port}`);
  console.log(`Swagger docs: http://localhost:${port}/api/docs`);
  if (frontendAttached) {
    console.log(`Diil TMT app running on http://localhost:${port}`);
  }
}

bootstrap();
