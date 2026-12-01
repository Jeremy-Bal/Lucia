import { NestFactory } from '@nestjs/core';
import { AppModule } from './auth/google/google-auth.module.ts';
async function bootstrap() {
    const app = await NestFactory.create(AppModule);
    await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
//# sourceMappingURL=main.js.map