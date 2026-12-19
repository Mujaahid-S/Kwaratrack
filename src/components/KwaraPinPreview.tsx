import { ExternalLink, MapPin } from 'lucide-react';
import {
  KWARA_BOUNDS,
  KWARA_LGA_COORDS,
  buildGoogleMapsPinUrl,
  getLgaCoordinates,
} from '../shared/kwaraData.ts';
import type { KwaraLga } from '../shared/types.ts';

interface KwaraPinPreviewProps {
  lga: KwaraLga;
  lat?: number | null;
  lng?: number | null;
  variant?: 'compact' | 'preview';
  linkLabel?: string;
}

function projectToSvg(lat: number, lng: number): { x: number; y: number } {
  const xRatio =
    (lng - KWARA_BOUNDS.minLng) / (KWARA_BOUNDS.maxLng - KWARA_BOUNDS.minLng);
  const yRatio =
    1 -
    (lat - KWARA_BOUNDS.minLat) / (KWARA_BOUNDS.maxLat - KWARA_BOUNDS.minLat);

  const clampedX = Math.max(0.06, Math.min(0.94, xRatio));
  const clampedY = Math.max(0.1, Math.min(0.9, yRatio));

  return {
    x: Number((clampedX * 260).toFixed(1)),
    y: Number((clampedY * 116).toFixed(1)),
  };
}

export function KwaraPinPreview({
  lga,
  lat,
  lng,
  variant = 'compact',
  linkLabel = 'Open Pin in Google Maps',
}: KwaraPinPreviewProps) {
  const fallback = getLgaCoordinates(lga);
  const safeLat =
    typeof lat === 'number' && Number.isFinite(lat) ? lat : fallback.lat;
  const safeLng =
    typeof lng === 'number' && Number.isFinite(lng) ? lng : fallback.lng;
  const mapsUrl = buildGoogleMapsPinUrl(safeLat, safeLng);
  const coordText = `${safeLat.toFixed(4)}°N, ${safeLng.toFixed(4)}°E`;

  if (variant === 'compact') {
    return (
      <div className="rounded-xl bg-slate-50/80 border border-slate-200/75 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-6 h-6 rounded-lg bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0">
            <MapPin className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <p className="text-xs font-semibold text-slate-800 truncate">
              {lga} LGA Pin
            </p>
            <p className="font-mono-data text-[11px] text-slate-500 tabular-nums">
              {coordText}
            </p>
          </div>
        </div>

        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[40px] px-2 -mr-1.5 -my-1 rounded-lg text-xs font-semibold text-[#047857] hover:text-[#065F46] hover:bg-emerald-50/80 inline-flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors duration-150 ease-out"
        >
          <span>{linkLabel}</span>
          <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
        </a>
      </div>
    );
  }

  const activePoint = projectToSvg(safeLat, safeLng);

  return (
    <div className="rounded-xl border border-slate-200/80 bg-slate-50/80 overflow-hidden">
      <div className="relative bg-gradient-to-br from-emerald-50/70 via-white to-slate-50 px-3 py-2.5 border-b border-slate-200/70">
        <svg
          viewBox="0 0 260 116"
          className="w-full h-28"
          role="img"
          aria-label={`Kwara State location pin preview for ${lga} LGA`}
        >
          {/* Subtle coordinate grid */}
          <line x1="0" y1="38" x2="260" y2="38" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="0" y1="78" x2="260" y2="78" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="86" y1="0" x2="86" y2="116" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 3" />
          <line x1="174" y1="0" x2="174" y2="116" stroke="#E2E8F0" strokeWidth="1" strokeDasharray="3 3" />

          {/* Simplified Kwara State boundary silhouette */}
          <path
            d="M 22,42 L 74,18 L 138,24 L 214,44 L 240,68 L 212,96 L 154,104 L 114,94 L 84,78 L 40,68 Z"
            fill="#ECFDF5"
            stroke="#A7F3D0"
            strokeWidth="1.5"
          />

          {/* Faint reference dots for all 16 Kwara LGAs */}
          {KWARA_LGA_COORDS.map((item) => {
            const pt = projectToSvg(item.lat, item.lng);
            const isSelected = item.lga === lga;
            return (
              <circle
                key={item.lga}
                cx={pt.x}
                cy={pt.y}
                r={isSelected ? 3.2 : 2}
                fill={isSelected ? '#047857' : '#94A3B8'}
                opacity={isSelected ? 0.55 : 0.45}
              />
            );
          })}

          {/* Active location pin */}
          <circle
            cx={activePoint.x}
            cy={activePoint.y}
            r="11"
            fill="#047857"
            opacity="0.16"
          />
          <circle
            cx={activePoint.x}
            cy={activePoint.y}
            r="5"
            fill="#047857"
            stroke="#FFFFFF"
            strokeWidth="2"
          />
        </svg>

        <span className="absolute top-2 left-3 text-[11px] font-semibold text-slate-600 bg-white/95 px-2 py-0.5 rounded-md border border-slate-200/70">
          Kwara State · {lga} LGA
        </span>
      </div>

      <div className="px-3.5 py-2 flex flex-wrap items-center justify-between gap-2 bg-white">
        <span className="font-mono-data text-xs text-slate-600 tabular-nums flex items-center gap-1.5">
          <MapPin className="w-3.5 h-3.5 text-[#047857]" strokeWidth={1.9} aria-hidden="true" />
          <span>{coordText}</span>
        </span>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[40px] px-2 -mr-1.5 -my-1 rounded-lg text-xs font-semibold text-[#047857] hover:text-[#065F46] hover:bg-emerald-50/80 inline-flex items-center gap-1 whitespace-nowrap transition-colors duration-150 ease-out"
        >
          <span>{linkLabel}</span>
          <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
