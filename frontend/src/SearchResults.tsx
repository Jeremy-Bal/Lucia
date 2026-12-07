import { useEffect, useState } from 'react';
import type { YouTubeVideo } from './youtube.types';

interface SearchResultsProps {
  term: string;
  activeId?: string | undefined;
  unavailable: Set<string>;
  queuedIds: Set<string>;
  onPlay: (video: YouTubeVideo) => void;
  onAdd: (video: YouTubeVideo) => void;
}

const API_URL = import.meta.env.DEV
  ? 'http://127.0.0.1:3000'
  : import.meta.env.VITE_API_URL;

export function SearchResults({
  term,
  activeId,
  unavailable,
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
            const isActive = video.id === activeId;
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
                  </span>

                  <span className="video-details">
                    <strong>{video.title}</strong>
                    <span>{video.channel}</span>
                  </span>

                  <span className="search-results__play-icon" aria-hidden="true" />
                </button>

                <button
                  className="search-results__add"
                  type="button"
                  disabled={isActive || isQueued}
                  aria-label={isActive ? 'Morceau en lecture' : isQueued ? 'Déjà dans la file' : `Ajouter ${video.title} à la file`}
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