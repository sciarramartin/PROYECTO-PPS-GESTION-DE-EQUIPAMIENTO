import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRightLeft,
  ShieldCheck,
  ShieldAlert,
  AlertTriangle,
  Truck,
  Megaphone,
  PackageCheck,
  XCircle,
  FilePlus2,
  FilePen,
  Archive,
  RotateCcw,
  RefreshCw,
  AlertCircle,
  Repeat,
} from 'lucide-react';
import { api } from '../../services/api';
import { EquipmentHistoryEvent, EquipmentHistoryResult, HistoryCategory } from '../../types';

interface EquipmentHistoryTimelineProps {
  idEquipo: number;
}

const PAGE = 30;

const ICONO: Record<EquipmentHistoryEvent['tipo'], { icon: React.ComponentType<{ className?: string }>; color: string; titulo: string }> = {
  PRESTAMO: { icon: ArrowRightLeft, color: 'bg-blue-600', titulo: 'Préstamo' },
  DEVOLUCION: { icon: ShieldCheck, color: 'bg-emerald-600', titulo: 'Devolución' },
  FALLA: { icon: AlertTriangle, color: 'bg-rose-600', titulo: 'Falla reportada' },
  DERIVACION: { icon: Truck, color: 'bg-amber-600', titulo: 'Entrega al taller' },
  RECLAMO: { icon: Megaphone, color: 'bg-amber-500', titulo: 'Reclamo' },
  RECEPCION: { icon: PackageCheck, color: 'bg-teal-600', titulo: 'Recepción del taller' },
  ANULACION: { icon: XCircle, color: 'bg-slate-500', titulo: 'Orden anulada' },
  ALTA: { icon: FilePlus2, color: 'bg-cpvs-blue', titulo: 'Alta del equipo' },
  CAMBIO_FICHA: { icon: FilePen, color: 'bg-slate-600', titulo: 'Cambio de ficha' },
  BAJA: { icon: Archive, color: 'bg-slate-800', titulo: 'Baja patrimonial' },
  REACTIVACION: { icon: RotateCcw, color: 'bg-emerald-700', titulo: 'Reactivación' },
};

const TURNO: Record<string, string> = { DIURNO: 'Turno diurno', NOCTURNO: 'Turno noche', FIN_DE_SEMANA: 'Fin de semana' };

const FILTROS: Array<{ valor: '' | HistoryCategory; texto: string }> = [
  { valor: '', texto: 'Todo' },
  { valor: 'TRASLADO', texto: 'Traslados' },
  { valor: 'MANTENIMIENTO', texto: 'Taller' },
  { valor: 'FICHA', texto: 'Ficha' },
];

const formatFecha = (value: string): string => {
  const d = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime())
    ? value
    : d.toLocaleString('es-AR', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
};

/**
 * MNT-09 (#35): línea de tiempo vertical del equipo (traslados, services,
 * cambios de ficha, baja y reactivación). Solo lectura; más recientes primero.
 */
