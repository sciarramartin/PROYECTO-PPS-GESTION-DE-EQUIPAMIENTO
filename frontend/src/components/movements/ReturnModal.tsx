import React, { useState, useEffect, useMemo } from 'react';
import { X, ShieldCheck, CheckCircle2, AlertCircle, Building, MapPin, Sparkles, AlertTriangle } from 'lucide-react';
import { Equipment, Location } from '../../types';
import { api, ApiError } from '../../services/api';
import { useLt8Minutes } from '../common/useSystemConfig';

interface ReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipment: Equipment | null;
  locationList: Location[];
  onSuccess: (message: string) => void;
  /** MNT-03: hay sesión iniciada con un rol que puede registrar movimientos. */
  isAuthenticated: boolean;
  /** Pide iniciar sesión sin cerrar este modal (lo cargado se conserva). */
  onRequireLogin: (reason: string, sessionExpired?: boolean) => void;
  /** Mientras otro modal (login) está encima, ESC no cierra este. */
  suspendEscape?: boolean;
}

const formatEquipmentCode = (sticker: string | null | undefined): string => {
  if (!sticker) return '—';
  if (sticker.startsWith('R-') || sticker.startsWith('B-') || sticker.startsWith('#')) return sticker;
  return /^\d+$/.test(sticker) ? `#${sticker.padStart(2, '0')}` : sticker;
};

