import { encodeChunksTo16kMonoWavBase64 } from './wavEncoder.ts';

export const MIN_RECORDING_MS = 800;
export const MIN_PCM_PEAK = 0.01;
export const MIN_PCM_RMS = 0.002;
export const MIN_MEDIARECORDER_BYTES = 1800;

export interface RecordedAudioResult {
  base64: string;
  mimeType: string;
  durationMs: number;
  source: 'wav' | 'mediarecorder';
}

export interface PcmEnergyMetrics {
  totalSamples: number;
  maxAbs: number;
  rms: number;
  hasAudibleSpeech: boolean;
}

export interface ActiveWavRecorder {
  stop: () => Promise<RecordedAudioResult | null>;
  cancel: () => void;
}

const PREFERRED_MEDIA_RECORDER_MIMES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
  'audio/ogg',
] as const;

export function normalizeRecordedMimeType(rawMime?: string | null): string {
  const base = (rawMime || '').split(';')[0].trim().toLowerCase();
  if (
    base === 'audio/wav' ||
    base === 'audio/webm' ||
    base === 'audio/mp4' ||
    base === 'audio/ogg' ||
    base === 'audio/mpeg' ||
    base === 'audio/aac'
  ) {
    return base;
  }
  if (base === 'video/webm') return 'audio/webm';
  if (base === 'video/mp4') return 'audio/mp4';
  return 'audio/webm';
}

export function analyzePcmSpeechEnergy(chunks: Float32Array[]): PcmEnergyMetrics {
  let totalSamples = 0;
  let maxAbs = 0;
  let sumSq = 0;

  for (const chunk of chunks) {
    totalSamples += chunk.length;
    for (let i = 0; i < chunk.length; i += 1) {
      const sample = chunk[i];
      const abs = Math.abs(sample);
      if (abs > maxAbs) maxAbs = abs;
      sumSq += sample * sample;
    }
  }

  if (totalSamples === 0) {
    return { totalSamples: 0, maxAbs: 0, rms: 0, hasAudibleSpeech: false };
  }

  const rms = Math.sqrt(sumSq / totalSamples);
  return {
    totalSamples,
    maxAbs,
    rms,
    hasAudibleSpeech: maxAbs > MIN_PCM_PEAK || rms > MIN_PCM_RMS,
  };
}

export function hasUsablePcmSamples(chunks: Float32Array[]): boolean {
  return analyzePcmSpeechEnergy(chunks).hasAudibleSpeech;
}

export function hasMeaningfulAudioBlob(blobSize: number): boolean {
  return Number.isFinite(blobSize) && blobSize >= MIN_MEDIARECORDER_BYTES;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIndex = result.indexOf(',');
      resolve(commaIndex >= 0 ? result.slice(commaIndex + 1) : '');
    };
    reader.onerror = () => {
      reject(new Error('Failed to encode recorded audio blob.'));
    };
    reader.readAsDataURL(blob);
  });
}

function pickSupportedMediaRecorderMime(): string | undefined {
  if (
    typeof MediaRecorder === 'undefined' ||
    typeof MediaRecorder.isTypeSupported !== 'function'
  ) {
    return undefined;
  }
  for (const candidate of PREFERRED_MEDIA_RECORDER_MIMES) {
    try {
      if (MediaRecorder.isTypeSupported(candidate)) {
        return candidate;
      }
    } catch {
      // Ignore probe error on older browsers
    }
  }
  return undefined;
}

/**
 * Dual-capture microphone recorder:
 * 1. Captures PCM via Web Audio API (for live level meter + 16kHz mono WAV).
 * 2. Runs a parallel MediaRecorder (audio/webm or audio/mp4) on the same stream
 *    so mobile browsers where ScriptProcessorNode captures 0 or silent samples
 *    seamlessly fall back to MediaRecorder without failing silently.
 */
