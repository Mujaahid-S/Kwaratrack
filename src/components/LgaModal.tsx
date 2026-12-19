import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Check, LocateFixed, MapPin, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  KWARA_LGAS,
  detectNearestKwaraArea,
  detectNearestKwaraLga,
  formatLgaWithArea,
  getLgaCoordinates,
} from '../shared/kwaraData.ts';
import type { KwaraLga } from '../shared/types.ts';
import { handleMobileInputFocus } from '../utils/mobileKeyboard.ts';
import type { LocationSource } from './LocationStrip.tsx';

export interface PinnedLocationSelection {
  lga: KwaraLga;
  lat: number;
  lng: number;
  landmark: string;
  source: LocationSource;
}

interface LgaModalProps {
  isOpen: boolean;
  selectedLga: KwaraLga;
  coords: { lat: number; lng: number };
  landmark: string;
  locationSource: LocationSource;
  gpsStatus: 'idle' | 'detecting' | 'detected' | 'fallback';
  confirmActionLabel?: string;
  onConfirmLocation: (selection: PinnedLocationSelection) => void;
  onRetryGps: () => void;
  onClose: () => void;
}

function createCustomPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'kwara-leaflet-pin',
    html: `<div style="display:flex;align-items:center;justify-content:center;width:32px;height:40px;filter:drop-shadow(0 3px 6px rgba(4,120,87,0.38));">
      <svg viewBox="0 0 24 30" width="28" height="36" fill="none" xmlns="http://www.w3.org/2000/svg">
        <path d="M12 1C5.925 1 1 5.925 1 12c0 7.75 11 16.5 11 16.5S23 19.75 23 12C23 5.925 18.075 1 12 1z" fill="#047857" stroke="#FFFFFF" stroke-width="2"/>
        <circle cx="12" cy="11.5" r="4" fill="#FFFFFF"/>
      </svg>
    </div>`,
    iconSize: [32, 40],
    iconAnchor: [16, 38],
  });
}

