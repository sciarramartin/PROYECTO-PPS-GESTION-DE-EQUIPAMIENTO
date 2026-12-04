import React, { useState, useEffect } from 'react';
import { useEscapeKey } from '../common/useEscapeKey';
import { X, Save, AlertCircle, Building2, Trash2, Power } from 'lucide-react';
import { api } from '../../services/api';
import { Branch, Location, TipoUbicacion } from '../../types';

interface LocationFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  location: Location | null;
  onSuccess: (message: string) => void;
}

export const LocationFormModal: React.FC<LocationFormModalProps> = ({
  isOpen,
  onClose,
  location,
  onSuccess,
}) => {
  const [branches, setBranches] = useState<Branch[]>([]);
  const [idSucursal, setIdSucursal] = useState<number>(1);
  const [nombre, setNombre] = useState('');
  const [tipoUbicacion, setTipoUbicacion] = useState<TipoUbicacion>('HABITACION');
  const [sectorPiso, setSectorPiso] = useState('');
  const [nroHab, setNroHab] = useState('');
  const [cama, setCama] = useState('');

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setConfirmDelete(false);

    api
      .getBranches()
      .then((b) => setBranches(b))
      .catch(() => {});

    if (location) {
      setIdSucursal(location.id_sucursal || 1);
      setNombre(location.nombre);
      setTipoUbicacion(location.tipo_ubicacion);
      setSectorPiso(location.sector_piso || '');
      setNroHab(location.nro_habitacion_legacy ? String(location.nro_habitacion_legacy) : '');
      setCama(location.cama_legacy || '');
    } else {
      setIdSucursal(1);
      setNombre('');
      setTipoUbicacion('HABITACION');
      setSectorPiso('');
      setNroHab('');
      setCama('');
    }
  }, [isOpen, location]);

  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        id_sucursal: Number(idSucursal),
        nombre: nombre.trim(),
        tipo_ubicacion: tipoUbicacion,
        sector_piso: sectorPiso.trim() || null,
        nro_habitacion_legacy: nroHab ? Number(nroHab) : null,
        cama_legacy: cama.trim() || null,
      };
      const res = location
        ? await api.updateLocation(location.id_ubicacion, payload)
        : await api.createLocation(payload);
      onSuccess(res.message);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async () => {
    if (!location) return;
    setError(null);
    setSaving(true);
    try {
      const res = await api.toggleLocationStatus(location.id_ubicacion, !location.activo);
      onSuccess(res.message);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!location) return;
    setError(null);
    setSaving(true);
    try {
      const res = await api.hardDeleteLocation(location.id_ubicacion);
      onSuccess(res.message);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={location ? 'Editar sector o cama' : 'Nuevo sector o cama'} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[92vh]">
        <div className="bg-gradient-to-r from-cpvs-blue to-blue-700 px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white/15 rounded-xl">
              <Building2 className="w-4 h-4 text-amber-300" />
            </div>
            <div>
              <h3 className="text-sm font-bold">{location ? 'Editar Sector / Cama' : 'Nuevo Sector o Cama'}</h3>
              <p className="text-[11px] text-blue-100">Catálogo unificado de destinos clínicos</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded-lg text-blue-100 hover:text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Sede Institucional</label>
              <select
                value={idSucursal}
                onChange={(e) => setIdSucursal(Number(e.target.value))}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
              >
                {branches.length > 0 ? (
                  branches.map((b) => (
                    <option key={b.id_sucursal} value={b.id_sucursal}>
                      {b.nombre}
                    </option>
                  ))
                ) : (
                  <option value={1}>Sede Central</option>
                )}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tipo de Ubicación</label>
              <select
                value={tipoUbicacion}
                onChange={(e) => setTipoUbicacion(e.target.value as TipoUbicacion)}
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
              >
                <option value="HABITACION">Habitación / Cama</option>
                <option value="SERVICIO">Servicio Clínico</option>
                <option value="DEPOSITO">Depósito</option>
                <option value="TALLER">Taller / Mantenimiento</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Nombre Descriptivo *</label>
            <input
              type="text"
              required
              placeholder="Ej. Piso 2 - Hab. 215 Cama A o Hemodinamia"
              value={nombre}
              onChange={(e) => setNombre(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Piso / Sector</label>
            <input
              type="text"
              placeholder="Ej. Piso 2 / Ala Quirúrgica"
              value={sectorPiso}
              onChange={(e) => setSectorPiso(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
            />
          </div>

          {tipoUbicacion === 'HABITACION' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">N° Habitación (opcional)</label>
                <input
                  type="number"
                  placeholder="Ej. 215"
                  value={nroHab}
                  onChange={(e) => setNroHab(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 mb-1">Cama (opcional)</label>
                <input
                  type="text"
                  placeholder="Ej. A"
                  value={cama}
                  onChange={(e) => setCama(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-cpvs-blue"
                />
              </div>
            </div>
          )}

          {location && (
            <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
              <button
                type="button"
                disabled={saving}
                onClick={handleToggleActive}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold cursor-pointer ${
                  location.activo
                    ? 'bg-amber-50 text-amber-800 border border-amber-200 hover:bg-amber-100'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200 hover:bg-emerald-100'
                }`}
              >
                <Power className="w-3.5 h-3.5" />
                <span>{location.activo ? 'Desactivar' : 'Reactivar'}</span>
              </button>

              {!confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-700 hover:underline cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Eliminar si no tiene uso</span>
                </button>
              ) : (
                <button
                  type="button"
                  disabled={saving}
                  onClick={handleDelete}
                  className="px-2.5 py-1 rounded-lg text-[11px] font-bold text-white bg-rose-600 hover:bg-rose-700 cursor-pointer"
                >
                  Confirmar Borrado
                </button>
              )}
            </div>
          )}

          <div className="pt-2 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-slate-100 hover:bg-slate-200 cursor-pointer"
            >
              Cancelar
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-cpvs-blue to-cpvs-cyan hover:from-blue-700 hover:to-teal-600 shadow-sm disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Guardando...' : location ? 'Guardar Cambios' : 'Crear Ubicación'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
