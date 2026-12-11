import React, { useEffect, useMemo, useState } from 'react';
import { Save, RotateCcw, SlidersHorizontal } from 'lucide-react';
import { api } from '../../services/api';
import { ConfigItem } from '../../types';
import { InfoTip } from '../common/InfoTip';

interface ConfigPanelProps {
  onNotify: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
}

const formatFecha = (value: string | null): string => {
  if (!value) return '';
  const iso = value.includes('T') ? value : value.replace(' ', 'T');
  const d = new Date(iso.endsWith('Z') ? iso : `${iso}Z`);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' });
};

const valorTexto = (i: ConfigItem): string => (i.valor === null || i.valor === undefined ? '' : String(i.valor));

/** MNT-27 (#53): parámetros del sistema agrupados, con validación y auditoría en el servidor. */
export const ConfigPanel: React.FC<ConfigPanelProps> = ({ onNotify }) => {
  const [items, setItems] = useState<ConfigItem[]>([]);
  const [draft, setDraft] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});

  const load = async () => {
    setLoading(true);
    try {
      const list = await api.getConfig();
      setItems(list);
      setDraft(Object.fromEntries(list.map((i) => [i.clave, valorTexto(i)])));
      setErrors({});
    } catch (err: any) {
      onNotify('error', 'Configuración', err.message || 'No se pudo cargar la configuración.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const groups = useMemo(() => {
    const map = new Map<string, ConfigItem[]>();
    for (const item of items) {
      map.set(item.grupo, [...(map.get(item.grupo) || []), item]);
    }
    return [...map.entries()];
  }, [items]);

  const save = async (item: ConfigItem) => {
    const raw = (draft[item.clave] ?? '').trim();
    setSavingKey(item.clave);
    setErrors((e) => ({ ...e, [item.clave]: '' }));
    try {
      // Un parámetro opcional vacío significa "sin configurar" (la función queda apagada).
      const res = await api.updateConfig(item.clave, raw === '' && item.opcional ? '' : Number(raw));
      setItems((list) => list.map((i) => (i.clave === item.clave ? res.data : i)));
      setDraft((d) => ({ ...d, [item.clave]: valorTexto(res.data) }));
      onNotify('success', 'Configuración actualizada', res.message);
    } catch (err: any) {
      setErrors((e) => ({ ...e, [item.clave]: err.message || 'Valor inválido.' }));
    } finally {
      setSavingKey(null);
    }
  };

  if (loading) {
    return <div className="py-16 text-center text-xs text-slate-400">Cargando configuración...</div>;
  }

  return (
    <div className="p-3.5 sm:p-5 space-y-5">
      <div className="flex items-start gap-2.5">
        <SlidersHorizontal className="w-4 h-4 text-cpvs-blue mt-0.5 shrink-0" />
        <p className="text-xs text-slate-600 leading-relaxed">
          Umbrales y tiempos que usa el sistema. Cada cambio se aplica al instante, sin reiniciar, y queda registrado en
          Auditoría con el valor anterior y el nuevo.
        </p>
      </div>

      {groups.map(([grupo, list]) => (
        <section key={grupo} className="border border-slate-200 rounded-xl overflow-hidden">
          <h3 className="px-4 py-2.5 bg-slate-50 border-b border-slate-200 text-xs font-bold text-slate-800">{grupo}</h3>
          <div className="divide-y divide-slate-100">
            {list.map((item) => {
              const changed = draft[item.clave] !== valorTexto(item);
              return (
                <div key={item.clave} className="p-4 flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <label htmlFor={`cfg-${item.clave}`} className="block text-xs font-bold text-slate-800">
                      {item.etiqueta}
                    </label>
                    {item.descripcion && <p className="text-[11px] text-slate-500 mt-0.5">{item.descripcion}</p>}
                    {item.actualizado_por && (
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        Último cambio: {item.nombre_actualizado_por || `usuario ${item.actualizado_por}`} ·{' '}
                        {formatFecha(item.actualizado_el)}
                      </p>
                    )}
                    {errors[item.clave] && (
                      <p role="alert" className="text-[11px] font-semibold text-rose-600 mt-1">
                        {errors[item.clave]}
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <input
                      id={`cfg-${item.clave}`}
                      type="number"
                      placeholder={item.opcional ? 'Sin configurar' : undefined}
                      min={item.min}
                      max={item.max}
                      value={draft[item.clave] ?? ''}
                      onChange={(e) => setDraft((d) => ({ ...d, [item.clave]: e.target.value }))}
                      className="w-28 px-3 py-2 min-h-[40px] text-xs bg-slate-50 border border-slate-200 rounded-xl"
                    />
                    {item.unidad && <span className="text-[11px] text-slate-500 w-12">{item.unidad}</span>}
                    <button
                      type="button"
                      disabled={!changed || savingKey === item.clave}
                      onClick={() => save(item)}
                      className="relative inline-flex items-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{savingKey === item.clave ? 'Guardando...' : 'Guardar'}</span>
                      <InfoTip texto="Guarda el nuevo valor. Se aplica al instante, sin reiniciar, y queda registrado en Auditoría con el valor anterior." />
                    </button>
                    {changed && (
                      <button
                        type="button"
                        title="Descartar cambio"
                        onClick={() => {
                          setDraft((d) => ({ ...d, [item.clave]: valorTexto(item) }));
                          setErrors((e) => ({ ...e, [item.clave]: '' }));
                        }}
                        className="relative p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-xl text-slate-500 bg-slate-100 cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <InfoTip texto="Descarta el cambio que escribiste y vuelve al valor guardado." />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
};
