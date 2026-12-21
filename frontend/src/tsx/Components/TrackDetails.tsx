import { useEffect, useState, type ReactNode } from 'react';
import { API_URL } from '../../api';
import type { YouTubeVideo } from '../../youtube.types';

interface VideoDetails {
    description: string;
    views?: string;
    likes?: string;
}

interface VideoComment {
    id: string;
    author: string;
    avatar: string;
    text: string;
    likes: number;
    publishedAt: string;
}

type OpenTrackSection = 'description' | 'comments';

const compactNumber = new Intl.NumberFormat('fr-FR', { notation: 'compact' });
const shortDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });

export function TrackDetails({ video, playing, onShare, children }: { video: YouTubeVideo; playing: boolean; onShare: () => void; children: ReactNode }) {
    const [details, setDetails] = useState<VideoDetails | null>(null);
    const [comments, setComments] = useState<Array<VideoComment> | null>(null);
    const [detailsError, setDetailsError] = useState('');
    const [commentsError, setCommentsError] = useState('');
    const [openSection, setOpenSection] = useState<OpenTrackSection>('comments');
    const [failedAvatars, setFailedAvatars] = useState<Set<string>>(() => new Set());

    const favoriteKey = 'lucia.favorite.' + video.id;
    const [favorite, setFavorite] = useState(() => {
        try { return Boolean(localStorage.getItem(favoriteKey)); } catch { return false; }
    });
    const [favoriteError, setFavoriteError] = useState(false);

    function toggleFavorite() {
        try {
            if (favorite) localStorage.removeItem(favoriteKey);
            else localStorage.setItem(favoriteKey, JSON.stringify(video));
            setFavorite(!favorite);
            setFavoriteError(false);
        } catch { setFavoriteError(true); }
    }

    const showDescription = openSection === 'description';
    const showComments = openSection === 'comments';

    const videoUrl = `${API_URL}/youtube/video/${encodeURIComponent(video.id)}`;

    useEffect(() => {
        const controller = new AbortController();

        async function loadDetails() {
            try {
                const response = await fetch(videoUrl, { signal: controller.signal });
                if (!response.ok) throw new Error();

                const data: VideoDetails = await response.json();
                if (!controller.signal.aborted) setDetails(data);
            } catch {
                if (!controller.signal.aborted) setDetailsError('Infos du morceau indisponibles.');
            }
        }

        void loadDetails();
        return () => controller.abort();
    }, [videoUrl]);

    useEffect(() => {
        if (!showComments || comments !== null) return;

        const controller = new AbortController();

        async function loadComments() {
            try {
                const response = await fetch(`${videoUrl}/comments`, { signal: controller.signal });
                if (response.status === 404) throw new Error('Commentaires indisponibles pour cette vidéo.');
                if (!response.ok) throw new Error('Impossible de charger les commentaires.');

                const data: Array<VideoComment> = await response.json();
                if (!controller.signal.aborted) setComments(data);
            } catch (error) {
                if (!controller.signal.aborted) {
                    setCommentsError(error instanceof Error ? error.message : 'Commentaires indisponibles.');
                }
            }
        }

        void loadComments();
        return () => controller.abort();
    }, [comments, showComments, videoUrl]);

    const stats = [
        details?.views === undefined ? '' : `${compactNumber.format(Number(details.views))} vues`,
        details?.likes === undefined ? '' : `${compactNumber.format(Number(details.likes))} J’aime`
    ].filter(Boolean).join(' · ');

    return (
        <section className="track-details" aria-labelledby="track-details-title">
            <div className="track-details__summary">
                <div className="track-details__status">
                    {playing && <span className="search-results__equalizer" aria-hidden="true"><i /><i /><i /></span>}
                    {playing ? 'En lecture' : 'Lecture arrêtée'}
                </div>
                <h2 id="track-details-title">{video.title}</h2>
                <p>{video.channel}</p>
                <div className="track-details__stats">
                    <span>{stats}</span>
                    <button type="button" aria-label="Favori sur cet appareil" title="Favori sur cet appareil" aria-pressed={favorite} onClick={toggleFavorite}>
                        <svg viewBox="0 0 24 24" aria-hidden="true" fill={favorite ? 'currentColor' : 'none'}>
                            <path d="M12 21 3 12C-2 5 7 0 12 6c5-6 14-1 9 6Z" />
                        </svg>
                    </button>
                    <button type="button" aria-label="Partager cette ambiance" title="Partager cette ambiance" onClick={onShare}>
                        <svg viewBox="0 0 24 24" aria-hidden="true" fill="none">
                            <path d="m8 10 8-4M8 14l8 4" /><circle cx="5" cy="12" r="3" /><circle cx="19" cy="5" r="3" /><circle cx="19" cy="19" r="3" />
                        </svg>
                    </button>
                </div>
                {children}
                {favoriteError && <p role="status">Enregistrement du favori impossible.</p>}
                {detailsError && <p role="status">{detailsError}</p>}
            </div>

            <div className="track-details__actions" role="group" aria-label="Informations du morceau">
                <button type="button" aria-pressed={showDescription} onClick={() => setOpenSection('description')}>Description</button>
                <button type="button" aria-pressed={showComments} onClick={() => {
                    if (!showComments) setCommentsError('');
                    setOpenSection('comments');
                }}>Commentaires</button>
            </div>
            {showDescription && (
                <p className="track-details__description" tabIndex={0}>
                    {details ? details.description || 'Aucune description.' : detailsError || 'Chargement…'}
                </p>
            )}
            {showComments && (
                <div className="track-details__comments" id="track-comments" role="region" aria-label="Commentaires YouTube" tabIndex={0}>
                    {commentsError && <p role="status">{commentsError}</p>}
                    {!comments && !commentsError && <p role="status">Chargement des commentaires…</p>}
                    {comments?.length === 0 && <p>Aucun commentaire pour cette vidéo.</p>}

                    {comments && comments.length > 0 && (
                        <ul>
                            {comments.map(comment => (
                                <li key={comment.id}>
                                    {comment.avatar && !failedAvatars.has(comment.avatar) ? (
                                        <img
                                            className="track-details__avatar"
                                            src={comment.avatar}
                                            alt=""
                                            loading="lazy"
                                            onError={() => setFailedAvatars(current => new Set(current).add(comment.avatar))}
                                        />
                                    ) : (
                                        <span className="track-details__avatar track-details__avatar--fallback" aria-hidden="true">
                                            {Array.from(comment.author.trim().replace(/^@+/, ''))[0]?.toLocaleUpperCase('fr-FR') || '?'}
                                        </span>
                                    )}
                                    <div>
                                        <strong>{comment.author}</strong>
                                        <time dateTime={comment.publishedAt}>{shortDate.format(new Date(comment.publishedAt))}</time>
                                        <p>{comment.text}</p>
                                        {comment.likes > 0 && <small>{compactNumber.format(comment.likes)} J’aime</small>}
                                    </div>
                                </li>
                            ))}
                        </ul>
                    )}
                </div>
            )}
        </section>
    );
}
