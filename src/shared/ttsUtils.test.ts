import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ENGLISH_GUIDE_SCRIPT,
  GUIDE_LANGUAGES,
  buildMyReportCardSpeech,
  buildPulseCardSpeech,
  buildResultCardSpeech,
  ensurePlayableGeminiAudio,
  resolveNaijaLingoVoice,
  shouldUsePreloadedGuideAudio,
} from './ttsUtils.ts';
import type { AnalyzeResponsePayload, CivicReport } from './types.ts';
import {
  NAIJALINGO_WARMUP_THROTTLE_MS,
  extractNaijaLingoAudio,
  shouldTriggerNaijaLingoWarmup,
} from '../../server/tts.ts';
import {
  MIN_MEDIARECORDER_BYTES,
  MIN_RECORDING_MS,
  analyzePcmSpeechEnergy,
  hasMeaningfulAudioBlob,
  hasUsablePcmSamples,
  normalizeRecordedMimeType,
} from '../utils/audioRecorder.ts';
import {
  isSilentWavBase64,
  parseAndNormalizeTriageJson,
} from './triageUtils.ts';
import { encodeChunksTo16kMonoWavBase64 } from '../utils/wavEncoder.ts';
import { CivicStore } from '../../server/store.ts';

const SAMPLE_REPORT: CivicReport = {
  id: 'KWT-105',
  lga: 'Ilorin South',
  agency: 'Ministry of Energy (Power / IBEDC Liaison)',
  status: 'Submitted',
  confirmations: 1,
  linked_project_id: null,
  classification: 'Constructive',
  urgency: 'High',
  detected_language: 'Pidgin',
  transcript: 'No light for Tanke Junction since Monday.',
  formal_summary: 'Extended power outage reported at Tanke Junction since Monday.',
  citizen_reply: 'STALE INITIAL REPLY THAT SHOULD NOT BE READ ON MY REPORTS',
  reporter: 'Anonymous',
  photo_verification: 'No Photo',
  photo_data_url: null,
  official_reply: null,
  createdByDeviceId: 'dev_creator_1',
  created_at: '2026-12-18T10:00:00.000Z',
  updated_at: '2026-12-18T10:00:00.000Z',
};

test('resolveNaijaLingoVoice maps Pidgin, Yoruba, and Hausa to 9jaLingo voices and returns null for English', () => {
  assert.deepEqual(resolveNaijaLingoVoice('pcm'), {
    lang: 'pcm',
    voice: 'ada_pcm',
  });
  assert.deepEqual(resolveNaijaLingoVoice('Pidgin / Yoruba Mix'), {
    lang: 'pcm',
    voice: 'ada_pcm',
  });
  assert.deepEqual(resolveNaijaLingoVoice('Yorùbá'), {
    lang: 'yo',
    voice: 'adeola_yo',
  });
  assert.deepEqual(resolveNaijaLingoVoice('yo'), {
    lang: 'yo',
    voice: 'adeola_yo',
  });
  assert.deepEqual(resolveNaijaLingoVoice('Hausa'), {
    lang: 'ha',
    voice: 'aisha_ha',
  });
  assert.deepEqual(resolveNaijaLingoVoice('ha'), {
    lang: 'ha',
    voice: 'aisha_ha',
  });
  assert.equal(resolveNaijaLingoVoice('English'), null);
  assert.equal(resolveNaijaLingoVoice('en'), null);
  assert.equal(resolveNaijaLingoVoice(null), null);
});

test('GUIDE_LANGUAGES defines all 4 guide languages and enforces strict Gemini TTS for English vs preloaded audio for yo/ha/pcm', () => {
  assert.equal(GUIDE_LANGUAGES.length, 4);
  assert.deepEqual(
    GUIDE_LANGUAGES.map((g) => g.code),
    ['en', 'yo', 'ha', 'pcm']
  );
  assert.equal(ENGLISH_GUIDE_SCRIPT, GUIDE_LANGUAGES[0].fallbackScript);
  assert.equal(shouldUsePreloadedGuideAudio('en'), false);
  assert.equal(shouldUsePreloadedGuideAudio('yo'), true);
  assert.equal(shouldUsePreloadedGuideAudio('ha'), true);
  assert.equal(shouldUsePreloadedGuideAudio('pcm'), true);
  for (const guide of GUIDE_LANGUAGES) {
    assert.equal(guide.audioPaths[0], `/audio/guide-${guide.code}.mp3`);
    assert.equal(guide.audioPaths[1], `/audio/guide-${guide.code}.wav`);
    assert.ok(guide.fallbackScript.length > 40);
  }
});

