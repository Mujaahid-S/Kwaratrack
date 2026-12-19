import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  HelpCircle,
  Loader2,
  Pencil,
  RefreshCw,
  ShieldAlert,
  Trash2,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getReportPhotoUrls,
  getReportSummaryForLanguage,
} from '../shared/triageUtils.ts';
import type {
  AnalyzeResponsePayload,
  GuideLanguageCode,
  KwaraProject,
  VoicePlaybackMeta,
} from '../shared/types.ts';
import { requestPlainTranslation } from '../utils/api.ts';
import { handleMobileInputFocus } from '../utils/mobileKeyboard.ts';
import type { PlaybackPhase } from '../utils/speech.ts';
import {
  type CardDisplayLanguage,
  CardLanguageToggle,
} from './CardLanguageToggle.tsx';
import { LinkedProjectBadge } from './LinkedProjectBadge.tsx';
import { ListenLanguageButton } from './ListenLanguageButton.tsx';

interface AiResultCardProps {
  result: AnalyzeResponsePayload;
  projects: KwaraProject[];
  canEditReport: boolean;
  playbackPhase: PlaybackPhase;
  activeSpeechLang?: GuideLanguageCode | null;
  voiceMeta?: VoicePlaybackMeta | null;
  isVerifyingPhoto: boolean;
  photoVerifyError: string | null;
  onSelectSpeakLanguage: (
    lang: GuideLanguageCode,
    editedSummaryOverride?: string | null
  ) => void;
  onStopSpeak: () => void;
  onEditReport: (reportId: string, nextSummary: string) => Promise<void>;
  onDeleteReport: (reportId: string) => Promise<void>;
  onAddPhotoProof: (reportId: string) => void;
  onReplacePhotoProof: (reportId: string) => void;
  onRetryPhotoProof?: () => void;
  onViewInMyReports: (reportId: string) => void;
  onOpenLinkedProject: (projectId: string) => void;
  onDismiss: () => void;
}

