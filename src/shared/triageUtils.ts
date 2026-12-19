import {
  DEFAULT_LGA,
  isKwaraLga,
  isKwaraMda,
  resolveKwaraLgaFromText,
} from './kwaraData.ts';
import type {
  CivicReport,
  GuideLanguageCode,
  KwaraLga,
  KwaraMda,
  PhotoVerificationStatus,
  PlainTranslations,
  ProjectMediaItem,
  TriageClassification,
  TriageIntent,
  TriageResult,
  UrgencyLevel,
} from './types.ts';

const VALID_CLASSIFICATIONS: readonly TriageClassification[] = [
  'Constructive',
  'Heated (De-escalated)',
  'Unconstructive',
];

const VALID_INTENTS: readonly TriageIntent[] = [
  'REPORT_ISSUE',
  'CIVIC_QUESTION',
  'UNCONSTRUCTIVE',
];

const VALID_PHOTO_STATES: readonly PhotoVerificationStatus[] = [
  'Matched',
  'Photo Mismatch',
  'No Photo',
];

const VALID_URGENCIES: readonly UrgencyLevel[] = ['Low', 'Medium', 'High'];

const URGENCY_WEIGHT: Record<UrgencyLevel, number> = {
  High: 3,
  Medium: 2,
  Low: 1,
};

/**
 * Safely extracts JSON object text from an LLM response that may wrap JSON
 * inside markdown code fences or prose.
 */
export function stripMarkdownJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  if (fenceMatch && fenceMatch[1]) {
    return fenceMatch[1].trim();
  }
  const firstBrace = trimmed.indexOf('{');
  const lastBrace = trimmed.lastIndexOf('}');
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    return trimmed.slice(firstBrace, lastBrace + 1).trim();
  }
  return trimmed;
}

export function safeParseJsonObject(raw: string): Record<string, unknown> {
  const cleaned = stripMarkdownJsonFences(raw);
  const parsed: unknown = JSON.parse(cleaned);
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Model response was not a JSON object.');
  }
  return parsed as Record<string, unknown>;
}

function normalizeAgency(raw: unknown): KwaraMda {
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (isKwaraMda(trimmed)) return trimmed;
    const lower = trimmed.toLowerCase();
    if (
      lower.includes('energy') ||
      lower.includes('power') ||
      lower.includes('ibedc') ||
      lower.includes('nepa') ||
      lower.includes('phcn') ||
      lower.includes('electric') ||
      lower.includes('transformer')
    ) {
      return 'Ministry of Energy (Power / IBEDC Liaison)';
    }
    if (lower.includes('work') || lower.includes('road') || lower.includes('drain') || lower.includes('transport')) {
      return 'Ministry of Works & Transport';
    }
    if (lower.includes('edu') || lower.includes('school')) {
      return 'Ministry of Education';
    }
    if (lower.includes('health') || lower.includes('hospital') || lower.includes('clinic')) {
      return 'Ministry of Health';
    }
    if (lower.includes('kwepa') || lower.includes('waste') || lower.includes('environ') || lower.includes('bin')) {
      return 'KWEPA (Environment)';
    }
    if (lower.includes('water') || lower.includes('ruwasa') || lower.includes('borehole') || lower.includes('pipe')) {
      return 'Kwara Water Corporation / RUWASA';
    }
    if (lower.includes('kwartma') || lower.includes('traffic') || lower.includes('signal')) {
      return 'KWARTMA (Traffic)';
    }
    if (lower.includes('kw-irs') || lower.includes('revenue') || lower.includes('tax') || lower.includes('permit')) {
      return 'KW-IRS (Revenue)';
    }
    if (lower.includes('kwasaa') || lower.includes('sign')) {
      return 'KWASAA (Signage)';
    }
    if (lower.includes('assembly') || lower.includes('info')) {
      return 'Kwara House of Assembly Info Desk';
    }
  }
  return 'Kwara House of Assembly Info Desk';
}

