import type { AppStatePayload, KwaraLga } from '../shared/types.ts';
import { SEED_ACHIEVEMENTS, isKwaraLga } from '../shared/kwaraData.ts';

const KEYS = {
  myReportIds: 'kwaratrack_my_report_ids_v1',
  confirmedIds: 'kwaratrack_confirmed_ids_v1',
  confirmedProjectIds: 'kwaratrack_confirmed_project_ids_v1',
  cachedState: 'kwaratrack_cached_state_v1',
  manualLga: 'kwaratrack_manual_lga_v1',
  deviceId: 'kwaratrack_device_id_v1',
} as const;

export function getOrCreateDeviceId(): string {
  try {
    const existing = localStorage.getItem(KEYS.deviceId);
    if (existing && existing.trim().length >= 8) {
      return existing.trim();
    }
    const generated =
      typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
        ? `dev_${crypto.randomUUID()}`
        : `dev_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem(KEYS.deviceId, generated);
    return generated;
  } catch {
    return 'dev_fallback_session';
  }
}

function readStringArray(key: string): string[] {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter((item): item is string => typeof item === 'string');
  } catch {
    return [];
  }
}

function writeStringArray(key: string, values: string[]): void {
  try {
    localStorage.setItem(key, JSON.stringify(Array.from(new Set(values))));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadMyReportIds(): string[] {
  return readStringArray(KEYS.myReportIds);
}

export function addMyReportId(reportId: string): string[] {
  const existing = loadMyReportIds();
  const next = [reportId, ...existing.filter((id) => id !== reportId)];
  writeStringArray(KEYS.myReportIds, next);
  return next;
}

export function removeMyReportId(reportId: string): string[] {
  const existing = loadMyReportIds();
  const next = existing.filter((id) => id !== reportId);
  writeStringArray(KEYS.myReportIds, next);
  return next;
}

export function clearMyReportIds(): void {
  writeStringArray(KEYS.myReportIds, []);
}

export function loadConfirmedIds(): string[] {
  return readStringArray(KEYS.confirmedIds);
}

export function saveConfirmedIds(ids: string[]): void {
  writeStringArray(KEYS.confirmedIds, ids);
}

export function clearConfirmedIds(): void {
  writeStringArray(KEYS.confirmedIds, []);
}

export function loadConfirmedProjectIds(): string[] {
  return readStringArray(KEYS.confirmedProjectIds);
}

export function saveConfirmedProjectIds(ids: string[]): void {
  writeStringArray(KEYS.confirmedProjectIds, ids);
}

export function clearConfirmedProjectIds(): void {
  writeStringArray(KEYS.confirmedProjectIds, []);
}

export function saveCachedState(state: AppStatePayload): void {
  try {
    localStorage.setItem(KEYS.cachedState, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedState(): AppStatePayload | null {
  try {
    const raw = localStorage.getItem(KEYS.cachedState);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<AppStatePayload>;
    if (
      parsed &&
      Array.isArray(parsed.reports) &&
      Array.isArray(parsed.projects) &&
      Array.isArray(parsed.flaggedLogs) &&
      parsed.moodCounts
    ) {
      return {
        reports: parsed.reports,
        flaggedLogs: parsed.flaggedLogs,
        projects: parsed.projects,
        achievements: Array.isArray(parsed.achievements)
          ? parsed.achievements
          : SEED_ACHIEVEMENTS.map((a) => ({ ...a })),
        moodCounts: parsed.moodCounts,
        lastUpdated: parsed.lastUpdated || new Date().toISOString(),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function loadSavedLga(): KwaraLga | null {
  try {
    const raw = localStorage.getItem(KEYS.manualLga);
    if (raw && isKwaraLga(raw)) return raw;
    return null;
  } catch {
    return null;
  }
}

export function saveManualLga(lga: KwaraLga): void {
  try {
    localStorage.setItem(KEYS.manualLga, lga);
  } catch {
    // Ignore storage errors
  }
}
