import type { FormEvent } from 'react';
import { useState } from 'react';

interface SearchFormProps {
  term: string;
  onSearch: (term: string) => void;
}

export function SearchForm({ term, onSearch }: SearchFormProps) {
  const [query, setQuery] = useState(term);

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    const value = query.trim();
    if (value) onSearch(value);
  }

  return (
    <form className="search-form" role="search" onSubmit={handleSubmit}>
      <span className="search-icon" aria-hidden="true" />

      <input
        type="search"
        aria-label="Rechercher sur YouTube"
        placeholder="Rechercher sur YouTube"
        value={query}
        onChange={event => setQuery(event.target.value)}
        maxLength={200}
        required
      />

      <button
        type="submit"
        aria-label="Lancer la recherche sur YouTube"
        disabled={!query.trim()}
      >
        <span className="search-play" aria-hidden="true" />
      </button>
    </form>
  );
}