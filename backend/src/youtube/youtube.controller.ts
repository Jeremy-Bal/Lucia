import { Controller, Get, Param, Query } from '@nestjs/common';
import { YouTubeService } from './youtube.service.js';

@Controller('youtube')
export class YouTubeController {
    public constructor(private readonly _youtubeService: YouTubeService) {}

    @Get('search')
    public search(@Query('q') query: string) {
        return this._youtubeService.search(query);
    }

    @Get('playlist/:playlistId')
    public playlist(@Param('playlistId') playlistId: string) {
        return this._youtubeService.playlist(playlistId);
    }
}