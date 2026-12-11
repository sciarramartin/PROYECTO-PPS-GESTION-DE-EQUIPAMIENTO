import React, { useState, useEffect, useMemo } from 'react';
import { 
  Zap, 
  RotateCcw, 
  Clock, 
  MapPin, 
  Building, 
  ShieldCheck, 
  Search, 
  User, 
  CheckCircle2, 
  AlertTriangle,
  History,
  Activity,
  Calendar
} from 'lucide-react';
import { Movement, Equipment } from '../../types';
import { api } from '../../services/api';
import { ErrorState, DEFAULT_CONNECTION_ERROR } from '../common/ErrorState';
import { CodigoEquipo } from '../equipment/CodigoEquipo';
import { InfoTip } from '../common/InfoTip';

type UsageTone = 'ok' | 'warn' | 'critical';

// El color comunica la urgencia: <12 hs normal, 12-24 hs atención, más de 24 hs crítico.
const USAGE_TONE_STYLES: Record<UsageTone, { chip: string; icon: string }> = {
  ok: { chip: 'text-slate-700 bg-slate-50 border-slate-200', icon: 'text-slate-500' },
  warn: { chip: 'text-amber-800 bg-amber-50 border-amber-200', icon: 'text-amber-600' },
  critical: { chip: 'text-rose-800 bg-rose-50 border-rose-300', icon: 'text-rose-600' },
};

const formatEquipmentCode = (sticker: string | null | undefined): string => {
  if (!sticker) return '—';
  if (sticker.startsWith('R-') || sticker.startsWith('B-') || sticker.startsWith('#')) return sticker;
  return /^\d+$/.test(sticker) ? `#${sticker.padStart(2, '0')}` : sticker;
};

// MNT-22: el historial muestra el tiempo LT8 con el que se certificó cada
// reingreso (queda guardado en las observaciones). Los registros anteriores al
// cambio no lo tienen y se muestran sin minutos, sin reescribir el historial.
const lt8TitleFor = (observaciones: string | null | undefined): string => {
  const match = observaciones?.match(/LT8 \((\d+) min\)/);
  return match ? `Protocolo LT8 conforme (${match[1]} min)` : 'Protocolo LT8 conforme';
};

// MNT-03: "Registró: <usuario>".
const formatRegistro = (nombre: string | null | undefined): string => nombre || '—';

