import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import session from 'express-session';
import { AppModule } from './app.module.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);
  const config = app.get(ConfigService);
  app.use(
    session({
      secret: config.getOrThrow<string>('SESSION_SECRET'),
      resave: false,
      saveUninitialized: false
    }));

  app.enableCors({
    origin: [
      'http://127.0.0.1:5173',
      'https://luciayoutube.netlify.app'
    ],
    credentials: true
  });

  await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
