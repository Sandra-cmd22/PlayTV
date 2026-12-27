import type { Ref } from 'react';
import { useFocusable } from '../focus/useFocusable';
import type { HomeFeedFilter } from '../lib/rows';

const OPTIONS: { id: HomeFeedFilter; label: string }[] = [
  { id: 'all', label: 'Tudo' },
  { id: 'movies', label: 'Filmes' },
  { id: 'series', label: 'Séries' },
];

interface Props {
  value: HomeFeedFilter;
  onChange: (value: HomeFeedFilter) => void;
}

function HomeFilterTab({
  order,
  label,
  active,
  onSelect,
}: {
  order: number;
  label: string;
  active: boolean;
  onSelect: () => void;
}) {
  const f = useFocusable(
    `homeFilter:${order}`,
    {
      scope: 'browse',
      region: 'homeFilter',
      order,
      onActivate: onSelect,
    },
    [onSelect],
  );
  return (
    <button
      ref={f.ref as Ref<HTMLButtonElement>}
      type="button"
      role="tab"
      aria-selected={active}
      className={`tv-home-filter__tab ${active ? 'is-active' : ''} ${f.className}`.trim()}
      onClick={onSelect}
      tabIndex={f.tabIndex}
    >
      {label}
    </button>
  );
}

export function TvHomeFilter({ value, onChange }: Props) {
  return (
    <div
      className="tv-home-filter"
      role="tablist"
      aria-label="Filtrar fileiras da página inicial"
    >
      {OPTIONS.map((opt, i) => (
        <HomeFilterTab
          key={opt.id}
          order={i}
          label={opt.label}
          active={value === opt.id}
          onSelect={() => onChange(opt.id)}
        />
      ))}
    </div>
  );
}