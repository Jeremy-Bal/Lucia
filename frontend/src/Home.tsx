import type { ReactNode, UIEvent } from 'react';
import { useRef, useState } from 'react';

const featured = [
  { scene: 'Toits sous la pluie', title: 'Blue in Green', artist: 'Miles Davis', sharedBy: 'Camille' },
  { scene: 'Dernière table', title: 'My Funny Valentine', artist: 'Chet Baker', sharedBy: 'Noé' },
  { scene: 'Le lac à l’aube', title: 'Waltz for Debby', artist: 'Bill Evans', sharedBy: 'Lina' },
  { scene: 'Train de minuit', title: 'Peace Piece', artist: 'Bill Evans', sharedBy: 'Sacha' },
  { scene: 'Refuge d’hiver', title: 'Alone Together', artist: 'Chet Baker', sharedBy: 'Jade' },
  { scene: 'Côte violette', title: 'Skating in Central Park', artist: 'Bill Evans', sharedBy: 'Lou' }
];

interface HomeProps {
  search: ReactNode;
  onSearch: (term: string) => void;
}

export function Home({ search, onSearch }: HomeProps) {
  const carousel = useRef<HTMLUListElement>(null);
  const [edges, setEdges] = useState({ start: true, end: false });

  function scroll(direction: -1 | 1) {
    const track = carousel.current;
    const card = track?.firstElementChild;
    if (!track || !card) return;

    const gap = Number.parseFloat(getComputedStyle(track).columnGap);
    const behavior = matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth';
    track.scrollBy({ left: (card.clientWidth + gap) * direction, behavior });
  }

  function updateEdges(event: UIEvent<HTMLUListElement>) {
    const { scrollLeft, scrollWidth, clientWidth } = event.currentTarget;
    setEdges({ start: scrollLeft < 1, end: scrollLeft + clientWidth >= scrollWidth - 1 });
  }

  return (
    <>
      <section className="home-search" aria-labelledby="home-heading">
        <h1 id="home-heading">Que voulez-vous écouter ?</h1>
        {search}
      </section>
      <section className="community" aria-labelledby="community-heading">
        <div className="community-heading">
          <h2 id="community-heading">Musiques de la communauté</h2>
          <div className="carousel-actions">
            <button type="button" disabled={edges.start} aria-label="Ambiance précédente" aria-controls="community-carousel" onClick={() => scroll(-1)}>‹</button>
            <button type="button" disabled={edges.end} aria-label="Ambiance suivante" aria-controls="community-carousel" onClick={() => scroll(1)}>›</button>
          </div>
        </div>
        <ul className="community-carousel" id="community-carousel" ref={carousel} onScroll={updateEdges}>
          {featured.map(({ scene, title, artist, sharedBy }, index) => (
            <li className="community-card" key={scene}>
              <div className="community-cover">
                <img src={`${import.meta.env.BASE_URL}images/community-${index + 1}.webp`} alt="" loading={index < 5 ? 'eager' : 'lazy'} />
                <span>Partagé par {sharedBy}</span>
              </div>
              <div className="community-caption">
                <div>
                  <h3>{scene}</h3>
                  <p>{title} · <span>{artist}</span></p>
                </div>
                <button type="button" aria-label={`Rechercher ${title} de ${artist} sur YouTube`} onClick={() => onSearch(`${artist} ${title}`)}>→</button>
              </div>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
