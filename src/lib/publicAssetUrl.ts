/**
 * URL de assets empacotados (public/data, public/catalogo).
 * Usa `import.meta.env.BASE_URL` (normalmente `/` no deploy web).
 */
export function publicAssetUrl(path: string): string {
  const clean = path.replace(/^\//, '');
  const base = import.meta.env.BASE_URL || '/';
  return `${base}${clean}`;
}