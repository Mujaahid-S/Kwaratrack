import {
  AlertTriangle,
  Check,
  Loader2,
  Mic,
  Pencil,
  Search,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  getReportPhotoUrls,
  getReportSummaryForLanguage,
} from '../shared/triageUtils.ts';
import type {
  CivicReport,
  GuideLanguageCode,
  KwaraProject,
  ReportStatus,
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

const STATUS_STEPS: readonly ReportStatus[] = [
  'Submitted',
  'Verified',
  'In Progress',
  'Resolved',
];

interface MyReportsTabProps {
  reports: CivicReport[];
  projects: KwaraProject[];
  deviceId: string;
  myReportIds: string[];
  focusedReportId: string | null;
  speakingReportId: string | null;
  reportPlaybackPhase: PlaybackPhase;
  speakingReportLang: GuideLanguageCode | null;
  reportVoiceMeta?: VoicePlaybackMeta | null;
  onClearFocusedReport: () => void;
  onSpeakReportInLanguage: (
    report: CivicReport,
    lang: GuideLanguageCode
  ) => void;
  onStopSpeakReport: () => void;
  onEditReport: (reportId: string, nextSummary: string) => Promise<void>;
  onDeleteReport: (reportId: string) => Promise<void>;
  onOpenLinkedProject: (projectId: string) => void;
  onGoToSpeak: () => void;
}

export function MyReportsTab({
  reports,
  projects,
  deviceId,
  myReportIds,
  focusedReportId,
  speakingReportId,
  reportPlaybackPhase,
  speakingReportLang,
  reportVoiceMeta = null,
  onClearFocusedReport,
  onSpeakReportInLanguage,
  onStopSpeakReport,
  onEditReport,
  onDeleteReport,
  onOpenLinkedProject,
  onGoToSpeak,
}: MyReportsTabProps) {
  const [lookupInput, setLookupInput] = useState(focusedReportId || '');
  const [lookedUpId, setLookedUpId] = useState<string | null>(focusedReportId);
  const [lookupError, setLookupError] = useState<string | null>(null);

  const [editingReportId, setEditingReportId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingReportId, setDeletingReportId] = useState<string | null>(null);

  const [cardLangs, setCardLangs] = useState<
    Record<string, CardDisplayLanguage>
  >({});
  const [localTranslations, setLocalTranslations] = useState<
    Record<string, Partial<Record<GuideLanguageCode, string>>>
  >({});
  const [translatingIds, setTranslatingIds] = useState<Record<string, boolean>>(
    {}
  );

  useEffect(() => {
    if (focusedReportId) {
      setLookupInput(focusedReportId);
      setLookedUpId(focusedReportId);
      setLookupError(null);
    }
  }, [focusedReportId]);

  const effectiveLookedUpId = focusedReportId || lookedUpId;

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    const normalized = lookupInput.trim().toUpperCase();
    if (!normalized) {
      setLookupError(null);
      setLookedUpId(null);
      onClearFocusedReport();
      return;
    }

    const found = reports.find((r) => r.id === normalized);
    if (!found) {
      setLookupError(`No active report found for "${normalized}". Try KWT-101.`);
      return;
    }
    setLookupError(null);
    setLookedUpId(found.id);
    onClearFocusedReport();
  };

  const handleSaveEdit = async (reportId: string, e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = editDraft.trim();
    if (cleaned.length < 3) {
      setEditError('Please enter at least 3 characters.');
      return;
    }
    setIsSavingEdit(true);
    setEditError(null);
    try {
      await onEditReport(reportId, cleaned);
      setCardLangs((prev) => ({ ...prev, [reportId]: 'original' }));
      setLocalTranslations((prev) => {
        const next = { ...prev };
        delete next[reportId];
        return next;
      });
      setEditingReportId(null);
    } catch {
      setEditError('Could not save your update. Please try again.');
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleConfirmDelete = async (reportId: string) => {
    setDeletingReportId(reportId);
    try {
      await onDeleteReport(reportId);
      if (lookedUpId === reportId) {
        setLookedUpId(null);
        setLookupInput('');
      }
    } finally {
      setDeletingReportId(null);
      setConfirmDeleteId(null);
    }
  };

  const handleSelectCardLanguage = async (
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
      // Fall back to original
    } finally {
      setTranslatingIds((prev) => ({ ...prev, [report.id]: false }));
    }
  };

  const displayedIds: string[] = [];
  if (effectiveLookedUpId) {
    displayedIds.push(effectiveLookedUpId);
  }
  for (const id of myReportIds) {
    if (!displayedIds.includes(id)) {
      displayedIds.push(id);
    }
  }

  const displayedReports = displayedIds
    .map((id) => reports.find((r) => r.id === id))
    .filter((r): r is CivicReport => Boolean(r));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display font-bold text-lg text-slate-900 leading-tight">
          My Reports
        </h1>
        <p className="text-xs text-slate-500 mt-0.5">
          Track live progress and official updates
        </p>
      </div>

      {/* Compact Tracking ID Lookup Bar */}
      <form onSubmit={handleLookup} className="space-y-2">
        <div className="flex items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <label htmlFor="tracking-id-lookup" className="sr-only">
              Look up Tracking ID
            </label>
            <input
              id="tracking-id-lookup"
              type="text"
              enterKeyHint="search"
              value={lookupInput}
              onFocus={handleMobileInputFocus}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Tracking ID (e.g. KWT-101)"
              className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl border border-slate-200/90 bg-white text-[16px] font-mono-data text-slate-900 placeholder:font-sans placeholder:text-sm placeholder:text-slate-400 focus:outline-none focus:border-[#047857] scroll-mb-28"
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] px-5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold shrink-0 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
          >
            Track
          </button>
        </div>

        {lookupError && (
          <p role="alert" className="text-xs font-medium text-amber-800 px-1">
            {lookupError}
          </p>
        )}
      </form>

      {/* Reports List or Empty State */}
      {displayedReports.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 text-center space-y-4">
          <div className="space-y-1.5">
            <p className="text-sm font-semibold text-slate-900">
              No reports saved on this device yet
            </p>
            <p className="text-xs text-slate-500 leading-relaxed">
              Record a voice report on Speak, or inspect a live Kwara ticket
              below.
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-2">
            {reports.slice(0, 3).map((sample) => (
              <button
                key={sample.id}
                type="button"
                onClick={() => {
                  setLookupInput(sample.id);
                  setLookedUpId(sample.id);
                  setLookupError(null);
                }}
                className="min-h-[44px] px-3.5 rounded-xl border border-slate-200/90 bg-slate-50 hover:bg-emerald-50 font-mono-data text-xs font-semibold text-[#047857] cursor-pointer transition-colors"
              >
                {sample.id}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={onGoToSpeak}
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
          >
            <Mic className="w-4 h-4" aria-hidden="true" />
            <span>Speak a New Report</span>
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {displayedReports.map((report) => {
            const currentStepIndex = Math.max(
              0,
              STATUS_STEPS.indexOf(report.status)
            );
            const isTarget = speakingReportId === report.id;
            const photoUrls = getReportPhotoUrls(report);
            const isPhotoMismatch =
              report.photo_verification === 'Photo Mismatch';
            const canEdit = Boolean(
              report.createdByDeviceId && report.createdByDeviceId === deviceId
            );
            const isEditingThis = editingReportId === report.id;
            const isConfirmingDelete = confirmDeleteId === report.id;
            const isDeletingThis = deletingReportId === report.id;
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
                className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-4"
              >
                {/* Header */}
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 space-y-0.5">
                      <p className="text-xs text-slate-500 leading-snug">
                        <span className="font-mono-data font-bold text-sm text-[#047857]">
                          {report.id}
                        </span>{' '}
                        · <span className="font-medium text-slate-700">{report.lga}</span>
                      </p>
                      <p className="text-xs font-medium text-slate-500 tabular-nums">
                        Me Too ·{' '}
                        {Math.max(1, report.confirmations) > 999
                          ? '999+'
                          : Math.max(1, report.confirmations)}
                      </p>
                    </div>

                    <ListenLanguageButton
                      variant="compact"
                      align="right"
                      playbackPhase={isTarget ? reportPlaybackPhase : 'idle'}
                      activeLanguage={isTarget ? speakingReportLang : null}
                      voiceMeta={isTarget ? reportVoiceMeta : null}
                      ariaLabel={`Listen to update for ${report.id}`}
                      stopAriaLabel={`Stop audio for ${report.id}`}
                      onSelectLanguage={(lang) =>
                        onSpeakReportInLanguage(report, lang)
                      }
                      onStop={onStopSpeakReport}
                    />
                  </div>
                  <p className="text-[11px] font-medium text-slate-500 leading-snug">
                    Reported · Routed to relevant agency
                  </p>
                </div>

                {/* Linked Project Badge */}
                {report.linked_project_id && (
                  <LinkedProjectBadge
                    projectId={report.linked_project_id}
                    projects={projects}
                    onOpenProject={onOpenLinkedProject}
                  />
                )}

                {/* Own-report Edit / Delete action strip */}
                {canEdit && !isEditingThis && (
                  <div className="flex items-center justify-between gap-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setEditingReportId(report.id);
                        setEditDraft(
                          report.display_summary || report.formal_summary
                        );
                        setEditError(null);
                        setConfirmDeleteId(null);
                      }}
                      aria-label={`Edit report ${report.id}`}
                      className="min-h-[42px] px-3 rounded-xl border border-slate-200/85 bg-white hover:bg-emerald-50 hover:border-emerald-200 text-slate-700 hover:text-[#047857] text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 ease-out cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                      <span>Edit Summary</span>
                    </button>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDeletingThis}
                          onClick={() => void handleConfirmDelete(report.id)}
                          className="min-h-[42px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 ease-out cursor-pointer disabled:opacity-60"
                        >
                          {isDeletingThis ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                          )}
                          <span>Confirm Delete</span>
                        </button>
                        <button
                          type="button"
                          disabled={isDeletingThis}
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[42px] px-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(report.id)}
                        aria-label={`Delete report ${report.id}`}
                        className="min-h-[42px] px-3 rounded-xl border border-slate-200/85 bg-white hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-600 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 ease-out cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Summary (original language default + translation toggle) or Inline Edit Form */}
                {isEditingThis ? (
                  <form
                    onSubmit={(e) => void handleSaveEdit(report.id, e)}
                    className="space-y-2.5"
                  >
                    <label htmlFor={`edit-report-${report.id}`} className="sr-only">
                      Edit report summary for {report.id}
                    </label>
                    <textarea
                      id={`edit-report-${report.id}`}
                      rows={3}
                      maxLength={500}
                      enterKeyHint="done"
                      value={editDraft}
                      onFocus={handleMobileInputFocus}
                      onChange={(e) => setEditDraft(e.target.value)}
                      className="w-full p-3 rounded-xl border border-slate-300 bg-slate-50/50 focus:bg-white text-[16px] leading-relaxed text-slate-900 focus:outline-none focus:border-[#047857] resize-none scroll-mb-28"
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
                          <Loader2
                            className="w-3.5 h-3.5 animate-spin"
                            aria-hidden="true"
                          />
                        ) : (
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>Save</span>
                      </button>
                      <button
                        type="button"
                        disabled={isSavingEdit}
                        onClick={() => {
                          setEditingReportId(null);
                          setEditError(null);
                        }}
                        className="min-h-[42px] px-3.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="space-y-2">
                    <p className="text-[15px] font-medium text-slate-900 leading-relaxed">
                      {cardSummaryText}
                    </p>
                    <CardLanguageToggle
                      selectedLang={selectedCardLang}
                      isTranslating={Boolean(translatingIds[report.id])}
                      onSelectLanguage={(lang) =>
                        void handleSelectCardLanguage(report, lang)
                      }
                    />
                  </div>
                )}

                {/* 4-Step Progress Tracker */}
                <div
                  aria-label={`Progress status: ${report.status}`}
                  className="pt-1"
                >
                  <div className="grid grid-cols-4 gap-1 relative">
                    {STATUS_STEPS.map((step, index) => {
                      const isReached = index <= currentStepIndex;
                      const isCurrent = index === currentStepIndex;
                      return (
                        <div
                          key={step}
                          className="flex flex-col items-center text-center"
                        >
                          <div className="flex items-center w-full justify-center relative">
                            {index > 0 && (
                              <span
                                aria-hidden="true"
                                className={`absolute left-0 right-1/2 top-1/2 -translate-y-1/2 h-0.5 ${
                                  index <= currentStepIndex
                                    ? 'bg-[#047857]'
                                    : 'bg-slate-200'
                                }`}
                              />
                            )}
                            {index < STATUS_STEPS.length - 1 && (
                              <span
                                aria-hidden="true"
                                className={`absolute left-1/2 right-0 top-1/2 -translate-y-1/2 h-0.5 ${
                                  index < currentStepIndex
                                    ? 'bg-[#047857]'
                                    : 'bg-slate-200'
                                }`}
                              />
                            )}
                            <span
                              className={`relative z-10 w-6 h-6 rounded-full flex items-center justify-center text-[11px] font-bold border-2 tabular-nums ${
                                isReached
                                  ? 'bg-[#047857] border-[#047857] text-white'
                                  : 'bg-white border-slate-300 text-slate-400'
                              }`}
                            >
                              {isReached ? (
                                <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              ) : (
                                index + 1
                              )}
                            </span>
                          </div>
                          <span
                            className={`text-[10px] mt-1.5 leading-tight ${
                              isCurrent
                                ? 'font-bold text-[#047857]'
                                : isReached
                                ? 'font-semibold text-slate-800'
                                : 'font-medium text-slate-400'
                            }`}
                          >
                            {step}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Official Agency Reply Note */}
                <div className="rounded-xl bg-slate-50/80 border border-slate-200/65 p-3.5 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Official agency note
                  </p>
                  <p className="text-xs text-slate-800 leading-relaxed">
                    {report.official_reply ||
                      'Awaiting official agency comment. Live updates will appear here as soon as the agency responds.'}
                  </p>
                </div>

                {/* Stamped Photo Proof (1-3 photos) + Photo Mismatch Reason */}
                {photoUrls.length > 0 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500 tabular-nums">
                        Live evidence ({photoUrls.length}/3)
                      </span>
                      <span
                        className={`font-semibold ${
                          isPhotoMismatch ? 'text-amber-700' : 'text-[#047857]'
                        }`}
                      >
                        {report.photo_verification}
                      </span>
                    </div>

                    {isPhotoMismatch && (
                      <div className="rounded-xl bg-amber-50 border border-amber-200 px-3 py-2 text-xs text-amber-900 flex items-start gap-2">
                        <AlertTriangle
                          className="w-3.5 h-3.5 text-amber-700 shrink-0 mt-0.5"
                          aria-hidden="true"
                        />
                        <span>
                          {report.photo_reason ||
                            'Photo did not match the reported civic issue.'}
                        </span>
                      </div>
                    )}

                    {photoUrls.length === 1 ? (
                      <div className="w-full aspect-video rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100">
                        <img
                          src={photoUrls[0]}
                          alt={`Stamped evidence photo for ${report.id}`}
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
                            key={`${report.id}-myphoto-${idx}`}
                            className="w-full h-28 rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100"
                          >
                            <img
                              src={url}
                              alt={`Stamped evidence ${idx + 1} for ${report.id}`}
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
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
