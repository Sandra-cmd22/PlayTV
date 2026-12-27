#!/usr/bin/env node
import { backupCatalog, DEFAULT_CATALOG } from './io.mjs';

const dest = backupCatalog();
console.log('Backup criado:', dest);
console.log('Origem:', DEFAULT_CATALOG);