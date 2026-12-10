import { useEffect, useState } from 'react';
import { api, PublicConfig } from '../../services/api';
import { publicConfigCache, onPublicConfigInvalidated } from './configCache';

/**
 * Parámetros públicos de la configuración del sistema (MNT-22 / MNT-27).
 * Se piden una vez y se comparten entre componentes; cuando el Backoffice
 * cambia un valor se vuelven a pedir. Si el backend no responde se usan los
 * valores por defecto.
 */
export const DEFAULT_PUBLIC_CONFIG: PublicConfig = {
  LT8_MINUTOS: 15,
};

let inflight: Promise<PublicConfig> | null = null;

function loadConfig(): Promise<PublicConfig> {
  if (publicConfigCache.value) return Promise.resolve(publicConfigCache.value as PublicConfig);
  if (!inflight) {
    inflight = api
      .getPublicConfig()
      .then((cfg) => {
        const merged = { ...DEFAULT_PUBLIC_CONFIG, ...cfg } as PublicConfig;
        publicConfigCache.value = merged;
        return merged;
      })
      .catch(() => DEFAULT_PUBLIC_CONFIG)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function useSystemConfig(): PublicConfig {
  const [config, setConfig] = useState<PublicConfig>(
    (publicConfigCache.value as PublicConfig | null) || DEFAULT_PUBLIC_CONFIG
  );

  useEffect(() => {
    let active = true;
    const refresh = () =>
      loadConfig().then((cfg) => {
        if (active) setConfig(cfg);
      });
    refresh();
    const off = onPublicConfigInvalidated(refresh);
    return () => {
      active = false;
      off();
    };
  }, []);

  return config;
}

/** Minutos de contacto del LT8 tomados de la configuración. */
export function useLt8Minutes(): number {
  const cfg = useSystemConfig();
  const n = Number(cfg.LT8_MINUTOS);
  return Number.isFinite(n) && n > 0 ? n : Number(DEFAULT_PUBLIC_CONFIG.LT8_MINUTOS);
}
