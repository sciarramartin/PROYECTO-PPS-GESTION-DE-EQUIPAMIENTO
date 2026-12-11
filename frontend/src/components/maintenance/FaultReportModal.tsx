import React, { useState, useEffect } from 'react';
import { X, AlertTriangle, AlertCircle, Lock } from 'lucide-react';
import { Equipment, Location } from '../../types';
import { api, ApiError } from '../../services/api';

interface FaultReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipment: Equipment | null;
  /** Ubicaciones donde puede esperar el equipo hasta entregarlo al taller. */
  locationList?: Location[];
  onSuccess: (message: string) => void;
  /** Hay sesión iniciada con un rol que puede reportar fallas. */
  isAuthenticated: boolean;
  onRequireLogin: (reason: string, sessionExpired?: boolean) => void;
  suspendEscape?: boolean;
}

const formatEquipmentCode = (sticker: string | null | undefined): string => {
  if (!sticker) return '—';
  if (sticker.startsWith('R-') || sticker.startsWith('B-') || sticker.startsWith('#')) return sticker;
  return /^\d+$/.test(sticker) ? `#${sticker.padStart(2, '0')}` : sticker;
};

export const FaultReportModal: React.FC<FaultReportModalProps> = ({
  isOpen,
  onClose,
  equipment,
  locationList = [],
  onSuccess,
  isAuthenticated,
  onRequireLogin,
  suspendEscape = false,
}) => {
  const [detalle, setDetalle] = useState('');
  const [esperaId, setEsperaId] = useState<number | ''>('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (isOpen) {
      setDetalle('');
      setEsperaId('');
      setError(null);
    }
  }, [isOpen, equipment]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !suspendEscape) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, suspendEscape]);

  if (!isOpen || !equipment) return null;

  const yaBloqueado = equipment.orden_activa_id != null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      const reason = 'Para reportar una falla tenés que iniciar sesión con tu usuario. Lo que cargaste se mantiene.';
      setError(reason);
      onRequireLogin(reason);
      return;
    }
    const texto = detalle.trim();
    if (!texto) {
      setError('Escribí la observación de la falla del equipo.');
      return;
    }
    if (!esperaId) {
      setError('Elegí a dónde se traslada el equipo hasta que se entregue al taller.');
      return;
    }

    try {
      setLoading(true);
      setError(null);
      const res = await api.reportFailure({
        id_equipo: equipment.id_equipo,
        falla_declarada: texto,
        ubicacion_espera_id: Number(esperaId),
      });
      const orden = res.data;
      onSuccess(
        `Falla reportada: ${equipment.nombre_articulo} (${formatEquipmentCode(equipment.numero_sticker)}) bloqueado. Orden #${orden.id_mantenimiento}.`
      );
      onClose();
    } catch (err: any) {
      if ((err as ApiError)?.status === 401) {
        const reason = 'Tu sesión venció. Iniciá sesión de nuevo para reportar la falla; lo que cargaste se mantiene.';
        setError(reason);
        onRequireLogin(reason, true);
        return;
      }
      setError(err.message || 'No se pudo reportar la falla.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reportar falla"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 max-w-lg w-full overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-rose-700 via-rose-600 to-orange-600 p-4 sm:p-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <AlertTriangle className="w-5 h-5 text-rose-100" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-rose-100">Mantenimiento</span>
              <h2 className="text-base sm:text-lg font-black tracking-tight leading-tight">Reportar falla</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-white/80 hover:text-white p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 transition-colors cursor-pointer"
            aria-label="Cerrar modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <span className="px-2.5 py-0.5 rounded font-mono font-bold text-xs bg-slate-800 text-white">
                {formatEquipmentCode(equipment.numero_sticker)}
              </span>
              <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">{equipment.nombre_articulo}</span>
            </div>
            <span className="text-xs font-mono text-slate-500 shrink-0">SN: {equipment.numero_serie}</span>
          </div>

          {yaBloqueado ? (
            <div className="p-3 bg-amber-50 border border-amber-200 rounded-xl text-xs text-amber-900">
              Este equipo ya tiene la orden #{equipment.orden_activa_id} abierta
              {equipment.orden_activa_falla ? ` (${equipment.orden_activa_falla})` : ''}. No hace falta volver a reportarlo.
            </div>
          ) : (
            <>
              <div className="space-y-1.5">
                <label htmlFor="falla-detalle" className="text-[11px] font-bold text-slate-700 block">
                  Observación de la falla
                </label>
                <textarea
                  id="falla-detalle"
                  value={detalle}
                  onChange={(e) => setDetalle(e.target.value)}
                  rows={3}
                  required
                  maxLength={500}
                  placeholder="Contá qué le pasa al equipo…"
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-600"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="falla-espera" className="text-[11px] font-bold text-slate-700 block">
                  ¿A dónde se traslada hasta que se entregue al taller?
                </label>
                <select
                  id="falla-espera"
                  value={esperaId}
                  onChange={(e) => setEsperaId(e.target.value ? Number(e.target.value) : '')}
                  required
                  className="w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-rose-500/30 focus:border-rose-600 cursor-pointer"
                >
                  <option value="">Elegí la ubicación…</option>
                  {locationList
                    .filter((l) => l.activo)
                    .sort((a, b) => a.nombre.localeCompare(b.nombre))
                    .map((l) => (
                      <option key={l.id_ubicacion} value={l.id_ubicacion}>
                        {l.nombre}
                      </option>
                    ))}
                </select>
              </div>

              <p className="text-[11px] text-slate-500 leading-snug">
                Al confirmar, el equipo queda EN MANTENIMIENTO y no se puede prestar hasta que el taller lo cierre.
                Si estaba prestado, el préstamo se cierra automáticamente.
              </p>
            </>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 min-h-[44px] text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              {yaBloqueado ? 'Cerrar' : 'Cancelar'}
            </button>
            {!yaBloqueado && (
              <button
                type="submit"
                disabled={loading}
                className="flex-1 px-4 py-2.5 min-h-[44px] text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Lock className="w-4 h-4" />
                {loading ? 'Bloqueando…' : 'Bloquear equipo'}
              </button>
            )}
          </div>
        </form>
      </div>
    </div>
  );
};
