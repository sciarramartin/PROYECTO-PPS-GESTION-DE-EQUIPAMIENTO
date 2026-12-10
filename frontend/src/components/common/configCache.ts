/**
 * Caché compartida de la configuración pública (MNT-22 / MNT-27).
 * Separada del hook para que api.ts pueda invalidarla sin dependencias circulares.
 */
type Listener = () => void;

const listeners = new Set<Listener>();

export const publicConfigCache: { value: Record<string, string | number> | null } = { value: null };

export function invalidatePublicConfig(): void {
  publicConfigCache.value = null;
  listeners.forEach((l) => l());
}

export function onPublicConfigInvalidated(listener: Listener): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
