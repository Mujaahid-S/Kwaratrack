import assert from 'node:assert/strict';
import test from 'node:test';
import {
  ENGLISH_GUIDE_SCRIPT,
  GUIDE_LANGUAGES,
  buildMyReportCardSpeech,
  buildPulseCardSpeech,
  buildResultCardSpeech,
  resolveNaijaLingoVoice,
  shouldUsePreloadedGuideAudio,
} from './ttsUtils.ts';
import type { AnalyzeResponsePayload, CivicReport } from './types.ts';
import {
  NAIJALINGO_WARMUP_THROTTLE_MS,
  shouldTriggerNaijaLingoWarmup,
} from '../../server/tts.ts';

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

