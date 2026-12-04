import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Tag, Layers, Search, RefreshCw, CheckSquare, Square, Scissors, Download, Share2 } from 'lucide-react';
import QRCode from 'qrcode';
import { Equipment } from '../../types';
import { formatEquipmentCode } from './EquipmentTable';

interface LabelPrintModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipment: Equipment | null;
  batchEquipment?: Equipment[];
  allEquipment?: Equipment[];
}

interface EquipmentWithQR extends Equipment {
  qrDataUrl: string;
}

const SquareMinimalLabel: React.FC<{
  item: EquipmentWithQR;
  cutGuides?: boolean;
  isPrint?: boolean;
}> = ({ item, cutGuides = true, isPrint = false }) => {
  const shortModel = item.nombre_articulo
    .replace('Bomba de Infusión Continua ', 'Bomba ')
    .replace('Bomba de Infusión Volumétrica ', 'Bomba ')
    .replace('Respirador Volumétrico ', 'Resp. ');

  return (
    <div
      className={`cpvs-square-label bg-white text-black aspect-square flex flex-col justify-between p-2.5 sm:p-3 box-border select-none ${
        cutGuides
          ? 'border border-dashed border-slate-500 print:border-black'
          : 'border-2 border-black'
      } rounded-lg print:rounded-none ${isPrint ? 'cpvs-square-label-print' : 'shadow-xs'}`}
    >
      {/* Cabecera: CPVS + N° visible grande (sin ubicación fija porque el equipo rota) */}
      <div className="flex items-center justify-between gap-2 border-b-2 border-black pb-1 cpvs-lbl-header">
        <div className="leading-tight min-w-0">
          <span className="text-xs font-black tracking-wider uppercase text-black block cpvs-lbl-brand">
            CPVS
          </span>
          <span className="text-[10px] font-bold text-slate-700 truncate block cpvs-lbl-model">
            {shortModel}
          </span>
        </div>
        <span className="px-2 py-0.5 rounded bg-black text-white font-mono font-black text-xl sm:text-2xl leading-none tracking-tight shrink-0 cpvs-lbl-code">
          {formatEquipmentCode(item.numero_sticker)}
        </span>
      </div>

      {/* Centro absoluto: QR grande y nítido */}
      <div className="flex-1 flex items-center justify-center py-1 min-h-0">
        {item.qrDataUrl ? (
          <img
            src={item.qrDataUrl}
            alt={`QR ${item.codigo_qr}`}
            className="w-28 h-28 sm:w-32 sm:h-32 cpvs-qr-img object-contain"
          />
        ) : (
          <div className="w-28 h-28 bg-slate-100 flex items-center justify-center text-xs text-slate-400">
            QR
          </div>
        )}
      </div>

      {/* Pie protagonista: Número de Serie grande y claro */}
      <div className="border-t-2 border-black pt-1 text-center cpvs-lbl-footer">
        <p className="text-xs sm:text-sm font-mono font-black tracking-tight text-black truncate cpvs-lbl-sn">
          SN: {item.numero_serie}
        </p>
      </div>
    </div>
  );
};

