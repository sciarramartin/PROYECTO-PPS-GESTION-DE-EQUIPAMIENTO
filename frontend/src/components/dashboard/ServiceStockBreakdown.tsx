import React, { useState } from 'react';
import { Building, MapPin, ArrowRight, Search } from 'lucide-react';
import { ServiceStockBreakdown } from '../../types';

interface ServiceStockBreakdownProps {
  services: ServiceStockBreakdown[];
  onSelectService?: (depositoId: number) => void;
}

export const ServiceStockBreakdownView: React.FC<ServiceStockBreakdownProps> = ({
  services,
  onSelectService
}) => {
  const [filterText, setFilterText] = useState('');

  const filteredServices = services.filter(s => 
    s.nombre_servicio.toLowerCase().includes(filterText.toLowerCase()) ||
    (s.piso_sector && s.piso_sector.toLowerCase().includes(filterText.toLowerCase()))
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs overflow-hidden">
      {/* Header del Directorio de Servicios */}
      <div className="p-4 sm:p-6 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Building className="w-5 h-5 text-cpvs-blue" />
            <h2 className="text-base sm:text-lg font-bold text-slate-900 tracking-tight">
              Equipos por Sector / Servicio
            </h2>
          </div>
          <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
            Cantidad y ubicación de equipos asignados a cada área médica.
          </p>
        </div>

        {/* Buscador de Servicio */}
        <div className="flex items-center gap-2">
          <div className="relative w-full sm:w-auto">
            <input
              type="text"
              placeholder="Buscar sector (ej. UTI, Quirófano)..."
              value={filterText}
              onChange={(e) => setFilterText(e.target.value)}
              className="w-full pl-8 pr-3 py-1.5 text-xs bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue focus:bg-white transition-all sm:w-56"
            />
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
          </div>
          <span className="text-xs font-semibold px-2.5 py-1 rounded-lg bg-slate-100 text-slate-600 border border-slate-200/60 whitespace-nowrap hidden sm:inline-block">
            {services.length} Sectores
          </span>
        </div>
      </div>

      {/* Encabezado de Columnas en Desktop para Alineación Exacta */}
      <div className="hidden lg:grid lg:grid-cols-12 items-center gap-4 px-6 py-2.5 bg-slate-50/90 border-b border-slate-200/80 text-[11px] font-bold uppercase tracking-wider text-slate-500">
        <div className="lg:col-span-4">Sector / Servicio Clínico</div>
        <div className="lg:col-span-3">Disponibilidad</div>
        <div className="lg:col-span-3 grid grid-cols-4 text-center">
          <span className="text-slate-600">Total</span>
          <span className="text-emerald-700">Libres</span>
          <span className="text-blue-700">En Paciente</span>
          <span className="text-amber-700">Taller</span>
        </div>
        <div className="lg:col-span-2 text-right">Acción</div>
      </div>

      {/* Lista / Tabla de Servicios */}
      <div className="divide-y divide-slate-100">
        {filteredServices.length === 0 ? (
          <div className="p-8 text-center text-slate-400 text-xs">
            No se encontraron sectores clínicos con el término ingresado.
          </div>
        ) : (
          filteredServices.map((svc) => {
            const total = svc.total_equipos > 0 ? svc.total_equipos : (svc.bombas_totales + svc.respiradores_totales);
            const libres = svc.disponibles !== undefined ? svc.disponibles : (svc.bombas_disponibles + svc.respiradores_disponibles);
            const enUso = svc.en_uso !== undefined ? svc.en_uso : (svc.bombas_en_uso + svc.respiradores_en_uso);
            const enTaller = svc.en_mantenimiento !== undefined ? svc.en_mantenimiento : (svc.bombas_taller + svc.respiradores_taller);

            const ratioLibres = total > 0 ? Math.round((libres / total) * 100) : 0;
            const hayEquipos = total > 0;

            const serviceName = svc.nombre_servicio
              .replace('Taller Bioingeniería / Mantenimiento', 'Taller / Mantenimiento')
              .replace('Taller Bioingeniería', 'Taller / Mantenimiento');

            return (
              <div
                key={svc.deposito_id}
                onClick={() => hayEquipos && onSelectService?.(svc.deposito_id)}
                className={`p-4 sm:px-6 grid grid-cols-1 lg:grid-cols-12 items-center gap-4 transition-colors ${
                  hayEquipos 
                    ? 'hover:bg-slate-50/80 cursor-pointer group' 
                    : 'bg-slate-50/40 opacity-70 cursor-default'
                }`}
              >
                {/* Columna 1: Nombre de Servicio y Ubicación Real */}
                <div className="lg:col-span-4 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900 group-hover:text-cpvs-blue transition-colors truncate">
                      {serviceName}
                    </h3>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-slate-500 mt-0.5">
                    <MapPin className="w-3.5 h-3.5 text-cpvs-cyan shrink-0" />
                    <span className="truncate">{svc.piso_sector || 'Sede Central'}</span>
                  </div>
                </div>

                {/* Columna 2: Indicador Circular SVG de Disponibilidad */}
                <div className="lg:col-span-3 flex items-center gap-3">
                  <div className="relative w-10 h-10 shrink-0 flex items-center justify-center">
                    <svg className="w-10 h-10 transform -rotate-90" viewBox="0 0 36 36">
                      <path
                        className="text-slate-100"
                        strokeWidth="3.5"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                      <path
                        className="text-emerald-500 transition-all duration-500 ease-out"
                        strokeDasharray={hayEquipos ? `${ratioLibres}, 100` : '0, 100'}
                        strokeWidth="3.5"
                        strokeLinecap="round"
                        stroke="currentColor"
                        fill="none"
                        d="M18 2.0845 a 15.9155 15.9155 0 0 1 0 31.831 a 15.9155 15.9155 0 0 1 0 -31.831"
                      />
                    </svg>
                    <span className="absolute inset-0 flex items-center justify-center font-mono font-bold text-[11px] text-slate-800">
                      {hayEquipos ? `${ratioLibres}%` : '0%'}
                    </span>
                  </div>
                  <div>
                    <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block">
                      Disponibilidad
                    </span>
                    <span className="text-xs font-semibold text-slate-700 whitespace-nowrap">
                      {hayEquipos ? `${libres} libres de ${total}` : 'Sin equipos'}
                    </span>
                  </div>
                </div>

                {/* Columna 3: Conteo Desglosado con Alineación Perfecta en Columnas */}
                <div className="lg:col-span-3 grid grid-cols-4 gap-2 text-center text-xs font-mono">
                  <div className="bg-slate-50 rounded-lg py-1 px-1">
                    <span className="text-[11px] text-slate-400 block font-sans lg:hidden">Total</span>
                    <span className="text-base font-bold text-slate-900">{total}</span>
                  </div>

                  <div className="bg-emerald-50/70 rounded-lg py-1 px-1">
                    <span className="text-[11px] text-emerald-600 block font-sans font-medium lg:hidden">Libres</span>
                    <span className="text-base font-bold text-emerald-700">{libres}</span>
                  </div>

                  <div className="bg-blue-50/70 rounded-lg py-1 px-1">
                    <span className="text-[11px] text-blue-600 block font-sans font-medium lg:hidden">En Paciente</span>
                    <span className="text-base font-bold text-blue-700">{enUso}</span>
                  </div>

                  <div className="bg-amber-50/70 rounded-lg py-1 px-1">
                    <span className="text-[11px] text-amber-600 block font-sans font-medium lg:hidden">Taller</span>
                    <span className="text-base font-bold text-amber-700">{enTaller}</span>
                  </div>
                </div>

                {/* Columna 4: Botón de Acción o Estado Vacante */}
                <div className="lg:col-span-2 flex items-center justify-end">
                  {hayEquipos ? (
                    <button 
                      type="button"
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg text-xs font-semibold text-cpvs-blue bg-blue-50/80 hover:bg-cpvs-blue hover:text-white transition-all shadow-2xs cursor-pointer"
                    >
                      <span>Ver Equipos</span>
                      <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                    </button>
                  ) : (
                    <span className="text-[11px] text-slate-400 font-medium px-2 py-0.5 bg-slate-100 rounded-md">
                      Vacante
                    </span>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
};
