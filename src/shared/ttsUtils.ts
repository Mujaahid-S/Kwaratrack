import type {
  AnalyzeResponsePayload,
  CivicReport,
  GuideLanguageCode,
} from './types.ts';

export interface NaijaLingoVoiceConfig {
  lang: 'pcm' | 'yo' | 'ha';
  voice: 'ada_pcm' | 'adeola_yo' | 'aisha_ha';
}

export interface GuideLanguageOption {
  code: GuideLanguageCode;
  label: string;
  nativeHint: string;
  audioPaths: readonly [string, string];
  fallbackScript: string;
}

export const GUIDE_LANGUAGES: readonly GuideLanguageOption[] = [
  {
    code: 'en',
    label: 'English',
    nativeHint: 'English guide',
    audioPaths: ['/audio/guide-en.mp3', '/audio/guide-en.wav'],
    fallbackScript:
      'Welcome to KwaraTrack. Tap the green Speak button and talk in English, Pidgin, Yoruba, or Hausa to report a local road, power, water, drainage, or school issue. You can also attach a live camera photo, check verified deliveries under Impact, or track updates in My Reports.',
  },
  {
    code: 'yo',
    label: 'Yorùbá',
    nativeHint: 'Ìtọ́sọ́nà Yorùbá',
    audioPaths: ['/audio/guide-yo.mp3', '/audio/guide-yo.wav'],
    fallbackScript:
      'Ẹ kú àbọ̀ sí KwaraTrack. Ẹ tẹ bọ́tìnì Speak aláwọ̀ ewé kí ẹ sì sọ̀rọ̀ ní Yorùbá, Gẹ̀ẹ́sì, Pidgin, tàbí Hausa láti fi ìṣòro ọ̀nà, iná, omi, tàbí ilé-ìwé tó wà ní àdúgbò yín tó wa létí. Ẹ lè fi fọ́tò kámẹ́rà kún un, kí ẹ sì tẹ̀lé ìdáhùn ní My Reports.',
  },
  {
    code: 'ha',
    label: 'Hausa',
    nativeHint: 'Jagoran Hausa',
    audioPaths: ['/audio/guide-ha.mp3', '/audio/guide-ha.wav'],
    fallbackScript:
      'Barka da zuwa KwaraTrack. Danna maballin Speak mai kore ka yi magana da Hausa, Turanci, Pidgin, ko Yarabanci domin kai rahoton matsalar hanya, wuta, ruwa, magudanar ruwa, ko makaranta. Za ka iya kara hoton kyamara kai tsaye kuma ka bi diddigin rahotonka a My Reports.',
  },
  {
    code: 'pcm',
    label: 'Pidgin',
    nativeHint: 'Naija Pidgin guide',
    audioPaths: ['/audio/guide-pcm.mp3', '/audio/guide-pcm.wav'],
    fallbackScript:
      'Welcome to KwaraTrack. Just tap the green Speak button talk for Pidgin, English, Yoruba, or Hausa to report any road, light, water, gutter, or school matter for your area. You fit snap live photo join am, check completed work for Impact, or follow updates for My Reports.',
  },
] as const;

export const ENGLISH_GUIDE_SCRIPT = GUIDE_LANGUAGES[0].fallbackScript;

export function getGuideLanguageOption(
  code: GuideLanguageCode
): GuideLanguageOption {
  return (
    GUIDE_LANGUAGES.find((item) => item.code === code) || GUIDE_LANGUAGES[0]
  );
}

/**
 * Strict TTS routing for Hear Guide:
 * - English ('en') ALWAYS uses cached Google Gemini TTS (never preloaded MP3 or 9jaLingo).
 * - Yoruba ('yo'), Hausa ('ha'), and Pidgin ('pcm') check public/audio/guide-*.mp3 first,
 *   falling back cleanly to /api/tts if not uploaded.
 */
export function shouldUsePreloadedGuideAudio(code: GuideLanguageCode): boolean {
  return code !== 'en';
}

/**
 * Resolves a languageHint string (e.g. "Pidgin / Yoruba Mix", "yo", "Hausa", "pcm")
 * to the matching 9jaLingo Nigerian voice config, or null for English / unsupported.
 */
export function resolveNaijaLingoVoice(
  languageHint?: string | null
): NaijaLingoVoiceConfig | null {
  if (!languageHint || typeof languageHint !== 'string') return null;
  const normalized = languageHint
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');

  if (!normalized) return null;

  if (
    normalized === 'pcm' ||
    /\b(pcm|pidgin|naija)\b/.test(normalized)
  ) {
    return { lang: 'pcm', voice: 'ada_pcm' };
  }

  if (normalized === 'yo' || /\b(yo|yoruba)\b/.test(normalized)) {
    return { lang: 'yo', voice: 'adeola_yo' };
  }

  if (normalized === 'ha' || /\b(ha|hausa)\b/.test(normalized)) {
    return { lang: 'ha', voice: 'aisha_ha' };
  }

  return null;
}

/**
 * Normalizes any detected language string into one of the 4 supported voice codes.
 */
export function detectVoiceLanguageHint(
  languageHint?: string | null
): GuideLanguageCode {
  const naija = resolveNaijaLingoVoice(languageHint);
  return naija ? naija.lang : 'en';
}

function ensureSentenceEnding(text: string): string {
  const trimmed = text.trim();
  if (!trimmed) return '';
  return /[.!?]$/.test(trimmed) ? trimmed : `${trimmed}.`;
}

/**
 * Reads ONLY the text visually displayed on a My Reports card.
 */
export function buildMyReportCardSpeech(
  report: CivicReport,
  summaryOverride?: string | null
): string {
  const summary = ensureSentenceEnding(
    summaryOverride?.trim() || report.formal_summary
  );
  const officialNote = ensureSentenceEnding(
    report.official_reply?.trim() || 'Awaiting official agency comment'
  );
  return `Report ${report.id}, status ${report.status}. ${summary} Official note: ${officialNote}`;
}

/**
 * Reads ONLY the text visually displayed on a Community Pulse card.
 */
export function buildPulseCardSpeech(
  report: CivicReport,
  summaryOverride?: string | null
): string {
  const summary = ensureSentenceEnding(
    summaryOverride?.trim() || report.formal_summary
  );
  const agencyUpdate = report.official_reply?.trim();
  if (agencyUpdate) {
    return `${summary} ${ensureSentenceEnding(agencyUpdate)}`;
  }
  return summary;
}

/**
 * Reads the visible confirmation/summary text displayed on the Speak Result Card.
 * When the citizen has edited their report summary, reads the updated visible summary as well.
 */
export function buildResultCardSpeech(
  result: AnalyzeResponsePayload,
  editedSummary?: string | null
): string {
  const reply = ensureSentenceEnding(result.triage.citizen_reply || '');
  const updated = editedSummary?.trim();
  if (updated) {
    return `${ensureSentenceEnding(updated)} ${reply}`.trim();
  }
  return reply;
}
