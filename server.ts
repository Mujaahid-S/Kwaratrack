import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DEFAULT_LGA,
  isKwaraLga,
  isKwaraMda,
  isProjectSector,
} from './src/shared/kwaraData.ts';
import {
  getReportPhotoUrls,
  isValidProjectImageUrl,
  sanitizeProjectMedia,
  sanitizeReportPhotoUrls,
} from './src/shared/triageUtils.ts';
import type {
  GuideLanguageCode,
  KwaraLga,
  KwaraMda,
  ProjectSector,
  ProjectStatus,
  ProjectTimeline,
  ReportStatus,
} from './src/shared/types.ts';
import {
  GeminiTriageError,
  analyzeCitizenSubmission,
  translatePlainLanguage,
  verifyReportPhoto,
} from './server/gemini.ts';
import {
  synthesizeSpeechWithFallback,
  triggerNaijaLingoWarmup,
  warmEnglishGuideCache,
} from './server/tts.ts';
import { sharedStore } from './server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_STATUSES: readonly ReportStatus[] = [
  'Submitted',
  'Verified',
  'In Progress',
  'Resolved',
];

const VALID_PROJECT_STATUSES: readonly ProjectStatus[] = [
  'Ongoing',
  'Completed',
  'Delayed',
];

function parseCoordinate(value: unknown, min: number, max: number): number | null {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value >= min && value <= max ? value : null;
  }
  if (typeof value === 'string' && value.trim()) {
    const parsed = Number(value.trim());
    if (Number.isFinite(parsed) && parsed >= min && parsed <= max) {
      return parsed;
    }
  }
  return null;
}

function parseTimeline(raw: unknown): ProjectTimeline | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const candidate = raw as Record<string, unknown>;
  const started =
    typeof candidate.started === 'string' ? candidate.started.trim().slice(0, 32) : '';
  const current_stage =
    typeof candidate.current_stage === 'string'
      ? candidate.current_stage.trim().slice(0, 48)
      : '';
  const target =
    typeof candidate.target === 'string' ? candidate.target.trim().slice(0, 32) : '';
  if (!started && !current_stage && !target) return undefined;
  return {
    started: started || 'Dec 2026',
    current_stage: current_stage || 'Active Execution',
    target: target || 'Q3 2027',
  };
}

const app = express();
app.use(express.json({ limit: '22mb' }));

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ ok: true });
});

// Shared state for live cross-device sync
app.get('/api/state', (_req, res) => {
  res.json(sharedStore.getState());
});

// Reset demo state to pre-seeded Kwara issues & projects
app.post('/api/reset', (_req, res) => {
  const state = sharedStore.reset();
  res.json(state);
});

const ALLOWED_AUDIO_MIMES = new Set([
  'audio/wav',
  'audio/webm',
  'audio/mp4',
  'audio/ogg',
  'audio/mpeg',
  'audio/aac',
]);

function sanitizeAudioMimeType(raw: unknown): string {
  if (typeof raw !== 'string') return 'audio/wav';
  const base = raw.split(';')[0].trim().toLowerCase();
  return ALLOWED_AUDIO_MIMES.has(base) ? base : 'audio/wav';
}

