import React, { useEffect, useMemo, useState } from 'react';
import { X, FileSpreadsheet, FileText, AlertCircle, Eye } from 'lucide-react';
import { api } from '../../services/api';
import { Branch, CabeceraPlanilla, EquipmentMeta, PlanillaItem } from '../../types';
import { useEscapeKey } from '../common/useEscapeKey';

interface PlanillaMinisterialModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type Columna = { clave: keyof PlanillaItem; titulo: string; ancho: number };

/** Columnas del formulario oficial (el servicio es el título de cada grupo). Mismo orden que el Excel. */
const COLUMNAS_OFICIALES: Columna[] = [
  { clave: 'equipo', titulo: 'Equipo', ancho: 30 },
  { clave: 'marca', titulo: 'Marca', ancho: 16 },
  { clave: 'modelo', titulo: 'Modelo', ancho: 22 },
  { clave: 'numero_serie', titulo: 'N° de serie', ancho: 18 },
  { clave: 'mantenimiento', titulo: 'Mantenimiento (Interno / Externo)', ancho: 18 },
  { clave: 'fecha_ultimo_service', titulo: 'Fecha del último mantenimiento', ancho: 16 },
  { clave: 'persona', titulo: 'Persona física o jurídica', ancho: 26 },
  { clave: 'cuit_propietario', titulo: 'CUIT', ancho: 15 },
];

/** "Habilitación" y "Observaciones" solo salen si algún equipo las necesita. */
const columnasPara = (filas: PlanillaItem[]): Columna[] => {
  const cols = [...COLUMNAS_OFICIALES];
  if (filas.some((f) => f.habilitado !== 'Sí')) cols.push({ clave: 'habilitado', titulo: 'Habilitación', ancho: 13 });
  if (filas.some((f) => f.observaciones)) cols.push({ clave: 'observaciones', titulo: 'Observaciones', ancho: 36 });
  return cols;
};

const agruparPorServicio = (filas: PlanillaItem[]): Array<{ servicio: string; items: PlanillaItem[] }> => {
  const grupos: Array<{ servicio: string; items: PlanillaItem[] }> = [];
  for (const f of filas) {
    const ultimo = grupos[grupos.length - 1];
    if (ultimo && ultimo.servicio === f.servicio) ultimo.items.push(f);
    else grupos.push({ servicio: f.servicio, items: [f] });
  }
  return grupos;
};

const PREVIEW = 40;
const CLAVE_CABECERA = 'cpvs.planilla.cabecera';
const CABECERA_VACIA: CabeceraPlanilla = { expediente: '', localidad: '', director: '', matricula: '', cargo: 'Director médico' };

const leerCabecera = (): CabeceraPlanilla => {
  try {
    const guardada = JSON.parse(localStorage.getItem(CLAVE_CABECERA) || 'null');
    return guardada ? { ...CABECERA_VACIA, ...guardada } : CABECERA_VACIA;
  } catch {
    return CABECERA_VACIA;
  }
};

const descargar = (blob: Blob, nombre: string) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
};

/**
 * MNT-13 (#39): exportación de la planilla para Regulación Sanitaria, igual al formulario oficial:
 * cabecera con expediente y localidad, equipos agrupados por servicio y pie con declaración jurada y
 * firma. Excel generado en el servidor y PDF armado en el navegador con jsPDF (carga bajo demanda).
 */
