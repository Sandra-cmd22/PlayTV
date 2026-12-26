/**
 * URL de assets empacotados (public/data, public/catalogo).
 * Usa `import.meta.env.BASE_URL` para funcionar na web (`/`) e no WGT Tizen (`./`).
 */
export function publicAssetUrl(path: string): string {
  const clean = path.replace(/^\//, '');
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${clean}`;
}