// Multimodal AI triage proxy via Gemini (@google/genai)
app.post('/api/analyze', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawText = typeof body.text === 'string' ? body.text.trim().slice(0, 1500) : '';
    const candidateAudio =
      typeof body.audioBase64 === 'string' && body.audioBase64.trim()
        ? body.audioBase64
        : typeof body.audioBase64Wav === 'string'
        ? body.audioBase64Wav
        : '';
    const rawAudio =
      candidateAudio.length <= 8_000_000 ? candidateAudio.trim() : '';
    const audioMimeType = rawAudio
      ? sanitizeAudioMimeType(
          typeof body.audioMimeType === 'string' ? body.audioMimeType : 'audio/wav'
        )
      : 'audio/wav';
    const rawPhotos = sanitizeReportPhotoUrls(
      body.photoDataUrl,
      body.photoDataUrls,
      3
    );

    if (!rawText && !rawAudio) {
      res.status(400).json({
        error: 'Please record a voice note or type a short message first.',
        retryable: false,
      });
      return;
    }

    const lga: KwaraLga =
      typeof body.lga === 'string' && isKwaraLga(body.lga)
        ? body.lga
        : DEFAULT_LGA;

    const linkedProjectId =
      typeof body.linkedProjectId === 'string' && body.linkedProjectId.trim()
        ? body.linkedProjectId.trim().slice(0, 20)
        : null;

    const reporterName =
      typeof body.reporterName === 'string' && body.reporterName.trim()
        ? body.reporterName.trim().slice(0, 48)
        : 'Anonymous';

    const deviceId =
      typeof body.deviceId === 'string' && body.deviceId.trim()
        ? body.deviceId.trim().slice(0, 64)
        : null;

    const lat = parseCoordinate(body.lat, -90, 90);
    const lng = parseCoordinate(body.lng, -180, 180);
    const landmark =
      typeof body.landmark === 'string' && body.landmark.trim()
        ? body.landmark.trim().slice(0, 80)
        : null;

    const stateSnapshot = sharedStore.getState();
    const linkedProject = linkedProjectId
      ? stateSnapshot.projects.find((p) => p.id === linkedProjectId)
      : null;

    const triage = await analyzeCitizenSubmission({
      text: rawText || undefined,
      audioBase64Wav: rawAudio || undefined,
      audioMimeType,
      photoDataUrl: rawPhotos[0] ?? null,
      photoDataUrls: rawPhotos,
      detectedLga: lga,
      landmark,
      linkedProjectTitle: linkedProject
        ? `${linkedProject.id}: ${linkedProject.title} (${linkedProject.lga})`
        : null,
      activeReports: stateSnapshot.reports,
    });

    const outcome = sharedStore.applyTriageResult(triage, {
      photoDataUrl: rawPhotos[0] ?? null,
      photoDataUrls: rawPhotos,
      linkedProjectId,
      reporterName,
      deviceId,
      lat,
      lng,
      landmark,
    });

    res.json({
      triage,
      report: outcome.report,
      flagged: outcome.flagged,
      boostedExisting: outcome.boostedExisting,
      already_confirmed: outcome.already_confirmed,
      state: sharedStore.getState(),
    });
  } catch (err) {
    if (err instanceof GeminiTriageError) {
      res.status(err.status).json({
        error: 'Network busy, tap to retry',
        retryable: err.retryable,
      });
      return;
    }
    res.status(503).json({
      error: 'Network busy, tap to retry',
      retryable: true,
    });
  }
});

// Verify and attach (or replace) up to 3 live stamped evidence photos on an existing report
app.post('/api/verify-photo', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const reportId =
      typeof body.reportId === 'string' ? body.reportId.trim().toUpperCase() : '';
    const replace = body.replace === true;
    const incomingPhotos = sanitizeReportPhotoUrls(
      body.photoDataUrl,
      body.photoDataUrls,
      3
    );

    if (!reportId || incomingPhotos.length === 0) {
      res.status(400).json({
        error: 'Valid reportId and live camera JPEG photo are required.',
        retryable: false,
      });
      return;
    }

    const report = sharedStore.getReportById(reportId);
    if (!report) {
      res.status(404).json({
        error: 'Report not found.',
        retryable: false,
      });
      return;
    }

    const existingPhotos = replace ? [] : getReportPhotoUrls(report);
    const combinedPhotos = [...existingPhotos];
    for (const p of incomingPhotos) {
      if (!combinedPhotos.includes(p)) {
        combinedPhotos.push(p);
      }
    }
    const boundedPhotos = combinedPhotos.slice(0, 3);

    const verification = await verifyReportPhoto({
      report,
      photoDataUrls: boundedPhotos,
    });
    const updated = sharedStore.attachVerifiedPhoto(
      report.id,
      boundedPhotos,
      verification.photo_verification,
      verification.photo_reason,
      true
    );

    if (!updated) {
      res.status(404).json({ error: 'Report not found.', retryable: false });
      return;
    }

    res.json({
      photo_verification: verification.photo_verification,
      photo_reason: verification.photo_reason,
      reason: verification.reason,
      report: updated,
      state: sharedStore.getState(),
    });
  } catch (err) {
    if (err instanceof GeminiTriageError) {
      res.status(err.status).json({
        error: 'Network busy, tap to retry',
        retryable: err.retryable,
      });
      return;
    }
    res.status(503).json({
      error: 'Network busy, tap to retry',
      retryable: true,
    });
  }
});

