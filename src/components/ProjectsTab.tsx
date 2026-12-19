import {
  ArrowUpRight,
  CheckCircle2,
  ChevronDown,
  FileText,
  Mic,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { PROJECT_SECTORS } from '../shared/kwaraData.ts';
import type {
  AchievementEntry,
  CivicReport,
  GuideLanguageCode,
  KwaraLga,
  KwaraProject,
  ProjectSector,
  VoicePlaybackMeta,
} from '../shared/types.ts';
import type { PlaybackPhase } from '../utils/speech.ts';
import { AchievementLedger } from './AchievementLedger.tsx';
import { KwaraPinPreview } from './KwaraPinPreview.tsx';
import { ProjectMediaHeader } from './ProjectMediaHeader.tsx';
import { ProjectTimeline } from './ProjectTimeline.tsx';

interface ProjectsTabProps {
  selectedLga: KwaraLga;
  projects: KwaraProject[];
  reports: CivicReport[];
  achievements: AchievementEntry[];
  confirmedProjectIds: string[];
  focusedProjectId: string | null;
  speakingLedgerKey: string | null;
  ledgerPlaybackPhase: PlaybackPhase;
  speakingLedgerLang: GuideLanguageCode | null;
  ledgerVoiceMeta?: VoicePlaybackMeta | null;
  onClearFocusedProject: () => void;
  onReportProject: (project: KwaraProject) => void;
  onToggleConfirmProject: (projectId: string) => void;
  onViewReport: (reportId: string) => void;
  onSpeakLedgerInLanguage: (
    key: string,
    englishText: string,
    lang: GuideLanguageCode
  ) => void;
  onStopSpeakLedger: () => void;
}

export function ProjectsTab({
  selectedLga,
  projects,
  reports,
  achievements,
  confirmedProjectIds,
  focusedProjectId,
  speakingLedgerKey,
  ledgerPlaybackPhase,
  speakingLedgerLang,
  ledgerVoiceMeta = null,
  onClearFocusedProject,
  onReportProject,
  onToggleConfirmProject,
  onViewReport,
  onSpeakLedgerInLanguage,
  onStopSpeakLedger,
}: ProjectsTabProps) {
  const [subView, setSubView] = useState<'ongoing' | 'ledger'>('ongoing');
  const [scope, setScope] = useState<'lga' | 'all'>('lga');
  const [sector, setSector] = useState<'All' | ProjectSector>('All');
  const [expandedProjectReports, setExpandedProjectReports] = useState<
    Record<string, boolean>
  >({});

  // When jumped here from a Linked Project badge, guarantee the project is visible & scroll to it
  useEffect(() => {
    if (!focusedProjectId) return;
    setSubView('ongoing');

    const target = projects.find((p) => p.id === focusedProjectId);
    if (target) {
      if (target.lga !== selectedLga) {
        setScope('all');
      }
      setSector('All');
    }

    const scrollTimer = window.setTimeout(() => {
      const el = document.getElementById(`project-card-${focusedProjectId}`);
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);

    return () => window.clearTimeout(scrollTimer);
  }, [focusedProjectId, projects, selectedLga]);

  const filtered = projects.filter((project) => {
    const matchesLga = scope === 'all' || project.lga === selectedLga;
    const matchesSector = sector === 'All' || project.sector === sector;
    return matchesLga && matchesSector;
  });

  return (
    <div className="space-y-6">
      {/* Top 2-Pill Switcher: Ongoing Projects | Achievement Ledger */}
      <div
        role="tablist"
        aria-label="Projects and impact sections"
        className="grid grid-cols-2 gap-1 bg-slate-100 p-1 rounded-2xl border border-slate-200/80"
      >
        <button
          type="button"
          role="tab"
          aria-selected={subView === 'ongoing'}
          onClick={() => setSubView('ongoing')}
          className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
            subView === 'ongoing'
              ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          Ongoing Projects
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={subView === 'ledger'}
          onClick={() => {
            setSubView('ledger');
            if (focusedProjectId) onClearFocusedProject();
          }}
          className={`min-h-[44px] px-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
            subView === 'ledger'
              ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
              : 'text-slate-500 hover:text-slate-900'
          }`}
        >
          <span>Achievement Ledger</span>
          <span
            className={`font-mono-data text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
              subView === 'ledger'
                ? 'bg-emerald-50 text-[#047857]'
                : 'bg-slate-200/80 text-slate-600'
            }`}
          >
            {achievements.length > 999 ? '999+' : achievements.length}
          </span>
        </button>
      </div>

      {subView === 'ledger' ? (
        <AchievementLedger
          selectedLga={selectedLga}
          achievements={achievements}
          speakingLedgerKey={speakingLedgerKey}
          ledgerPlaybackPhase={ledgerPlaybackPhase}
          speakingLedgerLang={speakingLedgerLang}
          ledgerVoiceMeta={ledgerVoiceMeta}
          onSpeakLedgerInLanguage={onSpeakLedgerInLanguage}
          onStopSpeakLedger={onStopSpeakLedger}
        />
      ) : (
        <div className="space-y-5">
          {/* Header + LGA / All 16 LGAs toggle */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <h1 className="font-display font-bold text-lg text-slate-900 leading-tight truncate">
                Public Projects
              </h1>
              <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
                {scope === 'all'
                  ? `${filtered.length} across all 16 LGAs`
                  : `${selectedLga} · ${filtered.length} listed`}
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Project location scope"
              className="flex items-center bg-slate-100 p-0.5 rounded-xl border border-slate-200/80 shrink-0"
            >
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'lga'}
                onClick={() => setScope('lga')}
                className={`min-h-[40px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-colors duration-150 ease-out cursor-pointer ${
                  scope === 'lga'
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                My LGA
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={scope === 'all'}
                onClick={() => setScope('all')}
                className={`min-h-[40px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-colors duration-150 ease-out cursor-pointer ${
                  scope === 'all'
                    ? 'bg-white text-slate-900 shadow-[0_1px_2px_rgba(15,23,42,0.08)]'
                    : 'text-slate-500 hover:text-slate-900'
                }`}
              >
                All 16 LGAs
              </button>
            </div>
          </div>

          {/* Horizontal Sector Filter Buttons */}
          <div
            role="tablist"
            aria-label="Project sector filter"
            className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5 pr-2"
          >
            {PROJECT_SECTORS.map((item) => {
              const isActive = sector === item;
              return (
                <button
                  key={item}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setSector(item)}
                  className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                    isActive
                      ? 'bg-slate-900 border-slate-900 text-white'
                      : 'bg-white border-slate-200/80 text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {item}
                </button>
              );
            })}
          </div>

          {/* Project Cards */}
          {filtered.length === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 text-center space-y-3">
              <p className="text-sm font-semibold text-slate-900">
                No {sector === 'All' ? '' : `${sector.toLowerCase()} `}projects
                listed in {selectedLga}
              </p>
              <p className="text-xs leading-relaxed text-slate-500">
                Switch to All 16 LGAs to explore sampled Kwara State projects.
              </p>
              <button
                type="button"
                onClick={() => {
                  setScope('all');
                  setSector('All');
                }}
                className="min-h-[48px] px-5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold cursor-pointer transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
              >
                View All 16 LGAs
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {filtered.map((project) => {
                const statusPillClass =
                  project.status === 'Completed'
                    ? 'bg-emerald-50 text-[#047857]'
                    : project.status === 'Delayed'
                    ? 'bg-amber-50 text-amber-700'
                    : 'bg-blue-50 text-blue-700';

                const barColorClass =
                  project.status === 'Delayed' ? 'bg-amber-600' : 'bg-[#047857]';
                const hasConfirmedProgress = confirmedProjectIds.includes(
                  project.id
                );
                const progressCount = project.progress_confirmations ?? 0;
                const isFocused = focusedProjectId === project.id;
                const linkedReports = reports.filter(
                  (r) => r.linked_project_id === project.id
                );
                const isReportsExpanded = Boolean(
                  expandedProjectReports[project.id]
                );

                return (
                  <article
                    key={project.id}
                    id={`project-card-${project.id}`}
                    onClick={() => {
                      if (isFocused) onClearFocusedProject();
                    }}
                    className={`bg-white rounded-2xl border overflow-hidden transition-shadow duration-150 ease-out scroll-mt-24 ${
                      isFocused
                        ? 'border-[#047857] ring-2 ring-[#047857]/30 shadow-[0_6px_22px_rgba(4,120,87,0.14)]'
                        : 'border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
                    }`}
                  >
                    {/* Real Nigerian Project Photo (or Agency-uploaded carousel) */}
                    <ProjectMediaHeader project={project} heightClass="aspect-video" />

                    <div className="p-5 space-y-4">
                      {/* Muted metadata + 1 understated status pill */}
                      <div className="flex items-center justify-between gap-3">
                        <p className="text-xs text-slate-500 truncate">
                          <span className="font-mono-data font-semibold text-slate-700">
                            {project.id}
                          </span>{' '}
                          · {project.lga} · {project.sector}
                        </p>
                        <span
                          className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full shrink-0 whitespace-nowrap ${statusPillClass}`}
                        >
                          {project.status}
                        </span>
                      </div>

                      <div className="space-y-1.5">
                        <h2 className="font-display font-bold text-[15px] text-slate-900 leading-snug">
                          {project.title}
                        </h2>
                        <p className="text-xs text-slate-600 leading-relaxed">
                          {project.summary}
                        </p>
                      </div>

                      {/* Progress Bar */}
                      <div className="space-y-2">
                        <div className="flex items-center justify-between text-xs gap-2">
                          <span className="text-slate-500 truncate">
                            {project.agency}
                          </span>
                          <span className="font-mono-data font-semibold text-slate-900 shrink-0 tabular-nums">
                            {project.progress}%
                          </span>
                        </div>
                        <div
                          role="progressbar"
                          aria-valuenow={project.progress}
                          aria-valuemin={0}
                          aria-valuemax={100}
                          aria-label={`${project.title} completion`}
                          className="h-2 rounded-full bg-slate-100 overflow-hidden"
                        >
                          <div
                            className={`h-full rounded-full ${barColorClass}`}
                            style={{ width: `${project.progress}%` }}
                          />
                        </div>
                      </div>

                      {/* Compact 3-Step Project Timeline */}
                      <ProjectTimeline project={project} />

                      {/* Bidirectional Linked Reports Toggle & Expandable List */}
                      {linkedReports.length > 0 && (
                        <div className="space-y-2">
                          <button
                            type="button"
                            aria-expanded={isReportsExpanded}
                            onClick={(e) => {
                              e.stopPropagation();
                              setExpandedProjectReports((prev) => ({
                                ...prev,
                                [project.id]: !prev[project.id],
                              }));
                            }}
                            className="w-full min-h-[44px] px-3 py-2.5 rounded-xl bg-emerald-50/80 hover:bg-emerald-100/70 border border-emerald-200/80 text-xs font-semibold text-[#047857] flex items-center justify-between gap-2 transition-[transform,background-color] duration-150 ease-out active:scale-[0.98] cursor-pointer"
                          >
                            <span className="inline-flex items-center gap-1.5 min-w-0">
                              <FileText
                                className="w-3.5 h-3.5 shrink-0"
                                strokeWidth={1.9}
                                aria-hidden="true"
                              />
                              <span className="tabular-nums truncate">
                                Linked Reports (
                                {linkedReports.length > 999
                                  ? '999+'
                                  : linkedReports.length}
                                )
                              </span>
                            </span>
                            <ChevronDown
                              className={`w-3.5 h-3.5 transition-transform duration-150 ease-out shrink-0 ${
                                isReportsExpanded ? 'rotate-180' : ''
                              }`}
                              strokeWidth={1.9}
                              aria-hidden="true"
                            />
                          </button>

                          {isReportsExpanded && (
                            <div className="space-y-2 pl-1">
                              {linkedReports.map((rep) => (
                                <button
                                  key={rep.id}
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    onViewReport(rep.id);
                                  }}
                                  className="w-full text-left rounded-xl bg-slate-50 hover:bg-emerald-50/70 border border-slate-200/80 hover:border-emerald-200 px-3 py-2.5 space-y-1 transition-colors cursor-pointer group"
                                >
                                  <div className="flex items-center justify-between gap-2 text-[11px]">
                                    <span className="font-mono-data font-bold text-[#047857]">
                                      {rep.id} · {rep.status}
                                    </span>
                                    <span className="inline-flex items-center gap-0.5 font-semibold text-slate-500 group-hover:text-[#047857]">
                                      <span>Track</span>
                                      <ArrowUpRight
                                        className="w-3 h-3"
                                        aria-hidden="true"
                                      />
                                    </span>
                                  </div>
                                  <p className="text-xs text-slate-700 leading-snug line-clamp-2">
                                    {rep.display_summary || rep.formal_summary}
                                  </p>
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Lightweight Kwara LGA Pin + Open Pin in Google Maps */}
                      <KwaraPinPreview
                        lga={project.lga}
                        lat={project.lat}
                        lng={project.lng}
                        variant="compact"
                      />

                      {/* Two-Way Citizen Actions: Short Verify · [count] + Report Issue */}
                      <div className="grid grid-cols-2 gap-2.5">
                        <button
                          type="button"
                          aria-pressed={hasConfirmedProgress}
                          onClick={(e) => {
                            e.stopPropagation();
                            onToggleConfirmProject(project.id);
                          }}
                          aria-label={`Verify progress on ${project.title}, currently ${progressCount} verifications`}
                          className={`min-h-[48px] px-3 rounded-xl border text-xs font-semibold flex items-center justify-center gap-1.5 transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.97] cursor-pointer ${
                            hasConfirmedProgress
                              ? 'bg-[#047857] border-[#047857] text-white'
                              : 'bg-slate-50/80 border-slate-200/85 text-slate-800 hover:bg-emerald-50 hover:border-emerald-200'
                          }`}
                        >
                          <CheckCircle2
                            className="w-4 h-4 shrink-0"
                            strokeWidth={1.9}
                            aria-hidden="true"
                          />
                          <span className="whitespace-nowrap tabular-nums">
                            {hasConfirmedProgress ? 'Verified' : 'Verify'}
                            {progressCount > 0
                              ? ` · ${progressCount > 999 ? '999+' : progressCount}`
                              : ''}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            onReportProject(project);
                          }}
                          aria-label={`Report an issue on ${project.title}`}
                          className="min-h-[48px] px-3 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 text-[#047857] text-xs font-semibold flex items-center justify-center gap-1.5 transition-[transform,background-color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
                        >
                          <Mic
                            className="w-4 h-4 shrink-0"
                            strokeWidth={1.9}
                            aria-hidden="true"
                          />
                          <span className="whitespace-nowrap">Report Issue</span>
                        </button>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
