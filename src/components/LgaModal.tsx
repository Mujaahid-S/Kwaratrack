import { Check, LocateFixed, MapPin, X } from 'lucide-react';
import { KWARA_LGAS } from '../shared/kwaraData.ts';
import type { KwaraLga } from '../shared/types.ts';

interface LgaModalProps {
  isOpen: boolean;
  selectedLga: KwaraLga;
  gpsStatus: 'idle' | 'detecting' | 'detected' | 'fallback';
  onSelectLga: (lga: KwaraLga) => void;
  onRetryGps: () => void;
  onClose: () => void;
}

export function LgaModal({
  isOpen,
  selectedLga,
  gpsStatus,
  onSelectLga,
  onRetryGps,
  onClose,
}: LgaModalProps) {
  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lga-modal-title"
      className="fixed inset-0 z-50 bg-[#0F172A]/50 backdrop-blur-xs flex items-end justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[430px] bg-white rounded-t-3xl border-t border-[#E2E8F0] max-h-[82vh] flex flex-col shadow-2xl">
        {/* Handle + Header */}
        <div className="px-4 pt-3 pb-3 border-b border-[#E2E8F0]">
          <div className="w-10 h-1 rounded-full bg-[#CBD5E1] mx-auto mb-3" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2
                id="lga-modal-title"
                className="font-display font-bold text-base text-[#0F172A]"
              >
                Select Kwara LGA
              </h2>
              <p className="text-xs text-[#64748B] mt-0.5">
                All 16 Local Government Areas in Kwara State
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close LGA selector"
              className="min-h-[48px] min-w-[48px] rounded-xl flex items-center justify-center text-[#475569] hover:bg-[#F1F5F9] cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRetryGps}
            className="mt-2.5 w-full min-h-[48px] px-3.5 rounded-xl bg-[#ECFDF5] hover:bg-[#D1FAE5] text-[#047857] text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
          >
            <LocateFixed className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {gpsStatus === 'detecting'
                ? 'Detecting your Kwara location...'
                : 'Use Current GPS Location'}
            </span>
          </button>
        </div>

        {/* 16 LGA Grid */}
        <div className="p-4 overflow-y-auto grid grid-cols-2 gap-2">
          {KWARA_LGAS.map((lga) => {
            const isSelected = lga === selectedLga;
            return (
              <button
                key={lga}
                type="button"
                onClick={() => {
                  onSelectLga(lga);
                  onClose();
                }}
                className={`min-h-[48px] px-3 py-2 rounded-xl border text-left flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                  isSelected
                    ? 'bg-[#047857] border-[#047857] text-white'
                    : 'bg-[#F8FAFC] border-[#E2E8F0] text-[#0F172A] hover:border-[#047857]/40 hover:bg-[#ECFDF5]/60'
                }`}
              >
                <span className="flex items-center gap-1.5 min-w-0">
                  <MapPin
                    className={`w-3.5 h-3.5 shrink-0 ${
                      isSelected ? 'text-white' : 'text-[#047857]'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="text-sm font-medium truncate">{lga}</span>
                </span>
                {isSelected && (
                  <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
