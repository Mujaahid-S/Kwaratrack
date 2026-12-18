import {
  Check,
  Loader2,
  Mic,
  Search,
  Square,
  Volume2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { isValidPhotoDataUrl } from '../shared/triageUtils.ts';
import type { CivicReport, ReportStatus } from '../shared/types.ts';
import type { PlaybackPhase } from '../utils/speech.ts';

const STATUS_STEPS: readonly ReportStatus[] = [
  'Submitted',
  'Verified',
  'In Progress',
  'Resolved',
];

interface MyReportsTabProps {
  reports: CivicReport[];
  myReportIds: string[];
  focusedReportId: string | null;
  speakingReportId: string | null;
  reportPlaybackPhase: PlaybackPhase;
  onClearFocusedReport: () => void;
  onToggleSpeakReport: (report: CivicReport) => void;
  onGoToSpeak: () => void;
}

export function MyReportsTab({
  reports,
  myReportIds,
  focusedReportId,
  speakingReportId,
  reportPlaybackPhase,
  onClearFocusedReport,
  onToggleSpeakReport,
  onGoToSpeak,
}: MyReportsTabProps) {
  const [lookupInput, setLookupInput] = useState(focusedReportId || '');
  const [lookedUpId, setLookedUpId] = useState<string | null>(focusedReportId);
  const [lookupError, setLookupError] = useState<string | null>(null);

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
          Track live agency progress and official updates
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
              value={lookupInput}
              onChange={(e) => setLookupInput(e.target.value)}
              placeholder="Tracking ID (e.g. KWT-101)"
              className="w-full min-h-[48px] pl-10 pr-3.5 rounded-xl border border-slate-200/90 bg-white text-sm font-mono-data text-slate-900 placeholder:font-sans placeholder:text-slate-400 focus:outline-none focus:border-[#047857]"
            />
          </div>
          <button
            type="submit"
            className="min-h-[48px] px-5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold shrink-0 transition-colors cursor-pointer"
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
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-6 text-center space-y-4">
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
            className="w-full min-h-[48px] px-4 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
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
            const isLoadingAudio = isTarget && reportPlaybackPhase === 'loading';
            const isPlayingAudio = isTarget && reportPlaybackPhase === 'playing';
            const validPhotoUrl =
              report.photo_data_url && isValidPhotoDataUrl(report.photo_data_url)
                ? report.photo_data_url
                : null;

            return (
              <article
                key={report.id}
                className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 space-y-4"
              >
                {/* Header */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0 space-y-0.5">
                    <p className="text-xs text-slate-500">
                      <span className="font-mono-data font-bold text-sm text-[#047857]">
                        {report.id}
                      </span>{' '}
                      · {report.lga} ·{' '}
                      <span className="tabular-nums">
                        {report.confirmations} Me Too
                      </span>
                    </p>
                    <p className="text-xs font-medium text-slate-600">
                      {report.agency}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onToggleSpeakReport(report)}
                    aria-label={
                      isLoadingAudio
                        ? `Loading audio for ${report.id}`
                        : isPlayingAudio
                        ? `Stop audio for ${report.id}`
                        : `Listen to update for ${report.id}`
                    }
                    className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 shrink-0 transition-colors cursor-pointer ${
                      isPlayingAudio
                        ? 'bg-[#047857] border-[#047857] text-white'
                        : 'bg-slate-50 border-slate-200/90 text-slate-800 hover:bg-emerald-50'
                    }`}
                  >
                    {isLoadingAudio ? (
                      <Loader2
                        className="w-4 h-4 animate-spin text-[#047857]"
                        aria-hidden="true"
                      />
                    ) : isPlayingAudio ? (
                      <Square className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
                    ) : (
                      <Volume2
                        className="w-4 h-4 text-[#047857]"
                        aria-hidden="true"
                      />
                    )}
                    <span>
                      {isLoadingAudio
                        ? 'Loading'
                        : isPlayingAudio
                        ? 'Stop'
                        : 'Listen'}
                    </span>
                  </button>
                </div>

                {/* Summary */}
                <p className="text-[15px] font-medium text-slate-900 leading-relaxed">
                  {report.formal_summary}
                </p>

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
                <div className="rounded-xl bg-slate-50 border border-slate-200/70 p-3.5 space-y-1">
                  <p className="text-[11px] font-semibold text-slate-500">
                    Official agency note
                  </p>
                  <p className="text-xs text-slate-800 leading-relaxed">
                    {report.official_reply ||
                      'Awaiting official agency comment. Live updates will appear here as soon as the agency responds.'}
                  </p>
                </div>

                {/* Stamped Photo Proof */}
                {validPhotoUrl && (
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-slate-500">Live evidence</span>
                      <span
                        className={`font-semibold ${
                          report.photo_verification === 'Photo Mismatch'
                            ? 'text-amber-700'
                            : 'text-[#047857]'
                        }`}
                      >
                        {report.photo_verification}
                      </span>
                    </div>
                    <img
                      src={validPhotoUrl}
                      alt={`Stamped evidence photo for ${report.id}`}
                      referrerPolicy="no-referrer"
                      className="w-full h-40 object-cover rounded-xl border border-slate-200/80"
                    />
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