const formatDateTime = (value: string | null | undefined): string => {
  if (!value) return '—';
  const iso = value.includes('T') ? value : value.replace(' ', 'T');
  const date = new Date(iso.endsWith('Z') ? iso : `${iso}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString('es-AR', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit'
  });
};

interface MovementsViewProps {
  onOpenLoanModal: (eq?: Equipment) => void;
  onOpenReturnModal: (eq: Equipment) => void;
  /** MNT-04: reportar falla desde "Equipos en Sala". */
  onOpenFaultModal?: (eq: Equipment) => void;
  equipmentList: Equipment[];
  /** Abre la trazabilidad del equipo al tocar su código. */
  onOpenHistory?: (eq: Equipment) => void;
}

export const MovementsView: React.FC<MovementsViewProps> = ({
  onOpenLoanModal,
  onOpenReturnModal,
  onOpenFaultModal,
  equipmentList,
  onOpenHistory,
}) => {
  const abrirHistorial = onOpenHistory
    ? (idEquipo: number) => {
        const eq = equipmentList.find((e) => e.id_equipo === idEquipo);
        if (eq) onOpenHistory(eq);
      }
    : undefined;
  const [subTab, setSubTab] = useState<'activos' | 'historial'>('activos');
  const [activeMovements, setActiveMovements] = useState<Movement[]>([]);
  const [historyMovements, setHistoryMovements] = useState<Movement[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchFilter, setSearchFilter] = useState<string>('');

  const loadMovements = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [activos, historial] = await Promise.all([
        api.getActiveMovements(),
        api.getMovementHistory()
      ]);
      setActiveMovements(activos);
      setHistoryMovements(historial);
    } catch (e) {
      console.error('Error cargando movimientos:', e);
      setLoadError(DEFAULT_CONNECTION_ERROR);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadMovements();
  }, [equipmentList]);

  // Filtrado reactivo de movimientos activos
  const filteredActive = useMemo(() => {
    if (!searchFilter.trim()) return activeMovements;
    const term = searchFilter.toLowerCase().trim();
    return activeMovements.filter(m => 
      m.numero_sticker?.toLowerCase().includes(term) ||
      m.numero_serie?.toLowerCase().includes(term) ||
      m.nombre_articulo?.toLowerCase().includes(term) ||
      m.nombre_ubicacion_destino?.toLowerCase().includes(term) ||
      m.nombre_ubicacion_origen?.toLowerCase().includes(term)
    );
  }, [activeMovements, searchFilter]);

  // Filtrado reactivo del historial
  const filteredHistory = useMemo(() => {
    if (!searchFilter.trim()) return historyMovements;
    const term = searchFilter.toLowerCase().trim();
    return historyMovements.filter(m => 
      m.numero_sticker?.toLowerCase().includes(term) ||
      m.numero_serie?.toLowerCase().includes(term) ||
      m.nombre_articulo?.toLowerCase().includes(term) ||
      m.nombre_ubicacion_destino?.toLowerCase().includes(term) ||
      m.nombre_usuario_recibe?.toLowerCase().includes(term)
    );
  }, [historyMovements, searchFilter]);

  // Calcular horas de uso en sala
  const getUsage = (fechaSalida: string): { label: string; tone: UsageTone; hours: number } => {
    // La API devuelve fechas como "2026-12-01 12:49:38" (espacio en vez de T)
    // Normalizamos a ISO 8601 para que new Date() lo parseé correctamente
    const iso = fechaSalida.includes('T') ? fechaSalida : fechaSalida.replace(' ', 'T');
    const salida = new Date(iso).getTime();
    if (Number.isNaN(salida)) return { label: 'Fecha inválida', tone: 'ok', hours: 0 };
    const diffMs = Date.now() - salida;
    const diffHs = Math.floor(diffMs / (1000 * 60 * 60));
    const tone: UsageTone = diffHs >= 24 ? 'critical' : diffHs >= 12 ? 'warn' : 'ok';

    if (diffHs < 1) return { label: '< 1 hora de uso', tone, hours: diffHs };
    if (diffHs === 1) return { label: '1 hora de uso', tone, hours: diffHs };
    if (diffHs < 24) return { label: `${diffHs} hs de uso`, tone, hours: diffHs };
    const dias = Math.floor(diffHs / 24);
    const restoHs = diffHs % 24;
    return { label: `${dias}d ${restoHs}hs en sala`, tone, hours: diffHs };
  };

  const renderUsageChip = (mov: Movement, compact = false) => {
    const usage = getUsage(mov.fecha_salida);
    const styles = USAGE_TONE_STYLES[usage.tone];
    return (
      <span
        className={`inline-flex items-center gap-1 font-semibold border whitespace-nowrap ${styles.chip} ${
          compact ? 'px-1.5 py-0.5 rounded text-[11px]' : 'px-2 py-0.5 rounded-md text-[11px]'
        }`}
      >
        {usage.tone === 'critical' ? (
          <AlertTriangle className={`w-3 h-3 shrink-0 ${styles.icon}`} />
        ) : (
          <Clock className={`w-3 h-3 shrink-0 ${styles.icon}`} />
        )}
        <span>{usage.label}</span>
        {usage.tone === 'critical' && <span className="sr-only">(crítico: más de 24 horas)</span>}
      </span>
    );
  };

  // El botón sólido (acción principal) queda reservado a los equipos que pasaron las 24 hs;
  // el resto usa un estilo secundario para que no compitan doce botones idénticos.
  const renderReturnButton = (mov: Movement, mobile = false) => {
    const critical = getUsage(mov.fecha_salida).tone === 'critical';
    return (
      <button
        onClick={() => handleReturnClick(mov)}
        title="Reingreso sanitario con LT8"
        aria-label={`Reingreso del equipo ${formatEquipmentCode(mov.numero_sticker)}`}
        className={`relative inline-flex items-center gap-1.5 rounded-lg font-bold shadow-2xs transition-all active:scale-95 cursor-pointer ${
          mobile ? 'px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs' : 'px-3 py-2 min-h-[36px] text-xs'
        } ${
          critical
            ? 'text-white bg-rose-600 hover:bg-rose-700'
            : 'text-cpvs-blue bg-blue-50 border border-blue-200 hover:bg-cpvs-blue hover:text-white'
        }`}
      >
        <ShieldCheck className={`w-3.5 h-3.5 ${critical ? 'text-white' : ''}`} />
        <span>Reingreso</span>
      <InfoTip texto="Registra que el equipo vuelve de la sala a su servicio base, con el protocolo de desinfección LT8." /></button>
    );
  };

  const renderFaultButton = (mov: Movement, mobile = false) => {
    if (!onOpenFaultModal) return null;
    return (
      <button
        onClick={() => {
          const eq = equipmentList.find((e) => e.id_equipo === mov.id_equipo);
          if (eq) onOpenFaultModal(eq);
        }}
        title="Reportar falla y bloquear el equipo"
        aria-label={`Reportar falla del equipo ${formatEquipmentCode(mov.numero_sticker)}`}
        className={`relative ml-1.5 inline-flex items-center gap-1 font-bold text-rose-700 bg-rose-50 border border-rose-200 hover:bg-rose-600 hover:text-white transition-all active:scale-95 cursor-pointer ${
          mobile ? 'px-3 py-2.5 min-h-[44px] rounded-xl text-xs' : 'px-2.5 py-2 min-h-[36px] rounded-lg text-xs'
        }`}
      >
        <AlertTriangle className="w-3.5 h-3.5" />
        <span>Falla</span>
      <InfoTip texto="Reporta una falla: el equipo queda bloqueado (en mantenimiento) y no se puede prestar hasta que el taller lo cierre." /></button>
    );
  };

  const handleReturnClick = (mov: Movement) => {
    const eq = equipmentList.find(e => e.id_equipo === mov.id_equipo);
    if (eq) {
      onOpenReturnModal(eq);
    }
  };

  return (
    <div className="space-y-4">
      {/* ======================================================== */}
      {/* ENCABEZADO Y SELECTOR DE SOLAPAS                         */}
      {/* ======================================================== */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Activity className="w-5 h-5 text-cpvs-blue" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Control de Traslados a Salas y Devoluciones
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            Equipos actualmente en uso con pacientes y registro de devoluciones con bioseguridad LT8.
          </p>
        </div>

        {/* Botón Principal Destacado */}
        <button
          onClick={() => onOpenLoanModal()}
          className="relative inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-cpvs-blue to-cpvs-cyan hover:from-blue-700 hover:to-teal-600 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer w-full md:w-auto"
        >
          <Zap className="w-4 h-4 text-amber-300" />
          <span>+ Asignar Equipo a Sala</span>
        <InfoTip texto="Lleva un equipo disponible a una habitación o cama y deja registrado quién lo envió. Queda en uso hasta su reingreso." /></button>
      </div>

      {/* Selector de Solapas y Buscador */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="inline-flex rounded-xl bg-slate-200/70 p-1 border border-slate-200 shadow-inner w-full sm:w-auto">
          <button
            onClick={() => setSubTab('activos')}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              subTab === 'activos'
                ? 'bg-white text-cpvs-blue shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <span>Equipos en Sala (Préstamos Activos)</span>
            <span className={`px-2 py-0.2 rounded-full font-mono text-[11px] ${
              subTab === 'activos' ? 'bg-blue-100 text-cpvs-blue' : 'bg-slate-300 text-slate-700'
            }`}>
              {activeMovements.length}
            </span>
          </button>

          <button
            onClick={() => setSubTab('historial')}
            className={`flex-1 sm:flex-initial flex items-center justify-center gap-2 px-3 sm:px-4 py-2 rounded-lg text-xs font-bold transition-all cursor-pointer ${
              subTab === 'historial'
                ? 'bg-white text-cpvs-blue shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>Historial de Devoluciones</span>
          </button>
        </div>

        {/* Buscador de Movimientos */}
        <div className="relative w-full sm:w-64">
          <input
            type="text"
            placeholder={subTab === 'activos' ? 'Buscar por equipo, sala...' : 'Buscar en historial...'}
            value={searchFilter}
            onChange={(e) => setSearchFilter(e.target.value)}
            className="w-full pl-8 pr-3 py-2 text-xs bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue transition-all shadow-2xs"
          />
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
        </div>
      </div>

      {/* ======================================================== */}
      {/* SOLAPA 1: EQUIPOS EN SALA (PRÉSTAMOS ACTIVOS)            */}
      {/* ======================================================== */}
      {subTab === 'activos' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-16 text-center text-xs text-slate-500" role="status">
              Cargando equipos en sala...
            </div>
          ) : loadError ? (
            // Si la carga falló NO se muestra "todos libres": sería información falsa.
            <ErrorState variant="panel" message={loadError} onRetry={loadMovements} />
          ) : filteredActive.length === 0 ? (
            searchFilter.trim() ? (
              <div className="py-16 text-center space-y-2">
                <Search className="w-8 h-8 text-slate-300 mx-auto" />
                <p className="text-sm font-bold text-slate-800">Ningún traslado coincide con tu búsqueda</p>
                <button
                  type="button"
                  onClick={() => setSearchFilter('')}
                  className="text-xs font-bold text-cpvs-blue underline cursor-pointer"
                >
                  Borrar búsqueda
                </button>
              </div>
            ) : (
              <div className="py-16 text-center space-y-2">
                <CheckCircle2 className="w-8 h-8 text-emerald-500 mx-auto" />
                <p className="text-sm font-bold text-slate-800">No hay equipos en sala</p>
                <p className="text-xs text-slate-500">Todos los equipos están en sus depósitos base.</p>
              </div>
            )
          ) : (
            <>
              {/* VISTA DESKTOP: TABLA CON ENCABEZADOS CLAROS (No repite etiquetas) */}
              <div className="hidden lg:block">
                <table className="w-full table-fixed text-left border-collapse text-xs">
                  <colgroup>
                    <col className="w-[24%]" />
                    <col className="w-[17%]" />
                    <col className="w-[15%]" />
                    <col className="w-[14%]" />
                    <col className="w-[10%]" />
                    <col className="w-[20%]" />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
                      <th className="py-3 px-3">Equipo</th>
                      <th className="py-3 px-3">Cama / Habitación asignada</th>
                      <th className="py-3 px-3">Servicio base (origen)</th>
                      <th className="py-3 px-3">Horas de uso en sala</th>
                      <th className="py-3 px-3">Enviado por</th>
                      <th className="py-3 px-3 text-center">Acción</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {filteredActive.map((mov) => (
                      <tr key={mov.id_movimiento} className="hover:bg-slate-50/70 transition-colors align-top">
                        <td className="py-3 px-3">
                          <div className="flex items-start gap-2">
                            <CodigoEquipo className="shrink-0 inline-block px-2 py-0.5 rounded-md font-mono font-bold text-xs bg-slate-900 text-white shadow-2xs" texto={formatEquipmentCode(mov.numero_sticker)} onClick={abrirHistorial ? () => abrirHistorial(mov.id_equipo) : undefined} />
                            <div className="min-w-0">
                              <span className="font-bold text-slate-900 block break-words leading-snug">{mov.nombre_articulo}</span>
                              <span className="font-mono text-[11px] text-slate-500 break-all">SN: {mov.numero_serie}</span>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 font-semibold text-cpvs-blue">
                          <div className="flex items-start gap-1.5">
                            <MapPin className="w-3.5 h-3.5 text-cpvs-cyan shrink-0 mt-0.5" />
                            <span className="break-words leading-snug">{mov.nombre_ubicacion_destino}</span>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-slate-600">
                          <div className="flex items-start gap-1">
                            <Building className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                            <span className="break-words leading-snug">{mov.nombre_ubicacion_origen}</span>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          {renderUsageChip(mov)}
                          {mov.fecha_retorno_estimada && (
                            <span className="block text-[11px] text-slate-500 mt-1">
                              Alerta: {formatDateTime(mov.fecha_retorno_estimada)}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 text-slate-600">
                          <div className="flex items-start gap-1 text-[11px]">
                            <User className="w-3 h-3 text-slate-400 shrink-0 mt-0.5" />
                            <span className="break-words" title="Registró la salida">{formatRegistro(mov.nombre_usuario_envia)}</span>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="grid grid-cols-[96px_60px] justify-center gap-1 [&>button]:w-full [&>button]:justify-center [&>button]:!ml-0 [&>button]:min-h-[40px]">
                            {renderReturnButton(mov)}
                            {renderFaultButton(mov)}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* VISTA MOBILE: LISTA COMPACTA CON BOTÓN A LA DERECHA */}
              <div className="lg:hidden divide-y divide-slate-100 bg-white">
                {filteredActive.map((mov) => (
                  <div 
                    key={mov.id_movimiento}
                    className="p-3 sm:p-3.5 flex flex-col gap-2.5 hover:bg-slate-50/80 transition-colors"
                  >
                    {/* Izquierda: Código + Nombre + Ubicación */}
                    <div className="flex items-center gap-2.5 min-w-0 flex-1">
                      <CodigoEquipo className="inline-flex items-center justify-center px-2 py-1 rounded-lg font-mono font-bold text-xs bg-slate-900 text-white shadow-2xs shrink-0" texto={formatEquipmentCode(mov.numero_sticker)} onClick={abrirHistorial ? () => abrirHistorial(mov.id_equipo) : undefined} />
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-xs font-bold text-slate-900 leading-snug break-words">
                            {mov.nombre_articulo}
                          </h4>
                          {renderUsageChip(mov, true)}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                          <MapPin className="w-3 h-3 text-cpvs-cyan shrink-0" />
                          <span className="min-w-0 break-words">Cama: <strong>{mov.nombre_ubicacion_destino}</strong></span>
                          <span className="text-slate-300">•</span>
                          <span className="min-w-0 break-words text-[11px] text-slate-400">Base: {mov.nombre_ubicacion_origen}</span>
                          {mov.fecha_retorno_estimada && (
                            <span className="w-full text-[11px] text-slate-400">
                              Alerta: {formatDateTime(mov.fecha_retorno_estimada)}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* Derecha: Botón Directo de Reingreso Sanitario */}
                    <div className="grid grid-cols-2 gap-1.5 [&>button]:w-full [&>button]:justify-center [&>button]:!ml-0">
                      {renderReturnButton(mov, true)}
                      {renderFaultButton(mov, true)}
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}

      {/* ======================================================== */}
      {/* SOLAPA 2: HISTORIAL DE DEVOLUCIONES                      */}
      {/* ======================================================== */}
      {subTab === 'historial' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
          {loading ? (
            <div className="py-16 text-center text-xs text-slate-500" role="status">
              Cargando historial de devoluciones...
            </div>
          ) : loadError ? (
            <ErrorState variant="panel" message={loadError} onRetry={loadMovements} />
          ) : filteredHistory.length === 0 ? (
            <div className="py-16 text-center text-slate-500 text-xs">
              {searchFilter.trim()
                ? 'Ninguna devolución coincide con tu búsqueda.'
                : 'No hay registros de devoluciones en el historial.'}
            </div>
          ) : (
            <>
              {/* VISTA MOBILE: TARJETAS HISTORIAL SIN SCROLL HORIZONTAL */}
              <div className="lg:hidden divide-y divide-slate-100 bg-white">
                {filteredHistory.map((mov) => (
                  <div key={mov.id_movimiento} className="p-3.5 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <CodigoEquipo className="px-2.5 py-1 rounded-lg font-mono font-bold text-xs bg-slate-100 text-slate-800 shrink-0" texto={formatEquipmentCode(mov.numero_sticker)} onClick={abrirHistorial ? () => abrirHistorial(mov.id_equipo) : undefined} />
                        <div className="min-w-0">
                          <h4 className="text-xs font-bold text-slate-900 truncate">{mov.nombre_articulo}</h4>
                          <p className="font-mono text-[11px] text-slate-400">SN: {mov.numero_serie}</p>
                        </div>
                      </div>
                      {mov.desinfeccion_realizada ? (
                        <span
                          title={lt8TitleFor(mov.observaciones)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80 whitespace-nowrap shrink-0"
                        >
                          <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                          <span>LT8 Conforme</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 whitespace-nowrap shrink-0">
                          Pendiente
                        </span>
                      )}
                    </div>
                    <div className="text-[11px] text-slate-600 space-y-0.5">
                      <p className="truncate">
                        <span className="text-slate-400">Desde:</span> {mov.nombre_ubicacion_destino}
                      </p>
                      <p className="truncate">
                        <span className="text-slate-400">Devuelto a:</span>{' '}
                        <strong className="text-emerald-700">
                          {mov.nombre_ubicacion_retorno || mov.nombre_ubicacion_origen}
                        </strong>
                      </p>
                      <p className="text-[11px] text-slate-400 font-mono">
                        Devuelto: {formatDateTime(mov.fecha_retorno_real)} · Registró:{' '}
                        {formatRegistro(mov.nombre_usuario_recibe)}
                      </p>
                    </div>
                  </div>
                ))}
              </div>

              {/* Tabla de ancho fijo: las columnas se reparten el espacio y el texto baja de línea, sin scroll horizontal */}
              <div className="hidden lg:block">
              <table className="w-full table-fixed text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 text-slate-500 border-b border-slate-200 font-bold uppercase tracking-wider text-[11px]">
                    <th className="py-3 px-3 text-center w-[11%]">N° / Código</th>
                    <th className="py-3 px-3 w-[20%]">Equipo Biomédico</th>
                    <th className="py-3 px-3 w-[17%]">Habitación de donde volvió</th>
                    <th className="py-3 px-3 w-[16%]">Devuelto a (Servicio Base)</th>
                    <th className="py-3 px-3 w-[11%]">Fecha de Devolución</th>
                    <th className="py-3 px-3 text-center w-[12%]">Protocolo LT8</th>
                    <th className="py-3 px-3 w-[13%]">Recibido por</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredHistory.map((mov) => (
                    <tr key={mov.id_movimiento} className="hover:bg-slate-50/70 transition-colors">
                      <td className="py-3 px-3 text-center">
                        <CodigoEquipo className="inline-block px-1.5 py-0.5 rounded-md font-mono font-bold text-[11px] bg-slate-100 text-slate-800 whitespace-nowrap" texto={formatEquipmentCode(mov.numero_sticker)} onClick={abrirHistorial ? () => abrirHistorial(mov.id_equipo) : undefined} />
                      </td>

                      <td className="py-3 px-3 min-w-0 break-words">
                        <span className="font-semibold text-slate-900 block leading-snug">{mov.nombre_articulo}</span>
                        <span className="font-mono text-[11px] text-slate-400 block break-all">
                          SN: {mov.numero_serie}
                        </span>
                      </td>

                      <td className="py-3 px-3 text-slate-700 min-w-0 break-words">
                        <div className="flex items-start gap-1">
                          <MapPin className="w-3.5 h-3.5 text-blue-500 shrink-0 mt-0.5" />
                          <span className="break-words">{mov.nombre_ubicacion_destino}</span>
                        </div>
                      </td>

                      <td className="py-3 px-3 text-slate-700 font-medium min-w-0 break-words">
                        <div className="flex items-start gap-1">
                          <Building className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                          <span className="break-words">{mov.nombre_ubicacion_retorno || mov.nombre_ubicacion_origen}</span>
                        </div>
                      </td>

                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600 leading-snug">
                        {formatDateTime(mov.fecha_retorno_real)}
                      </td>

                      <td className="py-3 px-3 text-center">
                        {mov.desinfeccion_realizada ? (
                          <span
                            title={lt8TitleFor(mov.observaciones)}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200/80"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                            <span>LT8 Conforme</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 shrink-0">
                            Pendiente
                          </span>
                        )}
                      </td>

                      <td className="py-3 px-3 text-slate-600 break-words leading-snug">
                        <span className="text-slate-400">Registró:</span> {formatRegistro(mov.nombre_usuario_recibe)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
