import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GoogleAuthController } from './google-auth.controller';
import { GoogleAuthService } from './google-auth.service';

@Module({
    imports: [ConfigModule],
    controllers: [GoogleAuthController],
    providers: [GoogleAuthService]
})
export class GoogleAuthModule {}
