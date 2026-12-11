import React, { useState, useEffect } from 'react';
import { X, Truck, AlertCircle, History, FileText } from 'lucide-react';
import { Equipment, Location, MaintenanceOrder } from '../../types';
import { api, ApiError } from '../../services/api';

interface WorkshopDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipment: Equipment | null;
  /** Ya no se usa (la entrega no pide libro de actas); se conserva por compatibilidad con quien lo llama. */
  locationList?: Location[];
  onSuccess: (message: string) => void;
  isAuthenticated: boolean;
  onRequireLogin: (reason: string, sessionExpired?: boolean) => void;
  suspendEscape?: boolean;
}

const formatEquipmentCode = (sticker: string | null | undefined): string => {
  if (!sticker) return '—';
  if (sticker.startsWith('R-') || sticker.startsWith('B-') || sticker.startsWith('#')) return sticker;
  return /^\d+$/.test(sticker) ? `#${sticker.padStart(2, '0')}` : sticker;
};

const formatDate = (value: string | null | undefined): string => {
  if (!value) return '—';
  const d = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('es-AR');
};

/**
 * MNT-05 (#31): entrega de una orden REPORTADA al taller. Por ahora se pide solo el
 * nombre del taller y su contacto; el equipo (código) y la observación de la falla
 * ya vienen de la orden. Pensado primero para celular.
 */
export const WorkshopDispatchModal: React.FC<WorkshopDispatchModalProps> = ({
  isOpen,
  onClose,
  equipment,
  onSuccess,
  isAuthenticated,
  onRequireLogin,
  suspendEscape = false,
}) => {
  const [orden, setOrden] = useState<MaintenanceOrder | null>(null);
  const [nombre, setNombre] = useState('');
  const [contacto, setContacto] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !equipment) return;
    setNombre('');
    setContacto('');
    setError(null);
    setOrden(null);

    if (equipment.orden_activa_id && isAuthenticated) {
      let cancel = false;
      api
        .getMaintenanceOrder(equipment.orden_activa_id)
        .then((o) => {
          if (!cancel) setOrden(o);
        })
        .catch(() => undefined);
      return () => {
        cancel = true;
      };
    }
  }, [isOpen, equipment, isAuthenticated]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !suspendEscape) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, suspendEscape]);

  if (!isOpen || !equipment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      const reason = 'Para entregar al taller tenés que iniciar sesión con tu usuario. Lo que cargaste se mantiene.';
      setError(reason);
      onRequireLogin(reason);
      return;
    }
    if (!equipment.orden_activa_id) {
      setError('El equipo no tiene una orden de falla abierta para entregar.');
      return;
    }
    if (!nombre.trim()) return setError('Indicá el nombre del taller.');

    try {
      setLoading(true);
      setError(null);
      const res = await api.deriveMaintenance(equipment.orden_activa_id, {
        taller_nombre: nombre.trim(),
        taller_contacto: contacto.trim() || null,
      });
      onSuccess(
        `Orden #${res.data.id_mantenimiento}: ${equipment.nombre_articulo} (${formatEquipmentCode(equipment.numero_sticker)}) entregado al taller ${nombre.trim()}.`
      );
      onClose();
    } catch (err: any) {
      if ((err as ApiError)?.status === 401) {
        const reason = 'Tu sesión venció. Iniciá sesión de nuevo para entregar al taller; lo que cargaste se mantiene.';
        setError(reason);
        onRequireLogin(reason, true);
        return;
      }
      setError(err.message || 'No se pudo entregar el equipo al taller.');
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-amber-500/30 focus:border-amber-600';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Entregar al taller"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
    >
      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200/80 max-w-lg w-full overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-amber-700 via-amber-600 to-orange-600 p-4 sm:p-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <Truck className="w-5 h-5 text-amber-100" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
                Orden #{equipment.orden_activa_id ?? '—'}
              </span>
              <h2 className="text-base sm:text-lg font-black tracking-tight leading-tight">Entregar al taller</h2>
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

        <form onSubmit={handleSubmit} className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl space-y-1">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="px-2.5 py-0.5 rounded font-mono font-bold text-xs bg-slate-800 text-white">
                  {formatEquipmentCode(equipment.numero_sticker)}
                </span>
                <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">{equipment.nombre_articulo}</span>
              </div>
              <span className="text-xs font-mono text-slate-500 shrink-0">SN: {equipment.numero_serie}</span>
            </div>
            {equipment.nombre_ubicacion_actual && (
              <p className="text-xs text-slate-600">
                Está en: <strong>{equipment.nombre_ubicacion_actual}</strong>
              </p>
            )}
            {(orden?.falla_declarada || equipment.orden_activa_falla) && (
              <p className="text-xs text-rose-700 font-semibold">Falla: {orden?.falla_declarada || equipment.orden_activa_falla}</p>
            )}
          </div>

          <div className="space-y-1.5">
            <label htmlFor="deriv-nombre" className="text-[11px] font-bold text-slate-700 block">
              Nombre del taller
            </label>
            <input
              id="deriv-nombre"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              maxLength={100}
              required
              placeholder="Ej.: Taller de Bioingeniería"
              className={inputCls}
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="deriv-contacto" className="text-[11px] font-bold text-slate-700 block">
              Contacto <span className="font-normal text-slate-400">(opcional)</span>
            </label>
            <input
              id="deriv-contacto"
              value={contacto}
              onChange={(e) => setContacto(e.target.value)}
              maxLength={150}
              placeholder="Persona, teléfono o mail"
              className={inputCls}
            />
          </div>

          {orden?.services_anteriores && orden.services_anteriores.length > 0 && (
            <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-700">
                <History className="w-3.5 h-3.5" /> Services anteriores de este equipo
              </div>
              <ul className="space-y-1.5">
                {orden.services_anteriores.slice(0, 5).map((s) => (
                  <li key={s.id_mantenimiento} className="text-[11px] text-slate-600 flex items-start gap-1.5">
                    <FileText className="w-3 h-3 mt-0.5 shrink-0 text-slate-400" />
                    <span>
                      #{s.id_mantenimiento} · {formatDate(s.fecha_envio || s.fecha_reporte)} · {s.falla_declarada}
                      {s.proveedor_externo ? ` · ${s.proveedor_externo}` : ''}
                      {s.resultado ? ` · ${s.resultado}` : ` · ${s.estado_orden}`}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 px-4 py-2.5 min-h-[48px] text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={loading}
              className="flex-1 px-4 py-2.5 min-h-[48px] text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 disabled:opacity-60 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Truck className="w-4 h-4" />
              {loading ? 'Entregando…' : 'Confirmar entrega'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