test('buildMyReportCardSpeech reads ONLY visually displayed My Reports text without stale reply or specific MDA', () => {
  const withoutNote = buildMyReportCardSpeech(SAMPLE_REPORT);
  assert.equal(
    withoutNote,
    'Report KWT-105, status Submitted. Extended power outage reported at Tanke Junction since Monday. Official note: Awaiting official agency comment.'
  );
  assert.ok(!withoutNote.includes('STALE INITIAL REPLY'));
  assert.ok(!withoutNote.includes('Ministry of Energy'));

  const withNote = buildMyReportCardSpeech({
    ...SAMPLE_REPORT,
    status: 'In Progress',
    official_reply: 'Inspection scheduled for Tanke feeder line.',
  });
  assert.equal(
    withNote,
    'Report KWT-105, status In Progress. Extended power outage reported at Tanke Junction since Monday. Official note: Inspection scheduled for Tanke feeder line.'
  );
});

test('buildPulseCardSpeech reads ONLY displayed summary and optional agency update', () => {
  const withoutUpdate = buildPulseCardSpeech(SAMPLE_REPORT);
  assert.equal(
    withoutUpdate,
    'Extended power outage reported at Tanke Junction since Monday.'
  );
  assert.ok(!withoutUpdate.includes('STALE INITIAL REPLY'));
  assert.ok(!withoutUpdate.includes('Ministry of Energy'));

  const withUpdate = buildPulseCardSpeech({
    ...SAMPLE_REPORT,
    official_reply: 'Crew notified and reviewing transformer fault',
  });
  assert.equal(
    withUpdate,
    'Extended power outage reported at Tanke Junction since Monday. Crew notified and reviewing transformer fault.'
  );
});

test('buildResultCardSpeech includes edited summary when citizen edits inline', () => {
  const mockResult = {
    triage: {
      citizen_reply:
        'We don record your report and route am to the relevant agency.',
    },
    report: SAMPLE_REPORT,
    flagged: null,
    boostedExisting: false,
    state: {} as AnalyzeResponsePayload['state'],
  } as AnalyzeResponsePayload;

  assert.equal(
    buildResultCardSpeech(mockResult, null),
    'We don record your report and route am to the relevant agency.'
  );
  assert.equal(
    buildResultCardSpeech(
      mockResult,
      'Transformer outage at Tanke Junction affecting nearby shops.'
    ),
    'Transformer outage at Tanke Junction affecting nearby shops. We don record your report and route am to the relevant agency.'
  );
});

test('shouldTriggerNaijaLingoWarmup enforces 3-minute throttle between warmup pings', () => {
  const t0 = 1_700_000_000_000;
  assert.equal(NAIJALINGO_WARMUP_THROTTLE_MS, 180_000);
  assert.equal(shouldTriggerNaijaLingoWarmup(0, t0), true);
  assert.equal(shouldTriggerNaijaLingoWarmup(t0, t0 + 60_000), false);
  assert.equal(shouldTriggerNaijaLingoWarmup(t0, t0 + 179_999), false);
  assert.equal(shouldTriggerNaijaLingoWarmup(t0, t0 + 180_000), true);
});

test('buildPulseCardSpeech and buildMyReportCardSpeech honor localized plain-language summaryOverride', () => {
  assert.equal(
    buildPulseCardSpeech(SAMPLE_REPORT, 'There is no electricity at Tanke Junction since Monday.'),
    'There is no electricity at Tanke Junction since Monday.'
  );
  assert.equal(
    buildMyReportCardSpeech(SAMPLE_REPORT, 'There is no electricity at Tanke Junction since Monday.'),
    'Report KWT-105, status Submitted. There is no electricity at Tanke Junction since Monday. Official note: Awaiting official agency comment.'
  );
});

test('extractNaijaLingoAudio handles AudioResponse, Buffer, Uint8Array, ArrayBuffer, and base64 objects cleanly', async () => {
  const sampleBytes = Uint8Array.from([82, 73, 70, 70, 1, 2, 3, 4]);
  const expectedBase64 = Buffer.from(sampleBytes).toString('base64');

  const fromAudioResponse = await extractNaijaLingoAudio({
    content: sampleBytes,
    mediaType: 'audio/wav',
  });
  assert.equal(fromAudioResponse.audioBase64, expectedBase64);
  assert.equal(fromAudioResponse.mimeType, 'audio/wav');

  const fromBuffer = await extractNaijaLingoAudio(Buffer.from(sampleBytes));
  assert.equal(fromBuffer.audioBase64, expectedBase64);

  const fromArrayBuffer = await extractNaijaLingoAudio(sampleBytes.buffer);
  assert.equal(fromArrayBuffer.audioBase64, expectedBase64);

  const fromBase64Obj = await extractNaijaLingoAudio({
    audioBase64: `data:audio/mpeg;base64,${expectedBase64}`,
    mimeType: 'audio/mpeg',
  });
  assert.equal(fromBase64Obj.audioBase64, expectedBase64);
  assert.equal(fromBase64Obj.mimeType, 'audio/mpeg');
});

