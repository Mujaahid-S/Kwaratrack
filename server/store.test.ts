import assert from 'node:assert/strict';
import test from 'node:test';
import { CivicStore } from './store.ts';
import type { TriageResult } from '../src/shared/types.ts';

test('CivicStore initializes with 4 active reports, 1 flagged log, 8 projects, 6 seeded achievements, and zero personal names', () => {
  const store = new CivicStore();
  const state = store.getState();

  assert.equal(state.reports.length, 4);
  assert.equal(state.flaggedLogs.length, 1);
  assert.equal(state.projects.length, 8);
  assert.equal(state.achievements.length, 6);
  assert.equal(state.achievements[0].id, 'ACH-2026-01');
  assert.equal(state.achievements[0].citizen_verifications, 42);
  assert.equal(state.reports[0].id, 'KWT-101');
  assert.equal(state.reports[0].confirmations, 14);
  assert.equal(state.flaggedLogs[0].id, 'KWT-F01');
  for (const report of state.reports) {
    assert.ok(
      report.reporter === 'Anonymous' || report.reporter === 'Community Resident',
      `Unexpected personal name: ${report.reporter}`
    );
  }
  assert.deepEqual(state.moodCounts, {
    constructive: 3,
    heated_deescalated: 1,
    unconstructive_flagged: 1,
  });
});

test('CivicStore blocks duplicate confirmations per deviceId, promotes Resolved reports, and resets cleanly', () => {
  const store = new CivicStore();

  const firstBoost = store.confirmReport('KWT-104', 'add', 'dev_abc123');
  assert.equal(firstBoost?.report.confirmations, 5);
  assert.equal(firstBoost?.already_confirmed, false);

  // Same deviceId attempting duplicate confirm is blocked
  const dupBoost = store.confirmReport('KWT-104', 'add', 'dev_abc123');
  assert.equal(dupBoost?.report.confirmations, 5);
  assert.equal(dupBoost?.already_confirmed, true);

  // Removing confirmation from the same device works cleanly
  const unboosted = store.confirmReport('KWT-104', 'remove', 'dev_abc123');
  assert.equal(unboosted?.report.confirmations, 4);
  assert.equal(unboosted?.already_confirmed, false);

  const patched = store.updateReport('KWT-104', {
    status: 'Resolved',
    official_reply: 'Traffic controller unit replaced at Owode Market.',
  });
  assert.equal(patched?.status, 'Resolved');
  assert.equal(
    patched?.official_reply,
    'Traffic controller unit replaced at Owode Market.'
  );

  const stateAfterResolve = store.getState();
  assert.equal(stateAfterResolve.achievements.length, 7);
  const promoted = stateAfterResolve.achievements.find(
    (a) => a.source_report_id === 'KWT-104'
  );
  assert.ok(promoted);
  assert.equal(promoted.lga, 'Offa');
  assert.equal(promoted.agency, 'KWARTMA (Traffic)');
  assert.equal(promoted.citizen_verifications, 4);
  assert.equal(
    promoted.impact_note,
    'Traffic controller unit replaced at Owode Market.'
  );

  // Reopening a report removes its promoted ledger entry cleanly
  store.updateReport('KWT-104', { status: 'In Progress' });
  assert.equal(store.getState().achievements.length, 6);

  // Resolving again with photo proof promotes with photo_data_url
  store.attachVerifiedPhoto(
    'KWT-104',
    'data:image/jpeg;base64,/9j/4AAQ',
    'Matched'
  );
  store.updateReport('KWT-104', { status: 'Resolved' });
  const promotedWithPhoto = store
    .getState()
    .achievements.find((a) => a.source_report_id === 'KWT-104');
  assert.equal(
    promotedWithPhoto?.photo_data_url,
    'data:image/jpeg;base64,/9j/4AAQ'
  );

  const resetState = store.reset();
  const afterReset = resetState.reports.find((r) => r.id === 'KWT-104');
  assert.equal(afterReset?.status, 'Submitted');
  assert.equal(afterReset?.official_reply, null);
  assert.equal(resetState.achievements.length, 6);
});

