/**
 * Atualiza capa/imagemFundo nos JSON de demo via API TMDB.
 * Uso: node scripts/refreshSeedPosters.mjs
 */
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dirname, '..');
const envPath = path.join(root, '.env');
const key = (() => {
  if (!fs.existsSync(envPath)) return '';
  const line = fs
    .readFileSync(envPath, 'utf8')
    .split('\n')
    .find((l) => l.startsWith('VITE_TMDB_API_KEY='));
  return line?.slice('VITE_TMDB_API_KEY='.length).trim() || '';
})();

if (!key) {
  console.error('Defina VITE_TMDB_API_KEY no .env');
  process.exit(1);
}

const IMAGE = 'https://image.tmdb.org/t/p';

function posterUrl(p) {
  return p ? `${IMAGE}/w500${p.startsWith('/') ? p : `/${p}`}` : '';
}
function backdropUrl(p) {
  return p ? `${IMAGE}/w1280${p.startsWith('/') ? p : `/${p}`}` : '';
}

async function tmdbMovie(id) {
  const url = `https://api.themoviedb.org/3/movie/${id}?api_key=${key}&language=pt-BR`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`TMDB ${id}: ${res.status}`);
  return res.json();
}

async function patchFile(filePath, tipo = 'movie') {
  const full = path.join(root, filePath);
  const raw = JSON.parse(fs.readFileSync(full, 'utf8'));
  const list = Array.isArray(raw) ? raw : raw.filmes || [];
  for (const item of list) {
    if (!item.tmdbId) continue;
    const media = tipo === 'series' ? 'tv' : 'movie';
    const url = `https://api.themoviedb.org/3/${media}/${item.tmdbId}?api_key=${key}&language=pt-BR`;
    const res = await fetch(url);
    if (!res.ok) {
      console.warn(`skip ${item.titulo}: ${res.status}`);
      continue;
    }
    const d = await res.json();
    item.capa = posterUrl(d.poster_path);
    item.imagemFundo = backdropUrl(d.backdrop_path);
    console.log(item.titulo, item.capa ? 'ok' : 'sem poster');
    await new Promise((r) => setTimeout(r, 280));
  }
  if (Array.isArray(raw)) {
    fs.writeFileSync(full, JSON.stringify(list, null, 2) + '\n');
  } else {
    raw.filmes = list;
    fs.writeFileSync(full, JSON.stringify(raw, null, 2) + '\n');
  }
}

await patchFile('public/data/filmes.json');
await patchFile('public/data/catalogo_completo.json');
console.log('Seed atualizado.');