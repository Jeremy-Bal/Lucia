import { BadGatewayException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

interface VideoSnippet {
    title: string;
    channelTitle: string;
    thumbnails?: {
        medium?: { url: string };
        default?: { url: string };
    };
}

export interface Video {
    id: string;
    title: string;
    channel: string;
    thumbnail?: string;
}

interface SearchResult {
    items: Array<{ id: { videoId: string }; snippet: VideoSnippet; }>;
}

interface PlaylistResult {
    nextPageToken?: string;
    items: Array<{ contentDetails: { videoId: string }; snippet: VideoSnippet & { videoOwnerChannelTitle?: string }; status: { privacyStatus: string }; }>;
}

@Injectable()
export class YouTubeService {
    constructor(private readonly configService: ConfigService) { }

    public async search(query: string): Promise<Video[]> {
        const data = await this._request<SearchResult>('search', {
            part: 'snippet',
            type: 'video',
            videoCategoryId: '10',
            videoEmbeddable: 'true',
            videoSyndicated: 'true',
            maxResults: '12',
            q: query
        });

        return data.items.map(item => this._toVideo(item.id.videoId, item.snippet));
    }

    public async playlist(playlistId: string): Promise<Video[]> {
        const videos: Video[] = [];
        let pageToken: string | undefined;

        do {
            const params: Record<string, string> = {
                part: 'snippet,contentDetails,status',
                playlistId,
                maxResults: '50'
            };

            if (pageToken) params.pageToken = pageToken;

            const data = await this._request<PlaylistResult>('playlistItems', params);

            for (const item of data.items) {
                if (item.status.privacyStatus === 'private' || !item.snippet.thumbnails) continue;

                videos.push(this._toVideo(
                    item.contentDetails.videoId,
                    item.snippet,
                    item.snippet.videoOwnerChannelTitle
                ));
            }

            pageToken = data.nextPageToken;
        } while (pageToken);

        return videos;
    }

    private _toVideo(id: string, snippet: VideoSnippet, channel = snippet.channelTitle): Video {
        return {
            id,
            title: snippet.title,
            channel,
            thumbnail: snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url
        };
    }

    private async _request<T>(
        resource: 'search' | 'playlistItems',
        params: Record<string, string>
    ): Promise<T> {
        const key = this.configService.get<string>('YOUTUBE_API_KEY');

        if (!key) {
            throw new ServiceUnavailableException('YOUTUBE_API_KEY manque dans le .env');
        }

        const url = new URL(`https://www.googleapis.com/youtube/v3/${resource}`);
        url.search = new URLSearchParams({ ...params, key }).toString();

        const response = await fetch(url, {
            signal: AbortSignal.timeout(10000)
        }).catch(() => {
            throw new BadGatewayException('YouTube est inaccessible.');
        });

        if (resource === 'playlistItems' && response.status === 404) {
            throw new NotFoundException('Playlist YouTube introuvable.');
        }

        if (response.status === 403 || response.status === 429) {
            throw new ServiceUnavailableException('YouTube refuse la requête. Vérifie la clé et le quota.');
        }

        if (!response.ok) {
            throw new BadGatewayException('La requête YouTube a échoué.');
        }

        return await response.json() as T;
    }
}