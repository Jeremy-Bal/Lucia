import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { YouTubePlayer } from 'react-youtube';
import YouTube from 'react-youtube';
import type { CommunityTrack } from '../../community';
import { SearchResults } from '../Components/SearchResults';
import { TrackDetails } from '../Components/TrackDetails';
import type { YouTubeVideo } from '../../youtube.types';

interface ListeningRoomProps {
    term: string;
    scene?: CommunityTrack | undefined;
}

interface SavedTrack {
    term: string;
    sceneId: string | null;
    video: YouTubeVideo | null;
    position?: number;
}

const savedTrackKey = 'lucia.listening.track';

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

const playbackIcons = {
    shuffle: (
        <path d="M2 6h3c5.5 0 7.5 12 13 12h4m-3-3 3 3-3 3M2 18h3c2.4 0 4.1-2.2 5.7-5m2.6-4C15 6.7 16 6 18 6h4m-3-3 3 3-3 3" />
    ),
    previous: (
        <path fill="currentColor" stroke="none" d="M3 4h2.5v16H3zM20 4v16L6 12z" />
    ),
    play: (
        <path fill="currentColor" stroke="none" d="M7 3.5v17L21 12z" />
    ),
    pause: (
        <path fill="currentColor" stroke="none" d="M5 3.5h5v17H5zM15 3.5h5v17h-5z" />
    ),
    next: (
        <path fill="currentColor" stroke="none" d="M3 4v16l14-8zM18.5 4H21v16h-2.5z" />
    ),
    repeat: (
        <path d="M2 12V9a4 4 0 0 1 4-4h15m-3-3 3 3-3 3m4 4v3a4 4 0 0 1-4 4H3m3-3-3 3 3 3" />
    ),
    volume: (
        <path d="M2 9h4l5-4v14l-5-4H2zM15 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14" />
    ),
    muted: (
        <path d="M2 9h4l5-4v14l-5-4H2zM15 9l6 6m0-6-6 6" />
    ),
    queue: (
        <path d="M2 4h20M2 11h11M2 18h11m3-10v11l7-5.5z" />
    )
};

function PlaybackIcon({ name }: { name: keyof typeof playbackIcons }) {
    return (
        <svg
            className="playback-bar__icon"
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

export function ListeningRoom({ term, scene }: ListeningRoomProps) {
    const playerRef = useRef<YouTubePlayer | null>(null);
    const roomRef = useRef<HTMLElement>(null);
    const sceneId = scene?.id ?? null;

    const [savedTrack] = useState<SavedTrack | null>(() => {
        try {
            const stored = sessionStorage.getItem(savedTrackKey);
            const saved: SavedTrack | null = stored ? JSON.parse(stored) : null;
            if (saved?.term === term && saved.sceneId === sceneId) {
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
        return scene ? {
            id: scene.videoId,
            title: scene.title,
            channel: scene.artist,
            thumbnail: scene.image
        } : null;
    });
    const [initialVideoId, setInitialVideoId] = useState<string | undefined>(activeVideo?.id);
    const requestedVideoId = useRef<string | null>(activeVideo?.id ?? null);
    const [queue, setQueue] = useState<Array<YouTubeVideo>>([]);
    const [history, setHistory] = useState<Array<YouTubeVideo>>([]);
    const [unavailable, setUnavailable] = useState<Set<string>>(() => new Set());
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(() => {
        const position = savedTrack?.position;
        return savedTrack?.video && typeof position === 'number' && Number.isFinite(position) && position > 0 ? position : 0;
    });
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(70);
    const [muted, setMuted] = useState(false);
    const [playerError, setPlayerError] = useState('');
    const [queueOpen, setQueueOpen] = useState(false);
    const [shuffle, setShuffle] = useState(false);
    const [repeat, setRepeat] = useState(false);

    const queuedIds = new Set(queue.map(video => video.id));
    const effectiveVolume = muted ? 0 : volume;

    useEffect(() => {
        const saved: SavedTrack = { term, sceneId, video: activeVideo, position: progress };
        try {
            sessionStorage.setItem(savedTrackKey, JSON.stringify(saved));
        } catch { /* La sauvegarde du morceau est facultative. */ }
    }, [activeVideo, sceneId, term, progress]);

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

        setActiveVideo(video);
        setPlaying(false);
        setProgress(0);
        setDuration(0);
        setPlayerError('');

        if (!video) {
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
            player.pauseVideo();
        } else {
            player.playVideo();
        }
    }

    function seekTo(seconds: number) {
        playerRef.current?.seekTo(seconds, true);
        setProgress(seconds);
    }

    function changeVolume(value: number) {
        if (value === 0) {
            setMuted(true);
            playerRef.current?.mute();
            return;
        }

        setVolume(value);
        setMuted(false);
        playerRef.current?.setVolume(value);
        playerRef.current?.unMute();
    }

    function handlePlayerError(video: YouTubeVideo, code: number) {
        if (code !== 101 && code !== 150 && code !== 100) {
            setPlaying(false);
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
                    <button
                        className="listening-scene__fullscreen"
                        type="button"
                        aria-label="Basculer en plein écran"
                        disabled={!document.fullscreenEnabled}
                        onClick={() => {
                            const action = document.fullscreenElement
                                ? document.exitFullscreen()
                                : roomRef.current?.requestFullscreen();

                            void action?.catch(() => setPlayerError('Le plein écran est indisponible.'));
                        }}
                    >
                        <span aria-hidden="true">⛶</span>
                    </button>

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
                            style={{ backgroundSize: `${effectiveVolume}% 4px, 100% 4px` }}
                            onChange={event => changeVolume(Number(event.target.value))}
                        />
                        <button
                            id="listening-queue-toggle"
                            type="button"
                            aria-label="File d’attente"
                            aria-expanded={queueOpen}
                            aria-controls={queueOpen ? 'listening-queue' : undefined}
                            onClick={() => setQueueOpen(!queueOpen)}
                        >
                            <PlaybackIcon name="queue" />
                        </button>
                    </div>

                    <div className="playback-bar__timeline">
                        <span>{formatTime(progress)}</span>
                        <input
                            type="range"
                            aria-label="Progression"
                            aria-valuetext={`${formatTime(progress)} sur ${formatTime(duration)}`}
                            min={0}
                            max={duration}
                            step={1}
                            value={Math.min(progress, duration)}
                            style={{ backgroundSize: `${duration > 0 ? Math.min(progress / duration, 1) * 100 : 0}% 4px, 100% 4px` }}
                            disabled={!activeVideo || duration === 0}
                            onChange={event => seekTo(Number(event.target.value))}
                        />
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
                            player.setVolume(volume);
                            if (muted) player.mute();
                            else player.unMute();

                            if (progress > 0) {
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

                    <TrackDetails key={activeVideo.id} video={activeVideo} />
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