export const ReturnModal: React.FC<ReturnModalProps> = ({
  isOpen,
  onClose,
  equipment,
  locationList,
  onSuccess,
  isAuthenticated,
  onRequireLogin,
  suspendEscape = false,
}) => {
  const [desinfeccionRealizada, setDesinfeccionRealizada] = useState<boolean>(false);
  const [observaciones, setObservaciones] = useState<string>('');
  const [selectedDestinationId, setSelectedDestinationId] = useState<number | null>(null);
  const [loading, setLoading] = useState<boolean>(false);
  const [error, setError] = useState<string | null>(null);
  const lt8Minutos = useLt8Minutes();

  const destinationOptions = useMemo(
    () => locationList.filter((loc) => loc.activo).sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [locationList]
  );

  const selectedDestination = useMemo(
    () => locationList.find((loc) => loc.id_ubicacion === selectedDestinationId) || null,
    [locationList, selectedDestinationId]
  );

  useEffect(() => {
    if (isOpen) {
      setDesinfeccionRealizada(false);
      setObservaciones('');
      setError(null);

      // Por defecto vuelve al depósito del servicio propietario; si no hay mapeo,
      // se mantiene la ubicación actual del equipo.
      const ownerLocation = equipment
        ? locationList.find(
            (loc) => loc.activo && loc.id_deposito_legacy === equipment.deposito_propietario_id
          )
        : null;
      setSelectedDestinationId(ownerLocation?.id_ubicacion ?? equipment?.ubicacion_actual_id ?? null);
    }
  }, [isOpen, equipment, locationList]);

  // Manejar tecla ESC para cerrar
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !suspendEscape) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, suspendEscape]);

  if (!isOpen || !equipment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      const reason = 'Para registrar el reingreso tenés que iniciar sesión con tu usuario. Lo que cargaste se mantiene.';
      setError(reason);
      onRequireLogin(reason);
      return;
    }
    if (!desinfeccionRealizada) {
      setError(`Protocolo Sanitario Obligatorio: Debes certificar la desinfección con producto LT8 (${lt8Minutos} min) antes de retornar el equipo.`);
      return;
    }

    if (!selectedDestinationId) {
      setError('Seleccioná la ubicación de destino a la que vuelve el equipo.');
      return;
    }

    try {
      setLoading(true);
      setError(null);

      await api.createReturn({
        id_equipo: equipment.id_equipo,
        desinfeccion_realizada: true,
        ubicacion_destino_id: selectedDestinationId,
        observaciones: observaciones.trim() || undefined
      });

      const destinoNombre = selectedDestination?.nombre || equipment.nombre_servicio_propietario;
      const estadoFinal = selectedDestination?.tipo_ubicacion === 'TALLER' ? 'EN MANTENIMIENTO' : 'DISPONIBLE';
      onSuccess(`Reingreso sanitario exitoso: ${equipment.nombre_articulo} (#${equipment.numero_sticker}) restituido a ${destinoNombre} como ${estadoFinal}.`);
      onClose();
    } catch (err: any) {
      if ((err as ApiError)?.status === 401) {
        const reason = 'Tu sesión venció. Iniciá sesión de nuevo para registrar el reingreso; lo que cargaste se mantiene.';
        setError(reason);
        onRequireLogin(reason, true);
        return;
      }
      console.error('Error al reingresar equipo:', err);
      setError(err.message || 'No se pudo registrar el reingreso del equipo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Reingreso y certificación LT8"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div
        className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 max-w-lg w-full overflow-hidden flex flex-col max-h-[92vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header Modal (fijo) */}
        <div className="bg-gradient-to-r from-emerald-700 via-teal-700 to-emerald-600 p-4 sm:p-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 backdrop-blur-xs flex items-center justify-center border border-white/20">
              <ShieldCheck className="w-5 h-5 text-emerald-200" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">Bioseguridad Hospitalaria</span>
              <h2 className="text-base sm:text-lg font-black tracking-tight text-white leading-tight">
                Reingreso y Certificación LT8
              </h2>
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

        {/* Contenido */}
        <form onSubmit={handleSubmit} className="p-5 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Ficha del Equipo que se Reingresa */}
          <div className="p-4 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <span className="px-2.5 py-0.5 rounded font-mono font-bold text-xs bg-slate-800 text-white shadow-2xs">
                  {formatEquipmentCode(equipment.numero_sticker)}
                </span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm">{equipment.nombre_articulo}</span>
              </div>
              <span className="text-xs font-mono text-slate-500">SN: {equipment.numero_serie}</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-slate-200/60 text-xs">
              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Ubicación Actual (Retiro):</span>
                <div className="flex items-center gap-1 text-slate-700 font-semibold mt-0.5">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="break-words">{equipment.nombre_ubicacion_actual}</span>
                </div>
              </div>

              <div>
                <span className="text-[11px] text-slate-400 block font-medium">Servicio Propietario:</span>
                <div className="flex items-center gap-1 text-slate-700 font-semibold mt-0.5">
                  <Building className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                  <span className="break-words">{equipment.nombre_servicio_propietario.replace('Taller Bioingeniería / Mantenimiento', 'Taller / Mantenimiento')}</span>
                </div>
              </div>
            </div>
          </div>

          {/* Destino del Reingreso */}
          <div className="space-y-1.5">
            <label className="text-[11px] font-bold text-slate-700">
              Destino del reingreso
            </label>
            <select
              value={selectedDestinationId ?? ''}
              onChange={(e) => setSelectedDestinationId(e.target.value ? Number(e.target.value) : null)}
              className="w-full px-3 py-2.5 min-h-[44px] text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600 cursor-pointer"
            >
              <option value="">Seleccioná la ubicación de destino…</option>
              {destinationOptions.map((loc) => (
                <option key={loc.id_ubicacion} value={loc.id_ubicacion}>
                  {loc.nombre}
                  {loc.sector_piso ? ` · ${loc.sector_piso}` : ''}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-400 leading-snug">
              Por defecto vuelve al depósito del servicio propietario. Si elegís Taller, el equipo queda
              EN MANTENIMIENTO.
            </p>
          </div>

          {/* Caja Informativa del Protocolo Sanitario LT8 */}
          <div className="p-3.5 bg-emerald-50/70 border border-emerald-200/80 rounded-xl text-xs space-y-2">
            <div className="flex items-center gap-2 text-emerald-900 font-bold">
              <Sparkles className="w-4 h-4 text-emerald-600" />
              <span>Protocolo Sanitario Oficial CPVS (Producto LT8)</span>
            </div>
            <p className="text-emerald-800 text-[11px] leading-relaxed">
              El producto <strong>LT8</strong> (Amonio Cuaternario de 5ta generación) requiere un tiempo mínimo de contacto de <strong>{lt8Minutos} minutos</strong> sobre la carcasa plástica, panel táctil y cables del equipo para eliminar patógenos hospitalarios antes de reintegrarlo a disponibilidad.
            </p>
          </div>

          {/* Tilde Obligatorio de Bioseguridad (Heurística 5: Prevención de errores) */}
          <div className={`p-4 rounded-xl border transition-all ${
            desinfeccionRealizada 
              ? 'bg-emerald-50/90 border-emerald-300 ring-2 ring-emerald-500/20' 
              : 'bg-amber-50/50 border-amber-200'
          }`}>
            <label className="flex items-start gap-3 cursor-pointer select-none">
              <input
                type="checkbox"
                checked={desinfeccionRealizada}
                onChange={(e) => setDesinfeccionRealizada(e.target.checked)}
                className="mt-1 w-4 h-4 rounded text-emerald-600 focus:ring-emerald-500 border-slate-300 cursor-pointer"
                required
              />
              <div className="text-xs">
                <span className="font-bold text-slate-900 block">
                  Certifico desinfección conforme con producto LT8 ({lt8Minutos} min)
                </span>
                <span className="text-slate-500 text-[11px] block mt-0.5">
                  El equipo queda sanitizado, seco y apto para ser conectado inmediatamente a un nuevo paciente.
                </span>
              </div>
            </label>
          </div>

          {/* Observaciones al Retorno */}
          <div className="space-y-1">
            <label className="text-[11px] font-semibold text-slate-600">
              Observaciones del estado físico (Opcional)
            </label>
            <input
              type="text"
              placeholder="Ej. Equipo limpio, accesorios completos, sin daños visibles"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              className="w-full px-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-emerald-500/30 focus:border-emerald-600"
            />
          </div>

          {/* Botones de Acción */}
          <div className="pt-2 flex items-center justify-end gap-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              disabled={loading}
              className="px-4 py-2 text-xs font-semibold text-slate-600 hover:text-slate-800 hover:bg-slate-100 rounded-xl transition-colors cursor-pointer"
            >
              Cancelar
            </button>

            <button
              type="submit"
              disabled={loading || !desinfeccionRealizada}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-700 hover:to-teal-700 shadow-md hover:shadow-lg disabled:opacity-40 disabled:cursor-not-allowed transition-all active:scale-95 cursor-pointer"
              title={!desinfeccionRealizada ? `Debes certificar la desinfección con LT8 (${lt8Minutos} min) para habilitar el botón` : ''}
            >
              {loading ? (
                <>
                  <div className="w-3.5 h-3.5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                  <span>Procesando...</span>
                </>
              ) : (
                <>
                  <CheckCircle2 className="w-4 h-4" />
                  <span>Certificar y Retornar</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
