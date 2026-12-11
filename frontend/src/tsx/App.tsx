import type { ReactNode } from 'react';
import { Outlet } from 'react-router';
import { Header } from './Components/Header';

interface AppProps {
  headerSearch?: ReactNode;
}

export default function App({ headerSearch }: AppProps) {
  return (
    <>
      <Header search={headerSearch} />

      <Outlet />
    </>
  );
}