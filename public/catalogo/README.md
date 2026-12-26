# Catálogo sincronizado (desenvolvimento local)

Arquivos servidos em:

- `/catalogo/acervo_playtv.json`
- `/catalogo/sync_meta.json`

Gere/atualize com o Importador-Acervo:

```bash
cd ../PROJETOS/jsonfilmes/Importador-Acervo
python main.py --public --export
cp output/acervo_playtv.json output/sync_meta.json \
  /caminho/Play-TV/public/catalogo/
```

O Play-TV consulta `sync_meta.json` na abertura e a cada 30 minutos.

## Lista pdfcoffee (1000 filmes Google Drive)

PDF em `Play-TV/data/pdfcoffee.com_1000-filmes-google-drive-pdf-free.pdf`, depois:

```bash
cd ~/Desktop/PROJETOS/jsonfilmes/Importador-Acervo
./importar-pdfcoffee.sh
```

Relatório: `pdfcoffee_import_relatorio.txt` nesta pasta.