import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { DEFAULT_LGA, isKwaraLga } from './src/shared/kwaraData.ts';
import { isValidPhotoDataUrl } from './src/shared/triageUtils.ts';
import type { KwaraLga, ReportStatus } from './src/shared/types.ts';
import {
  GeminiTriageError,
  analyzeCitizenSubmission,
  synthesizeCitizenSpeech,
  verifyReportPhoto,
} from './server/gemini.ts';
import { sharedStore } from './server/store.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const VALID_STATUSES: readonly ReportStatus[] = [
  'Submitted',
  'Verified',
  'In Progress',
  'Resolved',
];

const app = express();
app.use(express.json({ limit: '15mb' }));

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

// Multimodal AI triage proxy via Gemini (@google/genai)
app.post('/api/analyze', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const rawText = typeof body.text === 'string' ? body.text.trim().slice(0, 1500) : '';
    const rawAudio =
      typeof body.audioBase64Wav === 'string' && body.audioBase64Wav.length <= 8_000_000
        ? body.audioBase64Wav.trim()
        : '';
    const rawPhoto = isValidPhotoDataUrl(body.photoDataUrl)
      ? body.photoDataUrl
      : null;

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

    const stateSnapshot = sharedStore.getState();
    const linkedProject = linkedProjectId
      ? stateSnapshot.projects.find((p) => p.id === linkedProjectId)
      : null;

    const triage = await analyzeCitizenSubmission({
      text: rawText || undefined,
      audioBase64Wav: rawAudio || undefined,
      photoDataUrl: rawPhoto,
      detectedLga: lga,
      linkedProjectTitle: linkedProject
        ? `${linkedProject.id}: ${linkedProject.title} (${linkedProject.lga})`
        : null,
      activeReports: stateSnapshot.reports,
    });

    const outcome = sharedStore.applyTriageResult(triage, {
      photoDataUrl: rawPhoto,
      linkedProjectId,
      reporterName,
      deviceId,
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

// Verify and attach a live stamped evidence photo to an existing report
app.post('/api/verify-photo', async (req, res) => {
  try {
    const body = req.body as Record<string, unknown>;
    const reportId =
      typeof body.reportId === 'string' ? body.reportId.trim().toUpperCase() : '';
    const photoDataUrl = isValidPhotoDataUrl(body.photoDataUrl)
      ? body.photoDataUrl
      : null;

    if (!reportId || !photoDataUrl) {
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

    const verification = await verifyReportPhoto({ report, photoDataUrl });
    const updated = sharedStore.attachVerifiedPhoto(
      report.id,
      photoDataUrl,
      verification.photo_verification
    );

    if (!updated) {
      res.status(404).json({ error: 'Report not found.', retryable: false });
      return;
    }

    res.json({
      photo_verification: verification.photo_verification,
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

// Natural voice playback via Gemini 3.8 Flash TTS
app.post('/api/tts', async (req, res) => {
  try {
    const body = (req.body || {}) as Record<string, unknown>;
    const text =
      typeof body.text === 'string' ? body.text.trim().slice(0, 800) : '';

    if (!text) {
      res.status(400).json({ error: 'Text is required for speech playback.' });
      return;
    }

    const result = await synthesizeCitizenSpeech(text);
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

// Toggle "Me Too" confirmation count (+1 / -1) with per-deviceId anti-abuse guard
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

  res.json({
    report: outcome.report,
    already_confirmed: outcome.already_confirmed,
    state: sharedStore.getState(),
  });
});

// Agency status & official reply update
app.patch('/api/reports/:id', (req, res) => {
  const reportId = req.params.id;
  const body = (req.body || {}) as Record<string, unknown>;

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
  });
}

startServer().catch((err) => {
  console.error('Failed to start KwaraTrack server:', err);
  process.exit(1);
});
