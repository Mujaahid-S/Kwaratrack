import {
  getGuideLanguageOption,
  shouldUsePreloadedGuideAudio,
} from '../shared/ttsUtils.ts';
import type {
  GuideLanguageCode,
  TtsProvider,
  VoicePlaybackMeta,
} from '../shared/types.ts';
import { requestTtsAudio } from './api.ts';

/**
 * Natural speech audio player:
 * - ALL English (including Hear Guide -> English) strictly uses Google Gemini TTS (/api/tts with languageHint: 'en')
 *   and is cached on both the server and client for instant playback.
 * - Yoruba, Hausa, and Pidgin Hear Guide clips play preloaded /audio/guide-*.(mp3|wav) when available,
 *   falling back seamlessly to /api/tts (9jaLingo primary, Gemini TTS fallback).
 * - Browser SpeechSynthesis is only ever used as an emergency fallback if /api/tts fails.
 */

export type PlaybackPhase = 'idle' | 'loading' | 'playing';

interface CachedAudioClip {
  audioBase64: string;
  mimeType: string;
  provider: TtsProvider;
  fallbackReason: string | null;
}

const audioClipCache = new Map<string, CachedAudioClip>();
const preloadedUrlCache = new Map<GuideLanguageCode, string | null>();

let activeAudioEl: HTMLAudioElement | null = null;
let playbackToken = 0;

function isSpeechSynthesisSupported(): boolean {
  return typeof window !== 'undefined' && 'speechSynthesis' in window;
}

export function stopSpeaking(): void {
  playbackToken += 1;

  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
      activeAudioEl.src = '';
    } catch {
      // Ignore cleanup errors
    }
    activeAudioEl = null;
  }

  if (isSpeechSynthesisSupported()) {
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore browser speech cancellation errors
    }
  }
}

function playBrowserFallback(
  text: string,
  token: number,
  reason: string,
  onPhaseChange?: (phase: PlaybackPhase) => void,
  onMetaChange?: (meta: VoicePlaybackMeta) => void
): void {
  if (!isSpeechSynthesisSupported() || token !== playbackToken) {
    onPhaseChange?.('idle');
    return;
  }

  onMetaChange?.({ provider: 'browser', fallbackReason: reason });

  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-NG';
    utterance.rate = 0.96;

    const voices = window.speechSynthesis.getVoices();
    const preferred =
      voices.find((v) => v.lang.toLowerCase().includes('en-ng')) ||
      voices.find((v) => v.lang.toLowerCase().includes('en-gb')) ||
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (preferred) {
      utterance.voice = preferred;
    }

    utterance.onstart = () => {
      if (token === playbackToken) onPhaseChange?.('playing');
    };
    utterance.onend = () => {
      if (token === playbackToken) onPhaseChange?.('idle');
    };
    utterance.onerror = () => {
      if (token === playbackToken) onPhaseChange?.('idle');
    };

    window.speechSynthesis.speak(utterance);
  } catch {
    onPhaseChange?.('idle');
  }
}

async function resolvePreloadedGuideUrl(
  code: GuideLanguageCode
): Promise<string | null> {
  if (preloadedUrlCache.has(code)) {
    return preloadedUrlCache.get(code) ?? null;
  }

  const option = getGuideLanguageOption(code);
  for (const candidatePath of option.audioPaths) {
    try {
      const res = await fetch(candidatePath, { method: 'HEAD' });
      const contentType = (res.headers.get('content-type') || '').toLowerCase();
      if (
        res.ok &&
        (contentType.startsWith('audio/') ||
          contentType.includes('octet-stream'))
      ) {
        preloadedUrlCache.set(code, candidatePath);
        return candidatePath;
      }
    } catch {
      // Continue trying next candidate path
    }
  }

  preloadedUrlCache.set(code, null);
  return null;
}

