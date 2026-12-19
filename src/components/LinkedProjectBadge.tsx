import { ArrowUpRight, FolderKanban } from 'lucide-react';
import type { KwaraProject } from '../shared/types.ts';

interface LinkedProjectBadgeProps {
  projectId: string;
  projects: KwaraProject[];
  onOpenProject: (projectId: string) => void;
}

export function LinkedProjectBadge({
  projectId,
  projects,
  onOpenProject,
}: LinkedProjectBadgeProps) {
  const matched = projects.find((p) => p.id === projectId);
  const title = matched?.title || 'Kwara Public Project';

  return (
    <button
      type="button"
      onClick={() => onOpenProject(projectId)}
      aria-label={`Open linked project ${projectId}: ${title}`}
      className="w-full min-h-[44px] text-left rounded-xl bg-emerald-50/85 hover:bg-emerald-100/80 border border-emerald-200/85 px-3 py-2.5 text-xs text-[#047857] flex items-center justify-between gap-2 transition-colors duration-150 ease-out cursor-pointer group"
    >
      <span className="flex items-center gap-2 min-w-0">
        <FolderKanban
          className="w-3.5 h-3.5 text-[#047857] shrink-0"
          strokeWidth={1.9}
          aria-hidden="true"
        />
        <span className="truncate">
          <span className="font-semibold">Linked Project: </span>
          <span className="font-mono-data font-bold">{projectId}</span>
          <span className="font-medium"> · {title}</span>
        </span>
      </span>
      <ArrowUpRight
        className="w-3.5 h-3.5 shrink-0 text-[#047857] transition-transform duration-150 ease-out group-hover:translate-x-0.5 group-hover:-translate-y-0.5"
        strokeWidth={1.9}
        aria-hidden="true"
      />
    </button>
  );
}
