import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { YouTubePlayer } from 'react-youtube';
import YouTube from 'react-youtube';
import type { CommunityTrack } from '../../community';
import { useSearchParams } from 'react-router';
import { RoomTools } from '../Components/RoomTools';
import type { Scene } from '../../auroraSettings';
import { SearchResults } from '../Components/SearchResults';
import { TrackDetails } from '../Components/TrackDetails';
import type { YouTubeVideo } from '../../youtube.types';

interface ListeningRoomProps {
    getSky: () => Scene | null;
    term: string;
    scene?: CommunityTrack | undefined;
}

interface SavedTrack {
    sourceId?: string;
    term: string;
    sceneId: string | null;
    video: YouTubeVideo | null;
    position?: number;
    playing?: boolean;
    queue?: Array<YouTubeVideo>;
    queueOpen?: boolean;
}

const savedTrackKey = 'lucia.listening.track';
const savedAudioKey = 'lucia.listening.audio';

const playerOptions = {
    width: '100%',
    height: '100%',
    playerVars: {
        autoplay: 0 as const,
        controls: 0 as const,
        playsinline: 1 as const
    }
};

function formatTime(seconds: number): string {
    const total = Math.floor(seconds);
    const minutes = Math.floor(total / 60);
    const remainingSeconds = String(total % 60).padStart(2, '0');

    return `${minutes}:${remainingSeconds}`;
}

const transportShape = (
    <g fill="currentColor" stroke="none">
        <rect width="24" height="24" />
        <rect width="24" height="24" />
    </g>
);

const skipShape = (
    <g fill="currentColor" stroke="none">
        <path d="M3 4v16l14-8z" />
        <path d="M3 4v16l14-8z" opacity="0" />
        <rect x="18.5" y="4" width="2.5" height="16" />
    </g>
);

const playbackIcons = {
    shuffle: (
        <>
            <path pathLength="1" d="M2 6h3c5.5 0 7.5 12 13 12h4" />
            <path pathLength="1" d="M2 18h3c5.5 0 7.5-12 13-12h4" />
            <path d="M19 15l3 3-3 3M19 3l3 3-3 3" />
        </>
    ),
    previous: <g transform="translate(24 0) scale(-1 1)">{skipShape}</g>,
    play: transportShape,
    pause: transportShape,
    next: skipShape,
    repeat: (
        <>
            <path pathLength="1" d="M2 12V9a4 4 0 0 1 4-4h15" />
            <path pathLength="1" d="M22 12v3a4 4 0 0 1-4 4H3" />
            <path d="M18 2l3 3-3 3M6 16l-3 3 3 3" />
        </>
    ),
    volume: (
        <>
            <path d="M2 9h4l5-4v14l-5-4H2z" />
            <path d="M15 8a6 6 0 0 1 0 8" />
            <path d="M18 5a10 10 0 0 1 0 14" />
        </>
    ),
    muted: (
        <>
            <path d="M2 9h4l5-4v14l-5-4H2z" />
            <path pathLength="1" d="M15 9l6 6" />
            <path pathLength="1" d="M21 9l-6 6" />
        </>
    ),
    queue: (
        <>
            <path d="M2 4h20" />
            <path d="M2 11h11" />
            <path d="M2 18h11" />
            <path d="M16 8v11l7-5.5z" />
        </>
    ),
    fullscreen: (
        <>
            <path d="M9 9 4 4m0 7V4h7" />
            <path d="m15 15 5 5m0-7v7h-7" />
        </>
    ),
    exitFullscreen: (
        <>
            <path d="m4 4 5 5M3 9h6V3" />
            <path d="m20 20-5-5m6 0h-6v6" />
        </>
    )
};

function PlaybackIcon({ name }: { name: keyof typeof playbackIcons }) {
    return (
        <svg
            className="playback-bar__icon"
            data-icon={name}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth={1.8}
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            focusable="false"
        >
            {playbackIcons[name]}
        </svg>
    );
}

