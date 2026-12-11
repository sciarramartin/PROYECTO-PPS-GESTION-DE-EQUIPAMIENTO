import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface InfoTipProps {
  /** Qué hace la acción, en una o dos frases. */
  texto: string;
  /** Posición del círculo. 'esquina' lo ubica sobre la esquina superior derecha del botón que lo contiene. */
  variante?: 'esquina' | 'inline';
}

const ANCHO = 250;
const MANTENER_MS = 450;

/**
 * Círculo chico con "?" que explica qué hace una acción.
 * - Con mouse: la burbuja aparece al lado del cursor al pasar por el círculo.
 * - Con el dedo: se toca el círculo, o se mantiene apretado el botón que lo contiene
 *   (en ese caso no se ejecuta la acción). La burbuja se cierra sola.
 */
export const InfoTip: React.FC<InfoTipProps> = ({ texto, variante = 'esquina' }) => {
  const [punto, setPunto] = useState<{ x: number; y: number; tactil: boolean } | null>(null);
  const ref = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    if (!punto) return;
    const cerrar = window.setTimeout(() => setPunto(null), 4500);
    const alScroll = () => setPunto(null);
    window.addEventListener('scroll', alScroll, true);
    return () => {
      window.clearTimeout(cerrar);
      window.removeEventListener('scroll', alScroll, true);
    };
  }, [punto]);

  // Mantener apretado el botón que contiene al círculo muestra la ayuda (sin ejecutar la acción).
  useEffect(() => {
    const boton = ref.current?.parentElement;
    if (!boton || variante !== 'esquina') return;
    let timer: number | undefined;
    let largo = false;
    let inicio = { x: 0, y: 0 };

    const empezar = (e: TouchEvent) => {
      if (e.target !== boton && !boton.contains(e.target as Node)) return;
      largo = false;
      const t = e.touches[0];
      inicio = { x: t.clientX, y: t.clientY };
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        largo = true;
        setPunto({ x: inicio.x, y: inicio.y, tactil: true });
      }, MANTENER_MS);
    };
    const mover = (e: TouchEvent) => {
      const t = e.touches[0];
      if (Math.hypot(t.clientX - inicio.x, t.clientY - inicio.y) > 10) window.clearTimeout(timer);
    };
    const terminar = (e: TouchEvent) => {
      window.clearTimeout(timer);
      if (largo && e.cancelable) e.preventDefault(); // evita el clic que ejecutaría la acción
    };
    const alClic = (e: MouseEvent) => {
      if (largo) {
        e.preventDefault();
        e.stopPropagation();
        largo = false;
      }
    };
    const alMenu = (e: Event) => {
      if (largo) e.preventDefault();
    };

    boton.addEventListener('touchstart', empezar, { passive: true });
    boton.addEventListener('touchmove', mover, { passive: true });
    boton.addEventListener('touchend', terminar, { passive: false });
    boton.addEventListener('touchcancel', terminar, { passive: false });
    boton.addEventListener('click', alClic);
    boton.addEventListener('contextmenu', alMenu);
    return () => {
      window.clearTimeout(timer);
      boton.removeEventListener('touchstart', empezar);
      boton.removeEventListener('touchmove', mover);
      boton.removeEventListener('touchend', terminar);
      boton.removeEventListener('touchcancel', terminar);
      boton.removeEventListener('click', alClic);
      boton.removeEventListener('contextmenu', alMenu);
    };
  }, [variante]);

  // El círculo vive dentro de un botón que suele tener su propio "title": el navegador mostraría ese
  // cuadradito además de esta burbuja. Se quita mientras el mouse está sobre el círculo y se restituye al salir.
  const tituloNativo = useRef<{ el: Element; valor: string } | null>(null);
  const ocultarTituloNativo = () => {
    if (tituloNativo.current) return;
    const el = ref.current?.closest('[title]');
    const valor = el?.getAttribute('title');
    if (el && valor !== null && valor !== undefined) {
      tituloNativo.current = { el, valor };
      el.removeAttribute('title');
    }
  };
  const restituirTituloNativo = () => {
    if (tituloNativo.current) {
      tituloNativo.current.el.setAttribute('title', tituloNativo.current.valor);
      tituloNativo.current = null;
    }
  };
  useEffect(() => restituirTituloNativo, []);

  const seguirCursor = (e: React.MouseEvent) => {
    ocultarTituloNativo();
    setPunto({ x: e.clientX, y: e.clientY, tactil: false });
  };
  const salirDelCirculo = () => {
    restituirTituloNativo();
    setPunto(null);
  };

  const alTocar = (e: React.MouseEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    setPunto((p) => (p ? null : { x: r.left + r.width / 2, y: r.bottom, tactil: true }));
  };

  const izquierda = punto ? Math.max(8, Math.min(punto.x + (punto.tactil ? -ANCHO / 2 : 14), window.innerWidth - ANCHO - 8)) : 0;
  // Con el dedo la burbuja va arriba (el dedo tapa lo de abajo); con el mouse, abajo a la derecha del cursor.
  const top = punto ? (punto.tactil ? Math.max(8, punto.y - 100) : punto.y + 18 + 90 > window.innerHeight ? Math.max(8, punto.y - 70) : punto.y + 18) : 0;

  return (
    <>
      <span
        ref={ref}
        role="img"
        aria-label={`Ayuda: ${texto}`}
        onMouseEnter={seguirCursor}
        onMouseMove={seguirCursor}
        onMouseLeave={salirDelCirculo}
        onClick={alTocar}
        className={`${
          variante === 'esquina'
            ? 'absolute -top-1.5 -right-1.5 [@media(pointer:coarse)]:-top-2.5 [@media(pointer:coarse)]:-right-2.5 z-10'
            : 'inline-flex align-middle ml-1'
        } w-[15px] h-[15px] [@media(pointer:coarse)]:w-[22px] [@media(pointer:coarse)]:h-[22px] rounded-full bg-white border border-slate-300 text-slate-500 hover:text-cpvs-blue hover:border-cpvs-blue text-[10px] [@media(pointer:coarse)]:text-[13px] leading-none font-black flex items-center justify-center cursor-help select-none after:absolute after:-inset-2 after:content-['']`}
      >
        ?
      </span>
      {punto &&
        createPortal(
          <div
            role="tooltip"
            style={{ position: 'fixed', left: izquierda, top, width: ANCHO, zIndex: 100 }}
            className="pointer-events-none rounded-lg bg-slate-900 text-white text-[12px] font-medium leading-snug px-3 py-2 shadow-xl"
          >
            {texto}
          </div>,
          document.body
        )}
    </>
  );
};
