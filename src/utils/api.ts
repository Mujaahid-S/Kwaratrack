import type {
  AnalyzeRequestPayload,
  AnalyzeResponsePayload,
  AppStatePayload,
  CivicReport,
  CreateProjectPayload,
  KwaraProject,
  ReportStatus,
  UpdateProjectPayload,
  VerifyPhotoResponsePayload,
} from '../shared/types.ts';

export class ApiError extends Error {
  status: number;
  retryable: boolean;

  constructor(message: string, status: number, retryable = true) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.retryable = retryable;
  }
}

async function parseResponse<T>(res: Response): Promise<T> {
  const contentType = res.headers.get('content-type') || '';
  const data = contentType.includes('application/json')
    ? await res.json().catch(() => null)
    : null;

  if (!res.ok) {
    const msg =
      (data && typeof data.error === 'string' && data.error) ||
      'Network busy, tap to retry';
    const retryable =
      data && typeof data.retryable === 'boolean'
        ? data.retryable
        : res.status === 429 || res.status >= 500;
    throw new ApiError(msg, res.status, retryable);
  }

  return data as T;
}

export async function fetchAppState(): Promise<AppStatePayload> {
  const res = await fetch('/api/state', { cache: 'no-store' });
  return parseResponse<AppStatePayload>(res);
}

export async function analyzeSubmission(
  payload: AnalyzeRequestPayload
): Promise<AnalyzeResponsePayload> {
  try {
    const res = await fetch('/api/analyze', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    return await parseResponse<AnalyzeResponsePayload>(res);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('Network busy, tap to retry', 503, true);
  }
}

export async function verifyPhotoProof(
  reportId: string,
  photoDataUrl: string,
  options?: { replace?: boolean }
): Promise<VerifyPhotoResponsePayload> {
  try {
    const res = await fetch('/api/verify-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        reportId,
        photoDataUrl,
        ...(options?.replace ? { replace: true } : {}),
      }),
    });
    return await parseResponse<VerifyPhotoResponsePayload>(res);
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError('Network busy, tap to retry', 503, true);
  }
}

export async function toggleReportConfirmation(
  reportId: string,
  action: 'add' | 'remove',
  deviceId: string
): Promise<{
  report: CivicReport;
  already_confirmed: boolean;
  state: AppStatePayload;
}> {
  const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}/confirm`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, deviceId }),
  });
  return parseResponse<{
    report: CivicReport;
    already_confirmed: boolean;
    state: AppStatePayload;
  }>(res);
}

export async function updateAgencyReport(
  reportId: string,
  patch: { status?: ReportStatus; official_reply?: string | null }
): Promise<{ report: CivicReport; state: AppStatePayload }> {
  const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseResponse<{ report: CivicReport; state: AppStatePayload }>(res);
}

export async function deleteCitizenReport(
  reportId: string,
  deviceId: string
): Promise<{ deleted: boolean; state: AppStatePayload }> {
  const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ deviceId }),
  });
  return parseResponse<{ deleted: boolean; state: AppStatePayload }>(res);
}

export async function deleteAgencyReport(
  reportId: string
): Promise<{ deleted: boolean; state: AppStatePayload }> {
  const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: 'DELETE',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ isAgency: true }),
  });
  return parseResponse<{ deleted: boolean; state: AppStatePayload }>(res);
}

export async function deleteFlaggedLog(
  flaggedId: string
): Promise<{ deleted: boolean; state: AppStatePayload }> {
  const res = await fetch(`/api/flagged/${encodeURIComponent(flaggedId)}`, {
    method: 'DELETE',
  });
  return parseResponse<{ deleted: boolean; state: AppStatePayload }>(res);
}

export async function createAgencyProject(
  payload: CreateProjectPayload
): Promise<{ project: KwaraProject; state: AppStatePayload }> {
  const res = await fetch('/api/projects', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  return parseResponse<{ project: KwaraProject; state: AppStatePayload }>(res);
}

export async function updateAgencyProject(
  projectId: string,
  patch: UpdateProjectPayload
): Promise<{ project: KwaraProject; state: AppStatePayload }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return parseResponse<{ project: KwaraProject; state: AppStatePayload }>(res);
}

export async function deleteAgencyProject(
  projectId: string
): Promise<{ deleted: boolean; state: AppStatePayload }> {
  const res = await fetch(`/api/projects/${encodeURIComponent(projectId)}`, {
    method: 'DELETE',
  });
  return parseResponse<{ deleted: boolean; state: AppStatePayload }>(res);
}

export async function toggleProjectProgressConfirm(
  projectId: string,
  action: 'add' | 'remove',
  deviceId: string
): Promise<{
  project: KwaraProject;
  already_confirmed: boolean;
  state: AppStatePayload;
}> {
  const res = await fetch(
    `/api/projects/${encodeURIComponent(projectId)}/confirm`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, deviceId }),
    }
  );
  return parseResponse<{
    project: KwaraProject;
    already_confirmed: boolean;
    state: AppStatePayload;
  }>(res);
}

export async function editCitizenReport(
  reportId: string,
  formalSummary: string,
  deviceId: string
): Promise<{ report: CivicReport; state: AppStatePayload }> {
  const res = await fetch(`/api/reports/${encodeURIComponent(reportId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ formal_summary: formalSummary, deviceId }),
  });
  return parseResponse<{ report: CivicReport; state: AppStatePayload }>(res);
}

export async function resetDemoState(): Promise<AppStatePayload> {
  const res = await fetch('/api/reset', { method: 'POST' });
  return parseResponse<AppStatePayload>(res);
}

export async function requestTtsAudio(
  text: string,
  languageHint?: string | null
): Promise<{
  audioBase64: string;
  mimeType: string;
  provider: '9jalingo' | 'gemini' | 'browser';
  fallbackReason: string | null;
  model?: string;
  cached?: boolean;
}> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text,
      ...(languageHint ? { languageHint } : {}),
    }),
  });
  return parseResponse<{
    audioBase64: string;
    mimeType: string;
    provider: '9jalingo' | 'gemini' | 'browser';
    fallbackReason: string | null;
    model?: string;
    cached?: boolean;
  }>(res);
}

/**
 * Silent fire-and-forget 9jaLingo wake-up ping (throttled server-side to once every 3 minutes).
 */
export function triggerTtsWarmup(): void {
  void fetch('/api/tts/warmup', {
    method: 'POST',
    keepalive: true,
  }).catch(() => {
    // Strictly silent background warmup
  });
}

const clientTranslationCache = new Map<string, string>();

export async function requestPlainTranslation(
  text: string,
  targetLang: 'en' | 'yo' | 'ha' | 'pcm',
  reportId?: string | null
): Promise<string> {
  const cleaned = text.trim();
  if (!cleaned) return '';
  const cacheKey = `${targetLang}::${reportId || ''}::${cleaned}`;
  const cached = clientTranslationCache.get(cacheKey);
  if (cached) return cached;

  const res = await fetch('/api/translate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: cleaned,
      targetLang,
      ...(reportId ? { reportId } : {}),
    }),
  });
  const data = await parseResponse<{
    translatedText: string;
    targetLang: 'en' | 'yo' | 'ha' | 'pcm';
    cached?: boolean;
  }>(res);
  const translated = data.translatedText?.trim() || cleaned;
  clientTranslationCache.set(cacheKey, translated);
  return translated;
}
