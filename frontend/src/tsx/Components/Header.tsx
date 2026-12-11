import type { ReactNode } from 'react';
import { GoogleLogin } from './GoogleLogin';

interface HeaderProps {
  search?: ReactNode;
}

export function Header({ search }: HeaderProps) {
  return (
    <header className="app-header">
      <a className="wordmark" href="#/" aria-label="Lucia, accueil">
        lucia
      </a>

      {search}

      <GoogleLogin />
    </header>
  );
}