import React, { useEffect, useState } from 'react';
import { X, FileSpreadsheet, FileText, AlertCircle, Eye } from 'lucide-react';
import { api } from '../../services/api';
import { Branch, EquipmentMeta, PlanillaItem } from '../../types';
import { useEscapeKey } from '../common/useEscapeKey';

interface PlanillaMinisterialModalProps {
  isOpen: boolean;
  onClose: () => void;
}

/** Columnas de la planilla (mismo orden que el Excel del servidor). */
const COLUMNAS: Array<{ clave: keyof PlanillaItem; titulo: string; ancho: number }> = [
  { clave: 'servicio', titulo: 'Servicio', ancho: 28 },
  { clave: 'equipo', titulo: 'Equipo', ancho: 26 },
  { clave: 'marca', titulo: 'Marca', ancho: 18 },
  { clave: 'modelo', titulo: 'Modelo', ancho: 22 },
  { clave: 'numero_serie', titulo: 'N° de serie', ancho: 22 },
  { clave: 'tipo_mantenimiento', titulo: 'Tipo mant.', ancho: 15 },
  { clave: 'fecha_ultimo_service', titulo: 'Último service', ancho: 17 },
  { clave: 'condicion', titulo: 'Condición', ancho: 15 },
  { clave: 'cuit_propietario', titulo: 'CUIT propietario', ancho: 20 },
  { clave: 'habilitado', titulo: 'Habilitado', ancho: 14 },
  { clave: 'observaciones', titulo: 'Observaciones', ancho: 80 },
];

const PREVIEW = 40;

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
 * MNT-13 (#39): exportación de la planilla para Regulación Sanitaria. Vista
 * previa con filtros por servicio y sede; Excel generado en el servidor y PDF
 * armado en el navegador con jsPDF (se carga bajo demanda).
 */
export const PlanillaMinisterialModal: React.FC<PlanillaMinisterialModalProps> = ({ isOpen, onClose }) => {
  const [meta, setMeta] = useState<EquipmentMeta | null>(null);
  const [sedes, setSedes] = useState<Branch[]>([]);
  const [servicio, setServicio] = useState<number | ''>('');
  const [sede, setSede] = useState<number | ''>('');
  const [incluirBajas, setIncluirBajas] = useState(false);
  const [filas, setFilas] = useState<PlanillaItem[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [exportando, setExportando] = useState<'' | 'pdf' | 'xlsx'>('');
  const [error, setError] = useState<string | null>(null);
  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    api.getEquipmentMeta().then(setMeta).catch(() => setMeta(null));
    api.getBranches().then(setSedes).catch(() => setSedes([]));
  }, [isOpen]);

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

  if (!isOpen) return null;

  const fecha = new Date().toISOString().slice(0, 10);

  const exportarExcel = async () => {
    setExportando('xlsx');
    setError(null);
    try {
      descargar(await api.downloadPlanillaXlsx(filtros), `planilla-ministerial-${fecha}.xlsx`);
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
      const margin = 8;
      const anchoTotal = COLUMNAS.reduce((n, c) => n + c.ancho, 0);
      const escala = (pageW - margin * 2) / anchoTotal;
      const anchos = COLUMNAS.map((c) => c.ancho * escala);
      const lineH = 3.2;
      let pagina = 1;

      const encabezado = () => {
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(11);
        doc.text('Planilla de equipamiento biomédico — Regulación Sanitaria', margin, margin + 4);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.text(
          `Clínica Privada Vélez Sarsfield · Generada el ${new Date().toLocaleString('es-AR')} · ${filas.length} equipos`,
          margin,
          margin + 8.5
        );
        let x = margin;
        const y = margin + 12;
        doc.setFillColor(226, 232, 240);
        doc.rect(margin, y, pageW - margin * 2, 6, 'F');
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.5);
        COLUMNAS.forEach((c, i) => {
          doc.text(c.titulo, x + 1, y + 4);
          x += anchos[i];
        });
        return y + 6;
      };

      const pie = () => {
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(6.5);
        doc.text(`Página ${pagina}`, pageW - margin, pageH - 4, { align: 'right' });
      };

      let y = encabezado();
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.5);
      for (const fila of filas) {
        const celdas = COLUMNAS.map((c, i) => doc.splitTextToSize(String(fila[c.clave] ?? ''), anchos[i] - 2) as string[]);
        const alto = Math.max(...celdas.map((l) => l.length)) * lineH + 1.5;
        if (y + alto > pageH - margin - 4) {
          pie();
          doc.addPage();
          pagina++;
          y = encabezado();
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(6.5);
        }
        let x = margin;
        celdas.forEach((lineas, i) => {
          doc.text(lineas, x + 1, y + 3);
          x += anchos[i];
        });
        doc.setDrawColor(226, 232, 240);
        doc.line(margin, y + alto, pageW - margin, y + alto);
        y += alto;
      }
      pie();
      doc.save(`planilla-ministerial-${fecha}.pdf`);
    } catch (err) {
      setError((err as Error).message || 'No se pudo generar el PDF.');
    } finally {
      setExportando('');
    }
  };

  const selectClass = 'px-3 py-2 min-h-[40px] text-xs bg-white border border-slate-200 rounded-xl';

  return (
    <div role="dialog" aria-modal="true" aria-label="Exportar planilla ministerial" className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-5xl max-h-[94vh] rounded-t-2xl sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden">
        <div className="bg-gradient-to-r from-cpvs-blue to-blue-700 px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div>
            <h3 className="text-sm font-bold flex items-center gap-2">
              <FileSpreadsheet className="w-4 h-4" /> Planilla para Regulación Sanitaria
            </h3>
            <p className="text-[11px] text-blue-100">Vista previa antes de descargar. Los equipos en service muestran el taller y su contacto.</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Cerrar" className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 border-b border-slate-200 grid grid-cols-1 sm:grid-cols-4 gap-2 shrink-0">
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
                <Eye className="w-3.5 h-3.5" /> {filas.length} equipos
                {filas.length > PREVIEW ? ` · vista previa de los primeros ${PREVIEW}` : ''}
              </p>
              <table className="w-full text-[11px] min-w-[900px]">
                <thead className="bg-slate-50 text-left text-slate-600">
                  <tr>
                    {COLUMNAS.map((c) => (
                      <th key={c.clave} className="px-2 py-1.5 font-bold">
                        {c.titulo}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {filas.slice(0, PREVIEW).map((f, i) => (
                    <tr key={`${f.numero_serie}-${i}`} className="border-t border-slate-100 align-top">
                      {COLUMNAS.map((c) => (
                        <td key={c.clave} className={`px-2 py-1.5 ${c.clave === 'numero_serie' ? 'font-mono' : ''}`}>
                          {f[c.clave] || <span className="text-slate-300">—</span>}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
