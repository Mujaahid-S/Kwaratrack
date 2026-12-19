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

test('CivicStore creates projects with auto LGA coordinates, updates progress, and promotes Completed projects to Achievement Ledger', () => {
  const store = new CivicStore();

  const created = store.createProject({
    title: 'Baruten Rural Clinic Cold-Chain Solar',
    lga: 'Baruten',
    sector: 'Health',
    agency: 'Ministry of Health',
    status: 'Ongoing',
    progress: 40,
    summary: 'Solar battery bank for vaccine refrigeration in Kosubosu.',
    photo_data_url: 'data:image/jpeg;base64,/9j/4AAQ',
  });

  assert.equal(created.id, 'PRJ-09');
  assert.equal(created.lga, 'Baruten');
  assert.equal(created.progress, 40);
  assert.equal(created.lat, 9.18);
  assert.equal(created.lng, 3.17);
  assert.equal(store.getState().projects.length, 9);
  assert.equal(store.getState().achievements.length, 6);

  // Inline progress update keeps status Ongoing
  const progressed = store.updateProject('PRJ-09', { progress: 75 });
  assert.equal(progressed?.progress, 75);
  assert.equal(progressed?.status, 'Ongoing');
  assert.equal(store.getState().achievements.length, 6);

  // Mark Completed sets 100% and promotes immediately into Achievement Ledger
  const completed = store.updateProject('PRJ-09', { status: 'Completed' });
  assert.equal(completed?.status, 'Completed');
  assert.equal(completed?.progress, 100);

  const afterComplete = store.getState();
  assert.equal(afterComplete.achievements.length, 7);
  const ledgerItem = afterComplete.achievements.find(
    (a) => a.source_project_id === 'PRJ-09'
  );
  assert.ok(ledgerItem);
  assert.equal(ledgerItem.title, 'Baruten Rural Clinic Cold-Chain Solar');
  assert.equal(ledgerItem.lga, 'Baruten');
  assert.equal(ledgerItem.photo_data_url, 'data:image/jpeg;base64,/9j/4AAQ');

  // Updating already-completed seeded project PRJ-02 should NOT duplicate ACH-2026-01
  store.updateProject('PRJ-02', { status: 'Completed', progress: 100 });
  assert.equal(store.getState().achievements.length, 7);

  // Reset restores initial 8 projects and 6 achievements
  const resetState = store.reset();
  assert.equal(resetState.projects.length, 8);
  assert.equal(resetState.achievements.length, 6);
});

test('CivicStore blocks self-confirmations on creator deviceId and authorizes citizen inline edits by deviceId', () => {
  const store = new CivicStore();

  const newTriage: TriageResult = {
    classification: 'Constructive',
    intent: 'REPORT_ISSUE',
    detected_lga: 'Ilorin South',
    detected_language: 'Pidgin',
    transcript: 'No light for Tanke since Monday.',
    formal_summary: 'Power outage at Tanke Junction since Monday.',
    photo_verification: 'No Photo',
    urgency: 'High',
    assigned_agency: 'Ministry of Energy (Power / IBEDC Liaison)',
    matched_existing_issue_id: null,
    citizen_reply: 'Your report is uploaded and routed to the relevant agency.',
  };

  const created = store.applyTriageResult(newTriage, {
    deviceId: 'dev_owner_99',
  });
  assert.equal(created.report?.id, 'KWT-105');
  assert.equal(created.report?.confirmations, 1);
  assert.equal(created.report?.createdByDeviceId, 'dev_owner_99');

  // Creator cannot confirm their own report
  const selfConfirm = store.confirmReport('KWT-105', 'add', 'dev_owner_99');
  assert.equal(selfConfirm?.self_report, true);
  assert.equal(selfConfirm?.report.confirmations, 1);

  // Another device can confirm and remove confirmation cleanly (floor = 1)
  const otherConfirm = store.confirmReport('KWT-105', 'add', 'dev_neighbor_44');
  assert.equal(otherConfirm?.self_report, false);
  assert.equal(otherConfirm?.report.confirmations, 2);

  const otherRemove = store.confirmReport(
    'KWT-105',
    'remove',
    'dev_neighbor_44'
  );
  assert.equal(otherRemove?.self_report, false);
  assert.equal(otherRemove?.report.confirmations, 1);

  // Unauthorized device cannot edit the report
  const forbiddenEdit = store.editCitizenReport(
    'KWT-105',
    'Hijacked text',
    'dev_neighbor_44'
  );
  assert.equal(forbiddenEdit.status, 'forbidden');

  // Creator device can edit the report summary cleanly
  const allowedEdit = store.editCitizenReport(
    'KWT-105',
    'Updated power outage summary at Tanke Junction.',
    'dev_owner_99'
  );
  assert.equal(allowedEdit.status, 'ok');
  if (allowedEdit.status === 'ok') {
    assert.equal(
      allowedEdit.report.formal_summary,
      'Updated power outage summary at Tanke Junction.'
    );
  }
});

