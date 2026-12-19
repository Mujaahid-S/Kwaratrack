import { NaijaLingo } from 'naijalingo';
import {
  ENGLISH_GUIDE_SCRIPT,
  resolveNaijaLingoVoice,
} from '../src/shared/ttsUtils.ts';
import type { TtsProvider } from '../src/shared/types.ts';
import { synthesizeCitizenSpeech } from './gemini.ts';

const NAIJALINGO_TIMEOUT_MS = 14_000;
export const NAIJALINGO_WARMUP_THROTTLE_MS = 3 * 60 * 1000; // 3 minutes
const MAX_SERVER_TTS_CACHE = 24;

export interface SynthesizedSpeechResult {
  audioBase64: string;
  mimeType: string;
  provider: TtsProvider;
  fallbackReason: string | null;
  model?: string;
  cached?: boolean;
}

const serverTtsCache = new Map<string, SynthesizedSpeechResult>();
let englishGuideInFlight: Promise<SynthesizedSpeechResult> | null = null;
let lastNaijaLingoWarmupAt = 0;

function getNaijaLingoApiKey(): string | null {
  const key = (process.env.NAIJALINGO_API_KEY || '').trim();
  if (!key || key === 'YOUR_API_KEY' || key === 'MY_NAIJALINGO_API_KEY') {
    return null;
  }
  return key;
}

export function shouldTriggerNaijaLingoWarmup(
  lastWarmupAt: number,
  now: number = Date.now()
): boolean {
  return lastWarmupAt === 0 || now - lastWarmupAt >= NAIJALINGO_WARMUP_THROTTLE_MS;
}

/**
 * Silent, fire-and-forget 1-character wake-up ping to 9jaLingo, throttled to
 * at most once every 3 minutes so it never slows down user interactions.
 */
export function triggerNaijaLingoWarmup(now: number = Date.now()): {
  configured: boolean;
  triggered: boolean;
  throttled: boolean;
} {
  const apiKey = getNaijaLingoApiKey();
  if (!apiKey) {
    return { configured: false, triggered: false, throttled: false };
  }

  if (!shouldTriggerNaijaLingoWarmup(lastNaijaLingoWarmupAt, now)) {
    return { configured: true, triggered: false, throttled: true };
  }

  lastNaijaLingoWarmupAt = now;
  console.log('[TTS] 9jalingo silent warmup ping triggered');
  void generateNaijaLingoWithTimeout(apiKey, 'a', 'ada_pcm', 'pcm')
    .then(() => {
      console.log('[TTS] 9jalingo silent warmup ping ready');
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : 'unknown';
      console.log(`[TTS] 9jalingo silent warmup ping skipped (${msg})`);
    });

  return { configured: true, triggered: true, throttled: false };
}

function normalizeCacheText(text: string): string {
  return text.trim().replace(/\s+/g, ' ');
}

function isEnglishGuideText(text: string): boolean {
  return normalizeCacheText(text) === normalizeCacheText(ENGLISH_GUIDE_SCRIPT);
}

function saveToServerCache(key: string, result: SynthesizedSpeechResult): void {
  if (serverTtsCache.size >= MAX_SERVER_TTS_CACHE) {
    const oldestKey = serverTtsCache.keys().next().value;
    if (oldestKey && !oldestKey.startsWith('guide::en::')) {
      serverTtsCache.delete(oldestKey);
    }
  }
  serverTtsCache.set(key, result);
}

function formatFallbackReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err || 'Upstream error');
  const cleaned = raw.replace(/\s+/g, ' ').trim();
  if (!cleaned) return '9jaLingo request failed';
  return cleaned.length > 96 ? `${cleaned.slice(0, 93)}...` : cleaned;
}

/**
 * Defensive extractor supporting every response shape returned by naijalingo SDK versions:
 * AudioResponse ({ content: Uint8Array, mediaType }), Buffer, Uint8Array, ArrayBuffer,
 * Blob, Fetch Response, or JSON objects with base64/url fields.
 */
