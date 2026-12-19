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
      'Welcome to KwaraTrack. Tap the green Speak button and talk in English, Pidgin, Yoruba, or Hausa to report a road, power, water, drainage, or school issue. You can pin your exact spot on the map, attach up to three live camera photos, or tap the black Listen button on any report to hear it in four languages under Reports in your area, Impact, and My Reports.',
  },
  {
    code: 'yo',
    label: 'Yorùbá',
    nativeHint: 'Ìtọ́sọ́nà Yorùbá',
    audioPaths: ['/audio/guide-yo.mp3', '/audio/guide-yo.wav'],
    fallbackScript:
      'Ẹ kú àbọ̀ sí KwaraTrack. Ẹ tẹ bọ́tìnì Speak aláwọ̀ ewé kí ẹ sì sọ̀rọ̀ ní Yorùbá, Gẹ̀ẹ́sì, Pidgin, tàbí Hausa láti fi ìṣòro ọ̀nà, iná, omi, kọ̀tẹ̀, tàbí ilé-ìwé ní àdúgbò yín tó wa létí. Ẹ lè fi ibi tí nǹkan ti ń ṣẹlẹ̀ sí orí máàpù, kí ẹ ya fọ́tò kámẹ́rà tó tó mẹ́ta, tàbí kí ẹ tẹ bọ́tìnì Listen dúdú láti gbọ́ ìròyìn ní èdè mẹ́rin ní Reports, Impact, àti My Reports.',
  },
  {
    code: 'ha',
    label: 'Hausa',
    nativeHint: 'Jagoran Hausa',
    audioPaths: ['/audio/guide-ha.mp3', '/audio/guide-ha.wav'],
    fallbackScript:
      'Barka da zuwa KwaraTrack. Danna maballin Speak mai kore ka yi magana da Hausa, Turanci, Pidgin, ko Yarabanci domin kai rahoton matsalar hanya, wuta, ruwa, magudanar ruwa, ko makaranta. Za ka iya sa alamar wurin a taswira, ka dauki hoton kyamara har guda uku, ko ka danna bakin maballin Listen don jin kowane rahoto a harsuna hudu a Impact da My Reports.',
  },
  {
    code: 'pcm',
    label: 'Pidgin',
    nativeHint: 'Naija Pidgin guide',
    audioPaths: ['/audio/guide-pcm.mp3', '/audio/guide-pcm.wav'],
    fallbackScript:
      'Welcome to KwaraTrack! Just tap di green Speak button talk for Pidgin, English, Yoruba, or Hausa to report any road, light, water, gutter, or school matter for your area. You fit pin your exact spot on map, snap up to three live photos join am, or tap di black Listen button on any report to hear am for four languages inside Reports, Impact, and My Reports.',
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

/**
 * Ensures Gemini TTS audio is browser-playable WAV. If the upstream response
 * is raw 16-bit PCM (e.g. "audio/L16;codec=pcm;rate=24000" from Gemini 2.5 TTS),
 * prepends a standard 44-byte RIFF/WAV header so every browser <audio> element
 * decodes it cleanly.
 */
export function ensurePlayableGeminiAudio(
  audioBase64: string,
  mimeType?: string | null
): { audioBase64: string; mimeType: string } {
  const normalizedMime = (mimeType || 'audio/wav').trim();
  const lower = normalizedMime.toLowerCase();

  const isRawPcm =
    lower.startsWith('audio/l16') ||
    lower.startsWith('audio/pcm') ||
    lower.includes('codec=pcm');

  if (!isRawPcm) {
    return {
      audioBase64,
      mimeType: normalizedMime.split(';')[0].trim() || 'audio/wav',
    };
  }

  const rateMatch = lower.match(/rate=(\d+)/);
  const sampleRate = rateMatch ? Number(rateMatch[1]) || 24000 : 24000;
  const pcmBytes =
    typeof Buffer !== 'undefined'
      ? new Uint8Array(Buffer.from(audioBase64, 'base64'))
      : Uint8Array.from(atob(audioBase64), (c) => c.charCodeAt(0));

  // Already has a RIFF header
  if (
    pcmBytes.length >= 4 &&
    pcmBytes[0] === 0x52 &&
    pcmBytes[1] === 0x49 &&
    pcmBytes[2] === 0x46 &&
    pcmBytes[3] === 0x46
  ) {
    return { audioBase64, mimeType: 'audio/wav' };
  }

  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = (sampleRate * numChannels * bitsPerSample) / 8;
  const blockAlign = (numChannels * bitsPerSample) / 8;
  const dataSize = pcmBytes.byteLength;

  const wavBytes = new Uint8Array(44 + dataSize);
  const view = new DataView(wavBytes.buffer);
  const writeStr = (offset: number, s: string) => {
    for (let i = 0; i < s.length; i++) {
      view.setUint8(offset + i, s.charCodeAt(i));
    }
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, byteRate, true);
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bitsPerSample, true);
  writeStr(36, 'data');
  view.setUint32(40, dataSize, true);
  wavBytes.set(pcmBytes, 44);

  const wavBase64 =
    typeof Buffer !== 'undefined'
      ? Buffer.from(wavBytes.buffer, wavBytes.byteOffset, wavBytes.byteLength).toString(
          'base64'
        )
      : btoa(String.fromCharCode(...wavBytes));

  return { audioBase64: wavBase64, mimeType: 'audio/wav' };
}

