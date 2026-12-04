import { useEffect, useRef, useState } from 'react';
import type { YouTubePlayer } from 'react-youtube';
import YouTube from 'react-youtube';
import { SearchResults } from './SearchResults';
import type { YouTubeVideo } from './youtube.types';

interface ListeningRoomProps {
    term: string;
}

const playerOptions = {
    width: '100%',
    height: '100%',
    playerVars: {
        autoplay: 1 as const,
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
    const [activeVideo, setActiveVideo] = useState<YouTubeVideo | null>(null);
    const [queue, setQueue] = useState<Array<YouTubeVideo>>([]);
    const [history, setHistory] = useState<Array<YouTubeVideo>>([]);
    const [unavailable, setUnavailable] = useState<Set<string>>(() => new Set());
    const [playing, setPlaying] = useState(false);
    const [progress, setProgress] = useState(0);
    const [duration, setDuration] = useState(0);
    const [volume, setVolume] = useState(70);
    const [playerError, setPlayerError] = useState('');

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

    function playNext() {
        const nextVideo = queue[0];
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
        <main className="listening-room">
            <section className="listening-scene" aria-label="Espace d’écoute">
                <div className="now-playing">
                    <h1>{activeVideo?.title ?? 'Espace d’écoute'}</h1>

                    {activeVideo ? (
                        <>
                            <p>{activeVideo.channel}</p>

                            <YouTube
                                key={activeVideo.id}
                                className="listening-player"
                                videoId={activeVideo.id}
                                title={activeVideo.title}
                                opts={playerOptions}
                                onReady={async event => {
                                    const player = event.target;
                                    playerRef.current = player;
                                    void player.setVolume(volume);

                                    const totalDuration = await player.getDuration();

                                    if (player === playerRef.current) {
                                        setDuration(totalDuration);
                                    }
                                }}
                                onStateChange={async event => {
                                    const player = event.target;
                                    if (player !== playerRef.current) return;

                                    setPlaying(event.data === 1);

                                    const [currentTime, totalDuration] = await Promise.all([
                                        player.getCurrentTime(),
                                        player.getDuration()
                                    ]);

                                    if (player !== playerRef.current) return;

                                    setProgress(currentTime);
                                    setDuration(totalDuration);
                                }}
                                onEnd={event => {
                                    if (event.target === playerRef.current) playNext();
                                }}
                                onError={event => {
                                    if (event.target === playerRef.current) {
                                        handlePlayerError(activeVideo, event.data);
                                    }
                                }}
                            />
                        </>
                    ) : (
                        <p>Choisis une vidéo dans les résultats pour commencer l’écoute.</p>
                    )}

                    {playerError && <p role="alert">{playerError}</p>}
                </div>

                <div className="playback-bar">
                    <button
                        type="button"
                        onClick={playPrevious}
                        disabled={history.length === 0}
                    >
                        Précédent
                    </button>

                    <button
                        type="button"
                        onClick={togglePlayback}
                        disabled={!activeVideo}
                    >
                        {playing ? 'Pause' : 'Lecture'}
                    </button>

                    <button
                        type="button"
                        onClick={playNext}
                        disabled={queue.length === 0}
                    >
                        Suivant
                    </button>

                    <label>
                        <span>Progression</span>
                        <input
                            type="range"
                            min={0}
                            max={duration}
                            step={1}
                            value={Math.min(progress, duration)}
                            onChange={event => seekTo(Number(event.target.value))}
                            disabled={!activeVideo || duration === 0}
                            aria-valuetext={`${formatTime(progress)} sur ${formatTime(duration)}`}
                        />
                        <span>{formatTime(progress)} / {formatTime(duration)}</span>
                    </label>

                    <label>
                        <span>Volume</span>
                        <input
                            type="range"
                            min={0}
                            max={100}
                            value={volume}
                            onChange={event => changeVolume(Number(event.target.value))}
                            aria-valuetext={`${volume} %`}
                        />
                    </label>
                </div>
            </section>

            <section className="listening-queue" aria-label="File de lecture">
                <h2>File de lecture</h2>

                {queue.length === 0 ? (
                    <p>La file est vide.</p>
                ) : (
                    <ol>
                        {queue.map(video => (
                            <li key={video.id}>
                                <button type="button" onClick={() => playVideo(video)}>
                                    {video.title} · {video.channel}
                                </button>

                                <button
                                    type="button"
                                    aria-label={`Retirer ${video.title} de la file`}
                                    onClick={() => {
                                        setQueue(current => current.filter(item => item.id !== video.id));
                                    }}
                                >
                                    Retirer
                                </button>
                            </li>
                        ))}
                    </ol>
                )}
            </section>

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