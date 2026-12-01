import React from 'react';
import { Activity, User, Search, Building2, Monitor, ArrowLeftRight, Bell, LogIn, LogOut, ShieldCheck, HelpCircle } from 'lucide-react';
import { AuthUser } from '../../types';

export type AppTab = 'dashboard' | 'equipos' | 'traslados' | 'ubicaciones' | 'admin' | 'ayuda';

interface NavbarProps {
  activeTab: AppTab;
  setActiveTab: (tab: AppTab) => void;
  searchQuery: string;
  setSearchQuery: (q: string) => void;
  onSearchSubmit: () => void;
  onOpenNotifications?: () => void;
  unreadNotificationsCount?: number;
  currentUser?: AuthUser | null;
  onOpenLogin?: () => void;
  onLogout?: () => void;
  onOpenHelp?: () => void;
}

export const Navbar: React.FC<NavbarProps> = ({
  activeTab,
  setActiveTab,
  searchQuery,
  setSearchQuery,
  onSearchSubmit,
  onOpenNotifications,
  unreadNotificationsCount = 0,
  currentUser,
  onOpenLogin,
  onLogout,
  onOpenHelp,
}) => {
  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      onSearchSubmit();
    }
  };

  return (
    <>
      {/* ======================================================== */}
      {/* BARRA SUPERIOR DESKTOP Y MOBILE                          */}
      {/* ======================================================== */}
      <header className="bg-white border-b border-slate-200 sticky top-0 z-40 shadow-xs">
        {/* Barra Superior con Sesión de Usuario (Color Oficial #07599b) */}
        <div className="bg-cpvs-blue text-white text-xs px-3 sm:px-8 py-1 flex justify-between sm:justify-end items-center gap-3 overflow-hidden">
          <span className="text-[10px] text-blue-100 sm:hidden font-medium truncate">Clínica Privada Vélez Sarsfield</span>
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Botón Campana de Alertas y Notificaciones Push */}
            <button
              type="button"
              data-tour="tour-notifications"
              onClick={onOpenNotifications}
              className="relative px-2 py-1 min-h-[32px] rounded-md bg-white/10 hover:bg-white/20 text-white transition-all flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer active:scale-95"
              title="Centro de Alertas de Guardia y Stock"
            >
              <Bell className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden xs:inline">Alertas</span>
              {unreadNotificationsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-mono font-bold text-[9px] shadow-2xs">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            {currentUser ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="flex items-center space-x-1.5 bg-white/10 hover:bg-white/20 px-2 py-1 min-h-[32px] rounded text-[11px] transition-colors cursor-pointer"
                  title="Cambiar de operador"
                >
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400"></span>
                  {currentUser.rol === 'ADMIN' ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                  ) : (
                    <User className="w-3.5 h-3.5 text-blue-200" />
                  )}
                  <span className="font-semibold text-white tracking-wide max-w-[95px] sm:max-w-[150px] truncate">
                    {currentUser.nombre.split(' - ')[0]}
                  </span>
                  <span className="text-blue-200 text-[10px] hidden sm:inline whitespace-nowrap">({currentUser.rol})</span>
                </button>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="p-1.5 min-h-[32px] min-w-[32px] flex items-center justify-center rounded bg-white/10 hover:bg-rose-500/80 text-blue-100 hover:text-white transition-colors cursor-pointer"
                    title="Cerrar sesión"
                  >
                    <LogOut className="w-3 h-3" />
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 px-2.5 py-1 min-h-[32px] rounded text-[11px] font-semibold text-white transition-colors cursor-pointer"
                title="Iniciar sesión para operar y administrar Backoffice"
              >
                <LogIn className="w-3 h-3 text-amber-300" />
                <span>Iniciar Sesión</span>
              </button>
            )}

            {/* Botón de Ayuda (?) junto al Login -> Manual, Preguntas Frecuentes y Links */}
            <button
              type="button"
              data-tour="tour-help"
              onClick={() => (onOpenHelp ? onOpenHelp() : setActiveTab('ayuda'))}
              aria-label="Ayuda, manual y preguntas frecuentes"
              title="Ayuda, manual de uso y preguntas frecuentes"
              className={`min-h-[32px] min-w-[32px] px-2 py-1 rounded-md text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 ${
                activeTab === 'ayuda'
                  ? 'bg-amber-400 text-slate-950 shadow-xs'
                  : 'bg-white/15 hover:bg-white/25 text-white border border-white/20'
              }`}
            >
              <HelpCircle className={`w-3.5 h-3.5 ${activeTab === 'ayuda' ? 'text-slate-950' : 'text-amber-300'}`} />
              <span className="hidden sm:inline">Ayuda</span>
            </button>
          </div>
        </div>

        {/* Barra Principal */}
        <div className="max-w-7xl mx-auto px-3 sm:px-6 lg:px-8">
          <div className="flex items-center justify-between h-14 sm:h-16 gap-2 sm:gap-4">
            {/* Logotipo Oficial */}
            <div 
              className="flex items-center gap-2 sm:gap-3 cursor-pointer select-none shrink-0" 
              onClick={() => setActiveTab('dashboard')}
            >
              <img 
                src="/logo-cpvs.png" 
                alt="CPVS" 
                className="h-7 sm:h-9 w-auto object-contain shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <div className="border-l border-slate-200 pl-2 sm:pl-3 flex flex-col justify-center">
                <h1 className="text-xs sm:text-sm font-bold text-cpvs-blue leading-tight uppercase tracking-tight whitespace-nowrap">
                  Trazabilidad Biomédica
                </h1>
                <p className="text-[10px] sm:text-[11px] text-slate-500 font-medium hidden lg:block whitespace-nowrap">
                  Gestión y Bioseguridad de Equipos
                </p>
              </div>
            </div>

            {/* Buscador Rápido Desktop (US-06) */}
            <div data-tour="tour-search-desktop" className="flex-1 max-w-xs xl:max-w-md hidden md:block min-w-0 mx-2 lg:mx-4">
              <div className="relative">
                <input
                  type="text"
                  placeholder="Buscar por código (ej. #09, R-01), serie..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="w-full pl-9 pr-14 py-2 text-xs sm:text-sm bg-slate-50/80 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue focus:bg-white transition-all shadow-xs placeholder:text-slate-400"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <div className="absolute right-2.5 top-2 flex items-center gap-1">
                  {searchQuery ? (
                    <button
                      onClick={() => setSearchQuery('')}
                      className="text-xs text-slate-400 hover:text-slate-600 bg-slate-200 hover:bg-slate-300 rounded-full w-4 h-4 flex items-center justify-center cursor-pointer"
                    >
                      ×
                    </button>
                  ) : (
                    <kbd className="hidden lg:inline-block px-1.5 py-0.5 text-[10px] font-mono font-medium text-slate-400 bg-white border border-slate-200 rounded shadow-2xs">
                      Ctrl K
                    </kbd>
                  )}
                </div>
              </div>
            </div>

            {/* Navegación por Pestañas Desktop (Segmented Control moderno) */}
            <nav data-tour="tour-nav-desktop" className="hidden md:flex bg-slate-100/90 p-1 rounded-xl items-center gap-1 border border-slate-200/80 shadow-2xs shrink-0">
              <button
                onClick={() => setActiveTab('dashboard')}
                className={`px-2.5 lg:px-3 py-1.5 rounded-lg text-xs lg:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeTab === 'dashboard'
                    ? 'bg-white text-cpvs-blue shadow-xs border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
                }`}
              >
                <Activity className="w-4 h-4 text-cpvs-blue shrink-0" />
                <span>Tablero</span>
              </button>

              <button
                onClick={() => setActiveTab('equipos')}
                className={`px-2.5 lg:px-3 py-1.5 rounded-lg text-xs lg:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeTab === 'equipos'
                    ? 'bg-white text-cpvs-blue shadow-xs border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
                }`}
              >
                <Monitor className="w-4 h-4 text-cpvs-blue shrink-0" />
                <span>Inventario</span>
              </button>

              <button
                onClick={() => setActiveTab('traslados')}
                className={`px-2.5 lg:px-3 py-1.5 rounded-lg text-xs lg:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeTab === 'traslados'
                    ? 'bg-white text-cpvs-blue shadow-xs border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
                }`}
              >
                <ArrowLeftRight className="w-4 h-4 text-cpvs-blue shrink-0" />
                <span>Traslados</span>
              </button>

              <button
                onClick={() => setActiveTab('ubicaciones')}
                className={`px-2.5 lg:px-3 py-1.5 rounded-lg text-xs lg:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                  activeTab === 'ubicaciones'
                    ? 'bg-white text-cpvs-blue shadow-xs border border-slate-200/60'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
                }`}
              >
                <Building2 className="w-4 h-4 text-cpvs-blue shrink-0" />
                <span>Sectores</span>
              </button>

              {currentUser?.rol === 'ADMIN' && (
                <button
                  onClick={() => setActiveTab('admin')}
                  className={`px-2.5 lg:px-3 py-1.5 rounded-lg text-xs lg:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                    activeTab === 'admin'
                      ? 'bg-cpvs-blue text-white shadow-xs'
                      : 'text-cpvs-blue hover:bg-blue-50'
                  }`}
                >
                  <ShieldCheck className="w-4 h-4 shrink-0" />
                  <span>Admin</span>
                </button>
              )}
            </nav>
          </div>

          {/* Buscador Rápido Mobile (Visible solo en smartphones) */}
          <div data-tour="tour-search-mobile" className="pb-2.5 md:hidden">
            <div className="relative">
              <input
                type="text"
                placeholder="Buscar por código (ej. #09, R-01), serie..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                className="w-full pl-8 pr-8 py-1.5 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cpvs-blue focus:bg-white"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2" />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2 top-1.5 text-xs text-slate-400 hover:text-slate-600"
                >
                  ×
                </button>
              )}
            </div>
          </div>
        </div>
      </header>

      {/* ======================================================== */}
      {/* BARRA DE NAVEGACIÓN INFERIOR NATIVA PARA MÓVILES (F12)   */}
      {/* (Patrón móvil estilo iOS / Android con área táctil 56px) */}
      {/* ======================================================== */}
      <nav
        data-tour="tour-nav-mobile"
        className={`md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-2xl pt-1 px-1 grid ${
          currentUser?.rol === 'ADMIN' ? 'grid-cols-5' : 'grid-cols-4'
        } items-center safe-bottom`}
      >
        <button
          onClick={() => setActiveTab('dashboard')}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 px-1 rounded-xl transition-all cursor-pointer min-w-0 ${
            activeTab === 'dashboard'
              ? 'text-cpvs-blue font-bold bg-blue-50/70'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Activity className={`w-5 h-5 ${activeTab === 'dashboard' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] mt-0.5 truncate max-w-full">Tablero</span>
        </button>

        <button
          onClick={() => setActiveTab('equipos')}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 px-1 rounded-xl transition-all cursor-pointer min-w-0 ${
            activeTab === 'equipos'
              ? 'text-cpvs-blue font-bold bg-blue-50/70'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Monitor className={`w-5 h-5 ${activeTab === 'equipos' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] mt-0.5 truncate max-w-full">Inventario</span>
        </button>

        <button
          onClick={() => setActiveTab('traslados')}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 px-1 rounded-xl transition-all cursor-pointer min-w-0 ${
            activeTab === 'traslados'
              ? 'text-cpvs-blue font-bold bg-blue-50/70'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <ArrowLeftRight className={`w-5 h-5 ${activeTab === 'traslados' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] mt-0.5 truncate max-w-full">Traslados</span>
        </button>

        <button
          onClick={() => setActiveTab('ubicaciones')}
          className={`flex flex-col items-center justify-center min-h-[50px] py-1 px-1 rounded-xl transition-all cursor-pointer min-w-0 ${
            activeTab === 'ubicaciones'
              ? 'text-cpvs-blue font-bold bg-blue-50/70'
              : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Building2 className={`w-5 h-5 ${activeTab === 'ubicaciones' ? 'stroke-[2.5]' : ''}`} />
          <span className="text-[10px] mt-0.5 truncate max-w-full">Sectores</span>
        </button>

        {currentUser?.rol === 'ADMIN' && (
          <button
            onClick={() => setActiveTab('admin')}
            className={`flex flex-col items-center justify-center min-h-[50px] py-1 px-1 rounded-xl transition-all cursor-pointer min-w-0 ${
              activeTab === 'admin'
                ? 'text-cpvs-blue font-bold bg-blue-50/70'
                : 'text-slate-500 hover:text-slate-700'
            }`}
          >
            <ShieldCheck className={`w-5 h-5 ${activeTab === 'admin' ? 'stroke-[2.5]' : ''}`} />
            <span className="text-[10px] mt-0.5 truncate max-w-full">Admin</span>
          </button>
        )}
      </nav>
    </>
  );
};
