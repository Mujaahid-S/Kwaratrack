import { Mic } from 'lucide-react';
import { useState } from 'react';
import { PROJECT_SECTORS } from '../shared/kwaraData.ts';
import type {
  AchievementEntry,
  KwaraLga,
  KwaraProject,
  ProjectSector,
} from '../shared/types.ts';
import type { PlaybackPhase } from '../utils/speech.ts';
import { AchievementLedger } from './AchievementLedger.tsx';

interface ProjectsTabProps {
  selectedLga: KwaraLga;
  projects: KwaraProject[];
  achievements: AchievementEntry[];
  speakingLedgerKey: string | null;
  ledgerPlaybackPhase: PlaybackPhase;
  onReportProject: (project: KwaraProject) => void;
  onToggleSpeakLedger: (key: string, text: string) => void;
}

export function ProjectsTab({
  selectedLga,
  projects,
  achievements,
  speakingLedgerKey,
  ledgerPlaybackPhase,
  onReportProject,
  onToggleSpeakLedger,
}: ProjectsTabProps) {
  const [subView, setSubView] = useState<'ongoing' | 'ledger'>('ongoing');
  const [scope, setScope] = useState<'lga' | 'all'>('lga');
  const [sector, setSector] = useState<'All' | ProjectSector>('All');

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
          onClick={() => setSubView('ledger')}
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
            {achievements.length}
          </span>
        </button>
      </div>

      {subView === 'ledger' ? (
        <AchievementLedger
          selectedLga={selectedLga}
          achievements={achievements}
          speakingLedgerKey={speakingLedgerKey}
          ledgerPlaybackPhase={ledgerPlaybackPhase}
          onToggleSpeakLedger={onToggleSpeakLedger}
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
                className={`min-h-[38px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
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
                className={`min-h-[38px] px-3 rounded-[10px] text-xs font-semibold whitespace-nowrap transition-all cursor-pointer ${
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
            <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-6 text-center space-y-3">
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
                className="min-h-[48px] px-5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold cursor-pointer transition-colors"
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

                return (
                  <article
                    key={project.id}
                    className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 space-y-4"
                  >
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
                        <span className="font-mono-data font-semibold text-slate-900 shrink-0">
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

                    {/* 1-tap Report CTA */}
                    <button
                      type="button"
                      onClick={() => onReportProject(project)}
                      aria-label={`Report an issue on ${project.title}`}
                      className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200/80 text-[#047857] text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <Mic
                        className="w-4 h-4"
                        strokeWidth={2}
                        aria-hidden="true"
                      />
                      <span>Report</span>
                    </button>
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
