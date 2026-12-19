import {
  ArrowUpRight,
  Award,
  CheckCircle2,
  ChevronDown,
  FileText,
  Film,
  ImagePlus,
  Loader2,
  LocateFixed,
  Plus,
  Save,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_LGA,
  KWARA_LGAS,
  KWARA_MDAS,
  getLgaCoordinates,
} from '../shared/kwaraData.ts';
import type {
  CivicReport,
  CreateProjectPayload,
  KwaraLga,
  KwaraMda,
  KwaraProject,
  ProjectMediaItem,
  ProjectSector,
  ProjectStatus,
  UpdateProjectPayload,
} from '../shared/types.ts';
import { KwaraPinPreview } from './KwaraPinPreview.tsx';
import { ProjectMediaHeader } from './ProjectMediaHeader.tsx';
import { ProjectTimeline } from './ProjectTimeline.tsx';

const SECTORS: readonly ProjectSector[] = [
  'Roads',
  'Schools',
  'Health',
  'Water',
  'Environment',
];

const PROJECT_STATUSES: readonly ProjectStatus[] = [
  'Ongoing',
  'Completed',
  'Delayed',
];

const MAX_PROJECT_MEDIA = 4;
const MAX_VIDEO_BYTES = 6 * 1024 * 1024;

function compressImageFileToJpeg(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const maxWidth = 960;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const targetW = Math.max(1, Math.round(img.width * scale));
        const targetH = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('Canvas context unavailable'));
          return;
        }
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        URL.revokeObjectURL(objectUrl);
        resolve(dataUrl);
      } catch (err) {
        URL.revokeObjectURL(objectUrl);
        reject(err);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      reject(new Error('Could not decode selected image file'));
    };
    img.src = objectUrl;
  });
}

function readVideoFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (file.size > MAX_VIDEO_BYTES) {
      reject(new Error('Video clip must be 6MB or smaller.'));
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:video/')) {
        resolve(reader.result);
      } else {
        reject(new Error('Unsupported video format.'));
      }
    };
    reader.onerror = () => reject(new Error('Could not read video file.'));
    reader.readAsDataURL(file);
  });
}

interface AgencyProjectsManagerProps {
  projects: KwaraProject[];
  reports: CivicReport[];
  focusedProjectId?: string | null;
  openNewProjectSignal?: number;
  onClearFocusedProject?: () => void;
  onOpenLinkedReport?: (reportId: string) => void;
  onCreateProject: (payload: CreateProjectPayload) => Promise<void>;
  onUpdateProject: (
    projectId: string,
    patch: UpdateProjectPayload
  ) => Promise<void>;
  onDeleteProject: (projectId: string) => Promise<void>;
}

