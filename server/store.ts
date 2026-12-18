import { SEED_ACHIEVEMENTS, SEED_PROJECTS } from '../src/shared/kwaraData.ts';
import {
  buildAchievementFromResolvedReport,
  sortAchievementsNewestFirst,
} from '../src/shared/achievementUtils.ts';
import { sortAgencyReports } from '../src/shared/triageUtils.ts';
import type {
  AchievementEntry,
  AppStatePayload,
  CivicReport,
  FlaggedEntry,
  KwaraLga,
  KwaraProject,
  MoodCounts,
  PhotoVerificationStatus,
  ReportStatus,
  TriageResult,
} from '../src/shared/types.ts';

function createInitialReports(): CivicReport[] {
  return [
    {
      id: 'KWT-101',
      lga: 'Ilorin South',
      agency: 'Ministry of Works & Transport',
      status: 'In Progress',
      confirmations: 14,
      linked_project_id: 'PRJ-01',
      classification: 'Heated (De-escalated)',
      urgency: 'High',
      detected_language: 'Pidgin / Yoruba Mix',
      transcript:
        'Drainage don block scatter for Tanke-Oke Odo culvert, rainwater dey enter roadside shops since yesterday.',
      formal_summary:
        'Blocked stormwater culvert along Tanke-Oke Odo road causing runoff overflow into adjacent commercial shops.',
      citizen_reply:
        'We hear your frustration and have escalated the Tanke-Oke Odo blocked culvert to the Ministry of Works & Transport. Your tracking ID is KWT-101 and maintenance teams can now coordinate clearance.',
      reporter: 'Anonymous',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply:
        'Drainage clearance crew dispatched to Tanke-Oke Odo culvert; desilting is underway.',
      created_at: '2026-12-17T08:30:00.000Z',
      updated_at: '2026-12-18T07:15:00.000Z',
    },
    {
      id: 'KWT-102',
      lga: 'Edu',
      agency: 'Kwara Water Corporation / RUWASA',
      status: 'Verified',
      confirmations: 9,
      linked_project_id: 'PRJ-03',
      classification: 'Constructive',
      urgency: 'High',
      detected_language: 'Yoruba',
      transcript:
        'E joor, pipe omi ti fo ni Lafiagi community, omi n danu lati ana.',
      formal_summary:
        'Burst community water distribution pipe in Lafiagi causing continuous clean water leakage since yesterday.',
      citizen_reply:
        'E se pupo fun ifitonileti yi. A ti fi oro pipe omi ti o fo ni Lafiagi ranse si Kwara Water Corporation / RUWASA fun atunse kia-kia.',
      reporter: 'Community Resident',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply:
        'Field technician in Lafiagi has verified the main distribution pipe leak for valve shutoff and repair.',
      created_at: '2026-12-17T11:20:00.000Z',
      updated_at: '2026-12-18T06:40:00.000Z',
    },
    {
      id: 'KWT-103',
      lga: 'Ilorin West',
      agency: 'KWEPA (Environment)',
      status: 'Submitted',
      confirmations: 6,
      linked_project_id: 'PRJ-05',
      classification: 'Constructive',
      urgency: 'Medium',
      detected_language: 'English / Pidgin',
      transcript:
        'The skip bin at Taiwo-Unity market junction is overflowing onto the walkway and needs urgent evacuation.',
      formal_summary:
        'Overflowing municipal waste skip bin at Taiwo-Unity market junction spilling refuse onto the pedestrian lane.',
      citizen_reply:
        'Thank you for reporting the overflowing skip bin at Taiwo-Unity market. We have routed this directly to KWEPA (Environment) for evacuation scheduling.',
      reporter: 'Anonymous',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply: null,
      created_at: '2026-12-17T15:05:00.000Z',
      updated_at: '2026-12-17T15:05:00.000Z',
    },
    {
      id: 'KWT-104',
      lga: 'Offa',
      agency: 'KWARTMA (Traffic)',
      status: 'Submitted',
      confirmations: 4,
      linked_project_id: null,
      classification: 'Constructive',
      urgency: 'Medium',
      detected_language: 'English',
      transcript:
        'Traffic signal at Owode Market intersection in Offa has stopped working, causing evening congestion.',
      formal_summary:
        'Non-functional traffic signal light at Owode Market intersection in Offa causing peak-hour traffic congestion.',
      citizen_reply:
        'Thank you for flagging the broken traffic light at Owode Market, Offa. KWARTMA (Traffic) has been notified to inspect the junction and restore signal control.',
      reporter: 'Community Resident',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply: null,
      created_at: '2026-12-18T05:10:00.000Z',
      updated_at: '2026-12-18T05:10:00.000Z',
    },
  ];
}

function createInitialFlagged(): FlaggedEntry[] {
  return [
    {
      id: 'KWT-F01',
      lga: 'Ilorin South',
      classification: 'Unconstructive',
      intent: 'UNCONSTRUCTIVE',
      detected_language: 'Pidgin',
      transcript: 'Testing testing nonsense noise, everybody just talking rubbish!',
      formal_summary:
        'Non-actionable venting containing no identifiable civic infrastructure issue, location, or service inquiry.',
      reporter: 'Anonymous',
      created_at: '2026-12-17T19:45:00.000Z',
    },
  ];
}

