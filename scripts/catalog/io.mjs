import { readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
export const DEFAULT_CATALOG = join(root, 'public/catalogo/acervo_playtv.json');
export const BACKUP_DIR = join(root, 'public/catalogo/backups');

export function loadItems(path = DEFAULT_CATALOG) {
  const raw = JSON.parse(readFileSync(path, 'utf8'));
  if (Array.isArray(raw)) return { items: raw, wasArray: true };
  return {
    items: [...(raw.filmes ?? []), ...(raw.series ?? [])],
    wasArray: false,
    split: raw,
  };
}

export function saveItems(path, items, wasArray, split) {
  const out = wasArray ? items : { ...split, filmes: items.filter((i) => i.tipo !== 'series' && i.mediaType !== 'tv'), series: items.filter((i) => i.tipo === 'series' || i.mediaType === 'tv') };
  writeFileSync(path, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
}

export function backupCatalog(path = DEFAULT_CATALOG) {
  mkdirSync(BACKUP_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = join(BACKUP_DIR, `acervo_playtv-${stamp}.json`);
  copyFileSync(path, dest);
  return dest;
}