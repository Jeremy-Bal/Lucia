import type { FormEvent } from 'react';
import { useState } from 'react';
import YouTube from 'react-youtube';
import { GoogleLogin } from './GoogleLogin';
import { Home } from './Home';

interface YouTubeVideo {
  id: string;
  title: string;
  channel: string;
  thumbnail?: string | null;
}

const API_URL = import.meta.env.DEV
  ? 'http://127.0.0.1:3000'
  : import.meta.env.VITE_API_URL?.replace(/\/+$/, '');

const PLAYER_OPTIONS = {
  playerVars: { autoplay: 1 as const}
};

export default function App() {
  const [query, setQuery] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const [queue, setQueue] = useState<YouTubeVideo[]>([]);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [playerError, setPlayerError] = useState('');
  const [blockedVideoIds, setBlockedVideoIds] = useState<Set<string>>(() => new Set());

  const visibleQueue = queue.filter(video => !blockedVideoIds.has(video.id));
  const activeIndex = visibleQueue.findIndex(video => video.id === activeVideoId);
  const activeVideo = visibleQueue[activeIndex];
  const nextVideo = activeVideo ? visibleQueue[activeIndex + 1] : undefined;

  function searchVideos(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void loadResults(query);
  }

  async function loadResults(term: string) {
    const search = term.trim();
    if (!search || loading) return;

    setQuery(search);
    setHasSearched(true);
    setError('');

    if (!API_URL) {
      setError('L’adresse du serveur est manquante (VITE_API_URL).');
      return;
    }

    setLoading(true);

    try {
      const response = await fetch(`${API_URL}/youtube/search?q=${encodeURIComponent(search)}`);
      if (!response.ok) throw new Error('La recherche a échoué.');

      const videos: YouTubeVideo[] = await response.json();

      setQueue(videos);
      setActiveVideoId(null);
      setPlayerError('');

      if (videos.length === 0) setError('Aucune vidéo trouvée.');
    } catch {
      setError('Impossible de charger les vidéos.');
    } finally {
      setLoading(false);
    }
  }

  function selectVideo(videoId: string) {
    setPlayerError('');
    setActiveVideoId(videoId);
  }

  function playNext() {
    if (nextVideo) selectVideo(nextVideo.id);
  }

  function handlePlayerError(videoId: string, code: number) {
    if (code === 101 || code === 150) {
      setBlockedVideoIds(ids => new Set(ids).add(videoId));
      setActiveVideoId(currentId => currentId === videoId ? null : currentId);
      setPlayerError('Cette vidéo ne peut pas être lue dans Lucia.');
      return;
    }

    setPlayerError(`Erreur du lecteur YouTube (code ${code}).`);
  }

  const searchForm = (
    <form className="search-form" role="search" onSubmit={searchVideos}>
      <span className="search-icon" aria-hidden="true" />
      <input
        type="search"
        aria-label="Rechercher sur YouTube"
        placeholder="Rechercher sur YouTube"
        value={query}
        onChange={event => setQuery(event.target.value)}
        maxLength={200}
        required
      />
      <button type="submit" disabled={loading || !query.trim()} aria-label="Lancer la recherche sur YouTube">
        <span className="search-play" aria-hidden="true" />
      </button>
    </form>
  );

  return (
    <main className={hasSearched ? 'lucia lucia-results' : 'lucia lucia-home'}>
      <header className="site-header">
        <a className="wordmark" href={import.meta.env.BASE_URL} aria-label="Lucia, accueil">lucia</a>
        <GoogleLogin />
      </header>

      {hasSearched ? (
        <div className="search-results">
          <h1>Résultats YouTube</h1>
          {searchForm}
          {loading && <p role="status">Recherche en cours…</p>}
          {error && <p role="alert">{error}</p>}
          {playerError && <p role="alert">{playerError}</p>}

          {!loading && !error && !playerError && queue.length > 0 && visibleQueue.length === 0 && (
            <p role="status">Aucune vidéo disponible à la lecture.</p>
          )}

          {activeVideo && (
            <section className="video-player" aria-label="Lecteur YouTube">
              <h2>{activeVideo.title}</h2>
              <YouTube
                key={activeVideo.id}
                videoId={activeVideo.id}
                title={activeVideo.title}
                className="video-player__frame"
                opts={PLAYER_OPTIONS}
                onEnd={playNext}
                onError={({ data }) => handlePlayerError(activeVideo.id, data)}
              />
              <button className="video-player__next" type="button" onClick={playNext} disabled={!nextVideo}>
                Suivant
              </button>
            </section>
          )}

          {visibleQueue.length > 0 && (
            <section aria-label={activeVideo ? 'File de lecture' : 'Vidéos trouvées'}>
              {activeVideo && <h2>File de lecture</h2>}
              <ol className="video-list">
                {visibleQueue.map(video => (
                  <li key={video.id}>
                    <button
                      type="button"
                      onClick={() => selectVideo(video.id)}
                      aria-current={video.id === activeVideoId ? 'true' : undefined}
                    >
                      {video.thumbnail && (
                        <img src={video.thumbnail} alt="" width={96} loading="lazy" />
                      )}
                      <span className="video-list__details">
                        <strong>{video.title}</strong>
                        <small>{video.channel}</small>
                      </span>
                    </button>
                  </li>
                ))}
              </ol>
            </section>
          )}
        </div>
      ) : (
        <Home search={searchForm} onSearch={term => void loadResults(term)} />
      )}
    </main>
  );
}