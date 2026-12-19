import { Building2, ChevronDown, Loader2, Square, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GUIDE_LANGUAGES } from '../shared/ttsUtils.ts';
import type {
  GuideLanguageCode,
  VoicePlaybackMeta,
} from '../shared/types.ts';
import type { PlaybackPhase } from '../utils/speech.ts';

interface TopBarProps {
  guidePlaybackPhase: PlaybackPhase;
  activeGuideLang: GuideLanguageCode | null;
  guideVoiceMeta?: VoicePlaybackMeta | null;
  onSelectGuideLanguage: (lang: GuideLanguageCode) => void;
  onStopGuide: () => void;
  onOpenDemoModal: () => void;
}

export function TopBar({
  guidePlaybackPhase,
  activeGuideLang,
  guideVoiceMeta = null,
  onSelectGuideLanguage,
  onStopGuide,
  onOpenDemoModal,
}: TopBarProps) {
  const [isGuideMenuOpen, setIsGuideMenuOpen] = useState(false);
  const menuContainerRef = useRef<HTMLDivElement | null>(null);
  const logoTapCountRef = useRef(0);
  const logoTapTimerRef = useRef<number | null>(null);

  const isLoading = guidePlaybackPhase === 'loading';
  const isPlaying = guidePlaybackPhase === 'playing';

  useEffect(() => {
    return () => {
      if (logoTapTimerRef.current !== null) {
        window.clearTimeout(logoTapTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!isGuideMenuOpen) return;

    const handlePointerDown = (e: MouseEvent) => {
      if (
        menuContainerRef.current &&
        !menuContainerRef.current.contains(e.target as Node)
      ) {
        setIsGuideMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsGuideMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [isGuideMenuOpen]);

  const handleLogoTap = () => {
    logoTapCountRef.current += 1;
    if (logoTapTimerRef.current !== null) {
      window.clearTimeout(logoTapTimerRef.current);
    }
    if (logoTapCountRef.current >= 3) {
      logoTapCountRef.current = 0;
      logoTapTimerRef.current = null;
      onOpenDemoModal();
      return;
    }
    logoTapTimerRef.current = window.setTimeout(() => {
      logoTapCountRef.current = 0;
      logoTapTimerRef.current = null;
    }, 1200);
  };

  const handleGuideButtonClick = () => {
    if (isLoading || isPlaying) {
      setIsGuideMenuOpen(false);
      onStopGuide();
      return;
    }
    setIsGuideMenuOpen((prev) => !prev);
  };

  return (
    <header className="sticky top-0 z-30 bg-white/95 backdrop-blur-md border-b border-slate-200/80 px-5 py-2.5 flex items-center justify-between gap-3">
      {/* Left: Minimal emerald mark + KwaraTrack wordmark (3 rapid taps open stage-backup modal) */}
      <button
        type="button"
        onClick={handleLogoTap}
        aria-label="KwaraTrack"
        className="min-h-[44px] -ml-1 px-1 flex items-center gap-2.5 min-w-0 shrink-0 text-left rounded-xl cursor-pointer select-none"
      >
        <span
          aria-hidden="true"
          className="w-7 h-7 rounded-lg bg-[#047857] text-white flex items-center justify-center shrink-0"
        >
          <Building2 className="w-4 h-4" strokeWidth={2.2} />
        </span>
        <span className="font-display font-bold text-[16px] tracking-tight text-slate-900 whitespace-nowrap">
          KwaraTrack
        </span>
      </button>

      {/* Right: 4-Language Hear Guide Picker */}
      <div
        ref={menuContainerRef}
        className="relative shrink-0 flex flex-col items-end"
      >
        <button
          type="button"
          onClick={handleGuideButtonClick}
          aria-haspopup="menu"
          aria-expanded={isGuideMenuOpen}
          aria-label={
            isLoading
              ? 'Loading spoken guide'
              : isPlaying
              ? 'Stop spoken guide'
              : 'Hear Guide'
          }
          className={`min-h-[44px] px-3.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.97] cursor-pointer ${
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
              <Volume2 className="w-4 h-4" strokeWidth={1.9} aria-hidden="true" />
              <span>Hear Guide</span>
              <ChevronDown
                className={`w-3.5 h-3.5 transition-transform duration-150 ease-out ${
                  isGuideMenuOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={1.9}
                aria-hidden="true"
              />
            </>
          )}
        </button>

        {isPlaying && guideVoiceMeta?.provider && (
          <span
            title={guideVoiceMeta.fallbackReason || undefined}
            className={`mt-0.5 text-[10px] font-semibold leading-none whitespace-nowrap ${
              guideVoiceMeta.provider === '9jalingo'
                ? 'text-[#047857]'
                : guideVoiceMeta.fallbackReason
                ? 'text-amber-700'
                : 'text-slate-500'
            }`}
          >
            {guideVoiceMeta.provider === '9jalingo'
              ? 'Voice: 9jaLingo'
              : guideVoiceMeta.provider === 'preloaded'
              ? 'Voice: Guide Clip'
              : guideVoiceMeta.provider === 'browser'
              ? 'Voice: Browser'
              : 'Voice: Gemini'}
          </span>
        )}

        {isGuideMenuOpen && (
          <div
            role="menu"
            aria-label="Choose guide language"
            className="absolute right-0 mt-2 w-52 rounded-2xl bg-white border border-slate-200/85 shadow-[0_10px_28px_rgba(15,23,42,0.12)] p-2 z-50 space-y-1"
          >
            <p className="px-2.5 pt-1 pb-1.5 text-[11px] font-semibold text-slate-500 border-b border-slate-100">
              Choose guide language
            </p>
            {GUIDE_LANGUAGES.map((lang) => {
              const isSelected = activeGuideLang === lang.code && isPlaying;
              return (
                <button
                  key={lang.code}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsGuideMenuOpen(false);
                    onSelectGuideLanguage(lang.code);
                  }}
                  className={`w-full min-h-[42px] px-3 py-2 rounded-xl text-left flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-emerald-50 text-[#047857]'
                      : 'text-slate-800 hover:bg-emerald-50/70 hover:text-[#047857]'
                  }`}
                >
                  <span className="text-xs font-semibold">{lang.label}</span>
                  <span className="text-[11px] text-slate-400">
                    {lang.nativeHint}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </header>
  );
}