export async function speakNaturalVoice(
  text: string,
  onPhaseChange?: (phase: PlaybackPhase) => void,
  languageHint?: string | null,
  onMetaChange?: (meta: VoicePlaybackMeta) => void
): Promise<void> {
  const cleaned = text.trim();
  if (!cleaned) {
    onPhaseChange?.('idle');
    return;
  }

  stopSpeaking();
  const token = playbackToken;
  onPhaseChange?.('loading');

  try {
    const cacheKey = `${(languageHint || 'en').trim().toLowerCase()}::${cleaned}`;
    let clip = audioClipCache.get(cacheKey);
    if (!clip) {
      const fetched = await requestTtsAudio(cleaned, languageHint);
      const normalizedProvider: TtsProvider =
        fetched.provider === '9jalingo'
          ? '9jalingo'
          : fetched.provider === 'browser'
          ? 'browser'
          : 'gemini';
      clip = {
        audioBase64: fetched.audioBase64,
        mimeType: fetched.mimeType,
        provider: normalizedProvider,
        fallbackReason: fetched.fallbackReason ?? null,
      };
      if (audioClipCache.size > 32) {
        const oldestKey = audioClipCache.keys().next().value;
        if (oldestKey) audioClipCache.delete(oldestKey);
      }
      audioClipCache.set(cacheKey, clip);
    }

    if (token !== playbackToken) return;

    onMetaChange?.({
      provider: clip.provider,
      fallbackReason: clip.fallbackReason,
    });

    const audio = new Audio(`data:${clip.mimeType};base64,${clip.audioBase64}`);
    activeAudioEl = audio;

    audio.onplay = () => {
      if (token === playbackToken) onPhaseChange?.('playing');
    };
    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      if (token === playbackToken) onPhaseChange?.('idle');
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      playBrowserFallback(
        cleaned,
        token,
        'Audio element playback error',
        onPhaseChange,
        onMetaChange
      );
    };

    await audio.play();
  } catch (err) {
    if (token !== playbackToken) return;
    const reason =
      err instanceof Error && err.message
        ? err.message
        : 'Server TTS unavailable';
    playBrowserFallback(cleaned, token, reason, onPhaseChange, onMetaChange);
  }
}

/**
 * Plays a preloaded static audio guide from /audio/guide-<code>.(mp3|wav) immediately
 * for Yoruba, Hausa, and Pidgin when available (falling back to /api/tts).
 * For English, always uses Google Gemini TTS via /api/tts (server- and client-cached).
 */
export async function playPreloadedGuideAudio(
  code: GuideLanguageCode,
  onPhaseChange?: (phase: PlaybackPhase) => void,
  onMetaChange?: (meta: VoicePlaybackMeta) => void
): Promise<void> {
  const option = getGuideLanguageOption(code);

  // Strict rule: ALL English Hear Guide audio routes through Google Gemini TTS (/api/tts)
  // which is pre-warmed on the server and cached in client memory after first play.
  if (!shouldUsePreloadedGuideAudio(code)) {
    await speakNaturalVoice(
      option.fallbackScript,
      onPhaseChange,
      'en',
      onMetaChange
    );
    return;
  }

  stopSpeaking();
  const token = playbackToken;
  onPhaseChange?.('loading');

  const staticUrl = await resolvePreloadedGuideUrl(code);
  if (token !== playbackToken) return;

  if (staticUrl) {
    try {
      onMetaChange?.({ provider: 'preloaded', fallbackReason: null });
      const audio = new Audio(staticUrl);
      activeAudioEl = audio;

      audio.onplay = () => {
        if (token === playbackToken) onPhaseChange?.('playing');
      };
      audio.onended = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        if (token === playbackToken) onPhaseChange?.('idle');
      };
      audio.onerror = () => {
        if (activeAudioEl === audio) activeAudioEl = null;
        if (token === playbackToken) {
          preloadedUrlCache.set(code, null);
          void speakNaturalVoice(
            option.fallbackScript,
            onPhaseChange,
            option.code,
            onMetaChange
          );
        }
      };

      await audio.play();
      return;
    } catch {
      if (token !== playbackToken) return;
      // Fall through cleanly to /api/tts
    }
  }

  await speakNaturalVoice(
    option.fallbackScript,
    onPhaseChange,
    option.code,
    onMetaChange
  );
}