// Natural voice playback via 9jaLingo (Pidgin/Yoruba/Hausa) with Gemini Flash TTS fallback
app.post('/api/tts', async (req, res) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const text =
      typeof body.text === 'string' ? body.text.trim().slice(0, 800) : '';
    const languageHint =
      typeof body.languageHint === 'string'
        ? body.languageHint.trim().slice(0, 64)
        : null;

    if (!text) {
      res.status(400).json({ error: 'Text is required for speech playback.' });
      return;
    }

    const result = await synthesizeSpeechWithFallback(text, languageHint);
    res.json(result);
  } catch (err) {
    if (err instanceof GeminiTriageError) {
      res.status(err.status).json({
        error: 'Voice playback temporarily unavailable.',
        retryable: err.retryable,
      });
      return;
    }
    res.status(503).json({
      error: 'Voice playback temporarily unavailable.',
      retryable: true,
    });
  }
});

// Silent, throttled 9jaLingo wake-up ping (at most once every 3 minutes, fire-and-forget)
app.post('/api/tts/warmup', (_req, res) => {
  const status = triggerNaijaLingoWarmup();
  res.json({ ok: true, ...status });
});

// Lightweight plain-language translation fallback for Citizen cards & 4-language Listen selector
const VALID_LANG_CODES: readonly GuideLanguageCode[] = ['en', 'yo', 'ha', 'pcm'];

app.post('/api/translate', async (req, res) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const text =
      typeof body.text === 'string' ? body.text.trim().slice(0, 700) : '';
    const targetLang =
      typeof body.targetLang === 'string' &&
      (VALID_LANG_CODES as readonly string[]).includes(body.targetLang)
        ? (body.targetLang as GuideLanguageCode)
        : null;
    const reportId =
      typeof body.reportId === 'string' ? body.reportId.trim().toUpperCase() : null;

    if (!text || !targetLang) {
      res.status(400).json({ error: 'Valid text and targetLang (en|yo|ha|pcm) are required.' });
      return;
    }

    if (reportId) {
      const existing = sharedStore.getReportById(reportId);
      const cachedOnReport = existing?.translations?.[targetLang]?.trim();
      if (cachedOnReport) {
        res.json({
          translatedText: cachedOnReport,
          targetLang,
          cached: true,
        });
        return;
      }
    }

    const result = await translatePlainLanguage(text, targetLang);
    if (reportId) {
      sharedStore.cacheReportTranslation(reportId, targetLang, result.translatedText);
    }

    res.json({
      translatedText: result.translatedText,
      targetLang,
      cached: result.cached,
    });
  } catch (err) {
    if (err instanceof GeminiTriageError) {
      res.status(err.status).json({
        error: 'Translation temporarily unavailable.',
        retryable: err.retryable,
      });
      return;
    }
    res.status(503).json({
      error: 'Translation temporarily unavailable.',
      retryable: true,
    });
  }
});

// Toggle "Me Too" confirmation count (+1 / -1) with per-deviceId anti-abuse & self-report guard
app.post('/api/reports/:id/confirm', (req, res) => {
  const reportId = req.params.id;
  const body = (req.body || {}) as Record<string, unknown>;
  const action = body.action === 'remove' ? 'remove' : 'add';
  const deviceId =
    typeof body.deviceId === 'string' && body.deviceId.trim()
      ? body.deviceId.trim().slice(0, 64)
      : null;

  const outcome = sharedStore.confirmReport(reportId, action, deviceId);
  if (!outcome) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  if (outcome.self_report) {
    res.status(403).json({
      error: 'You cannot confirm your own report.',
      self_report: true,
      report: outcome.report,
      state: sharedStore.getState(),
    });
    return;
  }

  res.json({
    report: outcome.report,
    already_confirmed: outcome.already_confirmed,
    state: sharedStore.getState(),
  });
});

