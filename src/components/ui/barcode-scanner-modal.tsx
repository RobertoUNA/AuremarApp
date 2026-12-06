'use client';

import { useEffect, useRef, useState } from 'react';
import { Drawer } from '@/components/ui/drawer';

interface DetectedBarcode {
  rawValue?: string;
}

interface BarcodeDetectorInstance {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}

interface BarcodeDetectorConstructor {
  new (options?: { formats?: string[] }): BarcodeDetectorInstance;
}

interface BarcodeScannerModalProps {
  readonly open: boolean;
  readonly onClose: () => void;
  readonly onDetected: (barcode: string) => void;
  readonly lastFeedback?: string | null;
}

const SUPPORTED_FORMATS = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'qr_code'];

function playBeep(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.09);
  } catch {
    // Audio opcional
  }
}

/**
 * Escáner de códigos de barras usando la API nativa BarcodeDetector + cámara trasera.
 * Cero dependencias externas; incluye fallback manual si el navegador no soporta BarcodeDetector.
 */
export function BarcodeScannerModal({
  open,
  onClose,
  onDetected,
  lastFeedback,
}: BarcodeScannerModalProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const lastCodeRef = useRef<{ code: string; at: number }>({ code: '', at: 0 });
  const onDetectedRef = useRef(onDetected);

  const [cameraError, setCameraError] = useState<string | null>(null);
  const [detectorSupported, setDetectorSupported] = useState(true);
  const [manualCode, setManualCode] = useState('');

  useEffect(() => {
    onDetectedRef.current = onDetected;
  }, [onDetected]);

  useEffect(() => {
    if (!open) return;

    let stopped = false;
    let stream: MediaStream | null = null;
    let rafId = 0;

    async function startCamera() {
      setCameraError(null);

      const DetectorCtor = (
        window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }
      ).BarcodeDetector;

      if (!DetectorCtor) {
        setDetectorSupported(false);
        return;
      }
      setDetectorSupported(true);

      if (!navigator.mediaDevices?.getUserMedia) {
        setCameraError(
          'Tu navegador no permite acceso a la cámara aquí (en móvil se requiere HTTPS o localhost). Usa la entrada manual abajo.',
        );
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' } },
          audio: false,
        });
        if (stopped) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        const video = videoRef.current;
        if (!video) return;
        video.srcObject = stream;
        await video.play();

        const detector = new DetectorCtor({ formats: SUPPORTED_FORMATS });

        const tick = async () => {
          if (stopped) return;
          if (video.readyState >= 2) {
            try {
              const results = await detector.detect(video);
              const first = results.find((item) => item.rawValue?.trim());
              if (first?.rawValue) {
                const code = first.rawValue.trim();
                const now = Date.now();
                const isRepeat =
                  lastCodeRef.current.code === code && now - lastCodeRef.current.at < 1400;
                if (!isRepeat) {
                  lastCodeRef.current = { code, at: now };
                  if (typeof navigator !== 'undefined' && 'vibrate' in navigator) {
                    navigator.vibrate(60);
                  }
                  playBeep();
                  onDetectedRef.current(code);
                }
              }
            } catch {
              // Ignorar frame individual fallido
            }
          }
          rafId = window.setTimeout(() => {
            void tick();
          }, 220);
        };

        void tick();
      } catch {
        setCameraError(
          'No se pudo abrir la cámara. Verifica los permisos del navegador o ingresa el código manualmente.',
        );
      }
    }

    void startCamera();

    return () => {
      stopped = true;
      window.clearTimeout(rafId);
      if (stream) {
        stream.getTracks().forEach((t) => t.stop());
      }
    };
  }, [open]);

  function submitManual(event: React.FormEvent) {
    event.preventDefault();
    const cleaned = manualCode.trim();
    if (!cleaned) return;
    onDetected(cleaned);
    setManualCode('');
  }

  return (
    <Drawer
      open={open}
      onClose={onClose}
      size="md"
      title="Escanear código de barras"
      subtitle="Apunta la cámara trasera al código de barras del producto."
    >
      <div className="space-y-4">
        {detectorSupported && !cameraError ? (
          <div className="relative overflow-hidden rounded-[var(--card-radius)] border border-border bg-ink">
            <video
              ref={videoRef}
              playsInline
              muted
              className="aspect-[4/3] w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
              <div className="h-24 w-4/5 rounded-[var(--input-radius)] border-2 border-primary-fg/80 shadow-lg" />
            </div>
          </div>
        ) : (
          <div className="rounded-[var(--card-radius)] border border-warning-border bg-warning-bg px-4 py-3 text-xs text-warning-fg">
            {cameraError ??
              'Este navegador no soporta escaneo automático con cámara (disponible en Chrome/Edge en Android). Puedes digitar o usar un lector USB/Bluetooth abajo.'}
          </div>
        )}

        {lastFeedback && (
          <p
            role="status"
            className="rounded-[var(--input-radius)] border border-success-border bg-success-bg px-3 py-2 text-xs font-medium text-success-fg"
          >
            ✓ {lastFeedback}
          </p>
        )}

        <form onSubmit={submitManual} className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[180px]">
            <label htmlFor="scanner-manual-input" className="block text-xs font-semibold text-muted">
              Entrada manual o lector USB
            </label>
            <input
              id="scanner-manual-input"
              type="text"
              inputMode="numeric"
              value={manualCode}
              onChange={(event) => setManualCode(event.target.value)}
              placeholder="Ej. 7501031311309"
              className="input-precise tabular-nums mt-1"
            />
          </div>
          <button type="submit" className="btn-island btn-island-primary text-xs">
            Registrar +1
          </button>
        </form>
      </div>
    </Drawer>
  );
}
