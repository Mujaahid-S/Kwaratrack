import { Building2, Loader2, Square, Volume2 } from 'lucide-react';
import type { PlaybackPhase } from '../utils/speech.ts';

interface TopBarProps {
  guidePlaybackPhase: PlaybackPhase;
  onToggleHearGuide: () => void;
}

export function TopBar({
  guidePlaybackPhase,
  onToggleHearGuide,
}: TopBarProps) {
  const isLoading = guidePlaybackPhase === 'loading';
  const isPlaying = guidePlaybackPhase === 'playing';

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-5 py-3.5 flex items-center justify-between gap-3">
      {/* Left: Minimal emerald mark + KwaraTrack wordmark + subtle Demo pill */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        <span
          aria-hidden="true"
          className="w-7 h-7 rounded-lg bg-[#047857] text-white flex items-center justify-center shrink-0"
        >
          <Building2 className="w-4 h-4" strokeWidth={2.2} />
        </span>
        <span className="font-display font-bold text-[16px] tracking-tight text-slate-900 whitespace-nowrap">
          KwaraTrack
        </span>
        <span className="text-[11px] font-medium text-slate-500 bg-slate-100 border border-slate-200/70 px-2 py-0.5 rounded-full whitespace-nowrap">
          Demo
        </span>
      </div>

      {/* Right: Hear Guide spoken onboarding audio button */}
      <button
        type="button"
        onClick={onToggleHearGuide}
        aria-label={
          isLoading
            ? 'Loading spoken guide'
            : isPlaying
            ? 'Stop spoken guide'
            : 'Hear Guide'
        }
        className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
          isPlaying
            ? 'bg-[#047857] border-[#047857] text-white'
            : 'bg-emerald-50 border-emerald-200/80 text-[#047857] hover:bg-emerald-100/80'
        }`}
      >
        {isLoading ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            <span>Loading</span>
          </>
        ) : isPlaying ? (
          <>
            <Square className="w-3 h-3 fill-white" aria-hidden="true" />
            <span>Stop Guide</span>
          </>
        ) : (
          <>
            <Volume2 className="w-4 h-4" strokeWidth={2} aria-hidden="true" />
            <span>Hear Guide</span>
          </>
        )}
      </button>
    </header>
  );
}