export function LgaModal({
  isOpen,
  selectedLga,
  coords,
  landmark,
  locationSource,
  gpsStatus,
  confirmActionLabel = 'Confirm',
  onConfirmLocation,
  onRetryGps,
  onClose,
}: LgaModalProps) {
  const [draftLga, setDraftLga] = useState<KwaraLga>(selectedLga);
  const [draftCoords, setDraftCoords] = useState<{ lat: number; lng: number }>(
    coords
  );
  const [draftLandmark, setDraftLandmark] = useState<string>(landmark);
  const [draftSource, setDraftSource] = useState<LocationSource>(locationSource);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  // Sync draft state whenever modal opens
  useEffect(() => {
    if (!isOpen) return;
    setDraftLga(selectedLga);
    setDraftCoords(coords);
    setDraftLandmark(landmark);
    setDraftSource(locationSource);
  }, [coords, isOpen, landmark, locationSource, selectedLga]);

  // Mount / clean up interactive Leaflet map using OpenStreetMap tiles & custom SVG L.divIcon
  useEffect(() => {
    if (!isOpen || !mapContainerRef.current) return;

    const initialLat = coords.lat;
    const initialLng = coords.lng;

    const map = L.map(mapContainerRef.current, {
      center: [initialLat, initialLng],
      zoom: 12,
      zoomControl: true,
      attributionControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap',
    }).addTo(map);

    const marker = L.marker([initialLat, initialLng], {
      icon: createCustomPinIcon(),
      draggable: false,
    }).addTo(map);

    map.on('click', (event: L.LeafletMouseEvent) => {
      const nextLat = Number(event.latlng.lat.toFixed(5));
      const nextLng = Number(event.latlng.lng.toFixed(5));
      marker.setLatLng([nextLat, nextLng]);
      const nearest = detectNearestKwaraLga(nextLat, nextLng);
      setDraftCoords({ lat: nextLat, lng: nextLng });
      setDraftLga(nearest);
      setDraftSource('pinned');
    });

    mapInstanceRef.current = map;
    markerRef.current = marker;

    const resizeTimer = window.setTimeout(() => {
      map.invalidateSize();
    }, 80);

    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleEscape);

    return () => {
      window.clearTimeout(resizeTimer);
      window.removeEventListener('keydown', handleEscape);
      map.remove();
      mapInstanceRef.current = null;
      markerRef.current = null;
    };
    // Initialize map fresh on each open using opening coords
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const handleQuickLgaTap = (lga: KwaraLga) => {
    const center = getLgaCoordinates(lga);
    setDraftLga(lga);
    setDraftCoords(center);
    setDraftSource('lga');
    if (mapInstanceRef.current && markerRef.current) {
      markerRef.current.setLatLng([center.lat, center.lng]);
      mapInstanceRef.current.setView([center.lat, center.lng], 12, {
        animate: true,
      });
    }
  };

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="lga-modal-title"
      className="fixed inset-0 z-50 bg-[#0F172A]/50 backdrop-blur-xs flex items-end sm:items-center justify-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[430px] bg-white rounded-t-3xl sm:rounded-3xl border border-[#E2E8F0] max-h-[90vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Handle + Header */}
        <div className="px-5 pt-3 pb-3.5 border-b border-slate-200/80 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-300 mx-auto mb-3 sm:hidden" />
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2
                id="lga-modal-title"
                className="font-display font-bold text-base text-slate-900"
              >
                Pin Report Location
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tap the map to pin a spot, or pick a Kwara LGA below
              </p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close location picker"
              className="min-h-[42px] min-w-[42px] rounded-xl flex items-center justify-center text-slate-500 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRetryGps}
            className="mt-3 w-full min-h-[44px] px-3.5 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 text-[#047857] text-xs font-semibold flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
          >
            <LocateFixed className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>
              {gpsStatus === 'detecting'
                ? 'Detecting your current GPS...'
                : 'Use My Current GPS'}
            </span>
          </button>
        </div>

        {/* Scrollable Body: Interactive Map + Landmark Input + Quick LGA Grid */}
        <div className="p-5 overflow-y-auto space-y-4">
          {/* Interactive Pin Map (Leaflet + OpenStreetMap + Custom SVG L.divIcon) */}
          <div className="space-y-2">
            <div
              ref={mapContainerRef}
              aria-label="Interactive Kwara State pin map"
              className="w-full h-[210px] rounded-2xl border border-slate-200/90 overflow-hidden bg-slate-100 relative z-0"
            />

            <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3 py-2 flex items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5 truncate">
                <MapPin
                  className="w-3.5 h-3.5 text-[#047857] shrink-0"
                  aria-hidden="true"
                />
                <span className="truncate">
                  {formatLgaWithArea(
                    draftLga,
                    draftLandmark.trim() ||
                      detectNearestKwaraArea(
                        draftCoords.lat,
                        draftCoords.lng,
                        draftLga
                      )
                  )}
                </span>
              </span>
              <span className="font-mono-data text-[11px] text-slate-500 shrink-0 tabular-nums">
                {draftCoords.lat.toFixed(4)}, {draftCoords.lng.toFixed(4)}
              </span>
            </div>
          </div>

          {/* Optional Landmark / Area Input */}
          <div className="space-y-1.5">
            <label
              htmlFor="location-landmark-input"
              className="block text-xs font-semibold text-slate-600"
            >
              Landmark or Area (optional)
            </label>
            <input
              id="location-landmark-input"
              type="text"
              maxLength={80}
              enterKeyHint="done"
              value={draftLandmark}
              onFocus={handleMobileInputFocus}
              onChange={(e) => setDraftLandmark(e.target.value)}
              placeholder="e.g. Tanke Junction, Tippa Garage, Owode Market"
              className="w-full min-h-[48px] px-3.5 rounded-xl border border-slate-200/90 bg-slate-50/70 text-[16px] text-slate-900 placeholder:text-sm placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white transition-colors scroll-mb-28"
            />
          </div>

          {/* Quick LGA Fallback List */}
          <div className="space-y-2">
            <p className="text-xs font-semibold text-slate-500">
              Quick Kwara LGA fallback
            </p>
            <div className="grid grid-cols-2 gap-2">
              {KWARA_LGAS.map((lga) => {
                const isSelected = lga === draftLga;
                return (
                  <button
                    key={lga}
                    type="button"
                    onClick={() => handleQuickLgaTap(lga)}
                    className={`min-h-[42px] px-3 py-1.5 rounded-xl border text-left flex items-center justify-between gap-1.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'bg-emerald-50 border-[#047857] text-[#047857]'
                        : 'bg-slate-50/70 border-slate-200/80 text-slate-800 hover:border-emerald-300 hover:bg-emerald-50/40'
                    }`}
                  >
                    <span className="text-xs font-semibold truncate">{lga}</span>
                    {isSelected && (
                      <Check
                        className="w-3.5 h-3.5 text-[#047857] shrink-0"
                        aria-hidden="true"
                      />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Sticky Confirm Footer */}
        <div className="px-5 pt-3.5 pb-[calc(0.875rem+env(safe-area-inset-bottom))] border-t border-slate-200/80 bg-white shrink-0">
          <button
            type="button"
            onClick={() => {
              onConfirmLocation({
                lga: draftLga,
                lat: draftCoords.lat,
                lng: draftCoords.lng,
                landmark: draftLandmark.trim(),
                source: draftSource,
              });
              onClose();
            }}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
          >
            <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="truncate">
              {confirmActionLabel} ·{' '}
              {formatLgaWithArea(
                draftLga,
                draftLandmark.trim() ||
                  detectNearestKwaraArea(
                    draftCoords.lat,
                    draftCoords.lng,
                    draftLga
                  )
              )}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
