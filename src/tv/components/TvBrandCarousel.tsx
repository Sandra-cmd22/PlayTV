import { useRef, useState, type Ref } from 'react';
import { useFocusable } from '../focus/useFocusable';
import { HOME_BRAND_TOPICS, type HomeBrandId } from '../lib/homeCuratedRows';

function BrandMark({ id, title }: { id: HomeBrandId; title: string }) {
  const [imageFailed, setImageFailed] = useState(false);
  if (id === 'a24' && !imageFailed) {
    return <img className="tv-brand-mark__image" src="/logos/a24.png" alt="" onError={() => setImageFailed(true)} />;
  }
  if (id === 'max-hbo') return <><strong>HBO</strong><span>max</span></>;
  if (id === 'star-wars') return <>STAR<br />WARS</>;
  if (id === 'nat-geo') return <><i />National<br />Geographic</>;
  return title;
}

function BrandCard({ id, title, index, active, onSelect }: {
  id: HomeBrandId;
  title: string;
  index: number;
  active: boolean;
  onSelect: () => void;
}) {
  const focus = useFocusable(
    `homeFilter:${id}`,
    { scope: 'browse', region: 'homeFilter', order: index, onActivate: onSelect },
    [index, onSelect],
  );
  return (
    <button
      ref={focus.ref as Ref<HTMLButtonElement>}
      type="button"
      className={`tv-brand-card ${focus.className}`.trim()}
      aria-label={title}
      aria-pressed={active}
      aria-controls="tv-home-collection"
      tabIndex={focus.tabIndex}
      onClick={onSelect}
    >
      <span aria-hidden="true" className={`tv-brand-mark tv-brand-mark--${id}`}>
        <BrandMark id={id} title={title} />
      </span>
    </button>
  );
}

export function TvBrandCarousel({ selected, onChange }: {
  selected: HomeBrandId | null;
  onChange: (id: HomeBrandId | null) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const move = (direction: number) => {
    const el = track.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.75, behavior: reduced ? 'instant' : 'smooth' });
  };

  return (
    <section aria-label="Coleções por marca" className="tv-brand-carousel">
      <div className="tv-row__track-wrap tv-row__track-wrap--carousel">
        <button type="button" className="tv-row__arrow tv-row__arrow--prev" onClick={() => move(-1)} aria-label="Marcas anteriores">‹</button>
        <div className="tv-brand-carousel__track" ref={track}>
          {HOME_BRAND_TOPICS.map((brand, index) => (
            <BrandCard
              key={brand.id}
              id={brand.id}
              title={brand.title}
              index={index}
              active={selected === brand.id}
              onSelect={() => onChange(selected === brand.id ? null : brand.id)}
            />
          ))}
        </div>
        <button type="button" className="tv-row__arrow tv-row__arrow--next" onClick={() => move(1)} aria-label="Mais marcas">›</button>
      </div>
    </section>
  );
}
