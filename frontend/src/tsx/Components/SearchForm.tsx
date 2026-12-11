import type { FormEvent, KeyboardEvent } from 'react';
import { useEffect, useId, useRef, useState } from 'react';
import { API_URL } from '../../api';

interface SearchFormProps {
    term: string;
    onSearch: (term: string) => void;
}

export function SearchForm({ term, onSearch }: SearchFormProps) {
    const listId = useId();
    const inputRef = useRef<HTMLInputElement>(null);
    const [query, setQuery] = useState(term);
    const [open, setOpen] = useState(false);
    const [choices, setChoices] = useState<Array<string>>([]);
    const [activeIndex, setActiveIndex] = useState(-1);

    const value = query.trim();
    const visible = open && choices.length > 0;

    useEffect(() => {
        if (!open || value.length < 2) return;

        const controller = new AbortController();

        async function fetchSuggestions() {
            try {
                const params = new URLSearchParams({ q: value });
                const response = await fetch(`${API_URL}/youtube/suggestions?${params}`, {
                    signal: controller.signal
                });

                if (!response.ok) return;

                const suggestions: Array<string> = await response.json();
                if (!controller.signal.aborted) setChoices(suggestions);
            } catch {
                if (!controller.signal.aborted) setChoices([]);
            }
        }

        const timer = window.setTimeout(() => void fetchSuggestions(), 250);

        return () => {
            window.clearTimeout(timer);
            controller.abort();
        };
    }, [open, value]);

    function closeSuggestions() {
        setOpen(false);
        setActiveIndex(-1);
        setChoices([]);
    }

    function search(text: string) {
        const selected = text.trim();
        if (!selected) return;

        closeSuggestions();
        setQuery(selected);
        onSearch(selected);
    }

    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        search(visible ? choices[activeIndex] ?? value : value);
    }

    function handleKeyDown(event: KeyboardEvent<HTMLInputElement>) {
        if (event.nativeEvent.isComposing) return;

        if (event.key === 'Escape' && open) {
            event.preventDefault();
            closeSuggestions();
            return;
        }

        if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return;
        if (value.length < 2) return;

        event.preventDefault();
        setOpen(true);

        if (!choices.length) return;

        const nextIndex = event.key === 'ArrowDown'
            ? Math.min(activeIndex + 1, choices.length - 1)
            : activeIndex <= 0 ? choices.length - 1 : activeIndex - 1;

        setActiveIndex(nextIndex);
        document.getElementById(`${listId}-${nextIndex}`)?.scrollIntoView({
            block: 'nearest'
        });
    }

    return (
        <form className="search-form" role="search" onSubmit={handleSubmit}>
            <span className="search-icon" aria-hidden="true" />

            <input
                ref={inputRef}
                type="search"
                role="combobox"
                aria-label="Rechercher sur YouTube"
                aria-autocomplete="list"
                aria-expanded={visible}
                aria-controls={visible ? listId : undefined}
                aria-activedescendant={
                    visible && activeIndex >= 0 ? `${listId}-${activeIndex}` : undefined
                }
                autoComplete="off"
                placeholder="Rechercher sur YouTube"
                value={query}
                maxLength={200}
                required
                onFocus={() => setOpen(true)}
                onBlur={closeSuggestions}
                onKeyDown={handleKeyDown}
                onChange={event => {
                    const next = event.target.value;

                    if (next.trim() !== value) {
                        setChoices([]);
                        setActiveIndex(-1);
                    }

                    setQuery(next);
                    setOpen(true);
                }}
            />

            {query && (
                <button
                    className="search-form__clear"
                    type="button"
                    aria-label="Effacer la recherche"
                    onClick={() => {
                        setQuery('');
                        inputRef.current?.focus();
                        closeSuggestions();
                    }}
                >
                    <span aria-hidden="true">×</span>
                </button>
            )}

            <button className="search-form__submit" type="submit" aria-label="Lancer la recherche sur YouTube" disabled={!value}>
                <span className="search-play" aria-hidden="true" />
            </button>

            {visible && (
                <ul id={listId} className="search-form__suggestions" role="listbox" aria-label="Suggestions de recherche">
                    {choices.map((suggestion, index) => (
                        <li
                            key={suggestion}
                            id={`${listId}-${index}`}
                            role="option"
                            aria-selected={index === activeIndex}
                            onMouseDown={event => event.preventDefault()}
                            onClick={() => search(suggestion)}
                        >
                            <span className="search-icon" aria-hidden="true" />
                            <span>{suggestion}</span>
                        </li>
                    ))}
                </ul>
            )}
        </form>
    );
}
