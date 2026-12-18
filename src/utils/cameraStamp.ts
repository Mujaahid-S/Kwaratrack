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
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const get = (type: string) => parts.find((p) => p.type === type)?.value || '';
  const day = get('day');
  const month = get('month');
  const year = get('year');
  const hour = get('hour');
  const minute = get('minute');
  return `${day} ${month} ${year} • ${hour}:${minute} WAT`;
}

export function buildEvidenceStampText(
  lga: KwaraLga,
  lat: number,
  lng: number,
  date: Date = new Date()
): string {
  const latStr = lat.toFixed(4);
  const lngStr = lng.toFixed(4);
  const watTime = formatWatTimestamp(date);
  return `📍 ${lga}, Kwara State (${latStr}, ${lngStr}) | 🕒 ${watTime} • ✓ Live Verified`;
}

export function captureStampedFrame(
  video: HTMLVideoElement,
  lga: KwaraLga,
  lat: number,
  lng: number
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

  const stampText = buildEvidenceStampText(lga, lat, lng);
  const barHeight = Math.max(48, Math.round(height * 0.1));

  // Permanent dark verification footer bar burned directly into the JPEG
  ctx.fillStyle = 'rgba(15, 23, 42, 0.88)';
  ctx.fillRect(0, height - barHeight, width, barHeight);

  // Subtle emerald verification top hairline on the burned bar
  ctx.fillStyle = '#047857';
  ctx.fillRect(0, height - barHeight, width, 3);

  const fontSize = Math.max(13, Math.min(22, Math.round(width * 0.022)));
  ctx.font = `600 ${fontSize}px "Plus Jakarta Sans", -apple-system, BlinkMacSystemFont, sans-serif`;
  ctx.fillStyle = '#F8FAFC';
  ctx.textBaseline = 'middle';

  const paddingX = Math.max(14, Math.round(width * 0.02));
  const maxTextWidth = width - paddingX * 2;
  ctx.fillText(stampText, paddingX, height - barHeight / 2 + 1, maxTextWidth);

  return canvas.toDataURL('image/jpeg', 0.78);
}