export function ListeningRoom({ term, scene, getSky }: ListeningRoomProps) {
    const playerRef = useRef<YouTubePlayer | null>(null);
    const roomRef = useRef<HTMLElement>(null);
    const sceneId = scene?.id ?? null;

    const [params] = useSearchParams();
    const sharedId = params.get('track') ?? '';
    const shared = /^[a-zA-Z0-9_-]{11}$/.test(sharedId);
    const [shareUrl, setShareUrl] = useState('');
    const [copied, setCopied] = useState(false);
    const fade = useRef(1);
    const [preview, setPreview] = useState<number | null>(null);

    function shareRoom() {
        if (!activeVideo) return;
        const values = new URLSearchParams({
            track: activeVideo.id,
            title: activeVideo.title,
            channel: activeVideo.channel
        });
        if (sceneId) values.set('scene', sceneId);
        const sky = getSky();
        if (sky) values.set('sky', JSON.stringify(sky));
        const link = new URL(window.location.pathname, window.location.origin);
        link.hash = '/ecoute?' + values.toString();
        setCopied(false);
        setShareUrl(link.href);
        navigator.clipboard?.writeText(link.href).then(() => setCopied(true)).catch(() => setCopied(false));
    }

    const [savedTrack] = useState<SavedTrack | null>(() => {
        try {
            const stored = sessionStorage.getItem(savedTrackKey);
            const saved: SavedTrack | null = stored ? JSON.parse(stored) : null;
            if ((saved?.sourceId ?? '') === sharedId && saved?.term === term && saved.sceneId === sceneId) {
                const video = saved.video;
                if (video === null || (typeof video?.id === 'string' && typeof video.title === 'string' && typeof video.channel === 'string')) {
                    return saved;
                }
            }
        } catch { /* La lecture reste disponible si le stockage est inaccessible. */ }
        return null;
    });

    const [activeVideo, setActiveVideo] = useState<YouTubeVideo | null>(() => {
        if (savedTrack) return savedTrack.video;
        if (shared) return {
            id: sharedId,
            title: params.get('title')?.slice(0, 150) || 'Morceau partagé',
            channel: params.get('channel')?.slice(0, 100) || 'YouTube'
        };
        return scene ? {
            id: scene.videoId,
            title: scene.title,
            channel: scene.artist,
            thumbnail: scene.image
        } : null;
    });
    const [initialVideoId, setInitialVideoId] = useState<string | undefined>(activeVideo?.id);
    const requestedVideoId = useRef<string | null>(activeVideo?.id ?? null);
    const [queue, setQueue] = useState<Array<YouTubeVideo>>(() => {
        return Array.isArray(savedTrack?.queue)
            ? savedTrack.queue.filter(video => video && typeof video.id === 'string' && typeof video.title === 'string' && typeof video.channel === 'string' && video.id !== activeVideo?.id)
            : [];
    });
    const [history, setHistory] = useState<Array<YouTubeVideo>>([]);
    const [unavailable, setUnavailable] = useState<Set<string>>(() => new Set());
    const [playing, setPlaying] = useState(false);
    const [resumePlaying, setResumePlaying] = useState(() => Boolean(activeVideo) && savedTrack?.playing !== false);
    const [progress, setProgress] = useState(() => {
        const position = savedTrack?.position;
        return savedTrack?.video && typeof position === 'number' && Number.isFinite(position) && position > 0 ? position : 0;
    });
    const [duration, setDuration] = useState(0);
    const [{ volume, muted }, setAudio] = useState(() => {
        try {
            const stored = localStorage.getItem(savedAudioKey);
            const saved = stored ? JSON.parse(stored) : null;

            return {
                volume: typeof saved?.volume === 'number' && saved.volume > 0 && saved.volume <= 100 ? saved.volume : 70,
                muted: saved?.muted === true
            };
        } catch {
            return { volume: 70, muted: false };
        }
    });
    const [playerError, setPlayerError] = useState('');
    const [queueOpen, setQueueOpen] = useState(savedTrack?.queueOpen === true);
    const [fullscreen, setFullscreen] = useState(false);
    const [shuffle, setShuffle] = useState(false);
    const [repeat, setRepeat] = useState(false);

    const queuedIds = new Set(queue.map(video => video.id));
    const effectiveVolume = muted ? 0 : volume;

    useEffect(() => {
        function updateFullscreen() {
            setFullscreen(document.fullscreenElement === roomRef.current);
        }

        document.addEventListener('fullscreenchange', updateFullscreen);
        return () => document.removeEventListener('fullscreenchange', updateFullscreen);
    }, []);

    useEffect(() => {
        const saved: SavedTrack = { term, sceneId, sourceId: sharedId, video: activeVideo, position: progress, playing: resumePlaying, queue, queueOpen };
        try {
            sessionStorage.setItem(savedTrackKey, JSON.stringify(saved));
        } catch { /* La sauvegarde du morceau est facultative. */ }
    }, [activeVideo, sceneId, term, progress, sharedId, resumePlaying, queue, queueOpen]);

    useEffect(() => {
        document.title = activeVideo ? `${activeVideo.title} · Lucia` : 'Lucia';

        return () => {
            document.title = 'Lucia';
        };
    }, [activeVideo]);

    useEffect(() => {
        if (!playing || !activeVideo) return;

        let cancelled = false;
        const videoId = activeVideo.id;

        const intervalId = window.setInterval(async () => {
            const player = playerRef.current;
            if (!player) return;

            const [currentTime, totalDuration] = await Promise.all([
                player.getCurrentTime(),
                player.getDuration()
            ]);

            if (cancelled || player !== playerRef.current || videoId !== requestedVideoId.current) return;

            setProgress(currentTime);
            setDuration(totalDuration);
        }, 500);

        return () => {
            cancelled = true;
            window.clearInterval(intervalId);
        };
    }, [playing, activeVideo]);

    function changeVideo(video: YouTubeVideo | null) {
        requestedVideoId.current = video?.id ?? null;

        setShareUrl('');
        setActiveVideo(video);
        setPlaying(false);
        setResumePlaying(Boolean(video));
        setProgress(0);
        setDuration(0);
        setPlayerError('');

        if (!video) {
            fade.current = 1;
            playerRef.current = null;
            setInitialVideoId(undefined);
            return;
        }

        setInitialVideoId(current => current ?? video.id);
        playerRef.current?.loadVideoById(video.id);
    }

    function playVideo(video: YouTubeVideo) {
        if (unavailable.has(video.id)) return;

        if (activeVideo?.id === video.id) {
            setResumePlaying(true);
            playerRef.current?.playVideo();
            return;
        }

        if (activeVideo) {
            setHistory(current => [...current, activeVideo]);
        }

        setQueue(current => current.filter(item => item.id !== video.id));
        changeVideo(video);
    }

    function addToQueue(video: YouTubeVideo) {
        if (video.id === activeVideo?.id || unavailable.has(video.id)) return;

        setQueue(current => {
            if (current.some(item => item.id === video.id)) return current;
            return [...current, video];
        });

        setQueueOpen(true);
    }
    function playNext(randomValue: number) {
        const index = Math.floor(randomValue * queue.length);
        const nextVideo = queue[index];
        if (nextVideo) playVideo(nextVideo);
    }

    function playPrevious() {
        const previousVideo = history[history.length - 1];
        if (!previousVideo) return;

        setHistory(current => current.slice(0, -1));

        setQueue(current => {
            const remaining = current.filter(video => video.id !== previousVideo.id && video.id !== activeVideo?.id);
            return activeVideo && activeVideo.id !== previousVideo.id ? [activeVideo, ...remaining] : remaining;
        });

        changeVideo(previousVideo);
    }

    function togglePlayback() {
        const player = playerRef.current;
        if (!player) return;

        if (playing) {
            setResumePlaying(false);
            player.pauseVideo();
        } else {
            setResumePlaying(true);
            player.playVideo();
        }
    }

    function seekTo(seconds: number) {
        playerRef.current?.seekTo(seconds, true);
        setProgress(seconds);
    }

    function changeVolume(value: number) {
        const audio = { volume: value === 0 ? volume : value, muted: value === 0 };
        setAudio(audio);

        try {
            localStorage.setItem(savedAudioKey, JSON.stringify(audio));
        } catch { /* La lecture reste disponible si le stockage est inaccessible. */ }

        if (value === 0) {
            playerRef.current?.mute();
            return;
        }

        playerRef.current?.setVolume(Math.round(value * fade.current));
        playerRef.current?.unMute();
    }

    function handlePlayerError(video: YouTubeVideo, code: number) {
        if (code !== 101 && code !== 150 && code !== 100) {
            setPlaying(false);
            setResumePlaying(false);
            setPlayerError(`Erreur du lecteur YouTube (code ${code}).`);
            return;
        }

        setUnavailable(current => new Set(current).add(video.id));
        setHistory(current => current.filter(item => item.id !== video.id));

        const [nextVideo, ...remainingQueue] = queue;
        setQueue(remainingQueue);
        changeVideo(nextVideo ?? null);
        setPlayerError(`« ${video.title} » est indisponible à la lecture.`);
    }

    return (
        <main
            ref={roomRef}
            className={activeVideo ? 'listening-room listening-room--with-track' : 'listening-room'}
        >
            <section
                className="listening-scene"
                aria-label={scene?.scene ?? 'Scène d’écoute'}
                style={scene ? { '--scene-image': `url("${scene.image}")` } as CSSProperties : undefined}
            >
                <div className="listening-scene__art">
                    {queueOpen && (
                        <section className="listening-queue" id="listening-queue" aria-labelledby="queue-title">
                            <header>
                                <h2 id="queue-title">File d’attente</h2>
                                <button
                                    type="button"
                                    aria-label="Réduire la file d’attente"
                                    onClick={() => {
                                        setQueueOpen(false);
                                        document.getElementById('listening-queue-toggle')?.focus();
                                    }}
                                >−</button>
                            </header>

                            {queue.length === 0 ? <p>La file est vide.</p> : (
                                <ol>
                                    {queue.map(video => (
                                        <li key={video.id}>
                                            <button type="button" onClick={() => playVideo(video)}>
                                                {video.thumbnail && <img src={video.thumbnail} alt="" />}
                                                <span>
                                                    <strong>{video.title}</strong>
                                                    <small>{video.channel}</small>
                                                </span>
                                            </button>
                                            <button
                                                type="button"
                                                aria-label={`Retirer ${video.title} de la file`}
                                                onClick={() => setQueue(current => current.filter(item => item.id !== video.id))}
                                            >×</button>
                                        </li>
                                    ))}
                                </ol>
                            )}
                        </section>
                    )}
                </div>

                {activeVideo && <div className="playback-bar">
                    <RoomTools
                        onFade={factor => {
                            fade.current = factor;
                            playerRef.current?.setVolume(Math.round(volume * factor));
                        }}
                        onSleep={() => {
                            const player = playerRef.current;
                            fade.current = 1;
                            setPlaying(false);
                            setResumePlaying(false);
                            if (player) {
                                player.pauseVideo();
                                player.setVolume(volume);
                            }
                        }}
                    />
                    <div className="playback-bar__buttons">
                        <button type="button" aria-label="Lecture aléatoire" aria-pressed={shuffle} onClick={() => setShuffle(!shuffle)}>
                            <PlaybackIcon name="shuffle" />
                        </button>
                        <button type="button" aria-label="Précédent" disabled={history.length === 0} onClick={playPrevious}>
                            <PlaybackIcon name="previous" />
                        </button>
                        <button
                            className="playback-bar__primary"
                            type="button"
                            aria-label={playing ? 'Pause' : 'Lecture'}
                            disabled={!activeVideo}
                            onClick={togglePlayback}
                        >
                            <PlaybackIcon name={playing ? 'pause' : 'play'} />
                        </button>
                        <button type="button" aria-label="Suivant" onClick={() => playNext(shuffle ? Math.random() : 0)} disabled={queue.length === 0}>
                            <PlaybackIcon name="next" />
                        </button>
                        <button type="button" aria-label="Répéter le morceau" aria-pressed={repeat} onClick={() => setRepeat(!repeat)}>
                            <PlaybackIcon name="repeat" />
                        </button>
                    </div>

                    <div className="playback-bar__extras">
                        <button
                            type="button"
                            aria-label="Mode muet"
                            aria-pressed={muted}
                            title={muted ? 'Rétablir le son' : 'Couper le son'}
                            onClick={() => changeVolume(muted ? volume : 0)}
                        >
                            <PlaybackIcon name={muted ? 'muted' : 'volume'} />
                        </button>
                        <input
                            type="range"
                            aria-label="Volume"
                            aria-valuetext={muted ? 'Son coupé' : `${volume} %`}
                            min={0}
                            max={100}
                            value={effectiveVolume}
                            style={{ backgroundSize: `${effectiveVolume}% var(--rail-height), 100% var(--rail-height)` }}
                            onChange={event => changeVolume(Number(event.target.value))}
                        />
                        <button
                            id="listening-queue-toggle"
                            type="button"
                            aria-label={`File d’attente (${queue.length})`}
                            aria-expanded={queueOpen}
                            aria-controls={queueOpen ? 'listening-queue' : undefined}
                            onClick={() => setQueueOpen(!queueOpen)}
                        >
                            <PlaybackIcon name="queue" />
                            {queue.length > 0 && <small>{queue.length}</small>}
                        </button>
                        <button
                            className="playback-bar__fullscreen"
                            data-fullscreen={fullscreen}
                            type="button"
                            aria-label={fullscreen ? 'Quitter le plein écran' : 'Plein écran'}
                            title={fullscreen ? 'Quitter le plein écran' : 'Plein écran'}
                            disabled={!document.fullscreenEnabled}
                            onClick={() => {
                                const action = document.fullscreenElement
                                    ? document.exitFullscreen()
                                    : roomRef.current?.requestFullscreen();

                                void action?.catch(() => setPlayerError('Le plein écran est indisponible.'));
                            }}
                        >
                            <PlaybackIcon name={fullscreen ? 'exitFullscreen' : 'fullscreen'} />
                        </button>
                    </div>

                    <div className="playback-bar__timeline">
                        <span>{formatTime(progress)}</span>
                        <div className="playback-bar__seek">
                            {preview !== null && duration > 0 && (
                                <span aria-hidden="true" style={{ left: `${preview * 100}%` }}>{formatTime(duration * preview)}</span>
                            )}
                            <input
                                type="range"
                                aria-label="Progression"
                                onPointerMove={event => {
                                    const bounds = event.currentTarget.getBoundingClientRect();
                                    setPreview(Math.min(1, Math.max(0, (event.clientX - bounds.left) / bounds.width)));
                                }}
                                onPointerLeave={() => setPreview(null)}
                                onPointerCancel={() => setPreview(null)}
                                aria-valuetext={`${formatTime(progress)} sur ${formatTime(duration)}`}
                                min={0}
                                max={duration}
                                step={1}
                                value={Math.min(progress, duration)}
                                style={{ backgroundSize: `${duration > 0 ? Math.min(progress / duration, 1) * 100 : 0}% var(--rail-height), 100% var(--rail-height)` }}
                                disabled={!activeVideo || duration === 0}
                                onChange={event => seekTo(Number(event.target.value))}
                            />
                        </div>
                        <span>{formatTime(duration)}</span>
                    </div>
                </div>}

                {playerError && <p className="listening-scene__notice" role="alert">{playerError}</p>}
            </section>

            {activeVideo && (
                <aside className="listening-sidebar" aria-label="En lecture">
                    <YouTube
                        className="listening-player"
                        videoId={initialVideoId}
                        title={activeVideo.title}
                        opts={playerOptions}
                        onReady={({ target: player }) => {
                            const id = requestedVideoId.current;
                            if (!id) return;

                            playerRef.current = player;
                            player.setVolume(Math.round(volume * fade.current));
                            if (muted) player.mute();
                            else player.unMute();

                            if (!resumePlaying) {
                                player.cueVideoById(id, progress);
                            } else if (progress > 0) {
                                player.loadVideoById(id, progress);
                            } else if (id === initialVideoId) {
                                player.playVideo();
                            } else {
                                player.loadVideoById(id);
                            }
                        }}
                        onStateChange={async ({ target: player, data }) => {
                            if (player !== playerRef.current) return;

                            const id = requestedVideoId.current;
                            setPlaying(data === 1);
                            if (data === 1) setResumePlaying(true);
                            if (data === 0 || data === 2) setResumePlaying(false);
                            const [currentTime, totalDuration] = await Promise.all([
                                player.getCurrentTime(),
                                player.getDuration()
                            ]);

                            if (player !== playerRef.current || id !== requestedVideoId.current) return;

                            if (data === 0 || data === 1 || data === 2) setProgress(currentTime);
                            setDuration(totalDuration);
                        }}
                        onEnd={({ target }) => {
                            if (target !== playerRef.current) return;

                            if (repeat) {
                                setResumePlaying(true);
                                seekTo(0);
                                void target.playVideo();
                                return;
                            }

                            playNext(shuffle ? Math.random() : 0);
                        }}
                        onError={event => {
                            if (playerRef.current && event.target !== playerRef.current) return;
                            handlePlayerError(activeVideo, event.data);
                        }}
                    />

                    <TrackDetails key={activeVideo.id} video={activeVideo} playing={playing} onShare={shareRoom}>
                        {shareUrl && <div className="share-room">
                            <label><span role="status">{copied ? 'Lien copié' : 'Lien de partage'}</span>
                                <input readOnly value={shareUrl} onFocus={event => event.target.select()} />
                            </label>
                            <button type="button" aria-label="Fermer le partage" onClick={() => setShareUrl('')}>×</button>
                        </div>}
                    </TrackDetails>
                </aside>
            )}

            {term && (
                <SearchResults
                    key={term}
                    term={term}
                    activeId={activeVideo?.id}
                    unavailable={unavailable}
                    playing={playing}
                    queuedIds={queuedIds}
                    onPlay={playVideo}
                    onAdd={addToQueue}
                />
            )}
        </main>
    );
}
