import {
  ArrowLeft,
  Award,
  Building2,
  CheckCircle2,
  ChevronDown,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ThumbsUp,
} from 'lucide-react';
import { useState } from 'react';
import { KWARA_MDAS } from '../shared/kwaraData.ts';
import { isValidPhotoDataUrl, sortAgencyReports } from '../shared/triageUtils.ts';
import type {
  CivicReport,
  FlaggedEntry,
  KwaraMda,
  MoodCounts,
  ReportStatus,
} from '../shared/types.ts';

interface AgencyViewProps {
  reports: CivicReport[];
  flaggedLogs: FlaggedEntry[];
  moodCounts: MoodCounts;
  achievementsCount: number;
  isResetting: boolean;
  onNavigateCitizen: () => void;
  onUpdateReport: (
    reportId: string,
    patch: { status?: ReportStatus; official_reply?: string | null }
  ) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

export function AgencyView({
  reports,
  flaggedLogs,
  moodCounts,
  achievementsCount,
  isResetting,
  onNavigateCitizen,
  onUpdateReport,
  onResetDemo,
}: AgencyViewProps) {
  const [activeTab, setActiveTab] = useState<'queue' | 'flagged'>('queue');
  const [selectedMda, setSelectedMda] = useState<'All' | KwaraMda>('All');
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [savedNotice, setSavedNotice] = useState<{
    id: string;
    message: string;
  } | null>(null);

  const sortedReports = sortAgencyReports(reports).filter(
    (r) => selectedMda === 'All' || r.agency === selectedMda
  );

  const handleStatusChange = async (reportId: string, status: ReportStatus) => {
    setSavingId(reportId);
    try {
      await onUpdateReport(reportId, { status });
      setSavedNotice({
        id: reportId,
        message:
          status === 'Resolved'
            ? 'Resolved & published to Public Achievement Ledger'
            : 'Updated live for citizens',
      });
      window.setTimeout(() => {
        setSavedNotice((curr) => (curr?.id === reportId ? null : curr));
      }, 2400);
    } finally {
      setSavingId(null);
    }
  };

  const handleSendReply = async (report: CivicReport, e: React.FormEvent) => {
    e.preventDefault();
    const draft = (replyDrafts[report.id] ?? '').trim();
    if (!draft) return;
    setSavingId(report.id);
    try {
      await onUpdateReport(report.id, { official_reply: draft });
      setReplyDrafts((prev) => ({ ...prev, [report.id]: '' }));
      setSavedNotice({
        id: report.id,
        message: 'Updated live for citizens',
      });
      window.setTimeout(() => {
        setSavedNotice((curr) => (curr?.id === report.id ? null : curr));
      }, 1800);
    } finally {
      setSavingId(null);
    }
  };

  return (
    <div className="min-h-screen w-full bg-[#F7F8FA] text-slate-900">
      {/* Full-Width Responsive Agency Portal Header */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80">
        <div className="max-w-5xl mx-auto px-6 sm:px-8 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-lg bg-[#047857] text-white flex items-center justify-center shrink-0"
              >
                <Building2 className="w-4 h-4" strokeWidth={2.2} />
              </span>
              <h1 className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 whitespace-nowrap">
                KwaraTrack · Agency Desk
              </h1>
            </div>

            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200/80 px-2.5 py-1 rounded-full">
              <ShieldCheck
                className="w-3.5 h-3.5 text-[#047857] shrink-0"
                aria-hidden="true"
              />
              <span>Demo Sandbox · Production uses MDA Staff SSO</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateCitizen();
              }}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-colors cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Citizen App</span>
            </a>

            <button
              type="button"
              disabled={isResetting}
              onClick={() => void onResetDemo()}
              className="min-h-[42px] px-3.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-colors whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset Demo</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Full-Width Dashboard Content */}
      <main className="max-w-5xl mx-auto px-6 sm:px-8 py-6 space-y-6">
        {/* Top 4-Card Responsive KPI Row */}
        <section
          aria-label="Agency impact and citizen sentiment summary"
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Delivered &amp; Archived ({achievementsCount})
              </span>
              <Award
                className="w-4 h-4 text-[#047857] shrink-0"
                aria-hidden="true"
              />
            </div>
            <div>
              <p className="font-mono-data font-bold text-2xl text-[#047857] leading-none tabular-nums">
                {achievementsCount}
              </p>
              <p className="text-[11px] text-slate-600 mt-1.5">
                Public Achievement Ledger
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Constructive
            </span>
            <div>
              <p className="font-mono-data font-bold text-2xl text-[#047857] leading-none tabular-nums">
                {moodCounts.constructive}
              </p>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Direct civic reports
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Heated De-escalated
            </span>
            <div>
              <p className="font-mono-data font-bold text-2xl text-amber-700 leading-none tabular-nums">
                {moodCounts.heated_deescalated}
              </p>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Reframed into calm briefs
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Unconstructive Flagged
            </span>
            <div>
              <p className="font-mono-data font-bold text-2xl text-slate-700 leading-none tabular-nums">
                {moodCounts.unconstructive_flagged}
              </p>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Held from public feeds
              </p>
            </div>
          </div>
        </section>

        {/* 2-Column Responsive Desktop Grid */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Rail: Queue Tabs, MDA Filter, Triage Rules */}
          <aside className="lg:col-span-4 space-y-4 lg:sticky lg:top-24">
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 space-y-4">
              <div>
                <h2 className="font-display font-bold text-sm text-slate-900">
                  Queue &amp; Filtering
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Sorted by citizen confirmations and urgency
                </p>
              </div>

              <div
                role="tablist"
                aria-label="Agency desk tabs"
                className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-xl border border-slate-200/80"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'queue'}
                  onClick={() => setActiveTab('queue')}
                  className={`min-h-[42px] px-2 rounded-[10px] text-xs font-semibold transition-all cursor-pointer tabular-nums ${
                    activeTab === 'queue'
                      ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Active Queue ({reports.length})
                </button>

                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'flagged'}
                  onClick={() => setActiveTab('flagged')}
                  className={`min-h-[42px] px-2 rounded-[10px] text-xs font-semibold transition-all cursor-pointer tabular-nums ${
                    activeTab === 'flagged'
                      ? 'bg-slate-900 text-white shadow-[0_1px_2px_rgba(15,23,42,0.12)]'
                      : 'text-slate-500 hover:text-slate-900'
                  }`}
                >
                  Flagged Log ({flaggedLogs.length})
                </button>
              </div>

              {activeTab === 'queue' && (
                <div className="space-y-1.5">
                  <label
                    htmlFor="mda-filter"
                    className="block text-xs font-semibold text-slate-600"
                  >
                    Filter by Kwara MDA
                  </label>
                  <div className="relative">
                    <select
                      id="mda-filter"
                      value={selectedMda}
                      onChange={(e) =>
                        setSelectedMda(e.target.value as 'All' | KwaraMda)
                      }
                      className="w-full min-h-[46px] pl-3.5 pr-10 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm font-medium text-slate-900 appearance-none focus:outline-none focus:border-[#047857] focus:bg-white transition-colors"
                    >
                      <option value="All">All Kwara Agencies (MDAs)</option>
                      {KWARA_MDAS.map((mda) => (
                        <option key={mda} value={mda}>
                          {mda}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              )}
            </div>

            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 space-y-2.5 text-xs text-slate-600 leading-relaxed">
              <p className="font-display font-bold text-sm text-slate-900">
                Closed-Loop Delivery
              </p>
              <p>
                Marking any citizen ticket as{' '}
                <span className="font-semibold text-[#047857]">Resolved</span>{' '}
                automatically records it in the public{' '}
                <span className="font-semibold text-slate-800">
                  Achievement Ledger
                </span>{' '}
                under the current month and year with its verification count and
                official note.
              </p>
            </div>
          </aside>

          {/* Right Main Column: Wide Triage Cards */}
          <section
            aria-label={
              activeTab === 'queue'
                ? 'Active agency report queue'
                : 'Flagged unconstructive log'
            }
            className="lg:col-span-8 space-y-4"
          >
            {activeTab === 'queue' ? (
              sortedReports.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-8 text-center">
                  <p className="text-sm font-semibold text-slate-900">
                    No reports assigned to this agency yet
                  </p>
                </div>
              ) : (
                sortedReports.map((report) => {
                  const isBusy = savingId === report.id;
                  const noticeForCard =
                    savedNotice?.id === report.id ? savedNotice.message : null;
                  const validPhotoUrl =
                    report.photo_data_url &&
                    isValidPhotoDataUrl(report.photo_data_url)
                      ? report.photo_data_url
                      : null;

                  return (
                    <article
                      key={report.id}
                      className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-6 space-y-4"
                    >
                      {/* Header Metadata + Confirmation Count */}
                      <div className="flex items-start justify-between gap-4">
                        <div className="min-w-0 space-y-1">
                          <p className="text-xs text-slate-500">
                            <span className="font-mono-data font-bold text-slate-800">
                              {report.id}
                            </span>{' '}
                            · {report.lga} · {report.reporter}
                          </p>
                          <p className="text-sm font-semibold text-slate-700">
                            {report.agency}
                          </p>
                        </div>

                        <div className="text-right shrink-0">
                          <div className="inline-flex items-center gap-1.5 font-mono-data text-sm font-bold text-[#047857] bg-emerald-50 px-2.5 py-1 rounded-lg">
                            <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{report.confirmations}</span>
                          </div>
                          <p
                            className={`text-[11px] font-semibold mt-1.5 ${
                              report.urgency === 'High'
                                ? 'text-red-700'
                                : report.urgency === 'Medium'
                                ? 'text-amber-700'
                                : 'text-slate-500'
                            }`}
                          >
                            {report.urgency} Urgency
                          </p>
                        </div>
                      </div>

                      {/* Understated De-escalated indicator */}
                      {report.classification === 'Heated (De-escalated)' && (
                        <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 bg-amber-50 border border-amber-200/70 px-2.5 py-1 rounded-full">
                          <ShieldCheck
                            className="w-3.5 h-3.5 text-amber-700 shrink-0"
                            aria-hidden="true"
                          />
                          <span>De-escalated by AI</span>
                        </div>
                      )}

                      {/* Calm Formal Summary */}
                      <p className="text-[15px] font-medium text-slate-900 leading-relaxed">
                        {report.formal_summary}
                      </p>

                      {/* Stamped Photo + Photo-Match Indicator */}
                      {validPhotoUrl && (
                        <div className="space-y-2">
                          <div className="flex items-center justify-between text-xs">
                            <span className="text-slate-500">Live evidence</span>
                            <span
                              className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                                report.photo_verification === 'Photo Mismatch'
                                  ? 'bg-amber-50 text-amber-700'
                                  : 'bg-emerald-50 text-[#047857]'
                              }`}
                            >
                              {report.photo_verification === 'Photo Mismatch'
                                ? 'Photo Mismatch'
                                : 'Photo Matched'}
                            </span>
                          </div>
                          <img
                            src={validPhotoUrl}
                            alt={`Live stamped proof for ${report.id}`}
                            referrerPolicy="no-referrer"
                            className="w-full max-h-56 object-cover rounded-xl border border-slate-200/80"
                          />
                        </div>
                      )}

                      {/* Existing Official Reply */}
                      {report.official_reply && (
                        <div className="rounded-xl bg-slate-50 border border-slate-200/70 px-4 py-3 text-xs leading-relaxed text-slate-600">
                          <span className="font-semibold text-slate-900">
                            Sent to citizens:{' '}
                          </span>
                          {report.official_reply}
                        </div>
                      )}

                      {/* Inline Status Action Buttons */}
                      <div className="grid grid-cols-3 gap-3 pt-1">
                        {(
                          [
                            { label: 'Verify', value: 'Verified' },
                            { label: 'In Progress', value: 'In Progress' },
                            { label: 'Resolved', value: 'Resolved' },
                          ] as const
                        ).map((btn) => {
                          const isCurrent = report.status === btn.value;
                          return (
                            <button
                              key={btn.value}
                              type="button"
                              disabled={isBusy}
                              aria-pressed={isCurrent}
                              aria-label={`Set ${report.id} status to ${btn.value}`}
                              onClick={() =>
                                void handleStatusChange(report.id, btn.value)
                              }
                              className={`min-h-[48px] px-3 rounded-xl border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-60 ${
                                isCurrent
                                  ? 'bg-[#047857] border-[#047857] text-white'
                                  : 'bg-slate-50/70 border-slate-200/90 text-slate-800 hover:bg-emerald-50'
                              }`}
                            >
                              {btn.label}
                            </button>
                          );
                        })}
                      </div>

                      {/* 1-Line Quick Reply + Send */}
                      <form
                        onSubmit={(e) => void handleSendReply(report, e)}
                        className="flex items-center gap-3"
                      >
                        <label
                          htmlFor={`reply-${report.id}`}
                          className="sr-only"
                        >
                          Official reply for {report.id}
                        </label>
                        <input
                          id={`reply-${report.id}`}
                          type="text"
                          maxLength={500}
                          value={replyDrafts[report.id] ?? ''}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [report.id]: e.target.value,
                            }))
                          }
                          placeholder="1-line official update for citizens..."
                          className="flex-1 min-w-0 min-h-[48px] px-4 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white transition-colors"
                        />
                        <button
                          type="submit"
                          disabled={
                            isBusy || !(replyDrafts[report.id] ?? '').trim()
                          }
                          aria-label={`Send official reply for ${report.id}`}
                          className="min-h-[48px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-semibold flex items-center gap-2 shrink-0 cursor-pointer transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Send</span>
                        </button>
                      </form>

                      {noticeForCard && (
                        <p className="text-xs font-semibold text-[#047857] flex items-center gap-1.5">
                          <CheckCircle2
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span>{noticeForCard}</span>
                        </p>
                      )}
                    </article>
                  );
                })
              )
            ) : (
              /* Flagged / Unconstructive Log */
              <div className="space-y-4">
                <div className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 text-xs leading-relaxed text-slate-600 flex items-start gap-3">
                  <ShieldAlert
                    className="w-4 h-4 text-slate-500 shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                  <span>
                    Non-actionable or abusive submissions are logged here quietly
                    for review and kept out of public citizen feeds.
                  </span>
                </div>

                {flaggedLogs.length === 0 ? (
                  <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-sm text-slate-500">
                    No flagged entries logged.
                  </div>
                ) : (
                  flaggedLogs.map((entry) => (
                    <article
                      key={entry.id}
                      className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-6 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-slate-500">
                          <span className="font-mono-data font-semibold text-slate-800">
                            {entry.id}
                          </span>{' '}
                          · {entry.lga} · {entry.detected_language}
                        </p>
                        <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          Unconstructive
                        </span>
                      </div>

                      <p className="text-sm leading-relaxed text-slate-900 font-medium">
                        {entry.formal_summary}
                      </p>

                      <p className="text-xs leading-relaxed text-slate-500 bg-slate-50 rounded-xl px-4 py-3 border border-slate-200/70 italic">
                        “{entry.transcript}”
                      </p>
                    </article>
                  ))
                )}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
}
