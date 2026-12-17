import React from 'react';
import { X, History as HistoryIcon } from 'lucide-react';
import { Equipment, MANTENIMIENTO_TIPO_LABEL } from '../../types';
import { useEscapeKey } from '../common/useEscapeKey';
import { EquipmentHistoryTimeline } from './EquipmentHistoryTimeline';

interface EquipmentHistoryModalProps {
  equipment: Equipment | null;
  onClose: () => void;
}

/** Datos de la ficha técnica; solo se muestran los que tienen valor. */
const FichaDatos: React.FC<{ equipment: Equipment }> = ({ equipment }) => {
  const filas: Array<[string, string]> = [];
  if (equipment.denominacion_oficial) filas.push(['Denominación oficial', equipment.denominacion_oficial]);
  if (equipment.marca) filas.push(['Marca', equipment.marca]);
  if (equipment.modelo) filas.push(['Modelo', equipment.modelo]);
  if (equipment.mantenimiento_tipo) filas.push(['Mantenimiento', MANTENIMIENTO_TIPO_LABEL[equipment.mantenimiento_tipo]]);
  if (equipment.observaciones) filas.push(['Observaciones', equipment.observaciones]);
  if (filas.length === 0) return null;
  return (
    <section aria-label="Datos del equipo" className="rounded-xl border border-slate-200 bg-slate-50 p-3.5">
      <h4 className="text-xs font-bold text-slate-700 mb-2">Datos del equipo</h4>
      <dl className="grid grid-cols-[auto,1fr] gap-x-3 gap-y-1.5 text-xs">
        {filas.map(([k, v]) => (
          <React.Fragment key={k}>
            <dt className="font-semibold text-slate-500">{k}</dt>
            <dd className="text-slate-800 break-words whitespace-pre-line">{v}</dd>
          </React.Fragment>
        ))}
      </dl>
    </section>
  );
};

/** MNT-09 (#35): historial del equipo desde el Inventario (cualquier rol con sesión). */
export const EquipmentHistoryModal: React.FC<EquipmentHistoryModalProps> = ({ equipment, onClose }) => {
  useEscapeKey(!!equipment, onClose);
  if (!equipment) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`Historial del equipo ${equipment.numero_serie}`}
      className="fixed inset-0 z-50 flex justify-end bg-slate-900/50 backdrop-blur-xs"
    >
      <div className="bg-white w-full max-w-lg h-full shadow-2xl flex flex-col overflow-hidden">
        <div className="bg-gradient-to-r from-cpvs-blue to-blue-700 px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm sm:text-base font-bold tracking-tight flex items-center gap-2">
              <HistoryIcon className="w-4 h-4" /> Historial del equipo
            </h3>
            <p className="text-[11px] text-blue-100">
              {equipment.nombre_articulo} · Serie {equipment.numero_serie}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar historial"
            className="p-1.5 rounded-lg text-blue-100 hover:text-white hover:bg-white/15 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <FichaDatos equipment={equipment} />
          <EquipmentHistoryTimeline idEquipo={equipment.id_equipo} />
        </div>
      </div>
    </div>
  );
};