const STREETLIGHT_EXPLICIT_RE =
  /\b(street\s*light|street\s*lamp|solar\s*street\s*light|traffic\s*light)\b/i;

const NIGERIAN_POWER_RE =
  /\b(no\s+light|light|nepa|phcn|ibedc|transformer|blackout|electric(?:ity)?|high\s+tension|electric\s+wire|wire\s+(?:cut|fell|spark|burn)|power\s+(?:outage|supply|failure))\b/i;

export function applyNigerianSemanticAgencyRule(
  agency: KwaraMda,
  intent: TriageIntent,
  transcript: string,
  formalSummary: string
): KwaraMda {
  if (intent !== 'REPORT_ISSUE') return agency;
  const combined = `${transcript} ${formalSummary}`.trim();
  if (!combined) return agency;

  if (
    !STREETLIGHT_EXPLICIT_RE.test(combined) &&
    NIGERIAN_POWER_RE.test(combined)
  ) {
    return 'Ministry of Energy (Power / IBEDC Liaison)';
  }
  return agency;
}

export interface NormalizeTriageContext {
  fallbackLga: KwaraLga;
  hasPhoto: boolean;
  inputText?: string;
  activeReportIdsInLga?: (lga: KwaraLga) => string[];
}

export function parseAndNormalizeTriageJson(
  rawContent: string,
  ctx: NormalizeTriageContext
): TriageResult {
  const obj = safeParseJsonObject(rawContent);

  const rawTranscript =
    typeof obj.transcript === 'string' && obj.transcript.trim().length > 0
      ? obj.transcript.trim()
      : (ctx.inputText || '').trim();

  // Resolve LGA: prioritize explicit town/LGA mention in transcript or model detected_lga, else fallback
  const modelLgaRaw = typeof obj.detected_lga === 'string' ? obj.detected_lga.trim() : '';
  const safeFallback = isKwaraLga(ctx.fallbackLga) ? ctx.fallbackLga : DEFAULT_LGA;
  const fromTranscript = resolveKwaraLgaFromText(rawTranscript, safeFallback);
  let detected_lga: KwaraLga = safeFallback;
  if (fromTranscript !== safeFallback) {
    detected_lga = fromTranscript;
  } else if (isKwaraLga(modelLgaRaw)) {
    detected_lga = modelLgaRaw;
  } else if (modelLgaRaw) {
    detected_lga = resolveKwaraLgaFromText(modelLgaRaw, safeFallback);
  }

  let classification: TriageClassification = 'Constructive';
  if (
    typeof obj.classification === 'string' &&
    (VALID_CLASSIFICATIONS as readonly string[]).includes(obj.classification)
  ) {
    classification = obj.classification as TriageClassification;
  }

  let intent: TriageIntent = 'REPORT_ISSUE';
  if (
    typeof obj.intent === 'string' &&
    (VALID_INTENTS as readonly string[]).includes(obj.intent)
  ) {
    intent = obj.intent as TriageIntent;
  }

  // Keep classification and intent consistent for unconstructive submissions
  if (classification === 'Unconstructive' || intent === 'UNCONSTRUCTIVE') {
    classification = 'Unconstructive';
    intent = 'UNCONSTRUCTIVE';
  }

  let photo_verification: PhotoVerificationStatus = ctx.hasPhoto ? 'Matched' : 'No Photo';
  if (!ctx.hasPhoto) {
    photo_verification = 'No Photo';
  } else if (
    typeof obj.photo_verification === 'string' &&
    (VALID_PHOTO_STATES as readonly string[]).includes(obj.photo_verification)
  ) {
    photo_verification = obj.photo_verification as PhotoVerificationStatus;
  }

  let photo_reason: string | null = null;
  if (ctx.hasPhoto) {
    const rawReason =
      typeof obj.photo_reason === 'string' && obj.photo_reason.trim()
        ? obj.photo_reason.trim().slice(0, 260)
        : typeof obj.reason === 'string' && obj.reason.trim()
        ? obj.reason.trim().slice(0, 260)
        : null;
    photo_reason =
      rawReason ||
      (photo_verification === 'Photo Mismatch'
        ? 'Attached photo does not clearly match the civic issue described.'
        : 'Attached live camera photo matches the reported civic issue.');
  }

  let urgency: UrgencyLevel = 'Medium';
  if (
    typeof obj.urgency === 'string' &&
    (VALID_URGENCIES as readonly string[]).includes(obj.urgency)
  ) {
    urgency = obj.urgency as UrgencyLevel;
  }

  const formal_summary =
    typeof obj.formal_summary === 'string' && obj.formal_summary.trim()
      ? obj.formal_summary.trim()
      : rawTranscript || 'Citizen civic report submitted for review.';

  const display_summary =
    typeof obj.display_summary === 'string' && obj.display_summary.trim()
      ? obj.display_summary.trim().slice(0, 500)
      : rawTranscript && classification !== 'Heated (De-escalated)'
      ? rawTranscript.slice(0, 500)
      : formal_summary;

  const translations: PlainTranslations = {};
  if (obj.translations && typeof obj.translations === 'object' && !Array.isArray(obj.translations)) {
    const rawMap = obj.translations as Record<string, unknown>;
    const langKeys: readonly GuideLanguageCode[] = ['en', 'yo', 'ha', 'pcm'];
    for (const key of langKeys) {
      const value = rawMap[key];
      if (typeof value === 'string' && value.trim()) {
        translations[key] = value.trim().slice(0, 500);
      }
    }
  }
  if (!translations.en) {
    translations.en = formal_summary;
  }

  const assigned_agency = applyNigerianSemanticAgencyRule(
    normalizeAgency(obj.assigned_agency),
    intent,
    rawTranscript,
    formal_summary
  );

  const detected_language =
    typeof obj.detected_language === 'string' && obj.detected_language.trim()
      ? obj.detected_language.trim()
      : 'English';

  const citizen_reply =
    typeof obj.citizen_reply === 'string' && obj.citizen_reply.trim()
      ? obj.citizen_reply.trim()
      : 'Thank you for reaching out to KwaraTrack. Your report has been recorded on the public log for review.';

  let matched_existing_issue_id: string | null = null;
  if (
    intent === 'REPORT_ISSUE' &&
    typeof obj.matched_existing_issue_id === 'string' &&
    obj.matched_existing_issue_id.trim() &&
    obj.matched_existing_issue_id.trim().toLowerCase() !== 'null'
  ) {
    const candidate = obj.matched_existing_issue_id.trim().toUpperCase();
    if (ctx.activeReportIdsInLga) {
      const validIds = ctx.activeReportIdsInLga(detected_lga);
      if (validIds.includes(candidate)) {
        matched_existing_issue_id = candidate;
      }
    } else {
      matched_existing_issue_id = candidate;
    }
  }

  return {
    classification,
    intent,
    detected_lga,
    detected_language,
    transcript: rawTranscript,
    formal_summary,
    display_summary,
    translations,
    photo_verification,
    photo_reason,
    urgency,
    assigned_agency,
    matched_existing_issue_id,
    citizen_reply,
  };
}

