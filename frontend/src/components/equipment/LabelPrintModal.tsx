import React, { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { X, Printer, Tag, Layers, Search, RefreshCw, CheckSquare, Square, Scissors } from 'lucide-react';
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

  const shortService = item.nombre_servicio_propietario
    .replace('Terapia Pediátrica (UTIP)', 'UTIP')
    .replace('Neonatología (UTIN)', 'Neonatología')
    .replace('Guardia Central y Shockroom', 'Guardia')
    .replace('Taller / Mantenimiento', 'Taller');

  return (
    <div
      className={`cpvs-square-label bg-white text-black aspect-square flex flex-col justify-between p-3 box-border select-none ${
        cutGuides
          ? 'border border-dashed border-slate-500 print:border-black'
          : 'border-2 border-black'
      } rounded-lg print:rounded-none ${isPrint ? 'cpvs-square-label-print' : 'shadow-xs'}`}
    >
      {/* Cabecera clara y legible */}
      <div className="flex items-center justify-between gap-1.5 border-b border-black pb-1.5 cpvs-lbl-header">
        <span className="text-[11px] font-black tracking-wider uppercase text-black shrink-0">
          CPVS
        </span>
        <span className="text-[11px] font-extrabold text-black truncate text-right">
          {shortService}
        </span>
      </div>

      {/* Centro aprovechando todo el ancho: Código gigante + QR grande */}
      <div className="flex-1 grid grid-cols-2 items-center gap-2 py-1.5 min-h-0">
        <div className="flex flex-col items-center justify-center text-center min-w-0">
          <span className="text-[9px] font-bold uppercase tracking-wider text-slate-600 cpvs-lbl-micro">
            EQUIPO
          </span>
          <div className="font-mono font-black text-3xl sm:text-[34px] leading-none tracking-tight text-black my-0.5 cpvs-lbl-code break-all">
            {formatEquipmentCode(item.numero_sticker)}
          </div>
          <span className="text-[8.5px] font-bold uppercase tracking-wide text-slate-600 cpvs-lbl-micro">
            Escanear QR
          </span>
        </div>

        <div className="flex items-center justify-center bg-white">
          {item.qrDataUrl ? (
            <img
              src={item.qrDataUrl}
              alt={`QR ${item.codigo_qr}`}
              className="w-full max-w-[96px] aspect-square cpvs-qr-img object-contain"
            />
          ) : (
            <div className="w-20 h-20 bg-slate-100 flex items-center justify-center text-xs text-slate-400">
              QR
            </div>
          )}
        </div>
      </div>

      {/* Pie grande y nítido: Modelo + Serie */}
      <div className="border-t border-black pt-1.5 text-center leading-snug cpvs-lbl-footer">
        <p className="text-[11px] font-extrabold text-black truncate cpvs-lbl-model">{shortModel}</p>
        <p className="text-[10px] font-mono font-bold text-slate-800 truncate cpvs-lbl-sn">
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

  const fullList = useMemo(() => {
    return allEquipment.length > 0 ? allEquipment : batchEquipment;
  }, [allEquipment, batchEquipment]);

  const availableCategories = useMemo(() => {
    const map = new Map<string, { key: string; name: string; count: number }>();
    fullList.forEach((eq) => {
      const cat = eq.categoria || 'OTRO';
      const name =
        cat === 'BOMBA_INFUSION'
          ? 'Bombas de Infusión'
          : cat === 'RESPIRADOR'
            ? 'Respiradores Volumétricos'
            : 'Otros Equipos';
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
            width: ${labelSize === 'standard' ? '22mm' : '17mm'} !important;
            height: ${labelSize === 'standard' ? '22mm' : '17mm'} !important;
            max-width: none !important;
          }
          .cpvs-square-label-print .cpvs-lbl-header {
            font-size: ${labelSize === 'standard' ? '7.5pt' : '6pt'} !important;
            padding-bottom: 1mm !important;
          }
          .cpvs-square-label-print .cpvs-lbl-header span {
            font-size: ${labelSize === 'standard' ? '7.5pt' : '6pt'} !important;
          }
          .cpvs-square-label-print .cpvs-lbl-code {
            font-size: ${labelSize === 'standard' ? '20pt' : '15pt'} !important;
            line-height: 1 !important;
          }
          .cpvs-square-label-print .cpvs-lbl-micro {
            font-size: ${labelSize === 'standard' ? '5.5pt' : '4.5pt'} !important;
          }
          .cpvs-square-label-print .cpvs-lbl-footer {
            padding-top: 1mm !important;
          }
          .cpvs-square-label-print .cpvs-lbl-model {
            font-size: ${labelSize === 'standard' ? '7.5pt' : '6pt'} !important;
          }
          .cpvs-square-label-print .cpvs-lbl-sn {
            font-size: ${labelSize === 'standard' ? '7pt' : '5.5pt'} !important;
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
      <div className="fixed inset-0 z-50 flex items-center justify-center p-2 sm:p-4 bg-slate-900/60 backdrop-blur-xs no-print">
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
              {labelsWithQR.length} etiqueta(s) cuadradas ({sizeMm}×{sizeMm} mm · {colsCount} por fila en A4).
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