test('audioRecorder helpers enforce 0.8s min duration, PCM peak/RMS energy guard, and meaningful MediaRecorder blob size', () => {
  assert.equal(MIN_RECORDING_MS, 800);
  assert.equal(hasUsablePcmSamples([]), false);
  assert.equal(hasUsablePcmSamples([new Float32Array(256)]), false);

  // Faint background hiss (below 0.01 peak and 0.002 RMS) must be rejected as silent
  const faintNoise = new Float32Array(1024);
  faintNoise.fill(0.001);
  assert.equal(analyzePcmSpeechEnergy([faintNoise]).hasAudibleSpeech, false);
  assert.equal(hasUsablePcmSamples([faintNoise]), false);

  // Clear audible speech above threshold passes
  const audible = new Float32Array(256);
  audible[32] = 0.25;
  assert.equal(hasUsablePcmSamples([audible]), true);

  assert.equal(hasMeaningfulAudioBlob(0), false);
  assert.equal(hasMeaningfulAudioBlob(MIN_MEDIARECORDER_BYTES - 1), false);
  assert.equal(hasMeaningfulAudioBlob(MIN_MEDIARECORDER_BYTES), true);

  assert.equal(normalizeRecordedMimeType('audio/webm;codecs=opus'), 'audio/webm');
  assert.equal(normalizeRecordedMimeType('audio/mp4'), 'audio/mp4');
  assert.equal(normalizeRecordedMimeType('video/webm'), 'audio/webm');
  assert.equal(normalizeRecordedMimeType(''), 'audio/webm');
});

test('isSilentWavBase64 and NO_SPEECH guard prevent fake reports, confirmation boosts, and flagged logs', () => {
  const silentPcm = new Float32Array(16000); // 1 second of 16kHz silence
  const silentWav = encodeChunksTo16kMonoWavBase64([silentPcm], 16000);
  assert.equal(isSilentWavBase64(silentWav), true);

  const audiblePcm = new Float32Array(16000);
  for (let i = 0; i < audiblePcm.length; i += 1) {
    audiblePcm[i] = 0.25 * Math.sin((2 * Math.PI * 440 * i) / 16000);
  }
  const audibleWav = encodeChunksTo16kMonoWavBase64([audiblePcm], 16000);
  assert.equal(isSilentWavBase64(audibleWav), false);

  const normalized = parseAndNormalizeTriageJson(
    JSON.stringify({
      intent: 'NO_SPEECH',
      classification: 'Constructive',
      detected_lga: 'Ilorin South',
      detected_language: 'English',
      transcript: '',
      formal_summary: '',
      matched_existing_issue_id: 'KWT-101',
      citizen_reply: '',
    }),
    { fallbackLga: 'Ilorin South', hasPhoto: false }
  );
  assert.equal(normalized.intent, 'NO_SPEECH');
  assert.equal(normalized.matched_existing_issue_id, null);
  assert.equal(normalized.transcript, '');

  const store = new CivicStore();
  const before = store.getState();
  const outcome = store.applyTriageResult(normalized, { deviceId: 'qa-silent-1' });
  const after = store.getState();
  assert.equal(outcome.report, null);
  assert.equal(outcome.flagged, null);
  assert.equal(outcome.boostedExisting, false);
  assert.equal(after.reports.length, before.reports.length);
  assert.equal(after.flaggedLogs.length, before.flaggedLogs.length);
  assert.equal(
    after.reports.find((r) => r.id === 'KWT-101')?.confirmations,
    before.reports.find((r) => r.id === 'KWT-101')?.confirmations
  );
});

test('ENGLISH_GUIDE_SCRIPT reflects updated Reports, 3 live photos, map pin, and black Listen button', () => {
  assert.match(ENGLISH_GUIDE_SCRIPT, /three live camera photos/i);
  assert.match(ENGLISH_GUIDE_SCRIPT, /map/i);
  assert.match(ENGLISH_GUIDE_SCRIPT, /tap the black Listen button/i);
  assert.match(ENGLISH_GUIDE_SCRIPT, /four languages/i);
  assert.match(ENGLISH_GUIDE_SCRIPT, /Reports in your area/i);
});

test('ensurePlayableGeminiAudio wraps raw audio/L16 PCM into valid RIFF WAV header', () => {
  const rawPcm = Buffer.alloc(1600, 1);
  const res = ensurePlayableGeminiAudio(
    rawPcm.toString('base64'),
    'audio/L16;codec=pcm;rate=24000'
  );
  assert.equal(res.mimeType, 'audio/wav');
  const wav = Buffer.from(res.audioBase64, 'base64');
  assert.equal(wav.subarray(0, 4).toString('ascii'), 'RIFF');
  assert.equal(wav.subarray(8, 12).toString('ascii'), 'WAVE');
  assert.equal(wav.readUInt32LE(24), 24000);
  assert.equal(wav.length, 44 + rawPcm.length);

  // Already WAV stays untouched
  const passthrough = ensurePlayableGeminiAudio(res.audioBase64, 'audio/wav');
  assert.equal(passthrough.mimeType, 'audio/wav');
  assert.equal(passthrough.audioBase64, res.audioBase64);
});



