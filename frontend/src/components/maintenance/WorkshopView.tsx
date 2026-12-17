import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Wrench, RefreshCw, Megaphone, Truck, PackageCheck, AlertCircle, LogIn, X, Clock, Repeat } from 'lucide-react';
import { api, ApiError } from '../../services/api';
import { AuthUser, Equipment, EquipmentMeta, MaintenanceOrder, WorkshopSemaphore } from '../../types';
import { useSystemConfig } from '../common/useSystemConfig';
import { useEscapeKey } from '../common/useEscapeKey';
import { CodigoEquipo } from '../equipment/CodigoEquipo';
import { InfoTip } from '../common/InfoTip';

interface WorkshopViewProps {
  equipmentList: Equipment[];
  currentUser?: AuthUser | null;
  onRequireLogin: (reason: string) => void;
  /** Abre la derivación (orden REPORTADA). */
  onOpenDispatch?: (eq: Equipment) => void;
  /** Abre la recepción desde el taller (orden ABIERTA o EN_REPARACION). */
  onOpenReceive?: (eq: Equipment) => void;
  /** Abre la trazabilidad del equipo al tocar su código. */
  onOpenHistory?: (eq: Equipment) => void;
  canClaim: boolean;
  onClaimSuccess: (message: string) => void;
}

const SEMAFORO_ESTILO: Record<WorkshopSemaphore, { texto: string; punto: string; chip: string; borde: string }> = {
  VERDE: { texto: 'En plazo', punto: 'bg-emerald-500', chip: 'bg-emerald-50 text-emerald-700 border-emerald-200', borde: 'border-l-emerald-500' },
  AMBAR: { texto: 'Reclamar', punto: 'bg-amber-500', chip: 'bg-amber-50 text-amber-800 border-amber-200', borde: 'border-l-amber-500' },
  ROJO: { texto: 'Demorado', punto: 'bg-rose-600', chip: 'bg-rose-50 text-rose-700 border-rose-200', borde: 'border-l-rose-600' },
};

const ESTADO_ORDEN: Record<string, string> = {
  REPORTADA: 'Falla reportada (sin entregar)',
  ABIERTA: 'En taller',
  EN_REPARACION: 'En reparación',
};

