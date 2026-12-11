import { useEffect, useState } from 'react';
import {
  Navigate,
  Route,
  Routes,
  useMatch,
  useNavigate,
  useSearchParams
} from 'react-router';
import App from './App';
import { AuroraBackground } from './Components/AuroraBackground';
import { Home } from './Page/Home';
import { ListeningRoom } from './Page/ListeningRoom';
import { SearchForm } from './Components/SearchForm';
import { featured } from '../community';

const TRANSITION_MS = 2000;

export function AppRoutes() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isListeningRoom = useMatch('/ecoute') !== null;
  const [visibleRoom, setVisibleRoom] = useState(isListeningRoom);
  const [revealingPage, setRevealingPage] = useState(false);
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const routeChanged = visibleRoom !== isListeningRoom;
  const transitioning = routeChanged && !reducedMotion;

  if (routeChanged && reducedMotion) {
    setVisibleRoom(isListeningRoom);
    setRevealingPage(false);
  }

  useEffect(() => {
    if (!transitioning) return;

    const timer = window.setTimeout(() => {
      setVisibleRoom(isListeningRoom);
      setRevealingPage(true);
    }, TRANSITION_MS);
    return () => window.clearTimeout(timer);
  }, [isListeningRoom, transitioning]);

  const term = searchParams.get('q')?.trim() ?? '';
  const scene = featured.find(item => item.id === searchParams.get('scene'));

  function openListeningRoom(value: string) {
    const query = value.trim();
    if (!query) return;

    const params = new URLSearchParams({ q: query });
    if (scene) params.set('scene', scene.id);

    navigate({
      pathname: '/ecoute',
      search: `?${params.toString()}`
    });
  }

  const searchForm = (
    <SearchForm
      key={isListeningRoom ? term : 'home'}
      term={isListeningRoom ? term : ''}
      onSearch={openListeningRoom}
    />
  );

  return (
    <div className={`app${isListeningRoom ? ' app--listening' : ''}${revealingPage ? ' app--revealing' : ''}`}>
      <AuroraBackground active={isListeningRoom || transitioning || revealingPage} transitionMs={transitioning ? TRANSITION_MS : 0} />
      {!transitioning && (
        <div className="app__page" onAnimationEnd={event => {
          if (event.target === event.currentTarget && event.animationName === 'page-appear') {
            setRevealingPage(false);
          }
        }}>
          <Routes>
            <Route element={<App headerSearch={isListeningRoom ? searchForm : undefined} />}>
              <Route index element={<Home search={searchForm} onOpenScene={id => navigate(`/ecoute?${new URLSearchParams({ scene: id })}`)} />} />
              <Route path="ecoute" element={<ListeningRoom key={scene?.id ?? 'search'} term={term} scene={scene} />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </div>
      )}
    </div>
  );
}