export const EquipmentHistoryTimeline: React.FC<EquipmentHistoryTimelineProps> = ({ idEquipo }) => {
  const [categoria, setCategoria] = useState<'' | HistoryCategory>('');
  const [resultado, setResultado] = useState<EquipmentHistoryResult | null>(null);
  const [eventos, setEventos] = useState<EquipmentHistoryEvent[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cargar = useCallback(
    async (offset: number) => {
      setLoading(true);
      setError(null);
      try {
        const r = await api.getEquipmentHistory(idEquipo, {
          categoria: categoria || undefined,
          orden: 'desc',
          limit: PAGE,
          offset,
        });
        setResultado(r);
        setEventos((prev) => (offset === 0 ? r.data : [...prev, ...r.data]));
      } catch (err) {
        setError((err as Error).message || 'No se pudo cargar el historial.');
      } finally {
        setLoading(false);
      }
    },
    [idEquipo, categoria]
  );

  useEffect(() => {
    cargar(0);
  }, [cargar]);

  const reinc = resultado?.reincidencia;

  return (
    <div className="space-y-3">
      {reinc && (
        <div
          className={`p-3 rounded-xl border text-[11px] flex items-start gap-2 ${
            reinc.reincidente ? 'bg-rose-50 border-rose-200 text-rose-800' : 'bg-slate-50 border-slate-200 text-slate-600'
          }`}
        >
          <Repeat className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            <strong>{reinc.ingresos_12m}</strong> {reinc.ingresos_12m === 1 ? 'ingreso' : 'ingresos'} a taller en los últimos 12 meses.
            {reinc.reincidente
              ? ` Equipo reincidente (umbral: ${reinc.umbral}).`
              : ` Se marca reincidente desde ${reinc.umbral}.`}
          </span>
        </div>
      )}

      <div className="flex items-center gap-1.5 flex-wrap" role="group" aria-label="Filtrar historial">
        {FILTROS.map((f) => (
          <button
            key={f.valor || 'todo'}
            type="button"
            onClick={() => setCategoria(f.valor)}
            aria-pressed={categoria === f.valor}
            className={`px-3 py-1.5 min-h-[34px] rounded-full text-[11px] font-bold border cursor-pointer ${
              categoria === f.valor ? 'bg-cpvs-blue text-white border-cpvs-blue' : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
            }`}
          >
            {f.texto}
          </button>
        ))}
        <button
          type="button"
          onClick={() => cargar(0)}
          aria-label="Actualizar historial"
          className="ml-auto p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {!loading && !error && eventos.length === 0 && (
        <p className="text-xs text-slate-500 text-center py-6">Sin movimientos registrados para este filtro.</p>
      )}

      <ol className="relative border-l-2 border-slate-200 ml-3 space-y-4">
        {eventos.map((e, i) => {
          const cfg = ICONO[e.tipo];
          const Icon = e.tipo === 'DEVOLUCION' && e.lt8 === 'NO_CUMPLIDO' ? ShieldAlert : cfg.icon;
          return (
            <li key={`${e.tipo}-${e.fecha}-${i}`} className="ml-5">
              <span
                className={`absolute -left-[13px] flex items-center justify-center w-6 h-6 rounded-full text-white ring-4 ring-white ${
                  e.tipo === 'DEVOLUCION' && e.lt8 === 'NO_CUMPLIDO' ? 'bg-rose-600' : cfg.color
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
              </span>
              <div className="flex items-baseline justify-between gap-2 flex-wrap">
                <h4 className="text-xs font-bold text-slate-800">{cfg.titulo}</h4>
                <time className="text-[11px] text-slate-500 font-mono">{formatFecha(e.fecha)}</time>
              </div>
              <p className="text-[11px] text-slate-700 mt-0.5">{e.detalle}</p>
              {(e.origen || e.destino) && (
                <p className="text-[11px] text-slate-500">
                  {e.origen || '—'} → {e.destino || '—'}
                </p>
              )}
              <div className="flex items-center gap-1.5 flex-wrap mt-1">
                {e.usuario && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{e.usuario}</span>}
                {e.turno && <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-600">{TURNO[e.turno] ?? e.turno}</span>}
                {e.lt8 === 'CUMPLIDO' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold">LT8 cumplido</span>
                )}
                {e.lt8 === 'NO_CUMPLIDO' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-700 border border-rose-200 font-bold">Sin LT8</span>
                )}
                {e.lt8 === 'NO_APLICA' && (
                  <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-50 text-slate-500 border border-slate-200">LT8 no aplica</span>
                )}
              </div>
            </li>
          );
        })}
      </ol>

      {resultado && eventos.length < resultado.total && (
        <button
          type="button"
          disabled={loading}
          onClick={() => cargar(eventos.length)}
          className="w-full py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-600 hover:bg-slate-50 cursor-pointer disabled:opacity-50"
        >
          {loading ? 'Cargando...' : `Ver más (${resultado.total - eventos.length} restantes)`}
        </button>
      )}
    </div>
  );
};
