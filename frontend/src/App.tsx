import type { ReactNode } from 'react';
import { Outlet } from 'react-router';
import { Header } from './Header';

interface AppProps {
  headerSearch?: ReactNode;
}

export default function App({ headerSearch }: AppProps) {
  return (
    <div className={headerSearch ? 'app app--listening' : 'app'}>
      <Header search={headerSearch} />

      <Outlet />
    </div>
  );
}