test('CivicStore enforces immutable public record (no report/flagged deletes), persists exact GPS/Map Pin metadata without photos, supports multi-photo replace, 1-per-device Confirm Progress, and project delete', () => {
  const store = new CivicStore();

  // Immutable public record: no delete methods exist for reports or flagged logs
  assert.equal('deleteReport' in store, false);
  assert.equal('deleteFlaggedLog' in store, false);

  const photoA = 'data:image/jpeg;base64,AAAA';
  const photoB = 'data:image/jpeg;base64,BBBB';
  const photoC = 'data:image/jpeg;base64,CCCC';

  const created = store.applyTriageResult(
    {
      classification: 'Constructive',
      intent: 'REPORT_ISSUE',
      detected_lga: 'Ilorin West',
      detected_language: 'English',
      transcript: 'Flooded culvert near Asa Dam road.',
      formal_summary: 'Flooded culvert near Asa Dam road.',
      photo_verification: 'Photo Mismatch',
      photo_reason: 'Photo appears to show an indoor ceiling rather than a road culvert.',
      urgency: 'High',
      assigned_agency: 'Ministry of Works & Transport',
      matched_existing_issue_id: null,
      citizen_reply: 'Your report is uploaded and tagged for review.',
    },
    {
      deviceId: 'dev_creator_77',
      photoDataUrls: [photoA, photoB],
      lat: 8.46825,
      lng: 4.53112,
      areaLabel: 'Asa Dam Junction',
      locationSource: 'Current GPS',
    }
  );

  assert.equal(created.report?.id, 'KWT-105');
  assert.deepEqual(created.report?.photo_data_urls, [photoA, photoB]);
  assert.equal(created.report?.photo_verification, 'Photo Mismatch');
  assert.equal(
    created.report?.photo_reason,
    'Photo appears to show an indoor ceiling rather than a road culvert.'
  );
  assert.equal(created.report?.lat, 8.46825);
  assert.equal(created.report?.lng, 4.53112);
  assert.equal(created.report?.area_label, 'Asa Dam Junction');
  assert.equal(created.report?.location_source, 'Current GPS');

  // No-photo report still persists exact map pin coordinates, area label, and Pinned on Map source
  const noPhotoPinned = store.applyTriageResult(
    {
      classification: 'Constructive',
      intent: 'REPORT_ISSUE',
      detected_lga: 'Offa',
      detected_language: 'Yoruba',
      transcript: 'Oju ona Olofa Way ni ihò nla.',
      formal_summary: 'Deep pothole reported along Olofa Way in Offa.',
      photo_verification: 'No Photo',
      photo_reason: null,
      urgency: 'Medium',
      assigned_agency: 'Ministry of Works & Transport',
      matched_existing_issue_id: null,
      citizen_reply: 'A ti gba iroyin yin.',
    },
    {
      deviceId: 'dev_pin_88',
      lat: 8.14921,
      lng: 4.71834,
      areaLabel: 'Olofa Way Roundabout',
      locationSource: 'Pinned on Map',
    }
  );
  assert.equal(noPhotoPinned.report?.id, 'KWT-106');
  assert.equal(noPhotoPinned.report?.photo_data_urls?.length ?? 0, 0);
  assert.equal(noPhotoPinned.report?.lat, 8.14921);
  assert.equal(noPhotoPinned.report?.lng, 4.71834);
  assert.equal(noPhotoPinned.report?.area_label, 'Olofa Way Roundabout');
  assert.equal(noPhotoPinned.report?.location_source, 'Pinned on Map');

  // Replace photo clears mismatch when AI verifies Matched
  const replaced = store.attachVerifiedPhoto(
    'KWT-105',
    [photoC],
    'Matched',
    'Photo clearly shows blocked concrete drainage along Asa Dam.',
    true
  );
  assert.deepEqual(replaced?.photo_data_urls, [photoC]);
  assert.equal(replaced?.photo_verification, 'Matched');
  assert.equal(
    replaced?.photo_reason,
    'Photo clearly shows blocked concrete drainage along Asa Dam.'
  );

  // Seeded reports and flagged logs remain intact in the permanent audit trail
  assert.ok(store.getReportById('KWT-104'));
  assert.equal(store.getState().flaggedLogs.length, 1);

  // 1-per-device Confirm Progress on project PRJ-01
  const initialCount = store.getProjectById('PRJ-01')?.progress_confirmations ?? 0;
  const firstConfirm = store.confirmProjectProgress('PRJ-01', 'add', 'dev_c1');
  assert.equal(firstConfirm?.already_confirmed, false);
  assert.equal(firstConfirm?.project.progress_confirmations, initialCount + 1);

  const dupConfirm = store.confirmProjectProgress('PRJ-01', 'add', 'dev_c1');
  assert.equal(dupConfirm?.already_confirmed, true);
  assert.equal(dupConfirm?.project.progress_confirmations, initialCount + 1);

  const undoConfirm = store.confirmProjectProgress('PRJ-01', 'remove', 'dev_c1');
  assert.equal(undoConfirm?.already_confirmed, false);
  assert.equal(undoConfirm?.project.progress_confirmations, initialCount);

  // Delete project removes it cleanly (MDA project management only)
  assert.equal(store.deleteProject('PRJ-08'), true);
  assert.equal(store.getProjectById('PRJ-08'), undefined);
});

test('CivicStore seeds original-language display_summary, 4-language translations, bidirectional project links, and caches new translations', () => {
  const store = new CivicStore();
  const state = store.getState();

  const kwt101 = state.reports.find((r) => r.id === 'KWT-101');
  assert.ok(kwt101);
  assert.equal(kwt101.linked_project_id, 'PRJ-01');
  assert.ok(kwt101.display_summary && kwt101.display_summary.includes('Tanke'));
  assert.ok(kwt101.translations?.en);
  assert.ok(kwt101.translations?.yo);
  assert.ok(kwt101.translations?.ha);
  assert.ok(kwt101.translations?.pcm);

  store.cacheReportTranslation(
    'KWT-104',
    'yo',
    'Ina oju ona ni Owode Market ko sise.'
  );
  assert.equal(
    store.getReportById('KWT-104')?.translations?.yo,
    'Ina oju ona ni Owode Market ko sise.'
  );
});

