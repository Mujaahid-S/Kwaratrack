import {
  DEFAULT_LGA,
  isKwaraLga,
  isKwaraMda,
  resolveKwaraLgaFromText,
} from './kwaraData.ts';
import type {
  CivicReport,
  KwaraLga,
  KwaraMda,
  PhotoVerificationStatus,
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

  let urgency: UrgencyLevel = 'Medium';
  if (
    typeof obj.urgency === 'string' &&
    (VALID_URGENCIES as readonly string[]).includes(obj.urgency)
  ) {
    urgency = obj.urgency as UrgencyLevel;
  }

  const assigned_agency = normalizeAgency(obj.assigned_agency);

  const detected_language =
    typeof obj.detected_language === 'string' && obj.detected_language.trim()
      ? obj.detected_language.trim()
      : 'English';

  const formal_summary =
    typeof obj.formal_summary === 'string' && obj.formal_summary.trim()
      ? obj.formal_summary.trim()
      : rawTranscript || 'Citizen civic report submitted for review.';

  const citizen_reply =
    typeof obj.citizen_reply === 'string' && obj.citizen_reply.trim()
      ? obj.citizen_reply.trim()
      : 'Thank you for reaching out to KwaraTrack. Your message has been received and reviewed.';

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
    photo_verification,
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
