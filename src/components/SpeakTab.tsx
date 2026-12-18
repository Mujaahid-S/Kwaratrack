import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  EyeOff,
  FolderKanban,
  Loader2,
  Mic,
  Send,
  Square,
  ThumbsUp,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { SAMPLE_PROMPTS } from '../shared/kwaraData.ts';
import { isValidPhotoDataUrl } from '../shared/triageUtils.ts';
import type {
  AnalyzeRequestPayload,
  AnalyzeResponsePayload,
  CivicReport,
  KwaraLga,
  KwaraProject,
} from '../shared/types.ts';
import {
  type ActiveWavRecorder,
  startWavRecorder,
} from '../utils/audioRecorder.ts';
import type { PlaybackPhase } from '../utils/speech.ts';
import { AiResultCard } from './AiResultCard.tsx';

const MAX_RECORDING_SECONDS = 45;
const RING_RADIUS = 56;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface SpeakTabProps {
  selectedLga: KwaraLga;
  reports: CivicReport[];
  confirmedIds: string[];
  linkedProject: KwaraProject | null;
  attachedPhotoUrl: string | null;
  isAnalyzing: boolean;
  analyzeError: string | null;
  hasPendingRetry: boolean;
  lastResult: AnalyzeResponsePayload | null;
  resultPlaybackPhase: PlaybackPhase;
  isVerifyingPhoto: boolean;
  photoVerifyError: string | null;
  onOpenCameraForDraft: () => void;
  onRemoveDraftPhoto: () => void;
  onClearLinkedProject: () => void;
  onSubmitAnalyze: (payload: AnalyzeRequestPayload) => Promise<void>;
  onRetryAnalyze: () => Promise<void>;
  onDismissResult: () => void;
  onToggleConfirm: (reportId: string) => void;
  onToggleSpeak: (text: string) => void;
  onAddPhotoProofToReport: (reportId: string) => void;
  onRetryPhotoProof: () => void;
  onViewInMyReports: (reportId: string) => void;
}

