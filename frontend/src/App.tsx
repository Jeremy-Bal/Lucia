import type { FormEvent } from 'react';
import { useState } from 'react';
import YouTube from 'react-youtube';

interface YouTubeVideo {
  id: string;
  title: string;
  channel: string;
  thumbnail?: string | null;
}

// const API_URL = 'http://127.0.0.1:3000';
const API_URL = import.meta.env.DEV ? 'http://127.0.0.1:3000' : import.meta.env.VITE_API_URL;

export default function App() {
  console.log(API_URL);
  
  const [query, setQuery] = useState('');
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

  async function searchVideos(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const search = query.trim();
    if (!search || loading) return;

    setLoading(true);
    setError('');

    try {
      const response = await fetch(`${API_URL}/youtube/search?q=${encodeURIComponent(search)}`);
      if (!response.ok) throw new Error();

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
      return;
    }

    setPlayerError(`Erreur du lecteur YouTube (code ${code}).`);
  }

  return (
    <main>
      <h1>Lucia 2.1</h1>

      <form onSubmit={searchVideos}>
        <input
          aria-label="Rechercher sur YouTube"
          placeholder="Rechercher une musique"
          value={query}
          onChange={event => setQuery(event.target.value)}
        />
        <button disabled={loading || !query.trim()}>Rechercher</button>
      </form>

      {loading && <p role="status">Chargement…</p>}
      {error && <p role="alert">{error}</p>}
      {!loading && !error && queue.length > 0 && visibleQueue.length === 0 && (
        <p role="status">Aucune vidéo disponible à la lecture.</p>
      )}

      {activeVideo && (
        <section aria-label="Lecteur YouTube">
          <h2>{activeVideo.title}</h2>
          <YouTube
            key={activeVideo.id}
            videoId={activeVideo.id}
            title={activeVideo.title}
            opts={{ width: '100%', height: '360', playerVars: { autoplay: 1 } }}
            onEnd={playNext}
            onError={({ data: code }) => {
              console.warn('Lucia — erreur de lecture', {
                code,
                videoId: activeVideo.id,
                origine: window.location.origin
              });

              handlePlayerError(activeVideo.id, code);
            }}
          />
          {playerError && <p role="alert">{playerError}</p>}
          <button type="button" onClick={playNext} disabled={!nextVideo}>
            Suivant
          </button>
        </section>
      )}

      {visibleQueue.length > 0 && (
        <section>
          <h2>{activeVideo ? 'File de lecture' : 'Résultats YouTube'}</h2>
          <ol>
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
                  <span>{video.title} · {video.channel}</span>
                </button>
              </li>
            ))}
          </ol>
        </section>
      )}
    </main>
  );
}