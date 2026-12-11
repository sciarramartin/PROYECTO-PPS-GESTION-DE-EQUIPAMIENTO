import React, { useState, useMemo, useEffect } from 'react';
import {
  HelpCircle,
  BookOpen,
  Zap,
  QrCode,
  ArrowRight,
  ArrowLeft,
  ChevronDown,
  ChevronUp,
  Monitor,
  ArrowLeftRight,
  Building2,
  Bell,
  Printer,
  ShieldCheck,
  Sparkles,
  Copy,
  Check,
  Search,
  LogIn,
  Play,
  ExternalLink,
  Download,
  Smartphone,
  Wrench
} from 'lucide-react';
import { useLt8Minutes } from '../common/useSystemConfig';
import { canPromptInstall, isStandalone, onInstallAvailability, promptInstall } from '../../services/pwaInstall';

interface HelpCenterViewProps {
  onNavigateTab: (tab: 'dashboard' | 'equipos' | 'traslados' | 'taller' | 'ubicaciones' | 'admin') => void;
  onOpenLoan: () => void;
  onOpenScanner: () => void;
  onOpenNotifications: () => void;
  onOpenLogin: () => void;
  onStartGuidedTour: () => void;
  isAdmin: boolean;
}

interface FaqItem {
  id: string;
  category: 'Uso diario' | 'Taller' | 'Escáner y QR' | 'Estados y Limpieza' | 'Administración';
  question: string;
  answer: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const HelpCenterView: React.FC<HelpCenterViewProps> = ({
  onNavigateTab,
  onOpenLoan,
  onOpenScanner,
  onOpenNotifications,
  onOpenLogin,
  onStartGuidedTour,
  isAdmin
}) => {
  const lt8Minutos = useLt8Minutes();
  const [faqSearch, setFaqSearch] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string | null>('faq-1');
  const [copiedLink, setCopiedLink] = useState(false);
  const [canInstall, setCanInstall] = useState<boolean>(() => canPromptInstall());
  const [installMessage, setInstallMessage] = useState<string | null>(null);

  const appUrl = typeof window !== 'undefined' ? window.location.origin : '';

  useEffect(() => {
    setCanInstall(canPromptInstall());
    return onInstallAvailability(setCanInstall);
  }, []);

  const handleInstallApp = async () => {
    if (isStandalone()) {
      setInstallMessage('La app ya está instalada en este dispositivo.');
      return;
    }

    const outcome = await promptInstall();
    if (outcome === 'accepted') {
      setInstallMessage('¡Listo! La app quedó instalada en tu pantalla de inicio.');
    } else if (outcome === 'dismissed') {
      setInstallMessage('Instalación cancelada. Podés intentarlo de nuevo cuando quieras.');
    } else {
      setInstallMessage('Tu navegador no mostró el instalador automático. Seguí los pasos de abajo según tu celular.');
    }
  };

  const handleCopyUrl = async () => {
    try {
      await navigator.clipboard.writeText(appUrl);
      setCopiedLink(true);
      setTimeout(() => setCopiedLink(false), 2500);
    } catch {
      setCopiedLink(false);
    }
  };

  const faqItems: FaqItem[] = useMemo(
    () => [
      {
        id: 'faq-taller-1',
        category: 'Taller',
        question: '¿Qué hago si un equipo falla?',
        answer:
          'Tocá "Falla" sobre el equipo (en el Inventario, en Traslados o escaneando su QR) y elegí la falla del listado. El equipo queda bloqueado al instante: nadie puede prestarlo. Si estaba en una cama, el traslado se cierra solo y no pide LT8. Las fallas de alarma de presión o volumen mínimo se marcan como críticas en el Tablero.',
        actionLabel: 'Ir a Inventario',
        onAction: () => onNavigateTab('equipos'),
      },
      {
        id: 'faq-taller-2',
        category: 'Taller',
        question: '¿Cómo lo entrego al taller interno o al service externo?',
        answer:
          'El Supervisor General o la administración toca "Entregar al taller" en el equipo con falla y carga el nombre del taller y su contacto. Desde ese momento cuenta el tiempo en taller.',
        actionLabel: 'Abrir pantalla Taller',
        onAction: () => onNavigateTab('taller'),
      },
      {
        id: 'faq-taller-3',
        category: 'Taller',
        question: '¿Qué significan los colores de la pantalla Taller y cuándo reclamar?',
        answer:
          'Verde: menos de 7 días en taller. Ámbar: de 7 a 14 días, es momento de reclamar. Rojo: 15 días o más, demorado. Cada 7 días el sistema genera un recordatorio en la campana de alertas. Con "Reclamar" registrás la fecha y una nota de a quién llamaste; los umbrales se cambian en Admin > Configuración.',
        actionLabel: 'Abrir pantalla Taller',
        onAction: () => onNavigateTab('taller'),
      },
      {
        id: 'faq-taller-4',
        category: 'Taller',
        question: '¿Cómo recibo un equipo que vuelve del taller?',
        answer:
          'Tocá "Recibir", ingresá o escaneá el número de serie de la placa física (nunca se completa solo) y elegí Reparado o Irreparable. Si la serie no coincide, el sistema bloquea la recepción, avisa en rojo y deja registrada la inconsistencia. Reparado vuelve Disponible a su servicio sin pedir LT8; Irreparable queda fuera de servicio para la baja patrimonial.',
      },
      {
        id: 'faq-taller-5',
        category: 'Taller',
        question: '¿Puedo poner un equipo "En Taller" o "En Paciente" editando la ficha?',
        answer:
          'No. Los estados "Esperando taller", "En Taller" y "En Paciente" cambian solo por sus circuitos (reporte de falla, entrega al taller, préstamo, devolución, recepción del taller) para que siempre haya una orden o un traslado que los respalde. La ficha muestra el estado y un enlace a la orden o al traslado vigente.',
      },
      {
        id: 'faq-1',
        category: 'Uso diario',
        question: '¿Cómo entrego o asigno un equipo a una habitación o paciente?',
        answer:
          'Tocá el botón azul "+ Asignar equipo a sala" arriba de la pantalla. Elegí el equipo disponible (ej. Bomba #09 o Respirador R-01), seleccioná la sala o cama destino y confirmá. Para registrar el movimiento tenés que tener la sesión iniciada con tu usuario: queda a tu nombre con el turno (diurno, nocturno o fin de semana). El stock se descuenta solo al instante.',
        actionLabel: 'Probar ahora: Asignar equipo',
        onAction: onOpenLoan
      },
      {
        id: 'faq-2',
        category: 'Uso diario',
        question: '¿Qué hago cuando el paciente deja de usar el equipo?',
        answer:
          `Entrá a la pestaña "Traslados" (o escaneá el QR del equipo directamente). Tocá "Reingreso" sobre el equipo en uso y marcá la confirmación sanitaria LT8 (limpieza/desinfección con ${lt8Minutos} minutos de contacto, en un solo tilde). Si el equipo tuvo algún desperfecto, tocá "Falla" en lugar de reingresarlo: queda bloqueado y pasa al circuito de taller.`,
        actionLabel: 'Ir a Traslados',
        onAction: () => onNavigateTab('traslados')
      },
      {
        id: 'faq-3',
        category: 'Escáner y QR',
        question: '¿Cómo uso el escáner QR desde el celular?',
        answer:
          'En pantallas móviles aparece el botón flotante "Escanear QR" abajo a la derecha. Al tocarlo se abre la cámara: apuntás al sticker pegado en el equipo y te muestra automáticamente qué equipo es, su número de serie y el botón directo para Prestar o Reingresar.',
        actionLabel: 'Abrir Escáner',
        onAction: onOpenScanner
      },
      {
        id: 'faq-4',
        category: 'Escáner y QR',
        question: '¿Cómo imprimo etiquetas cuadradas para pegar en los equipos?',
        answer:
          'Andá a "Inventario", buscá el equipo (o usá "Imprimir Etiquetas" para lotes) y tocá el ícono de impresora. Se genera un sticker cuadrado minimalista con el código visible, QR centrado y número de serie grande, listo para imprimir y recortar.',
        actionLabel: 'Ir a Inventario',
        onAction: () => onNavigateTab('equipos')
      },
      {
        id: 'faq-5',
        category: 'Estados y Limpieza',
        question: '¿Qué significan los colores Disponible, En Uso / En Paciente y En Service?',
        answer:
          'Verde (Disponible): listo en depósito para entregar. Azul/Celeste (En Paciente): está asignado a una sala o cama activa. Naranja (Esperando taller): tiene la falla reportada, está bloqueado en el lugar que se eligió y todavía no se entregó al taller. Ámbar (En Taller): ya se entregó al taller y no puede asignarse a pacientes hasta que se reciba reparado.'
      },
      {
        id: 'faq-6',
        category: 'Estados y Limpieza',
        question: '¿Qué significa que un equipo sea "Tercero"?',
        answer:
          'Significa que el equipo no es propio de la clínica sino provisto o alquilado por un tercero/empresa externa. Se muestra identificado como "Tercero" sin pedirte CUIT ni datos administrativos extra cada vez que lo movés entre salas.'
      },
      {
        id: 'faq-7',
        category: 'Uso diario',
        question: '¿Necesito iniciar sesión para consultar dónde está un equipo?',
        answer:
          'No. Cualquier integrante de guardia puede consultar el Tablero, el Inventario y los Sectores. Para registrar préstamos, devoluciones y fallas, ver la pantalla Taller, el historial de un equipo y las alertas necesitás iniciar sesión con tu usuario; crear o editar equipos, ubicaciones, tipos y sedes es solo para la administración.',
        actionLabel: 'Abrir pantalla de Ingreso',
        onAction: onOpenLogin
      },
      {
        id: 'faq-8',
        category: 'Administración',
        question: '¿Cómo agrego o modifico tipos de equipos, modelos, sedes o ubicaciones?',
        answer:
          'Iniciá sesión como Administrador y entrá en la pestaña "Admin" (Backoffice). Desde allí podés gestionar Artículos/Modelos, Equipos físicos, Ubicaciones/Camas, Tipos de Equipo (ej. Ecógrafo, Monitor) y Sedes/Edificios de la clínica.',
        actionLabel: isAdmin ? 'Ir a Backoffice Admin' : 'Ingresar como Admin',
        onAction: () => (isAdmin ? onNavigateTab('admin') : onOpenLogin())
      }
    ],
    [isAdmin, lt8Minutos, onNavigateTab, onOpenLoan, onOpenLogin, onOpenScanner]
  );

  const filteredFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return faqItems;
    return faqItems.filter(
      (f) =>
        f.question.toLowerCase().includes(q) ||
        f.answer.toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
    );
  }, [faqItems, faqSearch]);

  const quickLinks = [
    {
      title: 'Tablero General',
      desc: 'Ver stock libre y por servicio',
      icon: Sparkles,
      color: 'bg-blue-50 text-cpvs-blue border-blue-200',
      onClick: () => onNavigateTab('dashboard')
    },
    {
      title: 'Asignar a Sala',
      desc: 'Entregar equipo a paciente/cama',
      icon: Zap,
      color: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      onClick: onOpenLoan
    },
    {
      title: 'Inventario y Stickers',
      desc: 'Buscar equipos e imprimir QR',
      icon: Monitor,
      color: 'bg-indigo-50 text-indigo-700 border-indigo-200',
      onClick: () => onNavigateTab('equipos')
    },
    {
      title: 'Traslados y Reingreso',
      desc: 'Devolver equipos y certificar LT8',
      icon: ArrowLeftRight,
      color: 'bg-amber-50 text-amber-800 border-amber-200',
      onClick: () => onNavigateTab('traslados')
    },
    {
      title: 'Taller',
      desc: 'Equipos en reparación, semáforo y reclamos',
      icon: Wrench,
      color: 'bg-orange-50 text-orange-800 border-orange-200',
      onClick: () => onNavigateTab('taller')
    },
    {
      title: 'Sectores y Camas',
      desc: 'Ver qué hay en cada habitación',
      icon: Building2,
      color: 'bg-cyan-50 text-cyan-800 border-cyan-200',
      onClick: () => onNavigateTab('ubicaciones')
    },
    {
      title: 'Alertas de Guardia',
      desc: 'Retención 48/72 h, taller y serie inconsistente',
      icon: Bell,
      color: 'bg-rose-50 text-rose-700 border-rose-200',
      onClick: onOpenNotifications
    }
  ];

  return (
    <div className="space-y-6">
      {/* Banner Introductorio Sencillo */}
      <section className="bg-gradient-to-br from-cpvs-blue via-blue-700 to-cyan-700 text-white rounded-2xl p-5 sm:p-7 shadow-lg border border-blue-500/30">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-5">
          <div className="space-y-2 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/15 text-xs font-bold tracking-wide">
              <HelpCircle className="w-4 h-4 text-amber-300" />
              <span>Centro de Ayuda y Manual Simple</span>
            </div>
            <h2 className="text-xl sm:text-2xl font-black tracking-tight">
              ¿Cómo funciona la app de Trazabilidad Biomédica?
            </h2>
            <p className="text-sm text-blue-100 leading-relaxed">
              Esta herramienta sirve para saber <strong>en segundos dónde está cada equipo médico</strong> (bombas,
              respiradores, monitores), a qué habitación se entregó, si está limpio y listo para usar, o si está en
              taller. Todo pensado para usar rápido desde el celular o la computadora.
            </p>
          </div>

          <div className="flex flex-col sm:flex-row lg:flex-col gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onStartGuidedTour}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 min-h-[46px] rounded-xl bg-amber-400 hover:bg-amber-300 text-slate-950 font-extrabold text-sm shadow-md transition-all active:scale-95 cursor-pointer"
            >
              <Play className="w-4 h-4 fill-slate-950" />
              <span>Ver recorrido guiado paso a paso</span>
            </button>
            <button
              type="button"
              onClick={() => onNavigateTab('dashboard')}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-white/15 hover:bg-white/25 text-white font-semibold text-xs sm:text-sm border border-white/25 transition-all active:scale-95 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver al Tablero</span>
            </button>
          </div>
        </div>

        {/* Link directo para abrir o compartir la app */}
        <div className="mt-5 pt-4 border-t border-white/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-blue-100 flex items-center gap-2 flex-wrap">
            <ExternalLink className="w-4 h-4 text-amber-300 shrink-0" />
            <span className="font-semibold text-white">Link directo para usar la app:</span>
            <code className="bg-slate-950/35 px-2.5 py-1 rounded-lg font-mono text-[11px] text-amber-200 break-all">
              {appUrl}
            </code>
          </div>
          <button
            type="button"
            onClick={handleCopyUrl}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-white text-cpvs-blue font-bold text-xs shadow-xs hover:bg-blue-50 transition-all active:scale-95 cursor-pointer shrink-0"
          >
            {copiedLink ? <Check className="w-4 h-4 text-emerald-600" /> : <Copy className="w-4 h-4" />}
            <span>{copiedLink ? '¡Link copiado!' : 'Copiar link de acceso'}</span>
          </button>
        </div>
      </section>

      {/* Instalación de la App en el celular */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div className="flex items-center gap-2">
            <Smartphone className="w-5 h-5 text-cpvs-blue" />
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              Instalar la app en el celular
            </h3>
          </div>
          <span className="text-xs text-slate-500">Se instala desde el navegador, sin tienda de apps</span>
        </div>

        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          La app es una <strong>PWA</strong>: se agrega a la pantalla de inicio y se abre como una app normal.
          Después funciona con la cámara para escanear y con las etiquetas QR.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
            <div className="text-xs font-bold text-slate-900">Android (Chrome)</div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Abrí esta misma página en Chrome y tocá <strong>Instalar app</strong>. Si no aparece,
              usá el menú <strong>⋮ → Instalar aplicación</strong>.
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 space-y-1">
            <div className="text-xs font-bold text-slate-900">iPhone (Safari)</div>
            <p className="text-[11px] text-slate-600 leading-relaxed">
              Abrí la página en Safari, tocá <strong>Compartir</strong> y elegí
              <strong> Agregar a pantalla de inicio</strong>.
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center gap-3">
          <button
            type="button"
            onClick={handleInstallApp}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 min-h-[44px] rounded-xl bg-cpvs-blue hover:bg-blue-800 text-white font-bold text-xs sm:text-sm shadow-md transition-all active:scale-95 cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>{canInstall ? 'Instalar app' : 'Cómo instalar la app'}</span>
          </button>
          {installMessage && (
            <span className="text-[11px] sm:text-xs font-semibold text-slate-600">
              {installMessage}
            </span>
          )}
        </div>
      </section>

      {/* Explicación en 4 pasos muy simples */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <BookOpen className="w-5 h-5 text-cpvs-blue" />
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
            El circuito completo en 4 pasos simples
          </h3>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {[
            {
              step: '1',
              title: 'Revisás lo disponible',
              text: 'En el Tablero ves cuántos equipos libres hay en cada servicio antes de buscarlos.'
            },
            {
              step: '2',
              title: 'Asignás a habitación',
              text: 'Tocás "+ Asignar equipo a sala" o escaneás su QR y elegís piso, sala o cama.'
            },
            {
              step: '3',
              title: 'Se controla en uso',
              text: 'Mientras está con un paciente figura "En Paciente" y avisa si supera muchas horas.'
            },
            {
              step: '4',
              title: 'Reingreso y Limpieza',
              text: `Cuando se libera, registrás la devolución con limpieza LT8 (${lt8Minutos} min de contacto) para que vuelva a estar libre.`
            }
          ].map((item, idx) => (
            <div
              key={item.step}
              className="relative bg-slate-50 border border-slate-200/80 rounded-xl p-4 flex flex-col gap-2"
            >
              <div className="flex items-center justify-between">
                <span className="w-8 h-8 rounded-full bg-cpvs-blue text-white font-black text-sm flex items-center justify-center shadow-xs">
                  {item.step}
                </span>
                {idx < 3 && (
                  <ArrowRight className="hidden md:block w-4 h-4 text-slate-400" />
                )}
              </div>
              <h4 className="font-bold text-slate-900 text-sm">{item.title}</h4>
              <p className="text-xs text-slate-600 leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* MNT-15: circuito de taller */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <Wrench className="w-5 h-5 text-orange-600" />
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900">Circuito de taller: falla → taller → reingreso</h3>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
          {[
            { step: '1', title: 'Reportás la falla', text: 'Botón "Falla": el equipo queda bloqueado al instante y la orden queda registrada a tu nombre.' },
            { step: '2', title: 'Se entrega al taller', text: 'Se carga el nombre del taller y su contacto; el equipo y la falla ya están en la orden.' },
            { step: '3', title: 'Seguís los días', text: 'La pantalla Taller muestra el semáforo (7 y 15 días), los recordatorios y los reclamos.' },
            { step: '4', title: 'Recibís con la serie', text: 'Se valida la serie de la placa: si coincide y está reparado, vuelve Disponible a su servicio.' },
          ].map((item) => (
            <div key={item.step} className="bg-orange-50/40 border border-orange-200/70 rounded-xl p-4 flex flex-col gap-2">
              <span className="w-8 h-8 rounded-full bg-orange-600 text-white font-black text-sm flex items-center justify-center">{item.step}</span>
              <h4 className="font-bold text-slate-900 text-sm">{item.title}</h4>
              <p className="text-xs text-slate-600 leading-relaxed">{item.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Links Rápidos para usar la App */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
          <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
            Accesos Directos para Usar la App
          </h3>
          <span className="text-xs text-slate-500">Tocá cualquiera para ir directo a esa función</span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {quickLinks.map((link) => {
            const Icon = link.icon;
            return (
              <button
                key={link.title}
                type="button"
                onClick={link.onClick}
                className="group text-left p-4 min-h-[64px] rounded-xl border border-slate-200 hover:border-cpvs-blue bg-white hover:bg-blue-50/40 transition-all shadow-2xs flex items-center gap-3.5 cursor-pointer active:scale-[0.98]"
              >
                <div className={`w-11 h-11 rounded-xl border flex items-center justify-center shrink-0 ${link.color}`}>
                  <Icon className="w-5 h-5" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-slate-900 group-hover:text-cpvs-blue truncate">
                    {link.title}
                  </div>
                  <div className="text-xs text-slate-500 truncate">{link.desc}</div>
                </div>
                <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-cpvs-blue shrink-0" />
              </button>
            );
          })}

          <button
            type="button"
            onClick={onOpenScanner}
            className="group text-left p-4 min-h-[64px] rounded-xl border border-slate-200 hover:border-cpvs-blue bg-white hover:bg-blue-50/40 transition-all shadow-2xs flex items-center gap-3.5 cursor-pointer active:scale-[0.98]"
          >
            <div className="w-11 h-11 rounded-xl border bg-slate-900 text-amber-300 border-slate-800 flex items-center justify-center shrink-0">
              <QrCode className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-sm text-slate-900 group-hover:text-cpvs-blue truncate">
                Escanear Sticker QR
              </div>
              <div className="text-xs text-slate-500 truncate">Abrir cámara para leer etiqueta</div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-cpvs-blue shrink-0" />
          </button>

          <button
            type="button"
            onClick={onOpenLogin}
            className="group text-left p-4 min-h-[64px] rounded-xl border border-slate-200 hover:border-cpvs-blue bg-white hover:bg-blue-50/40 transition-all shadow-2xs flex items-center gap-3.5 cursor-pointer active:scale-[0.98]"
          >
            <div className="w-11 h-11 rounded-xl border bg-slate-100 text-slate-700 border-slate-300 flex items-center justify-center shrink-0">
              <LogIn className="w-5 h-5" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="font-bold text-sm text-slate-900 group-hover:text-cpvs-blue truncate">
                Ingreso / Cambio de Usuario
              </div>
              <div className="text-xs text-slate-500 truncate">Entrar como Operador o Admin</div>
            </div>
            <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-cpvs-blue shrink-0" />
          </button>
        </div>
      </section>

      {/* Manual Corto por Tareas */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-cpvs-blue font-extrabold text-sm">
            <Printer className="w-4 h-4" />
            <span>Manual rápido: Etiquetas QR e Inventario</span>
          </div>
          <ol className="space-y-2 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
            <li>Entrá a <strong>Inventario</strong> y buscá el equipo por número (ej. <code>#09</code> o <code>R-01</code>) o serie.</li>
            <li>Tocá el botón de <strong>Impresora</strong> en la fila del equipo para ver el sticker cuadrado con QR centrado y SN legible.</li>
            <li>Podés imprimir de a uno o seleccionar todo el lote para etiquetar máquinas nuevas.</li>
          </ol>
        </div>

        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
          <div className="flex items-center gap-2 text-cpvs-blue font-extrabold text-sm">
            <ShieldCheck className="w-4 h-4" />
            <span>Manual rápido: Administración (Backoffice)</span>
          </div>
          <ol className="space-y-2 text-xs text-slate-700 list-decimal list-inside leading-relaxed">
            <li>Iniciá sesión arriba con usuario <strong>ADMIN</strong> y entrá a la pestaña <strong>Admin</strong>.</li>
            <li>Cargá nuevos <strong>Artículos/Modelos</strong>, <strong>Equipos</strong>, <strong>Ubicaciones</strong>, <strong>Tipos de Equipo</strong> y <strong>Sedes</strong>.</li>
            <li>Si dejás de usar un tipo o sede, podés darlo de <strong>baja lógica (desactivar)</strong> sin perder el historial clínico.</li>
          </ol>
        </div>
      </section>

      {/* Preguntas Frecuentes (FAQ) */}
      <section className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-6 shadow-xs space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <HelpCircle className="w-5 h-5 text-cpvs-blue" />
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              Preguntas Frecuentes (FAQ)
            </h3>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-3" />
            <input
              type="text"
              value={faqSearch}
              onChange={(e) => setFaqSearch(e.target.value)}
              placeholder="Buscar duda (ej. QR, LT8, admin)..."
              className="w-full pl-9 pr-3 py-2.5 min-h-[42px] text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/30 focus:border-cpvs-blue"
            />
          </div>
        </div>

        <div className="space-y-2.5">
          {filteredFaqs.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500 bg-slate-50 rounded-xl border border-slate-200">
              No encontramos preguntas con "{faqSearch}". Probá borrando el filtro para ver todas.
            </div>
          ) : (
            filteredFaqs.map((faq) => {
              const isOpen = openFaqId === faq.id;
              return (
                <div
                  key={faq.id}
                  className={`rounded-xl border transition-all ${
                    isOpen ? 'border-cpvs-blue bg-blue-50/30' : 'border-slate-200 bg-white hover:bg-slate-50/70'
                  }`}
                >
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenFaqId(isOpen ? null : faq.id)}
                    className="w-full px-4 py-3.5 min-h-[52px] flex items-center justify-between gap-3 text-left cursor-pointer"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-2.5">
                      <span className="inline-block w-fit px-2 py-0.5 rounded-md text-[11px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                        {faq.category}
                      </span>
                      <span className="font-bold text-xs sm:text-sm text-slate-900">{faq.question}</span>
                    </div>
                    {isOpen ? (
                      <ChevronUp className="w-5 h-5 text-cpvs-blue shrink-0" />
                    ) : (
                      <ChevronDown className="w-5 h-5 text-slate-400 shrink-0" />
                    )}
                  </button>

                  {isOpen && (
                    <div className="px-4 pb-4 pt-1 text-xs sm:text-sm text-slate-700 leading-relaxed space-y-3 border-t border-slate-200/60">
                      <p>{faq.answer}</p>
                      {faq.actionLabel && faq.onAction && (
                        <button
                          type="button"
                          onClick={faq.onAction}
                          className="inline-flex items-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl bg-cpvs-blue hover:bg-blue-800 text-white text-xs font-bold transition-all active:scale-95 cursor-pointer"
                        >
                          <span>{faq.actionLabel}</span>
                          <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </div>
              );
            })
          )}
        </div>
      </section>
    </div>
  );
};
