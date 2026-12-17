import React, { useEffect, useState } from 'react';
import { useEscapeKey } from '../common/useEscapeKey';
import { ArrowLeft, Bell, CheckCheck, AlertTriangle, Info, CheckCircle2, Smartphone, ShieldCheck } from 'lucide-react';
import { AppNotification } from '../../types';

interface NotificationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: AppNotification[];
  onNotificationClick: (notif: AppNotification) => void;
  onMarkAllAsRead: () => void;
  onRequestPushPermission: () => void;
  permissionStatus: NotificationPermission | 'unsupported';
}

type Filtro = 'TODAS' | 'URGENTES';

const ESTILO_TIPO: Record<AppNotification['type'], { circulo: string; icono: React.ReactNode }> = {
  ALERT: { circulo: 'bg-rose-100 text-rose-700', icono: <AlertTriangle className="w-5 h-5" /> },
  WARNING: { circulo: 'bg-amber-100 text-amber-800', icono: <AlertTriangle className="w-5 h-5" /> },
  SUCCESS: { circulo: 'bg-emerald-100 text-emerald-800', icono: <CheckCircle2 className="w-5 h-5" /> },
  INFO: { circulo: 'bg-blue-100 text-cpvs-blue', icono: <Info className="w-5 h-5" /> },
};

/**
 * Notificaciones a pantalla completa, con filas como en una red social: círculo de color, título,
 * mensaje corto, hora y un punto azul en las que no se leyeron. Tocar una fila lleva a su acción.
 */
export const NotificationCenter: React.FC<NotificationCenterProps> = ({
  isOpen,
  onClose,
  notifications,
  onNotificationClick,
  onMarkAllAsRead,
  onRequestPushPermission,
  permissionStatus,
}) => {
  const [filtro, setFiltro] = useState<Filtro>('TODAS');
  useEscapeKey(isOpen, onClose);

  useEffect(() => {
    if (!isOpen) return;
    setFiltro('TODAS');
    const previo = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previo;
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const sinLeer = notifications.filter((n) => !n.read).length;
  const urgentes = notifications.filter((n) => n.type === 'ALERT').length;
  const visibles = filtro === 'URGENTES' ? notifications.filter((n) => n.type === 'ALERT') : notifications;
  const nuevas = visibles.filter((n) => !n.read);
  const anteriores = visibles.filter((n) => n.read);

  const fila = (notif: AppNotification) => {
    const estilo = ESTILO_TIPO[notif.type] ?? ESTILO_TIPO.INFO;
    return (
      <li key={notif.id}>
        <button
          type="button"
          onClick={() => onNotificationClick(notif)}
          className={`w-full text-left flex items-start gap-3 px-4 py-3.5 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-cpvs-blue ${
            notif.read ? 'bg-white hover:bg-slate-50' : 'bg-blue-50/70 hover:bg-blue-50'
          }`}
        >
          <span className={`shrink-0 w-10 h-10 rounded-full flex items-center justify-center ${estilo.circulo}`}>{estilo.icono}</span>
          <span className="flex-1 min-w-0">
            <span className="flex items-baseline justify-between gap-3">
              <span className={`text-sm leading-snug text-slate-900 ${notif.read ? 'font-semibold' : 'font-bold'}`}>{notif.title}</span>
              <span className="shrink-0 text-xs text-slate-500">{notif.timestamp}</span>
            </span>
            <span className="mt-0.5 block text-[13px] text-slate-600 leading-snug line-clamp-2">{notif.message}</span>
          </span>
          {!notif.read && <span aria-label="Sin leer" className="shrink-0 mt-2 w-2.5 h-2.5 rounded-full bg-cpvs-blue" />}
        </button>
      </li>
    );
  };

  const seccion = (titulo: string, items: AppNotification[]) =>
    items.length === 0 ? null : (
      <section aria-label={titulo}>
        <h3 className="px-4 pt-4 pb-1.5 text-xs font-bold uppercase tracking-wide text-slate-500">{titulo}</h3>
        <ul className="divide-y divide-slate-100 border-y border-slate-100">{items.map(fila)}</ul>
      </section>
    );

  return (
    <div role="dialog" aria-modal="true" aria-label="Notificaciones" className="fixed inset-0 z-50 bg-slate-100 overflow-y-auto">
      <div className="mx-auto w-full max-w-xl min-h-full bg-white shadow-xl flex flex-col">
        <header className="sticky top-0 z-10 bg-white/95 backdrop-blur border-b border-slate-200">
          <div className="flex items-center gap-2 px-2 py-2.5">
            <button
              type="button"
              onClick={onClose}
              aria-label="Volver"
              className="p-2 rounded-full text-slate-700 hover:bg-slate-100 cursor-pointer"
            >
              <ArrowLeft className="w-5 h-5" />
            </button>
            <h2 className="flex-1 text-lg font-bold text-slate-900">Notificaciones</h2>
            {sinLeer > 0 && (
              <button
                type="button"
                onClick={onMarkAllAsRead}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-bold text-cpvs-blue hover:bg-blue-50 cursor-pointer"
              >
                <CheckCheck className="w-4 h-4" />
                Marcar todas como leídas
              </button>
            )}
          </div>
          <div role="tablist" aria-label="Filtro de notificaciones" className="flex">
            {(
              [
                ['TODAS', 'Todas', notifications.length],
                ['URGENTES', 'Urgentes', urgentes],
              ] as const
            ).map(([valor, texto, cantidad]) => (
              <button
                key={valor}
                type="button"
                role="tab"
                aria-selected={filtro === valor}
                onClick={() => setFiltro(valor)}
                className={`flex-1 py-2.5 text-sm font-bold border-b-2 cursor-pointer transition-colors ${
                  filtro === valor ? 'border-cpvs-blue text-slate-900' : 'border-transparent text-slate-500 hover:text-slate-800'
                }`}
              >
                {texto}
                <span className="ml-1.5 text-xs font-semibold text-slate-400">{cantidad}</span>
              </button>
            ))}
          </div>
        </header>

        {permissionStatus !== 'granted' && permissionStatus !== 'unsupported' && (
          <button
            type="button"
            onClick={onRequestPushPermission}
            className="mx-4 mt-3 inline-flex items-center gap-2 self-start px-3 py-1.5 rounded-full bg-slate-100 text-xs font-bold text-cpvs-blue hover:bg-slate-200 cursor-pointer"
          >
            <Smartphone className="w-4 h-4" />
            Activar avisos en el celular
          </button>
        )}

        <div className="flex-1 pb-8">
          {visibles.length === 0 ? (
            <div className="py-24 px-6 text-center text-slate-500">
              {filtro === 'URGENTES' ? <ShieldCheck className="w-12 h-12 text-emerald-500 mx-auto" /> : <Bell className="w-12 h-12 text-slate-300 mx-auto" />}
              <p className="mt-3 text-sm font-bold text-slate-800">
                {filtro === 'URGENTES' ? 'No hay alertas urgentes' : 'No hay notificaciones'}
              </p>
              <p className="mt-1 text-xs">Cuando haya algo para revisar, va a aparecer acá.</p>
            </div>
          ) : (
            <>
              {seccion('Nuevas', nuevas)}
              {seccion(nuevas.length > 0 ? 'Anteriores' : 'Leídas', anteriores)}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
