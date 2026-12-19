import { LocateFixed, MapPin, Mic, MessageSquareText, X } from 'lucide-react';
import { useEffect } from 'react';

interface LocationConfirmModalProps {
  isOpen: boolean;
  currentLocationLabel: string;
  draftKind: 'voice' | 'text';
  draftPreviewText?: string | null;
  onConfirmHere: () => void;
  onPickDifferentLocation: () => void;
  onCancel: () => void;
}

export function LocationConfirmModal({
  isOpen,
  currentLocationLabel,
  draftKind,
  draftPreviewText,
  onConfirmHere,
  onPickDifferentLocation,
  onCancel,
}: LocationConfirmModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onCancel();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onCancel]);

  if (!isOpen) return null;

  const trimmedPreview = draftPreviewText?.trim();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="location-confirm-title"
      className="fixed inset-0 z-50 bg-[#0F172A]/50 backdrop-blur-xs flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onCancel();
      }}
    >
      <div className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8F0] shadow-2xl overflow-hidden">
        {/* Mobile grab handle + Header */}
        <div className="px-5 pt-3 pb-3.5 border-b border-slate-200/80">
          <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mb-3 sm:hidden" />
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2
                id="location-confirm-title"
                className="font-display font-bold text-base text-slate-900 leading-snug"
              >
                Where is this issue located?
              </h2>
              <p className="text-xs text-slate-500 mt-0.5 leading-relaxed">
                Confirm the spot so the right Kwara team finds it fast.
              </p>
            </div>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel and keep draft"
              className="min-h-[42px] min-w-[42px] -mr-1.5 -mt-1 rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 shrink-0 cursor-pointer transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body: Held Draft Indicator + 2 Fast Actions */}
        <div className="p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] space-y-3.5">
          {/* Preserved Draft Confirmation Chip */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 flex items-center gap-2.5 text-xs text-slate-700">
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0"
            >
              {draftKind === 'voice' ? (
                <Mic className="w-3.5 h-3.5" strokeWidth={2} />
              ) : (
                <MessageSquareText className="w-3.5 h-3.5" strokeWidth={2} />
              )}
            </span>
            <p className="min-w-0 truncate">
              {draftKind === 'voice' ? (
                <span className="font-medium text-slate-800">
                  Voice recording held safely · ready to send
                </span>
              ) : (
                <span className="text-slate-700">
                  <strong className="font-semibold text-slate-900">Report: </strong>
                  {trimmedPreview}
                </span>
              )}
            </p>
          </div>

          {/* Option 1: Primary Emerald Button — 1 tap submits immediately at current location */}
          <button
            type="button"
            onClick={onConfirmHere}
            className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold flex items-center justify-center gap-2 shadow-[0_1px_2px_rgba(4,120,87,0.22)] active:scale-[0.98] transition-[transform,background-color] duration-150 ease-out cursor-pointer"
          >
            <LocateFixed className="w-4 h-4 shrink-0" strokeWidth={2.1} aria-hidden="true" />
            <span className="truncate">Here · {currentLocationLabel}</span>
          </button>

          {/* Option 2: Secondary Button — Opens existing Location/Map Picker and submits on confirm */}
          <button
            type="button"
            onClick={onPickDifferentLocation}
            className="w-full min-h-[52px] px-4 py-3 rounded-xl border border-slate-200/95 bg-slate-50/90 hover:bg-emerald-50/70 hover:border-emerald-300 text-slate-900 text-sm font-semibold flex items-center justify-center gap-2 active:scale-[0.98] transition-[transform,background-color,border-color] duration-150 ease-out cursor-pointer"
          >
            <MapPin className="w-4 h-4 text-[#047857] shrink-0" strokeWidth={2.1} aria-hidden="true" />
            <span className="truncate">Different Location · Pick / Pin on Map</span>
          </button>

          {/* Subtle Cancel preserving audio/text */}
          <button
            type="button"
            onClick={onCancel}
            className="w-full min-h-[40px] rounded-xl text-xs font-semibold text-slate-500 hover:text-slate-800 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            Cancel (keep {draftKind === 'voice' ? 'recording' : 'message'})
          </button>
        </div>
      </div>
    </div>
  );
}
