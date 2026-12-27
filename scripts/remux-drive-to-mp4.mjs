#!/usr/bin/env node
/**
 * Baixa via proxy Vite (Range) e gera MP4 web (vídeo copy + AAC estéreo).
 * Uso: npm run dev + node scripts/remux-drive-to-mp4.mjs <fileId> [nome-base]
 */
import { spawn } from 'child_process';
import { existsSync, mkdirSync, statSync } from 'fs';
import { open } from 'fs/promises';
import { homedir } from 'os';
import { join } from 'path';

const fileId = process.argv[2];
const baseName = process.argv[3] || `video-${fileId.slice(0, 12)}`;
const proxyBase = process.env.VITE_DEV_PROXY || 'http://localhost:5173';
const outDir = join(homedir(), 'Desktop', 'Videos');
const mkvPath = join(outDir, `${baseName}.mkv`);
const mp4Path = join(outDir, `${baseName}.mp4`);
const CHUNK = 2 * 1024 * 1024;

if (!fileId) {
  console.error('Uso: node scripts/remux-drive-to-mp4.mjs <driveFileId> [nome-base]');
  process.exit(1);
}

mkdirSync(outDir, { recursive: true });

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function probeSize() {
  const url = `${proxyBase}/api/drive-media?id=${encodeURIComponent(fileId)}`;
  const res = await fetch(url, { headers: { Range: 'bytes=0-0' } });
  if (!res.ok && res.status !== 206) {
    throw new Error(`Proxy indisponível (HTTP ${res.status}). Rode npm run dev.`);
  }
  const cr = res.headers.get('content-range') || '';
  const m = cr.match(/\/(\d+)$/);
  if (!m) throw new Error(`Sem content-range: ${cr}`);
  return Number(m[1]);
}

async function fetchChunk(start, end) {
  const url = `${proxyBase}/api/drive-media?id=${encodeURIComponent(fileId)}`;
  let attempt = 0;
  while (true) {
    attempt += 1;
    try {
      const res = await fetch(url, { headers: { Range: `bytes=${start}-${end}` } });
      if (res.ok || res.status === 206) {
        const buf = Buffer.from(await res.arrayBuffer());
        if (buf.length === 0) throw new Error('chunk vazio');
        return buf;
      }
      throw new Error(`HTTP ${res.status}`);
    } catch (e) {
      const wait = Math.min(30_000, 2000 + attempt * 1000);
      process.stdout.write(`\n  ⟳ chunk ${start} falhou (${e.message}), nova tentativa em ${Math.round(wait / 1000)}s…`);
      await sleep(wait);
    }
  }
}

async function downloadAll(total) {
  let start = 0;
  if (existsSync(mkvPath)) {
    const partial = statSync(mkvPath).size;
    if (partial > 0 && partial < total) {
      start = partial - (partial % CHUNK);
      console.log(`→ Retomando a partir de ${(start / 1e6).toFixed(0)} MB…`);
    }
  }

  console.log(`→ Download ${(total / 1e9).toFixed(2)} GB em partes…`);
  const handle = await open(mkvPath, start === 0 ? 'w' : 'r+');

  for (; start < total; start += CHUNK) {
    const end = Math.min(start + CHUNK - 1, total - 1);
    const buf = await fetchChunk(start, end);
    await handle.write(buf, 0, buf.length, start);
    const done = end + 1;
    const pct = ((done / total) * 100).toFixed(1);
    process.stdout.write(`\r  ${pct}% (${(done / 1e6).toFixed(0)} / ${(total / 1e6).toFixed(0)} MB)`);
    await sleep(250);
  }
  await handle.close();
  console.log('\n→ Download concluído.');
}

function runFfmpeg() {
  return new Promise((resolve, reject) => {
    console.log('→ FFmpeg (vídeo copy + AAC estéreo)…');
    const ff = spawn(
      'ffmpeg',
      ['-y', '-i', mkvPath, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '192k', '-ac', '2', mp4Path],
      { stdio: 'inherit' },
    );
    ff.on('error', reject);
    ff.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg exit ${code}`))));
  });
}

try {
  const total = await probeSize();
  await downloadAll(total);
  const st = statSync(mkvPath);
  if (st.size < total * 0.99) {
    throw new Error(`Arquivo incompleto: ${st.size} vs ${total}`);
  }
  await runFfmpeg();
  console.log(`✓ MP4: ${mp4Path}`);
  console.log('  Suba ao Drive e atualize o link no acervo_playtv.json.');
} catch (e) {
  console.error('Erro:', e.message || e);
  process.exit(1);
}