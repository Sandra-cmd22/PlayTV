# Auditoria do catálogo — links Google Drive

Gerado em 27/12/2026 (varredura em `public/catalogo/acervo_playtv.json`).

## Resumo

| Métrica | Quantidade |
|--------|------------|
| Títulos com link Drive | **1681** |
| Label de áudio genérico (`Assistir • Opção 1`) | **1680** |
| Um único vídeo sem idioma no label | **1428** |
| Import `pdfcoffee` / id `drive-*` (sem TMDB no JSON) | **910** |
| **Mesmo arquivo Drive em filmes diferentes** | **8** ⚠️ |
| Títulos corrompidos (HTML/URL no nome) | **16** ⚠️ |

Arquivos detalhados (gerados localmente):

- `docs/catalogo-auditoria-drive.json` — todos os alertas por filme/série
- `docs/catalogo-drive-conflitos-titulo.json` — conflitos graves de `fileId`
- `docs/catalogo-tmdb-titulos-suspeitos.json` — pdfcoffee sem `tmdbId` cruzado com busca TMDB

## O que o app **não** consegue adivinhar

- **Idioma do áudio** dentro do MP4/MKV: só aparece certo se o `label` do link for `Português`, `Inglês`, `Dublado`, etc., ou se o nome do arquivo/URL tiver pistas (`dub`, `english`, …).
- **Conteúdo do vídeo** vs ficha TMDB: se o link do Drive apontar para outro filme (caso *Anatomia de uma Queda*), só troca manual do arquivo ou da URL corrige.
- **MKV / AC3 / HEVC 4K** na PWA: o app não transcodifica; ver [PLAYER-CODECS.md](./PLAYER-CODECS.md) e `docs/catalogo-mkv-web.json` (gerado pelo audit).

Com label genérico e um link só, o player assume **Inglês** por defeito (após a correção recente). Dublado **precisa** de label ou segundo ficheiro.

---

## Crítico — mesmo `fileId` em obras diferentes

Estes **8** IDs do Drive estão ligados a **mais de um filme** no catálogo. Um deles está certamente errado (ou todos partilham um placeholder quebrado):

| fileId (Drive) | Filmes que usam o mesmo ID |
|----------------|-----------------------------|
| `0B3baqLuxK3DacnVUWXZlVXJtX00` | O Poderoso Chefinho, Mulan, Soul, Bolt: Supercão |
| `1uMtkdO11hhitY2EI6C9ZxJDD5cKyVpms` | Fjord, Tudo Pode Ser Visto |
| `1ZwQFBTqVua6B6lX3dWROeRvAiCNZc0Ti` | Cara-de-Barro, Os Vingadores: The Avengers |
| `1s_mOhLZXTKpEEKffrtEkhGzi6ACGj2JO` | Carandiru, Bye Bye Brasil |
| `0B3baqLuxK3DaSWpRazZUR2J4ckk` | Monstros S.A., A Casa Monstro, A Família Mitchell… |
| `1oPSCCKT86kGlVkzYlPSWWg8R3QjmCBGT` | Red: Crescer é Uma Fera, Tá Dando Onda |
| `1QQxNJsz55TFgi9HR0UCaYaOa924pid8U` | Madame Satã, Marighella |
| `10axtZ87TgEgP-A7smlkd-EcB0611cwl4` | O Estranho Mundo de Jack, A Noiva Cadáver |

**Ação:** para cada filme, confirmar no Drive o vídeo correto e atualizar só o `url` desse item no acervo.

---

## Título / ficha errada (conteúdo ≠ capa)

Exemplo já corrigido no label (áudio):

- **Anatomia de uma Queda** (`tmdbId` 915935) → ficheiro `18yfWt04…` é **outro filme** (inglês). Trocar o link do Drive pelo vídeo certo.

---

## Títulos corrompidos no JSON (16)

Nomes com `<br />`, URLs ou lixo do importador PDF — perfil e busca TMDB falham. Exemplos:

- `Obsessão Perigosa<br /> <br />`
- `Refugiado https://drive.google.com/drive/... Origens Secretas`
- `Os outros 2001 https://drive.google.com/file/... A.I inteligência artificial`
- Título só URL: `https://drive.google.com/file/d/1ot62wal...`

**Ação:** limpar `titulo` no acervo (nome curto PT) e manter só a URL em `links[].url`.

---

## Import pdfcoffee (910 filmes)

- Sem `tmdbId` / `capa` no JSON → o app **busca TMDB pelo título** na ficha do filme (se `VITE_TMDB_API_KEY` estiver definida).
- **622** bateram razoável com o 1.º resultado TMDB; **113** sem resultado (títulos em inglês com release tag, typos, ou nome sujo).
- Muitos “suspeitos” na auditoria TMDB são **falsos alarmes** (título EN no catálogo vs título PT no TMDB, ex. *The Omen* → *A Profecia*).

**Ação:** para adicionados recentes, ir gravando `tmdbId` + `label` de áudio no JSON conforme fores validando cada Drive.

---

## Áudio — padrão recomendado no catálogo

```json
"links": [
  { "url": "https://drive.google.com/file/d/…/view", "label": "Português" },
  { "url": "https://drive.google.com/file/d/…/view", "label": "Inglês" }
]
```

Um ficheiro só → `Inglês` ou `Português` conforme o que **realmente** tem no vídeo.

---

## Manutenção contínua

Ver **[CATALOGO-MANUTENCAO.md](./CATALOGO-MANUTENCAO.md)** — backup, validação, correções seguras e regras de import.

```bash
npm run catalog:backup
npm run catalog:validate
npm run catalog:apply-safe          # dry-run
npm run catalog:apply-safe:write    # grava + backup automático
```