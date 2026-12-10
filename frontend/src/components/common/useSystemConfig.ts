import { useEffect, useState } from 'react';
import { api, PublicConfig } from '../../services/api';

/**
 * Parámetros públicos de la configuración del sistema (MNT-22 / MNT-27).
 * Se piden una sola vez por sesión del navegador y se comparten entre
 * componentes. Si el backend no responde se usan los valores por defecto.
 */
export const DEFAULT_PUBLIC_CONFIG: PublicConfig = {
  LT8_MINUTOS: 15,
};

let cache: PublicConfig | null = null;
let inflight: Promise<PublicConfig> | null = null;

function loadConfig(): Promise<PublicConfig> {
  if (cache) return Promise.resolve(cache);
  if (!inflight) {
    inflight = api
      .getPublicConfig()
      .then((cfg) => {
        cache = { ...DEFAULT_PUBLIC_CONFIG, ...cfg };
        return cache;
      })
      .catch(() => DEFAULT_PUBLIC_CONFIG)
      .finally(() => {
        inflight = null;
      });
  }
  return inflight;
}

export function useSystemConfig(): PublicConfig {
  const [config, setConfig] = useState<PublicConfig>(cache || DEFAULT_PUBLIC_CONFIG);

  useEffect(() => {
    let active = true;
    loadConfig().then((cfg) => {
      if (active) setConfig(cfg);
    });
    return () => {
      active = false;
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
