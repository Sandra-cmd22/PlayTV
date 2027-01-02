import { useEffect, useRef, useState, type Ref } from 'react';
import { useFocusable } from '../focus/useFocusable';
import type { HomeBrandCollection, HomeBrandId } from '../lib/homeCuratedRows';
import { homeBrandLogoSources } from '../lib/homeTopicLogos';

function BrandMark({ sources, title }: { sources: string[]; title: string }) {
  const [sourceIndex, setSourceIndex] = useState(0);
  const source = sources[sourceIndex];
  return source
    ? <img className="tv-brand-mark__image" src={source} alt="" onError={() => setSourceIndex((index) => index + 1)} />
    : <span className="tv-brand-mark__fallback">{title}</span>;
}

function BrandCard({ id, title, index, active, onSelect }: {
  id: HomeBrandId;
  title: string;
  index: number;
  active: boolean;
  onSelect: () => void;
}) {
  const sources = homeBrandLogoSources(id);
  const focus = useFocusable(
    `homeFilter:${id}`,
    { scope: 'browse', region: 'homeFilter', order: index, onActivate: onSelect },
    [index, onSelect],
  );
  return (
    <button
      ref={focus.ref as Ref<HTMLButtonElement>}
      id={`tv-brand-${id}`}
      type="button"
      className={`tv-brand-card ${focus.className}`.trim()}
      aria-label={title}
      aria-pressed={active}
      aria-controls="tv-home-collection"
      tabIndex={focus.tabIndex}
      onClick={onSelect}
    >
      <span aria-hidden="true" className={`tv-brand-mark tv-brand-mark--${id}`}>
        <BrandMark key={sources.join('|')} sources={sources} title={title} />
      </span>
    </button>
  );
}

export function TvBrandCarousel({ brands, selected, onChange }: {
  brands: HomeBrandCollection[];
  selected: HomeBrandId | null;
  onChange: (id: HomeBrandId | null) => void;
}) {
  const track = useRef<HTMLDivElement>(null);
  const [canScroll, setCanScroll] = useState(false);
  useEffect(() => {
    const el = track.current;
    if (!el) return;
    const update = () => setCanScroll(el.scrollWidth > el.clientWidth + 1);
    const observer = new ResizeObserver(update);
    observer.observe(el);
    update();
    return () => observer.disconnect();
  }, [brands.length]);
  const move = (direction: number) => {
    const el = track.current;
    if (!el) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    el.scrollBy({ left: direction * el.clientWidth * 0.75, behavior: reduced ? 'instant' : 'smooth' });
  };

  return (
    <section aria-label="Coleções por marca" className="tv-brand-carousel">
      <div className="tv-row__track-wrap tv-row__track-wrap--carousel">
        {canScroll && <button type="button" className="tv-row__arrow tv-row__arrow--prev" onClick={() => move(-1)} aria-label="Marcas anteriores">‹</button>}
        <div className="tv-brand-carousel__track" ref={track}>
          {brands.map((brand, index) => (
            <BrandCard
              key={brand.id}
              id={brand.id}
              title={brand.row.title}
              index={index}
              active={selected === brand.id}
              onSelect={() => onChange(selected === brand.id ? null : brand.id)}
            />
          ))}
        </div>
        {canScroll && <button type="button" className="tv-row__arrow tv-row__arrow--next" onClick={() => move(1)} aria-label="Mais marcas">›</button>}
      </div>
    </section>
  );
}
