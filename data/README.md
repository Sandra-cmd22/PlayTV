# Dados externos

## Lista pdfcoffee (1000 filmes no Google Drive)

1. Baixe ou copie o arquivo:

   `pdfcoffee.com_1000-filmes-google-drive-pdf-free.pdf`

   para esta pasta (`Play-TV/data/`).

2. Importe no catálogo:

   ```bash
   cd ~/Desktop/PROJETOS/jsonfilmes/Importador-Acervo
   source .venv/bin/activate   # se usar venv
   pip install pypdf
   ./importar-pdfcoffee.sh
   ```

   Sem PDF local (só texto da página pdfcoffee):

   ```bash
   FETCH_PDFCOFFEE_ONLINE=1 ./importar-pdfcoffee.sh
   ```

3. Recarregue o Play-TV no navegador (ou limpe `localStorage` `playtv_catalog_v1` em `#admin` se estiver usando cópia antiga em cache).