/**
 * Sorts Agency Active Queue reports by Confirmations + Urgency priority score.
 */
export function sortAgencyReports(reports: readonly CivicReport[]): CivicReport[] {
  return [...reports].sort((a, b) => {
    const scoreA = a.confirmations + URGENCY_WEIGHT[a.urgency] * 4;
    const scoreB = b.confirmations + URGENCY_WEIGHT[b.urgency] * 4;
    if (scoreB !== scoreA) return scoreB - scoreA;
    if (b.confirmations !== a.confirmations) return b.confirmations - a.confirmations;
    if (URGENCY_WEIGHT[b.urgency] !== URGENCY_WEIGHT[a.urgency]) {
      return URGENCY_WEIGHT[b.urgency] - URGENCY_WEIGHT[a.urgency];
    }
    return b.created_at.localeCompare(a.created_at);
  });
}

export function isValidPhotoDataUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  return /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(url);
}

/**
 * Allows either uploaded data:image/* base64 URLs or curated CC-licensed
 * Wikimedia Commons HTTPS infrastructure photos for project headers.
 */
export function isValidProjectImageUrl(url: unknown): url is string {
  if (isValidPhotoDataUrl(url)) return true;
  if (typeof url !== 'string') return false;
  return /^https:\/\/upload\.wikimedia\.org\/wikipedia\/commons\/[^\s"'<>]+$/.test(
    url.trim()
  );
}

