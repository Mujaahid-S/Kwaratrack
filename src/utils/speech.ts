import { requestTtsAudio } from './api.ts';

/**
 * Natural Gemini 3.8 Flash TTS audio player with in-memory clip caching
 * and silent fallback to browser SpeechSynthesis only if /api/tts fails.
 */

export type PlaybackPhase = 'idle' | 'loading' | 'playing';

const audioClipCache = new Map<string, { audioBase64: string; mimeType: string }>();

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
  onPhaseChange?: (phase: PlaybackPhase) => void
): void {
  if (!isSpeechSynthesisSupported() || token !== playbackToken) {
    onPhaseChange?.('idle');
    return;
  }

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

export async function speakNaturalVoice(
  text: string,
  onPhaseChange?: (phase: PlaybackPhase) => void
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
    let clip = audioClipCache.get(cleaned);
    if (!clip) {
      clip = await requestTtsAudio(cleaned);
      if (audioClipCache.size > 24) {
        const oldestKey = audioClipCache.keys().next().value;
        if (oldestKey) audioClipCache.delete(oldestKey);
      }
      audioClipCache.set(cleaned, clip);
    }

    if (token !== playbackToken) return;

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
      playBrowserFallback(cleaned, token, onPhaseChange);
    };

    await audio.play();
  } catch {
    if (token !== playbackToken) return;
    playBrowserFallback(cleaned, token, onPhaseChange);
  }
}