export async function extractNaijaLingoAudio(
  raw: unknown
): Promise<{ audioBase64: string; mimeType: string }> {
  if (!raw) {
    throw new Error('9jaLingo returned empty response');
  }

  if (Buffer.isBuffer(raw)) {
    if (raw.length === 0) throw new Error('9jaLingo returned empty Buffer');
    return { audioBase64: raw.toString('base64'), mimeType: 'audio/wav' };
  }

  if (raw instanceof Uint8Array) {
    if (raw.byteLength === 0) throw new Error('9jaLingo returned empty Uint8Array');
    return {
      audioBase64: Buffer.from(raw.buffer, raw.byteOffset, raw.byteLength).toString(
        'base64'
      ),
      mimeType: 'audio/wav',
    };
  }

  if (raw instanceof ArrayBuffer) {
    if (raw.byteLength === 0) throw new Error('9jaLingo returned empty ArrayBuffer');
    return {
      audioBase64: Buffer.from(raw).toString('base64'),
      mimeType: 'audio/wav',
    };
  }

  if (typeof Blob !== 'undefined' && raw instanceof Blob) {
    const ab = await raw.arrayBuffer();
    if (ab.byteLength === 0) throw new Error('9jaLingo returned empty Blob');
    return {
      audioBase64: Buffer.from(ab).toString('base64'),
      mimeType: raw.type || 'audio/wav',
    };
  }

  if (typeof Response !== 'undefined' && raw instanceof Response) {
    const ab = await raw.arrayBuffer();
    if (ab.byteLength === 0) throw new Error('9jaLingo returned empty HTTP body');
    const contentType = raw.headers.get('content-type') || 'audio/wav';
    return {
      audioBase64: Buffer.from(ab).toString('base64'),
      mimeType: contentType.split(';')[0].trim() || 'audio/wav',
    };
  }

  if (typeof raw === 'object') {
    const record = raw as Record<string, unknown>;
    const declaredMime =
      (typeof record.mediaType === 'string' && record.mediaType.trim()) ||
      (typeof record.mimeType === 'string' && record.mimeType.trim()) ||
      (typeof record.mime_type === 'string' && record.mime_type.trim()) ||
      'audio/wav';

    const binaryField =
      record.content ?? record.buffer ?? record.bytes ?? record.audioBytes;
    if (binaryField) {
      if (Buffer.isBuffer(binaryField)) {
        if (binaryField.length > 0) {
          return {
            audioBase64: binaryField.toString('base64'),
            mimeType: declaredMime,
          };
        }
      } else if (binaryField instanceof Uint8Array) {
        if (binaryField.byteLength > 0) {
          return {
            audioBase64: Buffer.from(
              binaryField.buffer,
              binaryField.byteOffset,
              binaryField.byteLength
            ).toString('base64'),
            mimeType: declaredMime,
          };
        }
      } else if (binaryField instanceof ArrayBuffer) {
        if (binaryField.byteLength > 0) {
          return {
            audioBase64: Buffer.from(binaryField).toString('base64'),
            mimeType: declaredMime,
          };
        }
      }
    }

    const base64Candidate =
      (typeof record.audioBase64 === 'string' && record.audioBase64.trim()) ||
      (typeof record.audio_base64 === 'string' && record.audio_base64.trim()) ||
      (typeof record.audio === 'string' && record.audio.trim()) ||
      (typeof record.data === 'string' && record.data.trim()) ||
      null;
    if (base64Candidate) {
      const stripped = base64Candidate.replace(/^data:[^;]+;base64,/, '').trim();
      if (stripped.length > 0) {
        return { audioBase64: stripped, mimeType: declaredMime };
      }
    }

    const urlCandidate =
      (typeof record.audio_url === 'string' && record.audio_url.trim()) ||
      (typeof record.audioUrl === 'string' && record.audioUrl.trim()) ||
      (typeof record.url === 'string' && record.url.trim()) ||
      null;
    if (urlCandidate && /^https?:\/\//i.test(urlCandidate)) {
      const fetched = await fetch(urlCandidate);
      if (!fetched.ok) {
        throw new Error(`Failed to fetch 9jaLingo audio URL (${fetched.status})`);
      }
      const ab = await fetched.arrayBuffer();
      if (ab.byteLength === 0) {
        throw new Error('9jaLingo audio URL returned empty body');
      }
      const fetchedMime =
        fetched.headers.get('content-type')?.split(';')[0].trim() || declaredMime;
      return {
        audioBase64: Buffer.from(ab).toString('base64'),
        mimeType: fetchedMime,
      };
    }
  }

  throw new Error('Unsupported 9jaLingo TTS response format');
}

async function generateNaijaLingoWithTimeout(
  apiKey: string,
  text: string,
  voice: 'ada_pcm' | 'adeola_yo' | 'aisha_ha',
  lang: 'pcm' | 'yo' | 'ha'
): Promise<{ audioBase64: string; mimeType: string }> {
  const client = new NaijaLingo({
    apiKey,
    timeout: NAIJALINGO_TIMEOUT_MS,
  });

  let timeoutHandle: ReturnType<typeof setTimeout> | null = null;
  const timeoutPromise = new Promise<never>((_resolve, reject) => {
    timeoutHandle = setTimeout(() => {
      reject(new Error(`9jaLingo timed out after ${NAIJALINGO_TIMEOUT_MS / 1000}s`));
    }, NAIJALINGO_TIMEOUT_MS);
  });

  try {
    const rawAudio = await Promise.race([
      client.tts.generate(text, { voice, lang }),
      timeoutPromise,
    ]);
    return await extractNaijaLingoAudio(rawAudio);
  } finally {
    if (timeoutHandle !== null) {
      clearTimeout(timeoutHandle);
    }
  }
}

/**
 * Lazily warms the server-side cache for "Hear Guide -> English" using Google Gemini TTS
 * so tapping English in Hear Guide plays immediately with zero wait.
 */
