import { Camera, CheckCircle2, Clock, MapPin, RefreshCw, ShieldCheck, X } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  detectNearestKwaraArea,
  formatLgaWithArea,
} from '../shared/kwaraData.ts';
import type { KwaraLga } from '../shared/types.ts';
import {
  captureStampedFrame,
  formatWatTimestamp,
} from '../utils/cameraStamp.ts';

interface LiveCameraModalProps {
  isOpen: boolean;
  lga: KwaraLga;
  coords: { lat: number; lng: number };
  landmark?: string | null;
  photoCountLabel?: string | null;
  onCapture: (stampedDataUrl: string) => void;
  onClose: () => void;
}

export function LiveCameraModal({
  isOpen,
  lga,
  coords,
  landmark,
  photoCountLabel,
  onCapture,
  onClose,
}: LiveCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [cameraState, setCameraState] = useState<'starting' | 'ready' | 'error'>(
    'starting'
  );
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [liveTime, setLiveTime] = useState<string>(() => formatWatTimestamp());

  const areaName =
    landmark?.trim() || detectNearestKwaraArea(coords.lat, coords.lng, lga);
  const lgaWithArea = formatLgaWithArea(lga, areaName);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setCameraState('starting');
    setErrorMessage('');

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices ||
      !navigator.mediaDevices.getUserMedia
    ) {
      setCameraState('error');
      setErrorMessage(
        'Live camera is not available in this browser. KwaraTrack only accepts live camera photos to prevent recycled or fake images.'
      );
      return;
    }

    try {
      let stream: MediaStream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'environment' },
            width: { ideal: 1280 },
            height: { ideal: 960 },
          },
          audio: false,
        });
      } catch {
        // Fallback to any available webcam
        stream = await navigator.mediaDevices.getUserMedia({
          video: true,
          audio: false,
        });
      }

      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play().catch(() => {});
      }
      setCameraState('ready');
    } catch {
      setCameraState('error');
      setErrorMessage(
        'Camera permission was denied or no camera was detected. Allow camera access to capture live GPS-stamped proof — gallery uploads are disabled to prevent fake reports.'
      );
    }
  }, [stopStream]);

  useEffect(() => {
    if (!isOpen) {
      stopStream();
      return;
    }
    startCamera();
    const timer = window.setInterval(() => {
      setLiveTime(formatWatTimestamp());
    }, 1000);

    return () => {
      window.clearInterval(timer);
      stopStream();
    };
  }, [isOpen, startCamera, stopStream]);

  const handleCapture = () => {
    if (!videoRef.current || cameraState !== 'ready') return;
    try {
      const dataUrl = captureStampedFrame(
        videoRef.current,
        lga,
        coords.lat,
        coords.lng,
        landmark
      );
      stopStream();
      onCapture(dataUrl);
    } catch {
      setErrorMessage('Could not capture photo frame. Please try again.');
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="live-camera-title"
      className="fixed inset-0 z-50 bg-[#0F172A]/95 flex flex-col items-center justify-center"
    >
      <div className="w-full max-w-[430px] h-full flex flex-col justify-between bg-[#0F172A] text-white">
        {/* Top bar */}
        <div className="px-4 py-3 flex items-center justify-between border-b border-white/10">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck
              className="w-5 h-5 text-emerald-400 shrink-0"
              aria-hidden="true"
            />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2
                  id="live-camera-title"
                  className="font-display font-bold text-sm leading-tight truncate"
                >
                  Live Evidence Camera
                </h2>
                {photoCountLabel && (
                  <span className="text-[10px] font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-400/30 px-2 py-0.5 rounded-full shrink-0">
                    {photoCountLabel}
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-300 truncate">
                Live capture only · Permanent Timestamp Camera stamp
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            aria-label="Close live camera"
            className="min-h-[48px] min-w-[48px] rounded-xl flex items-center justify-center text-white hover:bg-white/10 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Camera viewfinder */}
        <div className="relative flex-1 bg-black flex items-center justify-center overflow-hidden">
          {cameraState === 'error' ? (
            <div className="px-6 text-center max-w-xs">
              <div className="w-14 h-14 rounded-2xl bg-white/10 flex items-center justify-center mx-auto mb-4">
                <Camera className="w-7 h-7 text-emerald-400" aria-hidden="true" />
              </div>
              <p className="text-sm font-semibold text-white mb-2">
                Camera Access Required
              </p>
              <p className="text-xs text-slate-300 leading-relaxed mb-5">
                {errorMessage}
              </p>
              <button
                type="button"
                onClick={startCamera}
                className="min-h-[48px] px-5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
              >
                <RefreshCw className="w-4 h-4" aria-hidden="true" />
                Retry Camera
              </button>
            </div>
          ) : (
            <>
              <video
                ref={videoRef}
                autoPlay
                playsInline
                muted
                className="w-full h-full object-cover"
              />

              {cameraState === 'starting' && (
                <div className="absolute inset-0 bg-black/70 flex items-center justify-center">
                  <p className="text-sm font-medium text-slate-200">
                    Starting live camera...
                  </p>
                </div>
              )}

              {/* Live 3-line Timestamp Camera evidence overlay */}
              <div className="absolute bottom-3 inset-x-3 bg-slate-950/85 backdrop-blur-md border border-white/15 rounded-xl px-3.5 py-2.5 text-[11px] leading-snug space-y-1">
                <div className="font-semibold text-emerald-300 flex items-center gap-1.5">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">
                    KwaraTrack Live Evidence · ✓ Camera Verified
                  </span>
                </div>
                <div className="text-white flex items-center gap-1.5 min-w-0">
                  <MapPin className="w-3.5 h-3.5 text-emerald-300 shrink-0" aria-hidden="true" />
                  <span className="truncate font-medium">
                    {lgaWithArea}, Kwara State · ({coords.lat.toFixed(4)},{' '}
                    {coords.lng.toFixed(4)})
                  </span>
                </div>
                <div className="text-slate-200 font-mono-data flex items-center gap-1.5">
                  <Clock className="w-3.5 h-3.5 text-slate-300 shrink-0" aria-hidden="true" />
                  <span>{liveTime}</span>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Bottom shutter controls */}
        <div className="px-4 py-5 bg-[#0F172A] border-t border-white/10 flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              stopStream();
              onClose();
            }}
            className="min-h-[48px] px-4 rounded-xl bg-white/10 hover:bg-white/15 text-sm font-semibold text-white cursor-pointer"
          >
            Cancel
          </button>

          <button
            type="button"
            disabled={cameraState !== 'ready'}
            onClick={handleCapture}
            aria-label="Capture live stamped photo"
            className="min-h-[56px] flex-1 rounded-2xl bg-[#047857] hover:bg-[#065F46] disabled:opacity-40 text-white font-display font-bold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <Camera className="w-5 h-5" aria-hidden="true" />
            <span>Capture Stamped Proof</span>
          </button>
        </div>
      </div>
    </div>
  );
}