export function isValidProjectVideoDataUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  if (url.length > 9_000_000) return false;
  return /^data:video\/(mp4|webm|quicktime);base64,[A-Za-z0-9+/=]+$/.test(url);
}

export function sanitizeReportPhotoUrls(
  singlePhoto: unknown,
  photoList: unknown,
  maxCount = 3
): string[] {
  const result: string[] = [];
  if (Array.isArray(photoList)) {
    for (const item of photoList) {
      if (isValidPhotoDataUrl(item) && !result.includes(item)) {
        result.push(item);
        if (result.length >= maxCount) break;
      }
    }
  }
  if (
    result.length < maxCount &&
    isValidPhotoDataUrl(singlePhoto) &&
    !result.includes(singlePhoto)
  ) {
    result.unshift(singlePhoto);
  }
  return result.slice(0, maxCount);
}

export function sanitizeProjectMedia(
  rawMedia: unknown,
  legacyPhotoUrl?: unknown,
  maxItems = 4
): ProjectMediaItem[] {
  const cleaned: ProjectMediaItem[] = [];
  if (Array.isArray(rawMedia)) {
    for (const item of rawMedia) {
      if (!item || typeof item !== 'object') continue;
      const candidate = item as { type?: unknown; url?: unknown };
      if (candidate.type === 'image' && isValidProjectImageUrl(candidate.url)) {
        cleaned.push({ type: 'image', url: candidate.url });
      } else if (
        candidate.type === 'video' &&
        isValidProjectVideoDataUrl(candidate.url)
      ) {
        cleaned.push({ type: 'video', url: candidate.url });
      }
      if (cleaned.length >= maxItems) break;
    }
  }

  if (
    cleaned.length === 0 &&
    isValidProjectImageUrl(legacyPhotoUrl)
  ) {
    cleaned.push({ type: 'image', url: legacyPhotoUrl });
  }

  return cleaned;
}

/**
 * Community Verified status requires >= 5 confirmations AND must never be granted
 * when attached evidence photos are flagged as "Photo Mismatch".
 */
export function isReportCommunityVerified(
  report: Pick<CivicReport, 'confirmations' | 'photo_verification'>
): boolean {
  return (
    report.confirmations >= 5 &&
    report.photo_verification !== 'Photo Mismatch'
  );
}

export function getReportPhotoUrls(
  report: Pick<CivicReport, 'photo_data_url' | 'photo_data_urls'>
): string[] {
  const urls: string[] = [];
  if (Array.isArray(report.photo_data_urls)) {
    for (const u of report.photo_data_urls) {
      if (isValidPhotoDataUrl(u) && !urls.includes(u)) {
        urls.push(u);
      }
    }
  }
  if (isValidPhotoDataUrl(report.photo_data_url) && !urls.includes(report.photo_data_url)) {
    urls.unshift(report.photo_data_url);
  }
  return urls.slice(0, 3);
}

/**
 * Resolves the citizen-facing summary text for a report:
 * - 'original' returns display_summary (in the citizen's original language), falling back to formal_summary.
 * - 'en' | 'yo' | 'ha' | 'pcm' returns the cached plain-language translation if present, else null.
 */
export function getReportSummaryForLanguage(
  report: Pick<CivicReport, 'formal_summary' | 'display_summary' | 'translations'>,
  lang: 'original' | GuideLanguageCode
): string | null {
  if (lang === 'original') {
    return report.display_summary?.trim() || report.formal_summary;
  }
  const translated = report.translations?.[lang]?.trim();
  return translated || null;
}