export async function startWavRecorder(
  onAudioLevel?: (level: number) => void
): Promise<ActiveWavRecorder> {
  if (
    typeof navigator === 'undefined' ||
    !navigator.mediaDevices ||
    !navigator.mediaDevices.getUserMedia
  ) {
    throw new Error('Microphone recording is not supported in this browser.');
  }

  const stream = await navigator.mediaDevices.getUserMedia({
    audio: {
      channelCount: 1,
      echoCancellation: true,
      noiseSuppression: true,
      autoGainControl: true,
    },
  });

  const startedAt = Date.now();
  const pcmChunks: Float32Array[] = [];
  const mediaChunks: Blob[] = [];
  let stopped = false;

  // 1) Parallel MediaRecorder fallback (captures compressed webm/mp4 reliably on mobile)
  let mediaRecorder: MediaRecorder | null = null;
  let mediaRecorderMime = 'audio/webm';
  let mediaStopPromise: Promise<Blob | null> | null = null;

  if (typeof MediaRecorder !== 'undefined') {
    try {
      const preferredMime = pickSupportedMediaRecorderMime();
      mediaRecorder = preferredMime
        ? new MediaRecorder(stream, { mimeType: preferredMime })
        : new MediaRecorder(stream);
      mediaRecorderMime = normalizeRecordedMimeType(
        mediaRecorder.mimeType || preferredMime || 'audio/webm'
      );

      mediaRecorder.ondataavailable = (ev: BlobEvent) => {
        if (ev.data && ev.data.size > 0) {
          mediaChunks.push(ev.data);
        }
      };

      mediaRecorder.start(250);
    } catch {
      mediaRecorder = null;
    }
  }

  // 2) Web Audio API capture (16kHz WAV + live audio level metering)
  const AudioCtx =
    typeof window !== 'undefined'
      ? window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext
      : undefined;

  let audioCtx: AudioContext | null = null;
  let source: MediaStreamAudioSourceNode | null = null;
  let processor: ScriptProcessorNode | null = null;
  let zeroGain: GainNode | null = null;
  let inputSampleRate = 44100;

  if (AudioCtx) {
    try {
      audioCtx = new AudioCtx();
      if (audioCtx.state === 'suspended') {
        await audioCtx.resume().catch(() => {});
      }
      inputSampleRate = audioCtx.sampleRate || 44100;
      source = audioCtx.createMediaStreamSource(stream);
      processor = audioCtx.createScriptProcessor(4096, 1, 1);
      zeroGain = audioCtx.createGain();
      zeroGain.gain.value = 0;

      processor.onaudioprocess = (event: AudioProcessingEvent) => {
        if (stopped) return;
        const channelData = event.inputBuffer.getChannelData(0);
        pcmChunks.push(new Float32Array(channelData));

        if (onAudioLevel) {
          let sumSq = 0;
          for (let i = 0; i < channelData.length; i += 8) {
            sumSq += channelData[i] * channelData[i];
          }
          const rms = Math.sqrt(sumSq / (channelData.length / 8));
          onAudioLevel(Math.min(1, rms * 5));
        }
      };

      source.connect(processor);
      processor.connect(zeroGain);
      zeroGain.connect(audioCtx.destination);
    } catch {
      // If Web Audio fails on this device, MediaRecorder still handles recording
      audioCtx = null;
    }
  }

  if (!audioCtx && !mediaRecorder) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('Audio recording is unavailable on this browser.');
  }

  const stopMediaRecorderCleanly = (): Promise<Blob | null> => {
    if (!mediaRecorder) return Promise.resolve(null);
    if (mediaStopPromise) return mediaStopPromise;

    const recorder = mediaRecorder;
    mediaStopPromise = new Promise<Blob | null>((resolve) => {
      if (recorder.state === 'inactive') {
        if (mediaChunks.length > 0) {
          resolve(new Blob(mediaChunks, { type: mediaRecorderMime }));
        } else {
          resolve(null);
        }
        return;
      }

      let settled = false;
      const finish = () => {
        if (settled) return;
        settled = true;
        window.clearTimeout(safetyTimer);
        if (mediaChunks.length > 0) {
          resolve(new Blob(mediaChunks, { type: mediaRecorderMime }));
        } else {
          resolve(null);
        }
      };

      const safetyTimer = window.setTimeout(finish, 1500);
      recorder.onstop = finish;
      recorder.onerror = finish;

      try {
        if (typeof recorder.requestData === 'function') {
          recorder.requestData();
        }
      } catch {
        // Ignore requestData errors
      }
      try {
        recorder.stop();
      } catch {
        finish();
      }
    });

    return mediaStopPromise;
  };

  const cleanupAudioNodesAndTracks = () => {
    try {
      processor?.disconnect();
      source?.disconnect();
      zeroGain?.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    stream.getTracks().forEach((track) => track.stop());
    audioCtx?.close().catch(() => {});
  };

  return {
    stop: async (): Promise<RecordedAudioResult | null> => {
      if (stopped) return null;
      stopped = true;
      const durationMs = Math.max(0, Date.now() - startedAt);

      // Finalize MediaRecorder BEFORE stopping MediaStream tracks so final chunk flushes
      const mediaBlob = await stopMediaRecorderCleanly();
      cleanupAudioNodesAndTracks();

      if (durationMs < MIN_RECORDING_MS) {
        return null;
      }

      // Inspect captured PCM energy (peak > 0.01 or RMS > 0.002)
      const energy = analyzePcmSpeechEnergy(pcmChunks);
      if (energy.hasAudibleSpeech) {
        const wavBase64 = encodeChunksTo16kMonoWavBase64(
          pcmChunks,
          inputSampleRate
        );
        if (wavBase64) {
          return {
            base64: wavBase64,
            mimeType: 'audio/wav',
            durationMs,
            source: 'wav',
          };
        }
      }

      // If Web Audio captured PCM samples and they were silent, block submission (no hallucination)
      if (energy.totalSamples > 0) {
        return null;
      }

      // Automatic MediaRecorder fallback ONLY when AudioContext captured 0 PCM samples on mobile browsers
      if (mediaBlob && hasMeaningfulAudioBlob(mediaBlob.size)) {
        const blobBase64 = await blobToBase64(mediaBlob);
        if (blobBase64) {
          return {
            base64: blobBase64,
            mimeType: normalizeRecordedMimeType(
              mediaBlob.type || mediaRecorderMime
            ),
            durationMs,
            source: 'mediarecorder',
          };
        }
      }

      return null;
    },
    cancel: () => {
      if (stopped) return;
      stopped = true;
      try {
        if (mediaRecorder && mediaRecorder.state !== 'inactive') {
          mediaRecorder.stop();
        }
      } catch {
        // Ignore cancel errors
      }
      cleanupAudioNodesAndTracks();
    },
  };
}