export const LabelPrintModal: React.FC<LabelPrintModalProps> = ({
  isOpen,
  onClose,
  equipment,
  batchEquipment = [],
  allEquipment = [],
}) => {
  const [printMode, setPrintMode] = useState<'category' | 'custom' | 'single'>('category');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [selectedSingleEquipment, setSelectedSingleEquipment] = useState<Equipment | null>(null);
  const [selectedEquipmentIds, setSelectedEquipmentIds] = useState<Set<number>>(new Set());
  const [searchFilter, setSearchFilter] = useState<string>('');
  const [labelsWithQR, setLabelsWithQR] = useState<EquipmentWithQR[]>([]);
  const [loadingQRs, setLoadingQRs] = useState<boolean>(true);
  const [labelSize, setLabelSize] = useState<'standard' | 'compact'>('standard');
  const [cutGuides, setCutGuides] = useState<boolean>(true);
  const [exporting, setExporting] = useState<boolean>(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const shortModelName = (name: string) =>
    name
      .replace('Bomba de Infusión Continua ', 'Bomba ')
      .replace('Bomba de Infusión Volumétrica ', 'Bomba ')
      .replace('Respirador Volumétrico ', 'Resp. ');

  const exportPdf = async (share = false) => {
    if (labelsWithQR.length === 0) return;
    setExporting(true);
    setExportError(null);

    try {
      const { jsPDF } = await import('jspdf');
      const doc = new jsPDF({ unit: 'mm', format: 'a4', orientation: 'portrait' });

      const pageW = 210;
      const pageH = 297;
      const margin = 10;
      const size = labelSize === 'standard' ? 50 : 40;
      const gap = labelSize === 'standard' ? 5 : 4;
      const cols = Math.max(1, Math.floor((pageW - margin * 2 + gap) / (size + gap)));
      const rows = Math.max(1, Math.floor((pageH - margin * 2 + gap) / (size + gap)));
      const perPage = cols * rows;

      labelsWithQR.forEach((item, index) => {
        if (index > 0 && index % perPage === 0) doc.addPage();

        const position = index % perPage;
        const col = position % cols;
        const row = Math.floor(position / cols);
        const x = margin + col * (size + gap);
        const y = margin + row * (size + gap);

        // Marco de la etiqueta
        doc.setDrawColor(100, 116, 139);
        doc.setLineWidth(0.2);
        doc.rect(x, y, size, size);

        // Cabecera CPVS
        doc.setTextColor(0, 0, 0);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(size >= 50 ? 7 : 5.5);
        doc.text('CPVS · BIOMÉDICO', x + size / 2, y + 3.6, { align: 'center' });
        doc.setLineWidth(0.3);
        doc.line(x + 2, y + 4.6, x + size - 2, y + 4.6);

        // QR
        const qrSize = size * 0.46;
        const qrX = x + (size - qrSize) / 2;
        const qrY = y + 5.6;
        if (item.qrDataUrl) {
          doc.addImage(item.qrDataUrl, 'PNG', qrX, qrY, qrSize, qrSize);
        }

        // Modelo
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(size >= 50 ? 5.5 : 4.5);
        const modelLine = doc.splitTextToSize(shortModelName(item.nombre_articulo), size - 4)[0] || '';
        doc.text(modelLine, x + size / 2, qrY + qrSize + 3, { align: 'center' });

        // Código (sticker) sobre fondo negro
        const codeText = formatEquipmentCode(item.numero_sticker);
        const codeFont = size >= 50 ? 12 : 10;
        doc.setFontSize(codeFont);
        const codeW = Math.min(size - 4, doc.getTextWidth(codeText) + 4);
        const codeH = codeFont * 0.5;
        const codeX = x + (size - codeW) / 2;
        const codeY = qrY + qrSize + 4.5;
        doc.setFillColor(0, 0, 0);
        doc.roundedRect(codeX, codeY, codeW, codeH, 0.8, 0.8, 'F');
        doc.setTextColor(255, 255, 255);
        doc.text(codeText, x + size / 2, codeY + codeH * 0.72, { align: 'center' });

        // Serie
        doc.setTextColor(0, 0, 0);
        doc.setFont('courier', 'bold');
        doc.setFontSize(size >= 50 ? 6.5 : 5.5);
        doc.text(`SN: ${item.numero_serie}`, x + size / 2, y + size - 2.2, {
          align: 'center',
          maxWidth: size - 3,
        });
      });

      const fileName = `etiquetas-cpvs-${new Date().toISOString().slice(0, 10)}.pdf`;
      const blob = doc.output('blob');

      if (share) {
        try {
          const file = new File([blob], fileName, { type: 'application/pdf' });
          const nav = navigator as Navigator & { canShare?: (data?: ShareData) => boolean };
          const canShareFiles =
            typeof navigator.share === 'function' && (!nav.canShare || nav.canShare({ files: [file] }));

          if (canShareFiles) {
            await navigator.share({
              files: [file],
              title: 'Etiquetas CPVS',
              text: 'Etiquetas de equipamiento biomédico — CPVS',
            });
            return;
          }
        } catch {
          // Si el usuario cancela o el navegador no soporta archivos, se descarga.
        }
      }

      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    } catch (error) {
      console.error('[LabelPrintModal] Error generando PDF', error);
      setExportError('No se pudo generar el PDF. Probá con "Imprimir" o desde una computadora.');
    } finally {
      setExporting(false);
    }
  };

  const fullList = useMemo(() => {
    return allEquipment.length > 0 ? allEquipment : batchEquipment;
  }, [allEquipment, batchEquipment]);

  const availableCategories = useMemo(() => {
    const map = new Map<string, { key: string; name: string; count: number }>();
    fullList.forEach((eq) => {
      const cat = eq.categoria || 'OTRO';
      const name =
        eq.categoria_nombre ||
        (cat === 'BOMBA_INFUSION'
          ? 'Bombas de Infusión'
          : cat === 'RESPIRADOR'
            ? 'Respiradores Volumétricos'
            : 'Otros Equipos');
      if (!map.has(cat)) {
        map.set(cat, { key: cat, name, count: 0 });
      }
      map.get(cat)!.count++;
    });
    return Array.from(map.values());
  }, [fullList]);

  useEffect(() => {
    if (isOpen) {
      if (equipment) {
        setPrintMode('single');
        setSelectedSingleEquipment(equipment);
        setSelectedEquipmentIds(new Set([equipment.id_equipo]));
      } else {
        setPrintMode('category');
        setSelectedCategory('ALL');
        setSelectedEquipmentIds(new Set(fullList.map((e) => e.id_equipo)));
      }
      setSearchFilter('');
      setExportError(null);
    }
  }, [isOpen, equipment, fullList]);

  const targetEquipmentList = useMemo(() => {
    if (printMode === 'single') {
      return selectedSingleEquipment ? [selectedSingleEquipment] : [];
    }
    if (printMode === 'category') {
      if (selectedCategory === 'ALL') return fullList;
      return fullList.filter((eq) => (eq.categoria || 'OTRO') === selectedCategory);
    }
    if (printMode === 'custom') {
      return fullList.filter((eq) => selectedEquipmentIds.has(eq.id_equipo));
    }
    return fullList;
  }, [printMode, selectedCategory, selectedSingleEquipment, selectedEquipmentIds, fullList]);

  useEffect(() => {
    if (!isOpen) return;

    let isMounted = true;
    const generateQRs = async () => {
      setLoadingQRs(true);
      const itemsWithQR: EquipmentWithQR[] = await Promise.all(
        targetEquipmentList.map(async (eq) => {
          try {
            const qrDataUrl = await QRCode.toDataURL(eq.codigo_qr, {
              width: 260,
              margin: 2,
              errorCorrectionLevel: 'M',
              color: {
                dark: '#000000',
                light: '#ffffff',
              },
            });
            return { ...eq, qrDataUrl };
          } catch {
            return { ...eq, qrDataUrl: '' };
          }
        })
      );

      if (isMounted) {
        setLabelsWithQR(itemsWithQR);
        setLoadingQRs(false);
      }
    };

    generateQRs();
    return () => {
      isMounted = false;
    };
  }, [isOpen, targetEquipmentList]);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) onClose();
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  const toggleSelectEquipment = (id: number) => {
    const updated = new Set(selectedEquipmentIds);
    if (updated.has(id)) updated.delete(id);
    else updated.add(id);
    setSelectedEquipmentIds(updated);
  };

  const filteredSearchList = useMemo(() => {
    if (!searchFilter.trim()) return fullList;
    const term = searchFilter.toLowerCase().trim();
    return fullList.filter(
      (eq) =>
        eq.numero_sticker?.toLowerCase().includes(term) ||
        eq.numero_serie.toLowerCase().includes(term) ||
        eq.nombre_articulo.toLowerCase().includes(term)
    );
  }, [fullList, searchFilter]);

  if (!isOpen) return null;

  const sizeMm = labelSize === 'standard' ? 50 : 40;
  const colsCount = labelsWithQR.length === 1 ? 1 : labelSize === 'standard' ? 3 : 4;

  return (
    <>
      {/* Estilos específicos de impresión A4 multi-página limpia */}
      <style>{`
        .cpvs-print-portal {
          display: none;
        }
        @media print {
          @page {
            size: A4 portrait;
            margin: 10mm;
          }
          body > #root {
            display: none !important;
          }
          .cpvs-print-portal {
            display: block !important;
            background: #ffffff !important;
            width: 100% !important;
          }
          .cpvs-print-grid {
            display: grid !important;
            grid-template-columns: repeat(${colsCount}, ${sizeMm}mm) !important;
            gap: ${labelSize === 'standard' ? '5mm' : '4mm'} !important;
            justify-content: ${labelsWithQR.length === 1 ? 'start' : 'center'} !important;
          }
          .cpvs-square-label-print {
            width: ${sizeMm}mm !important;
            height: ${sizeMm}mm !important;
            break-inside: avoid !important;
            page-break-inside: avoid !important;
            padding: ${labelSize === 'standard' ? '2.5mm' : '2mm'} !important;
            box-sizing: border-box !important;
            background: #ffffff !important;
            color: #000000 !important;
            border: ${cutGuides ? '0.6pt dashed #64748b' : '1pt solid #000000'} !important;
          }
          .cpvs-square-label-print .cpvs-qr-img {
            width: ${labelSize === 'standard' ? '26mm' : '20mm'} !important;
            height: ${labelSize === 'standard' ? '26mm' : '20mm'} !important;
            max-width: none !important;
          }
          .cpvs-square-label-print .cpvs-lbl-header {
            padding-bottom: 1mm !important;
            border-bottom: 1pt solid #000000 !important;
          }
          .cpvs-square-label-print .cpvs-lbl-brand {
            font-size: ${labelSize === 'standard' ? '8.5pt' : '7pt'} !important;
          }
          .cpvs-square-label-print .cpvs-lbl-model {
            font-size: ${labelSize === 'standard' ? '7pt' : '5.5pt'} !important;
          }
          .cpvs-square-label-print .cpvs-lbl-code {
            font-size: ${labelSize === 'standard' ? '14pt' : '11pt'} !important;
            padding: 0.8mm 1.6mm !important;
            background: #000000 !important;
            color: #ffffff !important;
            -webkit-print-color-adjust: exact !important;
            print-color-adjust: exact !important;
          }
          .cpvs-square-label-print .cpvs-lbl-footer {
            padding-top: 1mm !important;
            border-top: 1pt solid #000000 !important;
          }
          .cpvs-square-label-print .cpvs-lbl-sn {
            font-size: ${labelSize === 'standard' ? '9.5pt' : '7.5pt'} !important;
            font-weight: 900 !important;
            color: #000000 !important;
          }
        }
      `}</style>

      {/* Portal directo a document.body para impresión multi-página sin recortes */}
      {createPortal(
        <div className="cpvs-print-portal">
          <div className="cpvs-print-grid">
            {labelsWithQR.map((item) => (
              <SquareMinimalLabel key={item.id_equipo} item={item} cutGuides={cutGuides} isPrint />
            ))}
          </div>
        </div>,
        document.body
      )}

      {/* Modal Preview Interactivo */}
      <div role="dialog" aria-modal="true" aria-label="Etiquetas y códigos QR" className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs no-print">
        <div
          className="bg-white rounded-2xl shadow-2xl border border-slate-200/80 max-w-4xl w-full overflow-hidden flex flex-col max-h-[94vh]"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="bg-gradient-to-r from-slate-900 via-cpvs-navy to-cpvs-blue p-4 sm:p-5 text-white flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-white/10 flex items-center justify-center border border-white/20 shrink-0">
                <Tag className="w-5 h-5 text-cpvs-cyan" />
              </div>
              <div className="min-w-0">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-300 block">
                  Etiquetas Cuadradas Minimalistas · A4
                </span>
                <h2 className="text-sm sm:text-lg font-black tracking-tight text-white truncate">
                  Impresión y Generación de QR
                </h2>
              </div>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="text-white/70 hover:text-white p-1.5 rounded-lg hover:bg-white/10 cursor-pointer shrink-0"
              aria-label="Cerrar modal"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {/* Barra de Modos y Opciones de Impresión */}
          <div className="bg-slate-50 border-b border-slate-200 p-3 sm:px-5 flex flex-wrap items-center justify-between gap-2.5 text-xs shrink-0">
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-xl border border-slate-200 bg-white p-0.5 shadow-2xs overflow-x-auto max-w-full">
                <button
                  type="button"
                  onClick={() => setPrintMode('category')}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    printMode === 'category' ? 'bg-cpvs-blue text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Layers className="w-3.5 h-3.5" />
                  <span>Categoría ({availableCategories.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('custom')}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    printMode === 'custom' ? 'bg-cpvs-blue text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <CheckSquare className="w-3.5 h-3.5" />
                  <span>Elegir ({selectedEquipmentIds.size})</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintMode('single')}
                  className={`px-2.5 sm:px-3 py-1.5 rounded-lg font-bold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    printMode === 'single' ? 'bg-cpvs-blue text-white' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Individual</span>
                </button>
              </div>

              {/* Tamaño Cuadrado 1:1 */}
              <div className="inline-flex items-center gap-1 bg-white border border-slate-200 rounded-lg px-2 py-1 text-slate-600">
                <button
                  type="button"
                  onClick={() => setLabelSize('standard')}
                  className={`text-[11px] font-bold px-2 py-0.5 rounded cursor-pointer ${
                    labelSize === 'standard' ? 'bg-blue-50 text-cpvs-blue' : 'hover:text-slate-900'
                  }`}
                >
                  50×50 mm
                </button>
                <span className="text-slate-300">|</span>
                <button
                  type="button"
                  onClick={() => setLabelSize('compact')}
                  className={`text-[11px] font-bold px-2 py-0.5 rounded cursor-pointer ${
                    labelSize === 'compact' ? 'bg-blue-50 text-cpvs-blue' : 'hover:text-slate-900'
                  }`}
                >
                  40×40 mm
                </button>
              </div>

              <button
                type="button"
                onClick={() => setCutGuides(!cutGuides)}
                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border text-[11px] font-bold cursor-pointer ${
                  cutGuides
                    ? 'bg-white border-cpvs-blue/40 text-cpvs-blue'
                    : 'bg-white border-slate-200 text-slate-600'
                }`}
                title="Alternar entre guías punteadas de recorte o marco sólido"
              >
                <Scissors className="w-3.5 h-3.5" />
                <span>{cutGuides ? 'Guía de corte' : 'Marco sólido'}</span>
              </button>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => exportPdf(true)}
                disabled={loadingQRs || targetEquipmentList.length === 0 || exporting}
                title="Compartir PDF (Android)"
                className="inline-flex items-center justify-center p-2 rounded-xl text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-cpvs-blue" />
              </button>

              <button
                type="button"
                onClick={() => exportPdf(false)}
                disabled={loadingQRs || targetEquipmentList.length === 0 || exporting}
                className="inline-flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-bold text-slate-800 bg-white border border-slate-300 hover:bg-slate-100 shadow-sm disabled:opacity-50 cursor-pointer"
              >
                <Download className="w-4 h-4 text-cpvs-blue" />
                <span>{exporting ? 'Generando…' : 'PDF'}</span>
              </button>

              <button
                type="button"
                onClick={() => window.print()}
                disabled={loadingQRs || targetEquipmentList.length === 0}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold text-white bg-slate-900 hover:bg-black shadow-md disabled:opacity-50 cursor-pointer"
              >
                <Printer className="w-4 h-4 text-cpvs-cyan" />
                <span>Imprimir ({labelsWithQR.length})</span>
              </button>
            </div>
          </div>

          {/* Subpaneles de Filtro */}
          <div>
            {printMode === 'category' && (
              <div className="p-3 sm:px-5 bg-slate-100/70 border-b border-slate-200 flex flex-wrap items-center gap-2 text-xs">
                <span className="font-semibold text-slate-600">Lote:</span>
                <button
                  type="button"
                  onClick={() => setSelectedCategory('ALL')}
                  className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                    selectedCategory === 'ALL'
                      ? 'bg-cpvs-blue text-white'
                      : 'bg-white text-slate-700 border border-slate-200'
                  }`}
                >
                  Todos ({fullList.length})
                </button>
                {availableCategories.map((cat) => (
                  <button
                    key={cat.key}
                    type="button"
                    onClick={() => setSelectedCategory(cat.key)}
                    className={`px-2.5 py-1 rounded-lg text-xs font-bold cursor-pointer ${
                      selectedCategory === cat.key
                        ? 'bg-cpvs-blue text-white'
                        : 'bg-white text-slate-700 border border-slate-200'
                    }`}
                  >
                    {cat.name} ({cat.count})
                  </button>
                ))}
              </div>
            )}

            {printMode === 'custom' && (
              <>
                <div className="p-3 sm:px-5 bg-blue-50/50 border-b border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <div className="flex items-center gap-2 flex-wrap">
                    <button
                      type="button"
                      onClick={() => setSelectedEquipmentIds(new Set(fullList.map((e) => e.id_equipo)))}
                      className="font-bold text-cpvs-blue hover:underline cursor-pointer"
                    >
                      Marcar Todos
                    </button>
                    <span className="text-slate-300">|</span>
                    <button
                      type="button"
                      onClick={() => setSelectedEquipmentIds(new Set())}
                      className="font-bold text-slate-600 hover:underline cursor-pointer"
                    >
                      Desmarcar
                    </button>
                    <span className="text-slate-400 font-mono text-[11px]">
                      ({selectedEquipmentIds.size} de {fullList.length})
                    </span>
                  </div>
                  <div className="relative w-full sm:w-60">
                    <input
                      type="text"
                      placeholder="Filtrar por número, serie..."
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  </div>
                </div>

                <div className="max-h-32 overflow-y-auto bg-slate-50 border-b border-slate-200 p-2 grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                  {filteredSearchList.map((eq) => {
                    const isChecked = selectedEquipmentIds.has(eq.id_equipo);
                    return (
                      <div
                        key={eq.id_equipo}
                        onClick={() => toggleSelectEquipment(eq.id_equipo)}
                        className={`p-2 rounded-lg border text-xs flex items-center gap-2 cursor-pointer ${
                          isChecked
                            ? 'bg-blue-50/80 border-cpvs-blue/40 text-slate-900 font-semibold'
                            : 'bg-white border-slate-200 text-slate-600'
                        }`}
                      >
                        {isChecked ? (
                          <CheckSquare className="w-4 h-4 text-cpvs-blue shrink-0" />
                        ) : (
                          <Square className="w-4 h-4 text-slate-300 shrink-0" />
                        )}
                        <span className="font-mono font-bold shrink-0">{formatEquipmentCode(eq.numero_sticker)}</span>
                        <span className="truncate">{eq.nombre_articulo}</span>
                      </div>
                    );
                  })}
                </div>
              </>
            )}

            {printMode === 'single' && (
              <>
                <div className="p-3 sm:px-5 bg-blue-50/60 border-b border-blue-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
                  <span className="font-semibold text-slate-800">Elegí el equipo para imprimir su etiqueta cuadrada:</span>
                  <div className="relative w-full sm:w-64">
                    <input
                      type="text"
                      placeholder="Ej. 14, R-01, LX-2024..."
                      value={searchFilter}
                      onChange={(e) => setSearchFilter(e.target.value)}
                      className="w-full pl-8 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-lg"
                    />
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
                  </div>
                </div>
                {searchFilter.trim() !== '' && (
                  <div className="max-h-32 overflow-y-auto bg-slate-50 border-b border-slate-200 p-2 space-y-1">
                    {filteredSearchList.slice(0, 6).map((eq) => (
                      <button
                        key={eq.id_equipo}
                        type="button"
                        onClick={() => {
                          setSelectedSingleEquipment(eq);
                          setSearchFilter('');
                        }}
                        className="w-full text-left p-1.5 px-3 rounded-lg bg-white hover:bg-blue-50 border border-slate-200 text-xs flex items-center justify-between cursor-pointer"
                      >
                        <span className="font-bold text-slate-800">
                          {formatEquipmentCode(eq.numero_sticker)} - {eq.nombre_articulo}
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">SN: {eq.numero_serie}</span>
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Vista Previa de Etiquetas Cuadradas */}
          <div className="p-4 sm:p-6 overflow-y-auto bg-slate-100/70 flex-1">
            {loadingQRs ? (
              <div className="py-16 text-center space-y-3">
                <div className="w-8 h-8 border-3 border-cpvs-blue/30 border-t-cpvs-blue rounded-full animate-spin mx-auto" />
                <p className="text-xs text-slate-500 font-medium">Generando códigos QR...</p>
              </div>
            ) : labelsWithQR.length === 0 ? (
              <div className="py-12 text-center text-slate-400 text-xs">
                No hay equipos seleccionados para imprimir.
              </div>
            ) : (
              <div
                className={`grid gap-4 justify-items-center ${
                  labelsWithQR.length === 1
                    ? 'grid-cols-1 max-w-[260px] mx-auto'
                    : labelSize === 'standard'
                      ? 'grid-cols-1 sm:grid-cols-2 md:grid-cols-3'
                      : 'grid-cols-2 sm:grid-cols-3 md:grid-cols-4'
                }`}
              >
                {labelsWithQR.map((item) => (
                  <div key={item.id_equipo} className={labelSize === 'standard' ? 'w-full max-w-[235px]' : 'w-full max-w-[195px]'}>
                    <SquareMinimalLabel item={item} cutGuides={cutGuides} />
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Footer */}
          <div className="p-3 sm:px-5 bg-white border-t border-slate-200 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 shrink-0">
            <span className="text-[11px] font-medium">
              {exportError ? (
                <span className="text-red-600 font-semibold">{exportError}</span>
              ) : (
                <>
                  {labelsWithQR.length} etiqueta(s) cuadradas ({sizeMm}×{sizeMm} mm · {colsCount} por fila en A4).
                  {' '}En Android usá <strong>PDF</strong> si el diálogo de impresión no abre.
                </>
              )}
            </span>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-100 rounded-xl cursor-pointer"
            >
              Cerrar
            </button>
          </div>
        </div>
      </div>
    </>
  );
};
