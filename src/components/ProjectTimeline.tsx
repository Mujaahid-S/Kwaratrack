import { Check } from 'lucide-react';
import type { KwaraProject } from '../shared/types.ts';

interface ProjectTimelineProps {
  project: KwaraProject;
}

export function ProjectTimeline({ project }: ProjectTimelineProps) {
  const startedLabel = project.timeline?.started || '2026';
  const currentStageLabel =
    project.timeline?.current_stage ||
    (project.status === 'Completed'
      ? 'Completed'
      : project.status === 'Delayed'
      ? 'Review Stage'
      : 'Active Works');
  const targetLabel = project.timeline?.target || 'Q4 2026';

  const isCompleted = project.status === 'Completed' || project.progress >= 100;
  const isDelayed = project.status === 'Delayed';

  const steps = [
    {
      label: 'Started',
      value: startedLabel,
      reached: true,
      active: false,
      warn: false,
    },
    {
      label: 'Current Stage',
      value: currentStageLabel,
      reached: true,
      active: !isCompleted,
      warn: isDelayed,
    },
    {
      label: 'Target',
      value: targetLabel,
      reached: isCompleted,
      active: isCompleted,
      warn: false,
    },
  ];

  return (
    <div
      aria-label={`Project timeline: started ${startedLabel}, current stage ${currentStageLabel}, target ${targetLabel}`}
      className="rounded-xl bg-slate-50/90 border border-slate-200/70 px-3 py-2.5"
    >
      <div className="grid grid-cols-3 gap-2">
        {steps.map((step, index) => (
          <div key={step.label} className="flex flex-col items-center text-center min-w-0">
            <div className="flex items-center justify-center w-full relative mb-1.5">
              {index > 0 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-0 right-1/2 top-1/2 -translate-y-1/2 h-0.5 ${
                    step.reached ? 'bg-[#047857]' : 'bg-slate-200'
                  }`}
                />
              )}
              {index < steps.length - 1 && (
                <span
                  aria-hidden="true"
                  className={`absolute left-1/2 right-0 top-1/2 -translate-y-1/2 h-0.5 ${
                    steps[index + 1].reached ? 'bg-[#047857]' : 'bg-slate-200'
                  }`}
                />
              )}
              <span
                className={`relative z-10 w-5 h-5 rounded-full flex items-center justify-center text-[10px] font-bold border-2 ${
                  step.warn
                    ? 'bg-amber-500 border-amber-500 text-white'
                    : step.reached
                    ? 'bg-[#047857] border-[#047857] text-white'
                    : 'bg-white border-slate-300 text-slate-400'
                }`}
              >
                {step.reached ? (
                  <Check className="w-3 h-3" strokeWidth={2.5} aria-hidden="true" />
                ) : (
                  index + 1
                )}
              </span>
            </div>
            <span className="text-[10px] font-medium text-slate-500 leading-none">
              {step.label}
            </span>
            <span
              className={`text-[11px] mt-1 leading-snug line-clamp-2 max-w-full ${
                step.warn
                  ? 'font-semibold text-amber-800'
                  : step.active
                  ? 'font-semibold text-[#047857]'
                  : 'font-semibold text-slate-700'
              }`}
              title={step.value}
            >
              {step.value}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