export function AiResultCard({
  result,
  projects,
  canEditReport,
  playbackPhase,
  activeSpeechLang = null,
  voiceMeta = null,
  isVerifyingPhoto,
  photoVerifyError,
  onSelectSpeakLanguage,
  onStopSpeak,
  onEditReport,
  onDeleteReport,
  onAddPhotoProof,
  onReplacePhotoProof,
  onRetryPhotoProof,
  onViewInMyReports,
  onOpenLinkedProject,
  onDismiss,
}: AiResultCardProps) {
  const { triage, report, boostedExisting, already_confirmed } = result;
  const isNoSpeech = triage.intent === 'NO_SPEECH';
  const isQuestion = triage.intent === 'CIVIC_QUESTION';
  const isUnconstructive =
    !isNoSpeech &&
    (triage.intent === 'UNCONSTRUCTIVE' ||
      triage.classification === 'Unconstructive');
  const isActionable = triage.intent === 'REPORT_ISSUE' && report !== null;

  const [isEditing, setIsEditing] = useState(false);
  const [editDraft, setEditDraft] = useState(
    report?.display_summary || report?.formal_summary || triage.formal_summary || ''
  );
  const [hasBeenEdited, setHasBeenEdited] = useState(false);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const [displayLang, setDisplayLang] = useState<CardDisplayLanguage>('original');
  const [localTranslations, setLocalTranslations] = useState<
    Partial<Record<GuideLanguageCode, string>>
  >({});
  const [isTranslating, setIsTranslating] = useState(false);

  useEffect(() => {
    setIsEditing(false);
    setHasBeenEdited(false);
    setEditError(null);
    setConfirmingDelete(false);
    setIsDeleting(false);
    setDisplayLang('original');
    setLocalTranslations({});
    setIsTranslating(false);
    setEditDraft(
      report?.display_summary || report?.formal_summary || triage.formal_summary || ''
    );
  }, [report?.id, triage.formal_summary]);

  const statusConfig = isNoSpeech
    ? {
        Icon: AlertTriangle,
        title: 'No Speech Detected',
        accentText: 'text-amber-700',
        iconBg: 'bg-amber-50',
      }
    : isQuestion
    ? {
        Icon: HelpCircle,
        title: 'Civic Info Desk',
        accentText: 'text-[#047857]',
        iconBg: 'bg-emerald-50',
      }
    : isUnconstructive
    ? {
        Icon: ShieldAlert,
        title: 'Submission Reviewed',
        accentText: 'text-amber-700',
        iconBg: 'bg-amber-50',
      }
    : {
        Icon: CheckCircle2,
        title: already_confirmed
          ? 'Already Confirmed'
          : boostedExisting
          ? 'Priority Boosted ✓'
          : 'Report Uploaded ✓',
        accentText: 'text-[#047857]',
        iconBg: 'bg-emerald-50',
      };

  const StatusIcon = statusConfig.Icon;
  const photoUrls = report ? getReportPhotoUrls(report) : [];
  const isPhotoMismatch = report?.photo_verification === 'Photo Mismatch';

  const handleSelectDisplayLang = async (lang: CardDisplayLanguage) => {
    setDisplayLang(lang);
    if (!report || lang === 'original') return;

    const existing =
      getReportSummaryForLanguage(report, lang) || localTranslations[lang];
    if (existing) return;

    const sourceText = report.display_summary || report.formal_summary;
    setIsTranslating(true);
    try {
      const translated = await requestPlainTranslation(
        sourceText,
        lang,
        report.id
      );
      setLocalTranslations((prev) => ({ ...prev, [lang]: translated }));
    } catch {
      // Fall back quietly to original/formal summary
    } finally {
      setIsTranslating(false);
    }
  };

  const summaryTextToShow = report
    ? displayLang === 'original'
      ? getReportSummaryForLanguage(report, 'original') || report.formal_summary
      : getReportSummaryForLanguage(report, displayLang) ||
        localTranslations[displayLang] ||
        report.display_summary ||
        report.formal_summary
    : '';

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!report) return;
    const cleaned = editDraft.trim();
    if (cleaned.length < 3) {
      setEditError('Please enter at least 3 characters.');
      return;
    }
    setIsSavingEdit(true);
    setEditError(null);
    try {
      await onEditReport(report.id, cleaned);
      setHasBeenEdited(true);
      setDisplayLang('original');
      setLocalTranslations({});
      setIsEditing(false);
    } catch {
      setEditError('Could not save your update. Please try again.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!report || isDeleting) return;
    setIsDeleting(true);
    try {
      await onDeleteReport(report.id);
    } catch {
      setIsDeleting(false);
      setConfirmingDelete(false);
    }
  };

  return (
    <section
      aria-label="Report Receipt and AI Triage Result"
      className="bg-white rounded-2xl border-2 border-emerald-200/90 shadow-[0_4px_16px_rgba(4,120,87,0.08)] p-5 space-y-4"
    >
      {/* Header Row with Dismiss X */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl ${statusConfig.iconBg} flex items-center justify-center shrink-0`}
          >
            <StatusIcon
              className={`w-5 h-5 ${statusConfig.accentText}`}
              strokeWidth={2.2}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-base text-slate-900 leading-tight">
              {statusConfig.title}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {triage.detected_lga} · {triage.detected_language}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Dismiss receipt and start new report"
          className="min-h-[40px] min-w-[40px] -mt-1 -mr-1.5 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Warm 2-sentence reply in citizen's language */}
      <p className="text-[15px] leading-relaxed text-slate-800">
        {triage.citizen_reply}
      </p>

      {/* Recorded Report Summary + Language Toggle + Inline Edit & Delete */}
      {isActionable && report && (
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-semibold text-slate-500">
              Recorded report summary
            </span>
            {canEditReport && !isEditing && (
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    setEditDraft(report.display_summary || report.formal_summary);
                    setEditError(null);
                    setConfirmingDelete(false);
                    setIsEditing(true);
                  }}
                  aria-label={`Edit report ${report.id}`}
                  className="min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-[#047857] hover:bg-emerald-50 inline-flex items-center gap-1 transition-colors duration-150 ease-out cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                  <span>Edit</span>
                </button>

                {confirmingDelete ? (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => void handleConfirmDelete()}
                      className="min-h-[38px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                    >
                      {isDeleting ? (
                        <Loader2 className="w-3 h-3 animate-spin" aria-hidden="true" />
                      ) : (
                        <Trash2 className="w-3 h-3" strokeWidth={1.9} aria-hidden="true" />
                      )}
                      <span>Confirm</span>
                    </button>
                    <button
                      type="button"
                      disabled={isDeleting}
                      onClick={() => setConfirmingDelete(false)}
                      className="min-h-[38px] px-2 rounded-lg text-xs font-semibold text-slate-500 hover:bg-slate-200/70 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmingDelete(true)}
                    aria-label={`Delete report ${report.id}`}
                    className="min-h-[38px] px-2.5 rounded-lg text-xs font-semibold text-slate-500 hover:text-red-600 hover:bg-red-50 inline-flex items-center gap-1 transition-colors duration-150 ease-out cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                    <span>Delete</span>
                  </button>
                )}
              </div>
            )}
          </div>

          {isEditing ? (
            <form onSubmit={(e) => void handleSaveEdit(e)} className="space-y-2.5">
              <label htmlFor={`edit-result-${report.id}`} className="sr-only">
                Edit report summary
              </label>
              <textarea
                id={`edit-result-${report.id}`}
                rows={3}
                maxLength={500}
                enterKeyHint="done"
                value={editDraft}
                onFocus={handleMobileInputFocus}
                onChange={(e) => setEditDraft(e.target.value)}
                className="w-full p-3 rounded-xl border border-slate-300 bg-white text-[16px] leading-relaxed text-slate-900 focus:outline-none focus:border-[#047857] resize-none scroll-mb-28"
              />
              {editError && (
                <p role="alert" className="text-xs font-medium text-amber-800">
                  {editError}
                </p>
              )}
              <div className="flex items-center gap-2">
                <button
                  type="submit"
                  disabled={isSavingEdit || editDraft.trim().length < 3}
                  className="min-h-[44px] px-4 rounded-xl bg-[#047857] hover:bg-[#065F46] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
                >
                  {isSavingEdit ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                  <span>Save</span>
                </button>
                <button
                  type="button"
                  disabled={isSavingEdit}
                  onClick={() => {
                    setIsEditing(false);
                    setEditError(null);
                  }}
                  className="min-h-[40px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
                >
                  Cancel
                </button>
              </div>
            </form>
          ) : (
            <div className="space-y-2">
              <p className="text-xs leading-relaxed text-slate-800">
                {summaryTextToShow}
              </p>
              <CardLanguageToggle
                selectedLang={displayLang}
                isTranslating={isTranslating}
                onSelectLanguage={(lang) => void handleSelectDisplayLang(lang)}
              />
            </div>
          )}
        </div>
      )}

      {/* Primary 4-Language Voice Playback (Listen -> English / Yorùbá / Hausa / Pidgin) */}
      <ListenLanguageButton
        variant="full"
        playbackPhase={playbackPhase}
        activeLanguage={activeSpeechLang}
        voiceMeta={voiceMeta}
        ariaLabel="Listen to spoken reply in English, Yoruba, Hausa, or Pidgin"
        stopAriaLabel="Stop voice playback"
        onSelectLanguage={(lang) =>
          onSelectSpeakLanguage(
            lang,
            hasBeenEdited && report
              ? report.display_summary || report.formal_summary
              : null
          )
        }
        onStop={onStopSpeak}
      />

      {/* Deduplication priority boost or device-locked confirmation notice */}
      {isActionable && already_confirmed && (
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-3 text-xs font-medium text-slate-700 flex items-center gap-2.5">
          <CheckCircle2
            className="w-4 h-4 text-[#047857] shrink-0"
            aria-hidden="true"
          />
          <span>
            You already confirmed this issue — your voice is counted once per device.
          </span>
        </div>
      )}

      {isActionable && !already_confirmed && boostedExisting && (
        <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/80 px-3.5 py-3 text-xs font-medium text-emerald-900 flex items-center gap-2.5">
          <TrendingUp
            className="w-4 h-4 text-[#047857] shrink-0"
            aria-hidden="true"
          />
          <span>
            Others reported this too — your voice boosted its priority (+1).
          </span>
        </div>
      )}

      {/* General Agency Routing & Public Log Details */}
      {isActionable && report && (
        <div className="pt-4 border-t border-slate-100 space-y-3.5">
          <div className="rounded-xl bg-emerald-50/70 border border-emerald-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-semibold text-[#047857]">
              Reported · Routed to relevant agency
            </span>
          </div>

          {report.linked_project_id && (
            <LinkedProjectBadge
              projectId={report.linked_project_id}
              projects={projects}
              onOpenProject={onOpenLinkedProject}
            />
          )}

          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Status</span>
              <span className="font-semibold text-slate-800 text-right">
                {report.status} · On Public Record
              </span>
            </div>

            {report.landmark && (
              <div className="flex items-center justify-between gap-3">
                <span className="text-slate-500">Pinned area</span>
                <span className="font-medium text-slate-800 text-right truncate max-w-[220px]">
                  {report.landmark}
                </span>
              </div>
            )}

            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Tracking ID</span>
              <button
                type="button"
                onClick={() => onViewInMyReports(report.id)}
                className="font-mono-data font-semibold text-[#047857] hover:underline underline-offset-2 cursor-pointer"
              >
                {report.id}
              </button>
            </div>
          </div>

          {/* Live Agency Reply preview if updated */}
          {report.official_reply && (
            <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-3.5 py-2.5 text-xs leading-relaxed text-slate-700">
              <span className="font-semibold text-slate-900">Agency update: </span>
              {report.official_reply}
            </div>
          )}

          {/* Photo Mismatch Amber Warning Box + Retake / Replace Photo */}
          {isPhotoMismatch && (
            <div
              role="alert"
              className="rounded-xl bg-amber-50 border border-amber-300/90 p-3.5 space-y-2.5"
            >
              <div className="flex items-start gap-2.5 text-xs text-amber-950">
                <AlertTriangle
                  className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div className="space-y-1">
                  <p className="font-bold text-amber-900">
                    Photo Mismatch Detected
                  </p>
                  <p className="leading-relaxed text-amber-900/90">
                    {report.photo_reason ||
                      'The attached photo does not appear to match the reported civic issue.'}
                  </p>
                </div>
              </div>
              <button
                type="button"
                disabled={isVerifyingPhoto}
                onClick={() => onReplacePhotoProof(report.id)}
                className="w-full min-h-[48px] px-3.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
              >
                {isVerifyingPhoto ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    <span>Checking replacement photo...</span>
                  </>
                ) : (
                  <>
                    <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Retake / Replace Photo</span>
                  </>
                )}
              </button>
            </div>
          )}

          {/* Attached Multi-Photo Gallery (1-3 photos) */}
          {photoUrls.length > 0 && (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium tabular-nums">
                  Live evidence ({photoUrls.length}/3)
                </span>
                <span
                  className={`font-semibold ${
                    isPhotoMismatch ? 'text-amber-700' : 'text-[#047857]'
                  }`}
                >
                  {isPhotoMismatch ? 'Photo Mismatch' : 'Photo Matched'}
                </span>
              </div>
              {photoUrls.length === 1 ? (
                <div className="w-full aspect-video rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100">
                  <img
                    src={photoUrls[0]}
                    alt={`Live stamped evidence for ${report.id}`}
                    referrerPolicy="no-referrer"
                    loading="lazy"
                    decoding="async"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="w-full h-full object-cover"
                  />
                </div>
              ) : (
                <div
                  className={`grid gap-2 ${
                    photoUrls.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                  }`}
                >
                  {photoUrls.map((url, idx) => (
                    <div
                      key={`${report.id}-ev-${idx}`}
                      className="w-full h-28 rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100"
                    >
                      <img
                        src={url}
                        alt={`Live stamped evidence ${idx + 1} for ${report.id}`}
                        referrerPolicy="no-referrer"
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          e.currentTarget.style.display = 'none';
                        }}
                        className="w-full h-full object-cover"
                      />
                    </div>
                  ))}
                </div>
              )}
              {!isPhotoMismatch && report.photo_reason && (
                <p className="text-[11px] text-slate-500 leading-relaxed">
                  {report.photo_reason}
                </p>
              )}
            </div>
          )}

          {/* Add Photo Proof CTA */}
          {photoUrls.length < 3 && (
            <button
              type="button"
              disabled={isVerifyingPhoto}
              onClick={() => onAddPhotoProof(report.id)}
              className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-[#047857] font-semibold text-xs flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer disabled:opacity-60"
            >
              {isVerifyingPhoto ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Verifying photo...</span>
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>
                    {photoUrls.length === 0
                      ? 'Add Photo Proof'
                      : `Add Another Photo (${photoUrls.length}/3)`}
                  </span>
                </>
              )}
            </button>
          )}

          {photoVerifyError && (
            <button
              type="button"
              onClick={onRetryPhotoProof}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{photoVerifyError}</span>
            </button>
          )}
        </div>
      )}

      {/* Prominent Done · Start New Report Button */}
      <button
        type="button"
        onClick={onDismiss}
        className="w-full min-h-[48px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold flex items-center justify-center gap-2 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
      >
        <CheckCircle2 className="w-4 h-4 text-emerald-400" aria-hidden="true" />
        <span>Done · Start New Report</span>
      </button>
    </section>
  );
}
