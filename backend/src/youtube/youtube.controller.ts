import { Controller, Get, Param, Query } from '@nestjs/common';
import { YouTubeService } from './youtube.service.js';

@Controller('youtube')
export class YouTubeController {
    public constructor(private readonly _youtubeService: YouTubeService) { }

    @Get('suggestions')
    public suggestions(@Query('q') query: string) {
        return this._youtubeService.suggestions(query);
    }

    @Get('search')
    public search(@Query('q') query: unknown) {
        return this._youtubeService.search(query);
    }

    @Get('playlist/:playlistId')
    public playlist(@Param('playlistId') playlistId: string) {
        return this._youtubeService.playlist(playlistId);
    }
    @Get('video/:videoId')
    public videoDetails(@Param('videoId') videoId: string) {
        return this._youtubeService.videoDetails(videoId);
    }

    @Get('video/:videoId/comments')
    public videoComments(@Param('videoId') videoId: string) {
        return this._youtubeService.videoComments(videoId);
    }
}