test('CivicStore handles CIVIC_QUESTION, UNCONSTRUCTIVE, device-locked deduplication boost, and new REPORT_ISSUE', () => {
  const store = new CivicStore();

  // 1. CIVIC_QUESTION -> neither active report nor flagged log
  const qTriage: TriageResult = {
    classification: 'Constructive',
    intent: 'CIVIC_QUESTION',
    detected_lga: 'Ilorin South',
    detected_language: 'English',
    transcript: 'Which permit do I need for a tailoring shop?',
    formal_summary: 'Citizen asking about tailoring shop business permit.',
    photo_verification: 'No Photo',
    urgency: 'Low',
    assigned_agency: 'KW-IRS (Revenue)',
    matched_existing_issue_id: null,
    citizen_reply: 'Register with KW-IRS and your LGA trade office for a small business permit.',
  };
  const qOut = store.applyTriageResult(qTriage, { deviceId: 'dev_test_01' });
  assert.equal(qOut.report, null);
  assert.equal(qOut.flagged, null);
  assert.equal(store.getState().reports.length, 4);

  // 2. UNCONSTRUCTIVE -> logged quietly in flaggedLogs only
  const uTriage: TriageResult = {
    classification: 'Unconstructive',
    intent: 'UNCONSTRUCTIVE',
    detected_lga: 'Ilorin South',
    detected_language: 'Pidgin',
    transcript: 'All of una na nonsense!',
    formal_summary: 'Non-actionable abuse.',
    photo_verification: 'No Photo',
    urgency: 'Low',
    assigned_agency: 'Kwara House of Assembly Info Desk',
    matched_existing_issue_id: null,
    citizen_reply: 'Please share a specific location or civic issue so we can assist.',
  };
  const uOut = store.applyTriageResult(uTriage, { deviceId: 'dev_test_01' });
  assert.equal(uOut.report, null);
  assert.equal(uOut.flagged?.id, 'KWT-F02');
  assert.equal(store.getState().flaggedLogs.length, 2);
  assert.equal(store.getState().reports.length, 4);

  // 3. Matched existing issue in same LGA -> boosts KWT-101 once per deviceId, blocks duplicate boost
  const boostTriage: TriageResult = {
    classification: 'Heated (De-escalated)',
    intent: 'REPORT_ISSUE',
    detected_lga: 'Ilorin South',
    detected_language: 'Pidgin / Yoruba Mix',
    transcript: 'Drainage don block for Tanke junction!',
    formal_summary: 'Blocked culvert at Tanke junction.',
    photo_verification: 'No Photo',
    urgency: 'High',
    assigned_agency: 'Ministry of Works & Transport',
    matched_existing_issue_id: 'KWT-101',
    citizen_reply: 'We have boosted the existing Tanke culvert report.',
  };
  const boostOut = store.applyTriageResult(boostTriage, { deviceId: 'dev_test_01' });
  assert.equal(boostOut.boostedExisting, true);
  assert.equal(boostOut.already_confirmed, false);
  assert.equal(boostOut.report?.id, 'KWT-101');
  assert.equal(boostOut.report?.confirmations, 15);

  const dupSubmitOut = store.applyTriageResult(boostTriage, {
    deviceId: 'dev_test_01',
  });
  assert.equal(dupSubmitOut.boostedExisting, false);
  assert.equal(dupSubmitOut.already_confirmed, true);
  assert.equal(dupSubmitOut.report?.confirmations, 15);

  // 4. New actionable issue -> creates KWT-105
  const newTriage: TriageResult = {
    classification: 'Constructive',
    intent: 'REPORT_ISSUE',
    detected_lga: 'Kaiama',
    detected_language: 'English',
    transcript: 'Three solar poles along Kaiama road are dark.',
    formal_summary: 'Three solar streetlight poles are out along Kaiama township road.',
    photo_verification: 'No Photo',
    urgency: 'Medium',
    assigned_agency: 'Ministry of Works & Transport',
    matched_existing_issue_id: null,
    citizen_reply: 'Thank you, we logged your Kaiama streetlight report.',
  };
  const newOut = store.applyTriageResult(newTriage, {
    linkedProjectId: 'PRJ-08',
    deviceId: 'dev_test_01',
  });
  assert.equal(newOut.boostedExisting, false);
  assert.equal(newOut.already_confirmed, false);
  assert.equal(newOut.report?.id, 'KWT-105');
  assert.equal(newOut.report?.linked_project_id, 'PRJ-08');
  assert.equal(store.getState().reports.length, 5);
});
