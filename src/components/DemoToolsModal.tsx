import { ArrowUpRight, Building2, FlaskConical, Play, X } from 'lucide-react';
import { useEffect } from 'react';
import { SAMPLE_PROMPTS } from '../shared/kwaraData.ts';

interface DemoToolsModalProps {
  isOpen: boolean;
  isBusy: boolean;
  onTriggerScenario: (sampleText: string) => void;
  onOpenAgencyPortal: () => void;
  onClose: () => void;
}

export function DemoToolsModal({
  isOpen,
  isBusy,
  onTriggerScenario,
  onOpenAgencyPortal,
  onClose,
}: DemoToolsModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="demo-tools-title"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/50 backdrop-blur-[2px] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-[400px] bg-white rounded-2xl border border-slate-200/80 shadow-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-7 h-7 rounded-lg bg-emerald-50 text-[#047857] flex items-center justify-center shrink-0">
              <FlaskConical className="w-4 h-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <h2
                id="demo-tools-title"
                className="font-display font-bold text-sm text-slate-900 truncate"
              >
                Demo Sandbox Tools
              </h2>
              <p className="text-[11px] text-slate-500 truncate">
                Live AI test triggers &amp; agency shortcut
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close demo tools"
            className="min-h-[36px] min-w-[36px] rounded-lg flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-2.5">
            <p className="text-xs font-semibold text-slate-500">
              Run a live multilingual test report
            </p>
            <div className="grid grid-cols-1 gap-2.5">
              {SAMPLE_PROMPTS.map((sample) => (
                <button
                  key={sample.id}
                  type="button"
                  disabled={isBusy}
                  onClick={() => onTriggerScenario(sample.text)}
                  className="w-full min-h-[52px] px-3.5 py-2.5 rounded-xl border border-slate-200/80 bg-slate-50/70 hover:bg-emerald-50/80 hover:border-emerald-200 text-left flex items-center justify-between gap-3 transition-colors cursor-pointer disabled:opacity-55"
                >
                  <div className="min-w-0">
                    <span className="block text-xs font-semibold text-slate-900 leading-snug">
                      {sample.label}
                    </span>
                    <span className="block text-[11px] text-slate-500 mt-0.5 truncate">
                      {sample.languageHint}
                    </span>
                  </div>
                  <Play
                    className="w-3.5 h-3.5 text-[#047857] shrink-0"
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100">
            <a
              href="/agency"
              onClick={(e) => {
                e.preventDefault();
                onOpenAgencyPortal();
              }}
              className="w-full min-h-[46px] px-4 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Building2 className="w-4 h-4" aria-hidden="true" />
              <span>Open Agency Portal (/agency)</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </div>
        </div>
      </div>
    </div>
  );
}
