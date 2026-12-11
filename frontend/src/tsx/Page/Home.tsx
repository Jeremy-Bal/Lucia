import type { ReactNode } from 'react';
import { useRef } from 'react';
import { featured } from '../../community';

interface HomeProps {
    search: ReactNode;
    onOpenScene: (id: string) => void;
}

export function Home({ search, onOpenScene }: HomeProps) {
    const carousel = useRef<HTMLUListElement>(null);

    function scroll(direction: -1 | 1) {
        const track = carousel.current;
        const card = track?.firstElementChild;
        if (!track || !card) return;

        const gap = Number.parseFloat(getComputedStyle(track).columnGap);
        const behavior = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';

        track.scrollBy({ left: (card.clientWidth + gap) * direction, behavior });
    }

    return (
        <main className="home">
            <section className="home-hero" aria-labelledby="home-title">
                <h1 id="home-title">Que voulez-vous écouter ?</h1>
                {search}
            </section>

            <section className="home-community" aria-labelledby="community-title">
                <div className="home-community__header">
                    <h2 id="community-title">Musiques de la communauté</h2>
                    <div className="home-community__arrows">
                        <button type="button" onClick={() => scroll(-1)} aria-label="Ambiance précédente" />
                        <button type="button" onClick={() => scroll(1)} aria-label="Ambiance suivante" />
                    </div>
                </div>

                <ul className="home-community__carousel" ref={carousel}>
                    {featured.map(({ id, scene, image, sharedBy, title, artist }) => (
                        <li className="home-card" key={scene}>
                            <div className="home-card__cover">
                                <img src={image} alt="" />
                                <span>Partagé par {sharedBy}</span>
                            </div>
                            <div className="home-card__caption">
                                <div>
                                    <h3>{scene}</h3>
                                    <p>{title} · <span>{artist}</span></p>
                                </div>
                                <button
                                    type="button"
                                    onClick={() => onOpenScene(id)}
                                    aria-label={`Écouter ${title} de ${artist} dans ${scene}`}>
                                    <span className="home-card__play-icon" aria-hidden="true" />
                                </button>
                            </div>
                        </li>
                    ))}
                </ul>
            </section>
        </main >
    );
}