import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { GoogleAuthModule } from './auth/google/google-auth.module.js';
import { YoutubeModule } from './youtube/youtube.module.js';

@Module({
    imports: [
        ConfigModule.forRoot({
            isGlobal: true,
            envFilePath: process.env.NODE_ENV === 'production'
                ? '../.env.production'
                : '../.env.development'
        }),
        GoogleAuthModule,
        YoutubeModule
    ]
})
export class AppModule { }