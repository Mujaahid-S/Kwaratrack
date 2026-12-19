import {
  detectNearestKwaraArea,
  formatLgaWithArea,
} from '../shared/kwaraData.ts';
import type { KwaraLga } from '../shared/types.ts';

export function formatWatTimestamp(date: Date = new Date()): string {
  // West Africa Time is UTC+1 year-round (Africa/Lagos)
  const formatter = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Africa/Lagos',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const day = get('day');
  const month = get('month');
  const year = get('year');
  const hour = get('hour');
  const minute = get('minute');
  const second = get('second');
  return `${day} ${month} ${year} • ${hour}:${minute}:${second} WAT`;
}

export function buildEvidenceStampLines(
  lga: KwaraLga,
  lat: number,
  lng: number,
  date: Date = new Date(),
  landmark?: string | null
): [string, string, string] {
  const latStr = lat.toFixed(4);
  const lngStr = lng.toFixed(4);
  const watTime = formatWatTimestamp(date);
  const resolvedArea =
    landmark && landmark.trim()
      ? landmark.trim()
      : detectNearestKwaraArea(lat, lng, lga);
  const locationText = formatLgaWithArea(lga, resolvedArea);

  return [
    'KwaraTrack Live Evidence · ✓ Camera Verified',
    `📍 ${locationText}, Kwara State · (${latStr}, ${lngStr})`,
    `🕒 ${watTime}`,
  ];
}

export function buildEvidenceStampText(
  lga: KwaraLga,
  lat: number,
  lng: number,
  date: Date = new Date(),
  landmark?: string | null
): string {
  return buildEvidenceStampLines(lga, lat, lng, date, landmark).join(' | ');
}

export function captureStampedFrame(
  video: HTMLVideoElement,
  lga: KwaraLga,
  lat: number,
  lng: number,
  landmark?: string | null
): string {
  const srcWidth = video.videoWidth || 1080;
  const srcHeight = video.videoHeight || 810;
  const maxWidth = 1080;
  const scale = srcWidth > maxWidth ? maxWidth / srcWidth : 1;

  const width = Math.round(srcWidth * scale);
  const height = Math.round(srcHeight * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Could not initialize camera canvas.');
  }

  ctx.drawImage(video, 0, 0, width, height);

  const [line1, line2, line3] = buildEvidenceStampLines(
    lga,
    lat,
    lng,
    new Date(),
    landmark
  );

  const baseFont = Math.max(13, Math.min(20, Math.round(width * 0.02)));
  const lineGap = Math.round(baseFont * 1.38);
  const padY = Math.max(12, Math.round(baseFont * 0.85));
  const barHeight = Math.max(82, padY * 2 + lineGap * 3);
  const barTop = height - barHeight;

  // Permanent dark Timestamp Camera verification footer burned directly into JPEG
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(0, barTop, width, barHeight);

  // Crisp emerald top verification rule
  ctx.fillStyle = '#047857';
  ctx.fillRect(0, barTop, width, 3);

  const paddingX = Math.max(16, Math.round(width * 0.022));
  const maxTextWidth = width - paddingX * 2;
  ctx.textBaseline = 'middle';

  // Line 1: KwaraTrack Live Evidence · ✓ Camera Verified
  ctx.font = `700 ${baseFont}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = '#6EE7B7';
  ctx.fillText(line1, paddingX, barTop + padY + lineGap * 0.45, maxTextWidth);

  // Line 2: 📍 [LGA] ([Nearest Area]), Kwara State · ([Lat], [Lng])
  ctx.font = `600 ${baseFont}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = '#F8FAFC';
  ctx.fillText(line2, paddingX, barTop + padY + lineGap * 1.45, maxTextWidth);

  // Line 3: 🕒 [DD MMM YYYY • HH:MM:SS WAT]
  ctx.font = `500 ${Math.max(12, baseFont - 1)}px "JetBrains Mono", ui-monospace, SFMono-Regular, monospace`;
  ctx.fillStyle = '#CBD5E1';
  ctx.fillText(line3, paddingX, barTop + padY + lineGap * 2.45, maxTextWidth);

  return canvas.toDataURL('image/jpeg', 0.78);
}
