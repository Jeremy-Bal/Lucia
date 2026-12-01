import { NestFactory } from '@nestjs/core';
import { GoogleAuthModule } from './auth/google/google-auth.module.js';
async function bootstrap() {
    const app = await NestFactory.create(GoogleAuthModule);
    await app.listen(process.env.PORT ?? 3000);
}
await bootstrap();
//# sourceMappingURL=main.js.map