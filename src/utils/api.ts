import type {
  AnalyzeRequestPayload,
  AnalyzeResponsePayload,
  AppStatePayload,
  CivicReport,
  ReportStatus,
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
  photoDataUrl: string
): Promise<VerifyPhotoResponsePayload> {
  try {
    const res = await fetch('/api/verify-photo', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ reportId, photoDataUrl }),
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

export async function resetDemoState(): Promise<AppStatePayload> {
  const res = await fetch('/api/reset', { method: 'POST' });
  return parseResponse<AppStatePayload>(res);
}

export async function requestTtsAudio(
  text: string
): Promise<{ audioBase64: string; mimeType: string }> {
  const res = await fetch('/api/tts', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text }),
  });
  return parseResponse<{ audioBase64: string; mimeType: string }>(res);
}
