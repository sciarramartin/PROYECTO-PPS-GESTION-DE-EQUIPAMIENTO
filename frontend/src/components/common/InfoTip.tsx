import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';

interface InfoTipProps {
  /** Qué hace la acción, en una o dos frases. */
  texto: string;
  /** Ya no se usa (el globo no tiene círculo "?"); se conserva para no tocar a quienes lo llaman. */
  variante?: 'esquina' | 'inline';
}

const ANCHO = 250;
const MANTENER_MS = 450;

type Punto = { x: number; y: number; tactil: boolean };

/**
 * Globo informativo del botón que lo contiene (se escribe como hijo del botón).
 * No dibuja nada: sin círculo "?" ni íconos.
 * - Con mouse: al pasar por el botón aparece un globo al lado del cursor.
 * - Con el dedo: al mantener apretado el botón aparece el globo (y no se ejecuta la acción).
 * - Con teclado: al enfocar el botón (solo si se llegó con Tab).
 */
export const InfoTip: React.FC<InfoTipProps> = ({ texto }) => {
  const [punto, setPunto] = useState<Punto | null>(null);
  const ancla = useRef<HTMLSpanElement | null>(null);

  useEffect(() => {
    const boton = ancla.current?.parentElement;
    if (!boton) return;

    // El botón suele tener su propio "title": el navegador mostraría su cuadradito además de este globo.
    // Se quita mientras el mouse está encima y se restituye al salir.
    let tituloOriginal: string | null = null;
    const ocultarTitulo = () => {
      if (tituloOriginal !== null) return;
      const t = boton.getAttribute('title');
      if (t !== null) {
        tituloOriginal = t;
        boton.removeAttribute('title');
      }
    };
    const restituirTitulo = () => {
      if (tituloOriginal !== null) {
        boton.setAttribute('title', tituloOriginal);
        tituloOriginal = null;
      }
    };
    boton.setAttribute('aria-description', texto);

    // ---- mouse
    const alMover = (e: MouseEvent) => {
      ocultarTitulo();
      setPunto({ x: e.clientX, y: e.clientY, tactil: false });
    };
    const alSalir = () => {
      restituirTitulo();
      setPunto(null);
    };
    const alHacerClic = () => setPunto(null);

    // ---- teclado
    const alEnfocar = () => {
      if (!boton.matches(':focus-visible')) return;
      const r = boton.getBoundingClientRect();
      setPunto({ x: r.left + r.width / 2, y: r.bottom - 12, tactil: false });
    };
    const alDesenfocar = () => setPunto(null);

    // ---- dedo: mantener apretado
    let timer: number | undefined;
    let largo = false;
    let inicio = { x: 0, y: 0 };
    const empezar = (e: TouchEvent) => {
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
    const alClicTactil = (e: MouseEvent) => {
      if (largo) {
        e.preventDefault();
        e.stopPropagation();
        largo = false;
      }
    };
    const alMenu = (e: Event) => {
      if (largo) e.preventDefault();
    };

    boton.addEventListener('mouseenter', alMover);
    boton.addEventListener('mousemove', alMover);
    boton.addEventListener('mouseleave', alSalir);
    boton.addEventListener('mousedown', alHacerClic);
    boton.addEventListener('focus', alEnfocar);
    boton.addEventListener('blur', alDesenfocar);
    boton.addEventListener('touchstart', empezar, { passive: true });
    boton.addEventListener('touchmove', mover, { passive: true });
    boton.addEventListener('touchend', terminar, { passive: false });
    boton.addEventListener('touchcancel', terminar, { passive: false });
    boton.addEventListener('click', alClicTactil);
    boton.addEventListener('contextmenu', alMenu);
    return () => {
      window.clearTimeout(timer);
      restituirTitulo();
      boton.removeAttribute('aria-description');
      boton.removeEventListener('mouseenter', alMover);
      boton.removeEventListener('mousemove', alMover);
      boton.removeEventListener('mouseleave', alSalir);
      boton.removeEventListener('mousedown', alHacerClic);
      boton.removeEventListener('focus', alEnfocar);
      boton.removeEventListener('blur', alDesenfocar);
      boton.removeEventListener('touchstart', empezar);
      boton.removeEventListener('touchmove', mover);
      boton.removeEventListener('touchend', terminar);
      boton.removeEventListener('touchcancel', terminar);
      boton.removeEventListener('click', alClicTactil);
      boton.removeEventListener('contextmenu', alMenu);
    };
  }, [texto]);

  // El globo táctil se cierra solo; al hacer scroll también.
  useEffect(() => {
    if (!punto?.tactil) return;
    const cerrar = window.setTimeout(() => setPunto(null), 4500);
    const alScroll = () => setPunto(null);
    window.addEventListener('scroll', alScroll, true);
    return () => {
      window.clearTimeout(cerrar);
      window.removeEventListener('scroll', alScroll, true);
    };
  }, [punto]);

  const izquierda = punto ? Math.max(8, Math.min(punto.x + (punto.tactil ? -ANCHO / 2 : 14), window.innerWidth - ANCHO - 8)) : 0;
  // Con el dedo la burbuja va arriba (el dedo tapa lo de abajo); con el mouse, abajo a la derecha del cursor.
  const top = punto
    ? punto.tactil
      ? Math.max(8, punto.y - 100)
      : punto.y + 18 + 90 > window.innerHeight
        ? Math.max(8, punto.y - 70)
        : punto.y + 18
    : 0;

  return (
    <>
      <span ref={ancla} aria-hidden="true" hidden />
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
