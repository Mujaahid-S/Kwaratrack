import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LGA,
  KWARA_LGAS,
  KWARA_MDAS,
  SEED_PROJECTS,
  detectNearestKwaraLga,
  resolveKwaraLgaFromText,
} from './kwaraData.ts';
import {
  isValidPhotoDataUrl,
  parseAndNormalizeTriageJson,
  sortAgencyReports,
  stripMarkdownJsonFences,
} from './triageUtils.ts';
import {
  downsampleBuffer,
  encodeChunksTo16kMonoWavBase64,
  encodePcmToWav,
} from '../utils/wavEncoder.ts';
import { buildEvidenceStampText } from '../utils/cameraStamp.ts';

test('Kwara constants contain all 16 LGAs, 9 MDAs, and 8 pre-seeded projects', () => {
  assert.equal(KWARA_LGAS.length, 16);
  assert.equal(KWARA_MDAS.length, 9);
  assert.equal(SEED_PROJECTS.length, 8);
});

test('detectNearestKwaraLga maps coordinates inside Kwara and silently defaults to Ilorin South outside Kwara', () => {
  assert.equal(detectNearestKwaraLga(8.47, 4.62), 'Ilorin South');
  assert.equal(detectNearestKwaraLga(8.15, 4.72), 'Offa');
  assert.equal(detectNearestKwaraLga(8.85, 5.41), 'Edu');
  assert.equal(detectNearestKwaraLga(9.6, 3.94), 'Kaiama');
  // Outside Kwara (Lagos & London) -> default Ilorin South
  assert.equal(detectNearestKwaraLga(6.5244, 3.3792), DEFAULT_LGA);
  assert.equal(detectNearestKwaraLga(51.5072, -0.1276), DEFAULT_LGA);
});

test('resolveKwaraLgaFromText overrides GPS when speech mentions specific Kwara towns', () => {
  assert.equal(
    resolveKwaraLgaFromText('Drainage block for Tanke junction', 'Offa'),
    'Ilorin South'
  );
  assert.equal(
    resolveKwaraLgaFromText('Pipe omi ti fo ni Lafiagi community', 'Ilorin South'),
    'Edu'
  );
  assert.equal(
    resolveKwaraLgaFromText('Road bad for Malete area', 'Ilorin South'),
    'Moro'
  );
  assert.equal(
    resolveKwaraLgaFromText('School roof in Omu-Aran', 'Ilorin South'),
    'Irepodun'
  );
  assert.equal(
    resolveKwaraLgaFromText('Skip bin full at Taiwo junction', 'Ilorin South'),
    'Ilorin West'
  );
  assert.equal(
    resolveKwaraLgaFromText('Traffic light broken in Offa', 'Ilorin South'),
    'Offa'
  );
});

test('stripMarkdownJsonFences and parseAndNormalizeTriageJson handle markdown fences and enforce all 11 keys', () => {
  const fenced = [
    '```json',
    JSON.stringify({
      classification: 'Heated (De-escalated)',
      intent: 'REPORT_ISSUE',
      detected_lga: 'Ilorin South',
      detected_language: 'Pidgin / Yoruba Mix',
      transcript: 'Useless contractor! Drainage block for Tanke junction!',
      formal_summary: 'Blocked drainage culvert at Tanke junction causing water overflow.',
      photo_verification: 'Matched',
      urgency: 'High',
      assigned_agency: 'Ministry of Works & Transport',
      matched_existing_issue_id: 'KWT-101',
      citizen_reply: 'No vex, we don log Tanke drainage issue give Works Ministry.',
    }),
    '```',
  ].join('\n');

  assert.ok(stripMarkdownJsonFences(fenced).startsWith('{'));

  const result = parseAndNormalizeTriageJson(fenced, {
    fallbackLga: 'Offa',
    hasPhoto: false,
    activeReportIdsInLga: (lga) => (lga === 'Ilorin South' ? ['KWT-101'] : []),
  });

  assert.equal(result.classification, 'Heated (De-escalated)');
  assert.equal(result.intent, 'REPORT_ISSUE');
  assert.equal(result.detected_lga, 'Ilorin South');
  // Since hasPhoto is false, photo_verification is strictly normalized to "No Photo"
  assert.equal(result.photo_verification, 'No Photo');
  assert.equal(result.matched_existing_issue_id, 'KWT-101');
  assert.equal(result.assigned_agency, 'Ministry of Works & Transport');
});

test('isValidPhotoDataUrl blocks non-image and unsafe URLs', () => {
  assert.equal(isValidPhotoDataUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(isValidPhotoDataUrl('javascript:alert(1)'), false);
  assert.equal(isValidPhotoDataUrl('data:text/html;base64,PHNjcmlwdD4='), false);
});

test('16kHz mono WAV encoder produces valid RIFF/WAVE header and base64 output', () => {
  const input = new Float32Array(4800).fill(0.25);
  const downsampled = downsampleBuffer(input, 48000, 16000);
  assert.equal(downsampled.length, 1600);

  const wavBuffer = encodePcmToWav(downsampled, 16000);
  const view = new DataView(wavBuffer);
  // RIFF header
  assert.equal(String.fromCharCode(view.getUint8(0), view.getUint8(1), view.getUint8(2), view.getUint8(3)), 'RIFF');
  assert.equal(String.fromCharCode(view.getUint8(8), view.getUint8(9), view.getUint8(10), view.getUint8(11)), 'WAVE');
  // Mono (1 channel), 16000 Hz, 16-bit
  assert.equal(view.getUint16(22, true), 1);
  assert.equal(view.getUint32(24, true), 16000);
  assert.equal(view.getUint16(34, true), 16);

  const b64 = encodeChunksTo16kMonoWavBase64([input], 48000);
  assert.ok(b64.length > 100);
});

test('buildEvidenceStampText formats LGA, GPS coordinates, WAT time, and Live Verified tag', () => {
  const stamp = buildEvidenceStampText(
    'Ilorin South',
    8.4799,
    4.6231,
    new Date('2026-12-18T11:30:00.000Z')
  );
  assert.ok(stamp.includes('Ilorin South, Kwara State (8.4799, 4.6231)'));
  assert.ok(stamp.includes('12:30 WAT'));
  assert.ok(stamp.includes('Live Verified'));
});

test('sortAgencyReports ranks higher confirmations + urgency first', () => {
  const sorted = sortAgencyReports([
    {
      id: 'KWT-A',
      lga: 'Offa',
      agency: 'KWARTMA (Traffic)',
      status: 'Submitted',
      confirmations: 4,
      linked_project_id: null,
      classification: 'Constructive',
      urgency: 'Low',
      detected_language: 'English',
      transcript: 't',
      formal_summary: 's',
      citizen_reply: 'r',
      reporter: 'Anonymous',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply: null,
      created_at: '2026-12-18T01:00:00.000Z',
      updated_at: '2026-12-18T01:00:00.000Z',
    },
    {
      id: 'KWT-B',
      lga: 'Ilorin South',
      agency: 'Ministry of Works & Transport',
      status: 'In Progress',
      confirmations: 14,
      linked_project_id: 'PRJ-01',
      classification: 'Heated (De-escalated)',
      urgency: 'High',
      detected_language: 'Pidgin',
      transcript: 't',
      formal_summary: 's',
      citizen_reply: 'r',
      reporter: 'Anonymous',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply: null,
      created_at: '2026-12-18T01:00:00.000Z',
      updated_at: '2026-12-18T01:00:00.000Z',
    },
  ]);

  assert.equal(sorted[0].id, 'KWT-B');
});
