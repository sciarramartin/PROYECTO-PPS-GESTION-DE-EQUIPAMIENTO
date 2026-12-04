import { useEffect, useRef } from 'react';

/**
 * Cierra un modal/drawer al presionar Escape mientras está abierto.
 * Guarda el callback en un ref para no re-registrar el listener en cada render.
 */
export function useEscapeKey(isOpen: boolean, onClose: () => void): void {
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeRef.current();
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [isOpen]);
}
