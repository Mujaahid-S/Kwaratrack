import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { ChevronDown, ExternalLink, LocateFixed, MapPin } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  buildGoogleMapsPinUrl,
  detectNearestKwaraArea,
  getLgaCoordinates,
} from '../shared/kwaraData.ts';
import type { KwaraLga, ReportLocationSource } from '../shared/types.ts';

interface ExactLocationPinCardProps {
  lga: KwaraLga;
  lat?: number | null;
  lng?: number | null;
  areaLabel?: string | null;
  landmark?: string | null;
  locationSource?: ReportLocationSource | null;
  /** When true, the interactive Leaflet preview can be expanded/collapsed (useful on dense mobile lists). */
  collapsible?: boolean;
  defaultExpanded?: boolean;
  mapHeightClass?: string;
}

function createPinDivIcon(): L.DivIcon {
  return L.divIcon({
    className: 'kwara-leaflet-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:30px;height:38px;filter:drop-shadow(0 3px 6px rgba(4,120,87,0.4));">
      <svg viewBox="0 0 24 30" width="26" height="34" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 1C5.925 1 1 5.925 1 12c0 7.75 11 16.5 11 16.5S23 19.75 23 12C23 5.925 18.075 1 12 1z" fill="#047857" stroke="#FFFFFF" stroke-width="2"/>
        <circle cx="12" cy="11.5" r="4" fill="#FFFFFF"/>
      </svg>
    </div>`,
    iconSize: [30, 38],
    iconAnchor: [15, 36],
  });
}

export function ExactLocationPinCard({
  lga,
  lat,
  lng,
  areaLabel,
  landmark,
  locationSource,
  collapsible = false,
  defaultExpanded = true,
  mapHeightClass = 'h-40',
}: ExactLocationPinCardProps) {
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);

  const fallback = getLgaCoordinates(lga);
  const safeLat =
    typeof lat === 'number' && Number.isFinite(lat) ? lat : fallback.lat;
  const safeLng =
    typeof lng === 'number' && Number.isFinite(lng) ? lng : fallback.lng;

  const resolvedArea =
    (areaLabel && areaLabel.trim()) ||
    (landmark && landmark.trim()) ||
    detectNearestKwaraArea(safeLat, safeLng, lga);

  const isMapPin = locationSource === 'Pinned on Map';
  const sourceBadgeLabel = isMapPin ? 'Map Pin' : 'GPS';
  const coordText = `${safeLat.toFixed(5)}° N, ${safeLng.toFixed(5)}° E`;
  const mapsUrl = buildGoogleMapsPinUrl(safeLat, safeLng);

  const showMap = !collapsible || isExpanded;

  useEffect(() => {
    if (!showMap || !mapContainerRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [safeLat, safeLng],
      zoom: 15,
      zoomControl: true,
      scrollWheelZoom: false,
      attributionControl: false,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
    }).addTo(map);

    L.marker([safeLat, safeLng], {
      icon: createPinDivIcon(),
      interactive: false,
    }).addTo(map);

    mapInstanceRef.current = map;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 80);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [safeLat, safeLng, showMap]);

  return (
    <div
      aria-label={`Exact Location Pin for ${lga} (${resolvedArea})`}
      className="rounded-xl border border-slate-200/85 bg-slate-50/80 overflow-hidden"
    >
      {/* Header metadata bar */}
      <div className="px-3.5 py-2.5 bg-white border-b border-slate-200/75 space-y-1.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <span
              aria-hidden="true"
              className="w-7 h-7 rounded-lg bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0"
            >
              {isMapPin ? (
                <MapPin className="w-3.5 h-3.5" strokeWidth={2} />
              ) : (
                <LocateFixed className="w-3.5 h-3.5" strokeWidth={2} />
              )}
            </span>
            <p className="text-xs font-semibold text-slate-900 leading-snug truncate">
              {lga} ({resolvedArea})
            </p>
          </div>

          {collapsible && (
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => setIsExpanded((prev) => !prev)}
              className="min-h-[34px] px-2.5 rounded-lg border border-slate-200/85 bg-slate-50 hover:bg-slate-100 text-[11px] font-semibold text-slate-700 inline-flex items-center gap-1 shrink-0 whitespace-nowrap cursor-pointer transition-colors"
            >
              <span>{isExpanded ? 'Hide Map' : 'View Map'}</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ${
                  isExpanded ? 'rotate-180' : ''
                }`}
                aria-hidden="true"
              />
            </button>
          )}
        </div>

        <div className="flex items-center justify-between gap-2 pl-9">
          <p className="font-mono-data text-[11px] text-slate-500 tabular-nums whitespace-nowrap">
            {coordText}
          </p>
          <span
            className={`text-[10px] font-semibold px-2 py-0.5 rounded-full whitespace-nowrap shrink-0 ${
              isMapPin
                ? 'bg-emerald-50 text-[#047857] border border-emerald-200/80'
                : 'bg-slate-100 text-slate-700 border border-slate-200/80'
            }`}
          >
            {sourceBadgeLabel}
          </span>
        </div>
      </div>

      {/* Inline interactive Leaflet map preview centered directly on the exact pin */}
      {showMap && (
        <div
          ref={mapContainerRef}
          className={`w-full ${mapHeightClass} bg-slate-100 relative z-0`}
          aria-label={`Interactive map pin at ${coordText}`}
        />
      )}

      {/* 1-Tap Google Maps Action Bar */}
      <div className="px-3.5 py-2 bg-white border-t border-slate-200/75 flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-slate-500 whitespace-nowrap">
          Exact Pin
        </span>
        <a
          href={mapsUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="min-h-[36px] px-2.5 -mr-1.5 rounded-lg text-xs font-semibold text-[#047857] hover:text-[#065F46] hover:bg-emerald-50/80 inline-flex items-center gap-1.5 whitespace-nowrap transition-colors duration-150 ease-out"
        >
          <span>Open Exact Pin in Google Maps</span>
          <ExternalLink className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
        </a>
      </div>
    </div>
  );
}
