#!/usr/bin/env node
/**
 * Varre acervo_playtv.json: labels de áudio, conflitos de fileId Drive, títulos sujos.
 * Uso: node scripts/audit-catalog-drive.mjs
 */
import { readFileSync, writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const catalogPath = join(root, 'public/catalogo/acervo_playtv.json');
const items = JSON.parse(readFileSync(catalogPath, 'utf8'));

const isGenericLabel = (l) => {
  const t = (l || '').trim();
  if (!t || /^assistir$/i.test(t)) return true;
  if (/^assistir\s*[·•\-–]/i.test(t)) return true;
  if (/^op[cç][aã]o\s*\d+$/i.test(t)) return true;
  return false;
};

const fileIdRe = /\/file\/d\/([^/]+)/;
const map = new Map();

for (const it of items) {
  const add = (url, meta) => {
    const m = url?.match(fileIdRe);
    if (!m) return;
    const fid = m[1];
    if (!map.has(fid)) map.set(fid, []);
    map.get(fid).push(meta);
  };
  for (const l of it.links || []) {
    add(l.url, { titulo: it.titulo, id: it.id, label: l.label });
  }
  for (const temp of it.temporadas || []) {
    for (const ep of temp.episodios || []) {
      for (const l of ep.links || []) {
        add(l.url, {
          titulo: `${it.titulo} S${temp.numero}E${ep.numero}`,
          id: it.id,
          label: l.label,
        });
      }
    }
  }
}

function isSameWork(a, b) {
  if (a.id === b.id) return true;
  const strip = (s) => s.replace(/\s*T?\d+E\d+$/i, '').trim();
  return strip(a.titulo) === strip(b.titulo);
}

const crossMovie = [];
for (const [fileId, refs] of map) {
  const uniqIds = [...new Set(refs.map((r) => r.id))];
  if (uniqIds.length < 2) continue;
  let conflict = false;
  for (let i = 0; i < uniqIds.length && !conflict; i++) {
    for (let j = i + 1; j < uniqIds.length; j++) {
      const ra = refs.find((r) => r.id === uniqIds[i]);
      const rb = refs.find((r) => r.id === uniqIds[j]);
      if (!isSameWork(ra, rb)) conflict = true;
    }
  }
  if (conflict) crossMovie.push({ fileId, refs });
}

const titulosSujos = items.filter((it) => {
  const t = it.titulo || '';
  return /<br|drive\.google|https?:\/\//i.test(t) || t.length > 80;
});

const driveAlerts = [];
for (const it of items) {
  const videoLinks = (it.links || []).filter((l) => l?.url?.includes('drive.google'));
  if (!videoLinks.length) continue;
  const labels = videoLinks.map((l) => l.label);
  if (labels.every(isGenericLabel)) {
    driveAlerts.push({
      id: it.id,
      titulo: it.titulo,
      tmdbId: it.tmdbId ?? null,
      labels,
    });
  }
}

const mkvPattern = /\.mkv(\?|#|$)|\.mkv"/i;
const hevcHint = /\b(x265|hevc|h\.?265|10.?bit|hdr)\b/i;
const mkvWeb = [];

const pushMkvRisk = (it, url, label, where) => {
  const u = url || '';
  const name = `${u} ${label || ''} ${it.titulo || ''}`;
  const mkv = mkvPattern.test(u) || /\b\.mkv\b/i.test(label || '');
  const hevc = hevcHint.test(name);
  if (!mkv && !hevc) return;
  mkvWeb.push({
    id: it.id,
    titulo: it.titulo,
    tipo: it.tipo,
    tmdbId: it.tmdbId ?? null,
    where,
    url: u.slice(0, 200),
    label: label || null,
    mkv,
    hevcHint: hevc,
  });
};

for (const it of items) {
  for (const l of it.links || []) {
    pushMkvRisk(it, l.url, l.label, 'links');
  }
  for (const temp of it.temporadas || []) {
    for (const ep of temp.episodios || []) {
      for (const l of ep.links || []) {
        pushMkvRisk(
          it,
          l.url,
          l.label,
          `temporadas S${temp.numero}E${ep.numero}`,
        );
      }
    }
  }
}

const outDir = join(root, 'docs');
writeFileSync(join(outDir, 'catalogo-drive-conflitos-titulo.json'), JSON.stringify(crossMovie, null, 2));
writeFileSync(join(outDir, 'catalogo-mkv-web.json'), JSON.stringify(mkvWeb, null, 2));

console.log('Drive fileIds com filme errado partilhado:', crossMovie.length);
crossMovie.forEach(({ fileId, refs }) => {
  console.log(' ', fileId, '→', [...new Set(refs.map((r) => r.titulo))].join(' | '));
});
console.log('Títulos sujos:', titulosSujos.length);
titulosSujos.forEach((it) => console.log(' ', it.titulo.slice(0, 90)));
console.log('Com label de áudio genérico:', driveAlerts.length);
console.log('Risco MKV/HEVC para web (mkvWeb):', mkvWeb.length);
if (mkvWeb.length) {
  mkvWeb.slice(0, 8).forEach((r) => console.log(' ', r.titulo, r.where, r.mkv ? 'MKV' : '', r.hevcHint ? 'HEVC?' : ''));
  if (mkvWeb.length > 8) console.log('  … ver docs/catalogo-mkv-web.json');
}