function normalizeDeviceId(deviceId?: string | null): string | null {
  if (!deviceId || typeof deviceId !== 'string') return null;
  const cleaned = deviceId.trim().replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return cleaned.length >= 4 ? cleaned : null;
}

export class CivicStore {
  private reports: CivicReport[] = [];
  private flaggedLogs: FlaggedEntry[] = [];
  private projects: KwaraProject[] = [];
  private achievements: AchievementEntry[] = [];
  private confirmedDevicesByReport = new Map<string, Set<string>>();
  private nextReportSeq = 105;
  private nextFlaggedSeq = 2;
  private lastUpdated = new Date().toISOString();

  constructor() {
    this.reset();
  }

  reset(): AppStatePayload {
    this.reports = createInitialReports();
    this.flaggedLogs = createInitialFlagged();
    this.projects = SEED_PROJECTS.map((p) => ({ ...p }));
    this.achievements = SEED_ACHIEVEMENTS.map((a) => ({ ...a }));
    this.confirmedDevicesByReport = new Map<string, Set<string>>();
    this.nextReportSeq = 105;
    this.nextFlaggedSeq = 2;
    this.lastUpdated = new Date().toISOString();
    return this.getState();
  }

  private getConfirmedDeviceSet(reportId: string): Set<string> {
    let set = this.confirmedDevicesByReport.get(reportId);
    if (!set) {
      set = new Set<string>();
      this.confirmedDevicesByReport.set(reportId, set);
    }
    return set;
  }

  private syncResolvedAchievement(report: CivicReport): void {
    const existingIdx = this.achievements.findIndex(
      (a) => a.source_report_id === report.id
    );

    if (report.status === 'Resolved') {
      const promoted = buildAchievementFromResolvedReport(report);
      if (existingIdx >= 0) {
        // Keep original promotion completed_date while refreshing latest note/verifications/photo
        const existing = this.achievements[existingIdx];
        this.achievements[existingIdx] = {
          ...promoted,
          year: existing.year,
          month: existing.month,
          completed_date: existing.completed_date,
        };
      } else {
        this.achievements.unshift(promoted);
      }
      return;
    }

    if (existingIdx >= 0) {
      this.achievements.splice(existingIdx, 1);
    }
  }

  getMoodCounts(): MoodCounts {
    let constructive = 0;
    let heated_deescalated = 0;
    for (const report of this.reports) {
      if (report.classification === 'Heated (De-escalated)') {
        heated_deescalated += 1;
      } else {
        constructive += 1;
      }
    }
    return {
      constructive,
      heated_deescalated,
      unconstructive_flagged: this.flaggedLogs.length,
    };
  }

  getState(): AppStatePayload {
    return {
      reports: sortAgencyReports(this.reports),
      flaggedLogs: [...this.flaggedLogs].sort((a, b) =>
        b.created_at.localeCompare(a.created_at)
      ),
      projects: this.projects.map((p) => ({ ...p })),
      achievements: sortAchievementsNewestFirst(this.achievements),
      moodCounts: this.getMoodCounts(),
      lastUpdated: this.lastUpdated,
    };
  }

  getReportById(id: string): CivicReport | undefined {
    const normalized = id.trim().toUpperCase();
    return this.reports.find((r) => r.id === normalized);
  }

  getActiveReportsInLga(lga: KwaraLga): CivicReport[] {
    return this.reports.filter((r) => r.lga === lga && r.status !== 'Resolved');
  }

  confirmReport(
    id: string,
    action: 'add' | 'remove',
    deviceId?: string | null
  ): { report: CivicReport; already_confirmed: boolean } | null {
    const report = this.getReportById(id);
    if (!report) return null;

    const cleanDevice = normalizeDeviceId(deviceId);
    if (cleanDevice) {
      const confirmedSet = this.getConfirmedDeviceSet(report.id);
      if (action === 'add') {
        if (confirmedSet.has(cleanDevice)) {
          return { report: { ...report }, already_confirmed: true };
        }
        confirmedSet.add(cleanDevice);
        report.confirmations += 1;
      } else {
        if (!confirmedSet.has(cleanDevice)) {
          return { report: { ...report }, already_confirmed: false };
        }
        confirmedSet.delete(cleanDevice);
        report.confirmations = Math.max(0, report.confirmations - 1);
      }
    } else if (action === 'add') {
      report.confirmations += 1;
    } else {
      report.confirmations = Math.max(0, report.confirmations - 1);
    }

    report.updated_at = new Date().toISOString();
    this.syncResolvedAchievement(report);
    this.lastUpdated = report.updated_at;
    return { report: { ...report }, already_confirmed: false };
  }

