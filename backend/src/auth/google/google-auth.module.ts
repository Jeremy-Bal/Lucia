import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GoogleAuthController } from './google-auth.controller.js';
import { GoogleAuthService } from './google-auth.service.js';

@Module({

    imports: [
        ConfigModule.forRoot({ envFilePath: '../.env' }),
    ],
    controllers: [GoogleAuthController],
    providers: [GoogleAuthService]
})
export class GoogleAuthModule { }
