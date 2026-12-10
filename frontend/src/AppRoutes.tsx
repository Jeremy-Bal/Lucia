import {
  Navigate,
  Route,
  Routes,
  useMatch,
  useNavigate,
  useSearchParams
} from 'react-router';
import App from './App';
import { AuroraBackground } from './AuroraBackground';
import { Home } from './Home';
import { ListeningRoom } from './ListeningRoom';
import { SearchForm } from './SearchForm';
import { featured } from './community';

export function AppRoutes() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isListeningRoom = useMatch('/ecoute') !== null;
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
    <div className={isListeningRoom ? 'app app--listening' : 'app'}>
      <AuroraBackground active={isListeningRoom} />
      <Routes>
        <Route element={<App headerSearch={isListeningRoom ? searchForm : undefined} />}>

          <Route index element={<Home search={searchForm} onOpenScene={id => navigate(`/ecoute?${new URLSearchParams({ scene: id })}`)} />} />
          <Route path="ecoute" element={<ListeningRoom key={scene?.id ?? 'search'} term={term} scene={scene} />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </div>
  );
}
