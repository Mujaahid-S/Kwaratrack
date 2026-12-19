import { ChevronLeft, ChevronRight, Film, Image as ImageIcon } from 'lucide-react';
import { useEffect, useState } from 'react';
import {
  isValidProjectImageUrl,
  isValidProjectVideoDataUrl,
} from '../shared/triageUtils.ts';
import type { KwaraProject, ProjectMediaItem } from '../shared/types.ts';

interface ProjectMediaHeaderProps {
  project: KwaraProject;
  heightClass?: string;
}

function getValidProjectMedia(project: KwaraProject): ProjectMediaItem[] {
  const items: ProjectMediaItem[] = [];
  if (Array.isArray(project.media)) {
    for (const item of project.media) {
      if (!item || typeof item.url !== 'string') continue;
      if (item.type === 'image' && isValidProjectImageUrl(item.url)) {
        items.push(item);
      } else if (item.type === 'video' && isValidProjectVideoDataUrl(item.url)) {
        items.push(item);
      }
    }
  }
  if (
    items.length === 0 &&
    project.photo_data_url &&
    isValidProjectImageUrl(project.photo_data_url)
  ) {
    items.push({ type: 'image', url: project.photo_data_url });
  }
  return items;
}

export function ProjectMediaHeader({
  project,
  heightClass = 'aspect-video',
}: ProjectMediaHeaderProps) {
  const mediaItems = getValidProjectMedia(project);
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedUrls, setFailedUrls] = useState<Record<string, boolean>>({});

  useEffect(() => {
    setActiveIndex(0);
  }, [project.id]);

  const safeIndex =
    mediaItems.length > 0 ? Math.min(activeIndex, mediaItems.length - 1) : 0;
  const activeItem = mediaItems[safeIndex];
  const isImageBroken = Boolean(
    activeItem && activeItem.type === 'image' && failedUrls[activeItem.url]
  );

  // Clean minimal slate gradient fallback when no photo exists or remote photo errors (zero cartoon SVGs)
  if (!activeItem || isImageBroken) {
    return (
      <div
        className={`relative w-full ${heightClass} overflow-hidden border-b border-slate-200/80 bg-gradient-to-br from-slate-100 via-slate-200/80 to-slate-300/70 flex flex-col justify-end p-3.5`}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/90 border border-slate-200/80 px-2.5 py-1 text-[11px] font-semibold text-slate-700 shadow-xs">
            <ImageIcon className="w-3.5 h-3.5 text-[#047857]" aria-hidden="true" />
            <span>
              {project.lga} · {project.sector}
            </span>
          </span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`relative w-full ${heightClass} overflow-hidden border-b border-slate-200/80 bg-slate-900`}
    >
      {activeItem.type === 'video' ? (
        <video
          src={activeItem.url}
          controls
          playsInline
          className="w-full h-full object-cover bg-black"
        />
      ) : (
        <img
          src={activeItem.url}
          alt={`${project.title} — ${project.lga}, Kwara State`}
          loading="lazy"
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() =>
            setFailedUrls((prev) => ({ ...prev, [activeItem.url]: true }))
          }
          className="w-full h-full object-cover"
        />
      )}

      {/* Subtle bottom gradient for crisp readability of overlay badges */}
      {activeItem.type === 'image' && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-slate-950/60 via-slate-950/20 to-transparent"
        />
      )}

      {/* Top-left media counter & type pill when multiple items or video */}
      {(mediaItems.length > 1 || activeItem.type === 'video') && (
        <div className="absolute top-2.5 left-3 flex items-center gap-1.5 pointer-events-none">
          <span className="inline-flex items-center gap-1 rounded-full bg-slate-950/75 text-white px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-xs">
            {activeItem.type === 'video' ? (
              <Film className="w-3 h-3 text-emerald-300" aria-hidden="true" />
            ) : (
              <ImageIcon className="w-3 h-3 text-emerald-300" aria-hidden="true" />
            )}
            <span>
              {mediaItems.length > 1
                ? `${safeIndex + 1} / ${mediaItems.length}`
                : 'Site Video'}
            </span>
          </span>
        </div>
      )}

      {/* Bottom-left subtle LGA · Sector location label */}
      {activeItem.type === 'image' && (
        <div className="absolute bottom-2.5 left-3 pointer-events-none">
          <span className="inline-flex items-center rounded-full bg-slate-950/65 text-white/95 px-2.5 py-0.5 text-[10px] font-semibold backdrop-blur-xs">
            {project.lga} · {project.sector}
          </span>
        </div>
      )}

      {/* Carousel controls if > 1 media item */}
      {mediaItems.length > 1 && (
        <>
          <button
            type="button"
            onClick={() =>
              setActiveIndex(
                (prev) => (prev - 1 + mediaItems.length) % mediaItems.length
              )
            }
            aria-label="Previous project media"
            className="absolute left-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 ease-out active:scale-[0.95]"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={() =>
              setActiveIndex((prev) => (prev + 1) % mediaItems.length)
            }
            aria-label="Next project media"
            className="absolute right-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-slate-950/70 hover:bg-slate-950 text-white flex items-center justify-center cursor-pointer transition-[transform,background-color] duration-150 ease-out active:scale-[0.95]"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </>
      )}
    </div>
  );
}