export const PlanillaMinisterialModal: React.FC<PlanillaMinisterialModalProps> = ({ isOpen, onClose }) => {
  const [meta, setMeta] = useState<EquipmentMeta | null>(null);
  const [sedes, setSedes] = useState<Branch[]>([]);
  const [servicio, setServicio] = useState<number | ''>('');
  const [sede, setSede] = useState<number | ''>('');
  const [incluirBajas, setIncluirBajas] = useState(false);
  const [cabecera, setCabecera] = useState<CabeceraPlanilla>(CABECERA_VACIA);
  const [filas, setFilas] = useState<PlanillaItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportando, setExportando] = useState<'' | 'pdf' | 'xlsx'>('');
  const [error, setError] = useState<string | null>(null);
  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setCabecera(leerCabecera());
    api.getEquipmentMeta().then(setMeta).catch(() => setMeta(null));
    api.getBranches().then(setSedes).catch(() => setSedes([]));
  }, [isOpen]);

  const cambiarCabecera = (campo: keyof CabeceraPlanilla, valor: string) => {
    const nueva = { ...cabecera, [campo]: valor };
    setCabecera(nueva);
    try {
      localStorage.setItem(CLAVE_CABECERA, JSON.stringify(nueva));
    } catch {
      /* sin almacenamiento: se usa igual en esta sesión */
    }
  };

  const filtros = {
    servicio: servicio || undefined,
    sede: sede || undefined,
    incluir_bajas: incluirBajas,
  };

  useEffect(() => {
    if (!isOpen) return;
    setLoading(true);
    setError(null);
    api
      .getPlanillaMinisterial(filtros)
      .then(setFilas)
      .catch((err) => setError(err.message || 'No se pudo armar la planilla.'))
      .finally(() => setLoading(false));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, servicio, sede, incluirBajas]);

  const columnas = useMemo(() => columnasPara(filas ?? []), [filas]);
  const grupos = useMemo(() => agruparPorServicio(filas ?? []), [filas]);

  if (!isOpen) return null;

  const fecha = new Date().toISOString().slice(0, 10);

  const exportarExcel = async () => {
    setExportando('xlsx');
    setError(null);
    try {
      descargar(await api.downloadPlanillaXlsx(filtros, cabecera), `planilla-ministerial-${fecha}.xlsx`);
    } catch (err) {
      setError((err as Error).message || 'No se pudo descargar el Excel.');
    } finally {
      setExportando('');
    }
  };

  const exportarPdf = async () => {
    if (!filas) return;
    setExportando('pdf');
    setError(null);
    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'landscape' });
      const pageW = 297;
      const pageH = 210;
      const margin = 10;
      const anchoTotal = columnas.reduce((n, c) => n + c.ancho, 0);
      const escala = (pageW - margin * 2) / anchoTotal;
      const anchos = columnas.map((c) => c.ancho * escala);
      const lineH = 3.4;
      const hoy = new Date().toLocaleDateString('es-AR');
      const linea = (v: string) => v.trim() || '.................................';
      let pagina = 1;

      const encabezado = () => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Planilla de equipamiento biomédico — Dirección General de Regulación Sanitaria', margin, margin + 4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(8);
        doc.text(`Establecimiento: Clínica Privada Vélez Sarsfield · Localidad: ${linea(cabecera.localidad)}`, margin, margin + 9);
        doc.text(
          `Expediente N°: ${linea(cabecera.expediente)} · Fecha: ${hoy} · ${filas.length} equipos cargados en el sistema`,
          margin,
          margin + 13
        );
        let x = margin;
        const y = margin + 16;
        doc.setFillColor(226, 232, 240);
        doc.rect(margin, y, pageW - margin * 2, 8, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.8);
        columnas.forEach((c, i) => {
          const t = doc.splitTextToSize(c.titulo, anchos[i] - 2) as string[];
          doc.text(t, x + 1, y + 3.2);
          x += anchos[i];
        });
        return y + 8;
      };

      const pie = () => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.text(`Página ${pagina}`, pageW - margin, pageH - 4, { align: 'right' });
      };

      const nuevaPagina = () => {
        pie();
        doc.addPage();
        pagina++;
        const y = encabezado();
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        return y;
      };

      let y = encabezado();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7);
      for (const grupo of grupos) {
        // El título del servicio no queda solo al pie de una página: siempre con su primera fila.
        if (y + 6 + 8 > pageH - margin - 4) y = nuevaPagina();
        doc.setFillColor(241, 245, 249);
        doc.rect(margin, y, pageW - margin * 2, 5.5, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8);
        doc.text(`${grupo.servicio} · ${grupo.items.length} equipos`, margin + 1, y + 3.9);
        y += 5.5;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        for (const fila of grupo.items) {
          const celdas = columnas.map((c, i) => doc.splitTextToSize(String(fila[c.clave] ?? ''), anchos[i] - 2) as string[]);
          const alto = Math.max(...celdas.map((l) => l.length)) * lineH + 1.5;
          if (y + alto > pageH - margin - 4) y = nuevaPagina();
          let x = margin;
          celdas.forEach((lineas, i) => {
            doc.text(lineas, x + 1, y + 3);
            x += anchos[i];
          });
          doc.setDrawColor(226, 232, 240);
          doc.line(margin, y + alto, pageW - margin, y + alto);
          y += alto;
        }
      }

      // Pie: declaración jurada y firma del director médico (junta en la misma página).
      if (y + 38 > pageH - margin - 4) y = nuevaPagina();
      y += 8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.text('Declaración jurada: los datos consignados son correctos y reflejan el equipamiento del establecimiento.', margin, y);
      y += 16;
      doc.setDrawColor(100, 116, 139);
      doc.line(margin, y, margin + 70, y);
      doc.line(margin + 90, y, margin + 160, y);
      doc.setFontSize(7.5);
      doc.text('Firma', margin, y + 4);
      doc.text(`Aclaración: ${linea(cabecera.director)}`, margin + 90, y + 4);
      doc.text(`Matrícula: ${linea(cabecera.matricula)} · Cargo: ${cabecera.cargo.trim() || 'Director médico'}`, margin + 90, y + 8);
      pie();
      doc.save(`planilla-ministerial-${fecha}.pdf`);
    } catch (err) {
      setError((err as Error).message || 'No se pudo generar el PDF.');
    } finally {
      setExportando('');
    }
  };

  const selectClass = 'px-3 py-2 min-h-[40px] text-xs bg-white border border-slate-200 rounded-xl';
  const inputClass = 'mt-1 w-full px-3 py-2 min-h-[40px] text-xs bg-white border border-slate-200 rounded-xl';

  // Vista previa: los primeros PREVIEW equipos, siempre agrupados por servicio.
  let restantes = PREVIEW;
  const gruposVista = grupos
    .map((g) => {
      const items = g.items.slice(0, Math.max(0, restantes));
      restantes -= items.length;
      return { servicio: g.servicio, total: g.items.length, items };
    })
    .filter((g) => g.items.length > 0);

  return (
    <div role="dialog" aria-modal="true" aria-label="Exportar planilla ministerial" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-5xl max-h-[94vh] rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="bg-gradient-to-r from-cpvs-blue to-blue-700 px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4" /> Planilla para Regulación Sanitaria
            </h3>
            <p className="text-[11px] text-blue-100">Igual al formulario oficial: equipos agrupados por servicio, con cabecera y firma.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 space-y-3 shrink-0 overflow-y-auto">
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
            <select aria-label="Servicio" value={servicio} onChange={(e) => setServicio(e.target.value ? Number(e.target.value) : '')} className={selectClass}>
              <option value="">Todos los servicios</option>
              {meta?.depositos.map((d) => (
                <option key={d.id_depositos} value={d.id_depositos}>
                  {d.nombre}
                </option>
              ))}
            </select>
            <select aria-label="Sede" value={sede} onChange={(e) => setSede(e.target.value ? Number(e.target.value) : '')} className={selectClass}>
              <option value="">Todas las sedes</option>
              {sedes.map((s) => (
                <option key={s.id_sucursal} value={s.id_sucursal}>
                  {s.nombre}
                </option>
              ))}
            </select>
            <label className="flex items-center gap-2 text-xs text-slate-700 px-2">
              <input type="checkbox" checked={incluirBajas} onChange={(e) => setIncluirBajas(e.target.checked)} />
              Incluir dados de baja
            </label>
            <div className="flex gap-2 sm:justify-end">
              <button
                type="button"
                onClick={exportarExcel}
                disabled={!!exportando || !filas?.length}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-emerald-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4" /> {exportando === 'xlsx' ? 'Generando...' : 'Excel'}
              </button>
              <button
                type="button"
                onClick={exportarPdf}
                disabled={!!exportando || !filas?.length}
                className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-3 py-2 min-h-[40px] rounded-xl bg-rose-600 text-white text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <FileText className="w-4 h-4" /> {exportando === 'pdf' ? 'Generando...' : 'PDF'}
              </button>
            </div>
          </div>

          <fieldset className="grid grid-cols-1 sm:grid-cols-5 gap-2 rounded-xl bg-slate-50 border border-slate-200 p-3">
            <legend className="px-1 text-[11px] font-bold text-slate-700">Cabecera y firma (se recuerdan para la próxima vez)</legend>
            <label className="text-[11px] font-bold text-slate-700">
              Expediente N°
              <input type="text" maxLength={120} value={cabecera.expediente} onChange={(e) => cambiarCabecera('expediente', e.target.value)} className={inputClass} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Localidad
              <input type="text" maxLength={120} value={cabecera.localidad} onChange={(e) => cambiarCabecera('localidad', e.target.value)} className={inputClass} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Aclaración (director)
              <input type="text" maxLength={120} value={cabecera.director} onChange={(e) => cambiarCabecera('director', e.target.value)} className={inputClass} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Matrícula
              <input type="text" maxLength={120} value={cabecera.matricula} onChange={(e) => cambiarCabecera('matricula', e.target.value)} className={inputClass} />
            </label>
            <label className="text-[11px] font-bold text-slate-700">
              Cargo
              <input type="text" maxLength={120} value={cabecera.cargo} onChange={(e) => cambiarCabecera('cargo', e.target.value)} className={inputClass} />
            </label>
          </fieldset>
        </div>

        <div className="flex-1 overflow-auto p-4">
          {error && (
            <div className="mb-3 p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" /> {error}
            </div>
          )}
          {loading && <p className="text-xs text-slate-500">Armando la planilla...</p>}
          {filas && !loading && (
            <>
              <p className="text-[11px] text-slate-500 mb-2 flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5" /> {filas.length} equipos cargados en el sistema
                {filas.length > PREVIEW ? ` · vista previa de los primeros ${PREVIEW}` : ''}
              </p>
              <table className="w-full text-[11px] min-w-[900px]">
                <thead className="bg-slate-100 text-left text-slate-600">
                  <tr>
                    {columnas.map((c) => (
                      <th key={c.clave} className="px-2 py-1.5 font-bold">
                        {c.titulo}
                      </th>
                    ))}
                  </tr>
                </thead>
                {gruposVista.map((g) => (
                  <tbody key={g.servicio}>
                    <tr className="bg-slate-50">
                      <th colSpan={columnas.length} scope="colgroup" className="px-2 py-1.5 text-left text-xs font-bold text-slate-800">
                        {g.servicio} <span className="font-medium text-slate-500">· {g.total} equipos</span>
                      </th>
                    </tr>
                    {g.items.map((f, i) => (
                      <tr key={`${f.numero_serie}-${i}`} className="border-t border-slate-100 align-top">
                        {columnas.map((c) => (
                          <td key={c.clave} className={`px-2 py-1.5 ${c.clave === 'numero_serie' ? 'font-mono' : ''}`}>
                            {f[c.clave] || <span className="text-slate-300">—</span>}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                ))}
              </table>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
