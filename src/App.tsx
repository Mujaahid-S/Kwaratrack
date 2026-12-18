/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ArrowUpRight, Building2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AgencyView } from './components/AgencyView.tsx';
import { BottomNav, type CitizenTab } from './components/BottomNav.tsx';
import { LgaModal } from './components/LgaModal.tsx';
import { LiveCameraModal } from './components/LiveCameraModal.tsx';
import { LocationStrip } from './components/LocationStrip.tsx';
import { MyReportsTab } from './components/MyReportsTab.tsx';
import { ProjectsTab } from './components/ProjectsTab.tsx';
import { SpeakTab } from './components/SpeakTab.tsx';
import { TopBar } from './components/TopBar.tsx';
import {
  DEFAULT_COORDS,
  DEFAULT_LGA,
  KWARA_LGA_COORDS,
  SEED_ACHIEVEMENTS,
  SEED_PROJECTS,
  detectNearestKwaraLga,
} from './shared/kwaraData.ts';
import type {
  AnalyzeRequestPayload,
  AnalyzeResponsePayload,
  AppStatePayload,
  CivicReport,
  KwaraLga,
  KwaraProject,
  ReportStatus,
} from './shared/types.ts';
import {
  analyzeSubmission,
  fetchAppState,
  resetDemoState,
  toggleReportConfirmation,
  updateAgencyReport,
  verifyPhotoProof,
} from './utils/api.ts';
import {
  type PlaybackPhase,
  speakNaturalVoice,
  stopSpeaking,
} from './utils/speech.ts';
import {
  addMyReportId,
  clearConfirmedIds,
  clearMyReportIds,
  getOrCreateDeviceId,
  loadCachedState,
  loadConfirmedIds,
  loadMyReportIds,
  loadSavedLga,
  saveCachedState,
  saveConfirmedIds,
  saveManualLga,
} from './utils/storage.ts';

const CITIZEN_GUIDE_SPEECH =
  'Welcome to KwaraTrack. Tap the green Speak button and talk in English, Pidgin, Yoruba, or Hausa to report a local road, water, drainage, or school issue. You can also attach a live camera photo, check verified deliveries under Impact, or track agency replies in My Reports.';

const EMPTY_STATE: AppStatePayload = {
  reports: [],
  flaggedLogs: [],
  projects: SEED_PROJECTS.map((p) => ({ ...p })),
  achievements: SEED_ACHIEVEMENTS.map((a) => ({ ...a })),
  moodCounts: {
    constructive: 0,
    heated_deescalated: 0,
    unconstructive_flagged: 0,
  },
  lastUpdated: new Date().toISOString(),
};

function readCurrentRoute(): 'citizen' | 'agency' {
  if (typeof window === 'undefined') return 'citizen';
  const pathname = window.location.pathname.toLowerCase();
  return pathname === '/agency' || pathname.startsWith('/agency/')
    ? 'agency'
    : 'citizen';
}

