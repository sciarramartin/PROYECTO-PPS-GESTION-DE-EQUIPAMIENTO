import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Pencil, RefreshCw, Save } from 'lucide-react';
import { api } from '../../services/api';
import { DataQualityCase, DataQualityReport, Equipment } from '../../types';
import { InfoTip } from '../common/InfoTip';

interface DataQualityPanelProps {
  allEquipment: Equipment[];
  onOpenEditEquipment: (eq: Equipment) => void;
  onNotify: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
  refreshKey?: number;
}

/**
 * MNT-14 (#40): equipos con datos dudosos (serie ficticia, sin servicio base,
 * sin habilitación, código atípico). Cada caso admite observación y marca
 * "regularizado"; la edición rápida abre la ficha del equipo.
 */
export const DataQualityPanel: React.FC<DataQualityPanelProps> = ({ allEquipment, onOpenEditEquipment, onNotify, refreshKey = 0 }) => {
  const [report, setReport] = useState<DataQualityReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [tipo, setTipo] = useState<string>('');
  const [soloPendientes, setSoloPendientes] = useState(true);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const r = await api.getDataQuality();
      setReport(r);
      setTipo((t) => t || r.grupos.find((g) => g.pendientes > 0)?.tipo || r.grupos[0]?.tipo || '');
    } catch (err) {
      onNotify('error', 'Calidad de datos', (err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const key = (c: DataQualityCase) => `${c.id_equipo}:${tipo}`;

  const guardar = async (c: DataQualityCase, regularizado: boolean) => {
    const observacion = draft[key(c)] ?? c.observacion ?? '';
    setSaving(key(c));
    try {
      await api.saveDataQualityReview(c.id_equipo, tipo, { observacion, regularizado });
      onNotify('success', 'Calidad de datos', regularizado ? 'Caso marcado como regularizado.' : 'Observación guardada.');
      await load();
    } catch (err) {
      onNotify('error', 'Calidad de datos', (err as Error).message);
    } finally {
      setSaving(null);
    }
  };

  const exportar = async () => {
    try {
      const blob = await api.downloadDataQualityXlsx();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `calidad-datos-${new Date().toISOString().slice(0, 10)}.xlsx`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (err) {
      onNotify('error', 'Calidad de datos', (err as Error).message);
    }
  };

  const grupo = report?.grupos.find((g) => g.tipo === tipo);
  const casos = (grupo?.equipos ?? []).filter((c) => !soloPendientes || !c.regularizado);

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-sm font-black text-slate-800">Calidad de datos</h3>
          <p className="text-[11px] text-slate-500">
            Regularizá los equipos con datos dudosos antes de producción. {report ? `${report.pendientes} casos pendientes de ${report.total_casos}.` : ''}
          </p>
        </div>
        <div className="flex gap-2">
          <button type="button" onClick={exportar} className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 cursor-pointer">
            <FileSpreadsheet className="w-4 h-4" /> Exportar
          </button>
          <button type="button" onClick={load} aria-label="Actualizar" className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50 cursor-pointer">
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-2">
        {report?.grupos.map((g) => (
          <button
            key={g.tipo}
            type="button"
            onClick={() => setTipo(g.tipo)}
            aria-pressed={tipo === g.tipo}
            className={`text-left rounded-xl border p-3 cursor-pointer ${
              tipo === g.tipo ? 'border-cpvs-blue ring-2 ring-cpvs-blue/20 bg-blue-50/50' : 'border-slate-200 bg-white hover:bg-slate-50'
            }`}
          >
            <span className="block text-[11px] font-bold text-slate-700">{g.etiqueta}</span>
            <span className="text-xl font-black font-mono text-slate-800">{g.pendientes}</span>
            <span className="text-[11px] text-slate-500"> pendientes de {g.cantidad}</span>
          </button>
        ))}
      </div>

      <label className="inline-flex items-center gap-2 text-xs text-slate-600">
        <input type="checkbox" checked={soloPendientes} onChange={(e) => setSoloPendientes(e.target.checked)} />
        Mostrar solo pendientes
      </label>

      {casos.length === 0 && !loading && (
        <p className="text-xs text-slate-500 flex items-center gap-1.5">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" /> Sin casos {soloPendientes ? 'pendientes ' : ''}en esta categoría.
        </p>
      )}

      <ul className="space-y-2">
        {casos.map((c) => {
          const eq = allEquipment.find((e) => e.id_equipo === c.id_equipo);
          return (
            <li key={c.id_equipo} className="border border-slate-200 rounded-xl p-3 bg-white space-y-2">
              <div className="flex items-start justify-between gap-2 flex-wrap">
                <div className="min-w-0">
                  <p className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                    {c.regularizado ? <CheckCircle2 className="w-4 h-4 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 text-amber-600" />}
                    {c.numero_sticker ? `${c.numero_sticker} · ` : ''}
                    {c.articulo}
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono">
                    Serie {c.numero_serie} · {c.servicio || 'sin servicio'} · {c.motivo}
                  </p>
                  {c.revisado_por && (
                    <p className="text-[11px] text-slate-400">
                      Revisado por {c.revisado_por}
                      {c.regularizado ? ' (regularizado)' : ''}
                    </p>
                  )}
                </div>
                {eq && (
                  <button
                    type="button"
                    onClick={() => onOpenEditEquipment(eq)}
                    className="relative inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-bold text-cpvs-blue bg-blue-50 border border-blue-200 cursor-pointer"
                  >
                    <Pencil className="w-3.5 h-3.5" /> Editar ficha
                  <InfoTip texto="Abre la ficha del equipo para corregir el dato dudoso." /></button>
                )}
              </div>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  type="text"
                  aria-label={`Observación del caso ${c.numero_serie}`}
                  value={draft[key(c)] ?? c.observacion ?? ''}
                  onChange={(e) => setDraft((d) => ({ ...d, [key(c)]: e.target.value }))}
                  placeholder="Observación o justificación (ej. serie pedida al proveedor)"
                  maxLength={500}
                  className="flex-1 px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl"
                />
                <button
                  type="button"
                  disabled={saving === key(c)}
                  onClick={() => guardar(c, c.regularizado)}
                  className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200 cursor-pointer disabled:opacity-50"
                >
                  <Save className="w-3.5 h-3.5" /> Guardar
                </button>
                <button
                  type="button"
                  disabled={saving === key(c)}
                  onClick={() => guardar(c, !c.regularizado)}
                  className={`relative inline-flex items-center justify-center gap-1 px-3 py-2 rounded-xl text-xs font-bold cursor-pointer disabled:opacity-50 ${
                    c.regularizado ? 'text-slate-600 bg-slate-100 border border-slate-200' : 'text-white bg-emerald-600'
                  }`}
                >
                  <CheckCircle2 className="w-3.5 h-3.5" /> {c.regularizado ? 'Reabrir' : 'Regularizado'}
                <InfoTip texto="Marca el caso como revisado y resuelto (o lo vuelve a abrir). Queda registrado con tu usuario." /></button>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
