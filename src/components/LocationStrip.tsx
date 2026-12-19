import { MapPin } from 'lucide-react';
import {
  detectNearestKwaraArea,
  formatLgaWithArea,
} from '../shared/kwaraData.ts';
import type { KwaraLga } from '../shared/types.ts';

export type LocationSource = 'gps' | 'pinned' | 'lga';

interface LocationStripProps {
  selectedLga: KwaraLga;
  coords: { lat: number; lng: number };
  locationSource: LocationSource;
  landmark: string;
  onOpenLgaModal: () => void;
}

export function LocationStrip({
  selectedLga,
  coords,
  landmark,
  onOpenLgaModal,
}: LocationStripProps) {
  const cleanLandmark = landmark.trim();
  const areaLabel =
    cleanLandmark || detectNearestKwaraArea(coords.lat, coords.lng, selectedLga);
  const displayLabel = formatLgaWithArea(selectedLga, areaLabel);

  return (
    <div className="bg-white border-b border-slate-200/80 px-5 py-2.5 flex items-center justify-between gap-3">
      <div className="flex items-center gap-2 min-w-0">
        <MapPin
          className="w-4 h-4 text-[#047857] shrink-0"
          strokeWidth={2.1}
          aria-hidden="true"
        />
        <span className="text-[13px] font-semibold text-slate-800 truncate">
          {displayLabel}
        </span>
      </div>

      <button
        type="button"
        onClick={onOpenLgaModal}
        aria-label={`Change location from ${displayLabel}`}
        className="min-h-[44px] px-3 -mr-2 -my-1.5 rounded-xl text-xs font-semibold text-[#047857] hover:bg-emerald-50 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] whitespace-nowrap shrink-0 cursor-pointer"
      >
        Change
      </button>
    </div>
  );
}
