#!/usr/bin/env node
/**
 * Correções seguras no JSON (títulos, idioma unknown, pendências).
 * Sempre faz backup antes de --write.
 */
import { writeFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { backupCatalog, loadItems, saveItems, DEFAULT_CATALOG } from './io.mjs';

const distApply = join(dirname(fileURLToPath(import.meta.url)), '../../dist-catalog-validate/applySafeFixes.js');

const write = process.argv.includes('--write');
const dry = !write;

async function main() {
  const { items, wasArray, split } = loadItems();
  let applySafeFixes;
  try {
    const mod = await import(pathToFileURL(distApply).href);
    applySafeFixes = mod.applySafeFixes;
  } catch {
    console.error('Rode antes: npm run catalog:build-lib');
    process.exit(1);
  }

  const { items: next, alterados, resumo } = applySafeFixes(items);
  console.log(dry ? 'Modo dry-run (use --write para gravar)' : 'Gravando alterações…');
  console.log('Itens alterados:', alterados);
  resumo.slice(0, 25).forEach((l) => console.log(' ', l));
  if (resumo.length > 25) console.log(` … +${resumo.length - 25} linhas`);

  if (write) {
    const backup = backupCatalog();
    console.log('Backup:', backup);
    saveItems(DEFAULT_CATALOG, next, wasArray, split);
    console.log('Catálogo atualizado:', DEFAULT_CATALOG);
  }
}

main();