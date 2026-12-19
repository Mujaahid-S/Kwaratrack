import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  EyeOff,
  FolderKanban,
  Loader2,
  Mic,
  Plus,
  Send,
  Square,
  ThumbsUp,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import {
  getReportPhotoUrls,
  getReportSummaryForLanguage,
  isReportCommunityVerified,
  isValidPhotoDataUrl,
} from '../shared/triageUtils.ts';
import type {
  AnalyzeRequestPayload,
  AnalyzeResponsePayload,
  CivicReport,
  GuideLanguageCode,
  KwaraLga,
  KwaraProject,
} from '../shared/types.ts';
import { requestPlainTranslation, triggerTtsWarmup } from '../utils/api.ts';
import {
  type ActiveWavRecorder,
  startWavRecorder,
} from '../utils/audioRecorder.ts';
import { handleMobileInputFocus } from '../utils/mobileKeyboard.ts';
import type { PlaybackPhase } from '../utils/speech.ts';
import { AiResultCard } from './AiResultCard.tsx';
import {
  type CardDisplayLanguage,
  CardLanguageToggle,
} from './CardLanguageToggle.tsx';
import { LinkedProjectBadge } from './LinkedProjectBadge.tsx';
import { ListenLanguageButton } from './ListenLanguageButton.tsx';

const MAX_RECORDING_SECONDS = 45;
const MAX_DRAFT_PHOTOS = 3;
const RING_RADIUS = 48;
const RING_CIRCUMFERENCE = 2 * Math.PI * RING_RADIUS;

interface SpeakTabProps {
  selectedLga: KwaraLga;
  deviceId: string;
  myReportIds: string[];
  reports: CivicReport[];
  projects: KwaraProject[];
  confirmedIds: string[];
  linkedProject: KwaraProject | null;
  attachedPhotoUrls: string[];
  isAnalyzing: boolean;
  analyzeError: string | null;
  hasPendingRetry: boolean;
  lastResult: AnalyzeResponsePayload | null;
  resultPlaybackPhase: PlaybackPhase;
  resultSpeechLang: GuideLanguageCode | null;
  speakingPulseReportId: string | null;
  pulsePlaybackPhase: PlaybackPhase;
  speakingPulseLang: GuideLanguageCode | null;
  isVerifyingPhoto: boolean;
  photoVerifyError: string | null;
  onOpenCameraForDraft: () => void;
  onRemoveDraftPhoto: (index: number) => void;
  onClearLinkedProject: () => void;
  onSubmitAnalyze: (payload: AnalyzeRequestPayload) => Promise<boolean>;
  onRetryAnalyze: () => Promise<void>;
  onDismissResult: () => void;
  onEditReport: (reportId: string, nextSummary: string) => Promise<void>;
  onDeleteReport: (reportId: string) => Promise<void>;
  onToggleConfirm: (reportId: string) => void;
  onSelectSpeakResultLanguage: (
    lang: GuideLanguageCode,
    editedSummaryOverride?: string | null
  ) => void;
  onStopSpeakResult: () => void;
  onSpeakPulseReportInLanguage: (
    report: CivicReport,
    lang: GuideLanguageCode
  ) => void;
  onStopSpeakPulse: () => void;
  onAddPhotoProofToReport: (reportId: string) => void;
  onReplacePhotoProofOnReport: (reportId: string) => void;
  onRetryPhotoProof: () => void;
  onViewInMyReports: (reportId: string) => void;
  onOpenLinkedProject: (projectId: string) => void;
}

