# Manutenção do catálogo (separado do player)

O Play-TV **não** corrige o JSON em silêncio na TV. Use os scripts em `scripts/catalog/` + a lib `src/lib/catalogMaintenance/`.

## Ordem recomendada

1. **Backup**  
   `npm run catalog:backup` → `public/catalogo/backups/acervo_playtv-<data>.json`

2. **Conflitos de vídeo (8 fileIds)**  
   Abrir cada ficheiro no Drive, confirmar o filme, corrigir `links[].url` à mão.  
   Se não houver vídeo certo: remover o link e deixar `incompleto` + `pendencias` (não manter link suspeito).  
   *Anatomia de uma Queda* entra nesta revisão.

3. **Validação**  
   `npm run catalog:validate`  
   Falha com exit 1 se houver **erros** (ex.: conflito de fileId).

4. **Correções seguras (automáticas)**  
   Dry-run: `npm run catalog:apply-safe`  
   Gravar: `npm run catalog:apply-safe:write`  
   Faz backup antes de gravar.

   O que faz:
   - Limpa títulos com HTML/URL (sem traduzir).
   - Em links com `Assistir • Opção 1`, grava `"idioma": "unknown"` (não inventa PT/EN).
   - Preenche `idioma` quando o label já diz Português/Inglês/Dublado.
   - Adiciona `pendencias` + `incompleto` para conflitos Drive e avisos.

5. **TMDB (manual + relatórios)**  
   Use `titulo` (PT), `tituloOriginal` (EN) e `tmdbId` como identificador.  
   Relatório TMDB pdfcoffee: `docs/catalogo-tmdb-titulos-suspeitos.json` (gerado na auditoria).

6. **Áudio (manual)**  
   Por link confirmado no Drive:

   ```json
   {
     "url": "https://drive.google.com/file/d/…/view",
     "label": "Português",
     "idioma": "pt-BR"
   }
   ```

   Um só ficheiro sem confirmação → `"idioma": "unknown"` → player mostra **Áudio não identificado**.

7. **Formato para web (MKV / 4K)**  
   O proxy envia o **arquivo original** do Drive — não a transcodificação do player do Google.  
   Para o navegador: **MP4 (H.264 + AAC estéreo)** no link `/file/d/…`.  
   Evitar só `.mkv` ou pastas sem ficheiro de vídeo compatível.  
   Detalhes e comandos FFmpeg: [PLAYER-CODECS.md](./PLAYER-CODECS.md).  
   Relatório: `npm run catalog:audit-drive` (secção `mkvWeb` em `docs/catalogo-mkv-web.json`).

## Importações futuras

- `mergeExternalCatalog` aceita `idioma` nos links.
- `applyExternalCatalogMerge` chama `findIncomingDriveConflicts` **antes** de qualquer merge ou `saveSyncRegistry`. Se houver conflito, lança `ExternalCatalogDriveConflictError` com `fileId`, títulos e ids — catálogo base e registro **não** são alterados.
- Duplicata do mesmo `fileId` só é aceite se: mesmo registro (`tituloId`), mesmo título de obra (normalizado) ou **mesmo `tmdbId`** (ambos definidos).
- Rode `npm run catalog:validate` após cada import.

## Campos novos no JSON

| Campo | Uso |
|--------|-----|
| `links[].idioma` | `pt-BR` \| `en` \| `unknown` |
| `pendencias[]` | `{ codigo, mensagem, desde? }` |
| `tmdbId` | Identificador preferido (não usar só `titulo`) |

## Documentação relacionada

- [PLAYER-CODECS.md](./PLAYER-CODECS.md) — MKV, Drive vs Play-TV, checklist e FFmpeg.
- [CATALOGO-AUDITORIA-DRIVE.md](./CATALOGO-AUDITORIA-DRIVE.md) — resultado da varredura de 27/12/2026.