import React, { useState, useEffect, useRef } from 'react';
import {
  X,
  Camera,
  Flashlight,
  Search,
  AlertTriangle,
  Zap,
  ShieldCheck,
  MapPin,
  Building2,
  RotateCcw,
} from 'lucide-react';
import { Equipment } from '../../types';
import { formatEquipmentCode } from '../equipment/EquipmentTable';

interface MobileScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  equipmentList: Equipment[];
  onEquipmentDetected: (equipment: Equipment) => void;
}

export const MobileScannerModal: React.FC<MobileScannerModalProps> = ({
  isOpen,
  onClose,
  equipmentList,
  onEquipmentDetected,
}) => {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [torchOn, setTorchOn] = useState<boolean>(false);
  const [torchSupported, setTorchSupported] = useState<boolean>(false);
  const [manualCode, setManualCode] = useState<string>('');
  const [detectedEquipment, setDetectedEquipment] = useState<Equipment | null>(null);

  const playScanChime = () => {
    try {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        const ctx = new AudioCtx();
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(880, ctx.currentTime);
        osc.frequency.exponentialRampToValueAtTime(1320, ctx.currentTime + 0.12);
        gain.gain.setValueAtTime(0.15, ctx.currentTime);
        gain.gain.linearRampToValueAtTime(0.01, ctx.currentTime + 0.15);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start();
        osc.stop(ctx.currentTime + 0.15);
      }
      if (navigator.vibrate) {
        navigator.vibrate([80, 40, 80]);
      }
    } catch {
      // AudioContext blocked or unavailable
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      setDetectedEquipment(null);
      setManualCode('');
      setCameraError(null);
      return;
    }

    startCamera();
    return () => {
      stopCamera();
    };
  }, [isOpen]);

  // Escaneo automático: BarcodeDetector nativo si existe; si no, ZXing como fallback.
  useEffect(() => {
    if (!isOpen || detectedEquipment) return;

    let cancelled = false;
    let interval: ReturnType<typeof setInterval> | null = null;
    let zxingReader: any = null;
    let zxingControls: any = null;

    const startScanning = async () => {
      // Al volver de la ficha del equipo, el <video> se remonta: reattach del stream.
      const video = videoRef.current;
      if (video && streamRef.current && video.srcObject !== streamRef.current) {
        video.srcObject = streamRef.current;
        try {
          await video.play();
        } catch {
          // El navegador puede bloquear el autoplay hasta que haya interacción.
        }
      }

      const BarcodeDetectorApi = (window as any).BarcodeDetector;

      if (BarcodeDetectorApi) {
        let detector: any = null;
        try {
          detector = new BarcodeDetectorApi({ formats: ['qr_code', 'code_128', 'code_39'] });
        } catch {
          detector = null;
        }

        if (detector) {
          interval = setInterval(async () => {
            if (cancelled || !videoRef.current || videoRef.current.readyState < 2) return;
            try {
              const codes = await detector.detect(videoRef.current);
              if (codes && codes.length > 0 && codes[0].rawValue) {
                handleCodeFound(codes[0].rawValue);
              }
            } catch {
              // ignore transient frame error
            }
          }, 350);
          return;
        }
      }

      // Fallback para navegadores sin BarcodeDetector (iOS, Firefox, algunos Android).
      try {
        const { BrowserMultiFormatReader } = await import('@zxing/browser');
        if (cancelled || !videoRef.current) return;

        zxingReader = new BrowserMultiFormatReader();
        zxingControls = await (zxingReader as any).decodeFromVideoElement(
          videoRef.current,
          (result: { getText: () => string } | null) => {
            if (cancelled || !result) return;
            const text = result.getText?.();
            if (text) handleCodeFound(text);
          }
        );
      } catch {
        // Si ZXing falla, queda el ingreso manual.
      }
    };

    startScanning();

    return () => {
      cancelled = true;
      if (interval) clearInterval(interval);
      try {
        zxingControls?.stop?.();
      } catch {
        // ignore
      }
      try {
        zxingReader?.reset?.();
      } catch {
        // ignore
      }
    };
  }, [isOpen, detectedEquipment, equipmentList]);

  const startCamera = async () => {
    setCameraError(null);
    try {
      if (typeof window.isSecureContext === 'boolean' && !window.isSecureContext) {
        setCameraError(
          'La cámara requiere HTTPS. Abrí la app desde una URL segura (https://) o usá el ingreso manual.'
        );
        return;
      }

      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError('El navegador no soporta acceso directo a cámara. Usá el ingreso rápido inferior.');
        return;
      }

      const mediaStream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: { ideal: 'environment' },
          width: { ideal: 1280 },
          height: { ideal: 720 },
        },
        audio: false,
      });

      streamRef.current = mediaStream;
      if (videoRef.current) {
        videoRef.current.srcObject = mediaStream;
        await videoRef.current.play();
      }

      const track = mediaStream.getVideoTracks()[0];
      const capabilities = track.getCapabilities ? track.getCapabilities() : null;
      if (capabilities && (capabilities as unknown as { torch?: boolean }).torch) {
        setTorchSupported(true);
      }
    } catch (error) {
      const name = (error as DOMException)?.name;
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        setCameraError(
          'Permiso de cámara denegado. Habilitalo en los ajustes del navegador o usá el ingreso manual.'
        );
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        setCameraError('No se encontró una cámara disponible en este dispositivo.');
      } else if (name === 'NotReadableError' || name === 'AbortError') {
        setCameraError('La cámara está siendo usada por otra aplicación. Cerrala e intentá de nuevo.');
      } else {
        setCameraError('Cámara no disponible. Podés escribir el N° de sticker o usar el acceso rápido.');
      }
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setTorchOn(false);
  };

  const toggleTorch = async () => {
    if (!streamRef.current) return;
    const track = streamRef.current.getVideoTracks()[0];
    try {
      await track.applyConstraints({
        advanced: [{ torch: !torchOn } as unknown as MediaTrackConstraintSet],
      });
      setTorchOn(!torchOn);
    } catch {
      // ignore
    }
  };

  const handleCodeFound = (code: string) => {
    const clean = code.trim().toLowerCase();
    if (!clean) return;

    const found = equipmentList.find((eq) => {
      const sticker = (eq.numero_sticker || '').toLowerCase();
      const qr = (eq.codigo_qr || '').toLowerCase();
      const serie = (eq.numero_serie || '').toLowerCase();
      const formatted = formatEquipmentCode(eq.numero_sticker).toLowerCase();

      return (
        sticker === clean ||
        qr === clean ||
        serie === clean ||
        formatted === clean ||
        (sticker !== '' && clean.includes(sticker)) ||
        (qr !== '' && clean.includes(qr)) ||
        (serie !== '' && clean.includes(serie))
      );
    });

    if (found) {
      playScanChime();
      setCameraError(null);
      setDetectedEquipment(found);
    } else {
      setCameraError(`Código "${code}" no encontrado en el inventario.`);
    }
  };

  const confirmAction = () => {
    if (detectedEquipment) {
      const eq = detectedEquipment;
      stopCamera();
      onClose();
      onEquipmentDetected(eq);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-950 text-white animate-in fade-in duration-150">
      {/* Cabecera Minimalista */}
      <div className="px-4 py-3 flex items-center justify-between bg-slate-950/90 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <Camera className="w-5 h-5 text-cpvs-cyan shrink-0" />
          <div className="min-w-0">
            <h2 className="text-sm font-bold tracking-tight truncate">Escáner CPVS</h2>
            <p className="text-[11px] text-slate-400 truncate">
              {detectedEquipment ? 'Equipo identificado' : 'Apuntá al código QR de la etiqueta'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {torchSupported && !detectedEquipment && (
            <button
              type="button"
              onClick={toggleTorch}
              className={`p-2 rounded-full border transition-all cursor-pointer ${
                torchOn ? 'bg-amber-400 text-black border-amber-300' : 'bg-white/10 text-white border-white/15'
              }`}
              title="Linterna"
            >
              <Flashlight className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-full bg-white/10 hover:bg-white/20 text-white transition-all cursor-pointer"
            aria-label="Cerrar escáner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>
      </div>

      {/* Si ya se detectó un QR: Vista Minimalista Protagonista de Alta Legibilidad */}
      {detectedEquipment ? (
        <div className="flex-1 flex flex-col justify-between bg-slate-50 text-slate-900 p-4 sm:p-6 overflow-y-auto animate-in slide-in-from-bottom-4 duration-200">
          <div className="max-w-lg w-full mx-auto space-y-5 my-auto">
            {/* Número Gigante + Estado en una sola línea */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="px-4 py-2 rounded-2xl bg-slate-900 text-white font-mono font-black text-3xl sm:text-4xl tracking-tight shadow-sm">
                  {formatEquipmentCode(detectedEquipment.numero_sticker)}
                </span>
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                    Identificador
                  </span>
                  <span className="text-xs font-mono font-semibold text-slate-600">
                    SN: {detectedEquipment.numero_serie}
                  </span>
                </div>
              </div>

              <span
                className={`px-3 py-1.5 rounded-full text-xs font-bold whitespace-nowrap border ${
                  detectedEquipment.estado_operativo === 'DISPONIBLE'
                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                    : detectedEquipment.estado_operativo === 'EN_USO'
                      ? 'bg-blue-50 text-cpvs-blue border-blue-200'
                      : 'bg-amber-50 text-amber-800 border-amber-200'
                }`}
              >
                {detectedEquipment.estado_operativo === 'DISPONIBLE'
                  ? '● Disponible'
                  : detectedEquipment.estado_operativo === 'EN_USO'
                    ? '● En Paciente'
                    : '● En Taller'}
              </span>
            </div>

            {/* Tarjeta Principal Limpia y Grande */}
            <div className="bg-white rounded-2xl border border-slate-200 shadow-xs p-5 space-y-4">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                  Equipamiento
                </span>
                <h3 className="text-lg sm:text-xl font-black text-slate-900 leading-snug mt-0.5">
                  {detectedEquipment.nombre_articulo}
                </h3>
              </div>

              <div className="pt-3 border-t border-slate-100 grid grid-cols-1 gap-3">
                <div className="flex items-start gap-2.5">
                  <MapPin className="w-5 h-5 text-cpvs-blue shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                      Ubicación Actual
                    </span>
                    <span className="text-base font-bold text-slate-900">
                      {detectedEquipment.nombre_ubicacion_actual}
                    </span>
                  </div>
                </div>

                <div className="flex items-start gap-2.5">
                  <Building2 className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
                  <div>
                    <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400 block">
                      Servicio Propietario
                    </span>
                    <span className="text-sm font-semibold text-slate-700">
                      {detectedEquipment.nombre_servicio_propietario}
                    </span>
                  </div>
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-slate-100 font-semibold text-slate-700">
                  {detectedEquipment.es_propio
                    ? 'Propio CPVS'
                    : `De Tercero${detectedEquipment.propietario_tercero ? `: ${detectedEquipment.propietario_tercero}` : ''}`}
                </span>
                <span
                  className={`px-2.5 py-1 rounded-lg font-semibold ${
                    detectedEquipment.habilitado_ministerio
                      ? 'bg-emerald-50 text-emerald-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {detectedEquipment.habilitado_ministerio ? 'Habilitado Ministerio' : 'Uso Interno'}
                </span>
              </div>
            </div>

            {/* Acciones Claras */}
            <div className="space-y-2.5">
              {detectedEquipment.estado_operativo === 'DISPONIBLE' && (
                <button
                  type="button"
                  onClick={confirmAction}
                  className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <Zap className="w-4 h-4 text-amber-300" />
                  <span>Asignar equipo a sala</span>
                </button>
              )}

              {detectedEquipment.estado_operativo === 'EN_USO' && (
                <button
                  type="button"
                  onClick={confirmAction}
                  className="w-full py-3.5 px-4 bg-cpvs-blue hover:bg-blue-700 active:scale-[0.99] text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <ShieldCheck className="w-4 h-4 text-emerald-300" />
                  <span>Registrar Reingreso (LT8)</span>
                </button>
              )}

              {detectedEquipment.estado_operativo === 'EN_MANTENIMIENTO' && (
                <button
                  type="button"
                  onClick={confirmAction}
                  className="w-full py-3.5 px-4 bg-amber-600 hover:bg-amber-700 active:scale-[0.99] text-white rounded-2xl text-sm font-bold flex items-center justify-center gap-2 shadow-md transition-all cursor-pointer"
                >
                  <AlertTriangle className="w-4 h-4" />
                  <span>Ver en Inventario (En Taller)</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => setDetectedEquipment(null)}
                className="w-full py-2.5 px-4 bg-white border border-slate-200 hover:bg-slate-100 text-slate-700 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Escanear otro equipo</span>
              </button>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Visor de Cámara Minimalista */}
          <div className="flex-1 relative overflow-hidden flex items-center justify-center bg-black">
            <video ref={videoRef} playsInline muted className="absolute inset-0 w-full h-full object-cover" />

            {/* Retícula Cuadrada Limpia */}
            <div className="relative z-10 w-60 h-60 sm:w-68 sm:h-68 flex flex-col items-center justify-between p-2">
              <div className="w-full flex justify-between">
                <div className="w-7 h-7 border-t-4 border-l-4 border-cpvs-cyan rounded-tl-xl" />
                <div className="w-7 h-7 border-t-4 border-r-4 border-cpvs-cyan rounded-tr-xl" />
              </div>
              <div className="w-full h-0.5 bg-cpvs-cyan/80 animate-pulse shadow-[0_0_10px_#14b8a6]" />
              <div className="w-full flex justify-between">
                <div className="w-7 h-7 border-b-4 border-l-4 border-cpvs-cyan rounded-bl-xl" />
                <div className="w-7 h-7 border-b-4 border-r-4 border-cpvs-cyan rounded-br-xl" />
              </div>
            </div>

            {cameraError && (
              <div className="absolute top-3 inset-x-3 z-20 p-2.5 rounded-xl bg-amber-400/95 text-slate-950 text-xs font-semibold flex items-center gap-2 shadow-lg">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                <span>{cameraError}</span>
              </div>
            )}
          </div>

          {/* Controles Inferiores Minimalistas */}
          <div className="p-4 bg-slate-900 border-t border-white/10 space-y-3 shrink-0">
            <div className="flex items-center gap-2">
              <div className="relative flex-1">
                <input
                  type="text"
                  placeholder="N° sticker, serie o QR (ej. 09, R-01)..."
                  value={manualCode}
                  onChange={(e) => setManualCode(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCodeFound(manualCode);
                  }}
                  className="w-full pl-9 pr-3 py-2.5 text-xs bg-white/10 border border-white/15 rounded-xl text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-cpvs-cyan"
                />
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
              </div>
              <button
                type="button"
                onClick={() => handleCodeFound(manualCode)}
                className="px-4 py-2.5 bg-cpvs-blue hover:bg-blue-600 text-xs font-bold text-white rounded-xl transition-all cursor-pointer shrink-0"
              >
                Buscar
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <button
                type="button"
                onClick={() => handleCodeFound('09')}
                className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-left transition-all cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-white block">#09 · En Uso</span>
                  <span className="text-[10px] text-slate-400 truncate block">Simular QR Bomba</span>
                </div>
                <ShieldCheck className="w-4 h-4 text-blue-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={() => handleCodeFound('R-01')}
                className="p-2.5 bg-white/5 hover:bg-white/10 border border-white/10 rounded-xl text-left transition-all cursor-pointer flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <span className="font-mono font-bold text-white block">R-01 · Libre</span>
                  <span className="text-[10px] text-slate-400 truncate block">Simular QR Resp.</span>
                </div>
                <Zap className="w-4 h-4 text-emerald-400 shrink-0" />
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};
