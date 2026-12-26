import { publicAssetUrl } from '../lib/publicAssetUrl';
import type { AppView } from '../types/catalog';

const ITEMS: { id: AppView; label: string; icon: string }[] = [
  { id: 'inicio', label: 'Início', icon: '⌂' },
  { id: 'filmes', label: 'Filmes', icon: '▶' },
  { id: 'series', label: 'Séries', icon: '☰' },
  { id: 'favoritos', label: 'Favoritos', icon: '★' },
  { id: 'generos', label: 'Gêneros', icon: '◆' },
  { id: 'gerenciar', label: 'Gerenciar', icon: '⚙' },
];

interface Props {
  view: AppView;
  onChange: (v: AppView) => void;
  counts: { filmes: number; series: number; favoritos: number; incompletos: number };
}

export function NavRail({ view, onChange, counts }: Props) {
  const badge = (id: AppView) => {
    if (id === 'filmes') return counts.filmes;
    if (id === 'series') return counts.series;
    if (id === 'favoritos') return counts.favoritos;
    if (id === 'gerenciar' && counts.incompletos > 0) return counts.incompletos;
    return 0;
  };

  return (
    <nav className="nav-rail" aria-label="Navegação principal">
      <div className="brand">
        <img
          className="brand__logo-img"
          src={publicAssetUrl('playtvlogo.svg')}
          alt="Play-TV"
          width={36}
          height={36}
        />
        <span className="brand__logo">Play-TV</span>
        <span className="brand__tag">Catálogo local</span>
      </div>
      <ul className="nav-rail__list">
        {ITEMS.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              className={`nav-rail__btn ${view === item.id ? 'is-active' : ''}`}
              onClick={() => onChange(item.id)}
              aria-current={view === item.id ? 'page' : undefined}
            >
              <span className="nav-rail__icon" aria-hidden>
                {item.icon}
              </span>
              <span className="nav-rail__label">{item.label}</span>
              {badge(item.id) > 0 && (
                <span className="nav-rail__badge">{badge(item.id)}</span>
              )}
            </button>
          </li>
        ))}
      </ul>
    </nav>
  );
}