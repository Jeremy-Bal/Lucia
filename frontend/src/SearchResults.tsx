import { useEffect, useState } from 'react';
import type { YouTubeVideo } from './youtube.types';

interface SearchResultsProps {
  term: string;
  activeId?: string | undefined;
  unavailable: Set<string>;
  playing: boolean;
  queuedIds: Set<string>;
  onPlay: (video: YouTubeVideo) => void;
  onAdd: (video: YouTubeVideo) => void;
}

const API_URL = import.meta.env.DEV
  ? 'http://127.0.0.1:3000'
  : import.meta.env.VITE_API_URL;

function formatDuration(duration?: string): string {
  if (!duration) return '';

  const parts = /^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/.exec(duration);
  if (!parts) return '';

  const total = Number(parts[1] ?? 0) * 86400
    + Number(parts[2] ?? 0) * 3600
    + Number(parts[3] ?? 0) * 60
    + Number(parts[4] ?? 0);

  if (total === 0) return '';

  const hours = Math.floor(total / 3600);
  const minutes = Math.floor(total / 60) % 60;
  const seconds = String(total % 60).padStart(2, '0');

  return hours
    ? `${hours}:${String(minutes).padStart(2, '0')}:${seconds}`
    : `${minutes}:${seconds}`;
}

export function SearchResults({
  term,
  activeId,
  unavailable,
  playing,
  queuedIds,
  onPlay,
  onAdd
}: SearchResultsProps) {
  const [videos, setVideos] = useState<Array<YouTubeVideo>>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();

    async function searchVideos() {
      setLoading(true);
      setError('');
      setVideos([]);

      try {
        const params = new URLSearchParams({ q: term });
        const response = await fetch(`${API_URL}/youtube/search?${params}`, {
          signal: controller.signal
        });

        if (!response.ok) throw new Error();

        const results: Array<YouTubeVideo> = await response.json();

        if (!controller.signal.aborted) setVideos(results);
      } catch {
        if (!controller.signal.aborted) {
          setError('Impossible de charger les résultats YouTube.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    void searchVideos();

    return () => controller.abort();
  }, [term]);

  const visibleVideos = videos.filter(video => !unavailable.has(video.id));

  return (
    <section className="search-results" aria-label={`Résultats YouTube pour « ${term} »`}>
      <h2>Résultats YouTube</h2>

      {loading && <p role="status">Recherche en cours…</p>}
      {error && <p role="alert">{error}</p>}

      {!loading && !error && visibleVideos.length === 0 && (
        <p role="status">
          {videos.length === 0
            ? 'Aucune vidéo trouvée pour cette recherche.'
            : 'Aucune de ces vidéos n’est disponible à la lecture.'}
        </p>
      )}

      {visibleVideos.length > 0 && (
        <ul className="search-results__list">
          {visibleVideos.map(video => {
            const isActive = Boolean(activeId) && video.id === activeId;
            const isPlaying = isActive && playing;
            const isQueued = queuedIds.has(video.id);

            return (
              <li
                className={`search-results__item${isActive ? ' search-results__item--active' : ''}`}
                key={video.id}
              >
                <button
                  className="search-results__play"
                  type="button"
                  onClick={() => onPlay(video)}
                  aria-label={`Lire ${video.title} de ${video.channel}`}
                  aria-current={isActive ? 'true' : undefined}
                >
                  <span className="search-results__image" aria-hidden="true">
                    {video.thumbnail && <img src={video.thumbnail} alt="" loading="lazy" />}
                    {isPlaying && (
                      <span className="search-results__equalizer">
                        <i /><i /><i />
                      </span>
                    )}
                  </span>

                  <span className="video-details">
                    <strong>{video.title}</strong>
                    <span>{video.channel}</span>
                  </span>

                  <span className="search-results__duration">{formatDuration(video.duration)}</span>
                  <span className="search-results__play-icon" aria-hidden="true" />
                </button>

                <button
                  className="search-results__add"
                  type="button"
                  disabled={isActive || isQueued}
                  aria-label={isActive ? 'Morceau sélectionné' : isQueued ? 'Déjà dans la file' : `Ajouter ${video.title} à la file`}
                  onClick={() => onAdd(video)}
                >
                  <span aria-hidden="true">{isActive || isQueued ? '✓' : '+'}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}