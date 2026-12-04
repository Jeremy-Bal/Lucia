import {
    Navigate,
    Route,
    Routes,
    useMatch,
    useNavigate,
    useSearchParams
} from 'react-router';
import App from './App';
import { Home } from './Home';
import { SearchForm } from './SearchForm';
import { ListeningRoom } from './ListeningRoom';

export function AppRoutes() {
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const isListeningRoom = useMatch('/ecoute') !== null;
  const term = searchParams.get('q')?.trim() ?? '';

  function openListeningRoom(value: string) {
    const query = value.trim();
    if (!query) return;

    const params = new URLSearchParams({ q: query });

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
    <Routes>
      <Route element={<App headerSearch={isListeningRoom ? searchForm : undefined} />}>
        <Route
          index
          element={<Home search={searchForm} onSearch={openListeningRoom} />}
        />

        <Route
          path="ecoute"
          element={<ListeningRoom term={term} />}
        />

        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}