// Agency status/official reply update OR deviceId-authorized citizen inline summary edit
app.patch('/api/reports/:id', (req, res) => {
  const reportId = req.params.id;
  const body = (req.body || {}) as Record<string, unknown>;

  const rawCitizenSummary =
    body.formal_summary !== undefined ? body.formal_summary : body.summary;

  if (rawCitizenSummary !== undefined) {
    if (typeof rawCitizenSummary !== 'string') {
      res.status(400).json({ error: 'Report text must be a valid string.' });
      return;
    }
    const trimmedSummary = rawCitizenSummary.trim().slice(0, 500);
    if (trimmedSummary.length < 3) {
      res.status(400).json({
        error: 'Report summary must be at least 3 characters.',
      });
      return;
    }
    const deviceId =
      typeof body.deviceId === 'string' && body.deviceId.trim()
        ? body.deviceId.trim().slice(0, 64)
        : null;

    const editOutcome = sharedStore.editCitizenReport(
      reportId,
      trimmedSummary,
      deviceId
    );
    if (editOutcome.status !== 'ok') {
      if (editOutcome.status === 'not_found') {
        res.status(404).json({ error: 'Report not found.' });
        return;
      }
      res.status(403).json({
        error: 'Only the device that submitted this report can edit it.',
      });
      return;
    }

    res.json({
      report: editOutcome.report,
      state: sharedStore.getState(),
    });
    return;
  }

  let status: ReportStatus | undefined;
  if (body.status !== undefined) {
    if (
      typeof body.status !== 'string' ||
      !(VALID_STATUSES as readonly string[]).includes(body.status)
    ) {
      res.status(400).json({ error: 'Invalid status value.' });
      return;
    }
    status = body.status as ReportStatus;
  }

  let official_reply: string | null | undefined;
  if (body.official_reply !== undefined) {
    if (body.official_reply !== null && typeof body.official_reply !== 'string') {
      res.status(400).json({ error: 'Invalid official_reply value.' });
      return;
    }
    official_reply =
      typeof body.official_reply === 'string'
        ? body.official_reply.trim().slice(0, 500)
        : null;
  }

  const updated = sharedStore.updateReport(reportId, {
    status,
    official_reply,
  });
  if (!updated) {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }

  res.json({
    report: updated,
    state: sharedStore.getState(),
  });
});

// Delete a report: Citizen (deviceId verified server-side) OR Agency portal
app.delete('/api/reports/:id', (req, res) => {
  const reportId = req.params.id;
  const body = (req.body || {}) as Record<string, unknown>;
  const roleHeader = req.get('x-kwaratrack-role');
  const isAgency =
    roleHeader === 'agency' ||
    req.query.role === 'agency' ||
    body.role === 'agency';

  const rawDeviceId =
    (typeof body.deviceId === 'string' && body.deviceId.trim()) ||
    (typeof req.query.deviceId === 'string' && req.query.deviceId.trim()) ||
    req.get('x-device-id') ||
    null;

  const outcome = sharedStore.deleteReport(reportId, {
    isAgency,
    deviceId: rawDeviceId ? rawDeviceId.slice(0, 64) : null,
  });

  if (outcome.status === 'not_found') {
    res.status(404).json({ error: 'Report not found.' });
    return;
  }
  if (outcome.status === 'forbidden') {
    res.status(403).json({
      error: 'Only the device that submitted this report can delete it.',
    });
    return;
  }

  res.json({
    deletedId: reportId.trim().toUpperCase(),
    state: sharedStore.getState(),
  });
});

// Agency deletes a flagged unconstructive log entry
app.delete('/api/flagged/:id', (req, res) => {
  const flaggedId = req.params.id;
  const deleted = sharedStore.deleteFlaggedLog(flaggedId);
  if (!deleted) {
    res.status(404).json({ error: 'Flagged log entry not found.' });
    return;
  }
  res.json({
    deletedId: flaggedId.trim().toUpperCase(),
    state: sharedStore.getState(),
  });
});

// Citizen 1-per-device "Confirm Progress" toggle on public Kwara State projects
app.post('/api/projects/:id/confirm', (req, res) => {
  const projectId = req.params.id;
  const body = (req.body || {}) as Record<string, unknown>;
  const action = body.action === 'remove' ? 'remove' : 'add';
  const deviceId =
    typeof body.deviceId === 'string' && body.deviceId.trim()
      ? body.deviceId.trim().slice(0, 64)
      : null;

  const outcome = sharedStore.confirmProjectProgress(projectId, action, deviceId);
  if (!outcome) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  res.json({
    project: outcome.project,
    already_confirmed: outcome.already_confirmed,
    state: sharedStore.getState(),
  });
});

