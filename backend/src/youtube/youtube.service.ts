import { BadGatewayException, BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { decode } from 'html-entities';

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
    duration?: string;
}

interface SearchResult {
    items: Array<{ id: { videoId: string }; snippet: VideoSnippet; }>;
    nextPageToken?: string;
    prevPageToken?: string;
}

export interface SearchPage {
    videos: Video[];
    nextPageToken?: string;
    prevPageToken?: string;
}

interface DurationResult {
    items: Array<{ id: string; contentDetails: { duration: string } }>;
}

interface PlaylistResult {
    nextPageToken?: string;
    items: Array<{ contentDetails: { videoId: string }; snippet: VideoSnippet & { videoOwnerChannelTitle?: string }; status: { privacyStatus: string }; }>;
}

interface VideoDetailsResult {
    items: Array<{ snippet: { description: string }; statistics: { viewCount?: string; likeCount?: string }; }>;
}

interface CommentSnippet {
    authorDisplayName: string;
    authorProfileImageUrl: string;
    textDisplay: string;
    likeCount: number;
    publishedAt: string;
}

interface VideoCommentsResult {
    items: Array<{ snippet: { topLevelComment: { id: string; snippet: CommentSnippet; }; }; }>;
}

interface SearchCacheEntry {
    result: Promise<SearchPage>;
    expiresAt: number;
}

const SEARCH_CACHE_TTL_MS = 60_000;
const SEARCH_CACHE_MAX_ENTRIES = 100;
const SEARCH_BATCH_SIZE = '25';

@Injectable()
export class YouTubeService {
    private readonly _searchCache = new Map<string, SearchCacheEntry>();

    public constructor(private readonly _configService: ConfigService) { }

    public async suggestions(query: string): Promise<Array<string>> {
        if (typeof query !== 'string') return [];

        const value = query.trim();
        if (value.length < 2 || value.length > 200) return [];

        const params = new URLSearchParams({
            client: 'firefox',
            ds: 'yt',
            hl: 'fr',
            ie: 'utf-8',
            oe: 'utf-8',
            q: value
        });

        try {
            const response = await fetch(`https://suggestqueries.google.com/complete/search?${params}`, {
                signal: AbortSignal.timeout(2500)
            });

            if (!response.ok) return [];

            const data: unknown = await response.json();
            if (!Array.isArray(data) || !Array.isArray(data[1])) return [];

            const suggestions = data[1].filter(
                (item: unknown): item is string =>
                    typeof item === 'string' && item.trim().length > 0 && item.length <= 200
            );

            return [...new Set(suggestions)].slice(0, 8);
        } catch {
            return [];
        }
    }

    public async search(query: unknown, pageToken?: unknown): Promise<Video[] | SearchPage> {
        const value = typeof query === 'string' ? query.trim() : '';
        if (!value || value.length > 200) {
            throw new BadRequestException('La recherche doit contenir entre 1 et 200 caractères.');
        }

        if (pageToken !== undefined && (typeof pageToken !== 'string' || pageToken.length > 1024)) {
            throw new BadRequestException('Page de résultats invalide.');
        }

        const key = JSON.stringify([value, pageToken]);
        const page = await this._getSearchPage(key, value, pageToken);
        return pageToken === undefined ? page.videos : page;
    }

    private async _getSearchPage(key: string, query: string, pageToken?: string): Promise<SearchPage> {
        const cached = this._searchCache.get(key);
        if (cached && cached.expiresAt > Date.now()) return cached.result;

        this._searchCache.delete(key);
        if (this._searchCache.size >= SEARCH_CACHE_MAX_ENTRIES) {
            const oldest = this._searchCache.keys().next().value;
            if (oldest !== undefined) this._searchCache.delete(oldest);
        }

        const entry: SearchCacheEntry = {
            result: this._searchYouTube(query, pageToken),
            expiresAt: Infinity
        };
        this._searchCache.set(key, entry);

        try {
            const page = await entry.result;
            entry.expiresAt = Date.now() + SEARCH_CACHE_TTL_MS;
            return page;
        } catch (error) {
            if (this._searchCache.get(key) === entry) this._searchCache.delete(key);
            throw error;
        }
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

    public async videoDetails(videoId: string) {
        this._validateVideoId(videoId);

        const data = await this._request<VideoDetailsResult>('videos', {
            part: 'snippet,statistics',
            id: videoId
        });

        const video = data.items[0];
        if (!video) throw new NotFoundException('Vidéo YouTube introuvable.');

        return {
            description: video.snippet.description,
            views: video.statistics.viewCount,
            likes: video.statistics.likeCount
        };
    }

    public async videoComments(videoId: string) {
        this._validateVideoId(videoId);

        const data = await this._request<VideoCommentsResult>('commentThreads', {
            part: 'snippet',
            videoId,
            maxResults: '20',
            order: 'relevance',
            textFormat: 'plainText'
        });

        return data.items.map(({ snippet: { topLevelComment: comment } }) => ({
            id: comment.id,
            author: comment.snippet.authorDisplayName,
            avatar: comment.snippet.authorProfileImageUrl,
            text: comment.snippet.textDisplay,
            likes: comment.snippet.likeCount,
            publishedAt: comment.snippet.publishedAt
        }));
    }

    private async _searchYouTube(query: string, pageToken?: string): Promise<SearchPage> {
        const data = await this._request<SearchResult>('search', {
            part: 'snippet',
            type: 'video',
            videoCategoryId: '10',
            videoEmbeddable: 'true',
            videoSyndicated: 'true',
            maxResults: pageToken === undefined ? '12' : SEARCH_BATCH_SIZE,
            ...(pageToken ? { pageToken } : {}),
            q: query
        });

        const videos = data.items
            .filter(item => item.id.videoId)
            .map(item => this._toVideo(item.id.videoId, item.snippet));

        const page: SearchPage = { videos, nextPageToken: data.nextPageToken, prevPageToken: data.prevPageToken };
        if (!videos.length) return page;

        const details = await this._request<DurationResult>('videos', {
            part: 'contentDetails',
            id: videos.map(video => video.id).join(','),
            fields: 'items(id,contentDetails/duration)'
        }).catch(() => null);

        if (!details) return page;

        const durations = new Map(details.items.map(item => [item.id, item.contentDetails.duration]));

        page.videos = videos.map(video => {
            const duration = durations.get(video.id);
            return duration ? { ...video, duration } : video;
        });
        return page;
    }

    private _validateVideoId(videoId: string): void {
        if (!/^[\w-]{11}$/.test(videoId)) {
            throw new BadRequestException('Identifiant vidéo invalide.');
        }
    }

    private _toVideo(id: string, snippet: VideoSnippet, channel = snippet.channelTitle): Video {
        return {
            id,
            title: decode(snippet.title),
            channel: decode(channel),
            thumbnail: snippet.thumbnails?.medium?.url ?? snippet.thumbnails?.default?.url
        };
    }

    private async _request<T>(
        resource: 'search' | 'playlistItems' | 'videos' | 'commentThreads',
        params: Record<string, string>
    ): Promise<T> {
        const key = this._configService.get<string>('YOUTUBE_API_KEY');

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

        if (resource === 'commentThreads' && response.status === 403) {
            const body = await response.json().catch(() => null);
            const reasons: Array<{ reason?: string }> = body?.error?.errors ?? [];

            if (reasons.some(error => error.reason === 'commentsDisabled')) {
                throw new NotFoundException('Les commentaires sont désactivés pour cette vidéo.');
            }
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
