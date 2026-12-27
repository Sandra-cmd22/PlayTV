#!/usr/bin/env node
/**
 * Atualiza public/catalogo a partir do Importador-Acervo/output,
 * preservando entradas só locais (ex.: pdfcoffee) e sobrescrevendo ids presentes no export.
 */
import { copyFileSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const importadorOut = join(
  root,
  '../PROJETOS/jsonfilmes/Importador-Acervo/output',
);
const catalogDir = join(root, 'public/catalogo');
const dataDir = join(root, 'public/data');
const acervoPath = join(catalogDir, 'acervo_playtv.json');
const metaPath = join(catalogDir, 'sync_meta.json');
const importAcervo = join(importadorOut, 'acervo_playtv.json');
const importMeta = join(importadorOut, 'sync_meta.json');
const importOriginal = join(importadorOut, 'acervo_original.json');

const QUEDA_ID = 'zYi4p4ymhxnwj4iFrGT2';
const QUEDA_URL =
  'https://drive.google.com/file/d/1ypyh-9Hqz5aD6o00lFsLgYDQh6YmAn45/view?usp=drivesdk';
const CRIME_FILE =
  'https://drive.google.com/file/d/18yfWt04wKYOrdIohLvYjyyBW6Wi44c4x/view?usp=drivesdk';
const CRIME_ID = 'playtv-manual-anatomia-um-crime-en';

function loadJson(path) {
  return JSON.parse(readFileSync(path, 'utf8'));
}

const incoming = loadJson(importAcervo);
const local = loadJson(acervoPath);
const incomingById = new Map(incoming.map((t) => [t.id, t]));
const seen = new Set();
const merged = [];

for (const row of local) {
  if (incomingById.has(row.id)) {
    merged.push(incomingById.get(row.id));
    seen.add(row.id);
  } else {
    merged.push(row);
  }
}
for (const row of incoming) {
  if (!seen.has(row.id)) {
    merged.push(row);
    seen.add(row.id);
  }
}

function patchAnatomia(items) {
  const queda = items.find((t) => t.id === QUEDA_ID);
  if (queda?.links?.length) {
    queda.links = [
      {
        ...queda.links[0],
        url: QUEDA_URL,
      },
    ];
  }

  let crime = items.find((t) => t.id === CRIME_ID);
  if (!crime) {
    crime = {
      id: CRIME_ID,
      titulo: 'Anatomia de um Crime',
      tituloOriginal: 'Anatomy of a Crime',
      mediaType: 'movie',
      tipo: 'movie',
      generos: ['Crime', 'Documentário'],
      links: [
        {
          url: CRIME_FILE,
          label: 'Inglês',
          idioma: 'en',
        },
      ],
      temporadas: [],
      origemDados: 'playtv-correcao-manual',
      ano: null,
      sinopse: null,
      capa: null,
      imagemFundo: null,
    };
    items.push(crime);
  } else {
    crime.links = [{ url: CRIME_FILE, label: 'Inglês', idioma: 'en' }];
    crime.titulo = 'Anatomia de um Crime';
    crime.tituloOriginal = crime.tituloOriginal || 'Anatomy of a Crime';
  }

  const crimeFileId = '18yfWt04wKYOrdIohLvYjyyBW6Wi44c4x';
  for (const t of items) {
    if (t.id === CRIME_ID || t.id === QUEDA_ID) continue;
    if (!Array.isArray(t.links)) continue;
    t.links = t.links.filter((l) => !String(l.url || '').includes(crimeFileId));
    if (t.tipo === 'movie' && t.links.length === 0) {
      t.incompleto = true;
    }
  }
}

patchAnatomia(merged);

function inferIdiomaFromSelos(selos, ctx) {
  const badges = (selos || []).map((s) => String(s));
  const legendado = badges.some((b) => /^legendado$/i.test(b));
  if (legendado) return 'en';
  if (ctx.total > 1 && ctx.anyLegendado && !legendado) return 'pt-BR';
  if (badges.some((b) => /dublad/i.test(b))) return 'pt-BR';
  return undefined;
}

function applySelosFromOriginal(items) {
  let orig;
  try {
    orig = loadJson(importOriginal);
  } catch {
    return;
  }
  const docs = orig.documentos || [];
  const byId = new Map(docs.map((d) => [d.id, d.dados || d]));
  for (const item of items) {
    const dados = byId.get(item.id);
    const srcLinks = dados?.links;
    if (!Array.isArray(srcLinks) || !Array.isArray(item.links)) continue;
    const anyLegendado = srcLinks.some((l) =>
      (l?.selos || []).some((s) => /^legendado$/i.test(String(s))),
    );
    const ctx = { total: srcLinks.length, anyLegendado };
  item.links = item.links.map((link, i) => {
      const src = srcLinks.find((s) => String(s?.url || '').trim() === String(link.url || '').trim()) || srcLinks[i];
      const selos = src?.selos;
      if (!Array.isArray(selos) || !selos.length) return link;
      const badges = selos.map((s) => String(s).trim()).filter(Boolean);
      const idioma = inferIdiomaFromSelos(badges, ctx);
      return {
        ...link,
        badges,
        ...(idioma ? { idioma } : {}),
      };
    });
  }
}

applySelosFromOriginal(merged);

writeFileSync(acervoPath, `${JSON.stringify(merged, null, 2)}\n`, 'utf8');

let meta;
try {
  meta = loadJson(importMeta);
} catch {
  meta = loadJson(metaPath);
}
meta.ultimaAtualizacao = new Date().toISOString();
meta.totalTitulos = merged.length;
meta.filmes = merged.filter((t) => t.tipo === 'movie' || t.mediaType === 'movie').length;
meta.series = merged.filter((t) => t.tipo === 'series' || t.mediaType === 'series').length;
meta.ultimaAtualizacaoOk = true;
writeFileSync(metaPath, `${JSON.stringify(meta, null, 2)}\n`, 'utf8');

function isSeries(row) {
  return row.tipo === 'series' || row.mediaType === 'tv';
}

const filmes = merged.filter((t) => !isSeries(t));
const series = merged.filter((t) => isSeries(t));
const catalogoCompleto = {
  meta: {
    version: 1,
    atualizadoEm: meta.ultimaAtualizacao,
    origem: 'acervo_playtv',
    contagemFilmes: filmes.length,
    contagemSeries: series.length,
    titulosCatalogo: merged.length,
  },
  generos: [],
  filmes,
  series,
};
writeFileSync(join(dataDir, 'filmes.json'), `${JSON.stringify(filmes, null, 2)}\n`, 'utf8');
writeFileSync(join(dataDir, 'series.json'), `${JSON.stringify(series, null, 2)}\n`, 'utf8');
writeFileSync(
  join(dataDir, 'catalogo_completo.json'),
  `${JSON.stringify(catalogoCompleto, null, 2)}\n`,
  'utf8',
);

for (const name of ['drive_merge_relatorio.txt', 'pdf_merge_relatorio.txt']) {
  try {
    copyFileSync(join(importadorOut, name), join(catalogDir, name));
  } catch {
    /* opcional */
  }
}

console.log(
  JSON.stringify(
    {
      mergedTotal: merged.length,
      fromImportador: incoming.length,
      preservedLocalOnly: local.length - seen.size + merged.length - incoming.length,
      anatomiaQueda: merged.find((t) => t.id === QUEDA_ID)?.links?.[0]?.url,
      anatomiaCrime: CRIME_ID,
      filmes: filmes.length,
      series: series.length,
      oCorpo: series.find((t) => t.tituloOriginal === 'The Body')?.titulo ?? null,
    },
    null,
    2,
  ),
);