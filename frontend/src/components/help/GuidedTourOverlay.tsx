import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeft, ArrowRight, CheckCircle2, Sparkles, X } from 'lucide-react';

export interface TourStep {
  id: string;
  title: string;
  description: string;
  selector: string;
  ensureTab?: 'dashboard' | 'equipos' | 'traslados' | 'taller' | 'ubicaciones' | 'admin' | 'ayuda';
}

interface GuidedTourOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  onNavigateTab: (tab: 'dashboard' | 'equipos' | 'traslados' | 'taller' | 'ubicaciones' | 'admin' | 'ayuda') => void;
}

const TOUR_STEPS: TourStep[] = [
  {
    id: 'step-loan',
    title: '1. Asignar equipo a sala o cama',
    description:
      'Este es el botón más usado: te permite entregar un equipo disponible a una habitación o paciente en pocos toques.',
    selector: '[data-tour="tour-action-loan"]',
    ensureTab: 'dashboard'
  },
  {
    id: 'step-search',
    title: '2. Buscador rápido',
    description:
      'Escribí el número de sticker (ej. #09, R-01), modelo o número de serie para encontrar cualquier máquina al instante.',
    selector: '[data-tour="tour-search-desktop"], [data-tour="tour-search-mobile"]',
    ensureTab: 'dashboard'
  },
  {
    id: 'step-nav',
    title: '3. Módulos de la aplicación',
    description:
      'Cambiá entre Tablero (stock), Inventario (equipos y stickers QR), Traslados (reingresos y limpieza LT8), Taller (equipos en reparación con su semáforo de días) y Sectores (camas y salas).',
    selector: '[data-tour="tour-nav-desktop"], [data-tour="tour-nav-mobile"]',
    ensureTab: 'dashboard'
  },
  {
    id: 'step-alerts',
    title: '4. Alertas y notificaciones',
    description:
      'Acá ves las alertas reales: equipos con más de 48 o 72 horas en sala, órdenes de taller que llevan 7, 14 o más días y recepciones con serie distinta. Con sesión iniciada, cada alerta te lleva al reingreso o a la pantalla Taller.',
    selector: '[data-tour="tour-notifications"]',
    ensureTab: 'dashboard'
  },
  {
    id: 'step-scanner',
    title: '5. Escáner QR con cámara / Sincronizar',
    description:
      'En el celular usás este botón para leer el QR pegado en el equipo sin tipear nada. En PC podés actualizar los datos al instante.',
    selector: '[data-tour="tour-scanner"], [data-tour="tour-sync"]',
    ensureTab: 'dashboard'
  },
  {
    id: 'step-help',
    title: '6. Manual y Preguntas Frecuentes (?)',
    description:
      'Siempre que tengas una duda, tocá este botón con el signo "?" al lado del login para volver a este manual o consultar las FAQ.',
    selector: '[data-tour="tour-help"]'
  }
];

function findVisibleElement(selectorList: string): HTMLElement | null {
  const selectors = selectorList.split(',').map((s) => s.trim());
  for (const sel of selectors) {
    const candidates = Array.from(document.querySelectorAll<HTMLElement>(sel));
    for (const el of candidates) {
      const rect = el.getBoundingClientRect();
      const style = window.getComputedStyle(el);
      if (rect.width > 0 && rect.height > 0 && style.display !== 'none' && style.visibility !== 'hidden') {
        return el;
      }
    }
  }
  return null;
}

