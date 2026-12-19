import {
  Award,
  Calendar,
  CheckCircle2,
  ChevronDown,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ACHIEVEMENT_MONTHS,
  ACHIEVEMENT_YEARS,
  buildAchievementCardSpeech,
  buildLedgerSummarySpeech,
  filterAchievements,
} from '../shared/achievementUtils.ts';
import { isValidPhotoDataUrl } from '../shared/triageUtils.ts';
import type {
  AchievementEntry,
  AchievementMonth,
  GuideLanguageCode,
  KwaraLga,
  VoicePlaybackMeta,
} from '../shared/types.ts';
import type { PlaybackPhase } from '../utils/speech.ts';
import { ListenLanguageButton } from './ListenLanguageButton.tsx';

interface AchievementLedgerProps {
  selectedLga: KwaraLga;
  achievements: AchievementEntry[];
  speakingLedgerKey: string | null;
  ledgerPlaybackPhase: PlaybackPhase;
  speakingLedgerLang: GuideLanguageCode | null;
  ledgerVoiceMeta?: VoicePlaybackMeta | null;
  onSpeakLedgerInLanguage: (
    key: string,
    englishText: string,
    lang: GuideLanguageCode
  ) => void;
  onStopSpeakLedger: () => void;
}

export function AchievementLedger({
  selectedLga,
  achievements,
  speakingLedgerKey,
  ledgerPlaybackPhase,
  speakingLedgerLang,
  ledgerVoiceMeta = null,
  onSpeakLedgerInLanguage,
  onStopSpeakLedger,
}: AchievementLedgerProps) {
  const [scope, setScope] = useState<'lga' | 'all'>('all');
  const [selectedYear, setSelectedYear] = useState<'All' | number>('All');
  const [selectedMonth, setSelectedMonth] = useState<'All' | AchievementMonth>(
    'All'
  );

  const yearOptions = useMemo(() => {
    const years = new Set<number>(ACHIEVEMENT_YEARS);
    for (const item of achievements) {
      years.add(item.year);
    }
    return Array.from(years).sort((a, b) => b - a);
  }, [achievements]);

  const filters = useMemo(
    () => ({
      scope,
      selectedLga,
      year: selectedYear,
      month: selectedMonth,
    }),
    [scope, selectedLga, selectedYear, selectedMonth]
  );

  const filtered = useMemo(
    () => filterAchievements(achievements, filters),
    [achievements, filters]
  );

  const summaryKey = 'ledger-summary';
  const isSummaryTarget = speakingLedgerKey === summaryKey;

  const activeScopeSubtitle = useMemo(() => {
    const parts: string[] = [
      scope === 'all' ? 'All 16 LGAs' : `${selectedLga} LGA`,
    ];
    if (selectedMonth !== 'All' && selectedYear !== 'All') {
      parts.push(`${selectedMonth} ${selectedYear}`);
    } else if (selectedYear !== 'All') {
      parts.push(String(selectedYear));
    } else if (selectedMonth !== 'All') {
      parts.push(selectedMonth);
    } else {
      parts.push('All Years');
    }
    return parts.join(' · ');
  }, [scope, selectedLga, selectedMonth, selectedYear]);

  return (
    <div className="space-y-5">
      {/* KPI Summary Banner + 4-Language Voice Readout */}
      <section
        aria-label="Verified deliveries summary"
        className="bg-white rounded-2xl border border-emerald-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-4 sm:p-5"
      >
        <div className="flex items-center justify-between gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-100 flex items-center justify-center shrink-0">
              <Award
                className="w-5 h-5 text-[#047857]"
                strokeWidth={2}
                aria-hidden="true"
              />
            </div>
            <div className="min-w-0">
              <p className="font-display font-bold text-[15px] sm:text-base text-slate-900 leading-snug tabular-nums truncate">
                {filtered.length > 999 ? '999+' : filtered.length}{' '}
                {filtered.length === 1
                  ? 'Verified Delivery'
                  : 'Verified Deliveries'}
              </p>
              <p className="text-xs text-slate-500 mt-0.5 truncate">
                {activeScopeSubtitle}
              </p>
            </div>
          </div>

          <ListenLanguageButton
            variant="compact"
            align="right"
            playbackPhase={isSummaryTarget ? ledgerPlaybackPhase : 'idle'}
            activeLanguage={isSummaryTarget ? speakingLedgerLang : null}
            voiceMeta={isSummaryTarget ? ledgerVoiceMeta : null}
            ariaLabel="Listen to verified deliveries summary"
            stopAriaLabel="Stop achievements summary audio"
            onSelectLanguage={(lang) =>
              onSpeakLedgerInLanguage(
                summaryKey,
                buildLedgerSummarySpeech(filtered, filters),
                lang
              )
            }
            onStop={onStopSpeakLedger}
          />
        </div>
      </section>

      {/* Year Filter Pills */}
      <div
        role="tablist"
        aria-label="Filter achievements by year"
        className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5"
      >
        <button
          type="button"
          role="tab"
          aria-selected={selectedYear === 'All'}
          onClick={() => setSelectedYear('All')}
          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold whitespace-nowrap shrink-0 transition-colors duration-150 ease-out cursor-pointer ${
            selectedYear === 'All'
              ? 'bg-slate-900 border-slate-900 text-white'
              : 'bg-white border-slate-200/80 text-slate-600 hover:text-slate-900'
          }`}
        >
          All Years
        </button>

        {yearOptions.map((year) => {
          const isActive = selectedYear === year;
          return (
            <button
              key={year}
              type="button"
              role="tab"
              aria-selected={isActive}
              onClick={() => setSelectedYear(year)}
              className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold tabular-nums whitespace-nowrap shrink-0 transition-colors duration-150 ease-out cursor-pointer ${
                isActive
                  ? 'bg-slate-900 border-slate-900 text-white'
                  : 'bg-white border-slate-200/80 text-slate-600 hover:text-slate-900'
              }`}
            >
              {year}
            </button>
          );
        })}
      </div>

      {/* Compact Month Dropdown + LGA Scope Toggle */}
      <div className="flex items-center gap-2.5">
        <div className="relative flex-1 min-w-0">
          <label htmlFor="ledger-month-filter" className="sr-only">
            Filter achievements by month
          </label>
          <Calendar
            className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <select
            id="ledger-month-filter"
            value={selectedMonth}
            onChange={(e) =>
              setSelectedMonth(e.target.value as 'All' | AchievementMonth)
            }
            className="w-full min-h-[44px] pl-8 pr-8 rounded-xl border border-slate-200/90 bg-white text-[16px] sm:text-xs font-semibold text-slate-800 appearance-none focus:outline-none focus:border-[#047857]"
          >
            <option value="All">All Months</option>
            {ACHIEVEMENT_MONTHS.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
          <ChevronDown
            className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
        </div>

        <div
          role="tablist"
          aria-label="Achievement location scope"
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
            This LGA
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

      {/* Timeline Cards */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-6 text-center space-y-3">
          <p className="text-sm font-semibold text-slate-900">
            No verified deliveries match this filter
          </p>
          <p className="text-xs leading-relaxed text-slate-500">
            Clear your Year, Month, or LGA filter to view all recorded Kwara
            State achievements.
          </p>
          <button
            type="button"
            onClick={() => {
              setScope('all');
              setSelectedYear('All');
              setSelectedMonth('All');
            }}
            className="min-h-[48px] px-5 rounded-xl bg-[#047857] hover:bg-[#065F46] text-white text-xs font-semibold cursor-pointer transition-[transform,background-color] duration-150 ease-out active:scale-[0.97]"
          >
            Show All Deliveries
          </button>
        </div>
      ) : (
        <div
          aria-label="Verified achievements timeline"
          className="relative pl-5 space-y-4 before:content-[''] before:absolute before:left-[6px] before:top-3 before:bottom-3 before:w-[2px] before:bg-emerald-200/80"
        >
          {filtered.map((item) => {
            const cardKey = `ledger-${item.id}`;
            const isCardTarget = speakingLedgerKey === cardKey;
            const validPhotoUrl =
              item.photo_data_url && isValidPhotoDataUrl(item.photo_data_url)
                ? item.photo_data_url
                : null;

            return (
              <article
                key={item.id}
                className="relative bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)] p-5 space-y-3.5"
              >
                {/* Timeline node marker */}
                <span
                  aria-hidden="true"
                  className="w-3 h-3 rounded-full bg-[#047857] ring-4 ring-[#F7F8FA] absolute -left-[19px] top-6"
                />

                {/* Top row: Month Year badge + Delivered badge (max 2 pills) */}
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-slate-100 text-slate-800 whitespace-nowrap">
                    {item.month} {item.year}
                  </span>

                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-50 text-[#047857] whitespace-nowrap">
                    <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                    <span>Delivered</span>
                  </span>
                </div>

                {/* Muted metadata: LGA · MDA · optional ticket reference */}
                <p className="text-xs text-slate-500 leading-snug">
                  {item.source_report_id && (
                    <>
                      <span className="font-mono-data font-semibold text-[#047857]">
                        {item.source_report_id}
                      </span>{' '}
                      ·{' '}
                    </>
                  )}
                  <span className="font-medium text-slate-700">{item.lga}</span>{' '}
                  · {item.agency}
                </p>

                {/* Title & Impact Note */}
                <div className="space-y-1.5">
                  <h2 className="font-display font-bold text-[15px] text-slate-900 leading-snug">
                    {item.title}
                  </h2>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {item.impact_note}
                  </p>
                </div>

                {/* Stamped Photo Proof */}
                {validPhotoUrl && (
                  <div className="w-full aspect-video rounded-xl overflow-hidden border border-slate-200/80 bg-slate-100">
                    <img
                      src={validPhotoUrl}
                      alt={`Verified field photo for ${item.title}`}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      decoding="async"
                      onError={(e) => {
                        e.currentTarget.style.display = 'none';
                      }}
                      className="w-full h-full object-cover"
                    />
                  </div>
                )}

                {/* Bottom row: Citizen verifications + 4-Language Listen button */}
                <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-3">
                  <p className="text-xs font-semibold text-slate-700 flex items-center gap-1.5 tabular-nums min-w-0">
                    <CheckCircle2
                      className="w-4 h-4 text-[#047857] shrink-0"
                      aria-hidden="true"
                    />
                    <span className="truncate">
                      Verified by{' '}
                      {item.citizen_verifications > 999
                        ? '999+'
                        : item.citizen_verifications}{' '}
                      {item.citizen_verifications === 1 ? 'citizen' : 'citizens'}
                    </span>
                  </p>

                  <ListenLanguageButton
                    variant="compact"
                    align="right"
                    playbackPhase={isCardTarget ? ledgerPlaybackPhase : 'idle'}
                    activeLanguage={isCardTarget ? speakingLedgerLang : null}
                    voiceMeta={isCardTarget ? ledgerVoiceMeta : null}
                    ariaLabel={`Listen to ${item.title}`}
                    stopAriaLabel={`Stop audio for ${item.title}`}
                    onSelectLanguage={(lang) =>
                      onSpeakLedgerInLanguage(
                        cardKey,
                        buildAchievementCardSpeech(item),
                        lang
                      )
                    }
                    onStop={onStopSpeakLedger}
                  />
                </div>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
}
