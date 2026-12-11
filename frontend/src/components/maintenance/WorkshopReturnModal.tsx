import React, { useState, useEffect, useCallback } from 'react';
import { X, PackageCheck, AlertCircle, ShieldAlert, ScanLine, CheckCircle2, XCircle, Camera, MapPin } from 'lucide-react';
import { Equipment, Location, MaintenanceResult, MaintenanceType } from '../../types';
import { api, ApiError } from '../../services/api';
import { SerialScannerOverlay } from '../scanner/SerialScannerOverlay';

const normalizarSerie = (s: string): string => s.replace(/\s+/g, '').toUpperCase();

interface WorkshopReturnModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipment: Equipment | null;
  /** Ubicaciones donde puede quedar el equipo reparado. */
  locationList?: Location[];
  /** Para reconocer si lo escaneado es la etiqueta de otro equipo. */
  equipmentList?: Equipment[];
  /** El usuario puede registrar traslados (ofrece llevar el equipo recibido a una sala). */
  puedeTrasladar?: boolean;
  /** irATraslado: abrir el formulario de traslado con este equipo ya elegido. */
  onSuccess: (message: string, resultado: MaintenanceResult, opciones?: { irATraslado: boolean }) => void;
  isAuthenticated: boolean;
  /** Solo ADMIN puede usar la excepción por serie ilegible. */
  isAdmin: boolean;
  onRequireLogin: (reason: string, sessionExpired?: boolean) => void;
  suspendEscape?: boolean;
}

const formatEquipmentCode = (sticker: string | null | undefined): string => {
  if (!sticker) return '—';
  if (sticker.startsWith('R-') || sticker.startsWith('B-') || sticker.startsWith('#')) return sticker;
  return /^\d+$/.test(sticker) ? `#${sticker.padStart(2, '0')}` : sticker;
};

/**
 * MNT-06 (#32): recepción de un equipo que vuelve del taller. La serie se
 * escribe o se lee con el lector (que actúa como teclado); nunca se autocompleta.
 * No pide el tilde LT8: con resultado REPARADO el equipo queda DISPONIBLE.
 */