export function AgencyProjectsManager({
  projects,
  reports,
  focusedProjectId = null,
  openNewProjectSignal = 0,
  onClearFocusedProject,
  onOpenLinkedReport,
  onCreateProject,
  onUpdateProject,
  onDeleteProject,
}: AgencyProjectsManagerProps) {
  const [showNewForm, setShowNewForm] = useState(openNewProjectSignal > 0);
  const [expandedLinkedIds, setExpandedLinkedIds] = useState<
    Record<string, boolean>
  >({});

  useEffect(() => {
    if (openNewProjectSignal <= 0) return;
    setShowNewForm(true);
    const timer = window.setTimeout(() => {
      const formEl = document.getElementById('agency-new-project-form');
      if (formEl) {
        formEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }
      const titleInput = document.getElementById('new-project-title');
      if (titleInput instanceof HTMLInputElement) {
        titleInput.focus({ preventScroll: true });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [openNewProjectSignal]);

  useEffect(() => {
    if (!focusedProjectId) return;
    const timer = window.setTimeout(() => {
      const el = document.getElementById(
        `agency-project-card-${focusedProjectId}`
      );
      if (el) {
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 80);
    return () => window.clearTimeout(timer);
  }, [focusedProjectId]);

  // New project form state
  const defaultCoords = getLgaCoordinates(DEFAULT_LGA);
  const [title, setTitle] = useState('');
  const [lga, setLga] = useState<KwaraLga>(DEFAULT_LGA);
  const [sector, setSector] = useState<ProjectSector>('Roads');
  const [agency, setAgency] = useState<KwaraMda>(KWARA_MDAS[0]);
  const [status, setStatus] = useState<ProjectStatus>('Ongoing');
  const [progress, setProgress] = useState<number>(25);
  const [summary, setSummary] = useState('');
  const [timelineStarted, setTimelineStarted] = useState('Dec 2026');
  const [timelineStage, setTimelineStage] = useState('Site Mobilization');
  const [timelineTarget, setTimelineTarget] = useState('Q3 2027');
  const [mediaItems, setMediaItems] = useState<ProjectMediaItem[]>([]);
  const [latInput, setLatInput] = useState<string>(defaultCoords.lat.toFixed(4));
  const [lngInput, setLngInput] = useState<string>(defaultCoords.lng.toFixed(4));
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsFeedback, setGpsFeedback] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [isCreating, setIsCreating] = useState(false);

  // Per-project inline progress slider state, delete confirm, & notices
  const [progressDrafts, setProgressDrafts] = useState<Record<string, number>>({});
  const [busyProjectId, setBusyProjectId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [projectNotice, setProjectNotice] = useState<{
    id: string;
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const parsedLat = Number(latInput);
  const parsedLng = Number(lngInput);
  const previewLat = Number.isFinite(parsedLat)
    ? parsedLat
    : getLgaCoordinates(lga).lat;
  const previewLng = Number.isFinite(parsedLng)
    ? parsedLng
    : getLgaCoordinates(lga).lng;

  const handleSelectLga = (nextLga: KwaraLga) => {
    setLga(nextLga);
    const nextCoords = getLgaCoordinates(nextLga);
    setLatInput(nextCoords.lat.toFixed(4));
    setLngInput(nextCoords.lng.toFixed(4));
    setGpsFeedback(null);
  };

  const handleSelectStatus = (nextStatus: ProjectStatus) => {
    setStatus(nextStatus);
    if (nextStatus === 'Completed') {
      setProgress(100);
      setTimelineStage('Handed Over');
    }
  };

  const handleUseMyGpsPin = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsFeedback('GPS not available in this browser — using LGA coordinates.');
      return;
    }
    setGpsLoading(true);
    setGpsFeedback(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLatInput(pos.coords.latitude.toFixed(5));
        setLngInput(pos.coords.longitude.toFixed(5));
        setGpsFeedback('Pinned to your current GPS coordinates.');
        setGpsLoading(false);
      },
      () => {
        setGpsFeedback('Location permission unavailable — edit coordinates or keep LGA pin.');
        setGpsLoading(false);
      },
      { enableHighAccuracy: true, timeout: 6000, maximumAge: 60000 }
    );
  };

  const handleMediaFileChange = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    setFormError(null);

    try {
      const nextItems: ProjectMediaItem[] = [...mediaItems];
      for (const file of files) {
        if (nextItems.length >= MAX_PROJECT_MEDIA) break;
        if (file.type.startsWith('video/')) {
          const videoUrl = await readVideoFileAsDataUrl(file);
          nextItems.push({ type: 'video', url: videoUrl });
        } else if (file.type.startsWith('image/')) {
          const compressed = await compressImageFileToJpeg(file);
          nextItems.push({ type: 'image', url: compressed });
        }
      }
      setMediaItems(nextItems.slice(0, MAX_PROJECT_MEDIA));
    } catch (err) {
      setFormError(
        err instanceof Error
          ? err.message
          : 'Could not process the selected file. Try standard JPG/PNG photos or a short MP4/WebM clip (max 6MB).'
      );
    } finally {
      e.target.value = '';
    }
  };

  const resetForm = () => {
    const coords = getLgaCoordinates(DEFAULT_LGA);
    setTitle('');
    setLga(DEFAULT_LGA);
    setSector('Roads');
    setAgency(KWARA_MDAS[0]);
    setStatus('Ongoing');
    setProgress(25);
    setSummary('');
    setTimelineStarted('Dec 2026');
    setTimelineStage('Site Mobilization');
    setTimelineTarget('Q3 2027');
    setMediaItems([]);
    setLatInput(coords.lat.toFixed(4));
    setLngInput(coords.lng.toFixed(4));
    setGpsFeedback(null);
    setFormError(null);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedTitle = title.trim();
    if (cleanedTitle.length < 3) {
      setFormError('Enter a project title (at least 3 characters).');
      return;
    }

    const firstImage =
      mediaItems.find((item) => item.type === 'image')?.url ?? null;

    setFormError(null);
    setIsCreating(true);
    try {
      await onCreateProject({
        title: cleanedTitle,
        lga,
        sector,
        agency,
        status,
        progress: status === 'Completed' ? 100 : progress,
        summary: summary.trim(),
        photo_data_url: firstImage,
        media: mediaItems,
        timeline: {
          started: timelineStarted.trim() || 'Dec 2026',
          current_stage:
            timelineStage.trim() ||
            (status === 'Completed' ? 'Handed Over' : 'Active Works'),
          target: timelineTarget.trim() || 'Q3 2027',
        },
        lat: previewLat,
        lng: previewLng,
      });
      resetForm();
      setShowNewForm(false);
      setProjectNotice({
        id: 'GLOBAL',
        text:
          status === 'Completed'
            ? 'Project published & recorded in Citizen Achievement Ledger.'
            : 'Project published live to Citizen Projects tab.',
      });
      window.setTimeout(() => {
        setProjectNotice((curr) => (curr?.id === 'GLOBAL' ? null : curr));
      }, 3000);
    } catch {
      setFormError('Could not save project. Please try again.');
    } finally {
      setIsCreating(false);
    }
  };

  const handleSaveProgress = async (project: KwaraProject) => {
    const nextProgress = progressDrafts[project.id] ?? project.progress;
    setBusyProjectId(project.id);
    try {
      await onUpdateProject(project.id, { progress: nextProgress });
      setProgressDrafts((prev) => {
        const copy = { ...prev };
        delete copy[project.id];
        return copy;
      });
      setProjectNotice({
        id: project.id,
        text: `Progress updated to ${nextProgress}% live for citizens`,
      });
      window.setTimeout(() => {
        setProjectNotice((curr) => (curr?.id === project.id ? null : curr));
      }, 2200);
    } finally {
      setBusyProjectId(null);
    }
  };

  const handleMarkCompleted = async (project: KwaraProject) => {
    setBusyProjectId(project.id);
    try {
      await onUpdateProject(project.id, {
        status: 'Completed',
        progress: 100,
      });
      setProgressDrafts((prev) => {
        const copy = { ...prev };
        delete copy[project.id];
        return copy;
      });
      setProjectNotice({
        id: project.id,
        text: 'Marked Completed & promoted to Citizen Achievement Ledger',
      });
      window.setTimeout(() => {
        setProjectNotice((curr) => (curr?.id === project.id ? null : curr));
      }, 3000);
    } finally {
      setBusyProjectId(null);
    }
  };

  const handleConfirmDeleteProject = async (projectId: string) => {
    setBusyProjectId(projectId);
    try {
      await onDeleteProject(projectId);
      setConfirmDeleteId(null);
    } finally {
      setBusyProjectId(null);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header Row with + New Project CTA */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-base text-slate-900">
            Kwara State Public Projects ({projects.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Updates and new projects sync immediately to Citizen Impact &amp; Achievement Ledger.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowNewForm((prev) => !prev)}
          className={`min-h-[44px] px-4 rounded-xl text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer ${
            showNewForm
              ? 'bg-slate-100 hover:bg-slate-200/80 text-slate-700'
              : 'bg-[#047857] hover:bg-[#065F46] text-white shadow-[0_1px_3px_rgba(4,120,87,0.2)]'
          }`}
        >
          {showNewForm ? (
            <>
              <X className="w-4 h-4" aria-hidden="true" />
              <span>Close Form</span>
            </>
          ) : (
            <>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>New Project</span>
            </>
          )}
        </button>
      </div>

      {projectNotice?.id === 'GLOBAL' && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200/80 px-4 py-3 text-xs font-semibold text-[#047857] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{projectNotice.text}</span>
        </div>
      )}

      {/* Expandable + New Project Creation Panel */}
      {showNewForm && (
        <form
          id="agency-new-project-form"
          onSubmit={(e) => void handleCreateSubmit(e)}
          className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_2px_10px_rgba(15,23,42,0.06)] p-6 space-y-5 scroll-mt-24"
        >
          <div className="flex items-center justify-between gap-3 pb-3 border-b border-slate-100">
            <div>
              <h3 className="font-display font-bold text-sm text-slate-900">
                Publish Official MDA Project Record
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Attach multiple site photos or a short video clip, 3-step timeline, and Kwara LGA pin.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            {/* Left Form Fields */}
            <div className="lg:col-span-7 space-y-4">
              <div className="space-y-1.5">
                <label
                  htmlFor="new-project-title"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Project Title *
                </label>
                <input
                  id="new-project-title"
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g. Asa Rural Primary Health Clinic Solar Borehole"
                  className="w-full min-h-[44px] px-3.5 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="new-project-lga"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Kwara LGA
                  </label>
                  <div className="relative">
                    <select
                      id="new-project-lga"
                      value={lga}
                      onChange={(e) => handleSelectLga(e.target.value as KwaraLga)}
                      className="w-full min-h-[44px] pl-3.5 pr-9 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 appearance-none focus:outline-none focus:border-[#047857] focus:bg-white"
                    >
                      {KWARA_LGAS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="new-project-sector"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Sector
                  </label>
                  <div className="relative">
                    <select
                      id="new-project-sector"
                      value={sector}
                      onChange={(e) => setSector(e.target.value as ProjectSector)}
                      className="w-full min-h-[44px] pl-3.5 pr-9 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 appearance-none focus:outline-none focus:border-[#047857] focus:bg-white"
                    >
                      {SECTORS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                <div className="space-y-1.5">
                  <label
                    htmlFor="new-project-agency"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Supervising MDA
                  </label>
                  <div className="relative">
                    <select
                      id="new-project-agency"
                      value={agency}
                      onChange={(e) => setAgency(e.target.value as KwaraMda)}
                      className="w-full min-h-[44px] pl-3.5 pr-9 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 appearance-none focus:outline-none focus:border-[#047857] focus:bg-white"
                    >
                      {KWARA_MDAS.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="new-project-status"
                    className="block text-xs font-semibold text-slate-700"
                  >
                    Delivery Status
                  </label>
                  <div className="relative">
                    <select
                      id="new-project-status"
                      value={status}
                      onChange={(e) =>
                        handleSelectStatus(e.target.value as ProjectStatus)
                      }
                      className="w-full min-h-[44px] pl-3.5 pr-9 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 appearance-none focus:outline-none focus:border-[#047857] focus:bg-white"
                    >
                      {PROJECT_STATUSES.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    <ChevronDown
                      className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none"
                      aria-hidden="true"
                    />
                  </div>
                </div>
              </div>

              {/* 3-Step Timeline Fields */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label
                    htmlFor="new-project-started"
                    className="block text-[11px] font-semibold text-slate-600"
                  >
                    Started
                  </label>
                  <input
                    id="new-project-started"
                    type="text"
                    maxLength={40}
                    value={timelineStarted}
                    onChange={(e) => setTimelineStarted(e.target.value)}
                    placeholder="e.g. Oct 2026"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs text-slate-900 focus:outline-none focus:border-[#047857] focus:bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="new-project-stage"
                    className="block text-[11px] font-semibold text-slate-600"
                  >
                    Current Stage
                  </label>
                  <input
                    id="new-project-stage"
                    type="text"
                    maxLength={48}
                    value={timelineStage}
                    onChange={(e) => setTimelineStage(e.target.value)}
                    placeholder="e.g. Asphalt Laying"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs text-slate-900 focus:outline-none focus:border-[#047857] focus:bg-white"
                  />
                </div>
                <div className="space-y-1">
                  <label
                    htmlFor="new-project-target"
                    className="block text-[11px] font-semibold text-slate-600"
                  >
                    Target
                  </label>
                  <input
                    id="new-project-target"
                    type="text"
                    maxLength={40}
                    value={timelineTarget}
                    onChange={(e) => setTimelineTarget(e.target.value)}
                    placeholder="e.g. Q2 2027"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-xs text-slate-900 focus:outline-none focus:border-[#047857] focus:bg-white"
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <label
                    htmlFor="new-project-progress"
                    className="font-semibold text-slate-700"
                  >
                    Completion Percentage
                  </label>
                  <span className="font-mono-data font-bold text-[#047857] tabular-nums">
                    {status === 'Completed' ? 100 : progress}%
                  </span>
                </div>
                <input
                  id="new-project-progress"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  disabled={status === 'Completed'}
                  value={status === 'Completed' ? 100 : progress}
                  onChange={(e) => setProgress(Number(e.target.value))}
                  className="w-full accent-[#047857] cursor-pointer disabled:opacity-60"
                />
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="new-project-summary"
                  className="block text-xs font-semibold text-slate-700"
                >
                  Scope &amp; Public Impact Note
                </label>
                <textarea
                  id="new-project-summary"
                  rows={2}
                  maxLength={320}
                  value={summary}
                  onChange={(e) => setSummary(e.target.value)}
                  placeholder="Brief plain-language description of works and community benefit..."
                  className="w-full p-3 rounded-xl border border-slate-200/90 bg-slate-50/60 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#047857] focus:bg-white resize-none"
                />
              </div>
            </div>

            {/* Right Column: Official Multi-Media Upload (Photos / Short Video) + Location Pin */}
            <div className="lg:col-span-5 space-y-4">
              <div className="space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-slate-700">
                    Site Photos or Short Video ({mediaItems.length}/{MAX_PROJECT_MEDIA})
                  </span>
                  {mediaItems.length > 0 && mediaItems.length < MAX_PROJECT_MEDIA && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="text-[11px] font-semibold text-[#047857] hover:underline cursor-pointer"
                    >
                      + Add more
                    </button>
                  )}
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*,video/mp4,video/webm,video/quicktime"
                  onChange={(e) => void handleMediaFileChange(e)}
                  className="hidden"
                  aria-label="Upload project site photos or short video clip"
                />

                {mediaItems.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2">
                    {mediaItems.map((item, idx) => (
                      <div
                        key={`${item.type}-${idx}`}
                        className="relative aspect-[4/3] rounded-xl overflow-hidden border border-slate-200/80 bg-slate-950"
                      >
                        {item.type === 'video' ? (
                          <div className="w-full h-full flex flex-col items-center justify-center text-white gap-1 bg-slate-900">
                            <Film className="w-5 h-5 text-emerald-400" aria-hidden="true" />
                            <span className="text-[10px] font-semibold">Video Clip</span>
                          </div>
                        ) : (
                          <img
                            src={item.url}
                            alt={`Project media ${idx + 1}`}
                            referrerPolicy="no-referrer"
                            onError={(e) => {
                              e.currentTarget.style.display = 'none';
                            }}
                            className="w-full h-full object-cover"
                          />
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setMediaItems((prev) =>
                              prev.filter((_, i) => i !== idx)
                            )
                          }
                          aria-label={`Remove media ${idx + 1}`}
                          className="absolute top-1.5 right-1.5 w-6 h-6 rounded-full bg-slate-950/80 text-white flex items-center justify-center hover:bg-slate-950 cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full min-h-[88px] px-4 py-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/60 hover:bg-emerald-50/50 hover:border-[#047857] text-slate-600 hover:text-[#047857] flex flex-col items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ImagePlus className="w-5 h-5" aria-hidden="true" />
                    <span className="text-xs font-semibold">
                      Upload Site Photos or Short Video
                    </span>
                    <span className="text-[11px] text-slate-400">
                      Up to 4 photos (auto-compressed) or MP4/WebM clip (max 6MB)
                    </span>
                  </button>
                )}
              </div>

              {/* Lightweight Location Pin Controls + Visual Kwara LGA Pin Preview */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700">
                    Location Pin
                  </span>
                  <button
                    type="button"
                    disabled={gpsLoading}
                    onClick={handleUseMyGpsPin}
                    className="min-h-[32px] px-2.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 border border-emerald-200/80 text-[#047857] text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60 transition-colors"
                  >
                    {gpsLoading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                    ) : (
                      <LocateFixed className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    <span>Use My GPS Pin</span>
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label
                      htmlFor="new-project-lat"
                      className="block text-[11px] font-medium text-slate-500 mb-1"
                    >
                      Latitude
                    </label>
                    <input
                      id="new-project-lat"
                      type="number"
                      step="0.0001"
                      value={latInput}
                      onChange={(e) => setLatInput(e.target.value)}
                      className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200/90 bg-slate-50/60 font-mono-data text-xs text-slate-900 focus:outline-none focus:border-[#047857] focus:bg-white"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="new-project-lng"
                      className="block text-[11px] font-medium text-slate-500 mb-1"
                    >
                      Longitude
                    </label>
                    <input
                      id="new-project-lng"
                      type="number"
                      step="0.0001"
                      value={lngInput}
                      onChange={(e) => setLngInput(e.target.value)}
                      className="w-full min-h-[38px] px-3 rounded-lg border border-slate-200/90 bg-slate-50/60 font-mono-data text-xs text-slate-900 focus:outline-none focus:border-[#047857] focus:bg-white"
                    />
                  </div>
                </div>

                {gpsFeedback && (
                  <p className="text-[11px] text-slate-500">{gpsFeedback}</p>
                )}

                <KwaraPinPreview
                  lga={lga}
                  lat={previewLat}
                  lng={previewLng}
                  variant="preview"
                />
              </div>
            </div>
          </div>

          {formError && (
            <p role="alert" className="text-xs font-semibold text-red-700">
              {formError}
            </p>
          )}

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              className="min-h-[44px] px-4 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isCreating || title.trim().length < 3}
              className="min-h-[44px] px-5 rounded-xl bg-[#047857] hover:bg-[#065F46] disabled:opacity-50 text-white text-xs font-semibold inline-flex items-center gap-2 cursor-pointer transition-colors"
            >
              {isCreating ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )}
              <span>Publish Project</span>
            </button>
          </div>
        </form>
      )}

      {/* Existing Kwara Projects Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
        {projects.map((project) => {
          const isBusy = busyProjectId === project.id;
          const draftProgress = progressDrafts[project.id] ?? project.progress;
          const hasUnsavedProgress = draftProgress !== project.progress;
          const cardNotice =
            projectNotice?.id === project.id ? projectNotice.text : null;
          const isConfirmingDelete = confirmDeleteId === project.id;

          const statusPillClass =
            project.status === 'Completed'
              ? 'bg-emerald-50 text-[#047857]'
              : project.status === 'Delayed'
              ? 'bg-amber-50 text-amber-700'
              : 'bg-blue-50 text-blue-700';

          const isFocused = focusedProjectId === project.id;
          const linkedReports = reports.filter(
            (r) => r.linked_project_id === project.id
          );
          const isLinkedExpanded = Boolean(expandedLinkedIds[project.id]);

          return (
            <article
              key={project.id}
              id={`agency-project-card-${project.id}`}
              onClick={() => {
                if (isFocused && onClearFocusedProject) {
                  onClearFocusedProject();
                }
              }}
              className={`bg-white rounded-2xl border overflow-hidden flex flex-col transition-shadow duration-150 ease-out scroll-mt-24 ${
                isFocused
                  ? 'border-[#047857] ring-2 ring-[#047857]/30 shadow-[0_6px_22px_rgba(4,120,87,0.14)]'
                  : 'border-slate-200/80 shadow-[0_1px_2px_rgba(15,23,42,0.04)]'
              }`}
            >
              <ProjectMediaHeader project={project} heightClass="h-44" />

              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-3">
                    <p className="text-xs text-slate-500">
                      <span className="font-mono-data font-semibold text-slate-800">
                        {project.id}
                      </span>{' '}
                      · {project.lga} · {project.sector}
                    </p>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span
                        className={`text-[11px] font-semibold px-2.5 py-0.5 rounded-full whitespace-nowrap ${statusPillClass}`}
                      >
                        {project.status}
                      </span>
                    </div>
                  </div>

                  <div>
                    <h3 className="font-display font-bold text-[15px] text-slate-900 leading-snug">
                      {project.title}
                    </h3>
                    <div className="flex items-center justify-between gap-2 mt-0.5">
                      <p className="text-xs font-medium text-slate-500 truncate">
                        {project.agency}
                      </p>
                      {(project.progress_confirmations ?? 0) > 0 && (
                        <span className="text-[11px] font-semibold text-[#047857] shrink-0 tabular-nums">
                          {project.progress_confirmations} citizen verified
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600 leading-relaxed mt-2">
                      {project.summary}
                    </p>
                  </div>

                  {/* Compact 3-Step Timeline */}
                  <ProjectTimeline project={project} />

                  {/* Bidirectional Linked Reports Toggle & List */}
                  {linkedReports.length > 0 && (
                    <div className="space-y-2">
                      <button
                        type="button"
                        aria-expanded={isLinkedExpanded}
                        onClick={(e) => {
                          e.stopPropagation();
                          setExpandedLinkedIds((prev) => ({
                            ...prev,
                            [project.id]: !prev[project.id],
                          }));
                        }}
                        className="w-full min-h-[42px] px-3 py-2 rounded-xl bg-emerald-50/80 hover:bg-emerald-100/70 border border-emerald-200/80 text-xs font-semibold text-[#047857] flex items-center justify-between gap-2 transition-colors duration-150 ease-out cursor-pointer"
                      >
                        <span className="inline-flex items-center gap-1.5">
                          <FileText
                            className="w-3.5 h-3.5 shrink-0"
                            aria-hidden="true"
                          />
                          <span className="tabular-nums">
                            Linked Reports ({linkedReports.length})
                          </span>
                        </span>
                        <ChevronDown
                          className={`w-3.5 h-3.5 transition-transform shrink-0 ${
                            isLinkedExpanded ? 'rotate-180' : ''
                          }`}
                          aria-hidden="true"
                        />
                      </button>

                      {isLinkedExpanded && (
                        <div className="space-y-1.5">
                          {linkedReports.map((rep) => (
                            <button
                              key={rep.id}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                onOpenLinkedReport?.(rep.id);
                              }}
                              className="w-full text-left rounded-xl bg-slate-50 hover:bg-emerald-50/70 border border-slate-200/80 hover:border-emerald-200 px-3 py-2 space-y-0.5 transition-colors cursor-pointer group"
                            >
                              <div className="flex items-center justify-between gap-2 text-[11px]">
                                <span className="font-mono-data font-bold text-[#047857]">
                                  {rep.id} · {rep.status}
                                </span>
                                <span className="inline-flex items-center gap-0.5 font-semibold text-slate-500 group-hover:text-[#047857]">
                                  <span>Inspect</span>
                                  <ArrowUpRight
                                    className="w-3 h-3"
                                    aria-hidden="true"
                                  />
                                </span>
                              </div>
                              <p className="text-xs text-slate-700 line-clamp-2">
                                {rep.formal_summary}
                              </p>
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                  )}

                  {/* Lightweight Kwara LGA Pin + Google Maps Link */}
                  <KwaraPinPreview
                    lga={project.lga}
                    lat={project.lat}
                    lng={project.lng}
                    variant="compact"
                  />
                </div>

                {/* Inline Progress Slider + 1-Click Mark Completed + Delete */}
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2 text-xs">
                      <label
                        htmlFor={`progress-${project.id}`}
                        className="font-semibold text-slate-600"
                      >
                        Completion Progress
                      </label>
                      <span className="font-mono-data font-bold text-slate-900 tabular-nums">
                        {draftProgress}%
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <input
                        id={`progress-${project.id}`}
                        type="range"
                        min={0}
                        max={100}
                        step={5}
                        disabled={isBusy}
                        value={draftProgress}
                        onChange={(e) =>
                          setProgressDrafts((prev) => ({
                            ...prev,
                            [project.id]: Number(e.target.value),
                          }))
                        }
                        className="flex-1 accent-[#047857] cursor-pointer"
                      />
                      <button
                        type="button"
                        disabled={isBusy || !hasUnsavedProgress}
                        onClick={() => void handleSaveProgress(project)}
                        className="min-h-[36px] px-3 rounded-lg border border-slate-200/90 bg-slate-900 hover:bg-slate-800 disabled:bg-slate-100 disabled:text-slate-400 disabled:border-slate-200/70 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition-colors"
                      >
                        <Save className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Update %</span>
                      </button>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <div className="flex-1 min-w-0">
                      {project.status === 'Completed' ? (
                        <div className="min-h-[40px] px-3 rounded-xl bg-emerald-50/80 border border-emerald-200/80 text-[#047857] text-xs font-semibold flex items-center justify-center gap-1.5 truncate">
                          <Award className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span className="truncate">In Achievement Ledger</span>
                        </div>
                      ) : (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => void handleMarkCompleted(project)}
                          className="w-full min-h-[40px] px-3.5 rounded-xl bg-emerald-50 hover:bg-[#047857] border border-emerald-200 hover:border-[#047857] text-[#047857] hover:text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer disabled:opacity-60"
                        >
                          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                          <span>Mark Completed</span>
                        </button>
                      )}
                    </div>

                    {isConfirmingDelete ? (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() =>
                            void handleConfirmDeleteProject(project.id)
                          }
                          className="min-h-[40px] px-3 rounded-xl bg-red-600 hover:bg-red-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
                        >
                          Confirm
                        </button>
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => setConfirmDeleteId(null)}
                          className="min-h-[40px] px-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50 cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => setConfirmDeleteId(project.id)}
                        aria-label={`Delete project ${project.title}`}
                        className="min-h-[40px] px-3 rounded-xl border border-slate-200/90 bg-white hover:bg-red-50 hover:border-red-200 text-slate-500 hover:text-red-600 text-xs font-semibold inline-flex items-center gap-1 transition-colors cursor-pointer shrink-0"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Delete</span>
                      </button>
                    )}
                  </div>

                  {cardNotice && (
                    <p className="text-xs font-semibold text-[#047857] flex items-center gap-1.5">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>{cardNotice}</span>
                    </p>
                  )}
                </div>
              </div>
            </article>
          );
        })}
      </div>
    </div>
  );
}
