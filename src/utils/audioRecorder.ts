import { encodeChunksTo16kMonoWavBase64 } from './wavEncoder.ts';

export interface ActiveWavRecorder {
  stop: () => Promise<string>;
  cancel: () => void;
}

/**
 * Records microphone audio using Web Audio API (AudioContext) and encodes to
 * 16kHz mono 16-bit WAV base64 on stop. Reliable on Chrome, Android, and iOS Safari.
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

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext })
      .webkitAudioContext;

  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop());
    throw new Error('Web Audio API is unavailable on this device.');
  }

  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume();
  }

  const inputSampleRate = audioCtx.sampleRate || 44100;
  const source = audioCtx.createMediaStreamSource(stream);
  const processor = audioCtx.createScriptProcessor(4096, 1, 1);
  const zeroGain = audioCtx.createGain();
  zeroGain.gain.value = 0;

  const chunks: Float32Array[] = [];
  let stopped = false;

  processor.onaudioprocess = (event: AudioProcessingEvent) => {
    if (stopped) return;
    const channelData = event.inputBuffer.getChannelData(0);
    chunks.push(new Float32Array(channelData));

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

  const cleanup = () => {
    if (stopped) return;
    stopped = true;
    try {
      processor.disconnect();
      source.disconnect();
      zeroGain.disconnect();
    } catch {
      // Ignore disconnect errors
    }
    stream.getTracks().forEach((track) => track.stop());
    audioCtx.close().catch(() => {});
  };

  return {
    stop: async () => {
      cleanup();
      if (chunks.length === 0) {
        return '';
      }
      return encodeChunksTo16kMonoWavBase64(chunks, inputSampleRate);
    },
    cancel: () => {
      cleanup();
    },
  };
}
