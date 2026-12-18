import { MapPin } from 'lucide-react';
import type { KwaraLga } from '../shared/types.ts';

interface LocationStripProps {
  selectedLga: KwaraLga;
  onOpenLgaModal: () => void;
}

export function LocationStrip({
  selectedLga,
  onOpenLgaModal,
}: LocationStripProps) {
  return (
    <div className="bg-white border-b border-slate-200/80 px-5 py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <MapPin
          className="w-4 h-4 text-[#047857] shrink-0"
          strokeWidth={2.1}
          aria-hidden="true"
        />
        <span className="text-sm font-semibold text-slate-900 truncate">
          {selectedLga} LGA
        </span>
      </div>

      <button
        type="button"
        onClick={onOpenLgaModal}
        aria-label={`Change LGA from ${selectedLga}`}
        className="min-h-[36px] px-2.5 -mr-1.5 rounded-lg text-xs font-semibold text-[#047857] hover:bg-emerald-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
      >
        Change
      </button>
    </div>
  );
}
