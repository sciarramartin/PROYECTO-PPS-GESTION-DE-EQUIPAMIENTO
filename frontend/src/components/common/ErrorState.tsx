import React from 'react';
import { AlertCircle, RefreshCw } from 'lucide-react';

interface ErrorStateProps {
  title?: string;
  message?: string;
  onRetry?: () => void;
  retrying?: boolean;
  /** Variante compacta (banner) o centrada (reemplaza el contenido de la vista). */
  variant?: 'banner' | 'panel';
}

export const DEFAULT_CONNECTION_ERROR =
  'No pudimos conectar con el servidor. Revisá tu conexión a internet y volvé a intentar. Si el problema sigue, avisá a Sistemas.';

/**
 * Estado de error reutilizable. Evita mostrar "0 equipos" o "todos libres"
 * cuando en realidad la carga falló (en un entorno clínico eso induce a error).
 */
export const ErrorState: React.FC<ErrorStateProps> = ({
  title = 'No se pudieron cargar los datos',
  message = DEFAULT_CONNECTION_ERROR,
  onRetry,
  retrying = false,
  variant = 'banner',
}) => {
  const retryButton = onRetry && (
    <button
      type="button"
      onClick={onRetry}
      disabled={retrying}
      className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 min-h-[40px] rounded-xl text-xs font-bold text-white bg-rose-600 hover:bg-rose-700 disabled:opacity-60 transition-all active:scale-95 cursor-pointer shrink-0"
    >
      <RefreshCw className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`} />
      <span>{retrying ? 'Reintentando...' : 'Reintentar'}</span>
    </button>
  );

  if (variant === 'panel') {
    return (
      <div
        role="alert"
        className="bg-white rounded-2xl border border-rose-200 shadow-xs py-14 px-6 text-center space-y-3"
      >
        <AlertCircle className="w-9 h-9 text-rose-500 mx-auto" />
        <p className="text-sm font-bold text-slate-900">{title}</p>
        <p className="text-xs text-slate-600 max-w-md mx-auto leading-relaxed">{message}</p>
        {retryButton}
      </div>
    );
  }

  return (
    <div
      role="alert"
      className="p-4 bg-rose-50 border-l-4 border-l-rose-500 rounded-xl text-xs text-rose-800 flex flex-col sm:flex-row sm:items-center gap-3 shadow-xs"
    >
      <div className="flex items-start gap-2 flex-1 min-w-0">
        <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
        <div>
          <p className="font-bold">{title}</p>
          <p className="leading-relaxed">{message}</p>
        </div>
      </div>
      {retryButton}
    </div>
  );
};
