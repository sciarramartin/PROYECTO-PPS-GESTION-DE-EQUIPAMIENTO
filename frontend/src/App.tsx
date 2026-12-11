import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Navbar, AppTab } from './components/layout/Navbar';
import { MetricCards } from './components/dashboard/MetricCards';
import { ServiceStockBreakdownView } from './components/dashboard/ServiceStockBreakdown';
import { EquipmentTable } from './components/equipment/EquipmentTable';
import { LocationList } from './components/locations/LocationList';
import { MovementsView } from './components/movements/MovementsView';
import { Footer } from './components/layout/Footer';
import { LoanModal } from './components/movements/LoanModal';
import { ReturnModal } from './components/movements/ReturnModal';
import { FaultReportModal } from './components/maintenance/FaultReportModal';
import { WorkshopDispatchModal } from './components/maintenance/WorkshopDispatchModal';
import { WorkshopReturnModal } from './components/maintenance/WorkshopReturnModal';
import { WorkshopView } from './components/maintenance/WorkshopView';
import { LabelPrintModal } from './components/equipment/LabelPrintModal';
import { MobileScannerModal } from './components/scanner/MobileScannerModal';
import { PushNotificationBanner } from './components/notifications/PushNotificationBanner';
import { NotificationCenter } from './components/notifications/NotificationCenter';
import { PwaInstallPrompt } from './components/pwa/PwaInstallPrompt';
import { Toast, ToastMessage } from './components/common/Toast';
import { api, getStoredToken, SESION_INVALIDA_EVENT, TOKEN_STORAGE_KEY } from './services/api';
import { DashboardSummary, Equipment, Location, AppNotification, AuthUser, ROLES_MOVIMIENTOS, OperationalAlert } from './types';
import { LoginModal } from './components/auth/LoginModal';
import { EquipmentFormDrawer } from './components/equipment/EquipmentFormDrawer';
import { EquipmentHistoryModal } from './components/equipment/EquipmentHistoryModal';
import { HabilitacionReportModal } from './components/reports/HabilitacionReportModal';
import { PlanillaMinisterialModal } from './components/reports/PlanillaMinisterialModal';
import { LocationFormModal } from './components/locations/LocationFormModal';
import { BackofficeView } from './components/admin/BackofficeView';
import { HelpCenterView } from './components/help/HelpCenterView';
import { GuidedTourOverlay } from './components/help/GuidedTourOverlay';
import { ErrorState, DEFAULT_CONNECTION_ERROR } from './components/common/ErrorState';
import { RefreshCw, Zap, Camera, ShieldCheck, ChevronLeft, ChevronRight } from 'lucide-react';

// Rutas por hash (#/inventario): permiten botón Atrás, links directos y compartir pantallas
// sin necesitar reglas de reescritura en el hosting.
const TAB_ROUTES: Record<AppTab, string> = {
  dashboard: 'tablero',
  equipos: 'inventario',
  traslados: 'traslados',
  taller: 'taller',
  ubicaciones: 'sectores',
  admin: 'admin',
  ayuda: 'ayuda',
};

const TAB_TITLES: Record<AppTab, string> = {
  dashboard: 'Tablero General',
  equipos: 'Inventario de Equipos Biomédicos',
  traslados: 'Traslados y Préstamos a Salas',
  taller: 'Equipos en Taller',
  ubicaciones: 'Catálogo de Sectores y Camas',
  admin: 'Administración Backoffice',
  ayuda: 'Manual, Preguntas Frecuentes y Ayuda',
};

