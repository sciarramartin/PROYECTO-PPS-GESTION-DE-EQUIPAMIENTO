import React, { useEffect, useState } from 'react';
import { X, ShieldCheck, AlertCircle } from 'lucide-react';
import { api } from '../../services/api';
import { HabilitacionReport } from '../../types';
import { useEscapeKey } from '../common/useEscapeKey';

interface HabilitacionReportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const Barra: React.FC<{ habilitados: number; total: number }> = ({ habilitados, total }) => {
  const pct = total > 0 ? Math.round((habilitados / total) * 100) : 0;
  return (
    <div className="h-2 w-full rounded-full bg-amber-100 overflow-hidden" aria-label={`${pct}% habilitado`}>
      <div className="h-full bg-emerald-500" style={{ width: `${pct}%` }} />
    </div>
  );
};

/**
 * MNT-12 (#38): reporte comparativo de habilitación ministerial. Muestra por
 * servicio y por familia los equipos reales, los habilitados y la diferencia
 * (equipos que circulan fuera de la planilla oficial).
 */
export const HabilitacionReportModal: React.FC<HabilitacionReportModalProps> = ({ isOpen, onClose }) => {
  const [data, setData] = useState<HabilitacionReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    api
      .getHabilitacionReport()
      .then(setData)
      .catch((err) => setError(err.message || 'No se pudo cargar el reporte.'));
  }, [isOpen]);

  if (!isOpen) return null;

  return (
    <div role="dialog" aria-modal="true" aria-label="Reporte de habilitación ministerial" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl max-h-[92vh] rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="bg-gradient-to-r from-cpvs-blue to-blue-700 px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <ShieldCheck className="w-4 h-4" /> Habilitación ministerial
            </h3>
            <p className="text-[11px] text-blue-100">Equipos reales vs. habilitados en la planilla oficial (sin bajas)</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
            </div>
          )}
          {!data && !error && <p className="text-xs text-slate-500">Cargando...</p>}
          {data && (
            <>
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-xl border border-slate-200 p-3">
                  <span className="block text-[11px] text-slate-500">Equipos reales</span>
                  <span className="text-2xl font-black font-mono text-slate-800">{data.totales.total}</span>
                </div>
                <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
                  <span className="block text-[11px] text-emerald-700">Habilitados</span>
                  <span className="text-2xl font-black font-mono text-emerald-700">{data.totales.habilitados}</span>
                </div>
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3">
                  <span className="block text-[11px] text-amber-800">En trámite</span>
                  <span className="text-2xl font-black font-mono text-amber-700">{data.totales.en_tramite}</span>
                </div>
              </div>

              <section>
                <h4 className="text-xs font-bold text-slate-700 mb-2">Por familia</h4>
                <ul className="space-y-2">
                  {data.familias.map((f) => (
                    <li key={f.categoria} className="text-[11px]">
                      <div className="flex justify-between gap-2">
                        <span className="font-semibold text-slate-700">{f.nombre}</span>
                        <span className="text-slate-500">
                          {f.habilitados}/{f.total} habilitados · <strong className="text-amber-700">{f.diferencia} fuera de planilla</strong>
                        </span>
                      </div>
                      <Barra habilitados={f.habilitados} total={f.total} />
                    </li>
                  ))}
                </ul>
              </section>

              <section>
                <h4 className="text-xs font-bold text-slate-700 mb-2">Por servicio</h4>
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px]">
                    <thead className="text-left text-slate-500">
                      <tr>
                        <th className="py-1.5 pr-2">Servicio</th>
                        <th className="py-1.5 px-2 text-right">Reales</th>
                        <th className="py-1.5 px-2 text-right">Habilitados</th>
                        <th className="py-1.5 px-2 text-right">En trámite</th>
                        <th className="py-1.5 pl-2 text-right">Diferencia</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.servicios.map((s) => (
                        <tr key={s.deposito_id} className="border-t border-slate-100">
                          <td className="py-1.5 pr-2 text-slate-700">{s.nombre_servicio}</td>
                          <td className="py-1.5 px-2 text-right font-mono">{s.total}</td>
                          <td className="py-1.5 px-2 text-right font-mono text-emerald-700">{s.habilitados}</td>
                          <td className="py-1.5 px-2 text-right font-mono text-amber-700">{s.en_tramite}</td>
                          <td className={`py-1.5 pl-2 text-right font-mono font-bold ${s.diferencia > 0 ? 'text-rose-700' : 'text-slate-400'}`}>
                            {s.diferencia}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
