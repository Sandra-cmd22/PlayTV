#!/usr/bin/env node
/**
 * Validação somente leitura. Para lógica TS, roda após build via import dinâmico do bundle app.
 * Uso: npm run catalog:validate
 */
import { writeFileSync, mkdirSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import { loadItems, DEFAULT_CATALOG } from './io.mjs';

const distValidate = join(dirname(fileURLToPath(import.meta.url)), '../../dist-catalog-validate/validate.js');

async function main() {
  const { items } = loadItems();
  let validateCatalogItems;
  try {
    const mod = await import(pathToFileURL(distValidate).href);
    validateCatalogItems = mod.validateCatalogItems;
  } catch {
    console.error(
      'Compile a lib de validação primeiro: npm run catalog:build-lib',
    );
    process.exit(1);
  }
  const report = validateCatalogItems(items);
  const outDir = join(dirname(fileURLToPath(import.meta.url)), '../../docs');
  mkdirSync(outDir, { recursive: true });
  const outPath = join(outDir, 'catalogo-validacao-ultima.json');
  writeFileSync(outPath, JSON.stringify(report, null, 2));
  console.log('Itens:', report.totalItens);
  console.log('Erros:', report.erros.length, '| Avisos:', report.avisos.length);
  console.log('Conflitos Drive:', report.driveConflitos.length);
  console.log('Relatório:', outPath);
  process.exit(report.erros.length > 0 ? 1 : 0);
}

main();