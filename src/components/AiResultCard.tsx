import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  HelpCircle,
  Loader2,
  ShieldAlert,
  Square,
  TrendingUp,
  Volume2,
  X,
} from 'lucide-react';
import type { AnalyzeResponsePayload } from '../shared/types.ts';
import { isValidPhotoDataUrl } from '../shared/triageUtils.ts';
import type { PlaybackPhase } from '../utils/speech.ts';

interface AiResultCardProps {
  result: AnalyzeResponsePayload;
  playbackPhase: PlaybackPhase;
  isVerifyingPhoto: boolean;
  photoVerifyError: string | null;
  onToggleSpeak: (text: string) => void;
  onAddPhotoProof: (reportId: string) => void;
  onRetryPhotoProof?: () => void;
  onViewInMyReports: (reportId: string) => void;
  onDismiss: () => void;
}

export function AiResultCard({
  result,
  playbackPhase,
  isVerifyingPhoto,
  photoVerifyError,
  onToggleSpeak,
  onAddPhotoProof,
  onRetryPhotoProof,
  onViewInMyReports,
  onDismiss,
}: AiResultCardProps) {
  const { triage, report, boostedExisting, already_confirmed } = result;
  const isQuestion = triage.intent === 'CIVIC_QUESTION';
  const isUnconstructive =
    triage.intent === 'UNCONSTRUCTIVE' ||
    triage.classification === 'Unconstructive';
  const isActionable = triage.intent === 'REPORT_ISSUE' && report !== null;

  const statusConfig = isQuestion
    ? {
        Icon: HelpCircle,
        title: 'Civic Info Desk',
        accentText: 'text-[#047857]',
        iconBg: 'bg-emerald-50',
      }
    : isUnconstructive
    ? {
        Icon: ShieldAlert,
        title: 'Submission Reviewed',
        accentText: 'text-amber-700',
        iconBg: 'bg-amber-50',
      }
    : {
        Icon: CheckCircle2,
        title: already_confirmed
          ? 'Already Confirmed'
          : boostedExisting
          ? 'Priority Boosted'
          : 'Report Logged & Routed',
        accentText: 'text-[#047857]',
        iconBg: 'bg-emerald-50',
      };

  const StatusIcon = statusConfig.Icon;
  const activePhotoUrl =
    report?.photo_data_url && isValidPhotoDataUrl(report.photo_data_url)
      ? report.photo_data_url
      : null;

  const isLoadingAudio = playbackPhase === 'loading';
  const isPlayingAudio = playbackPhase === 'playing';

  return (
    <section
      aria-label="AI Triage Result"
      className="bg-white rounded-2xl border border-slate-200/80 shadow-[0_1px_4px_rgba(15,23,42,0.05)] p-5 space-y-4"
    >
      {/* Header Row with Dismiss X */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div
            className={`w-10 h-10 rounded-xl ${statusConfig.iconBg} flex items-center justify-center shrink-0`}
          >
            <StatusIcon
              className={`w-5 h-5 ${statusConfig.accentText}`}
              strokeWidth={2}
              aria-hidden="true"
            />
          </div>
          <div className="min-w-0">
            <h3 className="font-display font-bold text-[15px] text-slate-900 leading-tight">
              {statusConfig.title}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5 truncate">
              {triage.detected_lga} · {triage.detected_language}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onDismiss}
          aria-label="Start new report and dismiss result"
          className="min-h-[40px] min-w-[40px] -mt-1 -mr-1.5 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Warm 2-sentence reply in citizen's language */}
      <p className="text-[15px] leading-relaxed text-slate-800">
        {triage.citizen_reply}
      </p>

      {/* Primary Voice Playback (Stop / Replay) + New Report Row */}
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => onToggleSpeak(triage.citizen_reply)}
          aria-label={
            isLoadingAudio
              ? 'Loading voice playback'
              : isPlayingAudio
              ? 'Stop voice playback'
              : 'Replay spoken reply'
          }
          className={`min-h-[48px] px-4 rounded-xl border text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer flex-1 ${
            isPlayingAudio
              ? 'bg-[#047857] border-[#047857] text-white'
              : 'bg-emerald-50 border-emerald-200/80 text-[#047857] hover:bg-emerald-100/80'
          }`}
        >
          {isLoadingAudio ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin text-[#047857]" aria-hidden="true" />
              <span>Preparing audio...</span>
            </>
          ) : isPlayingAudio ? (
            <>
              <Square className="w-3.5 h-3.5 fill-white" aria-hidden="true" />
              <span>Stop audio</span>
            </>
          ) : (
            <>
              <Volume2 className="w-4 h-4 text-[#047857]" aria-hidden="true" />
              <span>Replay</span>
            </>
          )}
        </button>

        <button
          type="button"
          onClick={onDismiss}
          className="min-h-[48px] px-4 rounded-xl border border-slate-200/90 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-600 transition-colors cursor-pointer shrink-0"
        >
          New report
        </button>
      </div>

      {/* Deduplication priority boost or device-locked confirmation notice */}
      {isActionable && already_confirmed && (
        <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-3 text-xs font-medium text-slate-700 flex items-center gap-2.5">
          <CheckCircle2
            className="w-4 h-4 text-[#047857] shrink-0"
            aria-hidden="true"
          />
          <span>
            You already confirmed this issue — your voice is counted once per device.
          </span>
        </div>
      )}

      {isActionable && !already_confirmed && boostedExisting && (
        <div className="rounded-xl bg-emerald-50/80 border border-emerald-200/80 px-3.5 py-3 text-xs font-medium text-emerald-900 flex items-center gap-2.5">
          <TrendingUp
            className="w-4 h-4 text-[#047857] shrink-0"
            aria-hidden="true"
          />
          <span>
            Others reported this too — your voice boosted its priority (+1).
          </span>
        </div>
      )}

      {/* Actionable Routing Details */}
      {isActionable && report && (
        <div className="pt-4 border-t border-slate-100 space-y-3.5">
          <div className="space-y-2 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Sent to</span>
              <span className="font-semibold text-slate-900 text-right">
                {report.agency}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-slate-500">Tracking ID</span>
              <button
                type="button"
                onClick={() => onViewInMyReports(report.id)}
                className="font-mono-data font-semibold text-[#047857] hover:underline underline-offset-2 cursor-pointer"
              >
                {report.id}
              </button>
            </div>
          </div>

          {triage.classification === 'Heated (De-escalated)' && (
            <p className="text-xs leading-relaxed text-slate-600 bg-slate-50 rounded-xl px-3.5 py-2.5 border border-slate-200/70">
              <span className="font-semibold text-slate-800">Agency brief: </span>
              {triage.formal_summary}
            </p>
          )}

          {/* Attached Photo Proof or 1-Tap Add Live Photo Proof */}
          {activePhotoUrl ? (
            <div className="space-y-2 pt-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-slate-500 font-medium">Live evidence</span>
                <span
                  className={`font-semibold ${
                    report.photo_verification === 'Photo Mismatch'
                      ? 'text-amber-700'
                      : 'text-[#047857]'
                  }`}
                >
                  {report.photo_verification === 'Photo Mismatch'
                    ? 'Photo Mismatch'
                    : 'Photo Matched'}
                </span>
              </div>
              <img
                src={activePhotoUrl}
                alt={`Live stamped evidence for ${report.id}`}
                referrerPolicy="no-referrer"
                className="w-full h-40 object-cover rounded-xl border border-slate-200/80"
              />
            </div>
          ) : (
            <button
              type="button"
              disabled={isVerifyingPhoto}
              onClick={() => onAddPhotoProof(report.id)}
              className="w-full min-h-[48px] px-4 rounded-xl bg-emerald-50 hover:bg-emerald-100/80 border border-emerald-200 text-[#047857] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:opacity-60"
            >
              {isVerifyingPhoto ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  <span>Verifying photo...</span>
                </>
              ) : (
                <>
                  <Camera className="w-4 h-4" aria-hidden="true" />
                  <span>Add Live Photo Proof</span>
                </>
              )}
            </button>
          )}

          {photoVerifyError && (
            <button
              type="button"
              onClick={onRetryPhotoProof}
              className="w-full min-h-[48px] px-3.5 py-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-center justify-center gap-2 cursor-pointer"
            >
              <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" />
              <span>{photoVerifyError}</span>
            </button>
          )}
        </div>
      )}
    </section>
  );
}