export const WorkshopReturnModal: React.FC<WorkshopReturnModalProps> = ({
  isOpen,
  onClose,
  equipment,
  locationList = [],
  equipmentList = [],
  puedeTrasladar = false,
  onSuccess,
  isAuthenticated,
  isAdmin,
  onRequireLogin,
  suspendEscape = false,
}) => {
  const [serie, setSerie] = useState('');
  const [escaneando, setEscaneando] = useState(false);
  // Qué se leyó con la cámara (para avisar al instante si corresponde al equipo de la orden)
  const [lectura, setLectura] = useState<{ tipo: 'serie' | 'etiqueta_propia' | 'etiqueta_otra' | 'desconocido'; texto: string; otro?: string } | null>(null);
  const [destinoId, setDestinoId] = useState<number | ''>('');
  // Equipo confirmado con la etiqueta QR (alcanza, no hace falta la serie)
  const [verificadoEtiqueta, setVerificadoEtiqueta] = useState<string | null>(null);
  const [despues, setDespues] = useState<'traslado' | 'dejar'>('dejar');
  const [resultado, setResultado] = useState<MaintenanceResult>('REPARADO');
  const [observaciones, setObservaciones] = useState('');
  // MNT-11: tipo de mantenimiento realizado y fecha del service
  // '' = el tipo con el que se abrió la orden (correctivo por falla, preventivo programado)
  const [tipoMant, setTipoMant] = useState<'' | MaintenanceType>('');
  const hoy = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const [fechaService, setFechaService] = useState(hoy);
  const [ilegible, setIlegible] = useState(false);
  const [motivoIlegible, setMotivoIlegible] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [discrepancia, setDiscrepancia] = useState<{ esperada: string; ingresada: string } | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSerie('');
      setEscaneando(false);
      setLectura(null);
      setVerificadoEtiqueta(null);
      setDespues(puedeTrasladar ? 'traslado' : 'dejar');
      setDestinoId('');
      setResultado('REPARADO');
      setObservaciones('');
      setTipoMant('');
      setFechaService(hoy);
      setIlegible(false);
      setMotivoIlegible('');
      setError(null);
      setDiscrepancia(null);
    }
  }, [isOpen, equipment]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || !isOpen || suspendEscape) return;
      if (discrepancia) setDiscrepancia(null);
      else onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose, suspendEscape, discrepancia]);

  // La etiqueta QR pegada al equipo trae su código de etiqueta, no la serie de la placa del fabricante.
  // Se distingue qué se leyó para no marcar "no coincide" cuando es la etiqueta del propio equipo.
  const alLeerSerie = useCallback(
    (texto: string) => {
      setEscaneando(false);
      if (!equipment) return;
      const n = normalizarSerie(texto);
      const coincideCon = (e: Equipment, incluyeSerie: boolean): boolean =>
        [e.codigo_qr, e.numero_sticker, formatEquipmentCode(e.numero_sticker), incluyeSerie ? e.numero_serie : null].some((x) => {
          const v = x ? normalizarSerie(String(x)) : '';
          return v !== '' && v !== '—' && (n === v || (v.length >= 3 && n.includes(v)));
        });
      if (n === normalizarSerie(equipment.numero_serie)) {
        setSerie(texto);
        setVerificadoEtiqueta(null);
        setLectura({ tipo: 'serie', texto });
      } else if (coincideCon(equipment, false)) {
        setVerificadoEtiqueta(texto);
        setLectura(null);
      } else {
        const otro = equipmentList.find((e) => e.id_equipo !== equipment.id_equipo && coincideCon(e, true));
        if (otro) {
          setVerificadoEtiqueta(null);
          setLectura({ tipo: 'etiqueta_otra', texto, otro: `${formatEquipmentCode(otro.numero_sticker)} · ${otro.nombre_articulo}` });
        } else {
          // No se reconoce: se completa el campo para que se vea y el servidor haga la verificación final.
          setSerie(texto);
          setVerificadoEtiqueta(null);
          setLectura({ tipo: 'desconocido', texto });
        }
      }
    },
    [equipment, equipmentList]
  );

  if (!isOpen || !equipment) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      const reason = 'Para recibir el equipo tenés que iniciar sesión con tu usuario. Lo que cargaste se mantiene.';
      setError(reason);
      onRequireLogin(reason);
      return;
    }
    if (!equipment.orden_activa_id) return setError('El equipo no tiene una orden de taller abierta.');
    if (ilegible) {
      if (!motivoIlegible.trim()) return setError('Indicá por qué no se puede verificar la serie.');
    } else if (!serie.trim() && !verificadoEtiqueta) {
      return setError('Escaneá la etiqueta QR del equipo o ingresá su número de serie.');
    }

    try {
      setLoading(true);
      setError(null);
      await api.receiveMaintenance(equipment.orden_activa_id, {
        // La serie escrita manda; si no hay, alcanza con la etiqueta QR (el servidor la valida).
        numero_serie_verificado: ilegible ? undefined : serie.trim() || undefined,
        ...(!ilegible && !serie.trim() && verificadoEtiqueta ? { codigo_etiqueta: verificadoEtiqueta } : {}),
        resultado,
        ...(tipoMant ? { tipo_mantenimiento: tipoMant } : {}),
        fecha_service: fechaService || undefined,
        ...(resultado === 'REPARADO' && despues === 'traslado' ? { mantener_ubicacion: true } : {}),
        ...(resultado === 'REPARADO' && despues === 'dejar' && destinoId ? { ubicacion_destino_id: Number(destinoId) } : {}),
        observaciones: observaciones.trim() || null,
        ...(ilegible ? { serie_ilegible: true, motivo_excepcion_serie: motivoIlegible.trim() } : {}),
      });
      const code = formatEquipmentCode(equipment.numero_sticker);
      onSuccess(
        resultado === 'REPARADO'
          ? despues === 'traslado'
            ? `${equipment.nombre_articulo} (${code}) recibido del taller. Elegí a dónde se lo lleva.`
            : `${equipment.nombre_articulo} (${code}) recibido del taller y DISPONIBLE${
                destinoId ? ` en ${locationList.find((l) => l.id_ubicacion === destinoId)?.nombre ?? 'la ubicación elegida'}` : ' en su servicio'
              }.`
          : `${equipment.nombre_articulo} (${code}) recibido como IRREPARABLE: queda fuera de servicio hasta la baja patrimonial.`,
        resultado,
        { irATraslado: resultado === 'REPARADO' && despues === 'traslado' }
      );
      onClose();
    } catch (err: any) {
      const apiErr = err as ApiError;
      if (apiErr?.status === 401) {
        const reason = 'Tu sesión venció. Iniciá sesión de nuevo para recibir el equipo; lo que cargaste se mantiene.';
        setError(reason);
        onRequireLogin(reason, true);
        return;
      }
      if (apiErr?.code === 'SERIAL_MISMATCH') {
        setDiscrepancia({
          esperada: apiErr.details?.serie_esperada ?? equipment.numero_serie,
          ingresada: apiErr.details?.serie_ingresada ?? serie.trim(),
        });
        return;
      }
      setError(err.message || 'No se pudo registrar la recepción.');
    } finally {
      setLoading(false);
    }
  };

  const inputCls =
    'w-full px-3 py-2.5 min-h-[44px] text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Recibir de taller"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-slate-900/50 backdrop-blur-xs animate-in fade-in duration-150"
    >
      {discrepancia && (
        <div
          role="alertdialog"
          aria-modal="true"
          aria-label="El número de serie no coincide"
          className="fixed inset-0 z-[60] bg-rose-700 text-white flex flex-col items-center justify-center p-6 text-center gap-4"
        >
          <ShieldAlert className="w-16 h-16" />
          <h2 className="text-2xl font-black tracking-tight">El número de serie NO coincide</h2>
          <p className="text-sm max-w-md text-rose-100">
            Este no es el equipo que se envió al taller. La recepción quedó bloqueada y el intento se registró
            como inconsistencia patrimonial en la orden #{equipment.orden_activa_id}.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full max-w-md">
            <div className="bg-white/10 rounded-xl p-3 border border-white/20">
              <span className="text-[11px] uppercase font-bold text-rose-100 block">Esperada</span>
              <span className="font-mono text-lg font-black break-all">{discrepancia.esperada}</span>
            </div>
            <div className="bg-white/10 rounded-xl p-3 border border-white/20">
              <span className="text-[11px] uppercase font-bold text-rose-100 block">Ingresada</span>
              <span className="font-mono text-lg font-black break-all">{discrepancia.ingresada}</span>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setDiscrepancia(null);
              setSerie('');
            }}
            className="mt-2 px-6 py-3 min-h-[48px] rounded-xl bg-white text-rose-700 font-black text-sm cursor-pointer"
          >
            Volver a verificar
          </button>
        </div>
      )}

      <div
        className="bg-white rounded-t-2xl sm:rounded-2xl shadow-2xl border border-slate-200/80 max-w-lg w-full overflow-hidden flex flex-col max-h-[94vh]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="bg-gradient-to-r from-teal-700 via-teal-600 to-emerald-600 p-4 sm:p-5 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20">
              <PackageCheck className="w-5 h-5 text-teal-100" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-teal-100">
                Orden #{equipment.orden_activa_id ?? '—'}
              </span>
              <h2 className="text-base sm:text-lg font-black tracking-tight leading-tight">Recibir de taller</h2>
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

          <div className="p-3 bg-slate-50 border border-slate-200/80 rounded-xl flex items-center gap-2">
            <span className="px-2.5 py-0.5 rounded font-mono font-bold text-xs bg-slate-800 text-white">
              {formatEquipmentCode(equipment.numero_sticker)}
            </span>
            <span className="font-bold text-slate-900 text-xs sm:text-sm truncate">{equipment.nombre_articulo}</span>
          </div>

          {equipment.orden_activa_inconsistencia ? (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>Esta orden ya tuvo un intento de recepción con otra serie. Verificá la placa con cuidado.</span>
            </div>
          ) : null}

          {!ilegible && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                <ScanLine className="w-3.5 h-3.5" /> Verificá que es el equipo
              </span>

              {verificadoEtiqueta ? (
                <div role="status" className="p-3 rounded-xl border border-emerald-300 bg-emerald-50 text-emerald-900 flex items-start gap-2">
                  <CheckCircle2 className="w-5 h-5 shrink-0 text-emerald-600" />
                  <div className="text-xs flex-1">
                    <p className="font-black">Equipo verificado con la etiqueta QR</p>
                    <p>Es el equipo que se envió al taller. Ya podés confirmar la recepción; no hace falta la serie.</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setEscaneando(true)}
                    className="text-[11px] font-bold text-emerald-800 underline cursor-pointer shrink-0"
                  >
                    Escanear de nuevo
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setEscaneando(true)}
                  className="w-full flex items-center justify-center gap-2 px-4 py-3 min-h-[52px] rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-sm font-bold cursor-pointer"
                >
                  <Camera className="w-5 h-5" /> Escanear la etiqueta QR del equipo
                </button>
              )}

              {lectura && (
                <div
                  role={lectura.tipo === 'serie' ? 'status' : 'alert'}
                  className={`text-[11px] font-bold flex items-start gap-1.5 rounded-lg p-2 border ${
                    lectura.tipo === 'serie' ? 'text-emerald-800 bg-emerald-50 border-emerald-200' : 'text-rose-800 bg-rose-50 border-rose-200'
                  }`}
                >
                  {lectura.tipo === 'serie' ? <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5" /> : <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />}
                  <span>
                    {lectura.tipo === 'serie' && 'Leída con la cámara: coincide con la serie del equipo de la orden.'}
                    {lectura.tipo === 'etiqueta_otra' &&
                      `Esa es la etiqueta de OTRO equipo (${lectura.otro}). Revisá que sea el equipo que volvió del taller.`}
                    {lectura.tipo === 'desconocido' &&
                      `Leído: «${lectura.texto}». No es la etiqueta ni la serie de este equipo. Revisá que sea el correcto.`}
                  </span>
                </div>
              )}

              <div className="space-y-1">
                <label htmlFor="recibir-serie" className="text-[11px] font-semibold text-slate-500 block">
                  O escribí la serie de la placa {verificadoEtiqueta && <span className="font-normal">(opcional)</span>}
                </label>
                <div className="relative">
                  <input
                    id="recibir-serie"
                    value={serie}
                    onChange={(e) => {
                      setSerie(e.target.value);
                      setLectura(null);
                    }}
                    autoComplete="off"
                    autoCorrect="off"
                    spellCheck={false}
                    maxLength={50}
                    placeholder="Número de serie"
                    className={`${inputCls} font-mono pr-14`}
                  />
                  <button
                    type="button"
                    onClick={() => setEscaneando(true)}
                    title="Escanear con la cámara"
                    aria-label="Escanear con la cámara"
                    className="absolute right-1.5 top-1/2 -translate-y-1/2 w-10 h-10 flex items-center justify-center rounded-lg bg-slate-100 text-slate-600 hover:bg-slate-200 cursor-pointer"
                  >
                    <Camera className="w-5 h-5" />
                  </button>
                </div>
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Resultado">
            {(['REPARADO', 'IRREPARABLE'] as MaintenanceResult[]).map((r) => (
              <button
                key={r}
                type="button"
                role="radio"
                aria-checked={resultado === r}
                onClick={() => setResultado(r)}
                className={`px-3 py-3 min-h-[52px] rounded-xl border text-xs font-bold flex items-center justify-center gap-2 cursor-pointer transition-colors ${
                  resultado === r
                    ? r === 'REPARADO'
                      ? 'bg-emerald-50 border-emerald-500 ring-2 ring-emerald-500/20 text-emerald-900'
                      : 'bg-rose-50 border-rose-500 ring-2 ring-rose-500/20 text-rose-900'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
              >
                {r === 'REPARADO' ? <CheckCircle2 className="w-4 h-4" /> : <XCircle className="w-4 h-4" />}
                {r === 'REPARADO' ? 'Reparado' : 'Irreparable'}
              </button>
            ))}
          </div>
          {resultado === 'IRREPARABLE' && (
            <p className="text-[11px] text-rose-700">
              El equipo no vuelve a disponible. Queda fuera de servicio para tramitar la baja patrimonial.
            </p>
          )}

          {resultado === 'REPARADO' && (
            <div className="space-y-2">
              <span className="text-[11px] font-bold text-slate-700 flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5" /> ¿Qué hacés con el equipo ahora?
              </span>
              <div className="space-y-1.5" role="radiogroup" aria-label="Qué hacer con el equipo recibido">
                {puedeTrasladar && (
                  <button
                    type="button"
                    role="radio"
                    aria-checked={despues === 'traslado'}
                    onClick={() => setDespues('traslado')}
                    className={`w-full text-left p-2.5 rounded-xl border cursor-pointer ${
                      despues === 'traslado' ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-500/20' : 'border-slate-200 bg-white'
                    }`}
                  >
                    <span className="block text-xs font-bold text-slate-800">Llevarlo ahora a una sala o cama</span>
                    <span className="block text-[11px] text-slate-500">
                      Se abre el formulario de traslado: sale del taller y queda en el historial de traslados.
                    </span>
                  </button>
                )}
                <button
                  type="button"
                  role="radio"
                  aria-checked={despues === 'dejar'}
                  onClick={() => setDespues('dejar')}
                  className={`w-full text-left p-2.5 rounded-xl border cursor-pointer ${
                    despues === 'dejar' ? 'border-teal-600 bg-teal-50 ring-2 ring-teal-500/20' : 'border-slate-200 bg-white'
                  }`}
                >
                  <span className="block text-xs font-bold text-slate-800">Dejarlo en un lugar por ahora</span>
                  <span className="block text-[11px] text-slate-500">Queda disponible ahí hasta que lo asignes a una sala o paciente.</span>
                </button>
              </div>
              {despues === 'dejar' && (
                <select
                  id="recibir-destino"
                  aria-label="Lugar donde queda el equipo"
                  value={destinoId}
                  onChange={(e) => setDestinoId(e.target.value ? Number(e.target.value) : '')}
                  className={`${inputCls} cursor-pointer`}
                >
                  <option value="">En su servicio base ({equipment.nombre_servicio_propietario})</option>
                  {locationList
                    .filter((l) => l.activo)
                    .sort((a, b) => a.nombre.localeCompare(b.nombre))
                    .map((l) => (
                      <option key={l.id_ubicacion} value={l.id_ubicacion}>
                        {l.nombre}
                      </option>
                    ))}
                </select>
              )}
            </div>
          )}

          {resultado === 'REPARADO' && (
            <div className="grid grid-cols-2 gap-2">
              <label className="text-[11px] font-bold text-slate-700 block">
                Tipo de mantenimiento
                <select
                  value={tipoMant}
                  onChange={(e) => setTipoMant(e.target.value as '' | MaintenanceType)}
                  className="mt-1 w-full px-3 py-2 min-h-[40px] text-sm bg-white border border-slate-200 rounded-xl"
                >
                  <option value="">Según la orden</option>
                  <option value="CORRECTIVO">Correctivo</option>
                  <option value="PREVENTIVO">Preventivo</option>
                </select>
              </label>
              <label className="text-[11px] font-bold text-slate-700 block">
                Fecha del service
                <input
                  type="date"
                  value={fechaService}
                  max={hoy}
                  onChange={(e) => setFechaService(e.target.value)}
                  className="mt-1 w-full px-3 py-2 min-h-[40px] text-sm bg-white border border-slate-200 rounded-xl"
                />
              </label>
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="recibir-obs" className="text-[11px] font-bold text-slate-700 block">
              Observaciones <span className="font-normal text-slate-400">(opcional)</span>
            </label>
            <textarea
              id="recibir-obs"
              value={observaciones}
              onChange={(e) => setObservaciones(e.target.value)}
              rows={2}
              maxLength={500}
              className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-teal-500/30 focus:border-teal-600"
            />
          </div>

          {isAdmin && (
            <div className="p-3 border border-amber-200 bg-amber-50/60 rounded-xl space-y-2">
              <label className="flex items-start gap-2 text-xs text-amber-900 cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={ilegible}
                  onChange={(e) => setIlegible(e.target.checked)}
                  className="mt-0.5 w-4 h-4 rounded border-slate-300 cursor-pointer"
                />
                <span>
                  <strong>Excepción ADMIN:</strong> la serie es ilegible o el equipo no tiene número. Queda registrado
                  con tu usuario y el motivo.
                </span>
              </label>
              {ilegible && (
                <input
                  aria-label="Motivo de la excepción de serie"
                  value={motivoIlegible}
                  onChange={(e) => setMotivoIlegible(e.target.value)}
                  maxLength={255}
                  placeholder="Ej.: sin número, N.G. NET 003"
                  className={inputCls}
                />
              )}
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
              className="flex-1 px-4 py-2.5 min-h-[48px] text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 disabled:opacity-60 rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <PackageCheck className="w-4 h-4" />
              {loading ? 'Verificando…' : 'Confirmar recepción'}
            </button>
          </div>
        </form>
      </div>
      <SerialScannerOverlay isOpen={escaneando} onClose={() => setEscaneando(false)} onDetected={alLeerSerie} />
    </div>
  );
};
