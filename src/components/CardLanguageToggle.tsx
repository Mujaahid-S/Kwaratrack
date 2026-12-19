import { ChevronDown, Languages, Loader2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { GuideLanguageCode } from '../shared/types.ts';

export type CardDisplayLanguage = 'original' | GuideLanguageCode;

const DISPLAY_OPTIONS: ReadonlyArray<{
  code: CardDisplayLanguage;
  label: string;
  chipLabel: string;
}> = [
  { code: 'original', label: 'Original Language', chipLabel: 'Original' },
  { code: 'en', label: 'Simple English', chipLabel: 'Simple English' },
  { code: 'yo', label: 'Yorùbá', chipLabel: 'Yorùbá' },
  { code: 'ha', label: 'Hausa', chipLabel: 'Hausa' },
  { code: 'pcm', label: 'Pidgin', chipLabel: 'Pidgin' },
];

interface CardLanguageToggleProps {
  selectedLang: CardDisplayLanguage;
  isTranslating?: boolean;
  onSelectLanguage: (lang: CardDisplayLanguage) => void;
}

export function CardLanguageToggle({
  selectedLang,
  isTranslating = false,
  onSelectLanguage,
}: CardLanguageToggleProps) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const handleOutside = (e: MouseEvent | TouchEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('touchstart', handleOutside);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('touchstart', handleOutside);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const activeOption =
    DISPLAY_OPTIONS.find((o) => o.code === selectedLang) || DISPLAY_OPTIONS[0];

  const isTranslated = selectedLang !== 'original';

  return (
    <div ref={wrapRef} className="relative inline-flex flex-wrap items-center gap-2">
      {/* 1-tap Simple English toggle when currently on Original, or quick return to Original */}
      {!isTranslated ? (
        <button
          type="button"
          disabled={isTranslating}
          onClick={() => onSelectLanguage('en')}
          className="min-h-[36px] px-3 rounded-xl border border-slate-200/85 bg-slate-50/90 hover:bg-emerald-50 hover:border-emerald-200 text-xs font-semibold text-slate-600 hover:text-[#047857] inline-flex items-center gap-1.5 transition-[transform,background-color,border-color,color] duration-150 ease-out active:scale-[0.97] cursor-pointer disabled:opacity-60"
        >
          {isTranslating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Languages className="w-3.5 h-3.5 text-[#047857]" strokeWidth={1.9} aria-hidden="true" />
          )}
          <span>Simple English</span>
        </button>
      ) : (
        <button
          type="button"
          disabled={isTranslating}
          onClick={() => onSelectLanguage('original')}
          className="min-h-[36px] px-3 rounded-xl border border-emerald-200/90 bg-emerald-50 text-xs font-semibold text-[#047857] hover:bg-emerald-100/80 inline-flex items-center gap-1.5 transition-[transform,background-color,border-color] duration-150 ease-out active:scale-[0.97] cursor-pointer disabled:opacity-60"
        >
          {isTranslating ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
          ) : (
            <Languages className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
          )}
          <span>{activeOption.chipLabel}</span>
          <span className="text-emerald-700/75 font-normal">· Show original</span>
        </button>
      )}

      {/* Subtle Language picker dropdown (Original, Simple English, Yoruba, Hausa, Pidgin) */}
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Choose display language"
        onClick={() => setOpen((prev) => !prev)}
        className="min-h-[36px] px-2.5 rounded-xl border border-slate-200/80 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-500 hover:text-slate-800 inline-flex items-center gap-1 transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
      >
        <span>Language</span>
        <ChevronDown
          className={`w-3.5 h-3.5 transition-transform duration-150 ease-out ${open ? 'rotate-180' : ''}`}
          strokeWidth={1.9}
          aria-hidden="true"
        />
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Card text language"
          className="absolute left-0 top-full mt-1.5 z-50 w-44 rounded-2xl bg-white border border-slate-200/85 shadow-[0_10px_28px_rgba(15,23,42,0.12)] p-1.5 space-y-0.5"
        >
          {DISPLAY_OPTIONS.map((opt) => {
            const isCurrent = selectedLang === opt.code;
            return (
              <button
                key={opt.code}
                type="button"
                role="menuitem"
                onClick={() => {
                  setOpen(false);
                  onSelectLanguage(opt.code);
                }}
                className={`w-full min-h-[40px] px-2.5 rounded-xl text-left text-xs transition-colors duration-150 ease-out cursor-pointer ${
                  isCurrent
                    ? 'bg-emerald-50 text-[#047857] font-semibold'
                    : 'text-slate-700 hover:bg-slate-50 font-medium'
                }`}
              >
                {opt.label}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