export function SpeakTab({
  selectedLga,
  reports,
  confirmedIds,
  linkedProject,
  attachedPhotoUrl,
  isAnalyzing,
  analyzeError,
  hasPendingRetry,
  lastResult,
  resultPlaybackPhase,
  isVerifyingPhoto,
  photoVerifyError,
  onOpenCameraForDraft,
  onRemoveDraftPhoto,
  onClearLinkedProject,
  onSubmitAnalyze,
  onRetryAnalyze,
  onDismissResult,
  onToggleConfirm,
  onToggleSpeak,
  onAddPhotoProofToReport,
  onRetryPhotoProof,
  onViewInMyReports,
}: SpeakTabProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(MAX_RECORDING_SECONDS);
  const [audioLevel, setAudioLevel] = useState(0);
  const [micError, setMicError] = useState<string | null>(null);

  const [isAnonymous, setIsAnonymous] = useState(true);
  const [nickname, setNickname] = useState('');
  const [showTypeBox, setShowTypeBox] = useState(false);
  const [typedText, setTypedText] = useState('');

  const [pulseScope, setPulseScope] = useState<'lga' | 'all'>('lga');

  const recorderRef = useRef<ActiveWavRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const isStoppingRef = useRef(false);
  const resultAnchorRef = useRef<HTMLDivElement | null>(null);

  // Smoothly scroll the AI Result Card into view when a new result arrives
  useEffect(() => {
    if (lastResult && resultAnchorRef.current) {
      resultAnchorRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }
  }, [lastResult]);

  const getReporterName = useCallback(() => {
    if (isAnonymous) return 'Anonymous';
    const trimmed = nickname.trim();
    return trimmed ? trimmed : 'Anonymous';
  }, [isAnonymous, nickname]);

  const stopRecordingAndSend = useCallback(async () => {
    if (isStoppingRef.current) return;
    isStoppingRef.current = true;

    if (timerRef.current !== null) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    const activeRecorder = recorderRef.current;
    recorderRef.current = null;
    setIsRecording(false);
    setAudioLevel(0);
    setSecondsLeft(MAX_RECORDING_SECONDS);

    if (!activeRecorder) {
      isStoppingRef.current = false;
      return;
    }

    try {
      const wavBase64 = await activeRecorder.stop();
      if (!wavBase64) {
        setMicError(
          'No audio captured. Tap the mic and speak clearly, or type instead.'
        );
        isStoppingRef.current = false;
        return;
      }

      await onSubmitAnalyze({
        audioBase64Wav: wavBase64,
        photoDataUrl: attachedPhotoUrl,
        lga: selectedLga,
        linkedProjectId: linkedProject?.id ?? null,
        reporterName: getReporterName(),
      });
    } catch {
      setMicError(
        'Could not process audio recording. Please try again or type instead.'
      );
    } finally {
      isStoppingRef.current = false;
    }
  }, [
    attachedPhotoUrl,
    getReporterName,
    linkedProject?.id,
    onSubmitAnalyze,
    selectedLga,
  ]);

  const startRecording = useCallback(async () => {
    if (isAnalyzing || isRecording) return;
    setMicError(null);

    try {
      const recorder = await startWavRecorder((level) => {
        setAudioLevel(level);
      });
      recorderRef.current = recorder;
      setIsRecording(true);
      setSecondsLeft(MAX_RECORDING_SECONDS);

      const startedAt = Date.now();
      timerRef.current = window.setInterval(() => {
        const elapsed = Math.floor((Date.now() - startedAt) / 1000);
        const remaining = Math.max(0, MAX_RECORDING_SECONDS - elapsed);
        setSecondsLeft(remaining);
        if (remaining <= 0) {
          void stopRecordingAndSend();
        }
      }, 250);
    } catch {
      setMicError(
        'Microphone access was denied or unavailable. Allow mic access or use "Type instead".'
      );
    }
  }, [isAnalyzing, isRecording, stopRecordingAndSend]);

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearInterval(timerRef.current);
      }
      if (recorderRef.current) {
        recorderRef.current.cancel();
        recorderRef.current = null;
      }
    };
  }, []);

  const handleMicTap = () => {
    if (isAnalyzing) return;
    if (isRecording) {
      void stopRecordingAndSend();
    } else {
      void startRecording();
    }
  };

  const handleTypedSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = typedText.trim();
    if (!cleaned || isAnalyzing) return;
    setMicError(null);
    await onSubmitAnalyze({
      text: cleaned,
      photoDataUrl: attachedPhotoUrl,
      lga: selectedLga,
      linkedProjectId: linkedProject?.id ?? null,
      reporterName: getReporterName(),
    });
  };

  const handleSampleClick = async (sampleText: string) => {
    if (isAnalyzing || isRecording) return;
    setMicError(null);
    setTypedText(sampleText);
    await onSubmitAnalyze({
      text: sampleText,
      photoDataUrl: attachedPhotoUrl,
      lga: selectedLga,
      linkedProjectId: linkedProject?.id ?? null,
      reporterName: getReporterName(),
    });
  };

  const progressFraction = isRecording
    ? secondsLeft / MAX_RECORDING_SECONDS
    : 1;
  const strokeDashoffset = RING_CIRCUMFERENCE * (1 - progressFraction);

  const pulseReports = reports.filter((r) =>
    pulseScope === 'all' ? true : r.lga === selectedLga
  );

  return (
    <div className="space-y-6">
      {/* Dismissible Linked Project Banner above the Mic hero card */}
      {linkedProject && (
        <div className="bg-emerald-50/90 border border-emerald-200 rounded-2xl px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <FolderKanban
              className="w-4 h-4 text-[#047857] shrink-0"
              aria-hidden="true"
            />
            <p className="text-xs text-slate-800 truncate">
              <span className="font-semibold text-[#047857]">Linked to: </span>
              {linkedProject.title}
            </p>
          </div>
          <button
            type="button"
            onClick={onClearLinkedProject}
            aria-label="Remove linked project"
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-[#047857] hover:bg-emerald-100 shrink-0 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Calm Voice-First Hero Card */}
      <section
        aria-label="Voice reporting console"
        className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 space-y-5"
      >
        {/* Status line + Primary Pulsing Mic */}
        <div className="flex flex-col items-center text-center">
          <p className="text-xs font-medium text-slate-500">
            {isRecording
              ? 'Listening... tap stop to send'
              : isAnalyzing
              ? 'Routing to agency...'
              : 'Report an issue in English, Pidgin, Yoruba, or Hausa'}
          </p>

          {/* Mic + 45s SVG Countdown Ring */}
          <div className="relative my-5 flex items-center justify-center w-36 h-36">
            {!isRecording && !isAnalyzing && (
              <span
                aria-hidden="true"
                className="absolute w-28 h-28 rounded-full bg-[#047857]/18 mic-pulse-ring pointer-events-none"
              />
            )}

            <svg
              className="absolute inset-0 w-36 h-36 -rotate-90 pointer-events-none"
              viewBox="0 0 128 128"
              aria-hidden="true"
            >
              <circle
                cx="64"
                cy="64"
                r={RING_RADIUS}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="4.5"
              />
              <circle
                cx="64"
                cy="64"
                r={RING_RADIUS}
                fill="none"
                stroke={isRecording ? '#DC2626' : '#047857'}
                strokeWidth="4.5"
                strokeLinecap="round"
                strokeDasharray={RING_CIRCUMFERENCE}
                strokeDashoffset={strokeDashoffset}
                className="transition-[stroke-dashoffset] duration-200 ease-linear"
              />
            </svg>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={handleMicTap}
              aria-label={
                isAnalyzing
                  ? 'Routing to agency'
                  : isRecording
                  ? `Stop recording and send (${secondsLeft} seconds left)`
                  : 'Start voice recording'
              }
              className={`relative z-10 w-24 h-24 rounded-full flex flex-col items-center justify-center text-white shadow-md transition-transform active:scale-95 cursor-pointer disabled:cursor-wait ${
                isRecording
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C]'
                  : 'bg-[#047857] hover:bg-[#065F46]'
              }`}
            >
              {isAnalyzing ? (
                <Loader2 className="w-8 h-8 animate-spin" aria-hidden="true" />
              ) : isRecording ? (
                <Square className="w-7 h-7 fill-white" aria-hidden="true" />
              ) : (
                <Mic className="w-8 h-8" strokeWidth={2} aria-hidden="true" />
              )}
              <span className="text-[11px] font-semibold mt-1 font-mono-data">
                {isAnalyzing
                  ? 'Routing'
                  : isRecording
                  ? `${secondsLeft}s`
                  : 'Speak'}
              </span>
            </button>
          </div>

          {/* Live state feedback */}
          <div className="min-h-[20px] flex items-center justify-center gap-2">
            {isRecording ? (
              <div className="flex items-center gap-2">
                <div className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
                  {[0.4, 0.9, 0.6, 1, 0.5].map((mult, idx) => (
                    <span
                      key={idx}
                      className="w-1 rounded-full bg-[#DC2626] transition-transform duration-100"
                      style={{
                        height: `${Math.max(
                          4,
                          Math.round((0.25 + audioLevel * mult) * 14)
                        )}px`,
                      }}
                    />
                  ))}
                </div>
                <span className="text-xs font-semibold text-[#DC2626]">
                  Listening...
                </span>
              </div>
            ) : isAnalyzing ? (
              <span className="text-xs font-semibold text-[#047857]">
                Routing to agency...
              </span>
            ) : (
              <span className="text-xs text-slate-400 tabular-nums">
                Tap to record · Auto-sends on stop (45s max)
              </span>
            )}
          </div>
        </div>

        {/* Clean 2-Button Row: Live Photo + Anonymous */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isAnalyzing}
            onClick={onOpenCameraForDraft}
            className="min-h-[48px] px-3.5 rounded-xl border border-slate-200/90 bg-slate-50/70 hover:bg-emerald-50 hover:border-emerald-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
          >
            <Camera
              className="w-4 h-4 text-[#047857] shrink-0"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap">
              {attachedPhotoUrl ? 'Retake Photo' : 'Live Photo'}
            </span>
          </button>

          <button
            type="button"
            disabled={isAnalyzing}
            aria-pressed={isAnonymous}
            onClick={() => setIsAnonymous((prev) => !prev)}
            className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
              isAnonymous
                ? 'bg-slate-900 border-slate-900 text-white'
                : 'bg-slate-50/70 border-slate-200/90 text-slate-800 hover:bg-slate-100'
            }`}
          >
            {isAnonymous ? (
              <EyeOff className="w-4 h-4 shrink-0" strokeWidth={1.9} aria-hidden="true" />
            ) : (
              <User
                className="w-4 h-4 text-[#047857] shrink-0"
                strokeWidth={1.9}
                aria-hidden="true"
              />
            )}
            <span className="whitespace-nowrap">
              {isAnonymous ? 'Anonymous' : 'With Name'}
            </span>
          </button>
        </div>

        {/* Optional Nickname Input when Anonymous is toggled off */}
        {!isAnonymous && (
          <div>
            <label htmlFor="citizen-nickname" className="sr-only">
              Optional nickname
            </label>
            <input
              id="citizen-nickname"
              type="text"
              maxLength={48}
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Optional label (e.g. Tanke Resident)"
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white transition-colors"
            />
          </div>
        )}

        {/* Attached Stamped Live Photo Preview */}
        {attachedPhotoUrl && isValidPhotoDataUrl(attachedPhotoUrl) && (
          <div className="relative rounded-xl overflow-hidden border border-slate-200/80 bg-slate-900">
            <img
              src={attachedPhotoUrl}
              alt="Live stamped evidence preview"
              referrerPolicy="no-referrer"
              className="w-full h-36 object-cover"
            />
            <button
              type="button"
              onClick={onRemoveDraftPhoto}
              aria-label="Remove attached photo"
              className="absolute top-2.5 right-2.5 min-h-[36px] min-w-[36px] rounded-full bg-slate-950/80 text-white flex items-center justify-center hover:bg-slate-950 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {/* Subtle "Type instead" link & expandable form */}
        <div className="text-center">
          <button
            type="button"
            aria-expanded={showTypeBox}
            onClick={() => setShowTypeBox((prev) => !prev)}
            className="min-h-[40px] px-3 text-xs font-semibold text-slate-500 hover:text-[#047857] transition-colors cursor-pointer"
          >
            {showTypeBox ? 'Hide text input' : 'Type instead'}
          </button>

          {showTypeBox && (
            <form onSubmit={handleTypedSubmit} className="mt-2 space-y-3 text-left">
              <label htmlFor="civic-message-input" className="sr-only">
                Describe the issue or ask a civic question
              </label>
              <textarea
                id="civic-message-input"
                rows={3}
                value={typedText}
                onChange={(e) => setTypedText(e.target.value)}
                placeholder="Type your report or civic question..."
                className="w-full p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white resize-none transition-colors"
              />
              <button
                type="submit"
                disabled={isAnalyzing || !typedText.trim()}
                className="w-full min-h-[48px] px-4 rounded-xl bg-[#047857] hover:bg-[#065F46] disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Send className="w-4 h-4" aria-hidden="true" />
                <span>Send Report</span>
              </button>
            </form>
          )}
        </div>

        {/* Clean 2x2 Grid of Quick Test Scenarios */}
        <div className="pt-4 border-t border-slate-100 space-y-3">
          <p className="text-xs font-semibold text-slate-500">
            Quick test scenarios
          </p>
          <div className="grid grid-cols-2 gap-3">
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.id}
                type="button"
                disabled={isAnalyzing || isRecording}
                onClick={() => void handleSampleClick(sample.text)}
                className="min-h-[56px] px-3 py-2.5 rounded-xl border border-slate-200/80 bg-slate-50/60 hover:bg-emerald-50/70 hover:border-emerald-200 text-left transition-colors cursor-pointer disabled:opacity-55"
              >
                <span className="block text-xs font-semibold text-slate-900 leading-snug">
                  {sample.label}
                </span>
                <span className="block text-[11px] text-slate-500 mt-0.5 truncate">
                  {sample.languageHint}
                </span>
              </button>
            ))}
          </div>
        </div>

        {/* Inline Mic Permission Error */}
        {micError && (
          <div
            role="alert"
            className="rounded-xl bg-amber-50 border border-amber-200 px-3.5 py-3 text-xs leading-relaxed text-amber-900 flex items-start gap-2.5"
          >
            <AlertTriangle
              className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>{micError}</span>
          </div>
        )}

        {/* Inline Retry Banner (preserves audio, text, and photo) */}
        {analyzeError && (
          <button
            type="button"
            role="alert"
            onClick={() => {
              if (hasPendingRetry) {
                void onRetryAnalyze();
              }
            }}
            className="w-full min-h-[52px] px-4 py-3 rounded-xl bg-amber-50 hover:bg-amber-100/80 border border-amber-200 text-amber-950 text-left flex items-center gap-3 transition-colors cursor-pointer"
          >
            <AlertTriangle
              className="w-4 h-4 text-amber-700 shrink-0"
              aria-hidden="true"
            />
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold leading-tight">
                {analyzeError}
              </span>
              <span className="block text-[11px] text-amber-800 mt-0.5 truncate">
                Your recording, text, and photo are kept safe.
              </span>
            </span>
          </button>
        )}
      </section>

      {/* AI Triage Result Card (auto-scrolled into view) */}
      <div ref={resultAnchorRef}>
        {lastResult && (
          <AiResultCard
            result={lastResult}
            playbackPhase={resultPlaybackPhase}
            isVerifyingPhoto={isVerifyingPhoto}
            photoVerifyError={photoVerifyError}
            onToggleSpeak={onToggleSpeak}
            onAddPhotoProof={onAddPhotoProofToReport}
            onRetryPhotoProof={onRetryPhotoProof}
            onViewInMyReports={onViewInMyReports}
            onDismiss={onDismissResult}
          />
        )}
      </div>

      {/* Live LGA Community Pulse */}
      <section aria-label="Community Pulse" className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="font-display font-bold text-base text-slate-900 truncate">
              {pulseScope === 'all' ? 'All Kwara Pulse' : `${selectedLga} Pulse`}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {pulseReports.length}{' '}
              {pulseReports.length === 1 ? 'active report' : 'active reports'}
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Community pulse area filter"
            className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/80 shrink-0"
          >
            <button
              type="button"
              role="tab"
              aria-selected={pulseScope === 'lga'}
              onClick={() => setPulseScope('lga')}
              className={`min-h-[38px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                pulseScope === 'lga'
                  ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              This LGA
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={pulseScope === 'all'}
              onClick={() => setPulseScope('all')}
              className={`min-h-[38px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
                pulseScope === 'all'
                  ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                  : 'text-slate-500 hover:text-slate-900'
              }`}
            >
              All Kwara
            </button>
          </div>
        </div>

        {pulseReports.length === 0 ? (
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-6 text-center space-y-3">
            <p className="text-sm font-semibold text-slate-900">
              No active issues in {selectedLga} yet
            </p>
            <p className="text-xs leading-relaxed text-slate-500">
              Use the voice button above to log an issue, or browse reports across
              Kwara State.
            </p>
            <button
              type="button"
              onClick={() => setPulseScope('all')}
              className="min-h-[48px] px-5 rounded-xl bg-emerald-50 hover:bg-emerald-100 text-[#047857] text-xs font-semibold cursor-pointer transition-colors"
            >
              Show All Kwara Issues
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {pulseReports.map((report) => {
              const hasConfirmed = confirmedIds.includes(report.id);
              const isCommunityVerified = report.confirmations >= 5;
              const hasValidPhoto =
                report.photo_data_url && isValidPhotoDataUrl(report.photo_data_url);

              return (
                <article
                  key={report.id}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 space-y-4"
                >
                  {/* Muted secondary metadata + 1 understated status pill */}
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-slate-500 leading-snug">
                      <span className="font-mono-data font-semibold text-slate-700">
                        {report.id}
                      </span>{' '}
                      · {report.lga} · {report.agency}
                    </p>
                    <span
                      className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 whitespace-nowrap ${
                        report.status === 'Resolved'
                          ? 'bg-emerald-50 text-[#047857]'
                          : report.status === 'In Progress'
                          ? 'bg-blue-50 text-blue-700'
                          : report.status === 'Verified'
                          ? 'bg-emerald-50 text-[#047857]'
                          : 'bg-slate-100 text-slate-600'
                      }`}
                    >
                      {report.status}
                    </span>
                  </div>

                  {/* Formal summary */}
                  <p className="text-[15px] font-medium text-slate-900 leading-relaxed">
                    {report.formal_summary}
                  </p>

                  {/* Optional understated Community Verified indicator */}
                  {isCommunityVerified && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Community Verified</span>
                    </div>
                  )}

                  {hasValidPhoto && report.photo_data_url && (
                    <img
                      src={report.photo_data_url}
                      alt={`Stamped proof for ${report.id}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-40 object-cover rounded-xl border border-slate-200/80"
                    />
                  )}

                  {report.official_reply && (
                    <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
                      <span className="font-semibold text-slate-900">
                        Agency update:{' '}
                      </span>
                      {report.official_reply}
                    </div>
                  )}

                  {/* Action Row */}
                  <div className="pt-1 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      aria-pressed={hasConfirmed}
                      aria-label={`Confirm issue ${report.id}, currently ${report.confirmations} confirmations`}
                      onClick={() => onToggleConfirm(report.id)}
                      className={`min-h-[48px] px-4 rounded-xl border text-xs font-semibold flex items-center gap-2 transition-colors cursor-pointer ${
                        hasConfirmed
                          ? 'bg-[#047857] border-[#047857] text-white'
                          : 'bg-slate-50/70 border-slate-200/90 text-slate-800 hover:bg-emerald-50 hover:border-emerald-200'
                      }`}
                    >
                      <ThumbsUp className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
                      <span className="tabular-nums">
                        Me Too (+{report.confirmations})
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onViewInMyReports(report.id)}
                      className="min-h-[48px] px-3.5 rounded-xl text-xs font-semibold text-slate-500 hover:text-[#047857] hover:bg-slate-50 transition-colors cursor-pointer"
                    >
                      Track ID
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
