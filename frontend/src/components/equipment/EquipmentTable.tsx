import React, { useState, useMemo, useEffect } from 'react';
import { 
  Search, 
  X, 
  MapPin, 
  Building, 
  QrCode, 
  ChevronDown,
  Zap,
  RotateCcw,
  Tag,
  Printer,
  ShieldCheck,
  Clock,
  Sparkles,
  Filter,
  CheckCircle2,
  CheckCircle,
  Plus,
  Pencil,
  AlertTriangle,
  Truck,
  PackageCheck,
  Repeat,
  History as HistoryIcon,
} from 'lucide-react';
import { Equipment, EstadoOperativo } from '../../types';
import { CodigoEquipo } from './CodigoEquipo';
import { InfoTip } from '../common/InfoTip';

export const formatEquipmentCode = (sticker: string | null | undefined): string => {
  if (!sticker) return '—';
  if (sticker.startsWith('R-') || sticker.startsWith('B-') || sticker.startsWith('#')) return sticker;
  return /^\d+$/.test(sticker) ? `#${sticker.padStart(2, '0')}` : sticker;
};

const PAGE_SIZE = 25;

interface EquipmentTableProps {
  equipment: Equipment[];
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  selectedCategory: string;
  setSelectedCategory: (cat: string) => void;
  onSelectEquipment?: (eq: Equipment) => void;
  onOpenLoanModal?: (eq?: Equipment) => void;
  onOpenReturnModal?: (eq: Equipment) => void;
  /** MNT-04: reportar falla y bloquear el equipo. */
  onOpenFaultModal?: (eq: Equipment) => void;
  /** MNT-05: derivar al taller un equipo con falla reportada. */
  onOpenDispatchModal?: (eq: Equipment) => void;
  /** MNT-06: recibir del taller con validación de serie. */
  onOpenWorkshopReturnModal?: (eq: Equipment) => void;
  onOpenLabelModal?: (eq?: Equipment, batch?: Equipment[]) => void;
  isAdmin?: boolean;
  onOpenCreateEquipment?: () => void;
  onOpenEditEquipment?: (eq: Equipment) => void;
  /** MNT-09: línea de tiempo del equipo. */
  onOpenHistory?: (eq: Equipment) => void;
  /** MNT-13: exportar la planilla ministerial. */
  onOpenPlanilla?: () => void;
}

/** MNT-11: fecha AAAA-MM-DD como DD/MM/AAAA. */
const formatFechaCorta = (value: string): string => {
  const [y, m, d] = value.slice(0, 10).split('-');
  return y && m && d ? `${d}/${m}/${y}` : value;
};

