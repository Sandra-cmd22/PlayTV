#!/usr/bin/env node
/** Valida estrutura mínima do widget antes de assinar WGT. */
import { existsSync, readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const widgetRoot = join(dirname(fileURLToPath(import.meta.url)), '..', 'tizen', 'Play-TV');

const required = [
  'config.xml',
  'index.html',
  'icon.png',
  'assets',
  'data/catalogo_completo.json',
  'catalogo/acervo_playtv.json',
];

let ok = true;
for (const rel of required) {
  const p = join(widgetRoot, rel);
  if (!existsSync(p)) {
    console.error(`Falta: tizen/Play-TV/${rel}`);
    ok = false;
  }
}

if (ok) {
  const html = readFileSync(join(widgetRoot, 'index.html'), 'utf8');
  if (html.includes('src="/assets/') || html.includes('href="/assets/')) {
    console.error('index.html usa caminhos absolutos /assets/ — rode npm run package:tizen após build:tizen.');
    ok = false;
  }
}

if (ok) {
  console.log('Estrutura Tizen OK:', widgetRoot);
} else {
  process.exit(1);
}