export function SpeakTab({
  selectedLga,
  deviceId,
  myReportIds,
  reports,
  projects,
  confirmedIds,
  linkedProject,
  attachedPhotoUrls,
  isAnalyzing,
  analyzeError,
  hasPendingRetry,
  lastResult,
  resultPlaybackPhase,
  resultSpeechLang,
  speakingPulseReportId,
  pulsePlaybackPhase,
  speakingPulseLang,
  isVerifyingPhoto,
  photoVerifyError,
  onOpenCameraForDraft,
  onRemoveDraftPhoto,
  onClearLinkedProject,
  onSubmitAnalyze,
  onRetryAnalyze,
  onDismissResult,
  onEditReport,
  onDeleteReport,
  onToggleConfirm,
  onSelectSpeakResultLanguage,
  onStopSpeakResult,
  onSpeakPulseReportInLanguage,
  onStopSpeakPulse,
  onAddPhotoProofToReport,
  onReplacePhotoProofOnReport,
  onRetryPhotoProof,
  onViewInMyReports,
  onOpenLinkedProject,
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
  const [cardLangs, setCardLangs] = useState<
    Record<string, CardDisplayLanguage>
  >({});
  const [localTranslations, setLocalTranslations] = useState<
    Record<string, Partial<Record<GuideLanguageCode, string>>>
  >({});
  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>(
    {}
  );

  const recorderRef = useRef<ActiveWavRecorder | null>(null);
  const timerRef = useRef<number | null>(null);
  const isStoppingRef = useRef(false);
  const resultAnchorRef = useRef<HTMLDivElement | null>(null);

  const validDraftPhotos = attachedPhotoUrls.filter((url) =>
    isValidPhotoDataUrl(url)
  );
  const draftPhotoCount = validDraftPhotos.length;

  useEffect(() => {
    if (lastResult && resultAnchorRef.current) {
      resultAnchorRef.current.scrollIntoView({
        behavior: 'smooth',
        block: 'start',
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
        photoDataUrl: validDraftPhotos[0] ?? null,
        photoDataUrls: validDraftPhotos,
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
    validDraftPhotos,
    getReporterName,
    linkedProject?.id,
    onSubmitAnalyze,
    selectedLga,
  ]);

  const startRecording = useCallback(async () => {
    if (isAnalyzing || isRecording) return;
    setMicError(null);

    // Silently wake up 9jaLingo TTS container in the background while the citizen speaks
    triggerTtsWarmup();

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

    // Silently wake up 9jaLingo TTS container in the background on typed submission
    triggerTtsWarmup();

    const succeeded = await onSubmitAnalyze({
      text: cleaned,
      photoDataUrl: validDraftPhotos[0] ?? null,
      photoDataUrls: validDraftPhotos,
      lga: selectedLga,
      linkedProjectId: linkedProject?.id ?? null,
      reporterName: getReporterName(),
    });
    if (succeeded) {
      setTypedText('');
    }
  };

  const handleSelectPulseCardLanguage = async (
    report: CivicReport,
    lang: CardDisplayLanguage
  ) => {
    setCardLangs((prev) => ({ ...prev, [report.id]: lang }));
    if (lang === 'original') return;

    const existing =
      getReportSummaryForLanguage(report, lang) ||
      localTranslations[report.id]?.[lang];
    if (existing) return;

    setTranslatingIds((prev) => ({ ...prev, [report.id]: true }));
    try {
      const translated = await requestPlainTranslation(
        report.display_summary || report.formal_summary,
        lang,
        report.id
      );
      setLocalTranslations((prev) => ({
        ...prev,
        [report.id]: { ...(prev[report.id] || {}), [lang]: translated },
      }));
    } catch {
      // Keep original text if offline
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [report.id]: false }));
    }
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
        className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-5"
      >
        {/* Guided Banner directly above Mic when 1+ live photos are attached */}
        {draftPhotoCount > 0 && (
          <div
            role="status"
            className="rounded-xl bg-emerald-50 border border-emerald-200/90 px-3.5 py-2.5 text-xs font-semibold text-[#047857] leading-snug flex items-start gap-2"
          >
            <CheckCircle2
              className="w-4 h-4 text-[#047857] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <span>
              ✓ {draftPhotoCount} Live {draftPhotoCount === 1 ? 'Photo' : 'Photos'}{' '}
              Attached — Now tap Speak (or Type) to describe the issue and upload
            </span>
          </div>
        )}

        {/* Status line + Refined 76px Speak Mic Button */}
        <div className="flex flex-col items-center text-center">
          <p className="text-xs font-medium text-slate-500 whitespace-nowrap">
            {isRecording
              ? 'Listening... tap stop to upload'
              : isAnalyzing
              ? 'Recording report...'
              : 'Speak in English, Pidgin, Yoruba, or Hausa'}
          </p>

          {/* 76px Mic + Soft Translucent Halo + Thin 2px SVG Countdown Ring */}
          <div className="relative my-4 flex items-center justify-center w-[104px] h-[104px]">
            <svg
              className="absolute inset-0 w-[104px] h-[104px] -rotate-90 pointer-events-none"
              viewBox="0 0 104 104"
              aria-hidden="true"
            >
              <circle
                cx="52"
                cy="52"
                r={RING_RADIUS}
                fill="none"
                stroke="#E2E8F0"
                strokeWidth="2"
              />
              {isRecording && (
                <circle
                  cx="52"
                  cy="52"
                  r={RING_RADIUS}
                  fill="none"
                  stroke="#047857"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeDasharray={RING_CIRCUMFERENCE}
                  strokeDashoffset={strokeDashoffset}
                  className="transition-[stroke-dashoffset] duration-200 ease-linear"
                />
              )}
            </svg>

            <button
              type="button"
              disabled={isAnalyzing}
              onClick={handleMicTap}
              aria-label={
                isAnalyzing
                  ? 'Recording report'
                  : isRecording
                  ? `Stop recording and upload (${secondsLeft} seconds left)`
                  : 'Start voice recording'
              }
              className={`relative z-10 w-[76px] h-[76px] rounded-full ring-8 ring-emerald-500/10 flex flex-col items-center justify-center text-white shadow-sm transition-transform active:scale-95 cursor-pointer disabled:cursor-wait ${
                isRecording
                  ? 'bg-[#DC2626] hover:bg-[#B91C1C] ring-red-500/15'
                  : 'bg-[#047857] hover:bg-[#065F46]'
              }`}
            >
              {isAnalyzing ? (
                <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
              ) : isRecording ? (
                <Square className="w-5 h-5 fill-white" aria-hidden="true" />
              ) : (
                <Mic className="w-6 h-6" strokeWidth={2} aria-hidden="true" />
              )}
              <span className="text-[11px] font-semibold mt-0.5 font-mono-data leading-none">
                {isAnalyzing
                  ? 'Saving'
                  : isRecording
                  ? `${secondsLeft}s`
                  : 'Speak'}
              </span>
            </button>
          </div>

          {/* Live state feedback */}
          <div className="min-h-[18px] flex items-center justify-center gap-2">
            {isRecording ? (
              <div className="flex items-center gap-2">
                <div className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
                  {[0.4, 0.9, 0.6, 1, 0.5].map((mult, idx) => (
                    <span
                      key={idx}
                      className="w-1 rounded-full bg-[#047857] transition-transform duration-100"
                      style={{
                        height: `${Math.max(
                          4,
                          Math.round((0.25 + audioLevel * mult) * 14)
                        )}px`,
                      }}
                    />
                  ))}
                </div>
                <span className="text-xs font-semibold text-[#047857]">
                  Listening...
                </span>
              </div>
            ) : isAnalyzing ? (
              <span className="text-xs font-semibold text-[#047857]">
                Recording report...
              </span>
            ) : (
              <span className="text-xs text-slate-400 tabular-nums">
                Tap to record · Auto-sends on stop (45s max)
              </span>
            )}
          </div>
        </div>

        {/* Clean 2-Button Row: Live Photo (up to 3) + Soft Emerald Anonymous Toggle */}
        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            disabled={isAnalyzing || draftPhotoCount >= MAX_DRAFT_PHOTOS}
            onClick={onOpenCameraForDraft}
            className="min-h-[48px] px-3.5 rounded-xl border border-slate-200/90 bg-slate-50/70 hover:bg-emerald-50 hover:border-emerald-200 text-slate-800 text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-55"
          >
            <Camera
              className="w-4 h-4 text-[#047857] shrink-0"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <span className="whitespace-nowrap">
              {draftPhotoCount === 0
                ? 'Live Photo'
                : draftPhotoCount < MAX_DRAFT_PHOTOS
                ? `Add Photo (${draftPhotoCount}/${MAX_DRAFT_PHOTOS})`
                : `${MAX_DRAFT_PHOTOS}/${MAX_DRAFT_PHOTOS} Photos`}
            </span>
          </button>

          <button
            type="button"
            disabled={isAnalyzing}
            aria-pressed={isAnonymous}
            onClick={() => setIsAnonymous((prev) => !prev)}
            className={`min-h-[48px] px-3.5 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60 ${
              isAnonymous
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/70'
                : 'bg-slate-50/70 border-slate-200/90 text-slate-700 hover:bg-slate-100'
            }`}
          >
            {isAnonymous ? (
              <EyeOff
                className="w-4 h-4 text-[#047857] shrink-0"
                strokeWidth={1.9}
                aria-hidden="true"
              />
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
              enterKeyHint="done"
              value={nickname}
              onFocus={handleMobileInputFocus}
              onChange={(e) => setNickname(e.target.value)}
              placeholder="Optional label (e.g. Tanke Resident)"
              className="w-full min-h-[48px] px-4 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white transition-colors scroll-mb-28"
            />
          </div>
        )}

        {/* Multi-Photo Thumbnail Strip (up to 3 live stamped photos) */}
        {draftPhotoCount > 0 && (
          <div className="space-y-2">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
              <span className="tabular-nums">
                Stamped Evidence ({draftPhotoCount}/{MAX_DRAFT_PHOTOS})
              </span>
              <span className="text-[#047857]">Camera Verified</span>
            </div>
            <div className="grid grid-cols-3 gap-2.5">
              {validDraftPhotos.map((photoUrl, index) => (
                <div
                  key={`${index}-${photoUrl.slice(-16)}`}
                  className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100"
                >
                  <img
                    src={photoUrl}
                    alt={`Live stamped evidence ${index + 1}`}
                    referrerPolicy="no-referrer"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => onRemoveDraftPhoto(index)}
                    aria-label={`Remove attached photo ${index + 1}`}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-slate-950/80 text-white flex items-center justify-center hover:bg-slate-950 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {draftPhotoCount < MAX_DRAFT_PHOTOS && (
                <button
                  type="button"
                  disabled={isAnalyzing}
                  onClick={onOpenCameraForDraft}
                  className="aspect-[4/3] rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 hover:bg-emerald-50 text-[#047857] flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-4 h-4" aria-hidden="true" />
                  <span>Add Photo</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Subtle "Type instead" link & expandable form */}
        <div className="text-center">
          <button
            type="button"
            aria-expanded={showTypeBox}
            onClick={() => setShowTypeBox((prev) => !prev)}
            className="min-h-[44px] px-4 rounded-xl text-xs font-semibold text-slate-500 hover:text-[#047857] hover:bg-slate-50 transition-colors duration-150 ease-out cursor-pointer"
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
                enterKeyHint="send"
                value={typedText}
                onFocus={handleMobileInputFocus}
                onChange={(e) => setTypedText(e.target.value)}
                placeholder="Type your report or civic question..."
                className="w-full p-3.5 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white resize-none transition-colors scroll-mb-28"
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

        {/* Inline Retry Banner (preserves audio, text, and photos) */}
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
                Your recording, text, and photos are kept safe.
              </span>
            </span>
          </button>
        )}
      </section>

      {/* AI Triage Result Card (auto-scrolled into view) */}
      <div ref={resultAnchorRef} className="scroll-mt-20">
        {lastResult && (
          <AiResultCard
            result={lastResult}
            projects={projects}
            canEditReport={Boolean(
              lastResult.report &&
                lastResult.report.createdByDeviceId &&
                lastResult.report.createdByDeviceId === deviceId
            )}
            playbackPhase={resultPlaybackPhase}
            activeSpeechLang={resultSpeechLang}
            isVerifyingPhoto={isVerifyingPhoto}
            photoVerifyError={photoVerifyError}
            onSelectSpeakLanguage={onSelectSpeakResultLanguage}
            onStopSpeak={onStopSpeakResult}
            onEditReport={onEditReport}
            onDeleteReport={onDeleteReport}
            onAddPhotoProof={onAddPhotoProofToReport}
            onReplacePhotoProof={onReplacePhotoProofOnReport}
            onRetryPhotoProof={onRetryPhotoProof}
            onViewInMyReports={onViewInMyReports}
            onOpenLinkedProject={onOpenLinkedProject}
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
              className={`min-h-[40px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-colors duration-150 ease-out cursor-pointer ${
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
              className={`min-h-[40px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-colors duration-150 ease-out cursor-pointer ${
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
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 text-center space-y-3">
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
              const isOwnReport = Boolean(
                (report.createdByDeviceId &&
                  report.createdByDeviceId === deviceId) ||
                  myReportIds.includes(report.id)
              );
              const hasConfirmed = confirmedIds.includes(report.id);
              const isCommunityVerified = isReportCommunityVerified(report);
              const isPhotoMismatch =
                report.photo_verification === 'Photo Mismatch';
              const reportPhotos = getReportPhotoUrls(report);
              const isPulseAudioTarget = speakingPulseReportId === report.id;
              const selectedCardLang = cardLangs[report.id] || 'original';
              const cardSummaryText =
                selectedCardLang === 'original'
                  ? getReportSummaryForLanguage(report, 'original') ||
                    report.formal_summary
                  : getReportSummaryForLanguage(report, selectedCardLang) ||
                    localTranslations[report.id]?.[selectedCardLang] ||
                    report.display_summary ||
                    report.formal_summary;

              return (
                <article
                  key={report.id}
                  className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3.5"
                >
                  {/* Muted secondary metadata + 1 status pill */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs text-slate-500 leading-snug">
                        <span className="font-mono-data font-semibold text-slate-700">
                          {report.id}
                        </span>{' '}
                        · {report.lga}
                      </p>
                      <p className="text-[11px] font-medium text-slate-500">
                        Reported · Routed to relevant agency
                      </p>
                    </div>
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

                  {/* Bidirectional Linked Project Badge */}
                  {report.linked_project_id && (
                    <LinkedProjectBadge
                      projectId={report.linked_project_id}
                      projects={projects}
                      onOpenProject={onOpenLinkedProject}
                    />
                  )}

                  {/* Citizen-friendly summary (default: original language) + Simple English / Language toggle */}
                  <div className="space-y-2">
                    <p className="text-[15px] font-medium text-slate-900 leading-relaxed">
                      {cardSummaryText}
                    </p>
                    <CardLanguageToggle
                      selectedLang={selectedCardLang}
                      isTranslating={Boolean(translatingIds[report.id])}
                      onSelectLanguage={(lang) =>
                        void handleSelectPulseCardLanguage(report, lang)
                      }
                    />
                  </div>

                  {/* Community Verified or Mismatch Flag */}
                  {isCommunityVerified && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#047857]">
                      <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>Community Verified</span>
                    </div>
                  )}

                  {isPhotoMismatch && (
                    <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
                      <AlertTriangle
                        className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5"
                        aria-hidden="true"
                      />
                      <span>
                        <strong className="font-semibold">Photo Mismatch:</strong>{' '}
                        {report.photo_reason ||
                          'Attached photo does not match the reported issue.'}
                      </span>
                    </div>
                  )}

                  {reportPhotos.length === 1 && (
                    <img
                      src={reportPhotos[0]}
                      alt={`Stamped proof for ${report.id}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-full h-40 object-cover rounded-xl border border-slate-200/80 bg-slate-100"
                    />
                  )}

                  {reportPhotos.length > 1 && (
                    <div
                      className={`grid gap-2 ${
                        reportPhotos.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                      }`}
                    >
                      {reportPhotos.map((photoUrl, idx) => (
                        <img
                          key={`${report.id}-photo-${idx}`}
                          src={photoUrl}
                          alt={`Stamped proof ${idx + 1} for ${report.id}`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="w-full h-28 object-cover rounded-xl border border-slate-200/80 bg-slate-100"
                        />
                      ))}
                    </div>
                  )}

                  {report.official_reply && (
                    <div className="rounded-xl bg-slate-50/80 border border-slate-200/65 px-3.5 py-3 text-xs leading-relaxed text-slate-600">
                      <span className="font-semibold text-slate-900">
                        Agency update:{' '}
                      </span>
                      {report.official_reply}
                    </div>
                  )}

                  {/* Action Row — guaranteed single-line fit at 375px */}
                  <div className="pt-1 flex items-center justify-between gap-1.5">
                    {isOwnReport ? (
                      <span className="min-h-[44px] px-3 rounded-xl bg-emerald-50/80 border border-emerald-200/70 text-[#047857] text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                        <span>Your Report</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        aria-pressed={hasConfirmed}
                        aria-label={`Confirm issue ${report.id}, currently ${report.confirmations} confirmations`}
                        onClick={() => onToggleConfirm(report.id)}
                        className={`min-h-[44px] px-3 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 ease-out cursor-pointer ${
                          hasConfirmed
                            ? 'bg-[#047857] border-[#047857] text-white'
                            : 'bg-slate-50/70 border-slate-200/85 text-slate-800 hover:bg-emerald-50 hover:border-emerald-200'
                        }`}
                      >
                        <ThumbsUp className="w-3.5 h-3.5 shrink-0" strokeWidth={1.9} aria-hidden="true" />
                        <span className="tabular-nums whitespace-nowrap">
                          Me Too · {Math.max(1, report.confirmations)}
                        </span>
                      </button>
                    )}

                    <div className="flex items-center gap-1 shrink-0">
                      <ListenLanguageButton
                        variant="compact"
                        align="right"
                        playbackPhase={
                          isPulseAudioTarget ? pulsePlaybackPhase : 'idle'
                        }
                        activeLanguage={
                          isPulseAudioTarget ? speakingPulseLang : null
                        }
                        ariaLabel={`Listen to ${report.id}`}
                        stopAriaLabel={`Stop audio for ${report.id}`}
                        onSelectLanguage={(lang) =>
                          onSpeakPulseReportInLanguage(report, lang)
                        }
                        onStop={onStopSpeakPulse}
                      />

                      <button
                        type="button"
                        onClick={() => onViewInMyReports(report.id)}
                        className="min-h-[44px] px-2 rounded-xl text-xs font-semibold text-slate-500 hover:text-[#047857] hover:bg-slate-50 transition-colors duration-150 ease-out cursor-pointer whitespace-nowrap shrink-0"
                      >
                        Track ID
                      </button>
                    </div>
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
