import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import session from 'express-session';
import { GoogleAuthModule } from './auth/google/google-auth.module.js';

async function bootstrap() {
  const app = await NestFactory.create(GoogleAuthModule);
  const config = app.get(ConfigService);
  app.use(
    session({
      secret: config.getOrThrow<string>('SESSION_SECRET'),
      resave: false,
      saveUninitialized: false
    }));

  app.enableCors({
    origin: 'http://127.0.0.1:5173',
    credentials: true
  });

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
