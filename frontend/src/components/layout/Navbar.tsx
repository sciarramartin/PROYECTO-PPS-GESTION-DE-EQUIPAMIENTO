import React from 'react';
import { Activity, User, Search, Monitor, ArrowLeftRight, Bell, LogIn, LogOut, ShieldCheck, HelpCircle, Wrench } from 'lucide-react';
import { AuthUser } from '../../types';

export type AppTab = 'dashboard' | 'equipos' | 'traslados' | 'taller' | 'admin' | 'ayuda';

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

interface NavItem {
  tab: AppTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  adminOnly?: boolean;
}

const NAV_ITEMS: NavItem[] = [
  { tab: 'dashboard', label: 'Tablero', icon: Activity },
  { tab: 'equipos', label: 'Inventario', icon: Monitor },
  { tab: 'traslados', label: 'Traslados', icon: ArrowLeftRight },
  { tab: 'taller', label: 'Taller', icon: Wrench },
  { tab: 'admin', label: 'Admin', icon: ShieldCheck, adminOnly: true },
];

const SEARCH_PLACEHOLDER = 'Buscar código, serie o sala...';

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
  const isAdmin = currentUser?.rol === 'ADMIN';
  const items = NAV_ITEMS.filter((i) => !i.adminOnly || isAdmin);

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
        <div className="bg-cpvs-blue text-white text-xs px-3 sm:px-8 py-1 flex justify-end items-center gap-3 overflow-hidden">
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {/* Botón Campana de Alertas y Notificaciones Push */}
            <button
              type="button"
              data-tour="tour-notifications"
              onClick={onOpenNotifications}
              className="relative px-2.5 py-1 min-h-[36px] rounded-md bg-white/10 hover:bg-white/20 text-white transition-all flex items-center gap-1.5 text-[11px] font-semibold cursor-pointer active:scale-95"
              title="Centro de Alertas de Guardia y Stock"
              aria-label={
                unreadNotificationsCount > 0
                  ? `Centro de Alertas de Guardia y Stock, ${unreadNotificationsCount} sin leer`
                  : 'Centro de Alertas de Guardia y Stock'
              }
            >
              <Bell className="w-3.5 h-3.5 text-amber-300" />
              <span className="hidden xs:inline">Alertas</span>
              {unreadNotificationsCount > 0 && (
                <span className="px-1.5 py-0.2 rounded-full bg-rose-500 text-white font-mono font-bold text-[11px] shadow-2xs">
                  {unreadNotificationsCount}
                </span>
              )}
            </button>

            {currentUser ? (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="flex items-center space-x-1.5 bg-white/10 hover:bg-white/20 px-2 py-1 min-h-[36px] rounded text-[11px] transition-colors cursor-pointer"
                  title="Cambiar de operador"
                  aria-label="Cambiar de operador"
                >
                  <span className="inline-block w-2 h-2 rounded-full bg-emerald-400"></span>
                  {isAdmin ? (
                    <ShieldCheck className="w-3.5 h-3.5 text-amber-300" />
                  ) : (
                    <User className="w-3.5 h-3.5 text-blue-200" />
                  )}
                  <span className="font-semibold text-white tracking-wide max-w-[95px] sm:max-w-[150px] truncate">
                    {currentUser.nombre.split(' - ')[0]}
                  </span>
                  <span className="text-blue-200 text-[11px] hidden sm:inline whitespace-nowrap">({currentUser.rol})</span>
                </button>
                {onLogout && (
                  <button
                    type="button"
                    onClick={onLogout}
                    className="p-1.5 min-h-[36px] min-w-[36px] flex items-center justify-center rounded bg-white/10 hover:bg-rose-500/80 text-blue-100 hover:text-white transition-colors cursor-pointer"
                    title="Cerrar sesión"
                    aria-label="Cerrar sesión"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ) : (
              <button
                type="button"
                onClick={onOpenLogin}
                className="flex items-center gap-1.5 bg-white/15 hover:bg-white/25 px-2.5 py-1 min-h-[36px] rounded text-[11px] font-semibold text-white transition-colors cursor-pointer"
                title="Iniciar sesión para operar y administrar Backoffice"
              >
                <LogIn className="w-3.5 h-3.5 text-amber-300" />
                <span>Iniciar Sesión</span>
              </button>
            )}

            {/* Botón de Ayuda (?) junto al Login -> Manual, Preguntas Frecuentes y Links */}
            <button
              type="button"
              data-tour="tour-help"
              onClick={() => (onOpenHelp ? onOpenHelp() : setActiveTab('ayuda'))}
              aria-label="Ayuda, manual y preguntas frecuentes"
              aria-current={activeTab === 'ayuda' ? 'page' : undefined}
              title="Ayuda, manual de uso y preguntas frecuentes"
              className={`min-h-[36px] min-w-[36px] px-2 py-1 rounded-md text-[11px] font-bold transition-all flex items-center justify-center gap-1 cursor-pointer active:scale-95 ${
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
            {/* Logotipo Oficial (el único <h1> de la página es el título de cada pantalla) */}
            <button
              type="button"
              className="flex items-center gap-2 sm:gap-3 cursor-pointer select-none shrink-0 text-left"
              onClick={() => setActiveTab('dashboard')}
              aria-label="Ir al Tablero General"
            >
              <img
                src="/logo-cpvs.png"
                alt="Clínica Privada Vélez Sarsfield"
                className="h-7 sm:h-9 w-auto object-contain shrink-0"
                onError={(e) => {
                  e.currentTarget.style.display = 'none';
                }}
              />
              <div className="border-l border-slate-200 pl-2 sm:pl-3 flex flex-col justify-center">
                <span className="text-xs sm:text-sm font-bold text-cpvs-blue leading-tight uppercase tracking-tight whitespace-nowrap">
                  Trazabilidad Biomédica
                </span>
                <span className="text-[11px] text-slate-500 font-medium hidden lg:block whitespace-nowrap">
                  Gestión y Bioseguridad de Equipos
                </span>
              </div>
            </button>

            {/* Buscador Rápido Desktop (US-06) */}
            <div data-tour="tour-search-desktop" className="flex-1 max-w-xs xl:max-w-md hidden xl:block min-w-0 mx-1 lg:mx-4">
              <div className="relative">
                <input
                  type="search"
                  aria-label="Buscar equipos por código, serie o sala"
                  placeholder={SEARCH_PLACEHOLDER}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  onKeyDown={handleKeyDown}
                  className="w-full pl-9 pr-10 xl:pr-14 py-2 text-xs sm:text-sm bg-slate-50/80 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue focus:bg-white transition-all shadow-xs placeholder:text-slate-500 [&::-webkit-search-cancel-button]:hidden"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <div className="absolute right-2.5 top-2 flex items-center gap-1">
                  {searchQuery ? (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Borrar búsqueda"
                      className="text-xs text-slate-500 hover:text-slate-700 bg-slate-200 hover:bg-slate-300 rounded-full w-5 h-5 flex items-center justify-center cursor-pointer"
                    >
                      ×
                    </button>
                  ) : (
                    <kbd className="hidden xl:inline-block px-1.5 py-0.5 text-[11px] font-mono font-medium text-slate-500 bg-white border border-slate-200 rounded shadow-2xs">
                      Ctrl K
                    </kbd>
                  )}
                </div>
              </div>
            </div>

            {/* Navegación por Pestañas Desktop (Segmented Control moderno) */}
            <nav
              aria-label="Secciones principales"
              data-tour="tour-nav-desktop"
              className="hidden md:flex bg-slate-100/90 p-1 rounded-xl items-center gap-1 border border-slate-200/80 shadow-2xs shrink-0"
            >
              {items.map(({ tab, label, icon: Icon }) => {
                const active = activeTab === tab;
                const isAdminTab = tab === 'admin';
                return (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setActiveTab(tab)}
                    aria-current={active ? 'page' : undefined}
                    aria-label={label}
                    title={label}
                    className={`px-2.5 lg:px-3 py-1.5 min-h-[36px] rounded-lg text-xs lg:text-sm font-semibold transition-all flex items-center gap-1.5 cursor-pointer whitespace-nowrap ${
                      active
                        ? isAdminTab
                          ? 'bg-cpvs-blue text-white shadow-xs'
                          : 'bg-white text-cpvs-blue shadow-xs border border-slate-200/60'
                        : isAdminTab
                          ? 'text-cpvs-blue hover:bg-blue-50'
                          : 'text-slate-600 hover:text-slate-900 hover:bg-white/40'
                    }`}
                  >
                    <Icon className={`w-4 h-4 shrink-0 ${active && isAdminTab ? '' : 'text-cpvs-blue'}`} />
                    <span className="hidden lg:inline">{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          {/* Buscador Rápido Mobile (Visible solo en smartphones) */}
          <div data-tour="tour-search-mobile" className="pb-2.5 xl:hidden">
            <div className="relative">
              <input
                type="search"
                aria-label="Buscar equipos por código, serie o sala"
                placeholder={SEARCH_PLACEHOLDER}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={handleKeyDown}
                className="w-full pl-8 pr-9 py-2 text-xs bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-cpvs-blue focus:bg-white [&::-webkit-search-cancel-button]:hidden"
              />
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-2.5" />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Borrar búsqueda"
                  className="absolute right-1 top-0.5 w-8 h-8 flex items-center justify-center text-base text-slate-500 hover:text-slate-700"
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
        aria-label="Secciones principales (móvil)"
        data-tour="tour-nav-mobile"
        className={`md:hidden fixed bottom-0 inset-x-0 z-50 bg-white/95 backdrop-blur-md border-t border-slate-200 shadow-2xl pt-1 px-1 grid ${
          items.length >= 5 ? 'grid-cols-5' : 'grid-cols-4'
        } items-center safe-bottom`}
      >
        {items.map(({ tab, label, icon: Icon }) => {
          const active = activeTab === tab;
          return (
            <button
              key={tab}
              type="button"
              onClick={() => setActiveTab(tab)}
              aria-current={active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center min-h-[50px] py-1 px-1 rounded-xl transition-all cursor-pointer min-w-0 ${
                active ? 'text-cpvs-blue font-bold bg-blue-50/70' : 'text-slate-600 hover:text-slate-800'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'stroke-[2.5]' : ''}`} />
              <span className="text-[11px] mt-0.5 truncate max-w-full">{label}</span>
            </button>
          );
        })}
      </nav>
    </>
  );
};