const formatDate = (value: string | null | undefined): string => {
  if (!value) return '—';
  const d = new Date(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString('es-AR');
};

const codigo = (o: MaintenanceOrder): string => {
  const s = o.numero_sticker;
  if (!s) return o.numero_serie;
  return /^\d+$/.test(s) ? `#${s.padStart(2, '0')}` : s;
};

/**
 * MNT-08 (#34): pantalla Taller. Equipos con orden activa ordenados por
 * antigüedad, semáforo de permanencia (umbrales de la configuración),
 * recordatorio cada N días y reclamo con nota. Tarjetas en celular y tabla en
 * escritorio.
 */
export const WorkshopView: React.FC<WorkshopViewProps> = ({
  equipmentList,
  currentUser,
  onRequireLogin,
  onOpenDispatch,
  onOpenReceive,
  onOpenHistory,
  canClaim,
  onClaimSuccess,
}) => {
  const config = useSystemConfig();
  const recordatorio = Number(config.TALLER_RECORDATORIO_DIAS) || 7;
  const limite = Number(config.TALLER_LIMITE_DIAS) || 15;

  const [ordenes, setOrdenes] = useState<MaintenanceOrder[]>([]);
  const [meta, setMeta] = useState<EquipmentMeta | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [taller, setTaller] = useState('');
  const [servicio, setServicio] = useState<number | ''>('');
  const [semaforo, setSemaforo] = useState<'' | WorkshopSemaphore>('');
  const [reclamo, setReclamo] = useState<MaintenanceOrder | null>(null);
  const [nota, setNota] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [errorReclamo, setErrorReclamo] = useState<string | null>(null);

  useEscapeKey(!!reclamo, () => setReclamo(null));

  // El callback del padre cambia en cada render: se guarda en una ref para no recargar de más.
  const requireLoginRef = useRef(onRequireLogin);
  requireLoginRef.current = onRequireLogin;

  const cargar = useCallback(async () => {
    if (!currentUser) return;
    setLoading(true);
    setError(null);
    try {
      const data = await api.getMaintenanceOrders({
        estado: 'activas',
        orden: 'antiguedad',
        taller: taller.trim() || undefined,
        servicio: servicio || undefined,
        semaforo: semaforo || undefined,
      });
      setOrdenes(data);
    } catch (err) {
      if ((err as ApiError)?.status === 401) {
        requireLoginRef.current('Tu sesión venció. Iniciá sesión de nuevo para ver los equipos en taller.');
      }
      setError((err as Error).message || 'No se pudieron cargar los equipos en taller.');
    } finally {
      setLoading(false);
    }
  }, [currentUser, taller, servicio, semaforo]);

  useEffect(() => {
    cargar();
  }, [cargar, equipmentList]);

  useEffect(() => {
    api.getEquipmentMeta().then(setMeta).catch(() => setMeta(null));
  }, []);

  const conteo = useMemo(() => {
    const c: Record<WorkshopSemaphore, number> = { VERDE: 0, AMBAR: 0, ROJO: 0 };
    for (const o of ordenes) if (o.semaforo) c[o.semaforo] += 1;
    return c;
  }, [ordenes]);

  const equipoDe = (o: MaintenanceOrder): Equipment | undefined =>
    equipmentList.find((e) => e.id_equipo === o.id_equipo);

  const abrirReclamo = (o: MaintenanceOrder) => {
    setReclamo(o);
    setNota('');
    setErrorReclamo(null);
  };

  const enviarReclamo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reclamo) return;
    setGuardando(true);
    setErrorReclamo(null);
    try {
      const res = await api.claimMaintenance(reclamo.id_mantenimiento, nota.trim());
      setReclamo(null);
      onClaimSuccess(res.message);
      cargar();
    } catch (err) {
      if ((err as ApiError)?.status === 401) onRequireLogin('Tu sesión venció. Iniciá sesión de nuevo para reclamar.');
      setErrorReclamo((err as Error).message || 'No se pudo registrar el reclamo.');
    } finally {
      setGuardando(false);
    }
  };

  const Acciones: React.FC<{ o: MaintenanceOrder }> = ({ o }) => {
    const eq = equipoDe(o);
    return (
      <div className="flex flex-wrap md:flex-nowrap items-center gap-1.5">
        {o.estado_orden === 'REPORTADA' && onOpenDispatch && eq && (
          <button
            type="button"
            onClick={() => onOpenDispatch(eq)}
            className="relative inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] whitespace-nowrap rounded-lg bg-cpvs-blue text-white text-[11px] font-bold cursor-pointer hover:bg-blue-800"
          >
            <Truck className="w-3.5 h-3.5" /> Derivar
          <InfoTip texto="Registra que el equipo con falla se entregó al taller (nombre y contacto). Desde ahí cuentan los días en taller." /></button>
        )}
        {(o.estado_orden === 'ABIERTA' || o.estado_orden === 'EN_REPARACION') && canClaim && (
          <button
            type="button"
            onClick={() => abrirReclamo(o)}
            className="relative inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] whitespace-nowrap rounded-lg bg-amber-500 text-white text-[11px] font-bold cursor-pointer hover:bg-amber-600"
          >
            <Megaphone className="w-3.5 h-3.5" /> Reclamar
          <InfoTip texto="Registra un reclamo al taller, con fecha y nota, por un equipo que tarda de más." /></button>
        )}
        {(o.estado_orden === 'ABIERTA' || o.estado_orden === 'EN_REPARACION') && onOpenReceive && eq && (
          <button
            type="button"
            onClick={() => onOpenReceive(eq)}
            className="relative inline-flex items-center gap-1 px-2.5 py-1.5 min-h-[36px] whitespace-nowrap rounded-lg bg-emerald-600 text-white text-[11px] font-bold cursor-pointer hover:bg-emerald-700"
          >
            <PackageCheck className="w-3.5 h-3.5" /> Recibir
          <InfoTip texto="Registra el regreso del taller: se verifica la serie de la placa y se elige dónde queda el equipo." /></button>
        )}
      </div>
    );
  };

  const Semaforo: React.FC<{ o: MaintenanceOrder }> = ({ o }) => {
    if (!o.semaforo) return null;
    const s = SEMAFORO_ESTILO[o.semaforo];
    return (
      <span className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full border text-[11px] font-bold ${s.chip}`}>
        <span className={`w-2 h-2 rounded-full ${s.punto}`} aria-hidden="true" />
        {o.dias_en_taller} {o.dias_en_taller === 1 ? 'día' : 'días'} · {s.texto}
      </span>
    );
  };

  const Reincidente: React.FC<{ o: MaintenanceOrder }> = ({ o }) =>
    o.reincidente ? (
      <span
        title={`${o.ingresos_taller_12m} ingresos a taller en los últimos 12 meses`}
        className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-300"
      >
        <Repeat className="w-3 h-3" /> Reincidente
      </span>
    ) : null;

  const Recordatorio: React.FC<{ o: MaintenanceOrder }> = ({ o }) => (
    <span className="text-[11px] text-slate-500 inline-flex items-center gap-1 whitespace-nowrap">
      <Clock className="w-3 h-3" />
      {(o.recordatorios_generados ?? 0) > 0
        ? `${o.recordatorios_generados} recordatorio${o.recordatorios_generados === 1 ? '' : 's'}${
            o.proximo_recordatorio_en_dias != null ? ` · próximo en ${o.proximo_recordatorio_en_dias} d` : ''
          }`
        : o.proximo_recordatorio_en_dias != null
          ? `Primer recordatorio en ${o.proximo_recordatorio_en_dias} d`
          : 'Sin recordatorios aún'}
    </span>
  );

  if (!currentUser) {
    return (
      <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center space-y-3">
        <Wrench className="w-8 h-8 text-slate-400 mx-auto" />
        <p className="text-sm text-slate-700 font-semibold">Iniciá sesión para ver los equipos en taller.</p>
        <button
          type="button"
          onClick={() => onRequireLogin('Iniciá sesión para ver los equipos en taller.')}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-cpvs-blue text-white text-xs font-bold cursor-pointer"
        >
          <LogIn className="w-4 h-4" /> Iniciar sesión
        </button>
      </div>
    );
  }

  const selectClass =
    'px-3 py-2 min-h-[40px] text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue';

  return (
    <div className="space-y-4">
      {/* Encabezado y resumen del semáforo */}
      <div className="bg-white border border-slate-200 rounded-2xl px-4 py-3 space-y-2.5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-black text-slate-800 flex items-center gap-2">
              <Wrench className="w-5 h-5 text-amber-600" /> Equipos en taller
            </h2>
            <p className="text-[11px] text-slate-500">
              Más antiguos primero. Verde: menos de {recordatorio} días · Ámbar: de {recordatorio} a {limite - 1} · Rojo:
              desde {limite}. Recordatorio cada {recordatorio} días mientras siga en taller.
            </p>
          </div>
          <button
            type="button"
            onClick={cargar}
            aria-label="Actualizar listado"
            className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Resumen del semáforo: tres fichas chicas que también filtran por color */}
          {(['VERDE', 'AMBAR', 'ROJO'] as WorkshopSemaphore[]).map((s) => (
            <button
              key={s}
              type="button"
              onClick={() => setSemaforo(semaforo === s ? '' : s)}
              aria-pressed={semaforo === s}
              title={semaforo === s ? 'Quitar el filtro de color' : 'Filtrar por este color'}
              className={`inline-flex items-center gap-2 rounded-full border pl-2.5 pr-3 py-1.5 min-h-[40px] cursor-pointer transition-all ${SEMAFORO_ESTILO[s].chip} ${
                semaforo === s ? 'ring-2 ring-offset-1 ring-cpvs-blue' : ''
              }`}
            >
              <span className={`w-2 h-2 rounded-full ${SEMAFORO_ESTILO[s].punto}`} aria-hidden="true" />
              <span className="text-[11px] font-bold">{SEMAFORO_ESTILO[s].texto}</span>
              <span className="text-base font-black font-mono leading-none">{conteo[s]}</span>
            </button>
          ))}

          <span className="hidden lg:block h-6 w-px bg-slate-200 mx-1" aria-hidden="true" />

          <input
            type="search"
            aria-label="Buscar por taller"
            value={taller}
            onChange={(e) => setTaller(e.target.value)}
            placeholder="Buscar por taller…"
            className={`${selectClass} flex-1 min-w-[150px] lg:flex-none lg:w-56`}
          />
          <select
            aria-label="Servicio"
            value={servicio}
            onChange={(e) => setServicio(e.target.value ? Number(e.target.value) : '')}
            className={`${selectClass} flex-1 min-w-[150px] lg:flex-none lg:w-56`}
          >
            <option value="">Todos los servicios</option>
            {meta?.depositos.map((d) => (
              <option key={d.id_depositos} value={d.id_depositos}>
                {d.nombre}
              </option>
            ))}
          </select>
        </div>
      </div>

      {error && (
        <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
        </div>
      )}

      {!loading && !error && ordenes.length === 0 && (
        <div className="bg-white border border-slate-200 rounded-2xl p-6 text-center text-sm text-slate-500">
          No hay equipos en taller con estos filtros.
        </div>
      )}

      {/* Celular: tarjetas */}
      <div className="md:hidden space-y-2">
        {ordenes.map((o) => (
          <div
            key={o.id_mantenimiento}
            className={`bg-white border border-slate-200 border-l-4 ${o.semaforo ? SEMAFORO_ESTILO[o.semaforo].borde : ''} rounded-xl p-3 space-y-2`}
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <p className="text-sm font-black text-slate-800 truncate">
                  <CodigoEquipo className="inline-block px-1.5 py-0.5 mr-1.5 rounded-md font-mono font-bold text-[11px] bg-slate-100 text-slate-800" texto={codigo(o)} onClick={onOpenHistory && equipoDe(o) ? () => onOpenHistory(equipoDe(o)!) : undefined} />
                  {o.nombre_articulo}
                </p>
                <p className="text-[11px] text-slate-500 font-mono">Serie {o.numero_serie} · Orden #{o.id_mantenimiento}</p>
                <Reincidente o={o} />
              </div>
              <Semaforo o={o} />
            </div>
            <dl className="grid grid-cols-2 gap-x-3 gap-y-1 text-[11px]">
              <dt className="text-slate-500">Servicio</dt>
              <dd className="text-slate-800 font-semibold truncate">{o.nombre_servicio_propietario || '—'}</dd>
              <dt className="text-slate-500">Ubicación</dt>
              <dd className="text-slate-800 font-semibold truncate">
                {o.nombre_ubicacion_actual || '—'}
                {o.estado_orden === 'REPORTADA' && <span className="block text-[11px] font-normal text-amber-700">Esperando la entrega al taller</span>}
                {o.estado_orden !== 'REPORTADA' && o.nombre_ubicacion_espera && (
                  <span className="block text-[11px] font-normal text-slate-500">Esperó en: {o.nombre_ubicacion_espera}</span>
                )}
              </dd>
              <dt className="text-slate-500">Estado</dt>
              <dd className="text-slate-800">{ESTADO_ORDEN[o.estado_orden] || o.estado_orden}</dd>
              <dt className="text-slate-500">Taller</dt>
              <dd className="text-slate-800 truncate">{o.proveedor_externo || '—'}</dd>
              <dt className="text-slate-500">Contacto</dt>
              <dd className="text-slate-800 truncate">{o.taller_contacto || '—'}</dd>
              {o.motivo_demora && (
                <>
                  <dt className="text-slate-500">Motivo de demora</dt>
                  <dd className="text-slate-800">{o.motivo_demora}</dd>
                </>
              )}
              {o.fecha_reclamo && (
                <>
                  <dt className="text-slate-500">Último reclamo</dt>
                  <dd className="text-slate-800">
                    {formatDate(o.fecha_reclamo)}
                    {o.nota_reclamo ? ` — ${o.nota_reclamo}` : ''}
                  </dd>
                </>
              )}
            </dl>
            <Recordatorio o={o} />
            <Acciones o={o} />
          </div>
        ))}
      </div>

      {/* Escritorio: tabla */}
      {ordenes.length > 0 && (
        <div className="hidden md:block bg-white border border-slate-200 rounded-2xl overflow-hidden">
          <table className="w-full table-fixed text-xs">
            <colgroup>
              <col className="w-[19%]" />
              <col className="w-[9%]" />
              <col className="w-[11%]" />
              <col className="w-[10%]" />
              <col className="w-[7%]" />
              <col className="w-[14%]" />
              <col className="w-[15%]" />
              <col className="w-[15%]" />
            </colgroup>
            <thead className="bg-slate-50 text-slate-600 text-left">
              <tr>
                <th className="px-3 py-2 font-bold">Equipo</th>
                <th className="px-3 py-2 font-bold">Servicio</th>
                <th className="px-3 py-2 font-bold">Ubicación</th>
                <th className="px-3 py-2 font-bold">Taller</th>
                <th className="px-3 py-2 font-bold">Contacto</th>
                <th className="px-3 py-2 font-bold">Días</th>
                <th className="px-3 py-2 font-bold">Demora / reclamo</th>
                <th className="px-3 py-2 font-bold">Acciones</th>
              </tr>
            </thead>
            <tbody>
              {ordenes.map((o) => (
                <tr key={o.id_mantenimiento} className="border-t border-slate-100 align-top">
                  <td className="px-3 py-2">
                    <p className="font-bold text-slate-800">
                      <CodigoEquipo className="inline-block px-1.5 py-0.5 mr-1.5 rounded-md font-mono font-bold text-[11px] bg-slate-100 text-slate-800" texto={codigo(o)} onClick={onOpenHistory && equipoDe(o) ? () => onOpenHistory(equipoDe(o)!) : undefined} />
                  {o.nombre_articulo}
                    </p>
                    <p className="text-[11px] text-slate-500 font-mono">
                      {o.numero_serie} · #{o.id_mantenimiento} · {ESTADO_ORDEN[o.estado_orden] || o.estado_orden}
                    </p>
                    <Reincidente o={o} />
                  </td>
                  <td className="px-3 py-2 text-slate-700 break-words">{o.nombre_servicio_propietario || '—'}</td>
                  <td className="px-3 py-2 text-slate-700 break-words">
                    <span className="font-semibold">{o.nombre_ubicacion_actual || '—'}</span>
                    {o.estado_orden === 'REPORTADA' ? (
                      <span className="block text-[11px] text-amber-700">Esperando la entrega al taller</span>
                    ) : (
                      o.nombre_ubicacion_espera && <span className="block text-[11px] text-slate-500">Esperó en: {o.nombre_ubicacion_espera}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-slate-700 break-words">{o.proveedor_externo || '—'}</td>
                  <td className="px-3 py-2 text-slate-700 break-words">{o.taller_contacto || '—'}</td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      <Semaforo o={o} />
                      <Recordatorio o={o} />
                    </div>
                  </td>
                  <td className="px-3 py-2 text-slate-700 [overflow-wrap:anywhere]">
                    {o.motivo_demora ? (
                      <span className="block line-clamp-3" title={o.motivo_demora}>{o.motivo_demora}</span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                    {o.fecha_reclamo && (
                      <p
                        className="text-[11px] text-slate-500 mt-1 line-clamp-3"
                        title={`Reclamo ${formatDate(o.fecha_reclamo)}${o.nota_reclamo ? `: ${o.nota_reclamo}` : ''}`}
                      >
                        Reclamo {formatDate(o.fecha_reclamo)}
                        {o.nota_reclamo ? `: ${o.nota_reclamo}` : ''}
                      </p>
                    )}
                  </td>
                  <td className="px-3 py-2">
                    <Acciones o={o} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Modal de reclamo */}
      {reclamo && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Registrar reclamo"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4"
        >
          <form
            onSubmit={enviarReclamo}
            className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl shadow-2xl p-5 space-y-3"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="text-sm font-black text-slate-800">Reclamar orden #{reclamo.id_mantenimiento}</h3>
                <p className="text-[11px] text-slate-500">
                  {codigo(reclamo)} · {reclamo.nombre_articulo} · {reclamo.dias_en_taller} días en taller
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReclamo(null)}
                aria-label="Cerrar"
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <label className="block text-xs font-bold text-slate-700">
              Nota del reclamo *
              <textarea
                required
                minLength={3}
                maxLength={255}
                rows={3}
                value={nota}
                onChange={(e) => setNota(e.target.value)}
                placeholder="A quién se reclamó y qué respondió (ej. Llamé a Bioingeniería: esperan el repuesto)"
                className="mt-1 w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue"
              />
            </label>
            {errorReclamo && <p className="text-xs text-rose-700 font-medium">{errorReclamo}</p>}
            <button
              type="submit"
              disabled={guardando || nota.trim().length < 3}
              className="w-full py-2.5 rounded-xl bg-amber-500 text-white text-sm font-bold cursor-pointer disabled:opacity-50"
            >
              {guardando ? 'Guardando...' : 'Registrar reclamo'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
};
