import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DEFAULT_LGA,
  KWARA_LGAS,
  KWARA_MDAS,
  SEED_PROJECTS,
  detectNearestKwaraArea,
  detectNearestKwaraLga,
  formatLgaWithArea,
  resolveKwaraLgaFromText,
} from './kwaraData.ts';
import {
  applyLocationSelectionToPayload,
  applyNigerianSemanticAgencyRule,
  getReportSummaryForLanguage,
  isReportCommunityVerified,
  isValidPhotoDataUrl,
  isValidProjectImageUrl,
  parseAndNormalizeTriageJson,
  sanitizeReportPhotoUrls,
  shouldPromptLocationConfirm,
  sortAgencyReports,
  stripMarkdownJsonFences,
} from './triageUtils.ts';
import {
  downsampleBuffer,
  encodeChunksTo16kMonoWavBase64,
  encodePcmToWav,
} from '../utils/wavEncoder.ts';
import {
  buildEvidenceStampLines,
  buildEvidenceStampText,
} from '../utils/cameraStamp.ts';

test('Kwara constants contain all 16 LGAs, 10 MDAs (including Energy), and 8 pre-seeded projects with timelines', () => {
  assert.equal(KWARA_LGAS.length, 16);
  assert.equal(KWARA_MDAS.length, 10);
  assert.ok(KWARA_MDAS.includes('Ministry of Energy (Power / IBEDC Liaison)'));
  assert.equal(SEED_PROJECTS.length, 8);
  for (const project of SEED_PROJECTS) {
    assert.ok(project.timeline?.started);
    assert.ok(project.timeline?.current_stage);
    assert.ok(project.timeline?.target);
    assert.ok(
      typeof project.photo_data_url === 'string' &&
        project.photo_data_url.startsWith(
          'https://upload.wikimedia.org/wikipedia/commons/'
        ),
      `Expected Wikimedia Commons photo for ${project.id}`
    );
    assert.equal(isValidProjectImageUrl(project.photo_data_url), true);
  }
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

test('detectNearestKwaraArea and formatLgaWithArea produce crisp LGA (Nearest Area) labels', () => {
  const tankeArea = detectNearestKwaraArea(8.4799, 4.6231, 'Ilorin South');
  assert.equal(tankeArea, 'Tanke');
  assert.equal(formatLgaWithArea('Ilorin South', tankeArea), 'Ilorin South (Tanke)');
  assert.equal(
    formatLgaWithArea('Ilorin West', 'Asa Dam'),
    'Ilorin West (Asa Dam)'
  );
  // Avoid duplicate parentheses if area repeats LGA name
  assert.equal(formatLgaWithArea('Offa', 'Offa'), 'Offa');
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

test('stripMarkdownJsonFences and parseAndNormalizeTriageJson handle markdown fences, photo_reason, and all keys', () => {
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
      photo_reason: 'Photo shows standing floodwater beside a blocked concrete culvert.',
      urgency: 'High',
      assigned_agency: 'Ministry of Works & Transport',
      matched_existing_issue_id: 'KWT-101',
      citizen_reply: 'No vex, we don log Tanke drainage issue give Works Ministry.',
    }),
    '```',
  ].join('\n');

  assert.ok(stripMarkdownJsonFences(fenced).startsWith('{'));

  const withoutPhoto = parseAndNormalizeTriageJson(fenced, {
    fallbackLga: 'Offa',
    hasPhoto: false,
    activeReportIdsInLga: (lga) => (lga === 'Ilorin South' ? ['KWT-101'] : []),
  });

  assert.equal(withoutPhoto.classification, 'Heated (De-escalated)');
  assert.equal(withoutPhoto.intent, 'REPORT_ISSUE');
  assert.equal(withoutPhoto.detected_lga, 'Ilorin South');
  // Since hasPhoto is false, photo_verification is strictly normalized to "No Photo" and photo_reason to null
  assert.equal(withoutPhoto.photo_verification, 'No Photo');
  assert.equal(withoutPhoto.photo_reason, null);
  assert.equal(withoutPhoto.matched_existing_issue_id, 'KWT-101');
  assert.equal(withoutPhoto.assigned_agency, 'Ministry of Works & Transport');

  const withPhoto = parseAndNormalizeTriageJson(fenced, {
    fallbackLga: 'Offa',
    hasPhoto: true,
    activeReportIdsInLga: () => [],
  });
  assert.equal(withPhoto.photo_verification, 'Matched');
  assert.equal(
    withPhoto.photo_reason,
    'Photo shows standing floodwater beside a blocked concrete culvert.'
  );
});

test('isValidPhotoDataUrl and sanitizeReportPhotoUrls enforce safe image URLs and cap at 3 photos', () => {
  assert.equal(isValidPhotoDataUrl('data:image/jpeg;base64,/9j/4AAQ'), true);
  assert.equal(isValidPhotoDataUrl('javascript:alert(1)'), false);
  assert.equal(isValidPhotoDataUrl('data:text/html;base64,PHNjcmlwdD4='), false);

  const sanitized = sanitizeReportPhotoUrls(
    'data:image/jpeg;base64,AAAA',
    [
      'data:image/jpeg;base64,BBBB',
      'javascript:alert(1)',
      'data:image/png;base64,CCCC',
      'data:image/webp;base64,DDDD',
    ],
    3
  );
  assert.equal(sanitized.length, 3);
  assert.ok(sanitized.every((u) => isValidPhotoDataUrl(u)));
});

test('isReportCommunityVerified requires >= 5 confirmations and strictly blocks Photo Mismatch', () => {
  assert.equal(
    isReportCommunityVerified({ confirmations: 5, photo_verification: 'Matched' }),
    true
  );
  assert.equal(
    isReportCommunityVerified({ confirmations: 8, photo_verification: 'No Photo' }),
    true
  );
  assert.equal(
    isReportCommunityVerified({ confirmations: 4, photo_verification: 'Matched' }),
    false
  );
  assert.equal(
    isReportCommunityVerified({
      confirmations: 12,
      photo_verification: 'Photo Mismatch',
    }),
    false
  );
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

test('Nigerian English & Pidgin power terms route to Ministry of Energy while explicit streetlights stay with Works', () => {
  assert.equal(
    applyNigerianSemanticAgencyRule(
      'Ministry of Works & Transport',
      'REPORT_ISSUE',
      'We never see light for Tanke since Monday, NEPA don leave us in blackout!',
      'Power outage in Tanke area since Monday.'
    ),
    'Ministry of Energy (Power / IBEDC Liaison)'
  );
  assert.equal(
    applyNigerianSemanticAgencyRule(
      'Ministry of Works & Transport',
      'REPORT_ISSUE',
      'Our IBEDC transformer spark and cut wire for Offa.',
      'Faulty transformer in Offa.'
    ),
    'Ministry of Energy (Power / IBEDC Liaison)'
  );
  assert.equal(
    applyNigerianSemanticAgencyRule(
      'Ministry of Works & Transport',
      'REPORT_ISSUE',
      'Three solar streetlights along Kaiama road are dark.',
      'Non-functional solar streetlights along Kaiama road.'
    ),
    'Ministry of Works & Transport'
  );
});

test('buildEvidenceStampLines formats 3-line Timestamp Camera stamp with LGA (Area), GPS, and WAT seconds', () => {
  const [line1, line2, line3] = buildEvidenceStampLines(
    'Ilorin South',
    8.4799,
    4.6231,
    new Date('2026-12-18T11:30:45.000Z'),
    'Tanke Junction'
  );
  assert.equal(line1, 'KwaraTrack Live Evidence · ✓ Camera Verified');
  assert.ok(
    line2.includes('Ilorin South (Tanke Junction), Kwara State · (8.4799, 4.6231)')
  );
  assert.ok(line3.includes('12:30:45 WAT'));

  const combined = buildEvidenceStampText(
    'Ilorin South',
    8.4799,
    4.6231,
    new Date('2026-12-18T11:30:45.000Z'),
    'Tanke Junction'
  );
  assert.ok(combined.includes('KwaraTrack Live Evidence · ✓ Camera Verified'));
  assert.ok(combined.includes('12:30:45 WAT'));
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

test('isValidProjectImageUrl accepts Wikimedia Commons & base64 images while rejecting unsafe URLs', () => {
  assert.equal(
    isValidProjectImageUrl(
      'https://upload.wikimedia.org/wikipedia/commons/1/15/Ningi_built_borehole.jpg'
    ),
    true
  );
  assert.equal(
    isValidProjectImageUrl('data:image/jpeg;base64,/9j/4AAQ'),
    true
  );
  assert.equal(isValidProjectImageUrl('https://evil.example.com/x.jpg'), false);
  assert.equal(isValidProjectImageUrl('javascript:alert(1)'), false);
});

test('parseAndNormalizeTriageJson and getReportSummaryForLanguage preserve original display_summary and 4-language translations', () => {
  const payload = JSON.stringify({
    classification: 'Constructive',
    intent: 'REPORT_ISSUE',
    detected_lga: 'Ilorin South',
    detected_language: 'Pidgin',
    transcript: 'Water don full Tanke road because gutter block.',
    formal_summary:
      'Blocked drainage culvert causing floodwater accumulation along Tanke road.',
    display_summary:
      'Water don full Tanke road because gutter block and water no fit pass.',
    translations: {
      en: 'Water is flooding Tanke road because the gutter is blocked.',
      yo: 'Omi ti kun oju ona Tanke nitori gota ti di.',
      ha: 'Ruwa ya cika hanyar Tanke saboda magudanar ruwa ta toshe.',
      pcm: 'Water don full Tanke road because gutter block and water no fit pass.',
    },
    photo_verification: 'No Photo',
    photo_reason: null,
    urgency: 'High',
    assigned_agency: 'Ministry of Works & Transport',
    matched_existing_issue_id: null,
    citizen_reply: 'We don upload your report and route am to the relevant agency.',
  });

  const parsed = parseAndNormalizeTriageJson(payload, {
    fallbackLga: 'Ilorin South',
    hasPhoto: false,
    activeReportIdsInLga: () => [],
  });

  assert.equal(
    parsed.display_summary,
    'Water don full Tanke road because gutter block and water no fit pass.'
  );
  assert.equal(
    parsed.translations?.yo,
    'Omi ti kun oju ona Tanke nitori gota ti di.'
  );

  const mockReport = {
    formal_summary: parsed.formal_summary,
    display_summary: parsed.display_summary,
    translations: parsed.translations,
  };
  assert.equal(
    getReportSummaryForLanguage(mockReport, 'original'),
    parsed.display_summary
  );
  assert.equal(
    getReportSummaryForLanguage(mockReport, 'en'),
    'Water is flooding Tanke road because the gutter is blocked.'
  );
  assert.equal(
    getReportSummaryForLanguage(mockReport, 'ha'),
    'Ruwa ya cika hanyar Tanke saboda magudanar ruwa ta toshe.'
  );
});

test('shouldPromptLocationConfirm prompts ONLY when zero valid live photos are attached and applyLocationSelectionToPayload binds pinned coords', () => {
  assert.equal(shouldPromptLocationConfirm(undefined), true);
  assert.equal(shouldPromptLocationConfirm(null), true);
  assert.equal(shouldPromptLocationConfirm([]), true);
  assert.equal(shouldPromptLocationConfirm(['not-a-photo']), true);
  assert.equal(
    shouldPromptLocationConfirm(['data:image/jpeg;base64,/9j/4AAQ']),
    false
  );
  assert.equal(
    shouldPromptLocationConfirm([
      'data:image/jpeg;base64,/9j/4AAQ',
      'data:image/png;base64,iVBORw0KGgo=',
    ]),
    false
  );

  const enriched = applyLocationSelectionToPayload(
    {
      text: 'Broken water pipe by Olofa Way',
      lga: 'Ilorin South',
      reporterName: 'Anonymous',
    },
    {
      lga: 'Offa',
      lat: 8.149214,
      lng: 4.718344,
      landmark: 'Olofa Way Roundabout',
      source: 'pinned',
    },
    true
  );

  assert.equal(enriched.lga, 'Offa');
  assert.equal(enriched.lat, 8.14921);
  assert.equal(enriched.lng, 4.71834);
  assert.equal(enriched.landmark, 'Olofa Way Roundabout');
  assert.equal(enriched.areaLabel, 'Olofa Way Roundabout');
  assert.equal(enriched.locationSource, 'Pinned on Map');
});