export const GuidedTourOverlay: React.FC<GuidedTourOverlayProps> = ({
  isOpen,
  onClose,
  onNavigateTab
}) => {
  const [stepIndex, setStepIndex] = useState(0);
  const [targetRect, setTargetRect] = useState<DOMRect | null>(null);
  const [viewport, setViewport] = useState({ w: 1024, h: 768 });

  const currentStep = TOUR_STEPS[stepIndex];

  useEffect(() => {
    if (!isOpen) {
      setStepIndex(0);
      return;
    }

    if (currentStep.ensureTab) {
      onNavigateTab(currentStep.ensureTab);
    }

    const updateRect = () => {
      const vw = document.documentElement.clientWidth || window.innerWidth;
      const vh = document.documentElement.clientHeight || window.innerHeight;
      setViewport({ w: vw, h: vh });

      const el = findVisibleElement(currentStep.selector);
      if (el) {
        const initialRect = el.getBoundingClientRect();
        if (initialRect.top < 16 || initialRect.bottom > vh - 16) {
          el.scrollIntoView({ behavior: 'auto', block: 'center', inline: 'nearest' });
        }
        requestAnimationFrame(() => {
          setTargetRect(el.getBoundingClientRect());
        });
      } else {
        setTargetRect(null);
      }
    };

    const timer1 = setTimeout(updateRect, 80);
    const timer2 = setTimeout(updateRect, 280);
    window.addEventListener('resize', updateRect);
    window.addEventListener('scroll', updateRect, true);

    return () => {
      clearTimeout(timer1);
      clearTimeout(timer2);
      window.removeEventListener('resize', updateRect);
      window.removeEventListener('scroll', updateRect, true);
    };
  }, [isOpen, stepIndex, currentStep, onNavigateTab]);

  const layout = useMemo(() => {
    if (!targetRect) {
      return {
        spotlight: null,
        cardStyle: {
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)'
        } as React.CSSProperties,
        arrowDirection: 'none' as const,
        arrowLeft: '50%'
      };
    }

    const pad = 8;
    const x = Math.max(4, Math.min(viewport.w - 8, targetRect.left - pad));
    const y = Math.max(4, Math.min(viewport.h - 8, targetRect.top - pad));
    const w = Math.max(0, Math.min(viewport.w - x - 4, targetRect.width + pad * 2));
    const h = Math.max(0, Math.min(viewport.h - y - 4, targetRect.height + pad * 2));

    const cardWidth = Math.min(340, viewport.w - 24);
    const targetCenterX = targetRect.left + targetRect.width / 2;
    const cardLeft = Math.max(12, Math.min(viewport.w - cardWidth - 12, targetCenterX - cardWidth / 2));

    const spaceBelow = viewport.h - (y + h);
    const placeBelow = spaceBelow >= 215 || y < 220;

    const cardStyle: React.CSSProperties = {
      width: `${cardWidth}px`,
      left: `${cardLeft}px`,
      ...(placeBelow
        ? { top: `${Math.min(viewport.h - 210, y + h + 16)}px` }
        : { bottom: `${Math.min(viewport.h - 210, viewport.h - y + 16)}px` })
    };

    const arrowOffset = Math.max(18, Math.min(cardWidth - 28, targetCenterX - cardLeft - 8));

    return {
      spotlight: { x, y, w, h },
      cardStyle,
      arrowDirection: placeBelow ? ('up' as const) : ('down' as const),
      arrowLeft: `${arrowOffset}px`
    };
  }, [targetRect, viewport]);

  if (!isOpen) return null;

  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div className="fixed inset-0 z-[100] select-none" role="dialog" aria-modal="true" aria-label="Recorrido guiado">
      {/* Fondo oscuro con recorte spotlight SVG */}
      <svg className="fixed inset-0 w-full h-full pointer-events-auto" onClick={onClose}>
        <defs>
          <mask id="cpvs-tour-mask">
            <rect x="0" y="0" width="100%" height="100%" fill="white" />
            {layout.spotlight && (
              <rect
                x={layout.spotlight.x}
                y={layout.spotlight.y}
                width={layout.spotlight.w}
                height={layout.spotlight.h}
                rx="14"
                ry="14"
                fill="black"
              />
            )}
          </mask>
        </defs>
        <rect
          x="0"
          y="0"
          width="100%"
          height="100%"
          fill="rgba(15, 23, 42, 0.76)"
          mask="url(#cpvs-tour-mask)"
        />
      </svg>

      {/* Halo brillante alrededor del elemento resaltado */}
      {layout.spotlight && (
        <div
          className="fixed pointer-events-none rounded-2xl border-2 border-amber-300 shadow-[0_0_0_4px_rgba(251,191,36,0.35)] transition-all duration-200 animate-pulse"
          style={{
            left: layout.spotlight.x,
            top: layout.spotlight.y,
            width: layout.spotlight.w,
            height: layout.spotlight.h
          }}
        />
      )}

      {/* Tarjeta explicativa con flecha hacia el foco */}
      <div
        className="fixed z-[101] bg-white rounded-2xl shadow-2xl border border-slate-200 p-4 sm:p-5 transition-all duration-200"
        style={layout.cardStyle}
      >
        {layout.arrowDirection === 'up' && (
          <div
            className="absolute -top-2 w-4 h-4 bg-white border-l border-t border-slate-200 rotate-45"
            style={{ left: layout.arrowLeft }}
          />
        )}
        {layout.arrowDirection === 'down' && (
          <div
            className="absolute -bottom-2 w-4 h-4 bg-white border-r border-b border-slate-200 rotate-45"
            style={{ left: layout.arrowLeft }}
          />
        )}

        <div className="flex items-center justify-between gap-2 mb-2">
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-blue-50 text-cpvs-blue text-[11px] font-bold border border-blue-100">
            <Sparkles className="w-3.5 h-3.5 text-amber-500" />
            <span>
              Paso {stepIndex + 1} de {TOUR_STEPS.length}
            </span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 min-w-[34px] min-h-[34px] rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center cursor-pointer"
            title="Cerrar recorrido"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <h4 className="font-extrabold text-slate-900 text-sm sm:text-base mb-1.5">{currentStep.title}</h4>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed mb-4">{currentStep.description}</p>

        {/* Barra de progreso */}
        <div className="w-full h-1.5 bg-slate-100 rounded-full overflow-hidden mb-3.5">
          <div
            className="h-full bg-cpvs-blue transition-all duration-300"
            style={{ width: `${((stepIndex + 1) / TOUR_STEPS.length) * 100}%` }}
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => (stepIndex > 0 ? setStepIndex((i) => i - 1) : onClose())}
            className="inline-flex items-center justify-center gap-1 px-3 py-2 min-h-[40px] rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
          >
            {stepIndex > 0 ? (
              <>
                <ArrowLeft className="w-3.5 h-3.5" />
                <span>Anterior</span>
              </>
            ) : (
              <span>Omitir</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => {
              if (isLast) {
                onClose();
              } else {
                setStepIndex((i) => i + 1);
              }
            }}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 min-h-[40px] rounded-xl bg-cpvs-blue hover:bg-blue-800 text-white text-xs font-bold shadow-xs cursor-pointer active:scale-95"
          >
            {isLast ? (
              <>
                <CheckCircle2 className="w-4 h-4 text-emerald-300" />
                <span>¡Entendido!</span>
              </>
            ) : (
              <>
                <span>Siguiente</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
