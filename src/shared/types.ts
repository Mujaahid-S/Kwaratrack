export type KwaraLga =
  | 'Asa'
  | 'Baruten'
  | 'Edu'
  | 'Ekiti'
  | 'Ifelodun'
  | 'Ilorin East'
  | 'Ilorin South'
  | 'Ilorin West'
  | 'Irepodun'
  | 'Isin'
  | 'Kaiama'
  | 'Moro'
  | 'Offa'
  | 'Oke Ero'
  | 'Oyun'
  | 'Patigi';

export type KwaraMda =
  | 'Ministry of Works & Transport'
  | 'Ministry of Energy (Power / IBEDC Liaison)'
  | 'Ministry of Education'
  | 'Ministry of Health'
  | 'KWEPA (Environment)'
  | 'Kwara Water Corporation / RUWASA'
  | 'KWARTMA (Traffic)'
  | 'KW-IRS (Revenue)'
  | 'KWASAA (Signage)'
  | 'Kwara House of Assembly Info Desk';

export type TriageClassification =
  | 'Constructive'
  | 'Heated (De-escalated)'
  | 'Unconstructive';

export type TriageIntent =
  | 'REPORT_ISSUE'
  | 'CIVIC_QUESTION'
  | 'UNCONSTRUCTIVE'
  | 'NO_SPEECH';

export type PhotoVerificationStatus =
  | 'Matched'
  | 'Photo Mismatch'
  | 'No Photo';

export type UrgencyLevel = 'Low' | 'Medium' | 'High';

export type ReportStatus =
  | 'Submitted'
  | 'Verified'
  | 'In Progress'
  | 'Resolved';

export type ProjectSector =
  | 'Roads'
  | 'Schools'
  | 'Health'
  | 'Water'
  | 'Environment';

export type ProjectStatus = 'Ongoing' | 'Completed' | 'Delayed';

export type AchievementMonth =
  | 'Jan'
  | 'Feb'
  | 'Mar'
  | 'Apr'
  | 'May'
  | 'Jun'
  | 'Jul'
  | 'Aug'
  | 'Sep'
  | 'Oct'
  | 'Nov'
  | 'Dec';

export type AchievementSector =
  | 'Health'
  | 'Works'
  | 'Energy'
  | 'Water'
  | 'Schools'
  | 'Roads'
  | 'Environment'
  | 'Traffic'
  | 'Civic';

export interface AchievementEntry {
  id: string;
  title: string;
  lga: KwaraLga;
  agency: KwaraMda;
  sector: AchievementSector;
  year: number;
  month: AchievementMonth;
  completed_date: string;
  citizen_verifications: number;
  impact_note: string;
  source_report_id?: string | null;
  source_project_id?: string | null;
  photo_data_url?: string | null;
  official_reply?: string | null;
}

export interface ProjectMediaItem {
  type: 'image' | 'video';
  url: string;
}

export interface ProjectTimeline {
  started: string;
  current_stage: string;
  target: string;
}

export type GuideLanguageCode = 'en' | 'yo' | 'ha' | 'pcm';

export type PlainTranslations = Partial<Record<GuideLanguageCode, string>>;

export interface TriageResult {
  classification: TriageClassification;
  intent: TriageIntent;
  detected_lga: KwaraLga;
  detected_language: string;
  transcript: string;
  formal_summary: string;
  display_summary?: string | null;
  translations?: PlainTranslations;
  photo_verification: PhotoVerificationStatus;
  photo_reason?: string | null;
  urgency: UrgencyLevel;
  assigned_agency: KwaraMda;
  matched_existing_issue_id: string | null;
  citizen_reply: string;
}

export type ReportLocationSource = 'Current GPS' | 'Pinned on Map';

export interface CivicReport {
  id: string;
  lga: KwaraLga;
  agency: KwaraMda;
  status: ReportStatus;
  confirmations: number;
  linked_project_id: string | null;
  classification: Exclude<TriageClassification, 'Unconstructive'>;
  urgency: UrgencyLevel;
  detected_language: string;
  transcript: string;
  formal_summary: string;
  display_summary?: string | null;
  translations?: PlainTranslations;
  citizen_reply: string;
  reporter: string;
  photo_verification: PhotoVerificationStatus;
  photo_reason?: string | null;
  photo_data_url: string | null;
  photo_data_urls?: string[];
  official_reply: string | null;
  lat?: number | null;
  lng?: number | null;
  landmark?: string | null;
  area_label?: string | null;
  location_source?: ReportLocationSource | null;
  createdByDeviceId?: string | null;
  created_at: string;
  updated_at: string;
}

export interface FlaggedEntry {
  id: string;
  lga: KwaraLga;
  classification: 'Unconstructive';
  intent: 'UNCONSTRUCTIVE';
  detected_language: string;
  transcript: string;
  formal_summary: string;
  reporter: string;
  created_at: string;
}

export interface KwaraProject {
  id: string;
  title: string;
  lga: KwaraLga;
  sector: ProjectSector;
  agency: KwaraMda;
  status: ProjectStatus;
  progress: number;
  summary: string;
  photo_data_url?: string | null;
  media?: ProjectMediaItem[];
  timeline?: ProjectTimeline;
  progress_confirmations: number;
  lat?: number | null;
  lng?: number | null;
}

export interface CreateProjectPayload {
  title: string;
  lga: KwaraLga;
  sector: ProjectSector;
  agency: KwaraMda;
  status: ProjectStatus;
  progress: number;
  summary?: string;
  photo_data_url?: string | null;
  media?: ProjectMediaItem[];
  timeline?: ProjectTimeline;
  lat?: number | null;
  lng?: number | null;
}

export interface UpdateProjectPayload {
  title?: string;
  lga?: KwaraLga;
  sector?: ProjectSector;
  agency?: KwaraMda;
  status?: ProjectStatus;
  progress?: number;
  summary?: string;
  photo_data_url?: string | null;
  media?: ProjectMediaItem[];
  timeline?: ProjectTimeline;
  lat?: number | null;
  lng?: number | null;
}

export interface MoodCounts {
  constructive: number;
  heated_deescalated: number;
  unconstructive_flagged: number;
}

export interface AppStatePayload {
  reports: CivicReport[];
  flaggedLogs: FlaggedEntry[];
  projects: KwaraProject[];
  achievements: AchievementEntry[];
  moodCounts: MoodCounts;
  lastUpdated: string;
}

export type TtsProvider = '9jalingo' | 'gemini' | 'browser';

export interface VoicePlaybackMeta {
  provider: TtsProvider | 'preloaded' | null;
  fallbackReason: string | null;
}

export interface AnalyzeRequestPayload {
  text?: string;
  audioBase64Wav?: string;
  audioBase64?: string;
  audioMimeType?: string;
  photoDataUrl?: string | null;
  photoDataUrls?: string[];
  lga: KwaraLga;
  lat?: number | null;
  lng?: number | null;
  landmark?: string | null;
  areaLabel?: string | null;
  locationSource?: ReportLocationSource | null;
  linkedProjectId?: string | null;
  reporterName?: string;
  deviceId?: string;
}

export interface AnalyzeResponsePayload {
  triage: TriageResult;
  report: CivicReport | null;
  flagged: FlaggedEntry | null;
  boostedExisting: boolean;
  already_confirmed?: boolean;
  state: AppStatePayload;
}

export interface VerifyPhotoResponsePayload {
  photo_verification: PhotoVerificationStatus;
  photo_reason: string;
  reason: string;
  report: CivicReport;
  state: AppStatePayload;
}