export default function App() {
  const [route, setRoute] = useState<'citizen' | 'agency'>(() =>
    readCurrentRoute()
  );
  const [appState, setAppState] = useState<AppStatePayload>(
    () => loadCachedState() || EMPTY_STATE
  );
  const [citizenTab, setCitizenTab] = useState<CitizenTab>('speak');

  const [selectedLga, setSelectedLga] = useState<KwaraLga>(
    () => loadSavedLga() || DEFAULT_LGA
  );
  const [coords, setCoords] = useState<{ lat: number; lng: number }>(DEFAULT_COORDS);
  const [gpsStatus, setGpsStatus] = useState<
    'idle' | 'detecting' | 'detected' | 'fallback'
  >('idle');
  const [isLgaModalOpen, setIsLgaModalOpen] = useState(false);

  // Silent per-device anti-abuse ID + localStorage tracking
  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [myReportIds, setMyReportIds] = useState<string[]>(() => loadMyReportIds());
  const [confirmedIds, setConfirmedIds] = useState<string[]>(() =>
    loadConfirmedIds()
  );

  // Speak tab draft + AI result state
  const [linkedProject, setLinkedProject] = useState<KwaraProject | null>(null);
  const [draftPhotoUrl, setDraftPhotoUrl] = useState<string | null>(null);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<AnalyzeResponsePayload | null>(null);
  const pendingPayloadRef = useRef<AnalyzeRequestPayload | null>(null);

  // Camera modal target
  const [cameraTarget, setCameraTarget] = useState<
    null | { mode: 'draft' } | { mode: 'proof'; reportId: string }
  >(null);
  const [isVerifyingPhoto, setIsVerifyingPhoto] = useState(false);
  const [photoVerifyError, setPhotoVerifyError] = useState<string | null>(null);
  const pendingProofRef = useRef<{ reportId: string; photoDataUrl: string } | null>(
    null
  );

  // My Reports focused tracking ID
  const [focusedReportId, setFocusedReportId] = useState<string | null>(null);

  // Gemini 3.8 TTS playback state across Guide, Result Card, My Reports, and Achievement Ledger
  const [guidePlaybackPhase, setGuidePlaybackPhase] =
    useState<PlaybackPhase>('idle');
  const [resultPlaybackPhase, setResultPlaybackPhase] =
    useState<PlaybackPhase>('idle');
  const [speakingReportId, setSpeakingReportId] = useState<string | null>(null);
  const [reportPlaybackPhase, setReportPlaybackPhase] =
    useState<PlaybackPhase>('idle');
  const [speakingLedgerKey, setSpeakingLedgerKey] = useState<string | null>(null);
  const [ledgerPlaybackPhase, setLedgerPlaybackPhase] =
    useState<PlaybackPhase>('idle');

  // Agency reset loading state
  const [isResetting, setIsResetting] = useState(false);

  const resetAllAudioStates = useCallback(() => {
    stopSpeaking();
    setGuidePlaybackPhase('idle');
    setResultPlaybackPhase('idle');
    setSpeakingReportId(null);
    setReportPlaybackPhase('idle');
    setSpeakingLedgerKey(null);
    setLedgerPlaybackPhase('idle');
  }, []);

  const applyServerState = useCallback((next: AppStatePayload) => {
    setAppState(next);
    saveCachedState(next);
  }, []);

  const syncState = useCallback(async () => {
    try {
      const fresh = await fetchAppState();
      applyServerState(fresh);
    } catch {
      // Keep cached/local state seamlessly if offline
    }
  }, [applyServerState]);

  const navigateTo = useCallback(
    (target: 'citizen' | 'agency') => {
      const nextPath = target === 'agency' ? '/agency' : '/';
      if (typeof window !== 'undefined' && window.location.pathname !== nextPath) {
        window.history.pushState({}, '', nextPath);
      }
      resetAllAudioStates();
      setRoute(target);
      window.scrollTo({ top: 0, behavior: 'auto' });
      void syncState();
    },
    [resetAllAudioStates, syncState]
  );

  useEffect(() => {
    const handlePopState = () => {
      resetAllAudioStates();
      setRoute(readCurrentRoute());
      void syncState();
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, [resetAllAudioStates, syncState]);

  useEffect(() => {
    void syncState();
    const poll = window.setInterval(() => {
      void syncState();
    }, 8000);
    return () => window.clearInterval(poll);
  }, [syncState]);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  // Silent geolocation auto-detection on first load
  const detectGpsLga = useCallback((forceOverride: boolean) => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGpsStatus('fallback');
      return;
    }

    setGpsStatus('detecting');
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const { latitude, longitude } = position.coords;
        const detected = detectNearestKwaraLga(latitude, longitude);
        setCoords({ lat: latitude, lng: longitude });
        if (forceOverride || !loadSavedLga()) {
          setSelectedLga(detected);
        }
        setGpsStatus('detected');
      },
      () => {
        if (forceOverride) {
          setSelectedLga(DEFAULT_LGA);
        }
        setCoords(DEFAULT_COORDS);
        setGpsStatus('fallback');
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 300000 }
    );
  }, []);

  useEffect(() => {
    detectGpsLga(false);
  }, [detectGpsLga]);

  const handleManualSelectLga = (lga: KwaraLga) => {
    setSelectedLga(lga);
    saveManualLga(lga);
    const lgaCenter = KWARA_LGA_COORDS.find((c) => c.lga === lga);
    if (lgaCenter) {
      setCoords({ lat: lgaCenter.lat, lng: lgaCenter.lng });
    }
  };

  // Submit audio/text/photo to POST /api/analyze with silent deviceId + auto-play Gemini TTS reply
  const handleSubmitAnalyze = useCallback(
    async (payload: AnalyzeRequestPayload) => {
      const payloadWithDevice: AnalyzeRequestPayload = {
        ...payload,
        deviceId,
      };
      pendingPayloadRef.current = payloadWithDevice;
      setIsAnalyzing(true);
      setAnalyzeError(null);
      setPhotoVerifyError(null);

      try {
        const res = await analyzeSubmission(payloadWithDevice);
        applyServerState(res.state);
        setLastResult(res);
        pendingPayloadRef.current = null;

        setDraftPhotoUrl(null);
        setLinkedProject(null);

        if (res.report) {
          const reportId = res.report.id;
          const updatedIds = addMyReportId(reportId);
          setMyReportIds(updatedIds);

          setConfirmedIds((prev) => {
            if (prev.includes(reportId)) return prev;
            const next = [...prev, reportId];
            saveConfirmedIds(next);
            return next;
          });
        }

        // Auto-play the natural Gemini TTS reply for non-readers
        if (res.triage.citizen_reply) {
          setGuidePlaybackPhase('idle');
          setSpeakingReportId(null);
          setReportPlaybackPhase('idle');
          setSpeakingLedgerKey(null);
          setLedgerPlaybackPhase('idle');
          void speakNaturalVoice(res.triage.citizen_reply, (phase) => {
            setResultPlaybackPhase(phase);
          });
        }
      } catch {
        setAnalyzeError('Network busy, tap to retry');
      } finally {
        setIsAnalyzing(false);
      }
    },
    [applyServerState, deviceId]
  );

  const handleRetryAnalyze = useCallback(async () => {
    if (!pendingPayloadRef.current || isAnalyzing) return;
    await handleSubmitAnalyze(pendingPayloadRef.current);
  }, [handleSubmitAnalyze, isAnalyzing]);

  const handleDismissResult = () => {
    stopSpeaking();
    setResultPlaybackPhase('idle');
    setLastResult(null);
    setPhotoVerifyError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Verify live photo proof on an existing report via POST /api/verify-photo
  const submitPhotoProof = useCallback(
    async (reportId: string, photoDataUrl: string) => {
      pendingProofRef.current = { reportId, photoDataUrl };
      setIsVerifyingPhoto(true);
      setPhotoVerifyError(null);

      try {
        const res = await verifyPhotoProof(reportId, photoDataUrl);
        applyServerState(res.state);
        pendingProofRef.current = null;

        setLastResult((prev) =>
          prev && prev.report && prev.report.id === reportId
            ? {
                ...prev,
                report: res.report,
                triage: {
                  ...prev.triage,
                  photo_verification: res.photo_verification,
                },
                state: res.state,
              }
            : prev
        );
      } catch {
        setPhotoVerifyError('Network busy, tap to retry photo verification');
      } finally {
        setIsVerifyingPhoto(false);
      }
    },
    [applyServerState]
  );

  const handleCameraCapture = (stampedDataUrl: string) => {
    const target = cameraTarget;
    setCameraTarget(null);
    if (!target) return;

    if (target.mode === 'draft') {
      setDraftPhotoUrl(stampedDataUrl);
    } else {
      void submitPhotoProof(target.reportId, stampedDataUrl);
    }
  };

  // Max-1-per-device "Me Too" confirmation toggle backed by server-side deviceId lock
  const handleToggleConfirm = async (reportId: string) => {
    const alreadyConfirmed = confirmedIds.includes(reportId);
    const action: 'add' | 'remove' = alreadyConfirmed ? 'remove' : 'add';

    const nextConfirmedIds = alreadyConfirmed
      ? confirmedIds.filter((id) => id !== reportId)
      : [...confirmedIds, reportId];

    setConfirmedIds(nextConfirmedIds);
    saveConfirmedIds(nextConfirmedIds);

    setAppState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId
          ? {
              ...r,
              confirmations: Math.max(
                0,
                r.confirmations + (action === 'add' ? 1 : -1)
              ),
            }
          : r
      ),
    }));

    try {
      const res = await toggleReportConfirmation(reportId, action, deviceId);
      applyServerState(res.state);
      if (res.already_confirmed && !nextConfirmedIds.includes(reportId)) {
        const synced = [...nextConfirmedIds, reportId];
        setConfirmedIds(synced);
        saveConfirmedIds(synced);
      }
    } catch {
      // Keep local fallback state intact
    }
  };

  // Impact -> 1-tap Report jumps to Speak, scrolls to top, auto-sets LGA, shows Linked banner
  const handleReportProject = (project: KwaraProject) => {
    setLinkedProject(project);
    handleManualSelectLga(project.lga);
    setCitizenTab('speak');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleViewInMyReports = (reportId: string) => {
    setFocusedReportId(reportId);
    setCitizenTab('my-reports');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Natural Gemini 3.8 TTS toggles
  const handleToggleHearGuide = () => {
    if (guidePlaybackPhase !== 'idle') {
      stopSpeaking();
      setGuidePlaybackPhase('idle');
      return;
    }
    setResultPlaybackPhase('idle');
    setSpeakingReportId(null);
    setReportPlaybackPhase('idle');
    setSpeakingLedgerKey(null);
    setLedgerPlaybackPhase('idle');

    void speakNaturalVoice(CITIZEN_GUIDE_SPEECH, (phase) => {
      setGuidePlaybackPhase(phase);
    });
  };

  const handleToggleSpeakResult = (text: string) => {
    if (resultPlaybackPhase !== 'idle') {
      stopSpeaking();
      setResultPlaybackPhase('idle');
      return;
    }
    setGuidePlaybackPhase('idle');
    setSpeakingReportId(null);
    setReportPlaybackPhase('idle');
    setSpeakingLedgerKey(null);
    setLedgerPlaybackPhase('idle');
    void speakNaturalVoice(text, (phase) => {
      setResultPlaybackPhase(phase);
    });
  };

  const handleToggleSpeakReport = (report: CivicReport) => {
    if (speakingReportId === report.id && reportPlaybackPhase !== 'idle') {
      stopSpeaking();
      setSpeakingReportId(null);
      setReportPlaybackPhase('idle');
      return;
    }
    setGuidePlaybackPhase('idle');
    setResultPlaybackPhase('idle');
    setSpeakingLedgerKey(null);
    setLedgerPlaybackPhase('idle');
    setSpeakingReportId(report.id);

    const speechBody = report.official_reply
      ? `Report ${report.id} is currently ${report.status}. Official reply from ${report.agency}: ${report.official_reply}`
      : `Report ${report.id} is currently ${report.status} with ${report.agency}. ${report.citizen_reply}`;

    void speakNaturalVoice(speechBody, (phase) => {
      setReportPlaybackPhase(phase);
      if (phase === 'idle') {
        setSpeakingReportId(null);
      }
    });
  };

  const handleToggleSpeakLedger = (key: string, text: string) => {
    if (speakingLedgerKey === key && ledgerPlaybackPhase !== 'idle') {
      stopSpeaking();
      setSpeakingLedgerKey(null);
      setLedgerPlaybackPhase('idle');
      return;
    }
    setGuidePlaybackPhase('idle');
    setResultPlaybackPhase('idle');
    setSpeakingReportId(null);
    setReportPlaybackPhase('idle');
    setSpeakingLedgerKey(key);

    void speakNaturalVoice(text, (phase) => {
      setLedgerPlaybackPhase(phase);
      if (phase === 'idle') {
        setSpeakingLedgerKey(null);
      }
    });
  };

  const handleAgencyUpdate = async (
    reportId: string,
    patch: { status?: ReportStatus; official_reply?: string | null }
  ) => {
    const res = await updateAgencyReport(reportId, patch);
    applyServerState(res.state);
  };

  const handleResetDemo = async () => {
    setIsResetting(true);
    try {
      resetAllAudioStates();
      const fresh = await resetDemoState();
      applyServerState(fresh);
      clearMyReportIds();
      clearConfirmedIds();
      setMyReportIds([]);
      setConfirmedIds([]);
      setLastResult(null);
      setAnalyzeError(null);
      setFocusedReportId(null);
    } finally {
      setIsResetting(false);
    }
  };

  // ROUTE /agency: Full-width responsive MDA web dashboard (NOT squeezed into 430px)
  if (route === 'agency') {
    return (
      <AgencyView
        reports={appState.reports}
        flaggedLogs={appState.flaggedLogs}
        moodCounts={appState.moodCounts}
        achievementsCount={appState.achievements.length}
        isResetting={isResetting}
        onNavigateCitizen={() => navigateTo('citizen')}
        onUpdateReport={handleAgencyUpdate}
        onResetDemo={handleResetDemo}
      />
    );
  }

  // ROUTE /: Mobile-first Citizen Voice App (max-w-[430px] mx-auto)
  return (
    <div className="min-h-screen w-full bg-[#EDF0F5] flex justify-center overflow-x-hidden">
      <div className="w-full max-w-[430px] min-h-screen bg-[#F7F8FA] flex flex-col relative sm:border-x sm:border-slate-200/80 sm:shadow-[0_0_40px_rgba(15,23,42,0.06)]">
        <TopBar
          guidePlaybackPhase={guidePlaybackPhase}
          onToggleHearGuide={handleToggleHearGuide}
        />

        {/* Dedicated Location Context Strip below Top Bar */}
        <LocationStrip
          selectedLga={selectedLga}
          onOpenLgaModal={() => setIsLgaModalOpen(true)}
        />

        {/* Generous uniform edge spacing: px-5 pt-5 pb-28 space-y-6 */}
        <main className="flex-1 w-full px-5 pt-5 pb-28 space-y-6">
          {citizenTab === 'speak' && (
            <SpeakTab
              selectedLga={selectedLga}
              reports={appState.reports}
              confirmedIds={confirmedIds}
              linkedProject={linkedProject}
              attachedPhotoUrl={draftPhotoUrl}
              isAnalyzing={isAnalyzing}
              analyzeError={analyzeError}
              hasPendingRetry={pendingPayloadRef.current !== null}
              lastResult={lastResult}
              resultPlaybackPhase={resultPlaybackPhase}
              isVerifyingPhoto={isVerifyingPhoto}
              photoVerifyError={photoVerifyError}
              onOpenCameraForDraft={() => setCameraTarget({ mode: 'draft' })}
              onRemoveDraftPhoto={() => setDraftPhotoUrl(null)}
              onClearLinkedProject={() => setLinkedProject(null)}
              onSubmitAnalyze={handleSubmitAnalyze}
              onRetryAnalyze={handleRetryAnalyze}
              onDismissResult={handleDismissResult}
              onToggleConfirm={handleToggleConfirm}
              onToggleSpeak={handleToggleSpeakResult}
              onAddPhotoProofToReport={(reportId) =>
                setCameraTarget({ mode: 'proof', reportId })
              }
              onRetryPhotoProof={() => {
                if (pendingProofRef.current) {
                  void submitPhotoProof(
                    pendingProofRef.current.reportId,
                    pendingProofRef.current.photoDataUrl
                  );
                }
              }}
              onViewInMyReports={handleViewInMyReports}
            />
          )}

          {citizenTab === 'projects' && (
            <ProjectsTab
              selectedLga={selectedLga}
              projects={appState.projects}
              achievements={appState.achievements}
              speakingLedgerKey={speakingLedgerKey}
              ledgerPlaybackPhase={ledgerPlaybackPhase}
              onReportProject={handleReportProject}
              onToggleSpeakLedger={handleToggleSpeakLedger}
            />
          )}

          {citizenTab === 'my-reports' && (
            <MyReportsTab
              reports={appState.reports}
              myReportIds={myReportIds}
              focusedReportId={focusedReportId}
              speakingReportId={speakingReportId}
              reportPlaybackPhase={reportPlaybackPhase}
              onClearFocusedReport={() => setFocusedReportId(null)}
              onToggleSpeakReport={handleToggleSpeakReport}
              onGoToSpeak={() => setCitizenTab('speak')}
            />
          )}

          {/* Subtle Agency Portal Footer Strip above sticky BottomNav */}
          <footer className="pt-4 border-t border-slate-200/80 flex items-center justify-between gap-3">
            <span className="text-[11px] font-medium text-slate-400">
              KwaraTrack · Civic Demo
            </span>
            <a
              href="/agency"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('agency');
              }}
              className="min-h-[36px] px-2.5 -mr-2 rounded-lg text-xs font-semibold text-slate-600 hover:text-[#047857] hover:bg-emerald-50/70 inline-flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Agency Portal (Demo)</span>
              <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
            </a>
          </footer>
        </main>

        <BottomNav
          activeTab={citizenTab}
          myReportCount={myReportIds.length}
          onChangeTab={(tab) => {
            setCitizenTab(tab);
            void syncState();
          }}
        />

        <LgaModal
          isOpen={isLgaModalOpen}
          selectedLga={selectedLga}
          gpsStatus={gpsStatus}
          onSelectLga={handleManualSelectLga}
          onRetryGps={() => {
            detectGpsLga(true);
            setIsLgaModalOpen(false);
          }}
          onClose={() => setIsLgaModalOpen(false)}
        />

        <LiveCameraModal
          isOpen={cameraTarget !== null}
          lga={selectedLga}
          coords={coords}
          onCapture={handleCameraCapture}
          onClose={() => setCameraTarget(null)}
        />
      </div>
    </div>
  );
}
