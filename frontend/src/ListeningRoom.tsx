import { useEffect, useRef, useState } from 'react';
import type { YouTubePlayer } from 'react-youtube';
import YouTube from 'react-youtube';
import { SearchResults } from './SearchResults';
import { TrackDetails } from './TrackDetails';
import type { YouTubeVideo } from './youtube.types';
interface ListeningRoomProps {
    term: string;
}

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

export function ListeningRoom({ term }: ListeningRoomProps) {
    const playerRef = useRef<YouTubePlayer | null>(null);
    const roomRef = useRef<HTMLElement>(null);

    const [activeVideo, setActiveVideo] = useState<YouTubeVideo | null>(null);
    const [queue, setQueue] = useState<Array<YouTubeVideo>>([]);
    const [history, setHistory] = useState<Array<YouTubeVideo>>([]);
    const [unavailable, setUnavailable] = useState<Set<string>>(() => new Set());
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(70);
    const [playerError, setPlayerError] = useState('');
    const [queueOpen, setQueueOpen] = useState(false);
    const [shuffle, setShuffle] = useState(false);
    const [repeat, setRepeat] = useState(false);

    const queuedIds = new Set(queue.map(video => video.id));

    useEffect(() => {
        if (!playing) return;

        let cancelled = false;

        const intervalId = window.setInterval(async () => {
            const player = playerRef.current;
            if (!player) return;

            const [currentTime, totalDuration] = await Promise.all([
                player.getCurrentTime(),
                player.getDuration()
            ]);

            if (cancelled || player !== playerRef.current) return;

            setProgress(currentTime);
            setDuration(totalDuration);
        }, 500);

        return () => {
            cancelled = true;
            window.clearInterval(intervalId);
        };
    }, [playing]);

    function changeVideo(video: YouTubeVideo | null) {
        playerRef.current = null;
        setActiveVideo(video);
        setPlaying(false);
        setProgress(0);
        setDuration(0);
        setPlayerError('');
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

        if (activeVideo) {
            setQueue(current => [
                activeVideo,
                ...current.filter(video => video.id !== activeVideo.id)
            ]);
        }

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
        setVolume(value);
        playerRef.current?.setVolume(value);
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
            <section className="listening-scene" aria-label="Scène d’écoute">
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

                <div className="playback-bar">
                    <div className="playback-bar__buttons">
                        <button type="button" aria-label="Lecture aléatoire" aria-pressed={shuffle} onClick={() => setShuffle(!shuffle)}>
                            <span aria-hidden="true">⤨</span>
                        </button>
                        <button type="button" aria-label="Précédent" disabled={history.length === 0} onClick={playPrevious}>
                            <span aria-hidden="true">⏮︎</span>
                        </button>
                        <button
                            className="playback-bar__primary"
                            type="button"
                            aria-label={playing ? 'Pause' : 'Lecture'}
                            disabled={!activeVideo}
                            onClick={togglePlayback}
                        >
                            <span aria-hidden="true">{playing ? 'Ⅱ' : '▶︎'}</span>
                        </button>
                        <button type="button" aria-label="Suivant" onClick={() => playNext(shuffle ? Math.random() : 0)} disabled={queue.length === 0}>
                            <span aria-hidden="true">⏭︎</span>
                        </button>
                        <button type="button" aria-label="Répéter le morceau" aria-pressed={repeat} onClick={() => setRepeat(!repeat)}>
                            <span aria-hidden="true">↻</span>
                        </button>
                    </div>

                    <div className="playback-bar__extras">
                        <span aria-hidden="true">◖))</span>
                        <input
                            type="range"
                            aria-label="Volume"
                            aria-valuetext={`${volume} %`}
                            min={0}
                            max={100}
                            value={volume}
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
                            <span aria-hidden="true">≡</span>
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
                            disabled={!activeVideo || duration === 0}
                            onChange={event => seekTo(Number(event.target.value))}
                        />
                        <span>{formatTime(duration)}</span>
                    </div>
                </div>

                {playerError && <p className="listening-scene__notice" role="alert">{playerError}</p>}
            </section>

            {activeVideo && (
                <aside className="listening-sidebar" aria-label="En lecture">
                    <YouTube
                        key={activeVideo.id}
                        className="listening-player"
                        videoId={activeVideo.id}
                        title={activeVideo.title}
                        opts={playerOptions}
                        onReady={async ({ target: player }) => {
                            playerRef.current = player;
                            void player.setVolume(volume);

                            const [totalDuration, iframe] = await Promise.all([
                                player.getDuration(),
                                player.getIframe()
                            ]);

                            if (player !== playerRef.current) return;

                            setDuration(totalDuration);
                            const { top, bottom, left, right, width, height } = iframe.getBoundingClientRect();
                            const visibleWidth = Math.max(0, Math.min(right, window.innerWidth) - Math.max(left, 0));
                            const visibleHeight = Math.max(0, Math.min(bottom, window.innerHeight) - Math.max(top, 0));

                            if (!document.hidden && visibleWidth * visibleHeight > width * height / 2) {
                                void player.playVideo();
                            }
                        }}
                        onStateChange={async ({ target: player, data }) => {
                            if (player !== playerRef.current) return;

                            setPlaying(data === 1);
                            const [currentTime, totalDuration] = await Promise.all([
                                player.getCurrentTime(),
                                player.getDuration()
                            ]);

                            if (player !== playerRef.current) return;

                            setProgress(currentTime);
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
                    term={term}
                    activeId={activeVideo?.id}
                    unavailable={unavailable}
                    queuedIds={queuedIds}
                    onPlay={playVideo}
                    onAdd={addToQueue}
                />
            )}
        </main>
    );
}