import { useEffect, useState } from 'react';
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

type OpenTrackSection = 'description' | 'comments' | null;

const compactNumber = new Intl.NumberFormat('fr-FR', { notation: 'compact' });
const shortDate = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium' });

export function TrackDetails({ video }: { video: YouTubeVideo }) {
    const [details, setDetails] = useState<VideoDetails | null>(null);
    const [comments, setComments] = useState<Array<VideoComment> | null>(null);
    const [detailsError, setDetailsError] = useState('');
    const [commentsError, setCommentsError] = useState('');
    const [openSection, setOpenSection] = useState<OpenTrackSection>('comments');
    const [failedAvatars, setFailedAvatars] = useState<Set<string>>(() => new Set());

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
            <h2 id="track-details-title">En lecture</h2>

            <div className="track-details__summary">
                {video.thumbnail && <img src={video.thumbnail} alt="" />}

                <div>
                    <h3>{video.title}</h3>
                    <p>{video.channel}</p>
                    {stats && <p className="track-details__stats">{stats}</p>}
                    {detailsError && <p role="status">{detailsError}</p>}

                    {details?.description && (
                        <p
                            id="track-description"
                            className={`track-details__description${showDescription ? ' track-details__description--expanded' : ''}`}
                        >
                            {details.description}
                        </p>
                    )}

                    <div className="track-details__actions">
                        {details?.description && (
                            <button
                                type="button"
                                aria-expanded={showDescription}
                                aria-controls="track-description"
                                onClick={() => setOpenSection(showDescription ? null : 'description')}
                            >
                                {showDescription ? 'Voir moins' : 'Voir plus'}
                            </button>
                        )}

                        <button
                            type="button"
                            aria-expanded={showComments}
                            aria-controls={showComments ? 'track-comments' : undefined}
                            onClick={() => {
                                if (!showComments) setCommentsError('');
                                setOpenSection(showComments ? null : 'comments');
                            }}
                        >
                            Commentaires
                        </button>
                    </div>
                </div>
            </div>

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
