import {
  AlertTriangle,
  ArrowLeft,
  Award,
  Building2,
  CheckCircle2,
  ChevronDown,
  FolderKanban,
  Inbox,
  RotateCcw,
  Send,
  ShieldAlert,
  ShieldCheck,
  ThumbsUp,
  Trash2,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { KWARA_LGAS, KWARA_MDAS } from '../shared/kwaraData.ts';
import { getReportPhotoUrls, sortAgencyReports } from '../shared/triageUtils.ts';
import type {
  CivicReport,
  CreateProjectPayload,
  FlaggedEntry,
  KwaraLga,
  KwaraMda,
  KwaraProject,
  MoodCounts,
  ReportStatus,
  UpdateProjectPayload,
} from '../shared/types.ts';
import { handleMobileInputFocus } from '../utils/mobileKeyboard.ts';
import { AgencyProjectsManager } from './AgencyProjectsManager.tsx';
import { KwaraPinPreview } from './KwaraPinPreview.tsx';
import { LinkedProjectBadge } from './LinkedProjectBadge.tsx';

type AgencyTab = 'queue' | 'projects' | 'flagged';

interface AgencyViewProps {
  reports: CivicReport[];
  flaggedLogs: FlaggedEntry[];
  projects: KwaraProject[];
  moodCounts: MoodCounts;
  achievementsCount: number;
  isResetting: boolean;
  onNavigateCitizen: () => void;
  onUpdateReport: (
    reportId: string,
    patch: { status?: ReportStatus; official_reply?: string | null }
  ) => Promise<void>;
  onDeleteReport: (reportId: string) => Promise<void>;
  onDeleteFlagged: (flaggedId: string) => Promise<void>;
  onCreateProject: (payload: CreateProjectPayload) => Promise<void>;
  onUpdateProject: (
    projectId: string,
    patch: UpdateProjectPayload
  ) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
  onResetDemo: () => Promise<void>;
}

function statusDotClass(status: ReportStatus): string {
  switch (status) {
    case 'Resolved':
      return 'bg-[#047857]';
    case 'In Progress':
      return 'bg-blue-600';
    case 'Verified':
      return 'bg-emerald-500';
    default:
      return 'bg-slate-400';
  }
}

export function AgencyView({
  reports,
  flaggedLogs,
  projects,
  moodCounts,
  achievementsCount,
  isResetting,
  onNavigateCitizen,
  onUpdateReport,
  onDeleteReport,
  onDeleteFlagged,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
  onResetDemo,
}: AgencyViewProps) {
  const [activeTab, setActiveTab] = useState<AgencyTab>('queue');
  const [selectedMda, setSelectedMda] = useState<'All' | KwaraMda>('All');
  const [selectedLga, setSelectedLga] = useState<'All' | KwaraLga>('All');
  const [selectedReportId, setSelectedReportId] = useState<string | null>(null);
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [savingId, setSavingId] = useState<string | null>(null);
  const [confirmDeleteReportId, setConfirmDeleteReportId] = useState<string | null>(
    null
  );
  const [confirmDeleteFlaggedId, setConfirmDeleteFlaggedId] = useState<
    string | null
  >(null);
  const [savedNotice, setSavedNotice] = useState<{
    id: string;
    message: string;
  } | null>(null);

  const filteredReports = sortAgencyReports(reports).filter((r) => {
    const matchMda = selectedMda === 'All' || r.agency === selectedMda;
    const matchLga = selectedLga === 'All' || r.lga === selectedLga;
    return matchMda && matchLga;
  });

  // Keep selectedReportId synced to an available row in filteredReports
  useEffect(() => {
    if (filteredReports.length === 0) {
      setSelectedReportId(null);
      return;
    }
    if (
      !selectedReportId ||
      !filteredReports.some((r) => r.id === selectedReportId)
    ) {
      setSelectedReportId(filteredReports[0].id);
    }
  }, [filteredReports, selectedReportId]);

  const activeReport =
    filteredReports.find((r) => r.id === selectedReportId) ||
    filteredReports[0] ||
    null;

  const activeOpenCount = reports.filter((r) => r.status !== 'Resolved').length;

  const handleStatusChange = async (reportId: string, status: ReportStatus) => {
    setSavingId(reportId);
    try {
      await onUpdateReport(reportId, { status });
      setSavedNotice({
        id: reportId,
        message:
          status === 'Resolved'
            ? 'Resolved & published to Public Achievement Ledger'
            : `Status updated to ${status} live for citizens`,
      });
      window.setTimeout(() => {
        setSavedNotice((curr) => (curr?.id === reportId ? null : curr));
      }, 2600);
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
        message: 'Official reply published live for citizens',
      });
      window.setTimeout(() => {
        setSavedNotice((curr) => (curr?.id === report.id ? null : curr));
      }, 2200);
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteActiveReport = async (reportId: string) => {
    setSavingId(reportId);
    try {
      await onDeleteReport(reportId);
      setConfirmDeleteReportId(null);
    } finally {
      setSavingId(null);
    }
  };

  const handleDeleteFlaggedEntry = async (flaggedId: string) => {
    setSavingId(flaggedId);
    try {
      await onDeleteFlagged(flaggedId);
      setConfirmDeleteFlaggedId(null);
    } finally {
      setSavingId(null);
    }
  };

  const activePhotos = activeReport ? getReportPhotoUrls(activeReport) : [];
  const isActivePhotoMismatch =
    activeReport?.photo_verification === 'Photo Mismatch';

  return (
    <div className="min-h-screen w-full bg-[#F7F8FA] text-slate-900 overflow-x-clip">
      {/* Sticky Top Bar */}
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80">
        <div className="max-w-6xl mx-auto px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3 min-w-0">
            <div className="flex items-center gap-2.5">
              <span
                aria-hidden="true"
                className="w-8 h-8 rounded-lg bg-[#047857] text-white flex items-center justify-center shrink-0"
              >
                <Building2 className="w-4 h-4" strokeWidth={2.2} />
              </span>
              <h1 className="font-display font-bold text-base sm:text-lg tracking-tight text-slate-900 whitespace-nowrap">
                KwaraTrack · Agency Portal
              </h1>
            </div>

            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 bg-slate-100 border border-slate-200/80 px-2.5 py-1 rounded-full">
              <ShieldCheck
                className="w-3.5 h-3.5 text-[#047857] shrink-0"
                aria-hidden="true"
              />
              <span>Demo Sandbox · Staff SSO in production</span>
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <a
              href="/"
              onClick={(e) => {
                e.preventDefault();
                onNavigateCitizen();
              }}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 inline-flex items-center gap-1.5 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Citizen App</span>
            </a>

            <button
              type="button"
              disabled={isResetting}
              onClick={() => void onResetDemo()}
              className="min-h-[40px] px-3.5 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Executive GovTech Dashboard */}
      <main className="max-w-6xl mx-auto px-6 pt-6 pb-28 space-y-6">
        {/* Top 4-Card KPI Strip */}
        <section
          aria-label="Agency executive summary"
          className="grid grid-cols-2 lg:grid-cols-4 gap-4"
        >
          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Active Reports
            </span>
            <div>
              <p className="font-mono-data font-bold text-2xl text-slate-900 leading-none tabular-nums">
                {activeOpenCount}
              </p>
              <p className="text-[11px] text-slate-500 mt-1.5 tabular-nums">
                {reports.length} total in queue
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              Constructive
            </span>
            <div>
              <p className="font-mono-data font-bold text-2xl text-[#047857] leading-none tabular-nums">
                {moodCounts.constructive}
              </p>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Actionable citizen tickets
              </p>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 flex flex-col justify-between gap-2">
            <span className="text-xs font-semibold text-slate-500">
              De-escalated by AI
            </span>
            <div>
              <p className="font-mono-data font-bold text-2xl text-amber-700 leading-none tabular-nums">
                {moodCounts.heated_deescalated}
              </p>
              <p className="text-[11px] text-slate-500 mt-1.5">
                Heated reports reframed calmly
              </p>
            </div>
          </div>

          <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.03)] p-5 flex flex-col justify-between gap-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700">
                Delivered &amp; Archived
              </span>
              <Award
                className="w-4 h-4 text-[#047857] shrink-0"
                strokeWidth={1.9}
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
        </section>

        {/* Clean 3-Tab Navigation Bar */}
        <nav
          role="tablist"
          aria-label="Agency portal sections"
          className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-1.5 grid grid-cols-3 gap-1.5"
        >
          {(
            [
              {
                id: 'queue',
                label: 'Triage Queue',
                count: reports.length,
                icon: Inbox,
              },
              {
                id: 'projects',
                label: 'Manage Projects',
                count: projects.length,
                icon: FolderKanban,
              },
              {
                id: 'flagged',
                label: 'Flagged Log',
                count: flaggedLogs.length,
                icon: ShieldAlert,
              },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const isSelected = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isSelected}
                onClick={() => setActiveTab(tab.id)}
                className={`min-h-[44px] px-3 rounded-xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-all cursor-pointer ${
                  isSelected
                    ? 'bg-slate-900 text-white shadow-[0_1px_3px_rgba(15,23,42,0.16)]'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span className="truncate">{tab.label}</span>
                <span
                  className={`font-mono-data text-[11px] px-2 py-0.5 rounded-full tabular-nums ${
                    isSelected
                      ? 'bg-white/15 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {tab.count > 999 ? '999+' : tab.count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* TAB 1: TRIAGE QUEUE (2-Column Master-Detail on Desktop) */}
        {activeTab === 'queue' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Master Column (lg:col-span-5): MDA/LGA Filters + Compact Clickable Report Rows */}
            <aside className="lg:col-span-5 space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="agency-mda-filter"
                      className="block text-[11px] font-semibold text-slate-500 mb-1"
                    >
                      MDA Filter
                    </label>
                    <div className="relative">
                      <select
                        id="agency-mda-filter"
                        value={selectedMda}
                        onChange={(e) =>
                          setSelectedMda(e.target.value as 'All' | KwaraMda)
                        }
                        className="w-full min-h-[40px] pl-3 pr-8 rounded-xl border border-slate-200/90 bg-slate-50/70 text-xs font-medium text-slate-900 appearance-none focus:outline-none focus:border-[#047857] focus:bg-white"
                      >
                        <option value="All">All MDAs</option>
                        {KWARA_MDAS.map((mda) => (
                          <option key={mda} value={mda}>
                            {mda}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="agency-lga-filter"
                      className="block text-[11px] font-semibold text-slate-500 mb-1"
                    >
                      LGA Filter
                    </label>
                    <div className="relative">
                      <select
                        id="agency-lga-filter"
                        value={selectedLga}
                        onChange={(e) =>
                          setSelectedLga(e.target.value as 'All' | KwaraLga)
                        }
                        className="w-full min-h-[40px] pl-3 pr-8 rounded-xl border border-slate-200/90 bg-slate-50/70 text-xs font-medium text-slate-900 appearance-none focus:outline-none focus:border-[#047857] focus:bg-white"
                      >
                        <option value="All">All 16 LGAs</option>
                        {KWARA_LGAS.map((lga) => (
                          <option key={lga} value={lga}>
                            {lga}
                          </option>
                        ))}
                      </select>
                      <ChevronDown
                        className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                        aria-hidden="true"
                      />
                    </div>
                  </div>
                </div>

                <p className="text-[11px] text-slate-500 tabular-nums">
                  Showing {filteredReports.length}{' '}
                  {filteredReports.length === 1 ? 'report' : 'reports'} · sorted by
                  citizen confirmations
                </p>
              </div>

              {/* Compact Clickable Report Rows */}
              {filteredReports.length === 0 ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-6 text-center space-y-2">
                  <p className="text-sm font-semibold text-slate-900">
                    No matching reports
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedMda('All');
                      setSelectedLga('All');
                    }}
                    className="text-xs font-semibold text-[#047857] hover:underline cursor-pointer"
                  >
                    Clear MDA &amp; LGA filters
                  </button>
                </div>
              ) : (
                <div
                  role="listbox"
                  aria-label="Citizen report queue"
                  className="space-y-2.5"
                >
                  {filteredReports.map((report) => {
                    const isSelected = activeReport?.id === report.id;
                    return (
                      <button
                        key={report.id}
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        onClick={() => setSelectedReportId(report.id)}
                        className={`w-full text-left rounded-2xl border p-4 transition-colors duration-75 cursor-pointer space-y-2 ${
                          isSelected
                            ? 'bg-emerald-50/50 border-[#047857] shadow-[0_1px_6px_rgba(4,120,87,0.12)]'
                            : 'bg-white border-slate-200/80 hover:border-slate-300 shadow-[0_1px_3px_rgba(15,23,42,0.04)]'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            <span
                              aria-hidden="true"
                              className={`w-2 h-2 rounded-full shrink-0 ${statusDotClass(
                                report.status
                              )}`}
                            />
                            <span className="font-mono-data text-xs font-bold text-slate-900">
                              {report.id}
                            </span>
                            <span className="text-[11px] font-medium text-slate-500 truncate">
                              · {report.lga}
                            </span>
                          </div>

                          <span className="inline-flex items-center gap-1 font-mono-data text-xs font-bold text-[#047857] bg-emerald-50 px-2 py-0.5 rounded-md shrink-0 tabular-nums">
                            <ThumbsUp className="w-3 h-3" aria-hidden="true" />
                            <span>
                              {report.confirmations > 999
                                ? '999+'
                                : report.confirmations}
                            </span>
                          </span>
                        </div>

                        <p className="text-xs font-medium text-slate-800 leading-relaxed line-clamp-2">
                          {report.formal_summary}
                        </p>

                        <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
                          <span className="truncate">{report.agency}</span>
                          <div className="flex items-center gap-1.5 shrink-0">
                            {report.photo_verification === 'Photo Mismatch' && (
                              <span className="text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200/80 px-1.5 py-0.5 rounded-full">
                                Mismatch
                              </span>
                            )}
                            <span className="font-semibold text-slate-600">
                              {report.status}
                            </span>
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </aside>

            {/* Right Detail Inspector Column (lg:col-span-7) */}
            <section
              aria-label="Selected report inspector"
              className="lg:col-span-7 lg:sticky lg:top-24"
            >
              {!activeReport ? (
                <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-10 text-center text-sm text-slate-500">
                  Select a report from the queue to inspect details and send an
                  official response.
                </div>
              ) : (
                <article className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 space-y-5">
                  {/* Inspector Header */}
                  <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-data text-sm font-bold text-slate-900">
                          {activeReport.id}
                        </span>
                        <span className="text-xs text-slate-500">
                          · {activeReport.lga} LGA
                          {activeReport.landmark ? ` · ${activeReport.landmark}` : ''} ·{' '}
                          {activeReport.reporter}
                        </span>
                      </div>
                      <p className="text-sm font-semibold text-slate-700">
                        {activeReport.agency}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                          activeReport.urgency === 'High'
                            ? 'bg-red-50 text-red-700'
                            : activeReport.urgency === 'Medium'
                            ? 'bg-amber-50 text-amber-700'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {activeReport.urgency} Urgency
                      </span>
                      <span className="inline-flex items-center gap-1.5 font-mono-data text-xs font-bold text-[#047857] bg-emerald-50 border border-emerald-200/70 px-2.5 py-1 rounded-full tabular-nums">
                        <ThumbsUp className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{activeReport.confirmations}</span>
                      </span>
                    </div>
                  </div>

                  {/* De-escalated Badge when applicable */}
                  {activeReport.classification === 'Heated (De-escalated)' && (
                    <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-800 bg-amber-50 border border-amber-200/80 px-3 py-1 rounded-full">
                      <ShieldCheck
                        className="w-3.5 h-3.5 text-amber-700 shrink-0"
                        aria-hidden="true"
                      />
                      <span>De-escalated by AI</span>
                    </div>
                  )}

                  {/* Clickable Linked Project Badge */}
                  {activeReport.linked_project_id && (
                    <LinkedProjectBadge
                      projectId={activeReport.linked_project_id}
                      projects={projects}
                      onOpenProject={(pid) => {
                        setFocusedProjectId(pid);
                        setActiveTab('projects');
                      }}
                    />
                  )}

                  {/* Full AI Formal Summary */}
                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold text-slate-500">
                      AI Formal Summary
                    </p>
                    <p className="text-[15px] font-medium text-slate-900 leading-relaxed">
                      {activeReport.formal_summary}
                    </p>
                  </div>

                  {/* Location Pin & Open in Maps */}
                  <KwaraPinPreview
                    lga={activeReport.lga}
                    lat={activeReport.lat}
                    lng={activeReport.lng}
                    variant="compact"
                    linkLabel="Open Location Pin in Maps"
                  />

                  {/* Stamped Photos (1-3) + Photo Match / Mismatch Badge & Reason */}
                  {activePhotos.length > 0 ? (
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-semibold text-slate-600">
                          Live Stamped Evidence ({activePhotos.length}/3)
                        </span>
                        <span
                          className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full ${
                            isActivePhotoMismatch
                              ? 'bg-amber-50 text-amber-800 border border-amber-200'
                              : 'bg-emerald-50 text-[#047857]'
                          }`}
                        >
                          {isActivePhotoMismatch && (
                            <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                          )}
                          <span>
                            {isActivePhotoMismatch ? 'Mismatch' : 'Photo Matched'}
                          </span>
                        </span>
                      </div>

                      {isActivePhotoMismatch && (
                        <div
                          role="alert"
                          className="rounded-xl bg-amber-50 border border-amber-200/90 px-3.5 py-2.5 text-xs text-amber-950 flex items-start gap-2"
                        >
                          <AlertTriangle
                            className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                            aria-hidden="true"
                          />
                          <div>
                            <span className="font-semibold">AI Mismatch Reason: </span>
                            <span>
                              {activeReport.photo_reason ||
                                'Attached photo does not visually match the reported civic issue.'}
                            </span>
                          </div>
                        </div>
                      )}

                      {activePhotos.length === 1 ? (
                        <img
                          src={activePhotos[0]}
                          alt={`Stamped evidence for ${activeReport.id}`}
                          referrerPolicy="no-referrer"
                          loading="lazy"
                          onError={(e) => {
                            e.currentTarget.style.display = 'none';
                          }}
                          className="w-full max-h-64 object-cover rounded-xl border border-slate-200/80 bg-slate-100"
                        />
                      ) : (
                        <div
                          className={`grid gap-2.5 ${
                            activePhotos.length === 2 ? 'grid-cols-2' : 'grid-cols-3'
                          }`}
                        >
                          {activePhotos.map((url, idx) => (
                            <img
                              key={`${activeReport.id}-insp-${idx}`}
                              src={url}
                              alt={`Stamped evidence ${idx + 1} for ${activeReport.id}`}
                              referrerPolicy="no-referrer"
                              loading="lazy"
                              onError={(e) => {
                                e.currentTarget.style.display = 'none';
                              }}
                              className="w-full h-36 object-cover rounded-xl border border-slate-200/80 bg-slate-100"
                            />
                          ))}
                        </div>
                      )}

                      {!isActivePhotoMismatch && activeReport.photo_reason && (
                        <p className="text-[11px] text-slate-500">
                          {activeReport.photo_reason}
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="rounded-xl bg-slate-50/80 border border-slate-200/70 px-3.5 py-2.5 flex items-center justify-between text-xs text-slate-500">
                      <span>Photo evidence</span>
                      <span className="font-medium text-slate-600">
                        No live photo attached
                      </span>
                    </div>
                  )}

                  {/* 1-Click Status Buttons */}
                  <div className="space-y-2">
                    <p className="text-xs font-semibold text-slate-500">
                      Update Status (Live to Citizens)
                    </p>
                    <div className="grid grid-cols-3 gap-3">
                      {(
                        [
                          { label: 'Verify', value: 'Verified' },
                          { label: 'In Progress', value: 'In Progress' },
                          { label: 'Resolved', value: 'Resolved' },
                        ] as const
                      ).map((btn) => {
                        const isCurrent = activeReport.status === btn.value;
                        const isBusy = savingId === activeReport.id;
                        return (
                          <button
                            key={btn.value}
                            type="button"
                            disabled={isBusy}
                            aria-pressed={isCurrent}
                            aria-label={`Set ${activeReport.id} status to ${btn.value}`}
                            onClick={() =>
                              void handleStatusChange(activeReport.id, btn.value)
                            }
                            className={`min-h-[46px] px-3 rounded-xl border text-xs font-semibold transition-colors duration-75 cursor-pointer disabled:opacity-60 ${
                              isCurrent
                                ? 'bg-[#047857] border-[#047857] text-white shadow-[0_1px_3px_rgba(4,120,87,0.2)]'
                                : 'bg-slate-50/70 border-slate-200/90 text-slate-800 hover:bg-emerald-50 hover:border-emerald-200'
                            }`}
                          >
                            {btn.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Official Reply Composer */}
                  <div className="space-y-3 pt-2 border-t border-slate-100">
                    {activeReport.official_reply && (
                      <div className="rounded-xl bg-emerald-50/60 border border-emerald-200/70 px-4 py-3 text-xs leading-relaxed text-slate-700">
                        <span className="font-semibold text-slate-900">
                          Current official update:{' '}
                        </span>
                        {activeReport.official_reply}
                      </div>
                    )}

                    <form
                      onSubmit={(e) => void handleSendReply(activeReport, e)}
                      className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
                    >
                      <label
                        htmlFor={`reply-${activeReport.id}`}
                        className="sr-only"
                      >
                        Official reply for {activeReport.id}
                      </label>
                      <input
                        id={`reply-${activeReport.id}`}
                        type="text"
                        maxLength={500}
                        enterKeyHint="send"
                        value={replyDrafts[activeReport.id] ?? ''}
                        onFocus={handleMobileInputFocus}
                        onChange={(e) =>
                          setReplyDrafts((prev) => ({
                            ...prev,
                            [activeReport.id]: e.target.value,
                          }))
                        }
                        placeholder="Write an official update visible to citizens..."
                        className="flex-1 min-w-0 min-h-[46px] px-4 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white transition-colors scroll-mb-28"
                      />
                      <button
                        type="submit"
                        disabled={
                          savingId === activeReport.id ||
                          !(replyDrafts[activeReport.id] ?? '').trim()
                        }
                        aria-label={`Send official reply for ${activeReport.id}`}
                        className="min-h-[46px] px-5 rounded-xl bg-slate-900 hover:bg-slate-800 disabled:opacity-45 text-white text-xs font-semibold inline-flex items-center justify-center gap-2 shrink-0 cursor-pointer transition-colors"
                      >
                        <Send className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Send Reply</span>
                      </button>
                    </form>

                    {savedNotice?.id === activeReport.id && (
                      <p className="text-xs font-semibold text-[#047857] flex items-center gap-1.5">
                        <CheckCircle2
                          className="w-3.5 h-3.5 shrink-0"
                          aria-hidden="true"
                        />
                        <span>{savedNotice.message}</span>
                      </p>
                    )}

                    {/* Inline 2-tap Delete Report control */}
                    <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                      <span className="text-[11px] text-slate-400">
                        Remove duplicate or test report from queue
                      </span>
                      {confirmDeleteReportId === activeReport.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            disabled={savingId === activeReport.id}
                            onClick={() =>
                              void handleDeleteActiveReport(activeReport.id)
                            }
                            className="min-h-[36px] px-3 rounded-lg bg-red-600 hover:bg-red-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Confirm Delete</span>
                          </button>
                          <button
                            type="button"
                            disabled={savingId === activeReport.id}
                            onClick={() => setConfirmDeleteReportId(null)}
                            className="min-h-[36px] px-2.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            setConfirmDeleteReportId(activeReport.id)
                          }
                          aria-label={`Delete report ${activeReport.id}`}
                          className="min-h-[36px] px-3 rounded-lg border border-slate-200/90 bg-white hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-600 text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete Report</span>
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              )}
            </section>
          </div>
        )}

        {/* TAB 2: MANAGE PROJECTS */}
        {activeTab === 'projects' && (
          <AgencyProjectsManager
            projects={projects}
            reports={reports}
            focusedProjectId={focusedProjectId}
            onClearFocusedProject={() => setFocusedProjectId(null)}
            onOpenLinkedReport={(reportId) => {
              setSelectedMda('All');
              setSelectedLga('All');
              setSelectedReportId(reportId);
              setFocusedProjectId(null);
              setActiveTab('queue');
            }}
            onCreateProject={onCreateProject}
            onUpdateProject={onUpdateProject}
            onDeleteProject={onDeleteProject}
          />
        )}

        {/* TAB 3: FLAGGED LOG */}
        {activeTab === 'flagged' && (
          <section aria-label="Flagged unconstructive log" className="space-y-4">
            <div className="rounded-2xl bg-white border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 text-xs leading-relaxed text-slate-600 flex items-start gap-3">
              <ShieldAlert
                className="w-4 h-4 text-slate-500 shrink-0 mt-0.5"
                strokeWidth={1.9}
                aria-hidden="true"
              />
              <span>
                Non-actionable or abusive submissions are logged quietly here for
                audit review and kept out of public citizen feeds.
              </span>
            </div>

            {flaggedLogs.length === 0 ? (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-8 text-center text-sm text-slate-500">
                No flagged entries logged.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {flaggedLogs.map((entry) => {
                  const isConfirming = confirmDeleteFlaggedId === entry.id;
                  return (
                    <article
                      key={entry.id}
                      className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs text-slate-500">
                          <span className="font-mono-data font-semibold text-slate-800">
                            {entry.id}
                          </span>{' '}
                          · {entry.lga} · {entry.detected_language}
                        </p>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-600">
                            Unconstructive
                          </span>
                          {isConfirming ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={savingId === entry.id}
                                onClick={() =>
                                  void handleDeleteFlaggedEntry(entry.id)
                                }
                                className="min-h-[36px] px-2.5 rounded-lg bg-red-600 hover:bg-red-700 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Confirm
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteFlaggedId(null)}
                                className="min-h-[36px] px-2 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteFlaggedId(entry.id)}
                              aria-label={`Delete flagged entry ${entry.id}`}
                              className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors duration-150 ease-out cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
                            </button>
                          )}
                        </div>
                      </div>

                      <p className="text-sm leading-relaxed text-slate-900 font-medium">
                        {entry.formal_summary}
                      </p>

                      <p className="text-xs leading-relaxed text-slate-500 bg-slate-50 rounded-xl px-4 py-3 border border-slate-200/70 italic">
                        “{entry.transcript}”
                      </p>
                    </article>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </main>
    </div>
  );
}