export const EquipmentTable: React.FC<EquipmentTableProps> = ({
  equipment,
  searchQuery,
  setSearchQuery,
  selectedCategory,
  setSelectedCategory,
  onSelectEquipment,
  onOpenLoanModal,
  onOpenReturnModal,
  onOpenFaultModal,
  onOpenDispatchModal,
  onOpenWorkshopReturnModal,
  onOpenLabelModal,
  isAdmin = false,
  onOpenCreateEquipment,
  onOpenEditEquipment,
  onOpenHistory,
  onOpenPlanilla,
}) => {
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedService, setSelectedService] = useState<string>('ALL');
  // MNT-12: habilitación ministerial ('ALL', '1' habilitados, '0' en trámite)
  const [selectedHabilitacion, setSelectedHabilitacion] = useState<string>('ALL');
  const [isMobileFilterExpanded, setIsMobileFilterExpanded] = useState<boolean>(false);
  // Paginación incremental: evita renderizar (y scrollear) las 64+ filas de una sola vez
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const activeDropdownCount = (selectedCategory !== 'ALL' ? 1 : 0) + 
                              (selectedStatus !== 'ALL' ? 1 : 0) + 
                              (selectedService !== 'ALL' ? 1 : 0) +
                              (selectedHabilitacion !== 'ALL' ? 1 : 0);

  // Obtener categorías únicas dinámicamente de los datos reales
  const uniqueCategories = useMemo(() => {
    const map = new Map<string, { id: string; label: string; count: number }>();
    equipment.forEach(item => {
      const catId = item.categoria || 'OTRO';
      const label =
        item.categoria_nombre ||
        (catId === 'BOMBA_INFUSION'
          ? 'Bombas de Infusión'
          : catId === 'RESPIRADOR'
            ? 'Respiradores Volumétricos'
            : item.nombre_articulo);
      const current = map.get(catId) || { id: catId, label, count: 0 };
      current.count += 1;
      map.set(catId, current);
    });
    return Array.from(map.values());
  }, [equipment]);

  // Obtener servicios únicos dinámicamente
  const uniqueServices = useMemo(() => {
    const set = new Set<string>();
    equipment.forEach(e => {
      if (e.nombre_servicio_propietario) set.add(e.nombre_servicio_propietario);
    });
    return Array.from(set).sort();
  }, [equipment]);

  // Filtrado reactivo multidimensional
  const filteredEquipment = useMemo(() => {
    return equipment.filter((item) => {
      // Filtro de Categoría
      if (selectedCategory !== 'ALL' && item.categoria !== selectedCategory) return false;

      // Filtro de Estado
      if (selectedStatus !== 'ALL' && item.estado_operativo !== selectedStatus) return false;

      // Filtro de Servicio Propietario
      if (selectedService !== 'ALL' && item.nombre_servicio_propietario !== selectedService) return false;

      // Filtro de Habilitación Ministerial (MNT-12)
      if (selectedHabilitacion !== 'ALL' && (Number(item.habilitado_ministerio) === 1 ? '1' : '0') !== selectedHabilitacion) return false;

      // Búsqueda de texto (Sticker, Serial, QR, Habitación, Servicio)
      if (searchQuery.trim() !== '') {
        const q = searchQuery.toLowerCase().trim();
        const matchSticker = item.numero_sticker?.toLowerCase().includes(q);
        const matchSerial = item.numero_serie.toLowerCase().includes(q);
        const matchQR = item.codigo_qr.toLowerCase().includes(q);
        const matchUbicacion = item.nombre_ubicacion_actual.toLowerCase().includes(q);
        const matchServicio = item.nombre_servicio_propietario.toLowerCase().includes(q);
        return matchSticker || matchSerial || matchQR || matchUbicacion || matchServicio;
      }

      return true;
    });
  }, [equipment, selectedCategory, selectedStatus, selectedService, selectedHabilitacion, searchQuery]);

  // Al cambiar filtros o búsqueda se vuelve a la primera página
  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [selectedCategory, selectedStatus, selectedService, selectedHabilitacion, searchQuery]);

  const visibleEquipment = filteredEquipment.slice(0, visibleCount);
  const remainingCount = filteredEquipment.length - visibleEquipment.length;

  const hasActiveFilters =
    selectedCategory !== 'ALL' || selectedStatus !== 'ALL' || selectedService !== 'ALL' || selectedHabilitacion !== 'ALL' || searchQuery.trim() !== '';

  const clearAllFilters = () => {
    setSelectedCategory('ALL');
    setSelectedStatus('ALL');
    setSelectedService('ALL');
    setSelectedHabilitacion('ALL');
    setSearchQuery('');
  };

  const getStatusBadge = (status: EstadoOperativo) => {
    switch (status) {
      case 'DISPONIBLE':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200/80 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500"></span>
            Disponible
          </span>
        );
      case 'EN_USO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-blue-50 text-blue-700 border border-blue-200/80 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-blue-500"></span>
            En Paciente
          </span>
        );
      case 'EN_MANTENIMIENTO':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-amber-500"></span>
            En Taller
          </span>
        );
      case 'DE_BAJA':
        return (
          <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 border border-rose-200/80 whitespace-nowrap">
            <span className="w-1.5 h-1.5 rounded-full bg-rose-500"></span>
            De Baja
          </span>
        );
    }
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* ======================================================== */}
      {/* BARRA DE HERRAMIENTAS Y ACCIONES RÁPIDAS                 */}
      {/* ======================================================== */}
      <div className="p-4 sm:p-5 border-b border-slate-100 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Título y Conteo */}
          <div>
            <div className="flex items-center gap-2 flex-wrap sm:flex-nowrap">
              <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
                Inventario Maestro de Equipos
              </h2>
              <span className="text-xs font-mono font-bold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 whitespace-nowrap shrink-0">
                {filteredEquipment.length} de {equipment.length}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Identificación dual (Sticker + QR) con trazabilidad y bioseguridad en tiempo real.
            </p>
          </div>

          {/* Botones de Acción Global Rápida */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onOpenPlanilla && (
              <button
                onClick={onOpenPlanilla}
                className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 shadow-2xs transition-all active:scale-95 cursor-pointer"
                title="Exportar la planilla para Regulación Sanitaria (PDF o Excel)"
              >
                <span>Exportar planilla</span>
              <InfoTip texto="Descarga en PDF o Excel la planilla de equipos para Regulación Sanitaria (Ministerio de Salud)." /></button>
            )}
            {isAdmin && (
              <button
                onClick={() => onOpenCreateEquipment?.()}
                className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-cpvs-blue bg-blue-50 border border-blue-200 hover:bg-cpvs-blue hover:text-white shadow-2xs transition-all active:scale-95 cursor-pointer"
                title="Registrar nuevo equipo en inventario"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Nuevo Equipo</span>
              <InfoTip texto="Da de alta un equipo en el inventario con su serie, modelo y servicio. Se le genera su etiqueta con código QR." /></button>
            )}

            <button
              onClick={() => onOpenLabelModal?.(undefined, filteredEquipment)}
              className="relative inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold text-slate-700 bg-white border border-slate-200/90 hover:bg-slate-50 hover:text-cpvs-blue shadow-2xs transition-all active:scale-95 cursor-pointer"
              title="Generar e imprimir etiquetas físicas para los equipos filtrados"
            >
              <Printer className="w-3.5 h-3.5 text-slate-500" />
              <span>Imprimir</span>
            <InfoTip texto="Genera las etiquetas con código QR de los equipos que estás viendo, para imprimirlas y pegarlas en cada equipo." /></button>

            <button
              onClick={() => onOpenLoanModal?.()}
              className="relative inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-cpvs-blue to-cpvs-cyan hover:from-blue-700 hover:to-teal-600 shadow-sm hover:shadow transition-all active:scale-95 cursor-pointer"
            >
              <Zap className="w-3.5 h-3.5 text-amber-300" />
              <span>+ Asignar equipo a sala</span>
            <InfoTip texto="Lleva un equipo disponible a una habitación o cama y deja registrado quién lo envió. Queda en uso hasta su reingreso." /></button>
          </div>
        </div>

        {/* Controles de Filtrado */}
        <div className="pt-2 border-t border-slate-100 space-y-2">
          {/* Fila Exclusiva Mobile (sm:hidden): Buscador Principal + Botón Compacto de Filtros */}
          <div className="flex sm:hidden items-center gap-2">
            <div className="relative flex-1">
              <input
                type="text"
                placeholder="Buscar código, serie, sala..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-7 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue focus:bg-white transition-all shadow-2xs"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setIsMobileFilterExpanded(!isMobileFilterExpanded)}
              className={`px-3 py-2 rounded-xl text-xs font-bold border transition-all flex items-center gap-1.5 shrink-0 ${
                isMobileFilterExpanded || activeDropdownCount > 0
                  ? 'bg-cpvs-blue text-white border-cpvs-blue shadow-xs'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Filter className="w-3.5 h-3.5" />
              <span>Filtros</span>
              {activeDropdownCount > 0 && (
                <span className="w-4 h-4 rounded-full bg-white text-cpvs-blue text-[11px] flex items-center justify-center font-black">
                  {activeDropdownCount}
                </span>
              )}
            </button>
          </div>

          {/* Menú Colapsable de Filtros para Mobile (Ocupa mínimo espacio cuando se abre) */}
          {isMobileFilterExpanded && (
            <div className="sm:hidden grid grid-cols-2 gap-2 p-2.5 bg-slate-50 rounded-xl border border-slate-200 animate-in fade-in duration-100">
              <div className="relative">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="w-full appearance-none pl-2 pr-6 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
                >
                  <option value="ALL">Familias (Todas)</option>
                  {uniqueCategories.map(c => (
                    <option key={c.id} value={c.id}>{c.label}</option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2 pointer-events-none" />
              </div>

              <div className="relative">
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="w-full appearance-none pl-2 pr-6 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
                >
                  <option value="ALL">Estados (Todos)</option>
                  <option value="DISPONIBLE">● Disponibles</option>
                  <option value="EN_USO">● En Paciente</option>
                  <option value="EN_MANTENIMIENTO">● En Taller</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2 pointer-events-none" />
              </div>

              <div className="relative col-span-2">
                <select
                  value={selectedService}
                  onChange={(e) => setSelectedService(e.target.value)}
                  className="w-full appearance-none pl-2 pr-6 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none truncate"
                >
                  <option value="ALL">Todos los Servicios Propietarios</option>
                  {uniqueServices.map(svc => (
                    <option key={svc} value={svc}>{svc}</option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2 pointer-events-none" />
              </div>

              <div className="relative col-span-2">
                <select
                  aria-label="Habilitación ministerial"
                  value={selectedHabilitacion}
                  onChange={(e) => setSelectedHabilitacion(e.target.value)}
                  className="w-full appearance-none pl-2 pr-6 py-1.5 text-xs font-semibold bg-white border border-slate-200 rounded-lg text-slate-700 focus:outline-none"
                >
                  <option value="ALL">Habilitación (Todas)</option>
                  <option value="1">✓ Habilitados por el Ministerio</option>
                  <option value="0">⏳ En trámite / fuera de planilla</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2 top-2 pointer-events-none" />
              </div>
            </div>
          )}

          {/* Controles Desktop (sm:flex): Barra horizontal elegante */}
          <div className="hidden sm:flex sm:items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              {/* 1. Selector de Familia / Categoría */}
              <div className="relative">
                <select
                  value={selectedCategory}
                  onChange={(e) => setSelectedCategory(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue cursor-pointer transition-all"
                >
                  <option value="ALL">Todas las Familias ({equipment.length})</option>
                  {uniqueCategories.map(c => (
                    <option key={c.id} value={c.id}>
                      {c.label} ({c.count})
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>

              {/* 2. Selector de Estado Operativo */}
              <div className="relative">
                <select
                  value={selectedStatus}
                  onChange={(e) => setSelectedStatus(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue cursor-pointer transition-all"
                >
                  <option value="ALL">Todos los Estados</option>
                  <option value="DISPONIBLE">● Disponibles</option>
                  <option value="EN_USO">● En Paciente</option>
                  <option value="EN_MANTENIMIENTO">● En Taller</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>

              {/* 3. Selector de Servicio Propietario */}
              <div className="relative">
                <select
                  value={selectedService}
                  onChange={(e) => setSelectedService(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue cursor-pointer transition-all truncate max-w-[200px]"
                >
                  <option value="ALL">Todos los Servicios</option>
                  {uniqueServices.map(svc => (
                    <option key={svc} value={svc}>{svc}</option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>

              {/* 4. Habilitación ministerial (MNT-12) */}

              <div className="relative">
                <select
                  aria-label="Habilitación ministerial"
                  value={selectedHabilitacion}
                  onChange={(e) => setSelectedHabilitacion(e.target.value)}
                  className="appearance-none pl-3 pr-8 py-1.5 text-xs font-semibold bg-slate-50 border border-slate-200 rounded-lg text-slate-700 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue cursor-pointer transition-all"
                >
                  <option value="ALL">Habilitación (Todas)</option>
                  <option value="1">✓ Habilitados por el Ministerio</option>
                  <option value="0">⏳ En trámite / fuera de planilla</option>
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* Buscador Integrado Desktop */}
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar por código, serie, sala..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-48 sm:w-60 pl-8 pr-7 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue focus:bg-white transition-all"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Barra de Filtros Activos (Chips removibles) */}
        {hasActiveFilters && (
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100 text-xs flex-wrap">
            <span className="text-slate-400 font-medium text-[11px]">Filtros activos:</span>

            {selectedCategory !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-blue-50 text-cpvs-blue border border-blue-200 text-[11px] font-semibold">
                Familia: {uniqueCategories.find(c => c.id === selectedCategory)?.label || selectedCategory}
                <button onClick={() => setSelectedCategory('ALL')} className="hover:text-blue-900 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {selectedStatus !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                Estado: {selectedStatus === 'DISPONIBLE' ? 'Libre' : selectedStatus === 'EN_USO' ? 'En Paciente' : 'En Taller'}
                <button onClick={() => setSelectedStatus('ALL')} className="hover:text-slate-900 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {selectedService !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                Servicio: {selectedService}
                <button onClick={() => setSelectedService('ALL')} className="hover:text-slate-900 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {selectedHabilitacion !== 'ALL' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                Habilitación: {selectedHabilitacion === '1' ? 'Habilitados' : 'En trámite'}
                <button onClick={() => setSelectedHabilitacion('ALL')} className="hover:text-slate-900 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            {searchQuery.trim() !== '' && (
              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-semibold">
                Búsqueda: "{searchQuery}"
                <button onClick={() => setSearchQuery('')} className="hover:text-slate-900 cursor-pointer">
                  <X className="w-3 h-3" />
                </button>
              </span>
            )}

            <button
              onClick={clearAllFilters}
              className="text-[11px] text-slate-500 hover:text-slate-800 font-semibold underline ml-1 cursor-pointer"
            >
              Limpiar todos
            </button>
          </div>
        )}
      </div>

      {/* ======================================================== */}
      {/* VISTA MOBILE: LISTA COMPACTA CON BOTÓN A LA DERECHA      */}
      {/* ======================================================== */}
      <div className="lg:hidden divide-y divide-slate-100 bg-white">
        {filteredEquipment.length === 0 ? (
          <div className="py-12 text-center text-slate-400 text-xs">
            No se encontraron equipos para los filtros seleccionados.
          </div>
        ) : (
          visibleEquipment.map((item) => (
            <div
              key={item.id_equipo}
              className="p-3 sm:p-3.5 flex flex-col gap-2.5 hover:bg-slate-50/80 transition-colors"
            >
              {/* Arriba: Código / Sticker + Nombre + Ubicación (ancho completo: el nombre se lee entero) */}
              <div className="flex items-start gap-2.5 min-w-0 flex-1">
                <CodigoEquipo className="inline-flex items-center justify-center px-2 py-1 rounded-lg font-mono font-bold text-xs bg-slate-900 text-white shrink-0 shadow-2xs" texto={formatEquipmentCode(item.numero_sticker)} onClick={onOpenHistory ? () => onOpenHistory(item) : undefined} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5 flex-wrap">
                    <h4 className="text-xs font-bold text-slate-900 leading-snug break-words">
                      {item.nombre_articulo}
                    </h4>
                    {getStatusBadge(item.estado_operativo)}
                    {item.orden_activa_estado === 'REPORTADA' && (
                      <span
                        title={item.orden_activa_falla || 'Falla reportada'}
                        className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-600 text-white"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Con falla
                      </span>
                    )}
                    {!!item.orden_activa_inconsistencia && (
                      <span
                        title="Hubo un intento de recepción del taller con otro número de serie"
                        className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300"
                      >
                        <AlertTriangle className="w-3 h-3" />
                        Serie inconsistente
                      </span>
                    )}
                    {item.reincidente && (
                      <span
                        title={`${item.ingresos_taller_12m} ingresos a taller en los últimos 12 meses`}
                        className="ml-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-300"
                      >
                        <Repeat className="w-3 h-3" />
                        Reincidente
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-x-1 gap-y-0.5 text-[11px] text-slate-500 mt-0.5">
                    <MapPin className="w-3 h-3 text-cpvs-cyan shrink-0" />
                    <span className="min-w-0 break-words">{item.nombre_ubicacion_actual}</span>
                    <span className="text-slate-300">•</span>
                    <span className="font-mono text-[11px] text-slate-400 shrink-0">SN: {item.numero_serie}</span>
                  </div>
                </div>
              </div>

              {/* Abajo: acciones directas */}
              <div className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_40px_40px_40px] gap-1 items-center">
                {item.estado_operativo === 'DISPONIBLE' && (
                  <button
                    onClick={() => onOpenLoanModal?.(item)}
                    className="relative col-start-1 row-start-1 w-full justify-center px-1.5 py-2 min-h-[44px] rounded-xl text-xs font-bold text-white bg-emerald-600 hover:bg-emerald-700 active:scale-95 transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                    title="Asignar a Sala"
                  >
                    <Zap className="w-3.5 h-3.5 text-amber-300" />
                    <span>Asignar</span>
                  <InfoTip texto="Lleva este equipo a una habitación o cama." /></button>
                )}
                {item.estado_operativo === 'EN_USO' && (
                  <button
                    onClick={() => onOpenReturnModal?.(item)}
                    className="relative col-start-1 row-start-1 w-full justify-center px-1.5 py-2 min-h-[44px] rounded-xl text-xs font-bold text-cpvs-blue bg-blue-50 hover:bg-blue-100 border border-blue-200/60 active:scale-95 transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                    title="Reingreso Sanitario LT8"
                  >
                    <ShieldCheck className="w-3.5 h-3.5 text-blue-600" />
                    <span>Reingreso</span>
                  <InfoTip texto="Registra que el equipo vuelve de la sala a su servicio base, con el protocolo de desinfección LT8." /></button>
                )}
                {(item.estado_operativo === 'DISPONIBLE' || item.estado_operativo === 'EN_USO') && onOpenFaultModal && (
                  <button
                    onClick={() => onOpenFaultModal(item)}
                    className="relative col-start-2 row-start-1 w-full justify-center px-1.5 py-2 min-h-[44px] rounded-xl text-xs font-bold text-rose-700 bg-rose-50 hover:bg-rose-100 border border-rose-200 active:scale-95 transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                    title="Reportar falla y bloquear el equipo"
                  >
                    <AlertTriangle className="w-3.5 h-3.5" />
                    <span>Falla</span>
                  <InfoTip texto="Reporta una falla: el equipo queda bloqueado (en mantenimiento) y no se puede prestar hasta que el taller lo cierre." /></button>
                )}
                {item.orden_activa_estado === 'REPORTADA' && onOpenDispatchModal && (
                  <button
                    onClick={() => onOpenDispatchModal(item)}
                    className="relative col-start-2 row-start-1 w-full justify-center px-1.5 py-2 min-h-[44px] rounded-xl text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 active:scale-95 transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                    title={`Derivar al taller (orden #${item.orden_activa_id})`}
                  >
                    <Truck className="w-3.5 h-3.5" />
                    <span>Derivar</span>
                  <InfoTip texto="Registra que el equipo con falla se entregó al taller (nombre y contacto). Desde ahí cuentan los días en taller." /></button>
                )}
                {(item.orden_activa_estado === 'ABIERTA' || item.orden_activa_estado === 'EN_REPARACION') && onOpenWorkshopReturnModal && (
                  <button
                    onClick={() => onOpenWorkshopReturnModal(item)}
                    className="relative col-start-1 row-start-1 w-full justify-center px-1.5 py-2 min-h-[44px] rounded-xl text-xs font-bold text-white bg-teal-600 hover:bg-teal-700 active:scale-95 transition-all shadow-2xs flex items-center gap-1.5 cursor-pointer"
                    title={`Recibir del taller (orden #${item.orden_activa_id})`}
                  >
                    <PackageCheck className="w-3.5 h-3.5" />
                    <span>Recibir</span>
                  <InfoTip texto="Registra el regreso del taller: se verifica la serie de la placa y se elige dónde queda el equipo." /></button>
                )}
                {onOpenHistory && (
                  <button
                    onClick={() => onOpenHistory(item)}
                    className="col-start-3 row-start-1 p-2 w-full min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                    title="Ver historial del equipo"
                    aria-label={`Ver historial del equipo ${formatEquipmentCode(item.numero_sticker)}`}
                  >
                    <HistoryIcon className="w-4 h-4" />
                  </button>
                )}
                <button
                  onClick={() => onOpenLabelModal?.(item)}
                  className="col-start-4 row-start-1 p-2 w-full min-h-[44px] flex items-center justify-center text-slate-500 hover:text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl transition-colors cursor-pointer"
                  title="Ver Etiqueta y QR"
                  aria-label={`Ver etiqueta y QR del equipo ${formatEquipmentCode(item.numero_sticker)}`}
                >
                  <Tag className="w-4 h-4" />
                </button>
                {isAdmin && (
                  <button
                    onClick={() => onOpenEditEquipment?.(item)}
                    className="col-start-5 row-start-1 p-2 w-full min-h-[44px] flex items-center justify-center text-cpvs-blue bg-blue-50 hover:bg-blue-100 rounded-xl transition-colors cursor-pointer"
                    title="Editar ficha / Baja patrimonial"
                    aria-label={`Editar ficha del equipo ${formatEquipmentCode(item.numero_sticker)}`}
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* ======================================================== */}
      {/* VISTA DESKTOP (Tabla con Acciones Directas en Fila)       */}
      {/* ======================================================== */}
      <div className="hidden lg:block">
        <table className="w-full table-fixed text-left border-collapse text-xs">
          <colgroup>
            <col className="w-[24%]" />
            <col className="w-[17%]" />
            <col className="w-[15%]" />
            <col className="w-[13%]" />
            <col className="w-[31%]" />
          </colgroup>
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-slate-600 font-bold uppercase tracking-wider text-[11px]">
              <th className="py-3 px-3">Equipo</th>
              <th className="py-3 px-3">Servicio base / service</th>
              <th className="py-3 px-3">Ubicación actual</th>
              <th className="py-3 px-3 text-center">Estado</th>
              <th className="py-3 px-3 text-center">Acciones</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filteredEquipment.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-12 text-center text-slate-400 text-xs">
                  No se encontraron equipos biomédicos para los filtros seleccionados.
                </td>
              </tr>
            ) : (
              visibleEquipment.map((item) => (
                <tr key={item.id_equipo} className="hover:bg-slate-50/70 transition-colors group align-top">
                  {/* Código + nombre + serie en una sola celda */}
                  <td className="py-3 px-3">
                    <div className="flex items-start gap-2">
                      <CodigoEquipo className="shrink-0 inline-block px-2 py-0.5 rounded-md font-mono font-bold text-xs bg-slate-100 group-hover:bg-cpvs-blue group-hover:text-white transition-colors text-slate-700" texto={formatEquipmentCode(item.numero_sticker)} onClick={onOpenHistory ? () => onOpenHistory(item) : undefined} />
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 group-hover:text-cpvs-blue transition-colors break-words leading-snug">
                          {item.nombre_articulo}
                        </p>
                        <p className="font-mono text-[11px] text-slate-500 break-all">SN: {item.numero_serie}</p>
                        {!item.es_propio && (
                          <span
                            className="mt-0.5 inline-block px-1.5 py-0.5 text-[11px] font-bold rounded bg-amber-50 text-amber-700 border border-amber-200/80"
                            title={item.propietario_tercero ? `Tercero: ${item.propietario_tercero}` : 'Equipo de Tercero'}
                          >
                            Tercero{item.propietario_tercero ? `: ${item.propietario_tercero}` : ''}
                          </span>
                        )}
                      </div>
                    </div>
                  </td>

                  {/* Servicio base + MNT-11: último y próximo service */}
                  <td className="py-3 px-3">
                    <p className="text-slate-700 break-words leading-snug">
                      {item.nombre_servicio_propietario.replace('Taller Bioingeniería / Mantenimiento', 'Taller / Mantenimiento')}
                    </p>
                    {item.ultimo_service_fecha || item.proximo_service_fecha ? (
                      <>
                        <p className="mt-1 text-[11px] text-slate-600">
                          Último: {item.ultimo_service_fecha ? formatFechaCorta(item.ultimo_service_fecha) : '—'}
                          {item.tipo_ultimo_mantenimiento && (
                            <span className="ml-1 text-slate-400">({item.tipo_ultimo_mantenimiento === 'PREVENTIVO' ? 'prev.' : 'corr.'})</span>
                          )}
                        </p>
                        <p
                          className={`text-[11px] ${
                            item.proximo_service_fecha && item.proximo_service_fecha < new Date().toISOString().slice(0, 10)
                              ? 'text-rose-700 font-bold'
                              : 'text-slate-500'
                          }`}
                        >
                          Próx.: {item.proximo_service_fecha ? formatFechaCorta(item.proximo_service_fecha) : '—'}
                        </p>
                      </>
                    ) : (
                      <p className="mt-1 text-[11px] text-slate-400">Service: sin registrar</p>
                    )}
                  </td>

                  <td className="py-3 px-3">
                    <div className="flex items-start gap-1.5 text-slate-800 font-medium">
                      <MapPin className="w-3.5 h-3.5 text-cpvs-cyan shrink-0 mt-0.5" />
                      <span className="break-words leading-snug">{item.nombre_ubicacion_actual}</span>
                    </div>
                  </td>

                  <td className="py-3 px-3">
                    <div className="flex flex-col items-center gap-1">
                      {getStatusBadge(item.estado_operativo)}
                      {item.orden_activa_estado === 'REPORTADA' && (
                        <span
                          title={item.orden_activa_falla || 'Falla reportada'}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-600 text-white"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          Con falla
                        </span>
                      )}
                      {!!item.orden_activa_inconsistencia && (
                        <span
                          title="Hubo un intento de recepción del taller con otro número de serie"
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 border border-rose-300"
                        >
                          <AlertTriangle className="w-3 h-3" />
                          Serie inconsistente
                        </span>
                      )}
                      {item.reincidente && (
                        <span
                          title={`${item.ingresos_taller_12m} ingresos a taller en los últimos 12 meses`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-purple-100 text-purple-800 border border-purple-300"
                        >
                          <Repeat className="w-3 h-3" />
                          Reincidente
                        </span>
                      )}
                    </div>
                  </td>

                  {/* Acciones directas + historial, etiqueta y edición */}
                  <td className="py-3 px-3">
                    <div className="grid grid-cols-[100px_74px_40px_40px_40px] items-center justify-center gap-1">
                      {item.estado_operativo === 'DISPONIBLE' && (
                        <button
                          onClick={() => onOpenLoanModal?.(item)}
                          className="relative col-start-1 row-start-1 flex w-full items-center justify-center gap-1 px-1.5 py-1.5 min-h-[40px] rounded-lg bg-white text-slate-700 hover:bg-emerald-600 hover:text-white hover:border-emerald-600 font-bold text-xs border border-slate-300 transition-all cursor-pointer active:scale-95"
                          title="Asignar y trasladar este equipo a una sala"
                          aria-label={`Asignar el equipo ${formatEquipmentCode(item.numero_sticker)} a una sala`}
                        >
                          <Zap className="w-3.5 h-3.5 text-emerald-600" />
                          <span>Asignar</span>
                        <InfoTip texto="Lleva este equipo a una habitación o cama." /></button>
                      )}

                      {item.estado_operativo === 'EN_USO' && (
                        <button
                          onClick={() => onOpenReturnModal?.(item)}
                          className="relative col-start-1 row-start-1 flex w-full items-center justify-center gap-1 px-1.5 py-1.5 min-h-[40px] rounded-lg bg-blue-50 text-cpvs-blue hover:bg-cpvs-blue hover:text-white font-bold text-xs border border-blue-200/80 transition-all cursor-pointer active:scale-95"
                          title="Reingreso del equipo al servicio base"
                          aria-label={`Reingreso del equipo ${formatEquipmentCode(item.numero_sticker)}`}
                        >
                          <ShieldCheck className="w-3.5 h-3.5" />
                          <span>Reingreso</span>
                        <InfoTip texto="Registra que el equipo vuelve de la sala a su servicio base, con el protocolo de desinfección LT8." /></button>
                      )}

                      {(item.estado_operativo === 'DISPONIBLE' || item.estado_operativo === 'EN_USO') && onOpenFaultModal && (
                        <button
                          onClick={() => onOpenFaultModal(item)}
                          className="relative col-start-2 row-start-1 flex w-full items-center justify-center gap-1 px-1.5 py-1.5 min-h-[40px] rounded-lg bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white font-bold text-xs border border-rose-200 transition-all cursor-pointer active:scale-95"
                          title="Reportar falla y bloquear el equipo"
                          aria-label={`Reportar falla del equipo ${formatEquipmentCode(item.numero_sticker)}`}
                        >
                          <AlertTriangle className="w-3.5 h-3.5" />
                          <span>Falla</span>
                        <InfoTip texto="Reporta una falla: el equipo queda bloqueado (en mantenimiento) y no se puede prestar hasta que el taller lo cierre." /></button>
                      )}

                      {item.orden_activa_estado === 'REPORTADA' && onOpenDispatchModal && (
                        <button
                          onClick={() => onOpenDispatchModal(item)}
                          className="relative col-start-2 row-start-1 flex w-full items-center justify-center gap-1 px-1.5 py-1.5 min-h-[40px] rounded-lg bg-amber-50 text-amber-800 hover:bg-amber-600 hover:text-white font-bold text-xs border border-amber-300 transition-all cursor-pointer active:scale-95"
                          title={`Derivar al taller (orden #${item.orden_activa_id})`}
                          aria-label={`Derivar al taller el equipo ${formatEquipmentCode(item.numero_sticker)}`}
                        >
                          <Truck className="w-3.5 h-3.5" />
                          <span>Derivar</span>
                        <InfoTip texto="Registra que el equipo con falla se entregó al taller (nombre y contacto). Desde ahí cuentan los días en taller." /></button>
                      )}

                      {(item.orden_activa_estado === 'ABIERTA' || item.orden_activa_estado === 'EN_REPARACION') && onOpenWorkshopReturnModal && (
                        <button
                          onClick={() => onOpenWorkshopReturnModal(item)}
                          className="relative col-start-1 row-start-1 flex w-full items-center justify-center gap-1 px-1.5 py-1.5 min-h-[40px] rounded-lg bg-teal-50 text-teal-800 hover:bg-teal-600 hover:text-white font-bold text-xs border border-teal-300 transition-all cursor-pointer active:scale-95"
                          title={`Recibir del taller (orden #${item.orden_activa_id})`}
                          aria-label={`Recibir del taller el equipo ${formatEquipmentCode(item.numero_sticker)}`}
                        >
                          <PackageCheck className="w-3.5 h-3.5" />
                          <span>Recibir</span>
                        <InfoTip texto="Registra el regreso del taller: se verifica la serie de la placa y se elige dónde queda el equipo." /></button>
                      )}

                      {item.estado_operativo === 'EN_MANTENIMIENTO' && !item.orden_activa_estado && (
                        <span className="col-start-1 col-span-2 row-start-1 text-center text-[11px] text-slate-500" title="Equipo en taller: no se puede asignar hasta recibir el alta técnica">
                          No asignable
                        </span>
                      )}

                      {onOpenHistory && (
                        <button
                          onClick={() => onOpenHistory(item)}
                          className="col-start-3 row-start-1 p-1.5 w-full min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                          title="Ver historial del equipo"
                          aria-label={`Ver historial del equipo ${formatEquipmentCode(item.numero_sticker)}`}
                        >
                          <HistoryIcon className="w-4 h-4" />
                        </button>
                      )}
                      <button
                        onClick={() => onOpenLabelModal?.(item)}
                        className="col-start-4 row-start-1 p-1.5 w-full min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-slate-800 hover:bg-slate-100 transition-colors cursor-pointer"
                        title="Ver / Imprimir etiqueta física autoadhesiva"
                        aria-label={`Ver o imprimir etiqueta del equipo ${formatEquipmentCode(item.numero_sticker)}`}
                      >
                        <Tag className="w-4 h-4" />
                      </button>
                      {isAdmin && (
                        <button
                          onClick={() => onOpenEditEquipment?.(item)}
                          className="col-start-5 row-start-1 p-1.5 w-full min-h-[40px] flex items-center justify-center rounded-lg text-slate-500 hover:text-cpvs-blue hover:bg-blue-50 transition-colors cursor-pointer"
                          title="Editar ficha técnica / Baja patrimonial"
                          aria-label={`Editar ficha del equipo ${formatEquipmentCode(item.numero_sticker)}`}
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pie de lista: contador + carga incremental */}
      {filteredEquipment.length > 0 && (
        <div className="p-4 border-t border-slate-100 flex flex-col sm:flex-row items-center justify-between gap-3">
          <span className="text-xs text-slate-500" role="status">
            Mostrando {visibleEquipment.length} de {filteredEquipment.length} equipos
          </span>
          {remainingCount > 0 && (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + PAGE_SIZE)}
                className="px-4 py-2 min-h-[40px] rounded-xl text-xs font-bold text-cpvs-blue bg-blue-50 border border-blue-200 hover:bg-blue-100 transition-colors cursor-pointer"
              >
                Ver {Math.min(PAGE_SIZE, remainingCount)} más
              </button>
              <button
                type="button"
                onClick={() => setVisibleCount(filteredEquipment.length)}
                className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-semibold text-slate-600 hover:text-slate-900 underline cursor-pointer"
              >
                Ver todos
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
