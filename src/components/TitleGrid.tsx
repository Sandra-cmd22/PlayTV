import type { AnyTitulo } from '../types/catalog';
import { TitleCard } from './TitleCard';

interface Props {
  items: AnyTitulo[];
  onSelect: (id: string) => void;
  emptyMessage?: string;
}

export function TitleGrid({ items, onSelect, emptyMessage }: Props) {
  if (!items.length) {
    return <p className="empty-state">{emptyMessage || 'Nenhum título encontrado.'}</p>;
  }
  return (
    <div className="title-grid">
      {items.map((t) => (
        <TitleCard key={t.id} titulo={t} onOpen={() => onSelect(t.id)} />
      ))}
    </div>
  );
}