import { ChevronDown, Loader2, Square, Volume2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { GUIDE_LANGUAGES } from '../shared/ttsUtils.ts';
import type { GuideLanguageCode } from '../shared/types.ts';
import type { PlaybackPhase } from '../utils/speech.ts';

interface ListenLanguageButtonProps {
  playbackPhase: PlaybackPhase;
  activeLanguage?: GuideLanguageCode | null;
  ariaLabel: string;
  stopAriaLabel?: string;
  variant?: 'compact' | 'full';
  align?: 'left' | 'right';
  onSelectLanguage: (lang: GuideLanguageCode) => void;
  onStop: () => void;
}

export function ListenLanguageButton({
  playbackPhase,
  activeLanguage = null,
  ariaLabel,
  stopAriaLabel = 'Stop audio playback',
  variant = 'compact',
  align = 'right',
  onSelectLanguage,
  onStop,
}: ListenLanguageButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const isLoading = playbackPhase === 'loading';
  const isPlaying = playbackPhase === 'playing';
  const isActive = isLoading || isPlaying;

  useEffect(() => {
    if (!menuOpen) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(e.target as Node)
      ) {
        setMenuOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [menuOpen]);

  const handleMainClick = () => {
    if (isActive) {
      setMenuOpen(false);
      onStop();
      return;
    }
    setMenuOpen((prev) => !prev);
  };

  const handlePick = (code: GuideLanguageCode) => {
    setMenuOpen(false);
    onSelectLanguage(code);
  };

  const fullClasses = isPlaying
    ? 'w-full min-h-[48px] px-4 rounded-xl border bg-[#047857] border-[#047857] text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors duration-150 ease-out cursor-pointer'
    : 'w-full min-h-[48px] px-4 rounded-xl border bg-emerald-50 border-emerald-200/80 text-[#047857] hover:bg-emerald-100/80 text-xs font-semibold flex items-center justify-center gap-2 transition-colors duration-150 ease-out cursor-pointer';

  const compactClasses = isPlaying
    ? 'min-h-[44px] px-2.5 rounded-xl border bg-[#047857] border-[#047857] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 ease-out cursor-pointer'
    : 'min-h-[44px] px-2.5 rounded-xl border bg-slate-50/80 border-slate-200/85 text-slate-700 hover:bg-emerald-50 hover:border-emerald-200 hover:text-[#047857] text-xs font-semibold inline-flex items-center justify-center gap-1.5 whitespace-nowrap shrink-0 transition-colors duration-150 ease-out cursor-pointer';

  return (
    <div
      ref={containerRef}
      className={variant === 'full' ? 'relative w-full' : 'relative shrink-0'}
    >
      <button
        type="button"
        onClick={handleMainClick}
        aria-haspopup={isActive ? undefined : 'menu'}
        aria-expanded={isActive ? undefined : menuOpen}
        aria-label={isActive ? stopAriaLabel : ariaLabel}
        className={variant === 'full' ? fullClasses : compactClasses}
      >
        {isLoading ? (
          <>
            <Loader2
              className="w-3.5 h-3.5 animate-spin text-[#047857]"
              aria-hidden="true"
            />
            <span>{variant === 'full' ? 'Preparing audio...' : 'Loading'}</span>
          </>
        ) : isPlaying ? (
          <>
            <Square className="w-3 h-3 fill-white shrink-0" aria-hidden="true" />
            <span>{variant === 'full' ? 'Stop audio' : 'Stop'}</span>
          </>
        ) : (
          <>
            <Volume2
              className="w-3.5 h-3.5 text-[#047857] shrink-0"
              strokeWidth={1.9}
              aria-hidden="true"
            />
            <span>Listen</span>
            <ChevronDown
              className={`w-3 h-3 opacity-70 transition-transform duration-150 ease-out shrink-0 ${
                menuOpen ? 'rotate-180' : ''
              }`}
              strokeWidth={1.9}
              aria-hidden="true"
            />
          </>
        )}
      </button>

      {menuOpen && !isActive && (
        <div
          role="menu"
          aria-label="Choose language to listen"
          className={`absolute bottom-full mb-2 z-50 w-44 rounded-2xl bg-white border border-slate-200/85 shadow-[0_10px_28px_rgba(15,23,42,0.12)] p-1.5 space-y-0.5 ${
            variant === 'full'
              ? 'left-1/2 -translate-x-1/2 w-56'
              : align === 'left'
              ? 'left-0'
              : 'right-0'
          }`}
        >
          <p className="px-2.5 pt-1 pb-1 text-[11px] font-semibold text-slate-500">
            Listen in
          </p>
          {GUIDE_LANGUAGES.map((lang) => {
            const isSelected = activeLanguage === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                role="menuitem"
                onClick={() => handlePick(lang.code)}
                className={`w-full min-h-[40px] px-2.5 rounded-xl text-left flex items-center justify-between gap-2 transition-colors duration-150 ease-out cursor-pointer ${
                  isSelected
                    ? 'bg-emerald-50 text-[#047857] font-semibold'
                    : 'text-slate-700 hover:bg-slate-50 hover:text-slate-900'
                }`}
              >
                <span className="text-xs font-semibold">{lang.label}</span>
                <span className="text-[10px] text-slate-400 uppercase font-mono-data">
                  {lang.code}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
