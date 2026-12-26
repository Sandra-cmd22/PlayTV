/**
 * Valida classificação filme×série do acervo (mesmas regras que acervoMediaTipo.ts).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const acervoPath = path.join(__dirname, '../public/catalogo/acervo_playtv.json');

function temporadaComEpisodios(raw) {
  const temps = raw.temporadas ?? raw.seasons;
  if (!Array.isArray(temps) || temps.length === 0) return false;
  return temps.some((temp) => {
    if (!temp || typeof temp !== 'object') return false;
    const eps = temp.episodios ?? temp.episodes;
    return Array.isArray(eps) && eps.length > 0;
  });
}

function resolveCatalogMediaTipo(raw) {
  const declared = String(raw.mediaType ?? raw.media_type ?? raw.tipo ?? raw.type ?? '')
    .trim()
    .toLowerCase();
  if (declared === 'movie' || declared === 'film' || declared === 'filme') return 'movie';
  if (declared === 'tv' || declared === 'series' || declared.includes('serie')) return 'series';
  if (temporadaComEpisodios(raw)) return 'series';
  return 'movie';
}

const text = fs.readFileSync(acervoPath, 'utf8');
const rows = JSON.parse(text);
if (!Array.isArray(rows)) {
  console.error('Acervo deve ser um array JSON');
  process.exit(1);
}

let filmes = 0;
let series = 0;
const seen = new Set();
let duplicados = 0;

for (const row of rows) {
  const id = String(row.id || '').trim();
  if (id) {
    if (seen.has(id)) duplicados++;
    else seen.add(id);
  }
  if (resolveCatalogMediaTipo(row) === 'series') series++;
  else filmes++;
}

const out = {
  arquivo: path.basename(acervoPath),
  titulosNoJson: rows.length,
  idsUnicos: seen.size,
  idsDuplicadosIgnorados: duplicados,
  classificadosFilmes: filmes,
  classificadosSeries: series,
};

console.log(JSON.stringify(out, null, 2));