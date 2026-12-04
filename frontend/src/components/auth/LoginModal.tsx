import React, { useState } from 'react';
import { X, Shield, LogIn, UserCheck, AlertCircle, Lock, User } from 'lucide-react';
import { api } from '../../services/api';
import { AuthUser } from '../../types';
import { useEscapeKey } from '../common/useEscapeKey';

interface LoginModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: AuthUser) => void;
  reason?: string;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  reason,
}) => {
  const [loginName, setLoginName] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { user } = await api.login(loginName.trim(), password);
      onSuccess(user);
      setLoginName('');
      setPassword('');
      onClose();
    } catch (err: any) {
      setError(err.message || 'No se pudo iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (userKey: string, pass: string) => {
    setError(null);
    setLoading(true);
    try {
      const { user } = await api.login(userKey, pass);
      onSuccess(user);
      onClose();
    } catch (err: any) {
      setError(err.message || 'No se pudo iniciar sesión.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Acceso operadores"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs"
      onMouseDown={(e) => {
        // Clic en el fondo oscuro cierra el modal (el login no tiene datos que perder)
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="bg-white rounded-2xl border border-slate-200 shadow-2xl w-full max-w-md overflow-hidden flex flex-col max-h-[92vh]">
        <div className="bg-gradient-to-r from-cpvs-blue to-blue-700 px-5 py-4 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2.5">
            <div className="p-2 bg-white/15 rounded-xl">
              <Shield className="w-5 h-5 text-amber-300" />
            </div>
            <div>
              <h3 className="text-sm font-bold tracking-tight">Acceso Operadores CPVS</h3>
              <p className="text-[11px] text-blue-100">Ingresá con tu usuario institucional</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg text-blue-100 hover:text-white hover:bg-white/15 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {reason && (
            <div className="p-3 rounded-xl bg-blue-50 border border-blue-200/80 text-xs text-cpvs-blue font-medium">
              {reason}
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{error}</span>
            </div>
          )}

          <div className="space-y-3">
            <div>
              <label htmlFor="login-usuario" className="block text-xs font-bold text-slate-700 mb-1">Usuario institucional</label>
              <div className="relative">
                <User className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="login-usuario"
                  autoComplete="username"
                  type="text"
                  required
                  autoFocus
                  placeholder="Ej. alejandra, guardia24..."
                  value={loginName}
                  onChange={(e) => setLoginName(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue focus:bg-white"
                />
              </div>
            </div>

            <div>
              <label htmlFor="login-clave" className="block text-xs font-bold text-slate-700 mb-1">Contraseña</label>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                <input
                  id="login-clave"
                  autoComplete="current-password"
                  type="password"
                  required
                  placeholder="••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="w-full pl-9 pr-3 py-2 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-cpvs-blue/20 focus:border-cpvs-blue focus:bg-white"
                />
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full py-2.5 px-4 rounded-xl text-xs font-bold text-white bg-gradient-to-r from-cpvs-blue to-cpvs-cyan hover:from-blue-700 hover:to-teal-600 shadow-sm flex items-center justify-center gap-2 transition-all active:scale-95 disabled:opacity-60 cursor-pointer"
          >
            <LogIn className="w-4 h-4" />
            <span>{loading ? 'Verificando...' : 'Ingresar al Sistema'}</span>
          </button>

          {/* Accesos Rápidos para Entorno Demo / Pruebas */}
          <div className="pt-3 border-t border-slate-100">
            <p className="text-[11px] font-bold text-slate-500 uppercase tracking-wider mb-2">
              Acceso rápido (Entorno Demo / Capacitación)
            </p>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                disabled={loading}
                onClick={() => quickLogin('alejandra', '1234')}
                className="p-2 rounded-xl border border-blue-200 bg-blue-50/70 hover:bg-blue-100/80 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-cpvs-blue">
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>Alejandra</span>
                </div>
                <span className="text-[11px] text-slate-600 block">ADMIN · Backoffice total</span>
              </button>

              <button
                type="button"
                disabled={loading}
                onClick={() => quickLogin('guardia24', '1234')}
                className="p-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-left transition-colors cursor-pointer"
              >
                <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>Guardia 24/7</span>
                </div>
                <span className="text-[11px] text-slate-600 block">SUPERVISOR_GENERAL</span>
              </button>
            </div>
          </div>
        </form>
      </div>
    </div>
  );
};
