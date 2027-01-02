import { useEffect, useState, type Ref } from 'react';
import type { AnyTitulo } from '../../types/catalog';
import { useFocusable } from '../focus/useFocusable';
import { useHeroAssets } from '../hooks/useHeroAssets';
import { formatRuntime } from '../lib/rows';
import { TvHeroBackdrop } from './TvHeroBackdrop';
import { IconPlay } from './IconPlay';

interface Props {
  items: AnyTitulo[];
  index: number;
  onIndexChange: (i: number) => void;
  onOpen: (id: string) => void;
  onPlay: (item: AnyTitulo) => void;
}

export function TvHero({ items, index, onIndexChange, onOpen, onPlay }: Props) {
  const slideCount = Math.min(5, items.length);
  const slideIndex = slideCount ? index % slideCount : 0;
  const item = items.length ? items[slideIndex] : null;
  const { backdropUrls, logoUrl } = useHeroAssets(item);
  const [paused, setPaused] = useState(false);
  const [focused, setFocused] = useState(false);
  const [hovered, setHovered] = useState(false);
  const [failedLogo, setFailedLogo] = useState<string>();

  useEffect(() => {
    if (slideCount < 2 || paused || focused || hovered) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const timer = window.setInterval(() => {
      if (!document.hidden && !motion.matches) onIndexChange((slideIndex + 1) % slideCount);
    }, 14000);
    return () => window.clearInterval(timer);
  }, [slideCount, slideIndex, paused, focused, hovered, onIndexChange]);

  const playFocus = useFocusable(
    'hero:play',
    {
      scope: 'browse',
      region: 'hero',
      order: 0,
      onActivate: () => item && onPlay(item),
    },
    [item, onPlay],
  );

  const detailsFocus = useFocusable(
    'hero:details',
    {
      scope: 'browse',
      region: 'hero',
      order: 1,
      onActivate: () => item && onOpen(item.id),
    },
    [item, onOpen],
  );

  if (!items.length || !item) {
    return (
      <section className="tv-hero tv-hero--empty">
        <img
          className="tv-hero__bg"
          src="https://image.tmdb.org/t/p/w1280/xOMo8BRKgzPmqPGJx0iNHVmEDuh.jpg"
          alt=""
          aria-hidden
        />
        <div className="tv-hero__shade" aria-hidden />
        <div className="tv-hero__content">
          <h1 className="tv-hero__title">Play-TV</h1>
          <p className="tv-hero__desc">
            Nenhum título no catálogo ainda. Este app <strong>não puxa filmes de links externos</strong> — ele
            mostra só o que você cadastrou ou importou (JSON) no painel{' '}
            <button type="button" className="tv-hero__link" onClick={() => { window.location.hash = 'admin'; }}>
              #admin
            </button>{' '}
            no computador, na mesma origem do navegador.
          </p>
        </div>
      </section>
    );
  }

  const metaParts = [
    ...item.generos.slice(0, 2),
    item.duracaoMin ? formatRuntime(item.duracaoMin) : '',
    item.ano ? String(item.ano) : '',
  ].filter(Boolean);

  return (
    <section
      className={`tv-hero${slideCount > 1 ? ' tv-hero--with-controls' : ''}`}
      aria-label="Destaques"
      onFocus={() => setFocused(true)}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocused(false);
      }}
      onPointerEnter={(event) => { if (event.pointerType === 'mouse') setHovered(true); }}
      onPointerLeave={() => setHovered(false)}
    >
      <TvHeroBackdrop
        item={item}
        variant="hero"
        heroUrls={backdropUrls}
        isActive
      />
      <div className="tv-hero__scrim" aria-hidden />
      <div className="tv-hero__content">
        {logoUrl && logoUrl !== failedLogo ? (
          <img
            src={logoUrl}
            alt={item.titulo}
            className="tv-hero__logo"
            referrerPolicy="no-referrer"
            decoding="async"
            onError={() => setFailedLogo(logoUrl)}
          />
        ) : (
          <h1 className="tv-hero__title">{item.titulo}</h1>
        )}
        {metaParts.length > 0 ? (
          <p className="tv-hero__meta-line">{metaParts.join(' | ')}</p>
        ) : null}
        {item.sinopse ? (
          <p className="tv-hero__desc tv-hero__desc--brief">
            {item.sinopse.slice(0, 200)}
            {item.sinopse.length > 200 ? '…' : ''}
          </p>
        ) : null}
        <div className="tv-hero__cta-row">
          <button
            ref={playFocus.ref as Ref<HTMLButtonElement>}
            type="button"
            className={`tv-action tv-action--primary ${playFocus.className}`.trim()}
            onClick={() => onPlay(item)}
            tabIndex={playFocus.tabIndex}
          >
            <IconPlay size={18} />
            Assistir
          </button>
          <button
            ref={detailsFocus.ref as Ref<HTMLButtonElement>}
            type="button"
            className={`tv-action tv-action--secondary ${detailsFocus.className}`.trim()}
            onClick={() => onOpen(item.id)}
            tabIndex={detailsFocus.tabIndex}
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" aria-hidden="true">
              <circle cx="12" cy="12" r="9" />
              <path d="M12 11v5m0-8h.01" />
            </svg>
            Detalhes
          </button>
        </div>
      </div>
      {slideCount > 1 && <div className="tv-hero__dots" role="group" aria-label="Controles dos destaques">
        <button
          type="button"
          className="tv-hero__dot tv-hero__rotation"
          aria-label={paused ? 'Ativar rotação dos destaques' : 'Pausar rotação dos destaques'}
          onClick={() => setPaused((value) => !value)}
        >
          {paused ? <IconPlay size={18} /> : (
            <svg width="16" height="16" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
              <rect x="4" y="3" width="2.5" height="10" rx="1" />
              <rect x="9.5" y="3" width="2.5" height="10" rx="1" />
            </svg>
          )}
        </button>
        {items.slice(0, slideCount).map((it, i) => (
          <button
            key={it.id}
            type="button"
            className={`tv-hero__dot ${i === slideIndex ? 'is-active' : ''}`}
            onClick={() => onIndexChange(i)}
            aria-label={`Destaque ${i + 1}: ${it.titulo}`}
            aria-current={i === slideIndex ? 'true' : undefined}
          />
        ))}
      </div>}
    </section>
  );
}
