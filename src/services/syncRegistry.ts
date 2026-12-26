/** Registro local de títulos vindos do acervo externo (descoberta vs. baseline). */

const REGISTRY_KEY = 'playtv_sync_registry_v1';

export const NOVO_BADGE_DIAS = 7;

export interface TituloSyncEntry {
  idLocal: string;
  descobertoEm: string;
  /** true somente se o título entrou após a primeira sincronização baseline. */
  novoDesdeBaseline: boolean;
}

export interface SyncRegistry {
  baselineCompleta: boolean;
  titulos: Record<string, TituloSyncEntry>;
}

export function emptyRegistry(): SyncRegistry {
  return { baselineCompleta: false, titulos: {} };
}

export function loadSyncRegistry(): SyncRegistry {
  try {
    const raw = localStorage.getItem(REGISTRY_KEY);
    if (!raw) return emptyRegistry();
    const parsed = JSON.parse(raw) as SyncRegistry;
    if (!parsed || typeof parsed !== 'object') return emptyRegistry();
    return {
      baselineCompleta: Boolean(parsed.baselineCompleta),
      titulos: parsed.titulos && typeof parsed.titulos === 'object' ? parsed.titulos : {},
    };
  } catch {
    return emptyRegistry();
  }
}

export function saveSyncRegistry(registry: SyncRegistry): void {
  localStorage.setItem(REGISTRY_KEY, JSON.stringify(registry));
}

export function registerExternalTitle(
  registry: SyncRegistry,
  fonteExternaId: string,
  idLocal: string,
): SyncRegistry {
  const now = new Date().toISOString();
  const existing = registry.titulos[fonteExternaId];
  if (existing) {
    if (existing.idLocal !== idLocal) {
      return {
        ...registry,
        titulos: {
          ...registry.titulos,
          [fonteExternaId]: { ...existing, idLocal },
        },
      };
    }
    return registry;
  }

  const novoDesdeBaseline = registry.baselineCompleta;
  const next: SyncRegistry = {
    ...registry,
    titulos: {
      ...registry.titulos,
      [fonteExternaId]: {
        idLocal,
        descobertoEm: now,
        novoDesdeBaseline,
      },
    },
  };
  return next;
}

export function finalizeBaseline(registry: SyncRegistry): SyncRegistry {
  if (registry.baselineCompleta) return registry;
  return { ...registry, baselineCompleta: true };
}

export function isTituloNovoNoAcervo(idLocal: string, registry: SyncRegistry): boolean {
  const entry = Object.values(registry.titulos).find((t) => t.idLocal === idLocal);
  if (!entry?.novoDesdeBaseline) return false;
  const age = Date.now() - new Date(entry.descobertoEm).getTime();
  return age <= NOVO_BADGE_DIAS * 24 * 60 * 60 * 1000;
}

export function getRecentLocalIds(registry: SyncRegistry): string[] {
  const cutoff = Date.now() - NOVO_BADGE_DIAS * 24 * 60 * 60 * 1000;
  return Object.values(registry.titulos)
    .filter((t) => t.novoDesdeBaseline && new Date(t.descobertoEm).getTime() >= cutoff)
    .sort((a, b) => b.descobertoEm.localeCompare(a.descobertoEm))
    .map((t) => t.idLocal);
}