// Agency creates a new public Kwara State project (synced live to Citizen Projects & Achievement Ledger)
app.post('/api/projects', (req, res) => {
  const body = (req.body || {}) as Record<string, unknown>;
  const title = typeof body.title === 'string' ? body.title.trim() : '';
  if (title.length < 3) {
    res.status(400).json({ error: 'Project title must be at least 3 characters.' });
    return;
  }

  const lga: KwaraLga =
    typeof body.lga === 'string' && isKwaraLga(body.lga) ? body.lga : DEFAULT_LGA;

  if (typeof body.sector !== 'string' || !isProjectSector(body.sector)) {
    res.status(400).json({ error: 'Valid Kwara project sector is required.' });
    return;
  }
  const sector: ProjectSector = body.sector;

  if (typeof body.agency !== 'string' || !isKwaraMda(body.agency)) {
    res.status(400).json({ error: 'Valid Kwara MDA is required.' });
    return;
  }
  const agency: KwaraMda = body.agency;

  const status: ProjectStatus =
    typeof body.status === 'string' &&
    (VALID_PROJECT_STATUSES as readonly string[]).includes(body.status)
      ? (body.status as ProjectStatus)
      : 'Ongoing';

  const rawProgress = Number(body.progress);
  const progress = Number.isFinite(rawProgress)
    ? Math.max(0, Math.min(100, Math.round(rawProgress)))
    : status === 'Completed'
    ? 100
    : 10;

  const summary =
    typeof body.summary === 'string' ? body.summary.trim().slice(0, 320) : '';

  const media = sanitizeProjectMedia(body.media, body.photo_data_url, 4);
  const photo_data_url =
    media.find((m) => m.type === 'image')?.url ??
    (isValidProjectImageUrl(body.photo_data_url) ? body.photo_data_url : null);
  const timeline = parseTimeline(body.timeline);

  const lat = parseCoordinate(body.lat, -90, 90);
  const lng = parseCoordinate(body.lng, -180, 180);

  const created = sharedStore.createProject({
    title,
    lga,
    sector,
    agency,
    status,
    progress,
    summary,
    photo_data_url,
    media: media.length > 0 ? media : undefined,
    timeline,
    lat,
    lng,
  });

  res.status(201).json({
    project: created,
    state: sharedStore.getState(),
  });
});

// Agency updates an existing project's progress, status, media, timeline, or location pin
app.patch('/api/projects/:id', (req, res) => {
  const projectId = req.params.id;
  const body = (req.body || {}) as Record<string, unknown>;

  let status: ProjectStatus | undefined;
  if (body.status !== undefined) {
    if (
      typeof body.status !== 'string' ||
      !(VALID_PROJECT_STATUSES as readonly string[]).includes(body.status)
    ) {
      res.status(400).json({ error: 'Invalid project status value.' });
      return;
    }
    status = body.status as ProjectStatus;
  }

  let progress: number | undefined;
  if (body.progress !== undefined) {
    const parsed = Number(body.progress);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 100) {
      res.status(400).json({ error: 'Progress must be a number between 0 and 100.' });
      return;
    }
    progress = Math.round(parsed);
  }

  let photo_data_url: string | null | undefined;
  if (body.photo_data_url !== undefined) {
    if (body.photo_data_url === null || body.photo_data_url === '') {
      photo_data_url = null;
    } else if (isValidProjectImageUrl(body.photo_data_url)) {
      photo_data_url = body.photo_data_url;
    } else {
      res.status(400).json({ error: 'Invalid project photo format.' });
      return;
    }
  }

  const media =
    body.media !== undefined ? sanitizeProjectMedia(body.media, undefined, 4) : undefined;
  const timeline =
    body.timeline !== undefined ? parseTimeline(body.timeline) : undefined;

  const lat =
    body.lat !== undefined ? parseCoordinate(body.lat, -90, 90) ?? undefined : undefined;
  const lng =
    body.lng !== undefined ? parseCoordinate(body.lng, -180, 180) ?? undefined : undefined;

  const updated = sharedStore.updateProject(projectId, {
    status,
    progress,
    photo_data_url,
    media,
    timeline,
    lat,
    lng,
    summary:
      typeof body.summary === 'string'
        ? body.summary.trim().slice(0, 320)
        : undefined,
  });

  if (!updated) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }

  res.json({
    project: updated,
    state: sharedStore.getState(),
  });
});

// Agency deletes a public project
app.delete('/api/projects/:id', (req, res) => {
  const projectId = req.params.id;
  const deleted = sharedStore.deleteProject(projectId);
  if (!deleted) {
    res.status(404).json({ error: 'Project not found.' });
    return;
  }
  res.json({
    deletedId: projectId.trim().toUpperCase(),
    state: sharedStore.getState(),
  });
});

async function startServer() {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`KwaraTrack server listening on http://0.0.0.0:${PORT}`);
    setTimeout(() => {
      warmEnglishGuideCache();
    }, 1500);
  });
}

startServer().catch((err) => {
  console.error('Failed to start KwaraTrack server:', err);
  process.exit(1);
});