const tabFromHash = (): AppTab => {
  const route = window.location.hash.replace(/^#\/?/, '');
  const found = (Object.keys(TAB_ROUTES) as AppTab[]).find((t) => TAB_ROUTES[t] === route);
  return found ?? 'dashboard';
};

export const App: React.FC = () => {
  const [activeTab, setActiveTabState] = useState<AppTab>(tabFromHash);

  // Historial propio de pantallas: el navegador no informa si se puede ir adelante,
  // así que se lleva la pila para habilitar/deshabilitar los botones Atrás y Adelante.
  const navStack = useRef<AppTab[]>([tabFromHash()]);
  const navPos = useRef<number>(0);
  const pendingPush = useRef<boolean>(false);
  const [canGoBack, setCanGoBack] = useState<boolean>(false);
  const [canGoForward, setCanGoForward] = useState<boolean>(false);

  const syncNavButtons = () => {
    setCanGoBack(navPos.current > 0);
    setCanGoForward(navPos.current < navStack.current.length - 1);
  };

  const setActiveTab = (tab: AppTab) => {
    const hash = `#/${TAB_ROUTES[tab]}`;
    if (window.location.hash !== hash) {
      pendingPush.current = true; // navegación nueva: descarta el "adelante" anterior
      window.location.hash = hash;
    }
    setActiveTabState(tab);
    window.scrollTo({ top: 0 });
  };

  const goBack = () => window.history.back();
  const goForward = () => window.history.forward();

  useEffect(() => {
    const onHashChange = () => {
      const tab = tabFromHash();
      const stack = navStack.current;
      const pos = navPos.current;
      if (pendingPush.current) {
        pendingPush.current = false;
        navStack.current = [...stack.slice(0, pos + 1), tab];
        navPos.current = pos + 1;
      } else if (stack[pos - 1] === tab) {
        navPos.current = pos - 1; // botón Atrás (propio o del navegador/celular)
      } else if (stack[pos + 1] === tab) {
        navPos.current = pos + 1; // botón Adelante
      } else if (stack[pos] !== tab) {
        navStack.current = [...stack.slice(0, pos + 1), tab]; // link directo o hash editado a mano
        navPos.current = pos + 1;
      }
      setActiveTabState(tab);
      syncNavButtons();
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    document.title = `${TAB_TITLES[activeTab]} · CPVS Biomédico`;
  }, [activeTab]);
  const [isGuidedTourOpen, setIsGuidedTourOpen] = useState<boolean>(false);
  const [currentUser, setCurrentUser] = useState<AuthUser | null>(null);
  // false mientras se valida un token guardado (evita parpadeos de "solo administradores")
  const [authReady, setAuthReady] = useState<boolean>(() => !getStoredToken());
  const [isLoginModalOpen, setIsLoginModalOpen] = useState<boolean>(false);
  const [loginReason, setLoginReason] = useState<string | undefined>(undefined);
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [equipment, setEquipment] = useState<Equipment[]>([]);
  const [locations, setLocations] = useState<Location[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCategory, setSelectedCategory] = useState<string>('ALL');
  const [dataVersion, setDataVersion] = useState<number>(0);

  // Modales de Acción (US-05, US-07, US-03)
  const [isLoanModalOpen, setIsLoanModalOpen] = useState<boolean>(false);
  const [loanPreselectedEquipment, setLoanPreselectedEquipment] = useState<Equipment | null>(null);
  const [loanPreselectedLocationId, setLoanPreselectedLocationId] = useState<number | null>(null);

  const [isReturnModalOpen, setIsReturnModalOpen] = useState<boolean>(false);
  const [returnEquipment, setReturnEquipment] = useState<Equipment | null>(null);

  // MNT-04: reporte rápido de falla
  const [isFaultModalOpen, setIsFaultModalOpen] = useState<boolean>(false);
  const [faultEquipment, setFaultEquipment] = useState<Equipment | null>(null);

  // MNT-05: derivación a taller
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState<boolean>(false);
  const [dispatchEquipment, setDispatchEquipment] = useState<Equipment | null>(null);

  // MNT-06: recepción desde taller
  const [isWorkshopReturnOpen, setIsWorkshopReturnOpen] = useState<boolean>(false);
  const [workshopReturnEquipment, setWorkshopReturnEquipment] = useState<Equipment | null>(null);
  // MNT-09: historial del equipo
  const [historyEquipment, setHistoryEquipment] = useState<Equipment | null>(null);
  // MNT-12: reporte de habilitación ministerial
  const [isHabilitacionOpen, setIsHabilitacionOpen] = useState(false);
  // MNT-13: planilla para Regulación Sanitaria
  const [isPlanillaOpen, setIsPlanillaOpen] = useState(false);
  const canExportPlanilla = !!currentUser && (currentUser.rol === 'ADMIN' || currentUser.rol === 'SUPERVISOR_GENERAL');

  const [isLabelModalOpen, setIsLabelModalOpen] = useState<boolean>(false);
  const [labelEquipment, setLabelEquipment] = useState<Equipment | null>(null);
  const [labelBatchEquipment, setLabelBatchEquipment] = useState<Equipment[]>([]);

  // Drawer CRUD Equipos Backoffice (US-19)
  const [isEquipmentDrawerOpen, setIsEquipmentDrawerOpen] = useState<boolean>(false);
  const [editingEquipment, setEditingEquipment] = useState<Equipment | null>(null);

  // Modal ABM Ubicaciones Backoffice (US-20)
  const [isLocationModalOpen, setIsLocationModalOpen] = useState<boolean>(false);
  const [editingLocation, setEditingLocation] = useState<Location | null>(null);

  // Escáner Móvil por Cámara (FAB)
  const [isMobileScannerOpen, setIsMobileScannerOpen] = useState<boolean>(false);

  // Centro de Notificaciones Hospitalarias Push (Android / iPhone)
  const [isNotificationCenterOpen, setIsNotificationCenterOpen] = useState<boolean>(false);
  const [bannerNotification, setBannerNotification] = useState<AppNotification | null>(null);
  const [permissionStatus, setPermissionStatus] = useState<NotificationPermission | 'unsupported'>('default');

  // MNT-10 (#36): alertas operativas reales calculadas en el backend (sin notificaciones fijas).
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const seenAlertIds = useRef<Set<number> | null>(null);

  const alertToNotification = (a: OperationalAlert): AppNotification => {
    const creada = new Date(a.creada_el.includes('T') ? a.creada_el : `${a.creada_el.replace(' ', 'T')}Z`);
    const min = Math.max(0, Math.round((Date.now() - creada.getTime()) / 60000));
    const timestamp =
      min < 1 ? 'Ahora' : min < 60 ? `Hace ${min} min` : min < 1440 ? `Hace ${Math.round(min / 60)} h` : `Hace ${Math.round(min / 1440)} d`;
    return {
      id: `alerta-${a.id_alerta}`,
      alertId: a.id_alerta,
      type: a.severidad === 'CRITICA' ? 'ALERT' : a.severidad === 'AVISO' ? 'WARNING' : 'INFO',
      title: a.titulo,
      message: a.mensaje,
      timestamp,
      read: a.leida,
      actionType: a.accion === 'REINGRESO' ? 'OPEN_RETURN' : 'NAVIGATE_TAB',
      actionPayload:
        a.accion === 'REINGRESO'
          ? { equipmentId: a.id_equipo ?? undefined, equipmentCode: a.numero_sticker ?? undefined }
          : { tab: a.accion === 'TALLER' ? 'taller' : 'equipos' },
    };
  };

  const loadAlerts = useCallback(async () => {
    if (!currentUser) return;
    try {
      const { data } = await api.getAlerts();
      const nuevas = data.map(alertToNotification);
      // Banner y aviso nativo solo para alertas críticas que aparecen después de la primera carga.
      const vistas = seenAlertIds.current;
      if (vistas) {
        const critica = nuevas.find((n) => !n.read && n.type === 'ALERT' && n.alertId && !vistas.has(n.alertId));
        if (critica) {
          setBannerNotification(critica);
          if ('Notification' in window && Notification.permission === 'granted') {
            try {
              new Notification(critica.title, { body: critica.message, icon: '/logo-cpvs.png' });
            } catch {}
          }
        }
      }
      seenAlertIds.current = new Set(data.map((a) => a.id_alerta));
      setNotifications(nuevas);
    } catch {
      // Sin conexión: se mantiene la última lista.
    }
  }, [currentUser]);

  useEffect(() => {
    if (!currentUser) {
      setNotifications([]);
      seenAlertIds.current = null;
      return;
    }
    loadAlerts();
    const timer = window.setInterval(loadAlerts, 60000);
    return () => window.clearInterval(timer);
  }, [currentUser, loadAlerts]);

  // Después de cada operación (préstamo, retorno, taller) se recalculan las alertas.
  useEffect(() => {
    if (dataVersion > 0) loadAlerts();
  }, [dataVersion, loadAlerts]);

  // Verificar soporte y estado de notificaciones Push del navegador
  useEffect(() => {
    if ('Notification' in window) {
      setPermissionStatus(Notification.permission);
    } else {
      setPermissionStatus('unsupported');
    }
  }, []);

  const requestPushPermission = async () => {
    if ('Notification' in window) {
      try {
        const result = await Notification.requestPermission();
        setPermissionStatus(result);
        if (result === 'granted') {
          showToast('success', 'Notificaciones Habilitadas', 'Recibirás avisos de guardia y stock crítico directamente en tu dispositivo.');
          // Disparar notificación nativa de bienvenida
          try {
            new Notification('Clínica Vélez Sarsfield • Guardia 24/7', {
              body: 'Trazabilidad biomédica activa en tu móvil. Se notificarán movimientos y stock.',
              icon: '/logo-cpvs.png'
            });
          } catch {}
        }
      } catch (e) {
        console.error('Error solicitando permisos push:', e);
      }
    }
  };

  const handleNotificationAction = (notif: AppNotification) => {
    // Marcar como leída (también en el backend, por usuario)
    setNotifications(prev => prev.map(n => n.id === notif.id ? { ...n, read: true } : n));
    if (notif.alertId && !notif.read) {
      api.readAlert(notif.alertId).catch(() => undefined);
    }
    setBannerNotification(null);
    setIsNotificationCenterOpen(false);

    // Despachar acción al módulo correspondiente
    if (notif.actionType === 'OPEN_RETURN') {
      const eq = equipment.find(e => 
        e.id_equipo === notif.actionPayload?.equipmentId || 
        e.numero_sticker === notif.actionPayload?.equipmentCode
      );
      if (eq) {
        handleOpenReturn(eq);
      } else {
        setActiveTab('traslados');
      }
    } else if (notif.actionType === 'OPEN_LOAN') {
      handleOpenLoan();
    } else if (notif.actionType === 'VIEW_EQUIPMENT') {
      setActiveTab('equipos');
      if (notif.actionPayload?.equipmentCode) {
        setSearchQuery(notif.actionPayload.equipmentCode);
      }
    } else if (notif.actionType === 'NAVIGATE_TAB') {
      setActiveTab(notif.actionPayload?.tab || 'traslados');
    }
  };

  const markAllNotificationsAsRead = () => {
    setNotifications(prev => prev.map(n => ({ ...n, read: true })));
    api.readAllAlerts().catch(() => undefined);
  };

  const handleEquipmentDetected = (detected: Equipment) => {
    setIsMobileScannerOpen(false);
    if (detected.estado_operativo === 'DISPONIBLE') {
      handleOpenLoan(detected);
    } else if (detected.estado_operativo === 'EN_USO') {
      handleOpenReturn(detected);
    } else {
      setActiveTab('equipos');
      setSearchQuery(detected.numero_serie);
      showToast('info', 'Equipo en Mantenimiento', `${detected.nombre_articulo} (${detected.numero_serie}) se encuentra actualmente en Taller.`);
    }
  };

  // Sistema de Notificaciones Toast (Heurística 1 de Nielsen)
  const [toast, setToast] = useState<ToastMessage | null>(null);

  const showToast = (type: 'success' | 'error' | 'warning' | 'info', title: string, message?: string) => {
    setToast({
      id: Date.now().toString(),
      type,
      title,
      message
    });
  };

  const loadData = async () => {
    try {
      setLoading(true);
      setError(null);
      const [summaryData, equipmentData, locationData] = await Promise.all([
        api.getDashboardSummary(),
        api.getAllEquipment(),
        api.getAllLocations()
      ]);
      setSummary(summaryData);
      setEquipment(equipmentData);
      setLocations(locationData);
      setDataVersion((v) => v + 1);
    } catch (err: any) {
      console.error('Error al cargar datos:', err);
      setError(DEFAULT_CONNECTION_ERROR);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
    if (getStoredToken()) {
      api
        .getMe()
        .then(setCurrentUser)
        // Solo se descarta el token si el servidor dice que no vale (401). Un corte de red o un
        // reinicio del servidor no debe cerrar la sesión (ni la de otras pestañas abiertas).
        .catch((err) => {
          if ((err as { status?: number })?.status === 401) api.logout();
        })
        .finally(() => setAuthReady(true));
    }
  }, []);

  // Si la sesión se pierde (token vencido, borrado desde otra pestaña), se avisa y se pide volver a entrar
  // en vez de dejar la pantalla mostrando un usuario que ya no tiene sesión.
  const usuarioRef = useRef<AuthUser | null>(null);
  usuarioRef.current = currentUser;
  const tabRef = useRef(activeTab);
  tabRef.current = activeTab;
  useEffect(() => {
    const sesionPerdida = () => {
      if (!usuarioRef.current) return;
      api.logout();
      setCurrentUser(null);
      if (tabRef.current === 'admin') setActiveTab('dashboard');
      setLoginReason('Tu sesión venció o se cerró en otra pestaña. Iniciá sesión de nuevo para seguir.');
      setIsLoginModalOpen(true);
    };
    const alCambiarAlmacen = (e: StorageEvent) => {
      if (e.key === TOKEN_STORAGE_KEY && !e.newValue) sesionPerdida();
    };
    window.addEventListener(SESION_INVALIDA_EVENT, sesionPerdida);
    window.addEventListener('storage', alCambiarAlmacen);
    return () => {
      window.removeEventListener(SESION_INVALIDA_EVENT, sesionPerdida);
      window.removeEventListener('storage', alCambiarAlmacen);
    };
  }, []);

  const handleOpenHistory = (eq: Equipment) => {
    if (!currentUser) {
      handleOpenLogin('Iniciá sesión para ver el historial del equipo.');
      return;
    }
    setHistoryEquipment(eq);
  };

  const handleOpenLogin = (reason?: string) => {
    setLoginReason(reason);
    setIsLoginModalOpen(true);
  };

  const handleLogout = () => {
    api.logout();
    setCurrentUser(null);
    if (activeTab === 'admin') {
      setActiveTab('dashboard');
    }
    showToast('info', 'Sesión Cerrada', 'Operando en modo consulta pública.');
  };

  const handleSearchSubmit = () => {
    if (searchQuery.trim() !== '') {
      setActiveTab('equipos');
    }
  };

  const handleFilterCategory = (cat: string) => {
    setSelectedCategory(cat);
    setActiveTab('equipos');
  };

  const handleSelectService = (depositoId: number) => {
    const svc = summary?.desglose_por_servicio.find(s => s.deposito_id === depositoId);
    if (svc) {
      setSearchQuery(svc.nombre_servicio);
    }
    setActiveTab('equipos');
  };

  // MNT-03: solo ADMIN y supervisores registran préstamos y retornos. Sin sesión
  // se puede abrir el modal y cargar los datos; al confirmar se pide el login.
  const canRegisterMovements = !currentUser || (ROLES_MOVIMIENTOS as readonly string[]).includes(currentUser.rol);
  const blockMovementForRole = (): boolean => {
    if (canRegisterMovements) return false;
    showToast(
      'error',
      'Acción no permitida',
      `Tu rol (${currentUser?.rol}) no registra préstamos ni reingresos. Pedíselo a un supervisor.`
    );
    return true;
  };

  const handleRequireLoginForMovement = (reason: string, sessionExpired?: boolean) => {
    if (sessionExpired) {
      api.logout();
      setCurrentUser(null);
    }
    handleOpenLogin(reason);
  };

  // Handlers para abrir modales
  const handleOpenLoan = (eq?: Equipment, locationId?: number) => {
    if (blockMovementForRole()) return;
    setLoanPreselectedEquipment(eq || null);
    setLoanPreselectedLocationId(locationId || null);
    setIsLoanModalOpen(true);
  };

  const handleOpenReturn = (eq: Equipment) => {
    if (blockMovementForRole()) return;
    setReturnEquipment(eq);
    setIsReturnModalOpen(true);
  };

  // MNT-04: ADMIN y supervisores reportan fallas (el técnico las recibe en taller).
  const canReportFault = !currentUser || (ROLES_MOVIMIENTOS as readonly string[]).includes(currentUser.rol);
  const handleOpenFault = (eq: Equipment) => {
    if (!canReportFault) {
      showToast('error', 'Acción no permitida', `Tu rol (${currentUser?.rol}) no reporta fallas. Pedíselo a un supervisor.`);
      return;
    }
    setIsMobileScannerOpen(false);
    setFaultEquipment(eq);
    setIsFaultModalOpen(true);
  };

  const handleFaultSuccess = (message: string) => {
    showToast('warning', 'Equipo bloqueado por falla', message);
    loadData();
  };

  // MNT-05: solo ADMIN y Supervisor General derivan al taller.
  const canDispatch = !currentUser || currentUser.rol === 'ADMIN' || currentUser.rol === 'SUPERVISOR_GENERAL';
  const handleOpenDispatch = (eq: Equipment) => {
    setDispatchEquipment(eq);
    setIsDispatchModalOpen(true);
  };

  const handleDispatchSuccess = (message: string) => {
    showToast('success', 'Equipo derivado al taller', message);
    loadData();
  };

  // MNT-06: ADMIN, Supervisor General y Técnico reciben del taller.
  const canReceiveFromWorkshop =
    !currentUser || ['ADMIN', 'SUPERVISOR_GENERAL', 'TECNICO'].includes(currentUser.rol);
  const handleOpenWorkshopReturn = (eq: Equipment) => {
    setWorkshopReturnEquipment(eq);
    setIsWorkshopReturnOpen(true);
  };

  const handleWorkshopReturnSuccess = (message: string, resultado: string) => {
    showToast(resultado === 'REPARADO' ? 'success' : 'warning', 'Recepción desde taller', message);
    loadData();
  };

  const handleOpenLabel = (eq?: Equipment, batch?: Equipment[]) => {
    setLabelEquipment(eq || null);
    setLabelBatchEquipment(batch || (eq ? [eq] : equipment));
    setIsLabelModalOpen(true);
  };

  const handleMovementSuccess = (message: string) => {
    showToast('success', 'Movimiento Registrado', message);
    loadData(); // Actualización inmediata de contadores en vivo
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#f4f7ff] font-sans antialiased">
      {/* Barra de Navegación Institucional CPVS */}
      <Navbar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        searchQuery={searchQuery}
        setSearchQuery={setSearchQuery}
        onSearchSubmit={handleSearchSubmit}
        onOpenNotifications={() => setIsNotificationCenterOpen(true)}
        unreadNotificationsCount={notifications.filter(n => !n.read).length}
        currentUser={currentUser}
        onOpenLogin={() => handleOpenLogin()}
        onLogout={handleLogout}
        onOpenHelp={() => setActiveTab('ayuda')}
      />

      {/* Contenido Principal */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-6 lg:px-8 py-4 sm:py-8 space-y-5 sm:space-y-6 pb-28 md:pb-12">
        {/* Encabezado de Página Editorial */}
        <div
          className={`flex justify-between gap-3 pb-1 ${
            activeTab === 'dashboard' ? 'flex-col sm:flex-row sm:items-center' : 'flex-row items-start sm:items-center'
          }`}
        >
          <div className="min-w-0">
            <div className="hidden sm:flex items-center gap-2">
              <span className="text-[11px] font-bold text-cpvs-blue tracking-wider uppercase bg-blue-50 px-2 py-0.5 rounded-md border border-blue-100/80">
                Clínica Privada Vélez Sarsfield
              </span>
              <span className="text-xs text-slate-300">•</span>
              <span className="text-xs text-slate-500 font-medium">
                Gestión y Trazabilidad
              </span>
            </div>
            <div className="flex items-center gap-2.5 mt-1">
              {/* Atrás / Adelante entre pantallas (también funcionan con el gesto o botón del celular) */}
              <div className="flex items-center gap-1 shrink-0" role="group" aria-label="Navegación entre pantallas">
                <button
                  type="button"
                  onClick={goBack}
                  disabled={!canGoBack}
                  title="Volver a la pantalla anterior"
                  aria-label="Volver a la pantalla anterior"
                  className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-cpvs-blue shadow-2xs transition-all active:scale-95 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-slate-700"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  type="button"
                  onClick={goForward}
                  disabled={!canGoForward}
                  title="Ir a la pantalla siguiente"
                  aria-label="Ir a la pantalla siguiente"
                  className="w-9 h-9 flex items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 hover:text-cpvs-blue shadow-2xs transition-all active:scale-95 cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed disabled:hover:bg-white disabled:hover:text-slate-700"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </div>
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 tracking-tight">
                {TAB_TITLES[activeTab]}
              </h1>
            </div>
          </div>

          {activeTab !== 'ayuda' && (
            <div className={`flex items-center gap-2.5 shrink-0 ${activeTab === 'dashboard' ? 'w-full sm:w-auto' : ''}`}>
              {/* Acción principal: solo en el Tablero. El resto de las pantallas ya tiene su propio botón de asignar. */}
              {activeTab === 'dashboard' && canRegisterMovements && (
                <button
                  data-tour="tour-action-loan"
                  onClick={() => handleOpenLoan()}
                  className="flex-1 sm:flex-initial inline-flex items-center justify-center gap-2 px-4 sm:px-5 py-2.5 min-h-[44px] rounded-xl text-xs sm:text-sm font-bold text-white bg-gradient-to-r from-cpvs-blue via-blue-600 to-cpvs-cyan hover:from-blue-700 hover:to-teal-600 shadow-md hover:shadow-lg transition-all active:scale-95 cursor-pointer"
                  title="Asignar y trasladar equipo a una habitación o cama"
                >
                  <Zap className="w-4 h-4 text-amber-300" />
                  <span>+ Asignar equipo a sala</span>
                </button>
              )}

              {/* Sincronización */}
              <button
                data-tour="tour-sync"
                onClick={loadData}
                disabled={loading}
                className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2.5 min-h-[44px] rounded-xl text-xs font-semibold bg-white border border-slate-200/80 text-slate-700 hover:bg-slate-50 hover:text-cpvs-blue transition-all shadow-2xs active:scale-95 cursor-pointer shrink-0"
                title="Sincronizar datos con la base de datos"
                aria-label="Sincronizar datos"
              >
                <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin text-cpvs-blue' : ''}`} />
                <span className="hidden sm:inline">Sincronizar</span>
              </button>
            </div>
          )}
        </div>

        {/* Error de carga: se muestra una sola vez (no en Ayuda) y con acción de reintento */}
        {error && activeTab !== 'ayuda' && summary && (
          <ErrorState
            title="No se pudieron actualizar los datos"
            message={`${error} Estás viendo la última información cargada.`}
            onRetry={loadData}
            retrying={loading}
          />
        )}

        {/* Si la carga inicial falló no hay datos que mostrar: nada de "0 equipos" ni "todos libres" */}
        {error && !summary && ['dashboard', 'equipos', 'ubicaciones'].includes(activeTab) && (
          <ErrorState variant="panel" message={error} onRetry={loadData} retrying={loading} />
        )}

        {/* Vista: Tablero Principal (US-01) */}
        {activeTab === 'dashboard' && !(error && !summary) && (
          <div className="space-y-6">
            <MetricCards 
              summary={summary} 
              onFilterCategory={handleFilterCategory}
              onOpenWorkshop={() => setActiveTab('taller')}
              onOpenHabilitacion={() => {
                if (!currentUser) {
                  handleOpenLogin('Iniciá sesión para ver el reporte de habilitación.');
                } else if (currentUser.rol !== 'ADMIN' && currentUser.rol !== 'SUPERVISOR_GENERAL') {
                  showToast('error', 'Acción no permitida', 'El reporte de habilitación es para la administración y el Supervisor General.');
                } else {
                  setIsHabilitacionOpen(true);
                }
              }}
            />

            <ServiceStockBreakdownView 
              services={summary?.desglose_por_servicio || []} 
              onSelectService={handleSelectService}
            />
          </div>
        )}

        {/* Vista: Inventario Completo (US-02, US-03, US-06) */}
        {activeTab === 'equipos' && !(error && !summary) && (
          <div className="space-y-4">
            <EquipmentTable
              equipment={equipment}
              searchQuery={searchQuery}
              setSearchQuery={setSearchQuery}
              selectedCategory={selectedCategory}
              setSelectedCategory={setSelectedCategory}
              onOpenLoanModal={handleOpenLoan}
              onOpenReturnModal={handleOpenReturn}
              onOpenFaultModal={handleOpenFault}
              onOpenDispatchModal={canDispatch ? handleOpenDispatch : undefined}
              onOpenWorkshopReturnModal={canReceiveFromWorkshop ? handleOpenWorkshopReturn : undefined}
              onOpenLabelModal={handleOpenLabel}
              isAdmin={currentUser?.rol === 'ADMIN'}
              onOpenCreateEquipment={() => {
                setEditingEquipment(null);
                setIsEquipmentDrawerOpen(true);
              }}
              onOpenEditEquipment={(eq) => {
                setEditingEquipment(eq);
                setIsEquipmentDrawerOpen(true);
              }}
              onOpenPlanilla={canExportPlanilla ? () => setIsPlanillaOpen(true) : undefined}
              onOpenHistory={handleOpenHistory}
            />
          </div>
        )}

        {/* Vista: Traslados y Préstamos a Salas (US-05, US-07) */}
        {activeTab === 'traslados' && (
          <div className="space-y-4">
            <MovementsView
              onOpenLoanModal={handleOpenLoan}
              onOpenReturnModal={handleOpenReturn}
              onOpenFaultModal={handleOpenFault}
              equipmentList={equipment}
              onOpenHistory={handleOpenHistory}
            />
          </div>
        )}

        {/* Vista: Taller con semáforo de permanencia (MNT-08 / #34) */}
        {activeTab === 'taller' && (
          <WorkshopView
            equipmentList={equipment}
            onOpenHistory={handleOpenHistory}
            currentUser={currentUser}
            onRequireLogin={(reason) => handleOpenLogin(reason)}
            onOpenDispatch={canDispatch ? handleOpenDispatch : undefined}
            onOpenReceive={canReceiveFromWorkshop ? handleOpenWorkshopReturn : undefined}
            canClaim={!!currentUser && (currentUser.rol === 'ADMIN' || currentUser.rol === 'SUPERVISOR_GENERAL')}
            onClaimSuccess={(msg) => {
              showToast('success', 'Reclamo registrado', msg);
              loadData();
            }}
          />
        )}

        {/* Vista: Ubicaciones Unificadas (US-04) */}
        {activeTab === 'ubicaciones' && !(error && !summary) && (
          <div className="space-y-4">
            <LocationList 
              locations={locations} 
              onSelectLocation={(loc) => {
                setSearchQuery(loc.nombre);
                setActiveTab('equipos');
              }}
              onAssignToLocation={(loc) => {
                handleOpenLoan(undefined, loc.id_ubicacion);
              }}
              isAdmin={currentUser?.rol === 'ADMIN'}
              onOpenCreateLocation={() => {
                setEditingLocation(null);
                setIsLocationModalOpen(true);
              }}
              onOpenEditLocation={(loc) => {
                setEditingLocation(loc);
                setIsLocationModalOpen(true);
              }}
            />
          </div>
        )}

        {/* Vista: Hub Backoffice Unificado (US-23, solo ADMIN) */}
        {activeTab === 'admin' && currentUser?.rol === 'ADMIN' && (
          <BackofficeView
            currentUserId={currentUser.id_usuarios}
            refreshKey={dataVersion}
            onOpenCreateEquipment={() => {
              setEditingEquipment(null);
              setIsEquipmentDrawerOpen(true);
            }}
            onOpenEditEquipment={(eq) => {
              setEditingEquipment(eq);
              setIsEquipmentDrawerOpen(true);
            }}
            onOpenPlanilla={() => setIsPlanillaOpen(true)}
            onOpenCreateLocation={() => {
              setEditingLocation(null);
              setIsLocationModalOpen(true);
            }}
            onOpenEditLocation={(loc) => {
              setEditingLocation(loc);
              setIsLocationModalOpen(true);
            }}
            onNotify={showToast}
            onGlobalDataChanged={loadData}
          />
        )}

        {/* Acceso directo a #/admin sin sesión de administrador */}
        {activeTab === 'admin' && authReady && currentUser?.rol !== 'ADMIN' && (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-xs py-14 px-6 text-center space-y-3">
            <ShieldCheck className="w-9 h-9 text-cpvs-blue mx-auto" />
            <p className="text-sm font-bold text-slate-900">Esta sección es solo para administradores</p>
            <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">
              Iniciá sesión con un usuario con rol ADMIN para gestionar equipos, sectores, usuarios y auditoría.
            </p>
            <button
              type="button"
              onClick={() => handleOpenLogin('Iniciá sesión como administrador para entrar al Backoffice.')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl text-xs font-bold text-white bg-cpvs-blue hover:bg-blue-700 transition-all active:scale-95 cursor-pointer"
            >
              Iniciar sesión
            </button>
          </div>
        )}

        {/* Vista: Centro de Ayuda, Manual y Preguntas Frecuentes */}
        {activeTab === 'ayuda' && (
          <HelpCenterView
            onNavigateTab={(tab) => setActiveTab(tab)}
            onOpenLoan={() => handleOpenLoan()}
            onOpenScanner={() => setIsMobileScannerOpen(true)}
            onOpenNotifications={() => setIsNotificationCenterOpen(true)}
            onOpenLogin={() => handleOpenLogin()}
            onStartGuidedTour={() => setIsGuidedTourOpen(true)}
            isAdmin={currentUser?.rol === 'ADMIN'}
          />
        )}
      </main>

      {/* Footer Oficial */}
      <Footer />

      {/* BOTÓN FLOTANTE (FAB) PARA MÓVIL: ESCÁNER CON CÁMARA */}
      {activeTab !== 'ayuda' && (
        <div className="md:hidden fixed bottom-[76px] right-3 z-40">
          {/* Botón compacto (solo ícono) para no tapar las acciones de las filas */}
          <button
            data-tour="tour-scanner"
            onClick={() => setIsMobileScannerOpen(true)}
            className="flex items-center justify-center w-12 h-12 bg-gradient-to-r from-cpvs-blue via-blue-600 to-cpvs-cyan text-white rounded-full shadow-xl active:scale-90 transition-all border-2 border-white cursor-pointer"
            title="Escanear sticker o código con la cámara del celular"
            aria-label="Escanear QR con la cámara"
          >
            <Camera className="w-5 h-5 text-amber-300" />
          </button>
        </div>
      )}

      {/* Escáner Móvil de Cámara (Cámara Trasera + Retícula Láser) */}
      <MobileScannerModal
        isOpen={isMobileScannerOpen}
        onClose={() => setIsMobileScannerOpen(false)}
        equipmentList={equipment}
        onEquipmentDetected={handleEquipmentDetected}
        onReportFault={handleOpenFault}
      />

      {/* Banner Emergente Tipo Push (Android / iOS) */}
      <PushNotificationBanner
        notification={bannerNotification}
        onDismiss={() => setBannerNotification(null)}
        onAction={handleNotificationAction}
      />

      {/* Centro de Notificaciones Hospitalarias (Alertas 24/7 y Stock Crítico) */}
      <NotificationCenter
        isOpen={isNotificationCenterOpen}
        onClose={() => setIsNotificationCenterOpen(false)}
        notifications={notifications}
        onNotificationClick={handleNotificationAction}
        onMarkAllAsRead={markAllNotificationsAsRead}
        onRequestPushPermission={requestPushPermission}
        permissionStatus={permissionStatus}
      />

      {/* Modales de Flujos Operativos */}
      <LoanModal
        isOpen={isLoanModalOpen}
        onClose={() => {
          setIsLoanModalOpen(false);
          setLoanPreselectedEquipment(null);
          setLoanPreselectedLocationId(null);
        }}
        equipmentList={equipment}
        locationList={locations}
        preselectedEquipment={loanPreselectedEquipment}
        preselectedLocationId={loanPreselectedLocationId}
        onSuccess={handleMovementSuccess}
        isAuthenticated={!!currentUser}
        onRequireLogin={handleRequireLoginForMovement}
        suspendEscape={isLoginModalOpen}
      />

      <ReturnModal
        isOpen={isReturnModalOpen}
        onClose={() => setIsReturnModalOpen(false)}
        equipment={returnEquipment}
        locationList={locations}
        onSuccess={handleMovementSuccess}
        isAuthenticated={!!currentUser}
        onRequireLogin={handleRequireLoginForMovement}
        suspendEscape={isLoginModalOpen}
      />

      <FaultReportModal
        isOpen={isFaultModalOpen}
        onClose={() => setIsFaultModalOpen(false)}
        equipment={faultEquipment}
        locationList={locations}
        onSuccess={handleFaultSuccess}
        isAuthenticated={!!currentUser}
        onRequireLogin={handleRequireLoginForMovement}
        suspendEscape={isLoginModalOpen}
      />

      <WorkshopDispatchModal
        isOpen={isDispatchModalOpen}
        onClose={() => setIsDispatchModalOpen(false)}
        equipment={dispatchEquipment}
        locationList={locations}
        onSuccess={handleDispatchSuccess}
        isAuthenticated={!!currentUser}
        onRequireLogin={handleRequireLoginForMovement}
        suspendEscape={isLoginModalOpen}
      />

      <WorkshopReturnModal
        isOpen={isWorkshopReturnOpen}
        onClose={() => setIsWorkshopReturnOpen(false)}
        equipment={workshopReturnEquipment}
        locationList={locations}
        onSuccess={handleWorkshopReturnSuccess}
        isAuthenticated={!!currentUser}
        isAdmin={currentUser?.rol === 'ADMIN'}
        onRequireLogin={handleRequireLoginForMovement}
        suspendEscape={isLoginModalOpen}
      />

      <LabelPrintModal
        isOpen={isLabelModalOpen}
        onClose={() => setIsLabelModalOpen(false)}
        equipment={labelEquipment}
        batchEquipment={labelBatchEquipment}
        allEquipment={equipment}
      />

      <EquipmentHistoryModal equipment={historyEquipment} onClose={() => setHistoryEquipment(null)} />
      <HabilitacionReportModal isOpen={isHabilitacionOpen} onClose={() => setIsHabilitacionOpen(false)} />
      <PlanillaMinisterialModal isOpen={isPlanillaOpen} onClose={() => setIsPlanillaOpen(false)} />

      <EquipmentFormDrawer
        isOpen={isEquipmentDrawerOpen}
        onClose={() => {
          setIsEquipmentDrawerOpen(false);
          setEditingEquipment(null);
        }}
        equipment={editingEquipment}
        onSuccess={(msg) => {
          showToast('success', 'Inventario Actualizado', msg);
          loadData();
        }}
        onOpenFlow={(eq, flow) => {
          // MNT-07: el estado se cambia desde su flujo, no desde la ficha.
          if (flow === 'DERIVAR' && !canDispatch) {
            showToast('error', 'Acción no permitida', 'Solo ADMIN y Supervisor General derivan equipos al taller.');
            return;
          }
          if (flow === 'RECIBIR' && !canReceiveFromWorkshop) {
            showToast('error', 'Acción no permitida', 'Tu rol no recibe equipos del taller.');
            return;
          }
          setIsEquipmentDrawerOpen(false);
          setEditingEquipment(null);
          if (flow === 'DERIVAR') handleOpenDispatch(eq);
          else if (flow === 'RECIBIR') handleOpenWorkshopReturn(eq);
          else setActiveTab('traslados');
        }}
      />

      <LocationFormModal
        isOpen={isLocationModalOpen}
        onClose={() => {
          setIsLocationModalOpen(false);
          setEditingLocation(null);
        }}
        location={editingLocation}
        onSuccess={(msg) => {
          showToast('success', 'Sectores Actualizados', msg);
          loadData();
        }}
      />

      <LoginModal
        isOpen={isLoginModalOpen}
        onClose={() => {
          setIsLoginModalOpen(false);
          setLoginReason(undefined);
        }}
        reason={loginReason}
        onSuccess={(user) => {
          setCurrentUser(user);
          showToast('success', `Bienvenido/a ${user.nombre.split(' - ')[0]}`, `Sesión iniciada con rol ${user.rol}.`);
        }}
      />

      {/* Recorrido Guiado Interactivo (desde Centro de Ayuda) */}
      <GuidedTourOverlay
        isOpen={isGuidedTourOpen}
        onClose={() => setIsGuidedTourOpen(false)}
        onNavigateTab={(tab) => setActiveTab(tab)}
      />

      {/* Aviso de instalación PWA (Android / Chrome) */}
      <PwaInstallPrompt />

      {/* Sistema de Notificaciones Reactivas Toast */}
      <Toast
        toast={toast}
        onClose={() => setToast(null)}
      />
    </div>
  );
};

export default App;
