import { useEffect, useRef, useState } from 'react';
import { publicAssetUrl } from '../../lib/publicAssetUrl';

const LOGO_SRC = publicAssetUrl('playtvlogo.svg');

export type TvNav = 'home' | 'search' | 'movies' | 'series' | 'favorites' | 'browse';

interface Props {
  active: TvNav;
  onChange: (nav: TvNav) => void;
  query: string;
  onQuery: (q: string) => void;
  solid?: boolean;
}

const LINKS: { id: TvNav; label: string }[] = [
  { id: 'home', label: 'Início' },
  { id: 'series', label: 'Séries' },
  { id: 'movies', label: 'Filmes' },
  { id: 'favorites', label: 'Minha lista' },
  { id: 'browse', label: 'Catálogo' },
];

export function TvHeader({ active, onChange, query, onQuery, solid = false }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [searchOpen, setSearchOpen] = useState(active === 'search' || Boolean(query.trim()));

  useEffect(() => {
    if (active === 'search') setSearchOpen(true);
  }, [active]);

  const openSearch = () => {
    onChange('search');
    setSearchOpen(true);
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const closeSearch = () => {
    if (!query.trim()) setSearchOpen(false);
  };

  return (
    <header
      className={`tv-header${solid ? ' tv-header--solid' : ''}${active === 'search' ? ' tv-header--search' : ''}`}
      role="banner"
    >
      <div className="tv-header__inner">
        <button
          type="button"
          className="tv-header__logo"
          onClick={() => onChange('home')}
          aria-label="Play-TV — Início"
        >
          <img className="tv-header__logo-img" src={LOGO_SRC} alt="" width={36} height={36} />
        </button>

        <nav className="tv-header__nav" aria-label="Navegação principal">
          {LINKS.map((item) => (
            <button
              key={item.id}
              type="button"
              className={`tv-header__link${active === item.id ? ' is-active' : ''}`}
              onClick={() => onChange(item.id)}
              aria-current={active === item.id ? 'page' : undefined}
            >
              {item.label}
            </button>
          ))}
        </nav>

        <div className="tv-header__actions">
          <div
            className={`tv-header__search${searchOpen ? ' is-open' : ''}`}
            role="search"
          >
            <button
              type="button"
              className="tv-header__search-toggle"
              onClick={openSearch}
              aria-label="Buscar"
              aria-expanded={searchOpen}
            >
              <IconSearch />
            </button>
            <label className="sr-only" htmlFor="tv-header-search">
              Buscar filmes e séries
            </label>
            <input
              id="tv-header-search"
              ref={inputRef}
              type="search"
              className="tv-header__search-input"
              value={query}
              onChange={(e) => {
                onQuery(e.target.value);
                onChange('search');
                setSearchOpen(true);
              }}
              onFocus={() => {
                onChange('search');
                setSearchOpen(true);
              }}
              onBlur={closeSearch}
              placeholder="Títulos, gêneros…"
              autoComplete="off"
              autoCorrect="off"
              spellCheck={false}
            />
            {query.trim() ? (
              <button
                type="button"
                className="tv-header__search-clear"
                onClick={() => {
                  onQuery('');
                  inputRef.current?.focus();
                }}
                aria-label="Limpar busca"
              >
                ×
              </button>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
}

function IconSearch() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.65} aria-hidden>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16.5 16.5 20 20" strokeLinecap="round" />
    </svg>
  );
}