  updateReport(
    id: string,
    patch: { status?: ReportStatus; official_reply?: string | null }
  ): CivicReport | null {
    const report = this.getReportById(id);
    if (!report) return null;
    if (patch.status) {
      report.status = patch.status;
    }
    if (patch.official_reply !== undefined) {
      const trimmed = patch.official_reply ? patch.official_reply.trim() : '';
      report.official_reply = trimmed.length > 0 ? trimmed : null;
    }
    report.updated_at = new Date().toISOString();
    this.syncResolvedAchievement(report);
    this.lastUpdated = report.updated_at;
    return { ...report };
  }

  attachVerifiedPhoto(
    id: string,
    photoDataUrl: string,
    verification: PhotoVerificationStatus
  ): CivicReport | null {
    const report = this.getReportById(id);
    if (!report) return null;
    report.photo_data_url = photoDataUrl;
    report.photo_verification = verification;
    report.updated_at = new Date().toISOString();
    this.syncResolvedAchievement(report);
    this.lastUpdated = report.updated_at;
    return { ...report };
  }

  applyTriageResult(
    triage: TriageResult,
    opts: {
      photoDataUrl?: string | null;
      linkedProjectId?: string | null;
      reporterName?: string;
      deviceId?: string | null;
    }
  ): {
    report: CivicReport | null;
    flagged: FlaggedEntry | null;
    boostedExisting: boolean;
    already_confirmed: boolean;
  } {
    const now = new Date().toISOString();
    const cleanReporter =
      opts.reporterName && opts.reporterName.trim()
        ? opts.reporterName.trim().slice(0, 48)
        : 'Anonymous';
    const cleanDevice = normalizeDeviceId(opts.deviceId);

    if (triage.intent === 'CIVIC_QUESTION') {
      return {
        report: null,
        flagged: null,
        boostedExisting: false,
        already_confirmed: false,
      };
    }

    if (
      triage.intent === 'UNCONSTRUCTIVE' ||
      triage.classification === 'Unconstructive'
    ) {
      const flaggedId = `KWT-F${String(this.nextFlaggedSeq).padStart(2, '0')}`;
      this.nextFlaggedSeq += 1;
      const entry: FlaggedEntry = {
        id: flaggedId,
        lga: triage.detected_lga,
        classification: 'Unconstructive',
        intent: 'UNCONSTRUCTIVE',
        detected_language: triage.detected_language,
        transcript: triage.transcript,
        formal_summary: triage.formal_summary,
        reporter: cleanReporter,
        created_at: now,
      };
      this.flaggedLogs.unshift(entry);
      this.lastUpdated = now;
      return {
        report: null,
        flagged: { ...entry },
        boostedExisting: false,
        already_confirmed: false,
      };
    }

    // Actionable REPORT_ISSUE: check deduplication boost in same LGA
    if (triage.matched_existing_issue_id) {
      const existing = this.getReportById(triage.matched_existing_issue_id);
      if (existing && existing.lga === triage.detected_lga) {
        const confirmedSet = cleanDevice
          ? this.getConfirmedDeviceSet(existing.id)
          : null;

        if (cleanDevice && confirmedSet?.has(cleanDevice)) {
          return {
            report: { ...existing },
            flagged: null,
            boostedExisting: false,
            already_confirmed: true,
          };
        }

        if (cleanDevice && confirmedSet) {
          confirmedSet.add(cleanDevice);
        }
        existing.confirmations += 1;
        if (opts.photoDataUrl && !existing.photo_data_url) {
          existing.photo_data_url = opts.photoDataUrl;
          existing.photo_verification = triage.photo_verification;
        }
        if (triage.urgency === 'High') {
          existing.urgency = 'High';
        }
        existing.updated_at = now;
        this.syncResolvedAchievement(existing);
        this.lastUpdated = now;
        return {
          report: { ...existing },
          flagged: null,
          boostedExisting: true,
          already_confirmed: false,
        };
      }
    }

    const reportId = `KWT-${this.nextReportSeq}`;
    this.nextReportSeq += 1;

    const validProjectId =
      opts.linkedProjectId &&
      this.projects.some((p) => p.id === opts.linkedProjectId)
        ? opts.linkedProjectId
        : null;

    const created: CivicReport = {
      id: reportId,
      lga: triage.detected_lga,
      agency: triage.assigned_agency,
      status: 'Submitted',
      confirmations: 1,
      linked_project_id: validProjectId,
      classification:
        triage.classification === 'Heated (De-escalated)'
          ? 'Heated (De-escalated)'
          : 'Constructive',
      urgency: triage.urgency,
      detected_language: triage.detected_language,
      transcript: triage.transcript,
      formal_summary: triage.formal_summary,
      citizen_reply: triage.citizen_reply,
      reporter: cleanReporter,
      photo_verification: opts.photoDataUrl
        ? triage.photo_verification
        : 'No Photo',
      photo_data_url: opts.photoDataUrl || null,
      official_reply: null,
      created_at: now,
      updated_at: now,
    };

    if (cleanDevice) {
      this.getConfirmedDeviceSet(reportId).add(cleanDevice);
    }

    this.reports.unshift(created);
    this.lastUpdated = now;
    return {
      report: { ...created },
      flagged: null,
      boostedExisting: false,
      already_confirmed: false,
    };
  }
}

export const sharedStore = new CivicStore();