export function warmEnglishGuideCache(): void {
  const guideCacheKey = `guide::en::${normalizeCacheText(ENGLISH_GUIDE_SCRIPT)}`;
  if (serverTtsCache.has(guideCacheKey) || englishGuideInFlight) {
    return;
  }

  englishGuideInFlight = synthesizeCitizenSpeech(ENGLISH_GUIDE_SCRIPT)
    .then((geminiAudio) => {
      const result: SynthesizedSpeechResult = {
        audioBase64: geminiAudio.audioBase64,
        mimeType: geminiAudio.mimeType,
        provider: 'gemini',
        fallbackReason: null,
        model: geminiAudio.model,
        cached: false,
      };
      saveToServerCache(guideCacheKey, result);
      console.log(
        `[TTS] prewarmed provider=gemini model=${geminiAudio.model} lang=en target=hear-guide`
      );
      return result;
    })
    .finally(() => {
      englishGuideInFlight = null;
    });

  void englishGuideInFlight.catch(() => {
    // Silent: will synthesize cleanly on demand if startup warm-up fails
  });
}

/**
 * Strict TTS routing:
 * - ALL English (including Hear Guide -> English, English confirmations, and English Listen buttons)
 *   strictly uses Google Gemini TTS (gemini-3.8-flash-tts -> fallback gemini-3.8-flash-lite-tts, voice Aoede),
 *   with server-side caching for the English Hear Guide script.
 * - Live Yoruba, Hausa, and Pidgin use 9jaLingo (adeola_yo, aisha_ha, ada_pcm) when NAIJALINGO_API_KEY
 *   is set (10s timeout), falling back cleanly to Google Gemini TTS (Aoede) with explicit fallbackReason.
 */
export async function synthesizeSpeechWithFallback(
  text: string,
  languageHint?: string | null
): Promise<SynthesizedSpeechResult> {
  const cleanText = text.trim();
  const naijaVoice = resolveNaijaLingoVoice(languageHint);

  // Strict English -> Google Gemini TTS (never routed to 9jaLingo)
  if (!naijaVoice) {
    const isGuide = isEnglishGuideText(cleanText);
    const cacheKey = `${isGuide ? 'guide::en::' : 'en::'}${normalizeCacheText(cleanText)}`;

    const cached = serverTtsCache.get(cacheKey);
    if (cached) {
      console.log(
        `[TTS] provider=gemini model=${cached.model || 'gemini-3.8-flash-tts'} lang=en cached=true`
      );
      return { ...cached, cached: true };
    }

    if (isGuide && englishGuideInFlight) {
      try {
        const warmed = await englishGuideInFlight;
        console.log(
          `[TTS] provider=gemini model=${warmed.model || 'gemini-3.8-flash-tts'} lang=en cached=true`
        );
        return { ...warmed, cached: true };
      } catch {
        // Fall through to live Gemini TTS request
      }
    }

    const geminiAudio = await synthesizeCitizenSpeech(cleanText);
    const result: SynthesizedSpeechResult = {
      audioBase64: geminiAudio.audioBase64,
      mimeType: geminiAudio.mimeType,
      provider: 'gemini',
      fallbackReason: null,
      model: geminiAudio.model,
      cached: false,
    };
    saveToServerCache(cacheKey, result);
    console.log(
      `[TTS] provider=gemini model=${geminiAudio.model} lang=en cached=false`
    );
    return result;
  }

  // Yoruba, Hausa, or Pidgin -> 9jaLingo primary, Google Gemini TTS fallback
  const apiKey = getNaijaLingoApiKey();
  let fallbackReason: string | null = null;

  if (apiKey) {
    const naijaCacheKey = `9jalingo::${naijaVoice.lang}::${normalizeCacheText(cleanText)}`;
    const cachedNaija = serverTtsCache.get(naijaCacheKey);
    if (cachedNaija) {
      console.log(
        `[TTS] provider=9jalingo voice=${naijaVoice.voice} lang=${naijaVoice.lang} cached=true`
      );
      return { ...cachedNaija, cached: true };
    }

    try {
      const audio = await generateNaijaLingoWithTimeout(
        apiKey,
        cleanText,
        naijaVoice.voice,
        naijaVoice.lang
      );
      const result: SynthesizedSpeechResult = {
        ...audio,
        provider: '9jalingo',
        fallbackReason: null,
        model: naijaVoice.voice,
        cached: false,
      };
      saveToServerCache(naijaCacheKey, result);
      console.log(
        `[TTS] provider=9jalingo voice=${naijaVoice.voice} lang=${naijaVoice.lang} cached=false`
      );
      return result;
    } catch (err) {
      fallbackReason = formatFallbackReason(err);
      console.log(
        `[TTS] 9jalingo fallback->gemini lang=${naijaVoice.lang} reason=${fallbackReason}`
      );
    }
  } else {
    fallbackReason = 'NAIJALINGO_API_KEY missing';
    console.log(
      `[TTS] 9jalingo fallback->gemini lang=${naijaVoice.lang} reason=${fallbackReason}`
    );
  }

  const geminiAudio = await synthesizeCitizenSpeech(cleanText);
  console.log(
    `[TTS] provider=gemini model=${geminiAudio.model} lang=${naijaVoice.lang} fallback=true reason=${fallbackReason}`
  );
  return {
    audioBase64: geminiAudio.audioBase64,
    mimeType: geminiAudio.mimeType,
    provider: 'gemini',
    fallbackReason,
    model: geminiAudio.model,
    cached: false,
  };
}
