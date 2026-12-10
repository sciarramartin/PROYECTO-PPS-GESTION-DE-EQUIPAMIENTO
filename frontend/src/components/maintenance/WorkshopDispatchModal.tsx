import React, { useState, useEffect, useMemo } from 'react';
import { X, Truck, AlertCircle, Building2, Wrench, History, FileText } from 'lucide-react';
import { Equipment, Location, MaintenanceOrder, ServiceProvider, WorkshopType } from '../../types';
import { api, ApiError } from '../../services/api';

interface WorkshopDispatchModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipment: Equipment | null;
  locationList: Location[];
  onSuccess: (message: string) => void;
  isAuthenticated: boolean;
  onRequireLogin: (reason: string, sessionExpired?: boolean) => void;
  suspendEscape?: boolean;
}

/** MNT-05: formato oficial del remito (4 dígitos, guion, 8 dígitos). */
const REMITO_REGEX = /^\d{4}-\d{8}$/;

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
 * MNT-05 (#31): derivación de una orden REPORTADA al taller interno o externo,
 * con folio del libro de actas y remito oficial. Pensado primero para celular.
 */
export const WorkshopDispatchModal: React.FC<WorkshopDispatchModalProps> = ({
  isOpen,
  onClose,
  equipment,
  locationList,
  onSuccess,
  isAuthenticated,
  onRequireLogin,
  suspendEscape = false,
}) => {
  const [orden, setOrden] = useState<MaintenanceOrder | null>(null);
  const [tipo, setTipo] = useState<WorkshopType>('INTERNO');
  // MNT-25: proveedor elegido del catálogo (con búsqueda)
  const [catalogo, setCatalogo] = useState<ServiceProvider[]>([]);
  const [idProveedor, setIdProveedor] = useState<number | ''>('');
  const [busqueda, setBusqueda] = useState('');
  const [remito, setRemito] = useState('');
  const [motivoExcepcion, setMotivoExcepcion] = useState('');
  const [folio, setFolio] = useState('');
  const [libroId, setLibroId] = useState<number | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const libros = useMemo(
    () =>
      locationList
        .filter((l) => l.activo && (l.tipo_ubicacion === 'SERVICIO' || l.tipo_ubicacion === 'DEPOSITO'))
        .sort((a, b) => a.nombre.localeCompare(b.nombre)),
    [locationList]
  );

  useEffect(() => {
    if (!isOpen || !equipment) return;
    setTipo('INTERNO');
    setIdProveedor('');
    setBusqueda('');
    setRemito('');
    setMotivoExcepcion('');
    setFolio('');
    setError(null);
    setOrden(null);
    const propio = locationList.find((l) => l.activo && l.id_deposito_legacy === equipment.deposito_propietario_id);
    setLibroId(propio?.id_ubicacion ?? null);

    if (equipment.orden_activa_id && isAuthenticated) {
      let cancel = false;
      Promise.all([api.getMaintenanceOrder(equipment.orden_activa_id), api.getProviders().catch(() => [] as ServiceProvider[])])
        .then(([o, provs]) => {
          if (cancel) return;
          setOrden(o);
          setCatalogo(provs);
          // Sugerencia: el último service externo del mismo equipo (se puede cambiar).
          const ultimoExterno = o.services_anteriores?.find((s) => s.tipo_taller === 'EXTERNO' && s.id_proveedor);
          if (ultimoExterno && provs.some((p) => p.id_proveedor === ultimoExterno.id_proveedor)) {
            setTipo('EXTERNO');
            setIdProveedor(ultimoExterno.id_proveedor as number);
          }
        })
        .catch(() => undefined);
      return () => {
        cancel = true;
      };
    }
  }, [isOpen, equipment, locationList, isAuthenticated]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen && !suspendEscape) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, suspendEscape]);

  if (!isOpen || !equipment) return null;

  const remitoTrim = remito.trim();
  const remitoFueraDeFormato = remitoTrim !== '' && !REMITO_REGEX.test(remitoTrim);
  const proveedorElegido = catalogo.find((p) => p.id_proveedor === idProveedor) ?? null;
  const filtrados = catalogo.filter((p) => !busqueda.trim() || p.nombre.toLowerCase().includes(busqueda.trim().toLowerCase()) || p.id_proveedor === idProveedor);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      const reason = 'Para derivar al taller tenés que iniciar sesión con tu usuario. Lo que cargaste se mantiene.';
      setError(reason);
      onRequireLogin(reason);
      return;
    }
    if (!equipment.orden_activa_id) {
      setError('El equipo no tiene una orden de falla abierta para derivar.');
      return;
    }
    if (!folio.trim()) return setError('Indicá el folio del libro de actas en el que se registró la entrega.');
    if (!libroId) return setError('Indicá el servicio cuyo libro de actas se usó.');
    if (tipo === 'EXTERNO' && !proveedorElegido) return setError('Para un taller externo elegí el proveedor de service del catálogo.');
    if (tipo === 'EXTERNO' && !remitoTrim) return setError('Para un taller externo indicá el número de remito (formato 0000-00000000).');
    if (remitoFueraDeFormato && !motivoExcepcion.trim()) {
      return setError('El remito no tiene el formato oficial 0000-00000000. Corregilo o indicá el motivo de la excepción.');
    }

    try {
      setLoading(true);
      setError(null);
      const res = await api.deriveMaintenance(equipment.orden_activa_id, {
        tipo_taller: tipo,
        numero_acta_papel: folio.trim(),
        libro_servicio_id: libroId,
        id_proveedor: tipo === 'EXTERNO' && proveedorElegido ? proveedorElegido.id_proveedor : null,
        numero_remito_externo: remitoTrim || null,
        motivo_excepcion_remito: remitoFueraDeFormato ? motivoExcepcion.trim() : null,
      });
      const destino = tipo === 'EXTERNO' ? `service externo (${proveedorElegido?.nombre ?? ''})` : 'taller interno';
      onSuccess(
        `Orden #${res.data.id_mantenimiento}: ${equipment.nombre_articulo} (${formatEquipmentCode(equipment.numero_sticker)}) derivado a ${destino}. Folio ${folio.trim()}.`
      );
      onClose();
    } catch (err: any) {
      if ((err as ApiError)?.status === 401) {
        const reason = 'Tu sesión venció. Iniciá sesión de nuevo para derivar; lo que cargaste se mantiene.';
        setError(reason);
        onRequireLogin(reason, true);
        return;
      }
      setError(err.message || 'No se pudo derivar el equipo al taller.');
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
      aria-label="Derivar a taller"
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
              <h2 className="text-base sm:text-lg font-black tracking-tight leading-tight">Derivar a taller</h2>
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
            {(orden?.falla_declarada || equipment.orden_activa_falla) && (
              <p className="text-xs text-rose-700 font-semibold">Falla: {orden?.falla_declarada || equipment.orden_activa_falla}</p>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Tipo de taller">
            {(['INTERNO', 'EXTERNO'] as WorkshopType[]).map((t) => (
              <button
                key={t}
                type="button"
                role="radio"
                aria-checked={tipo === t}
                onClick={() => setTipo(t)}
                className={`px-3 py-3 min-h-[52px] rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  tipo === t ? 'bg-amber-50 border-amber-500 ring-2 ring-amber-500/20 text-amber-900' : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                {t === 'INTERNO' ? <Wrench className="w-4 h-4" /> : <Building2 className="w-4 h-4" />}
                {t === 'INTERNO' ? 'Taller interno' : 'Service externo'}
              </button>
            ))}
          </div>

          {tipo === 'EXTERNO' && (
            <div className="space-y-1.5">
              <label htmlFor="deriv-proveedor" className="text-[11px] font-bold text-slate-700 block">
                Proveedor de service
              </label>
              {catalogo.length === 0 ? (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-2">
                  No hay proveedores cargados. La administración los da de alta en Admin → Proveedores.
                </p>
              ) : (
                <>
                  <input
                    type="search"
                    aria-label="Buscar proveedor"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    placeholder="Buscar proveedor..."
                    className={inputCls}
                  />
                  <select
                    id="deriv-proveedor"
                    value={idProveedor}
                    onChange={(e) => setIdProveedor(e.target.value ? Number(e.target.value) : '')}
                    className={inputCls}
                  >
                    <option value="">Elegí un proveedor ({filtrados.length})</option>
                    {filtrados.map((p) => (
                      <option key={p.id_proveedor} value={p.id_proveedor}>
                        {p.nombre}
                        {p.cuit ? ` · CUIT ${p.cuit}` : ''}
                      </option>
                    ))}
                  </select>
                </>
              )}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="deriv-remito" className="text-[11px] font-bold text-slate-700 block">
              Número de remito {tipo === 'INTERNO' && <span className="font-normal text-slate-400">(opcional)</span>}
            </label>
            <input
              id="deriv-remito"
              value={remito}
              onChange={(e) => setRemito(e.target.value)}
              inputMode="numeric"
              maxLength={50}
              placeholder="0000-00000000"
              className={`${inputCls} font-mono`}
            />
            {remitoFueraDeFormato && (
              <div className="space-y-1.5">
                <p className="text-[11px] text-amber-700">
                  No sigue el formato oficial 0000-00000000. Si el remito es así, indicá el motivo.
                </p>
                <input
                  aria-label="Motivo de la excepción del remito"
                  value={motivoExcepcion}
                  onChange={(e) => setMotivoExcepcion(e.target.value)}
                  maxLength={255}
                  placeholder="Ej.: remito manual del proveedor"
                  className={inputCls}
                />
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="deriv-folio" className="text-[11px] font-bold text-slate-700 block">
                Folio del libro de actas
              </label>
              <input
                id="deriv-folio"
                value={folio}
                onChange={(e) => setFolio(e.target.value)}
                maxLength={50}
                placeholder="Ej.: 125"
                className={inputCls}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="deriv-libro" className="text-[11px] font-bold text-slate-700 block">
                Libro del servicio
              </label>
              <select
                id="deriv-libro"
                value={libroId ?? ''}
                onChange={(e) => setLibroId(e.target.value ? Number(e.target.value) : null)}
                className={`${inputCls} cursor-pointer`}
              >
                <option value="">Elegí el servicio…</option>
                {libros.map((l) => (
                  <option key={l.id_ubicacion} value={l.id_ubicacion}>
                    {l.nombre}
                  </option>
                ))}
              </select>
            </div>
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
                      {s.tipo_taller ? ` · ${s.tipo_taller === 'EXTERNO' ? s.proveedor_externo || 'Externo' : 'Interno'}` : ''}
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
              {loading ? 'Derivando…' : 'Confirmar entrega'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
