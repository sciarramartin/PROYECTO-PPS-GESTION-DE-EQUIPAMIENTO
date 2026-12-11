import React from 'react';
import { Syringe, Wind, Activity, CheckCircle2, ChevronRight, Layers, AlertTriangle, ShieldCheck } from 'lucide-react';
import { DashboardSummary, CategorySummary } from '../../types';

interface MetricCardsProps {
  summary: DashboardSummary | null;
  onFilterCategory?: (cat: string) => void;
  /** MNT-08: abre la pantalla Taller desde el contador de órdenes en rojo. */
  onOpenWorkshop?: () => void;
  /** MNT-12: abre el reporte de habilitación por servicio. */
  onOpenHabilitacion?: () => void;
}

export const MetricCards: React.FC<MetricCardsProps> = ({ summary, onFilterCategory, onOpenWorkshop, onOpenHabilitacion }) => {
  if (!summary) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-32 bg-slate-200 rounded-2xl"></div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          <div className="h-40 bg-slate-200 rounded-xl"></div>
          <div className="h-40 bg-slate-200 rounded-xl"></div>
        </div>
      </div>
    );
  }

  const { totales_globales } = summary;
  const pctLibres = totales_globales.total_equipos > 0 
    ? Math.round((totales_globales.disponibles / totales_globales.total_equipos) * 100) 
    : 0;

  // Lista dinámica de categorías desde el backend o fallback estructurado
  const categorias: CategorySummary[] = summary.categorias && summary.categorias.length > 0 
    ? summary.categorias 
    : [
        {
          categoria: 'BOMBA_INFUSION',
          nombre_display: 'Bombas de Infusión',
          total: summary.bombas.total,
          disponibles: summary.bombas.disponibles,
          en_uso: summary.bombas.en_uso,
          en_mantenimiento: summary.bombas.en_mantenimiento
        },
        {
          categoria: 'RESPIRADOR',
          nombre_display: 'Respiradores Volumétricos',
          total: summary.respiradores.total,
          disponibles: summary.respiradores.disponibles,
          en_uso: summary.respiradores.en_uso,
          en_mantenimiento: summary.respiradores.en_mantenimiento
        }
      ];

  const getCategoryIcon = (cat: string) => {
    switch (cat) {
      case 'BOMBA_INFUSION':
        return <Syringe className="w-5 h-5 text-cpvs-blue" />;
      case 'RESPIRADOR':
        return <Wind className="w-5 h-5 text-cpvs-cyan" />;
      default:
        return <Activity className="w-5 h-5 text-indigo-600" />;
    }
  };

  return (
    <div className="space-y-6">
      {/* ======================================================== */}
      {/* 1. RESUMEN GLOBAL (Limpio, directo y hospitalario)       */}
      {/* ======================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 shadow-xs relative overflow-hidden">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          {/* Anillo de Progreso + Títulos */}
          <div className="flex items-center gap-5">
            {/* SVG Ring Progress Principal */}
            <div className="relative w-20 h-20 shrink-0 flex items-center justify-center">
              <svg className="w-20 h-20 transform -rotate-90" viewBox="0 0 36 36">
                <path
                  className="text-slate-100"
                  strokeWidth="3.2"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
                <path
                  className="text-emerald-500 transition-all duration-700 ease-out"
                  strokeDasharray={`${pctLibres}, 100`}
                  strokeWidth="3.2"
                  strokeLinecap="round"
                  stroke="currentColor"
                  fill="none"
                  d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                />
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center">
                <span className="text-xl font-black text-slate-900 tracking-tight font-mono">
                  {pctLibres}%
                </span>
                <span className="text-[11px] font-semibold text-emerald-700 uppercase tracking-wider">
                  Libres
                </span>
              </div>
            </div>

            <div>
              <div className="flex items-center gap-2">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse"></span>
                <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                  Estado de los Equipos
                </h2>
              </div>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Resumen de equipos listos para usar, en pacientes o en reparación técnica.
              </p>
            </div>
          </div>

          {/* Cuatro Métricas Globales Integradas */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-left">
            <div className="bg-slate-50/80 border border-slate-200/60 rounded-xl p-3">
              <span className="text-[11px] font-medium text-slate-500 block">Total de Equipos</span>
              <span className="text-2xl font-black text-slate-900 font-mono tracking-tight">
                {totales_globales.total_equipos}
              </span>
              <span className="text-[11px] text-slate-400 block mt-0.5">En toda la clínica</span>
            </div>

            <div className="bg-emerald-50/50 border border-emerald-100 rounded-xl p-3">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
                <span className="text-[11px] font-semibold text-emerald-800">Libres</span>
              </div>
              <span className="text-2xl font-black text-emerald-700 font-mono tracking-tight">
                {totales_globales.disponibles}
              </span>
              <span className="text-[11px] text-emerald-600 block mt-0.5">Listos para asignar</span>
            </div>

            <div className="bg-blue-50/50 border border-blue-100 rounded-xl p-3">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
                <span className="text-[11px] font-semibold text-blue-800">En Paciente</span>
              </div>
              <span className="text-2xl font-black text-blue-700 font-mono tracking-tight">
                {totales_globales.en_uso}
              </span>
              <span className="text-[11px] text-blue-600 block mt-0.5">Conectados en salas</span>
            </div>

            <div className="bg-amber-50/50 border border-amber-100 rounded-xl p-3">
              <div className="flex items-center gap-1.5">
                <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
                <span className="text-[11px] font-semibold text-amber-800">En Taller</span>
              </div>
              <span className="text-2xl font-black text-amber-700 font-mono tracking-tight">
                {totales_globales.en_mantenimiento}
              </span>
              <span className="text-[11px] text-amber-600 block mt-0.5">En reparación</span>
              {(summary.fallas_reportadas ?? 0) > 0 && (
                <span
                  className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 border border-rose-200 text-[10px] font-black text-rose-700"
                  title="Equipos con falla reportada que todavía no se entregaron al taller"
                >
                  <AlertTriangle className="w-3 h-3" />
                  {summary.fallas_reportadas} con falla reportada
                </span>
              )}
              {(summary.taller_en_rojo ?? 0) > 0 && (
                <button
                  type="button"
                  onClick={onOpenWorkshop}
                  className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-600 text-[10px] font-black text-white cursor-pointer hover:bg-rose-700"
                  title="Órdenes que superan el límite de días en taller. Tocá para ver la pantalla Taller."
                >
                  <AlertTriangle className="w-3 h-3" />
                  {summary.taller_en_rojo} en rojo (demoradas)
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* MNT-12: habilitación ministerial */}
      {summary.habilitacion && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <ShieldCheck className="w-5 h-5 text-emerald-600 shrink-0" />
            <div>
              <p className="text-xs font-bold text-slate-800">Habilitación ministerial</p>
              <p className="text-[11px] text-slate-500">
                <strong className="text-emerald-700">{summary.habilitacion.habilitados}</strong> habilitados ·{' '}
                <strong className="text-amber-700">{summary.habilitacion.en_tramite}</strong> en trámite / fuera de planilla
              </p>
            </div>
          </div>
          {onOpenHabilitacion && (
            <button
              type="button"
              onClick={onOpenHabilitacion}
              className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold text-cpvs-blue bg-blue-50 hover:bg-blue-100 border border-blue-200 cursor-pointer"
            >
              Ver reporte por servicio
            </button>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* 2. TIPOS DE EQUIPOS CON INDICADORES CIRCULARES            */}
      {/* ======================================================== */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Layers className="w-4 h-4 text-cpvs-blue" />
            <h3 className="text-sm font-bold text-slate-800 uppercase tracking-tight">
              Tipos de Equipos
            </h3>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 border border-slate-200">
              {categorias.length} Categorías
            </span>
          </div>
          <span className="text-[11px] text-slate-500 hidden sm:inline">
            Hacé clic en cualquier tarjeta para ver esos equipos
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {categorias.map((cat) => {
            const ratioLibres = cat.total > 0 ? Math.round((cat.disponibles / cat.total) * 100) : 0;

            return (
              <div
                key={cat.categoria}
                onClick={() => onFilterCategory?.(cat.categoria)}
                className="bg-white rounded-xl border border-slate-200/80 p-4 shadow-2xs hover:shadow-md hover:border-cpvs-blue/50 transition-all cursor-pointer group flex flex-col justify-between"
              >
                {/* Encabezado con Indicador Circular SVG */}
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="p-2.5 bg-slate-50 rounded-xl group-hover:bg-blue-50 transition-colors">
                      {getCategoryIcon(cat.categoria)}
                    </div>
                    <div>
                      <h4 className="text-sm font-bold text-slate-900 group-hover:text-cpvs-blue transition-colors">
                        {cat.nombre_display}
                      </h4>
                      <span className="text-xs text-slate-500 font-mono">
                        {cat.total === 0 ? 'Sin equipos cargados' : `${cat.total} equipos en total`}
                      </span>
                    </div>
                  </div>

                  {/* Mini Anillo Circular SVG (Heurística visual solicitada) */}
                  <div className="relative w-12 h-12 shrink-0 flex items-center justify-center">
                    <svg className="w-12 h-12 transform -rotate-90" viewBox="0 0 36 36">
                      <path
                        className="text-slate-100"
                        strokeWidth="3.5"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <path
                        className="text-emerald-500 transition-all duration-500 ease-out"
                        strokeDasharray={`${ratioLibres}, 100`}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center font-mono font-bold text-[11px] text-slate-800">
                      {ratioLibres}%
                    </span>
                  </div>
                </div>

                {/* Submétricas limpias con puntos de color */}
                <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-emerald-500"></span>
                    <span className="text-slate-600 font-medium">Libres:</span>
                    <span className="font-bold text-slate-900 font-mono">{cat.disponibles}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-blue-500"></span>
                    <span className="text-slate-600 font-medium">En Paciente:</span>
                    <span className="font-bold text-slate-900 font-mono">{cat.en_uso}</span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-amber-500"></span>
                    <span className="text-slate-600 font-medium">Taller:</span>
                    <span className="font-bold text-slate-900 font-mono">{cat.en_mantenimiento}</span>
                  </div>

                  <ChevronRight className="w-4 h-4 text-slate-300 group-hover:text-cpvs-blue group-hover:translate-x-0.5 transition-all" />
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
