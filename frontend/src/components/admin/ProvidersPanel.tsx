import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Power, Trash2, Save, X, Truck } from 'lucide-react';
import { api } from '../../services/api';
import { ServiceProvider } from '../../types';

interface ProvidersPanelProps {
  onNotify: (type: 'success' | 'error' | 'info', title: string, message: string) => void;
  refreshKey?: number;
}

type Draft = { id_proveedor?: number; nombre: string; cuit: string; telefono: string; email: string; contacto: string };

const vacio: Draft = { nombre: '', cuit: '', telefono: '', email: '', contacto: '' };

/**
 * MNT-25 (#51): catálogo de proveedores de service externo. Alta, edición,
 * baja lógica y eliminación solo de los que no tienen órdenes.
 */
export const ProvidersPanel: React.FC<ProvidersPanelProps> = ({ onNotify, refreshKey = 0 }) => {
  const [lista, setLista] = useState<ServiceProvider[]>([]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [saving, setSaving] = useState(false);

  const load = () =>
    api
      .getProviders(true)
      .then(setLista)
      .catch((err) => onNotify('error', 'Proveedores', err.message));

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refreshKey]);

  const guardar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!draft) return;
    setSaving(true);
    const dto = {
      nombre: draft.nombre,
      cuit: draft.cuit || null,
      telefono: draft.telefono || null,
      email: draft.email || null,
      contacto: draft.contacto || null,
    };
    try {
      const res = draft.id_proveedor ? await api.updateProvider(draft.id_proveedor, dto) : await api.createProvider(dto);
      onNotify('success', 'Proveedores', res.message);
      setDraft(null);
      load();
    } catch (err) {
      onNotify('error', 'Proveedores', (err as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const accion = async (fn: () => Promise<{ message: string }>) => {
    try {
      const res = await fn();
      onNotify('success', 'Proveedores', res.message);
      load();
    } catch (err) {
      onNotify('error', 'Proveedores', (err as Error).message);
    }
  };

  const input = 'w-full px-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl';

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h3 className="text-sm font-black text-slate-800 flex items-center gap-2">
            <Truck className="w-4 h-4 text-cpvs-blue" /> Proveedores de service externo
          </h3>
          <p className="text-[11px] text-slate-500">Se eligen de esta lista al derivar un equipo. Los que tienen órdenes no se eliminan: se dan de baja.</p>
        </div>
        <button
          type="button"
          onClick={() => setDraft({ ...vacio })}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> Nuevo proveedor
        </button>
      </div>

      {draft && (
        <form onSubmit={guardar} className="p-4 rounded-xl border border-blue-200 bg-blue-50/40 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label className="text-[11px] font-bold text-slate-700">
              Nombre *
              <input required minLength={2} maxLength={100} value={draft.nombre} onChange={(e) => setDraft({ ...draft, nombre: e.target.value })} className={input} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              CUIT
              <input value={draft.cuit} placeholder="30-12345678-9" onChange={(e) => setDraft({ ...draft, cuit: e.target.value })} className={input} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Teléfono
              <input value={draft.telefono} onChange={(e) => setDraft({ ...draft, telefono: e.target.value })} className={input} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Email
              <input type="email" value={draft.email} onChange={(e) => setDraft({ ...draft, email: e.target.value })} className={input} />
            </label>
            <label className="text-[11px] font-bold text-slate-700 sm:col-span-2">
              Contacto
              <input value={draft.contacto} onChange={(e) => setDraft({ ...draft, contacto: e.target.value })} className={input} />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setDraft(null)} className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-slate-600 bg-white border border-slate-200 cursor-pointer">
              <X className="w-3.5 h-3.5" /> Cancelar
            </button>
            <button type="submit" disabled={saving} className="inline-flex items-center gap-1 px-3 py-2 rounded-xl text-xs font-bold text-white bg-cpvs-blue cursor-pointer disabled:opacity-50">
              <Save className="w-3.5 h-3.5" /> Guardar
            </button>
          </div>
        </form>
      )}

      <ul className="space-y-2">
        {lista.length === 0 && <li className="text-xs text-slate-500">Todavía no hay proveedores cargados.</li>}
        {lista.map((p) => (
          <li key={p.id_proveedor} className={`border rounded-xl p-3 flex items-start justify-between gap-3 flex-wrap ${p.activo ? 'bg-white border-slate-200' : 'bg-slate-50 border-slate-200 opacity-70'}`}>
            <div className="min-w-0">
              <p className="text-xs font-bold text-slate-800">
                {p.nombre} {!p.activo && <span className="ml-1 text-[10px] font-bold text-slate-500">(dado de baja)</span>}
              </p>
              <p className="text-[11px] text-slate-500">
                {[p.cuit && `CUIT ${p.cuit}`, p.telefono, p.email, p.contacto].filter(Boolean).join(' · ') || 'Sin datos de contacto'}
              </p>
              <p className="text-[11px] text-slate-400">{p.ordenes_count} órdenes de service</p>
            </div>
            <div className="flex gap-1.5">
              <button
                type="button"
                aria-label={`Editar ${p.nombre}`}
                onClick={() => setDraft({ id_proveedor: p.id_proveedor, nombre: p.nombre, cuit: p.cuit ?? '', telefono: p.telefono ?? '', email: p.email ?? '', contacto: p.contacto ?? '' })}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <Pencil className="w-4 h-4" />
              </button>
              <button
                type="button"
                aria-label={p.activo ? `Dar de baja ${p.nombre}` : `Reactivar ${p.nombre}`}
                onClick={() => accion(() => api.setProviderActive(p.id_proveedor, !p.activo))}
                className="p-2 rounded-lg text-slate-500 hover:bg-slate-100 cursor-pointer"
              >
                <Power className="w-4 h-4" />
              </button>
              {p.ordenes_count === 0 && (
                <button
                  type="button"
                  aria-label={`Eliminar ${p.nombre}`}
                  onClick={() => {
                    if (window.confirm(`¿Eliminar definitivamente "${p.nombre}"? No tiene órdenes asociadas.`)) {
                      accion(() => api.deleteProvider(p.id_proveedor));
                    }
                  }}
                  className="p-2 rounded-lg text-rose-600 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
};
