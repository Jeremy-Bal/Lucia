import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { YouTubeController } from './youtube.controller.js';
import { YouTubeService } from './youtube.service.js';

@Module({
    imports: [
        ConfigModule.forRoot({ envFilePath: '../.env' }),
    ],
    controllers: [YouTubeController],
    providers: [YouTubeService]
})
export class YoutubeModule { }
