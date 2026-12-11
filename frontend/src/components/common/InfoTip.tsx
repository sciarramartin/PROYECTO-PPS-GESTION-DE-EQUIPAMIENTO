import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';

interface InfoTipProps {
  /** Qué hace la acción, en una o dos frases. */
  texto: string;
  /** Posición del círculo. 'esquina' lo ubica sobre la esquina superior derecha del botón que lo contiene. */
  variante?: 'esquina' | 'inline';
}

const ANCHO = 250;

/**
 * Círculo chico con "?" que explica qué hace una acción. Con el mouse, la burbuja
 * aparece al lado del cursor; con el dedo, se abre al tocar el círculo y se cierra sola.
 * Dentro de un botón, tocar el círculo no ejecuta la acción del botón.
 */
export const InfoTip: React.FC<InfoTipProps> = ({ texto, variante = 'esquina' }) => {
  const [punto, setPunto] = useState<{ x: number; y: number } | null>(null);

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

  const seguirCursor = (e: React.MouseEvent) => setPunto({ x: e.clientX, y: e.clientY });

  const alTocar = (e: React.MouseEvent<HTMLSpanElement>) => {
    e.preventDefault();
    e.stopPropagation();
    const r = e.currentTarget.getBoundingClientRect();
    setPunto((p) => (p ? null : { x: r.left + r.width / 2, y: r.bottom }));
  };

  const izquierda = punto ? Math.max(8, Math.min(punto.x + 14, window.innerWidth - ANCHO - 8)) : 0;
  const abajo = punto ? punto.y + 18 : 0;
  const arriba = punto && abajo + 90 > window.innerHeight ? Math.max(8, punto.y - 70) : abajo;

  return (
    <>
      <span
        role="img"
        aria-label={`Ayuda: ${texto}`}
        onMouseEnter={seguirCursor}
        onMouseMove={seguirCursor}
        onMouseLeave={() => setPunto(null)}
        onClick={alTocar}
        className={`${
          variante === 'esquina' ? 'absolute -top-1.5 -right-1.5 z-10' : 'inline-flex align-middle ml-1'
        } w-[15px] h-[15px] rounded-full bg-white border border-slate-300 text-slate-500 hover:text-cpvs-blue hover:border-cpvs-blue text-[10px] leading-none font-black flex items-center justify-center cursor-help select-none after:absolute after:-inset-2 after:content-['']`}
      >
        ?
      </span>
      {punto &&
        createPortal(
          <div
            role="tooltip"
            style={{ position: 'fixed', left: izquierda, top: arriba, width: ANCHO, zIndex: 100 }}
            className="pointer-events-none rounded-lg bg-slate-900 text-white text-[11px] font-medium leading-snug px-3 py-2 shadow-xl"
          >
            {texto}
          </div>,
          document.body
        )}
    </>
  );
};
