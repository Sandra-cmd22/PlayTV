#!/usr/bin/env node
/**
 * Build Tizen + copia dist/ e public/ para tizen/Play-TV/ (raiz do widget WGT).
 */
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const widgetRoot = join(root, 'tizen', 'Play-TV');
const dist = join(root, 'dist');
const publicDir = join(root, 'public');

function log(msg) {
  console.log(`[package-tizen] ${msg}`);
}

function ensureIcons() {
  const iconPath = join(widgetRoot, 'icon.png');
  if (existsSync(iconPath)) return;
  const svg = join(publicDir, 'favicon.svg');
  try {
    execSync(`sips -s format png "${svg}" --out "${iconPath}" -z 117 117`, {
      stdio: 'pipe',
    });
    log('Ícone gerado com sips (117×117).');
  } catch {
    log('AVISO: não foi possível gerar icon.png. Coloque tizen/Play-TV/icon.png manualmente.');
  }
}

function copyDist() {
  if (!existsSync(dist)) {
    throw new Error('Pasta dist/ ausente. Rode npm run build:tizen antes.');
  }
  for (const name of ['index.html', 'assets', 'favicon.svg', 'icons.svg']) {
    const src = join(dist, name);
    const dest = join(widgetRoot, name);
    if (!existsSync(src)) continue;
    rmSync(dest, { recursive: true, force: true });
    cpSync(src, dest, { recursive: true });
  }
}

function copyPublicData() {
  for (const dir of ['data', 'catalogo']) {
    const src = join(publicDir, dir);
    const dest = join(widgetRoot, dir);
    if (!existsSync(src)) {
      log(`AVISO: public/${dir} não encontrado.`);
      continue;
    }
    rmSync(dest, { recursive: true, force: true });
    cpSync(src, dest, { recursive: true });
    log(`Copiado public/${dir} → tizen/Play-TV/${dir}`);
  }
}

/** Tizen WebKit: script clássico, sem crossorigin (file/widget origin). */
function patchIndexHtmlForTizen() {
  const htmlPath = join(widgetRoot, 'index.html');
  let html = readFileSync(htmlPath, 'utf8');
  html = html
    .replace(/\s+crossorigin(="[^"]*")?/g, '')
    .replace(/<script type="module"/g, '<script defer')
    .replace(/\s+type="module"/g, '');
  if (!html.includes('webapis/webapis.js')) {
    html = html.replace(
      /<script defer src="\.\/assets\/app\.js"><\/script>/,
      '<script type="text/javascript" src="$WEBAPIS/webapis/webapis.js"></script>\n    <script defer src="./assets/app.js"></script>',
    );
  }
  writeFileSync(htmlPath, html);
  log('index.html ajustado para Tizen (script clássico, sem crossorigin).');
}

function validateIndexHtml() {
  const htmlPath = join(widgetRoot, 'index.html');
  const html = readFileSync(htmlPath, 'utf8');
  const issues = [];
  if (/\ssrc="\/assets\//.test(html) || /\shref="\/assets\//.test(html)) {
    issues.push('index.html ainda referencia /assets/ absoluto (esperado ./assets/).');
  }
  if (!/\.\/assets\//.test(html) && !/assets\//.test(html)) {
    issues.push('index.html sem referência a assets/.');
  }
  if (issues.length) {
    issues.forEach((i) => log(`VALIDAÇÃO: ${i}`));
    process.exitCode = 1;
  } else {
    log('index.html OK (caminhos relativos).');
  }
}

function validateCatalog() {
  const checks = [
    'data/catalogo_completo.json',
    'catalogo/acervo_playtv.json',
    'catalogo/sync_meta.json',
  ];
  for (const rel of checks) {
    const p = join(widgetRoot, rel);
    if (!existsSync(p)) {
      log(`VALIDAÇÃO: ausente no pacote — ${rel}`);
      process.exitCode = 1;
    }
  }
  if (process.exitCode !== 1) log('JSON de catálogo presentes no pacote.');
}

mkdirSync(widgetRoot, { recursive: true });

log('Build Vite (mode tizen)...');
execSync('npm run build:tizen', { cwd: root, stdio: 'inherit' });

copyDist();
copyPublicData();
ensureIcons();
patchIndexHtmlForTizen();
validateIndexHtml();
validateCatalog();

log(`Widget pronto em: ${widgetRoot}`);
log('Próximo passo: assinar e empacotar .wgt pelo Tizen Studio ou `tizen package` (ver tizen/README.md).');