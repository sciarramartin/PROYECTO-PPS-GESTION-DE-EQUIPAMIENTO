import React, { useEffect, useRef, useState } from 'react';
import { X, Camera, AlertCircle } from 'lucide-react';

interface SerialScannerOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  /** Texto leído del código (QR o código de barras de la placa). */
  onDetected: (text: string) => void;
}

const FORMATOS = ['qr_code', 'code_128', 'code_39', 'code_93', 'ean_13', 'data_matrix', 'itf', 'codabar'];

/**
 * Lector con cámara para el número de serie de la placa. Usa el detector nativo del
 * navegador y, si no existe (iOS, Firefox), ZXing. Solo devuelve el texto leído:
 * la comparación con el equipo la hace quien lo abre y el servidor.
 */
export const SerialScannerOverlay: React.FC<SerialScannerOverlayProps> = ({ isOpen, onClose, onDetected }) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [iniciando, setIniciando] = useState(true);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    let stream: MediaStream | null = null;
    let interval: ReturnType<typeof setInterval> | null = null;
    let zxingControls: any = null;
    setError(null);
    setIniciando(true);

    const encontrado = (texto: string) => {
      if (cancelled || !texto) return;
      cancelled = true;
      if (navigator.vibrate) navigator.vibrate(60);
      onDetected(texto.trim());
    };

    const iniciar = async () => {
      if (typeof window.isSecureContext === 'boolean' && !window.isSecureContext) {
        setError('La cámara requiere HTTPS. Escribí la serie a mano o usá el lector.');
        setIniciando(false);
        return;
      }
      if (!navigator.mediaDevices?.getUserMedia) {
        setError('Este navegador no permite abrir la cámara. Escribí la serie a mano o usá el lector.');
        setIniciando(false);
        return;
      }
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });
        if (cancelled) return;
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play().catch(() => undefined);
        setIniciando(false);

        const Detector = (window as any).BarcodeDetector;
        let detector: any = null;
        if (Detector) {
          try {
            detector = new Detector({ formats: FORMATOS });
          } catch {
            try {
              detector = new Detector();
            } catch {
              detector = null;
            }
          }
        }
        if (detector) {
          interval = setInterval(async () => {
            if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes?.[0]?.rawValue) encontrado(codes[0].rawValue);
            } catch {
              // fotograma fallido: se reintenta
            }
          }, 300);
          return;
        }
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (cancelled || !videoRef.current) return;
        const reader = new BrowserMultiFormatReader();
        zxingControls = await (reader as any).decodeFromVideoElement(videoRef.current, (result: { getText: () => string } | null) => {
          if (result) encontrado(result.getText());
        });
      } catch (err) {
        const name = (err as DOMException)?.name;
        setIniciando(false);
        if (name === 'NotAllowedError' || name === 'SecurityError') setError('Permiso de cámara denegado. Habilitalo en el navegador o escribí la serie a mano.');
        else if (name === 'NotFoundError' || name === 'OverconstrainedError') setError('No se encontró una cámara en este dispositivo.');
        else if (name === 'NotReadableError' || name === 'AbortError') setError('La cámara está en uso por otra aplicación.');
        else setError('No se pudo abrir la cámara. Escribí la serie a mano o usá el lector.');
      }
    };
    iniciar();

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
      try {
        zxingControls?.stop?.();
      } catch {
        // nada
      }
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [isOpen, onDetected]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Escanear número de serie"
      className="fixed inset-0 z-[70] bg-slate-900/80 flex items-end sm:items-center justify-center sm:p-4"
    >
      <div className="bg-white w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl overflow-hidden shadow-2xl">
        <div className="flex items-center justify-between px-4 py-3 bg-slate-900 text-white">
          <span className="flex items-center gap-2 text-sm font-bold">
            <Camera className="w-4 h-4" /> Escanear la placa del equipo
          </span>
          <button type="button" onClick={onClose} aria-label="Cerrar cámara" className="p-2 min-w-[40px] min-h-[40px] flex items-center justify-center rounded-lg hover:bg-white/10 cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="relative bg-black aspect-[4/3]">
          <video ref={videoRef} playsInline muted className="w-full h-full object-cover" />
          {!error && (
            <div className="absolute inset-6 border-2 border-emerald-400/80 rounded-xl pointer-events-none" aria-hidden="true" />
          )}
          {iniciando && !error && <p className="absolute inset-0 flex items-center justify-center text-xs text-white/80">Abriendo la cámara…</p>}
        </div>
        <div className="p-4 space-y-3">
          {error ? (
            <div className="p-3 bg-rose-50 border border-rose-200 rounded-xl text-xs text-rose-800 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          ) : (
            <p className="text-[11px] text-slate-500">Apuntá al código QR o de barras de la placa. Se completa solo al leerlo.</p>
          )}
          <button type="button" onClick={onClose} className="w-full px-4 py-2.5 min-h-[44px] text-xs font-bold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-xl cursor-pointer">
            Cerrar y escribir a mano
          </button>
        </div>
      </div>
    </div>
  );
};
