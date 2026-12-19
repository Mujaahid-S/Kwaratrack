import {
  SEED_ACHIEVEMENTS,
  SEED_PROJECTS,
  getLgaCoordinates,
} from '../src/shared/kwaraData.ts';
import {
  buildAchievementFromCompletedProject,
  buildAchievementFromResolvedReport,
  sortAchievementsNewestFirst,
} from '../src/shared/achievementUtils.ts';
import { sortAgencyReports } from '../src/shared/triageUtils.ts';
import type {
  AchievementEntry,
  AppStatePayload,
  CivicReport,
  CreateProjectPayload,
  FlaggedEntry,
  GuideLanguageCode,
  KwaraLga,
  KwaraProject,
  MoodCounts,
  PhotoVerificationStatus,
  ReportStatus,
  TriageResult,
  UpdateProjectPayload,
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
      display_summary:
        'Drainage don block for Tanke-Oke Odo culvert, rainwater dey enter roadside shops since yesterday.',
      translations: {
        en: 'The gutter along Tanke-Oke Odo road is blocked, and rainwater is entering nearby shops.',
        yo: 'Kọ̀tẹ̀ omi ní ojú ọ̀nà Tanke-Oke Odo ti dí pátápátá, omi òjò sì ń wọ inú àwọn ṣọ́ọ̀bù lẹ́gbẹ̀ẹ́ ọ̀nà láti àná.',
        ha: 'Magudanar ruwa a titin Tanke-Oke Odo ta toshe sosai, ruwan sama yana shiga shagunan gefen hanya tun jiya.',
        pcm: 'Gutter for Tanke-Oke Odo road don block scatter, rainwater just dey enter people shop since yesterday!',
      },
      citizen_reply:
        'We hear your concern about the blocked culvert at Tanke-Oke Odo. Your report is recorded on the KwaraTrack public log under KWT-101 and routed to the relevant agency for review.',
      reporter: 'Anonymous',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply:
        'Drainage clearance crew dispatched to Tanke-Oke Odo culvert; desilting is underway.',
      lat: 8.4799,
      lng: 4.6231,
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
      display_summary:
        'Paipu omi ìlú ti fọ́ ní àdúgbò Lafiagi, omi mímọ́ sì ń dànù láti àná.',
      translations: {
        en: 'A community water pipe burst in Lafiagi, and clean water has been leaking since yesterday.',
        yo: 'Paipu omi ìlú ti fọ́ ní àdúgbò Lafiagi, omi mímọ́ sì ń dà nù láti àná.',
        ha: 'Bututun ruwan sha ya fashe a garin Lafiagi, ruwa mai kyau yana ta zuba tun jiya.',
        pcm: 'Community water pipe for Lafiagi don burst, clean water just dey pour waste for ground since yesterday!',
      },
      citizen_reply:
        'E se pupo fun ifitonileti yi. A ti gba oro pipe omi ti o fo ni Lafiagi sile lori KwaraTrack, a si ti dari re si ile-ise to ye fun ayewo.',
      reporter: 'Community Resident',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply:
        'Field technician in Lafiagi has verified the main distribution pipe leak for valve shutoff and repair.',
      lat: 8.8528,
      lng: 5.4164,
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
      display_summary:
        'The big waste bin at Taiwo-Unity market junction is full and spilling dirt onto the walkway.',
      translations: {
        en: 'The big waste bin at Taiwo-Unity market junction is full and spilling dirt onto the walkway.',
        yo: 'Àpótí ìdọ̀tí ńlá tó wà ní oríta ọjà Taiwo-Unity ti kún dé òkè, ìdọ̀tí sì ń tú sí ojú ọ̀nà tí aráàlú ń gbà.',
        ha: 'Babban kwandon shara a mahadar kasuwar Taiwo-Unity ya cika makil, shara tana zuba a hanyar da mutane ke wucewa.',
        pcm: 'Big dustbin for Taiwo-Unity junction don full scatter, dirt dey pour enter road where people dey pass!',
      },
      citizen_reply:
        'Thank you for reporting the overflowing skip bin at Taiwo-Unity market. Your report has been uploaded to the KwaraTrack public log under KWT-103 and routed to the relevant agency for review.',
      reporter: 'Anonymous',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply: null,
      lat: 8.4966,
      lng: 4.5421,
      landmark: 'Taiwo-Unity Market Junction',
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
      display_summary:
        'The traffic light at Owode Market junction in Offa has stopped working, causing heavy evening hold-up.',
      translations: {
        en: 'The traffic light at Owode Market junction in Offa has stopped working, causing heavy evening traffic.',
        yo: 'Iná ìdarí ọkọ̀ ní oríta Ọjà Owode ní Ọ̀ffà kò ṣiṣẹ́ mọ́, èyí sì ń dá súnkẹrẹ-gbàkẹrẹ ọkọ̀ sílẹ̀ ní ìrọ̀lẹ́.',
        ha: 'Fitilar kula da ababen hawa a mahadar Kasuwar Owode a Offa ta daina aiki, tana sa cunkoso sosai da yamma.',
        pcm: 'Traffic light for Owode Market junction for Offa don spoil, go-slow dey choke everywhere every evening!',
      },
      citizen_reply:
        'Thank you for reporting the non-functional traffic signal at Owode Market, Offa. Your report has been uploaded to the KwaraTrack public log under KWT-104 and routed to the relevant agency for review.',
      reporter: 'Community Resident',
      photo_verification: 'No Photo',
      photo_data_url: null,
      official_reply: null,
      lat: 8.1491,
      lng: 4.7207,
      landmark: 'Owode Market Intersection',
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
  private confirmedDevicesByProject = new Map<string, Set<string>>();
  private nextReportSeq = 105;
  private nextFlaggedSeq = 2;
  private nextProjectSeq = 9;
  private lastUpdated = new Date().toISOString();

  constructor() {
    this.reset();
  }

  reset(): AppStatePayload {
    this.reports = createInitialReports();
    this.flaggedLogs = createInitialFlagged();
    this.projects = SEED_PROJECTS.map((p) => ({
      ...p,
      media: p.media ? p.media.map((m) => ({ ...m })) : undefined,
      timeline: p.timeline ? { ...p.timeline } : undefined,
    }));
    this.achievements = SEED_ACHIEVEMENTS.map((a) => ({ ...a }));
    this.confirmedDevicesByReport = new Map<string, Set<string>>();
    this.confirmedDevicesByProject = new Map<string, Set<string>>();
    this.nextReportSeq = 105;
    this.nextFlaggedSeq = 2;
    this.nextProjectSeq = 9;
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

  private getConfirmedProjectDeviceSet(projectId: string): Set<string> {
    let set = this.confirmedDevicesByProject.get(projectId);
    if (!set) {
      set = new Set<string>();
      this.confirmedDevicesByProject.set(projectId, set);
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

  private syncCompletedProjectAchievement(project: KwaraProject): void {
    const existingIdx = this.achievements.findIndex(
      (a) => a.source_project_id === project.id
    );

    if (project.status === 'Completed') {
      const promoted = buildAchievementFromCompletedProject(project);
      if (existingIdx >= 0) {
        const existing = this.achievements[existingIdx];
        this.achievements[existingIdx] = {
          ...promoted,
          id: existing.id,
          year: existing.year,
          month: existing.month,
          completed_date: existing.completed_date,
          citizen_verifications: Math.max(
            existing.citizen_verifications,
            promoted.citizen_verifications
          ),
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
      projects: this.projects.map((p) => ({
        ...p,
        media: p.media ? p.media.map((m) => ({ ...m })) : undefined,
        timeline: p.timeline ? { ...p.timeline } : undefined,
      })),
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
  ): {
    report: CivicReport;
    already_confirmed: boolean;
    self_report: boolean;
  } | null {
    const report = this.getReportById(id);
    if (!report) return null;

    const cleanDevice = normalizeDeviceId(deviceId);
    if (
      cleanDevice &&
      report.createdByDeviceId &&
      report.createdByDeviceId === cleanDevice
    ) {
      return {
        report: { ...report },
        already_confirmed: true,
        self_report: true,
      };
    }

    if (cleanDevice) {
      const confirmedSet = this.getConfirmedDeviceSet(report.id);
      if (action === 'add') {
        if (confirmedSet.has(cleanDevice)) {
          return {
            report: { ...report },
            already_confirmed: true,
            self_report: false,
          };
        }
        confirmedSet.add(cleanDevice);
        report.confirmations += 1;
      } else {
        if (!confirmedSet.has(cleanDevice)) {
          return {
            report: { ...report },
            already_confirmed: false,
            self_report: false,
          };
        }
        confirmedSet.delete(cleanDevice);
        report.confirmations = Math.max(1, report.confirmations - 1);
      }
    } else if (action === 'add') {
      report.confirmations += 1;
    } else {
      report.confirmations = Math.max(1, report.confirmations - 1);
    }

    report.updated_at = new Date().toISOString();
    this.syncResolvedAchievement(report);
    this.lastUpdated = report.updated_at;
    return {
      report: { ...report },
      already_confirmed: false,
      self_report: false,
    };
  }

  editCitizenReport(
    id: string,
    formalSummary: string,
    deviceId?: string | null
  ): { status: 'ok'; report: CivicReport } | { status: 'not_found' | 'forbidden' } {
    const report = this.getReportById(id);
    if (!report) return { status: 'not_found' };

    const cleanDevice = normalizeDeviceId(deviceId);
    if (
      !cleanDevice ||
      !report.createdByDeviceId ||
      report.createdByDeviceId !== cleanDevice
    ) {
      return { status: 'forbidden' };
    }

    const cleaned = formalSummary.trim().slice(0, 500);
    report.formal_summary = cleaned;
    report.display_summary = cleaned;
    report.transcript = cleaned;
    report.translations = { en: cleaned };
    report.updated_at = new Date().toISOString();
    this.syncResolvedAchievement(report);
    this.lastUpdated = report.updated_at;
    return { status: 'ok', report: { ...report } };
  }

  cacheReportTranslation(
    id: string,
    lang: GuideLanguageCode,
    translatedText: string
  ): void {
    const report = this.getReportById(id);
    if (!report) return;
    report.translations = {
      ...(report.translations || {}),
      [lang]: translatedText.trim().slice(0, 500),
    };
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
    photoDataUrls: string | string[],
    verification: PhotoVerificationStatus,
    photoReason?: string | null,
    replace = false
  ): CivicReport | null {
    const report = this.getReportById(id);
    if (!report) return null;

    const incoming = Array.isArray(photoDataUrls)
      ? photoDataUrls.filter(Boolean)
      : photoDataUrls
      ? [photoDataUrls]
      : [];

    const existing = Array.isArray(report.photo_data_urls)
      ? [...report.photo_data_urls]
      : report.photo_data_url
      ? [report.photo_data_url]
      : [];

    const merged = replace ? [...incoming] : [...existing];
    if (!replace) {
      for (const item of incoming) {
        if (!merged.includes(item)) {
          merged.push(item);
        }
      }
    }
    const bounded = merged.slice(0, 3);

    report.photo_data_urls = bounded;
    report.photo_data_url = bounded[0] ?? null;
    report.photo_verification = bounded.length > 0 ? verification : 'No Photo';
    report.photo_reason = bounded.length > 0 ? photoReason ?? null : null;
    report.updated_at = new Date().toISOString();
    this.syncResolvedAchievement(report);
    this.lastUpdated = report.updated_at;
    return { ...report };
  }

  deleteReport(
    id: string,
    opts: { deviceId?: string | null; isAgency?: boolean } = {}
  ): { status: 'ok' } | { status: 'not_found' | 'forbidden' } {
    const normalized = id.trim().toUpperCase();
    const index = this.reports.findIndex((r) => r.id === normalized);
    if (index < 0) return { status: 'not_found' };

    const report = this.reports[index];
    if (!opts.isAgency) {
      const cleanDevice = normalizeDeviceId(opts.deviceId);
      if (
        !cleanDevice ||
        !report.createdByDeviceId ||
        report.createdByDeviceId !== cleanDevice
      ) {
        return { status: 'forbidden' };
      }
    }

    this.reports.splice(index, 1);
    this.confirmedDevicesByReport.delete(normalized);
    this.achievements = this.achievements.filter(
      (a) => a.source_report_id !== normalized
    );
    this.lastUpdated = new Date().toISOString();
    return { status: 'ok' };
  }

  deleteFlaggedLog(id: string): boolean {
    const normalized = id.trim().toUpperCase();
    const index = this.flaggedLogs.findIndex((f) => f.id === normalized);
    if (index < 0) return false;
    this.flaggedLogs.splice(index, 1);
    this.lastUpdated = new Date().toISOString();
    return true;
  }

  getProjectById(id: string): KwaraProject | undefined {
    const normalized = id.trim().toUpperCase();
    return this.projects.find((p) => p.id === normalized);
  }

  deleteProject(id: string): boolean {
    const normalized = id.trim().toUpperCase();
    const index = this.projects.findIndex((p) => p.id === normalized);
    if (index < 0) return false;
    this.projects.splice(index, 1);
    this.confirmedDevicesByProject.delete(normalized);
    this.achievements = this.achievements.filter(
      (a) => a.source_project_id !== normalized
    );
    this.lastUpdated = new Date().toISOString();
    return true;
  }

  confirmProjectProgress(
    id: string,
    action: 'add' | 'remove',
    deviceId?: string | null
  ): { project: KwaraProject; already_confirmed: boolean } | null {
    const project = this.getProjectById(id);
    if (!project) return null;

    const cleanDevice = normalizeDeviceId(deviceId);
    if (cleanDevice) {
      const confirmedSet = this.getConfirmedProjectDeviceSet(project.id);
      if (action === 'add') {
        if (confirmedSet.has(cleanDevice)) {
          return { project: { ...project }, already_confirmed: true };
        }
        confirmedSet.add(cleanDevice);
        project.progress_confirmations = (project.progress_confirmations || 0) + 1;
      } else {
        if (!confirmedSet.has(cleanDevice)) {
          return { project: { ...project }, already_confirmed: false };
        }
        confirmedSet.delete(cleanDevice);
        project.progress_confirmations = Math.max(
          0,
          (project.progress_confirmations || 0) - 1
        );
      }
    } else if (action === 'add') {
      project.progress_confirmations = (project.progress_confirmations || 0) + 1;
    } else {
      project.progress_confirmations = Math.max(
        0,
        (project.progress_confirmations || 0) - 1
      );
    }

    this.lastUpdated = new Date().toISOString();
    return { project: { ...project }, already_confirmed: false };
  }

  createProject(input: CreateProjectPayload): KwaraProject {
    const projectId = `PRJ-${String(this.nextProjectSeq).padStart(2, '0')}`;
    this.nextProjectSeq += 1;

    const fallbackCoords = getLgaCoordinates(input.lga);
    const lat =
      typeof input.lat === 'number' && Number.isFinite(input.lat)
        ? Number(input.lat.toFixed(5))
        : fallbackCoords.lat;
    const lng =
      typeof input.lng === 'number' && Number.isFinite(input.lng)
        ? Number(input.lng.toFixed(5))
        : fallbackCoords.lng;

    const clampedProgress =
      input.status === 'Completed'
        ? 100
        : Math.max(0, Math.min(100, Math.round(input.progress)));

    const cleanSummary =
      input.summary && input.summary.trim()
        ? input.summary.trim().slice(0, 320)
        : `${input.sector} delivery initiative in ${input.lga} LGA overseen by ${input.agency}.`;

    const normalizedMedia =
      Array.isArray(input.media) && input.media.length > 0
        ? input.media.slice(0, 4)
        : input.photo_data_url
        ? [{ type: 'image' as const, url: input.photo_data_url }]
        : undefined;

    const primaryImage =
      normalizedMedia?.find((m) => m.type === 'image')?.url ??
      input.photo_data_url ??
      null;

    const timeline = {
      started: input.timeline?.started?.trim().slice(0, 32) || 'Dec 2026',
      current_stage:
        input.timeline?.current_stage?.trim().slice(0, 48) ||
        (input.status === 'Completed'
          ? 'Commissioned'
          : input.status === 'Delayed'
          ? 'Schedule Review'
          : 'Active Execution'),
      target: input.timeline?.target?.trim().slice(0, 32) || 'Q3 2027',
    };

    const created: KwaraProject = {
      id: projectId,
      title: input.title.trim().slice(0, 140),
      lga: input.lga,
      sector: input.sector,
      agency: input.agency,
      status: input.status,
      progress: clampedProgress,
      summary: cleanSummary,
      photo_data_url: primaryImage,
      media: normalizedMedia,
      timeline,
      progress_confirmations: 0,
      lat,
      lng,
    };

    this.projects.unshift(created);
    this.syncCompletedProjectAchievement(created);
    this.lastUpdated = new Date().toISOString();
    return { ...created };
  }

  updateProject(id: string, patch: UpdateProjectPayload): KwaraProject | null {
    const project = this.getProjectById(id);
    if (!project) return null;

    if (patch.title !== undefined && patch.title.trim()) {
      project.title = patch.title.trim().slice(0, 140);
    }
    if (patch.lga !== undefined) {
      project.lga = patch.lga;
    }
    if (patch.sector !== undefined) {
      project.sector = patch.sector;
    }
    if (patch.agency !== undefined) {
      project.agency = patch.agency;
    }
    if (patch.summary !== undefined && patch.summary.trim()) {
      project.summary = patch.summary.trim().slice(0, 320);
    }
    if (patch.media !== undefined) {
      project.media = patch.media.length > 0 ? patch.media.slice(0, 4) : undefined;
      project.photo_data_url =
        project.media?.find((m) => m.type === 'image')?.url ?? null;
    } else if (patch.photo_data_url !== undefined) {
      project.photo_data_url = patch.photo_data_url || null;
    }
    if (patch.timeline !== undefined) {
      project.timeline = {
        started:
          patch.timeline.started?.trim().slice(0, 32) ||
          project.timeline?.started ||
          'Dec 2026',
        current_stage:
          patch.timeline.current_stage?.trim().slice(0, 48) ||
          project.timeline?.current_stage ||
          'Active Execution',
        target:
          patch.timeline.target?.trim().slice(0, 32) ||
          project.timeline?.target ||
          'Q3 2027',
      };
    }
    if (typeof patch.lat === 'number' && Number.isFinite(patch.lat)) {
      project.lat = Number(patch.lat.toFixed(5));
    }
    if (typeof patch.lng === 'number' && Number.isFinite(patch.lng)) {
      project.lng = Number(patch.lng.toFixed(5));
    }
    if (patch.progress !== undefined && Number.isFinite(patch.progress)) {
      project.progress = Math.max(0, Math.min(100, Math.round(patch.progress)));
    }
    if (patch.status !== undefined) {
      project.status = patch.status;
      if (patch.status === 'Completed') {
        project.progress = 100;
        if (project.timeline) {
          project.timeline = {
            ...project.timeline,
            current_stage: 'Commissioned & Live',
          };
        }
      }
    }

    this.syncCompletedProjectAchievement(project);
    this.lastUpdated = new Date().toISOString();
    return { ...project };
  }

  applyTriageResult(
    triage: TriageResult,
    opts: {
      photoDataUrl?: string | null;
      photoDataUrls?: string[];
      linkedProjectId?: string | null;
      reporterName?: string;
      deviceId?: string | null;
      lat?: number | null;
      lng?: number | null;
      landmark?: string | null;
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

    if (
      triage.intent === 'CIVIC_QUESTION' ||
      triage.intent === 'NO_SPEECH'
    ) {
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

    const attachedPhotos: string[] = [];
    if (Array.isArray(opts.photoDataUrls)) {
      for (const u of opts.photoDataUrls) {
        if (u && !attachedPhotos.includes(u)) attachedPhotos.push(u);
      }
    }
    if (opts.photoDataUrl && !attachedPhotos.includes(opts.photoDataUrl)) {
      attachedPhotos.unshift(opts.photoDataUrl);
    }
    const boundedPhotos = attachedPhotos.slice(0, 3);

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
        if (boundedPhotos.length > 0 && !existing.photo_data_url) {
          existing.photo_data_urls = boundedPhotos;
          existing.photo_data_url = boundedPhotos[0];
          existing.photo_verification = triage.photo_verification;
          existing.photo_reason = triage.photo_reason ?? null;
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

    const lgaFallbackCoords = getLgaCoordinates(triage.detected_lga);
    const reportLat =
      typeof opts.lat === 'number' && Number.isFinite(opts.lat)
        ? Number(opts.lat.toFixed(5))
        : lgaFallbackCoords.lat;
    const reportLng =
      typeof opts.lng === 'number' && Number.isFinite(opts.lng)
        ? Number(opts.lng.toFixed(5))
        : lgaFallbackCoords.lng;

    const cleanLandmark =
      opts.landmark && opts.landmark.trim()
        ? opts.landmark.trim().slice(0, 80)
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
      display_summary: triage.display_summary?.trim() || triage.formal_summary,
      translations: triage.translations ? { ...triage.translations } : { en: triage.formal_summary },
      citizen_reply: triage.citizen_reply,
      reporter: cleanReporter,
      photo_verification:
        boundedPhotos.length > 0 ? triage.photo_verification : 'No Photo',
      photo_reason: boundedPhotos.length > 0 ? triage.photo_reason ?? null : null,
      photo_data_url: boundedPhotos[0] ?? null,
      photo_data_urls: boundedPhotos.length > 0 ? boundedPhotos : undefined,
      official_reply: null,
      lat: reportLat,
      lng: reportLng,
      landmark: cleanLandmark,
      createdByDeviceId: cleanDevice,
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
