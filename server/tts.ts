import { NaijaLingo } from 'naijalingo';
import {
  ENGLISH_GUIDE_SCRIPT,
  resolveNaijaLingoVoice,
} from '../src/shared/ttsUtils.ts';
import { synthesizeCitizenSpeech } from './gemini.ts';

const NAIJALINGO_TIMEOUT_MS = 8000;
export const NAIJALINGO_WARMUP_THROTTLE_MS = 3 * 60 * 1000; // 3 minutes
const MAX_SERVER_TTS_CACHE = 24;

export interface SynthesizedSpeechResult {
  audioBase64: string;
  mimeType: string;
  provider: 'naijalingo' | 'gemini';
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
  console.log('[TTS] naijalingo silent warmup ping triggered');
  void generateNaijaLingoWithTimeout(apiKey, 'a', 'ada_pcm', 'pcm')
    .then(() => {
      console.log('[TTS] naijalingo silent warmup ping ready');
    })
    .catch((err) => {
      const msg = err instanceof Error ? err.message : 'unknown';
      console.log(`[TTS] naijalingo silent warmup ping skipped (${msg})`);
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
      reject(new Error('9jaLingo TTS timed out after 8000ms'));
    }, NAIJALINGO_TIMEOUT_MS);
  });

  try {
    const audio = await Promise.race([
      client.tts.generate(text, { voice, lang }),
      timeoutPromise,
    ]);

    if (!audio?.content || audio.content.length === 0) {
      throw new Error('9jaLingo TTS returned empty audio content');
    }

    const audioBase64 = Buffer.from(audio.content).toString('base64');
    const mimeType = audio.mediaType || 'audio/wav';
    return { audioBase64, mimeType };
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
 *   is set (8s timeout), falling back cleanly to Google Gemini TTS (Aoede).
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
      model: geminiAudio.model,
      cached: false,
    };
    saveToServerCache(cacheKey, result);
    console.log(
      `[TTS] provider=gemini model=${geminiAudio.model} lang=en cached=false`
    );
    return result;
  }

  // Yoruba, Hausa, or Pidgin -> 9jaLingo primary (8s timeout), Google Gemini TTS fallback
  const apiKey = getNaijaLingoApiKey();
  if (apiKey) {
    try {
      const audio = await generateNaijaLingoWithTimeout(
        apiKey,
        cleanText,
        naijaVoice.voice,
        naijaVoice.lang
      );
      console.log(
        `[TTS] provider=naijalingo voice=${naijaVoice.voice} lang=${naijaVoice.lang} cached=false`
      );
      return {
        ...audio,
        provider: 'naijalingo',
        model: naijaVoice.voice,
        cached: false,
      };
    } catch (err) {
      const reason = err instanceof Error ? err.message : 'unknown error';
      console.log(
        `[TTS] naijalingo fallback->gemini lang=${naijaVoice.lang} reason=${reason}`
      );
    }
  }

  const geminiAudio = await synthesizeCitizenSpeech(cleanText);
  console.log(
    `[TTS] provider=gemini model=${geminiAudio.model} lang=${naijaVoice.lang} fallback=true`
  );
  return {
    audioBase64: geminiAudio.audioBase64,
    mimeType: geminiAudio.mimeType,
    provider: 'gemini',
    model: geminiAudio.model,
    cached: false,
  };
}
