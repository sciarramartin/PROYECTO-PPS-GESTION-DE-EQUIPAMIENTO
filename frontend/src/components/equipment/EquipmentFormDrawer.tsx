import React, { useState, useEffect } from 'react';
import { useEscapeKey } from '../common/useEscapeKey';
import {
  X,
  Save,
  QrCode,
  AlertCircle,
  ShieldCheck,
  Archive,
  Trash2,
  RotateCcw,
  Building2,
} from 'lucide-react';
import { api } from '../../services/api';
import { Equipment, EquipmentMeta, EstadoOperativo, MaintenanceType, MantenimientoTipo } from '../../types';
import { EquipmentHistoryTimeline } from './EquipmentHistoryTimeline';

interface EquipmentFormDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  equipment: Equipment | null;
  onSuccess: (message: string) => void;
  /**
   * MNT-07 (#33): el estado no se edita en la ficha. Abre el flujo que lo
   * gobierna: la orden de mantenimiento (derivar o recibir) o los traslados.
   */
  onOpenFlow?: (equipment: Equipment, flow: EquipmentFlow) => void;
}

export type EquipmentFlow = 'DERIVAR' | 'RECIBIR' | 'TRASLADOS';

const ESTADO_ETIQUETA: Record<EstadoOperativo, { texto: string; clase: string }> = {
  DISPONIBLE: { texto: 'Disponible', clase: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  EN_USO: { texto: 'En Paciente', clase: 'bg-blue-50 text-blue-700 border-blue-200' },
  PENDIENTE_TALLER: { texto: 'Esperando taller', clase: 'bg-orange-50 text-orange-800 border-orange-200' },
  EN_MANTENIMIENTO: { texto: 'En Taller', clase: 'bg-amber-50 text-amber-800 border-amber-200' },
  DE_BAJA: { texto: 'De Baja', clase: 'bg-slate-100 text-slate-600 border-slate-300' },
};

export const EquipmentFormDrawer: React.FC<EquipmentFormDrawerProps> = ({
  isOpen,
  onClose,
  equipment,
  onSuccess,
  onOpenFlow,
}) => {
  const [meta, setMeta] = useState<EquipmentMeta | null>(null);
  const [articuloId, setArticuloId] = useState<number>(1001);
  const [numeroSerie, setNumeroSerie] = useState('');
  const [numeroSticker, setNumeroSticker] = useState('');
  const [codigoQr, setCodigoQr] = useState('');
  const [qrManuallyEdited, setQrManuallyEdited] = useState(false);
  const [depositoId, setDepositoId] = useState<number>(1);
  const [habilitadoMinisterio, setHabilitadoMinisterio] = useState(true);
  const [esPropio, setEsPropio] = useState(true);
  const [propietarioTercero, setPropietarioTercero] = useState('');
  const [cuitTercero, setCuitTercero] = useState('');

  // MNT-11: fechas de service (carga manual del historial previo)
  const [ultimoService, setUltimoService] = useState('');
  const [proximoService, setProximoService] = useState('');
  const [tipoUltimo, setTipoUltimo] = useState<'' | MaintenanceType>('');
  const [frecuencia, setFrecuencia] = useState('');
  // Ficha técnica (formulario del Ministerio)
  const [marca, setMarca] = useState('');
  const [modelo, setModelo] = useState('');
  const [denominacion, setDenominacion] = useState('');
  const [mantenimientoTipo, setMantenimientoTipo] = useState<'' | MantenimientoTipo>('');
  const [observaciones, setObservaciones] = useState('');
  const [saving, setSaving] = useState(false);
  // MNT-09: pestañas Ficha / Historial al editar
  const [vista, setVista] = useState<'FICHA' | 'HISTORIAL'>('FICHA');
  const [error, setError] = useState<string | null>(null);

  // Estado para Baja Patrimonial / Eliminación segura
  const [showDangerZone, setShowDangerZone] = useState(false);
  const [motivoBaja, setMotivoBaja] = useState('');
  const [confirmHardDelete, setConfirmHardDelete] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setVista('FICHA');
    setShowDangerZone(false);
    setConfirmHardDelete(false);
    setMotivoBaja('');

    api
      .getEquipmentMeta()
      .then((m) => {
        setMeta(m);
        if (!equipment && m.articulos.length > 0 && !articuloId) {
          setArticuloId(m.articulos[0].articulo);
        }
        if (!equipment && m.depositos.length > 0 && !depositoId) {
          setDepositoId(m.depositos[0].id_depositos);
        }
      })
      .catch((err) => setError(err.message));

    if (equipment) {
      setArticuloId(equipment.articulo_id);
      setNumeroSerie(equipment.numero_serie);
      setNumeroSticker(equipment.numero_sticker || '');
      setCodigoQr(equipment.codigo_qr);
      setQrManuallyEdited(true);
      setDepositoId(equipment.deposito_propietario_id);
      setUltimoService(equipment.ultimo_service_fecha?.slice(0, 10) || '');
      setProximoService(equipment.proximo_service_fecha?.slice(0, 10) || '');
      setTipoUltimo(equipment.tipo_ultimo_mantenimiento || '');
      setFrecuencia(equipment.frecuencia_service_dias ? String(equipment.frecuencia_service_dias) : '');
      setMarca(equipment.marca || '');
      setModelo(equipment.modelo || '');
      setDenominacion(equipment.denominacion_oficial || '');
      setMantenimientoTipo(equipment.mantenimiento_tipo || '');
      setObservaciones(equipment.observaciones || '');
      setHabilitadoMinisterio(Boolean(equipment.habilitado_ministerio));
      setEsPropio(Boolean(equipment.es_propio));
      setPropietarioTercero(equipment.propietario_tercero || '');
      setCuitTercero(equipment.cuit_tercero || '');
    } else {
      setArticuloId(1001);
      setNumeroSerie('');
      setNumeroSticker('');
      setCodigoQr('');
      setQrManuallyEdited(false);
      setDepositoId(1);
      setUltimoService('');
      setProximoService('');
      setTipoUltimo('');
      setFrecuencia('');
      setMarca('');
      setModelo('');
      setDenominacion('');
      setMantenimientoTipo('');
      setObservaciones('');
      setHabilitadoMinisterio(true);
      setEsPropio(true);
      setPropietarioTercero('');
      setCuitTercero('');
    }
  }, [isOpen, equipment]);

  // Autogenerar QR sugerido cuando el usuario escribe sticker o serie en un alta nueva
  useEffect(() => {
    if (equipment || qrManuallyEdited) return;
    const base = (numeroSticker || numeroSerie).trim().replace(/[^A-Za-z0-9-]/g, '').toUpperCase();
    if (base) {
      setCodigoQr(`QR-${base}-CPVS`);
    } else {
      setCodigoQr('');
    }
  }, [numeroSticker, numeroSerie, equipment, qrManuallyEdited]);

  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        articulo_id: Number(articuloId),
        numero_serie: numeroSerie.trim(),
        numero_sticker: numeroSticker.trim() || null,
        codigo_qr: codigoQr.trim() || undefined,
        deposito_propietario_id: Number(depositoId),
        // MNT-07: el estado operativo no viaja; lo cambian sus flujos.
        // MNT-11: con frecuencia el próximo service lo calcula el backend.
        ultimo_service_fecha: ultimoService || null,
        tipo_ultimo_mantenimiento: tipoUltimo || null,
        frecuencia_service_dias: frecuencia ? Number(frecuencia) : null,
        marca: marca.trim() || null,
        modelo: modelo.trim() || null,
        denominacion_oficial: denominacion.trim() || null,
        mantenimiento_tipo: mantenimientoTipo || null,
        observaciones: observaciones.trim() || null,
        ...(frecuencia ? {} : { proximo_service_fecha: proximoService || null }),
        habilitado_ministerio: habilitadoMinisterio,
        es_propio: esPropio,
        propietario_tercero: !esPropio ? propietarioTercero.trim() || null : null,
        cuit_tercero: !esPropio ? cuitTercero.trim() || null : null,
      };

      const res = equipment
        ? await api.updateEquipment(equipment.id_equipo, payload)
        : await api.createEquipment(payload);

      onSuccess(res.message);
      onClose();
    } catch (err: any) {
      setError(err.message || 'No se pudo guardar el equipo.');
    } finally {
      setSaving(false);
    }
  };

  const handleSoftDelete = async () => {
    if (!equipment) return;
    setError(null);
    setSaving(true);
    try {
      const res = await api.softDeleteEquipment(equipment.id_equipo, motivoBaja);
      onSuccess(res.message);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleRestore = async () => {
    if (!equipment) return;
    setError(null);
    setSaving(true);
    try {
      const res = await api.restoreEquipment(equipment.id_equipo);
      onSuccess(res.message);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const handleHardDelete = async () => {
    if (!equipment) return;
    setError(null);
    setSaving(true);
    try {
      const res = await api.hardDeleteEquipment(equipment.id_equipo);
      onSuccess(res.message);
      onClose();
    } catch (err: any) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div role="dialog" aria-modal="true" aria-label={equipment ? 'Editar ficha del equipo' : 'Nuevo equipo'} className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs">
      <div className="bg-white w-full max-w-lg h-full shadow-2xl flex flex-col overflow-hidden animate-in slide-in-from-right duration-200">
        {/* Header */}
        <div className="bg-gradient-to-r from-cpvs-blue to-blue-700 px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm sm:text-base font-bold tracking-tight">
              {equipment ? `Editar Equipo (${equipment.numero_serie})` : 'Alta de Equipo Biomédico'}
            </h3>
            <p className="text-[11px] text-blue-100">
              {equipment
                ? 'Actualización de ficha patrimonial y trazabilidad'
                : 'Identificación dual (Sticker + QR) y asignación de servicio base'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {equipment && (
          <div className="flex border-b border-slate-200 shrink-0" role="tablist" aria-label="Secciones del equipo">
            {(['FICHA', 'HISTORIAL'] as const).map((v) => (
              <button
                key={v}
                type="button"
                role="tab"
                aria-selected={vista === v}
                onClick={() => setVista(v)}
                className={`flex-1 py-2.5 text-xs font-bold cursor-pointer border-b-2 ${
                  vista === v ? 'border-cpvs-blue text-cpvs-blue' : 'border-transparent text-slate-500 hover:text-slate-700'
                }`}
              >
                {v === 'FICHA' ? 'Ficha' : 'Historial'}
              </button>
            ))}
          </div>
        )}

        {equipment && vista === 'HISTORIAL' && (
          <div className="flex-1 overflow-y-auto p-5">
            <EquipmentHistoryTimeline idEquipo={equipment.id_equipo} />
          </div>
        )}

        {/* Body scrollable */}
        <div className={`flex-1 overflow-y-auto p-5 space-y-5 ${equipment && vista === 'HISTORIAL' ? 'hidden' : ''}`}>
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span className="font-medium">{error}</span>
            </div>
          )}

          <form id="equipment-form" onSubmit={handleSubmit} className="space-y-4">
            {/* Modelo / Artículo */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Modelo / Artículo Electromédico *</label>
              <select
                value={articuloId}
                onChange={(e) => setArticuloId(Number(e.target.value))}
                required
                className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue"
              >
                {meta?.articulos.map((a) => (
                  <option key={a.articulo} value={a.articulo}>
                    {a.nombre}
                  </option>
                ))}
              </select>
            </div>

            {/* Serie y Sticker */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">N° de Serie de Fábrica *</label>
                <input
                  type="text"
                  required
                  placeholder="Ej. LX-2026-043"
                  value={numeroSerie}
                  onChange={(e) => setNumeroSerie(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">N° Sticker Visible</label>
                <input
                  type="text"
                  placeholder="Ej. 43 o R-23"
                  value={numeroSticker}
                  onChange={(e) => setNumeroSticker(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue"
                />
              </div>
            </div>

            {/* Código QR Autogenerado */}
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Código QR (autogenerado, editable)
              </label>
              <div className="relative">
                <QrCode className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  type="text"
                  required
                  placeholder="QR-..."
                  value={codigoQr}
                  onChange={(e) => {
                    setQrManuallyEdited(true);
                    setCodigoQr(e.target.value);
                  }}
                  className="w-full pl-9 pr-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue"
                />
              </div>
            </div>

            {/* Servicio Base Propietario y Estado */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Servicio Propietario Base *</label>
                <select
                  value={depositoId}
                  onChange={(e) => setDepositoId(Number(e.target.value))}
                  required
                  className="w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue"
                >
                  {meta?.depositos.map((d) => (
                    <option key={d.id_depositos} value={d.id_depositos}>
                      {d.nombre}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <span className="block text-xs font-bold text-slate-700 mb-1">Estado Operativo</span>
                {(() => {
                  const estado: EstadoOperativo = equipment?.estado_operativo ?? 'DISPONIBLE';
                  const etiqueta = ESTADO_ETIQUETA[estado];
                  return (
                    <span
                      data-testid="estado-operativo-solo-lectura"
                      className={`inline-flex items-center w-full px-3 py-2 text-xs font-bold border rounded-xl ${etiqueta.clase}`}
                    >
                      {etiqueta.texto}
                    </span>
                  );
                })()}
              </div>
            </div>

            {/* MNT-07: el estado solo cambia por su flujo; se muestra la orden o el traslado vigente */}
            {(() => {
              const estado: EstadoOperativo = equipment?.estado_operativo ?? 'DISPONIBLE';
              const orden = equipment?.orden_activa_id;
              const ordenEstado = equipment?.orden_activa_estado;
              let texto: string;
              let accion: { flow: EquipmentFlow; label: string } | null = null;
              if (!equipment) {
                texto = 'Todo equipo nuevo se da de alta Disponible. Después cambia de estado con un traslado o un reporte de falla.';
              } else if ((estado === 'EN_MANTENIMIENTO' || estado === 'PENDIENTE_TALLER') && orden) {
                texto =
                  estado === 'PENDIENTE_TALLER'
                    ? `Esperando taller: falla reportada en la orden #${orden}${equipment.nombre_ubicacion_actual ? `, el equipo está en ${equipment.nombre_ubicacion_actual}` : ''}. Todavía no se entregó al taller.`
                    : `En taller por la orden de mantenimiento #${orden} (${ordenEstado ?? 'activa'}).`;
                if (ordenEstado === 'REPORTADA') accion = { flow: 'DERIVAR', label: `Ver orden #${orden} y derivar al taller` };
                else if (ordenEstado === 'ABIERTA' || ordenEstado === 'EN_REPARACION') {
                  accion = { flow: 'RECIBIR', label: `Ver orden #${orden} y recibir del taller` };
                }
              } else if (estado === 'EN_MANTENIMIENTO') {
                texto = 'En taller sin orden activa (cerrada como irreparable): pendiente de baja patrimonial.';
              } else if (estado === 'EN_USO') {
                texto = `En paciente por un traslado en curso${equipment.nombre_ubicacion_actual ? ` (${equipment.nombre_ubicacion_actual})` : ''}. Sale de este estado al registrar la devolución con LT8.`;
                accion = { flow: 'TRASLADOS', label: 'Ver traslado vigente' };
              } else if (estado === 'DE_BAJA') {
                texto = 'Dado de baja patrimonial. Se vuelve a habilitar con "Reactivar".';
              } else {
                texto = 'Para enviarlo al taller usá "Reportar falla"; para asignarlo a un paciente, registrá un préstamo en Traslados.';
              }
              return (
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-[11px] text-slate-600 space-y-2">
                  <p>{texto}</p>
                  {accion && equipment && onOpenFlow && (
                    <button
                      type="button"
                      onClick={() => onOpenFlow(equipment, accion!.flow)}
                      className="text-xs font-bold text-cpvs-blue underline underline-offset-2 hover:text-blue-800 cursor-pointer"
                    >
                      {accion.label}
                    </button>
                  )}
                </div>
              );
            })()}

            {/* Datos del equipo que pide el formulario del Ministerio */}
            <fieldset className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <legend className="px-1 text-xs font-bold text-slate-700">Datos del equipo (opcionales)</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-[11px] font-bold text-slate-700">
                  Marca
                  <input
                    type="text"
                    maxLength={80}
                    value={marca}
                    onChange={(e) => setMarca(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </label>
                <label className="block text-[11px] font-bold text-slate-700">
                  Modelo
                  <input
                    type="text"
                    maxLength={80}
                    value={modelo}
                    onChange={(e) => setModelo(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </label>
                <label className="block text-[11px] font-bold text-slate-700 sm:col-span-2">
                  Denominación oficial
                  <input
                    type="text"
                    maxLength={200}
                    value={denominacion}
                    onChange={(e) => setDenominacion(e.target.value)}
                    placeholder="Como figura en el formulario del Ministerio"
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </label>
                <label className="block text-[11px] font-bold text-slate-700">
                  Mantenimiento
                  <select
                    value={mantenimientoTipo}
                    onChange={(e) => setMantenimientoTipo(e.target.value as '' | MantenimientoTipo)}
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  >
                    <option value="">Sin dato</option>
                    <option value="INTERNO">Interno</option>
                    <option value="EXTERNO">Externo</option>
                    <option value="NO_REQUIERE">No requiere</option>
                  </select>
                </label>
                <label className="block text-[11px] font-bold text-slate-700 sm:col-span-2">
                  Observaciones
                  <textarea
                    rows={2}
                    maxLength={1000}
                    value={observaciones}
                    onChange={(e) => setObservaciones(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </label>
              </div>
            </fieldset>

            {/* MNT-11: último y próximo service */}
            <fieldset className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <legend className="px-1 text-xs font-bold text-slate-700">Service (planilla ministerial)</legend>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block text-[11px] font-bold text-slate-700">
                  Último service
                  <input
                    type="date"
                    value={ultimoService}
                    onChange={(e) => setUltimoService(e.target.value)}
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </label>
                <label className="block text-[11px] font-bold text-slate-700">
                  Tipo del último mantenimiento
                  <select
                    value={tipoUltimo}
                    onChange={(e) => setTipoUltimo(e.target.value as '' | MaintenanceType)}
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  >
                    <option value="">Sin dato</option>
                    <option value="PREVENTIVO">Preventivo</option>
                    <option value="CORRECTIVO">Correctivo</option>
                  </select>
                </label>
                <label className="block text-[11px] font-bold text-slate-700">
                  Frecuencia (días, opcional)
                  <input
                    type="number"
                    min={1}
                    max={3650}
                    value={frecuencia}
                    onChange={(e) => setFrecuencia(e.target.value)}
                    placeholder="Ej. 180"
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl"
                  />
                </label>
                <label className="block text-[11px] font-bold text-slate-700">
                  Próximo service
                  <input
                    type="date"
                    value={proximoService}
                    disabled={!!frecuencia}
                    onChange={(e) => setProximoService(e.target.value)}
                    title={frecuencia ? 'Se calcula con el último service y la frecuencia' : undefined}
                    className="mt-1 w-full px-3 py-2 text-xs bg-white border border-slate-200 rounded-xl disabled:opacity-60"
                  />
                  {frecuencia && <span className="block mt-0.5 font-normal text-slate-500">Se calcula: último + frecuencia.</span>}
                </label>
              </div>
            </fieldset>

            {/* Switches de Regulación y Propiedad */}
            <div className="p-3.5 rounded-xl bg-slate-50 border border-slate-200/80 space-y-3">
              <label className="flex items-center justify-between gap-3 cursor-pointer">
                <div>
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <ShieldCheck className="w-4 h-4 text-emerald-600" />
                    Declarado ante Ministerio de Salud
                  </span>
                  <span className="text-[11px] text-slate-500 block">
                    Incluir como activo habilitado en la planilla de Regulación Sanitaria.
                  </span>
                </div>
                <input
                  type="checkbox"
                  checked={habilitadoMinisterio}
                  onChange={(e) => setHabilitadoMinisterio(e.target.checked)}
                  className="w-4 h-4 accent-cpvs-blue rounded cursor-pointer"
                />
              </label>

              <div className="pt-2 border-t border-slate-200/70">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    <Building2 className="w-4 h-4 text-cpvs-blue" />
                    Propiedad del Equipo
                  </span>
                  <div className="inline-flex rounded-lg bg-slate-200/80 p-0.5 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setEsPropio(true)}
                      className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                        esPropio ? 'bg-white text-cpvs-blue shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      Propio CPVS
                    </button>
                    <button
                      type="button"
                      onClick={() => setEsPropio(false)}
                      className={`px-2.5 py-1 rounded-md transition-all cursor-pointer ${
                        !esPropio ? 'bg-white text-amber-700 shadow-2xs' : 'text-slate-600'
                      }`}
                    >
                      De Tercero
                    </button>
                  </div>
                </div>

                {!esPropio && (
                  <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-2 border-t border-slate-200/60">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Empresa / Propietario <span className="text-slate-400 font-normal">(opcional)</span>
                      </label>
                      <input
                        type="text"
                        list="terceros-datalist"
                        placeholder="Ej. Tecme, Alquiler..."
                        value={propietarioTercero}
                        onChange={(e) => {
                          const val = e.target.value;
                          setPropietarioTercero(val);
                          const match = meta?.terceros.find(
                            (t) => t.propietario_tercero.toLowerCase() === val.toLowerCase()
                          );
                          if (match?.cuit_tercero) {
                            setCuitTercero(match.cuit_tercero);
                          }
                        }}
                        className="w-full px-2.5 py-1.5 text-xs bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-cpvs-blue"
                      />
                      <datalist id="terceros-datalist">
                        {meta?.terceros.map((t, i) => (
                          <option key={i} value={t.propietario_tercero} />
                        ))}
                      </datalist>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                        CUIT <span className="text-slate-400 font-normal">(opcional)</span>
                      </label>
                      <input
                        type="text"
                        placeholder="30-XXXXXXXX-X"
                        value={cuitTercero}
                        onChange={(e) => setCuitTercero(e.target.value)}
                        className="w-full px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-200 rounded-lg focus:outline-none focus:border-cpvs-blue"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </form>

          {/* Zona de Baja / Reactivación / Eliminación Segura (Solo en edición) */}
          {equipment && (
            <div className="pt-3 border-t border-slate-200 space-y-3">
              {equipment.estado_operativo === 'DE_BAJA' ? (
                <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 space-y-2">
                  <p className="text-xs font-bold text-amber-900">Equipo actualmente en Baja Patrimonial</p>
                  {equipment.motivo_baja && (
                    <p className="text-[11px] text-amber-800">Motivo registrado: "{equipment.motivo_baja}"</p>
                  )}
                  <button
                    type="button"
                    disabled={saving}
                    onClick={handleRestore}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 cursor-pointer"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>Reactivar Equipo al Servicio Base</span>
                  </button>
                </div>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => setShowDangerZone(!showDangerZone)}
                    className="text-xs font-bold text-rose-700 hover:text-rose-900 flex items-center gap-1.5 cursor-pointer"
                  >
                    <Archive className="w-3.5 h-3.5" />
                    <span>{showDangerZone ? 'Ocultar opciones de Baja / Eliminación' : 'Dar de Baja Patrimonial o Eliminar...'}</span>
                  </button>

                  {showDangerZone && (
                    <div className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 space-y-3">
                      <div>
                        <p className="text-xs font-bold text-rose-900">Baja Patrimonial Segura (Recomendado)</p>
                        <p className="text-[11px] text-rose-700 mt-0.5">
                          Conserva el historial legal para Regulación Sanitaria pero retira el equipo del stock operativo.
                        </p>
                        <input
                          type="text"
                          placeholder="Motivo obligatorio (ej. Obsolescencia, siniestro, devolución a tercero)"
                          value={motivoBaja}
                          onChange={(e) => setMotivoBaja(e.target.value)}
                          className="mt-2 w-full px-3 py-1.5 text-xs bg-white border border-rose-200 rounded-lg focus:outline-none focus:border-rose-500"
                        />
                        <button
                          type="button"
                          disabled={saving || motivoBaja.trim().length < 3}
                          onClick={handleSoftDelete}
                          className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                        >
                          <Archive className="w-3.5 h-3.5" />
                          <span>Confirmar Baja Patrimonial</span>
                        </button>
                      </div>

                      <div className="pt-2.5 border-t border-rose-200/80">
                        {!confirmHardDelete ? (
                          <button
                            type="button"
                            onClick={() => setConfirmHardDelete(true)}
                            className="text-[11px] font-semibold text-rose-700 hover:underline flex items-center gap-1 cursor-pointer"
                          >
                            <Trash2 className="w-3 h-3" />
                            <span>¿Cargado por error? Eliminar definitivamente (solo si nunca tuvo movimientos)</span>
                          </button>
                        ) : (
                          <div className="flex items-center justify-between gap-2 bg-white p-2 rounded-lg border border-rose-300">
                            <span className="text-[11px] font-bold text-rose-800">¿Borrar de la BD?</span>
                            <div className="flex gap-1.5">
                              <button
                                type="button"
                                onClick={() => setConfirmHardDelete(false)}
                                className="px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-100 rounded cursor-pointer"
                              >
                                Cancelar
                              </button>
                              <button
                                type="button"
                                disabled={saving}
                                onClick={handleHardDelete}
                                className="px-2.5 py-1 text-[11px] font-bold text-white bg-rose-700 hover:bg-rose-800 rounded cursor-pointer"
                              >
                                Sí, Eliminar
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div
          className={`px-5 py-3.5 bg-slate-50 border-t border-slate-200 flex items-center justify-end gap-2.5 shrink-0 ${
            equipment && vista === 'HISTORIAL' ? 'hidden' : ''
          }`}
        >
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-100 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="submit"
            form="equipment-form"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-cpvs-blue to-cpvs-cyan hover:from-blue-700 hover:to-teal-600 shadow-sm disabled:opacity-60 cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Guardando...' : equipment ? 'Guardar Cambios' : 'Registrar Equipo'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
