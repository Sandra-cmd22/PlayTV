import { useRef, type ReactNode, type Ref } from 'react';
import { useFocusable } from '../focus/useFocusable';
import { publicAssetUrl } from '../../lib/publicAssetUrl';
import { isTizenBuild } from '../platform/isTizenBuild';

const LOGO_SRC = publicAssetUrl('play-tv-logo.png');

export type TvNav = 'home' | 'search' | 'movies' | 'series' | 'favorites' | 'browse';

interface Props {
  active: TvNav;
  onChange: (nav: TvNav) => void;
  query: string;
  onQuery: (q: string) => void;
}

const STROKE = 1.55;

function IconSearch() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={STROKE} aria-hidden>
      <circle cx="11" cy="11" r="6.5" />
      <path d="M16.5 16.5 20 20" strokeLinecap="round" />
    </svg>
  );
}

function IconHome() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={STROKE} aria-hidden>
      <path d="M4 10.5 12 4l8 6.5V19a1 1 0 0 1-1 1h-5v-6h-4v6H5a1 1 0 0 1-1-1v-8.5Z" strokeLinejoin="round" />
    </svg>
  );
}

function IconMovies() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={STROKE} aria-hidden>
      <rect x="4" y="5" width="16" height="14" rx="2" />
      <path d="M8 5v14M16 5v14M4 10h4M16 10h4M4 14h4M16 14h4" strokeLinecap="round" />
    </svg>
  );
}

function IconTv() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={STROKE} aria-hidden>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M8 20h8" strokeLinecap="round" />
      <path d="M12 18v2" strokeLinecap="round" />
    </svg>
  );
}

function IconCheck() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={STROKE} aria-hidden>
      <circle cx="12" cy="12" r="8" />
      <path d="m8.5 12 2.2 2.2L15.5 9.5" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function IconGrid() {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={STROKE} aria-hidden>
      <rect x="4" y="4" width="6" height="6" rx="1.2" />
      <rect x="14" y="4" width="6" height="6" rx="1.2" />
      <rect x="4" y="14" width="6" height="6" rx="1.2" />
      <rect x="14" y="14" width="6" height="6" rx="1.2" />
    </svg>
  );
}

const MAIN: { id: TvNav; label: string; icon: ReactNode }[] = [
  { id: 'home', label: 'Início', icon: <IconHome /> },
  { id: 'movies', label: 'Filmes', icon: <IconMovies /> },
  { id: 'series', label: 'Séries', icon: <IconTv /> },
  { id: 'favorites', label: 'Minha lista', icon: <IconCheck /> },
];

function NavBtn({
  focusId,
  focusOrder,
  label,
  active,
  onClick,
  children,
  className = '',
}: {
  focusId: string;
  focusOrder: number;
  label: string;
  active: boolean;
  onClick: () => void;
  children: ReactNode;
  className?: string;
}) {
  const { ref, className: focusClass, tabIndex } = useFocusable(
    focusId,
    {
      scope: 'sidebar',
      region: 'sidebar',
      order: focusOrder,
      onActivate: onClick,
    },
    [onClick],
  );

  return (
    <button
      ref={ref as Ref<HTMLButtonElement>}
      type="button"
      className={`tv-sidebar__btn ${active ? 'is-active' : ''} ${focusClass} ${className}`.trim()}
      onClick={onClick}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      data-label={label}
      tabIndex={tabIndex}
    >
      <span className="tv-sidebar__icon">{children}</span>
      <span className="tv-sidebar__label">{label}</span>
    </button>
  );
}

export function TvSidebar({ active, onChange, query, onQuery }: Props) {
  const inputRef = useRef<HTMLInputElement>(null);

  const focusSearch = () => {
    onChange('search');
    window.setTimeout(() => inputRef.current?.focus(), 0);
  };

  const searchBtn = useFocusable(
    'sidebar:search',
    {
      scope: 'sidebar',
      region: 'sidebar',
      order: 0,
      onActivate: focusSearch,
    },
    [focusSearch],
  );

  return (
    <aside className="tv-sidebar" aria-label="Menu principal">
      <button
        type="button"
        className="tv-logo-box"
        onClick={() => onChange('home')}
        aria-label="Início"
        tabIndex={isTizenBuild() ? -1 : undefined}
      >
        <img className="tv-logo-box__img" src={LOGO_SRC} alt="" width={44} height={44} />
      </button>

      <div className="tv-sidebar__stack">
        <div
          className={`tv-sidebar__search ${active === 'search' ? 'is-active' : ''}`}
          role="search"
        >
          <button
            ref={searchBtn.ref as Ref<HTMLButtonElement>}
            type="button"
            className={`tv-sidebar__search-icon-btn ${searchBtn.className}`.trim()}
            onClick={focusSearch}
            aria-label="Buscar"
            tabIndex={searchBtn.tabIndex}
          >
            <IconSearch />
          </button>
          <label className="sr-only" htmlFor="tv-sidebar-search">
            Buscar filmes e séries
          </label>
          <input
            id="tv-sidebar-search"
            ref={inputRef}
            type="search"
            className="tv-sidebar__search-input"
            value={query}
            onChange={(e) => {
              onQuery(e.target.value);
              onChange('search');
            }}
            onFocus={() => onChange('search')}
            placeholder="Buscar…"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            tabIndex={isTizenBuild() ? -1 : undefined}
          />
          {query.trim() ? (
            <button
              type="button"
              className="tv-sidebar__search-clear"
              onClick={() => onQuery('')}
              aria-label="Limpar busca"
            >
              ×
            </button>
          ) : null}
        </div>

        <nav className="tv-sidebar__nav" aria-label="Seções">
          {MAIN.map((item) => (
            <NavBtn
              key={item.id}
              focusId={`sidebar:${item.id}`}
              focusOrder={
                item.id === 'home'
                  ? 1
                  : item.id === 'movies'
                    ? 2
                    : item.id === 'series'
                      ? 3
                      : 4
              }
              label={item.label}
              active={active === item.id}
              onClick={() => onChange(item.id)}
            >
              {item.icon}
            </NavBtn>
          ))}
        </nav>

        <NavBtn
          focusId="sidebar:browse"
          focusOrder={5}
          label="Catálogo"
          active={active === 'browse'}
          onClick={() => onChange('browse')}
          className={isTizenBuild() ? '' : 'tv-sidebar__btn--bottom'}
        >
          <IconGrid />
        </NavBtn>
      </div>
    </aside>
  );
}