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
    <section className="search-results" aria-labelledby="search-results-title">
      <h2 id="search-results-title">Résultats pour « {term} »</h2>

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
              <li className="search-results__item" key={video.id}>
                <button
                  className="search-results__play"
                  type="button"
                  onClick={() => onPlay(video)}
                  aria-label={`Lire ${video.title} de ${video.channel}`}
                  aria-current={isActive ? 'true' : undefined}
                >
                  {video.thumbnail && (
                    <img
                      className="search-results__thumbnail"
                      src={video.thumbnail}
                      alt=""
                      loading="lazy"
                    />
                  )}

                  <span className="video-details">
                    <strong>{video.title}</strong>
                    <span>{video.channel}</span>
                  </span>
                </button>

                <button
                  type="button"
                  disabled={isActive || isQueued}
                  aria-label={`Ajouter ${video.title} à la file de lecture`}
                  onClick={() => onAdd(video)}
                >
                  {isActive ? 'Vidéo actuelle' : isQueued ? 'Dans la file' : 'Ajouter à la file'}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}