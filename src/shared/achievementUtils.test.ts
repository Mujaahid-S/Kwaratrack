import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildAchievementCardSpeech,
  buildAchievementFromResolvedReport,
  buildLedgerSummarySpeech,
  filterAchievements,
} from './achievementUtils.ts';
import { SEED_ACHIEVEMENTS } from './kwaraData.ts';
import type { CivicReport } from './types.ts';

test('filterAchievements filters accurately by Year, Month, and LGA and sorts newest first', () => {
  const all = filterAchievements(SEED_ACHIEVEMENTS, {
    scope: 'all',
    selectedLga: 'Ilorin South',
    year: 'All',
    month: 'All',
  });
  assert.equal(all.length, 6);
  assert.equal(all[0].id, 'ACH-2026-01');
  assert.equal(all[5].id, 'ACH-2024-02');

  const only2025 = filterAchievements(SEED_ACHIEVEMENTS, {
    scope: 'all',
    selectedLga: 'Ilorin South',
    year: 2025,
    month: 'All',
  });
  assert.equal(only2025.length, 2);
  assert.deepEqual(
    only2025.map((a) => a.month),
    ['Oct', 'Jul']
  );

  const oct2025 = filterAchievements(SEED_ACHIEVEMENTS, {
    scope: 'all',
    selectedLga: 'Ilorin South',
    year: 2025,
    month: 'Oct',
  });
  assert.equal(oct2025.length, 1);
  assert.equal(oct2025[0].lga, 'Ilorin West');

  const onlyOffa = filterAchievements(SEED_ACHIEVEMENTS, {
    scope: 'lga',
    selectedLga: 'Offa',
    year: 'All',
    month: 'All',
  });
  assert.equal(onlyOffa.length, 1);
  assert.equal(onlyOffa[0].title, 'Offa General Hospital Solar Upgrade');
});

test('buildAchievementFromResolvedReport promotes a report under current Year & Month with verifications and photo', () => {
  const report: CivicReport = {
    id: 'KWT-101',
    lga: 'Ilorin South',
    agency: 'Ministry of Works & Transport',
    status: 'Resolved',
    confirmations: 14,
    linked_project_id: 'PRJ-01',
    classification: 'Heated (De-escalated)',
    urgency: 'High',
    detected_language: 'Pidgin',
    transcript: 'Drainage don block for Tanke.',
    formal_summary: 'Blocked stormwater culvert along Tanke-Oke Odo road cleared.',
    citizen_reply: 'Thank you.',
    reporter: 'Anonymous',
    photo_verification: 'Matched',
    photo_data_url: 'data:image/jpeg;base64,/9j/4AAQ',
    official_reply: 'Culvert fully desilted and stormwater flow restored.',
    created_at: '2026-12-17T08:30:00.000Z',
    updated_at: '2026-12-18T12:00:00.000Z',
  };

  const entry = buildAchievementFromResolvedReport(
    report,
    new Date('2026-12-18T14:00:00.000Z')
  );
  assert.equal(entry.id, 'ACH-KWT-101');
  assert.equal(entry.year, 2026);
  assert.equal(entry.month, 'Dec');
  assert.equal(entry.completed_date, '2026-12-18');
  assert.equal(entry.citizen_verifications, 14);
  assert.equal(entry.sector, 'Works');
  assert.equal(entry.impact_note, 'Culvert fully desilted and stormwater flow restored.');
  assert.equal(entry.photo_data_url, 'data:image/jpeg;base64,/9j/4AAQ');
});

test('buildLedgerSummarySpeech and buildAchievementCardSpeech format clean TTS scripts', () => {
  const summary = buildLedgerSummarySpeech(SEED_ACHIEVEMENTS, {
    scope: 'all',
    selectedLga: 'Ilorin South',
    year: 'All',
    month: 'All',
  });
  assert.match(summary, /6 verified deliveries across Kwara State/i);
  assert.match(summary, /Offa General Hospital Solar Upgrade/);

  const cardText = buildAchievementCardSpeech(SEED_ACHIEVEMENTS[0]);
  assert.match(cardText, /Offa General Hospital Solar Upgrade/);
  assert.match(cardText, /Dec 2026/);
  assert.match(cardText, /42 citizens/);
});
