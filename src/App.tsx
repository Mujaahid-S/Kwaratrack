/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { ArrowUpRight, Building2 } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AgencyView } from './components/AgencyView.tsx';
import { BottomNav, type CitizenTab } from './components/BottomNav.tsx';
import { DemoToolsModal } from './components/DemoToolsModal.tsx';
import {
  LgaModal,
  type PinnedLocationSelection,
} from './components/LgaModal.tsx';
import { LiveCameraModal } from './components/LiveCameraModal.tsx';
import { LocationConfirmModal } from './components/LocationConfirmModal.tsx';
import {
  LocationStrip,
  type LocationSource,
} from './components/LocationStrip.tsx';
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
  detectNearestKwaraArea,
  detectNearestKwaraLga,
  formatLgaWithArea,
} from './shared/kwaraData.ts';
import {
  applyLocationSelectionToPayload,
  getReportSummaryForLanguage,
  shouldPromptLocationConfirm,
} from './shared/triageUtils.ts';
import {
  buildMyReportCardSpeech,
  buildPulseCardSpeech,
  buildResultCardSpeech,
  detectVoiceLanguageHint,
} from './shared/ttsUtils.ts';
import type {
  AnalyzeRequestPayload,
  AnalyzeResponsePayload,
  AppStatePayload,
  CivicReport,
  CreateProjectPayload,
  GuideLanguageCode,
  KwaraLga,
  KwaraProject,
  ReportStatus,
  UpdateProjectPayload,
  VoicePlaybackMeta,
} from './shared/types.ts';
import {
  analyzeSubmission,
  createAgencyProject,
  deleteAgencyProject,
  editCitizenReport,
  fetchAppState,
  requestPlainTranslation,
  resetDemoState,
  toggleProjectProgressConfirm,
  toggleReportConfirmation,
  triggerTtsWarmup,
  updateAgencyProject,
  updateAgencyReport,
  verifyPhotoProof,
} from './utils/api.ts';
import { useMobileKeyboardOpen } from './utils/mobileKeyboard.ts';
import {
  type PlaybackPhase,
  playPreloadedGuideAudio,
  speakNaturalVoice,
  stopSpeaking,
} from './utils/speech.ts';
import {
  addMyReportId,
  clearConfirmedIds,
  clearConfirmedProjectIds,
  clearMyReportIds,
  getOrCreateDeviceId,
  loadCachedState,
  loadConfirmedIds,
  loadConfirmedProjectIds,
  loadMyReportIds,
  loadSavedLga,
  saveCachedState,
  saveConfirmedIds,
  saveConfirmedProjectIds,
  saveManualLga,
} from './utils/storage.ts';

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
  const [landmark, setLandmark] = useState<string>('');
  const [locationSource, setLocationSource] = useState<LocationSource>('gps');
  const [gpsStatus, setGpsStatus] = useState<
    'idle' | 'detecting' | 'detected' | 'fallback'
  >('idle');
  const [isLgaModalOpen, setIsLgaModalOpen] = useState(false);
  const [isDemoModalOpen, setIsDemoModalOpen] = useState(false);

  // Silent per-device anti-abuse ID + localStorage tracking
  const [deviceId] = useState<string>(() => getOrCreateDeviceId());
  const [myReportIds, setMyReportIds] = useState<string[]>(() => loadMyReportIds());
  const [confirmedIds, setConfirmedIds] = useState<string[]>(() =>
    loadConfirmedIds()
  );
  const [confirmedProjectIds, setConfirmedProjectIds] = useState<string[]>(() =>
    loadConfirmedProjectIds()
  );

  // Speak tab draft (up to 3 live stamped photos) + AI result state
  const [linkedProject, setLinkedProject] = useState<KwaraProject | null>(null);
  const [draftPhotoUrls, setDraftPhotoUrls] = useState<string[]>([]);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analyzeError, setAnalyzeError] = useState<string | null>(null);
  const [lastResult, setLastResult] = useState<AnalyzeResponsePayload | null>(null);
  const pendingPayloadRef = useRef<AnalyzeRequestPayload | null>(null);

  // Fast Location Confirm state for no-photo submissions (preserves audio/text if cancelled)
  const [heldSubmission, setHeldSubmission] = useState<{
    payload: AnalyzeRequestPayload;
    kind: 'voice' | 'text';
  } | null>(null);
  const [isLocationConfirmOpen, setIsLocationConfirmOpen] = useState(false);
  const [isPickingLocationForSubmit, setIsPickingLocationForSubmit] =
    useState(false);
  const isPickingLocationForSubmitRef = useRef(false);
  const [savedVoiceDraft, setSavedVoiceDraft] =
    useState<AnalyzeRequestPayload | null>(null);
  const [clearTypedTextSignal, setClearTypedTextSignal] = useState(0);

  // Camera modal target
  const [cameraTarget, setCameraTarget] = useState<
    | null
    | { mode: 'draft' }
    | { mode: 'proof'; reportId: string; replace?: boolean }
  >(null);
  const [isVerifyingPhoto, setIsVerifyingPhoto] = useState(false);
  const [photoVerifyError, setPhotoVerifyError] = useState<string | null>(null);
  const pendingProofRef = useRef<{
    reportId: string;
    photoDataUrl: string;
    replace?: boolean;
  } | null>(null);

  // My Reports focused tracking ID & Impact focused project ID
  const [focusedReportId, setFocusedReportId] = useState<string | null>(null);
  const [focusedProjectId, setFocusedProjectId] = useState<string | null>(null);

  // Natural TTS playback state across Guide, Result Card, Pulse, My Reports, and Achievement Ledger
  const [guidePlaybackPhase, setGuidePlaybackPhase] =
    useState<PlaybackPhase>('idle');
  const [activeGuideLang, setActiveGuideLang] =
    useState<GuideLanguageCode | null>(null);
  const [resultPlaybackPhase, setResultPlaybackPhase] =
    useState<PlaybackPhase>('idle');
  const [resultSpeechLang, setResultSpeechLang] =
    useState<GuideLanguageCode | null>(null);
  const [speakingPulseReportId, setSpeakingPulseReportId] = useState<
    string | null
  >(null);
  const [pulsePlaybackPhase, setPulsePlaybackPhase] =
    useState<PlaybackPhase>('idle');
  const [speakingPulseLang, setSpeakingPulseLang] =
    useState<GuideLanguageCode | null>(null);
  const [speakingReportId, setSpeakingReportId] = useState<string | null>(null);
  const [reportPlaybackPhase, setReportPlaybackPhase] =
    useState<PlaybackPhase>('idle');
  const [speakingReportLang, setSpeakingReportLang] =
    useState<GuideLanguageCode | null>(null);
  const [speakingLedgerKey, setSpeakingLedgerKey] = useState<string | null>(null);
  const [ledgerPlaybackPhase, setLedgerPlaybackPhase] =
    useState<PlaybackPhase>('idle');
  const [speakingLedgerLang, setSpeakingLedgerLang] =
    useState<GuideLanguageCode | null>(null);
  const [activeVoiceMeta, setActiveVoiceMeta] = useState<VoicePlaybackMeta | null>(
    null
  );

  const speechRequestSeqRef = useRef(0);

  // Hide sticky Citizen bottom nav when mobile on-screen keyboard is open
  const isKeyboardOpen = useMobileKeyboardOpen();

  // Agency reset loading state
  const [isResetting, setIsResetting] = useState(false);

  const resetAllAudioStates = useCallback(() => {
    speechRequestSeqRef.current += 1;
    stopSpeaking();
    setGuidePlaybackPhase('idle');
    setActiveGuideLang(null);
    setResultPlaybackPhase('idle');
    setResultSpeechLang(null);
    setSpeakingPulseReportId(null);
    setPulsePlaybackPhase('idle');
    setSpeakingPulseLang(null);
    setSpeakingReportId(null);
    setReportPlaybackPhase('idle');
    setSpeakingReportLang(null);
    setSpeakingLedgerKey(null);
    setLedgerPlaybackPhase('idle');
    setSpeakingLedgerLang(null);
    setActiveVoiceMeta(null);
  }, []);

  const applyServerState = useCallback((next: AppStatePayload) => {
    setAppState(next);
    saveCachedState(next);
    setLastResult((prev) => {
      if (!prev || !prev.report) return prev;
      const freshReport = next.reports.find((r) => r.id === prev.report?.id);
      if (!freshReport) return null;
      return {
        ...prev,
        report: freshReport,
        state: next,
      };
    });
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

  // Live 5-second silent polling + instant focus & tab-visibility refresh
  useEffect(() => {
    void syncState();
    const poll = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void syncState();
      }
    }, 5000);

    const handleFocus = () => {
      void syncState();
    };
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        void syncState();
      }
    };

    window.addEventListener('focus', handleFocus);
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(poll);
      window.removeEventListener('focus', handleFocus);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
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
          setLocationSource('gps');
        }
        if (forceOverride) {
          setLandmark('');
        }
        setGpsStatus('detected');
      },
      () => {
        if (forceOverride) {
          setSelectedLga(DEFAULT_LGA);
          setLocationSource('gps');
          setLandmark('');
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
    setLocationSource('lga');
    const lgaCenter = KWARA_LGA_COORDS.find((c) => c.lga === lga);
    if (lgaCenter) {
      setCoords({ lat: lgaCenter.lat, lng: lgaCenter.lng });
    }
  };

  // Execute audio/text/photos submission to POST /api/analyze with silent deviceId + pinned location + auto-play TTS reply
  const executeSubmitAnalyze = useCallback(
    async (payload: AnalyzeRequestPayload): Promise<boolean> => {
      const effectiveLat = payload.lat ?? coords.lat;
      const effectiveLng = payload.lng ?? coords.lng;
      const effectiveLandmark =
        payload.landmark !== undefined
          ? payload.landmark
          : landmark.trim() || null;
      const effectiveAreaLabel =
        payload.areaLabel !== undefined
          ? payload.areaLabel
          : effectiveLandmark ||
            detectNearestKwaraArea(effectiveLat, effectiveLng, payload.lga);
      const effectiveLocationSource =
        payload.locationSource ??
        (locationSource === 'pinned' || locationSource === 'lga'
          ? 'Pinned on Map'
          : 'Current GPS');

      const payloadWithDevice: AnalyzeRequestPayload = {
        ...payload,
        lat: effectiveLat,
        lng: effectiveLng,
        landmark: effectiveLandmark,
        areaLabel: effectiveAreaLabel,
        locationSource: effectiveLocationSource,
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

        setDraftPhotoUrls([]);
        setLinkedProject(null);
        setSavedVoiceDraft(null);
        if (payload.text && !payload.audioBase64 && !payload.audioBase64Wav) {
          setClearTypedTextSignal((prev) => prev + 1);
        }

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

        // Auto-play the natural spoken reply (English -> Gemini TTS; Yoruba/Hausa/Pidgin -> 9jaLingo + Gemini fallback)
        if (res.triage.citizen_reply) {
          speechRequestSeqRef.current += 1;
          const seq = speechRequestSeqRef.current;
          const autoLang = detectVoiceLanguageHint(
            res.report?.detected_language || res.triage.detected_language
          );
          setGuidePlaybackPhase('idle');
          setActiveGuideLang(null);
          setSpeakingPulseReportId(null);
          setPulsePlaybackPhase('idle');
          setSpeakingPulseLang(null);
          setSpeakingReportId(null);
          setReportPlaybackPhase('idle');
          setSpeakingReportLang(null);
          setSpeakingLedgerKey(null);
          setLedgerPlaybackPhase('idle');
          setSpeakingLedgerLang(null);
          setActiveVoiceMeta(null);
          setResultSpeechLang(autoLang);
          void speakNaturalVoice(
            res.triage.citizen_reply,
            (phase) => {
              if (speechRequestSeqRef.current !== seq) return;
              setResultPlaybackPhase(phase);
              if (phase === 'idle') {
                setResultSpeechLang(null);
              }
            },
            autoLang,
            (meta) => {
              if (speechRequestSeqRef.current !== seq) return;
              setActiveVoiceMeta(meta);
            }
          );
        }
        return true;
      } catch {
        setAnalyzeError('Network busy, tap to retry');
        return false;
      } finally {
        setIsAnalyzing(false);
      }
    },
    [applyServerState, coords.lat, coords.lng, deviceId, landmark, locationSource]
  );

  // Entry point for Citizen Speak (voice Stop) and Typed Send:
  // - 1+ live photos attached -> submits immediately (photo already proves on-site GPS).
  // - 0 photos attached -> holds audio/text safely and opens the fast 2-option Location Confirm modal.
  const handleRequestSubmitAnalyze = useCallback(
    async (
      payload: AnalyzeRequestPayload
    ): Promise<'submitted' | 'held' | 'failed'> => {
      const photosToCheck =
        payload.photoDataUrls && payload.photoDataUrls.length > 0
          ? payload.photoDataUrls
          : payload.photoDataUrl
          ? [payload.photoDataUrl]
          : [];

      if (shouldPromptLocationConfirm(photosToCheck)) {
        const kind: 'voice' | 'text' =
          payload.audioBase64 || payload.audioBase64Wav ? 'voice' : 'text';
        setHeldSubmission({ payload, kind });
        setIsLocationConfirmOpen(true);
        setIsPickingLocationForSubmit(false);
        return 'held';
      }

      const succeeded = await executeSubmitAnalyze(payload);
      return succeeded ? 'submitted' : 'failed';
    },
    [executeSubmitAnalyze]
  );

  const handleConfirmLocationHere = useCallback(() => {
    if (!heldSubmission) {
      setIsLocationConfirmOpen(false);
      return;
    }
    const { payload } = heldSubmission;
    setIsLocationConfirmOpen(false);
    setIsPickingLocationForSubmit(false);
    setHeldSubmission(null);
    void executeSubmitAnalyze({
      ...payload,
      lga: selectedLga,
      lat: coords.lat,
      lng: coords.lng,
      landmark: landmark.trim() || null,
      areaLabel:
        landmark.trim() ||
        detectNearestKwaraArea(coords.lat, coords.lng, selectedLga),
      locationSource:
        locationSource === 'pinned' || locationSource === 'lga'
          ? 'Pinned on Map'
          : 'Current GPS',
    });
  }, [
    coords.lat,
    coords.lng,
    executeSubmitAnalyze,
    heldSubmission,
    landmark,
    locationSource,
    selectedLga,
  ]);

  const handlePickDifferentLocationForSubmit = useCallback(() => {
    setIsLocationConfirmOpen(false);
    isPickingLocationForSubmitRef.current = true;
    setIsPickingLocationForSubmit(true);
    setIsLgaModalOpen(true);
  }, []);

  const handleCancelLocationConfirm = useCallback(() => {
    setIsLocationConfirmOpen(false);
    isPickingLocationForSubmitRef.current = false;
    setIsPickingLocationForSubmit(false);
    if (heldSubmission?.kind === 'voice') {
      setSavedVoiceDraft(heldSubmission.payload);
    }
    setHeldSubmission(null);
  }, [heldSubmission]);

  const handleSendSavedVoiceDraft = useCallback(() => {
    if (!savedVoiceDraft) return;
    const enrichedPayload: AnalyzeRequestPayload = {
      ...savedVoiceDraft,
      photoDataUrl: draftPhotoUrls[0] ?? null,
      photoDataUrls: draftPhotoUrls,
      lga: selectedLga,
      linkedProjectId: linkedProject?.id ?? savedVoiceDraft.linkedProjectId ?? null,
    };
    void handleRequestSubmitAnalyze(enrichedPayload);
  }, [
    draftPhotoUrls,
    handleRequestSubmitAnalyze,
    linkedProject,
    savedVoiceDraft,
    selectedLga,
  ]);

  const handleConfirmPinnedLocation = (selection: PinnedLocationSelection) => {
    setSelectedLga(selection.lga);
    saveManualLga(selection.lga);
    setCoords({ lat: selection.lat, lng: selection.lng });
    setLandmark(selection.landmark);
    setLocationSource(selection.source);

    if (isPickingLocationForSubmitRef.current && heldSubmission) {
      const nextPayload = applyLocationSelectionToPayload(
        heldSubmission.payload,
        selection,
        true
      );
      isPickingLocationForSubmitRef.current = false;
      setIsPickingLocationForSubmit(false);
      setHeldSubmission(null);
      void executeSubmitAnalyze(nextPayload);
    }
  };

  const handleTriggerDemoScenario = (sampleText: string) => {
    setIsDemoModalOpen(false);
    setCitizenTab('speak');
    triggerTtsWarmup();
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void executeSubmitAnalyze({
      text: sampleText,
      photoDataUrl: draftPhotoUrls[0] ?? null,
      photoDataUrls: draftPhotoUrls,
      lga: selectedLga,
      linkedProjectId: linkedProject?.id ?? null,
      reporterName: 'Anonymous',
    });
  };

  const handleRetryAnalyze = useCallback(async () => {
    if (!pendingPayloadRef.current || isAnalyzing) return;
    await executeSubmitAnalyze(pendingPayloadRef.current);
  }, [executeSubmitAnalyze, isAnalyzing]);

  const handleDismissResult = () => {
    speechRequestSeqRef.current += 1;
    stopSpeaking();
    setResultPlaybackPhase('idle');
    setResultSpeechLang(null);
    setLastResult(null);
    setPhotoVerifyError(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // Verify live photo proof on an existing report via POST /api/verify-photo (append or replace)
  const submitPhotoProof = useCallback(
    async (
      reportId: string,
      photoDataUrl: string,
      options?: { replace?: boolean }
    ) => {
      pendingProofRef.current = {
        reportId,
        photoDataUrl,
        replace: options?.replace,
      };
      setIsVerifyingPhoto(true);
      setPhotoVerifyError(null);

      try {
        const res = await verifyPhotoProof(reportId, photoDataUrl, options);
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
                  photo_reason: res.photo_reason,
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
      setDraftPhotoUrls((prev) => [...prev, stampedDataUrl].slice(0, 3));
    } else {
      void submitPhotoProof(target.reportId, stampedDataUrl, {
        replace: target.replace,
      });
    }
  };

  // Max-1-per-device "Me Too" confirmation toggle backed by server-side deviceId & self-report guard
  const handleToggleConfirm = async (reportId: string) => {
    const targetReport = appState.reports.find((r) => r.id === reportId);
    if (
      (targetReport?.createdByDeviceId &&
        targetReport.createdByDeviceId === deviceId) ||
      myReportIds.includes(reportId)
    ) {
      return;
    }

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
                1,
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

  // Max-1-per-device "Confirm Progress" toggle on Ongoing Projects
  const handleToggleConfirmProject = async (projectId: string) => {
    const alreadyConfirmed = confirmedProjectIds.includes(projectId);
    const action: 'add' | 'remove' = alreadyConfirmed ? 'remove' : 'add';

    const nextIds = alreadyConfirmed
      ? confirmedProjectIds.filter((id) => id !== projectId)
      : [...confirmedProjectIds, projectId];

    setConfirmedProjectIds(nextIds);
    saveConfirmedProjectIds(nextIds);

    setAppState((prev) => ({
      ...prev,
      projects: prev.projects.map((p) =>
        p.id === projectId
          ? {
              ...p,
              progress_confirmations: Math.max(
                0,
                (p.progress_confirmations ?? 0) + (action === 'add' ? 1 : -1)
              ),
            }
          : p
      ),
    }));

    try {
      const res = await toggleProjectProgressConfirm(projectId, action, deviceId);
      applyServerState(res.state);
      if (res.already_confirmed && !nextIds.includes(projectId)) {
        const synced = [...nextIds, projectId];
        setConfirmedProjectIds(synced);
        saveConfirmedProjectIds(synced);
      }
    } catch {
      // Keep optimistic fallback
    }
  };

  // Citizen inline edit of their own report summary (authorized by deviceId on backend)
  const handleCitizenEditReport = useCallback(
    async (reportId: string, nextSummary: string) => {
      const res = await editCitizenReport(reportId, nextSummary, deviceId);
      applyServerState(res.state);
      setLastResult((prev) =>
        prev && prev.report && prev.report.id === reportId
          ? {
              ...prev,
              report: res.report,
              triage: {
                ...prev.triage,
                formal_summary: res.report.formal_summary,
              },
              state: res.state,
            }
          : prev
      );
    },
    [applyServerState, deviceId]
  );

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

  const handleOpenLinkedProject = (projectId: string) => {
    setFocusedProjectId(projectId);
    setCitizenTab('projects');
  };

  // Natural TTS & 4-language Hear Guide toggles
  const handleSelectGuideLanguage = (lang: GuideLanguageCode) => {
    resetAllAudioStates();
    const seq = speechRequestSeqRef.current;
    setActiveGuideLang(lang);

    void playPreloadedGuideAudio(
      lang,
      (phase) => {
        if (speechRequestSeqRef.current !== seq) return;
        setGuidePlaybackPhase(phase);
        if (phase === 'idle') {
          setActiveGuideLang(null);
        }
      },
      (meta) => {
        if (speechRequestSeqRef.current !== seq) return;
        setActiveVoiceMeta(meta);
      }
    );
  };

  const handleStopGuide = () => {
    resetAllAudioStates();
  };

  // 4-Language Listen for Speak Result Card
  const handleSelectSpeakResultLanguage = async (
    lang: GuideLanguageCode,
    editedSummaryOverride?: string | null
  ) => {
    if (!lastResult) return;
    resetAllAudioStates();
    const seq = speechRequestSeqRef.current;
    setResultSpeechLang(lang);
    setResultPlaybackPhase('loading');

    const detectedLang = detectVoiceLanguageHint(
      lastResult.report?.detected_language || lastResult.triage.detected_language
    );

    let textToSpeak = '';
    try {
      if (editedSummaryOverride && editedSummaryOverride.trim()) {
        textToSpeak =
          lang === detectedLang
            ? editedSummaryOverride.trim()
            : await requestPlainTranslation(
                editedSummaryOverride.trim(),
                lang,
                lastResult.report?.id
              );
      } else if (lang === detectedLang && lastResult.triage.citizen_reply) {
        textToSpeak = lastResult.triage.citizen_reply;
      } else if (lastResult.report?.translations?.[lang]) {
        textToSpeak = lastResult.report.translations[lang] as string;
      } else {
        const baseText = buildResultCardSpeech(lastResult);
        textToSpeak =
          lang === 'en' && detectedLang === 'en'
            ? baseText
            : await requestPlainTranslation(
                baseText,
                lang,
                lastResult.report?.id
              );
      }
    } catch {
      textToSpeak = buildResultCardSpeech(lastResult, editedSummaryOverride);
    }

    if (speechRequestSeqRef.current !== seq) return;

    await speakNaturalVoice(
      textToSpeak,
      (phase) => {
        if (speechRequestSeqRef.current !== seq) return;
        setResultPlaybackPhase(phase);
        if (phase === 'idle') {
          setResultSpeechLang(null);
        }
      },
      lang,
      (meta) => {
        if (speechRequestSeqRef.current !== seq) return;
        setActiveVoiceMeta(meta);
      }
    );
  };

  // 4-Language Listen for Community Pulse cards
  const handleSpeakPulseReportInLanguage = async (
    report: CivicReport,
    lang: GuideLanguageCode
  ) => {
    resetAllAudioStates();
    const seq = speechRequestSeqRef.current;
    setSpeakingPulseReportId(report.id);
    setSpeakingPulseLang(lang);
    setPulsePlaybackPhase('loading');

    let localizedSummary = getReportSummaryForLanguage(report, lang);
    if (!localizedSummary) {
      try {
        localizedSummary = await requestPlainTranslation(
          report.display_summary || report.formal_summary,
          lang,
          report.id
        );
      } catch {
        localizedSummary = report.display_summary || report.formal_summary;
      }
    }

    if (speechRequestSeqRef.current !== seq) return;

    const speechBody =
      lang === 'en'
        ? buildPulseCardSpeech(report, localizedSummary)
        : localizedSummary;

    await speakNaturalVoice(
      speechBody,
      (phase) => {
        if (speechRequestSeqRef.current !== seq) return;
        setPulsePlaybackPhase(phase);
        if (phase === 'idle') {
          setSpeakingPulseReportId(null);
          setSpeakingPulseLang(null);
        }
      },
      lang,
      (meta) => {
        if (speechRequestSeqRef.current !== seq) return;
        setActiveVoiceMeta(meta);
      }
    );
  };

  // 4-Language Listen for My Reports cards
  const handleSpeakReportInLanguage = async (
    report: CivicReport,
    lang: GuideLanguageCode
  ) => {
    resetAllAudioStates();
    const seq = speechRequestSeqRef.current;
    setSpeakingReportId(report.id);
    setSpeakingReportLang(lang);
    setReportPlaybackPhase('loading');

    let localizedSummary = getReportSummaryForLanguage(report, lang);
    if (!localizedSummary) {
      try {
        localizedSummary = await requestPlainTranslation(
          report.display_summary || report.formal_summary,
          lang,
          report.id
        );
      } catch {
        localizedSummary = report.display_summary || report.formal_summary;
      }
    }

    if (speechRequestSeqRef.current !== seq) return;

    let speechBody =
      lang === 'en'
        ? buildMyReportCardSpeech(report, localizedSummary)
        : localizedSummary;

    if (lang !== 'en' && report.official_reply) {
      try {
        const translatedReply = await requestPlainTranslation(
          report.official_reply,
          lang
        );
        if (speechRequestSeqRef.current !== seq) return;
        speechBody = `${localizedSummary} ${translatedReply}`;
      } catch {
        // Keep clean localized summary
      }
    }

    if (speechRequestSeqRef.current !== seq) return;

    await speakNaturalVoice(
      speechBody,
      (phase) => {
        if (speechRequestSeqRef.current !== seq) return;
        setReportPlaybackPhase(phase);
        if (phase === 'idle') {
          setSpeakingReportId(null);
          setSpeakingReportLang(null);
        }
      },
      lang,
      (meta) => {
        if (speechRequestSeqRef.current !== seq) return;
        setActiveVoiceMeta(meta);
      }
    );
  };

  // 4-Language Listen for Achievement Ledger summary & cards
  const handleSpeakLedgerInLanguage = async (
    key: string,
    englishText: string,
    lang: GuideLanguageCode
  ) => {
    resetAllAudioStates();
    const seq = speechRequestSeqRef.current;
    setSpeakingLedgerKey(key);
    setSpeakingLedgerLang(lang);
    setLedgerPlaybackPhase('loading');

    let speechBody = englishText;
    if (lang !== 'en') {
      try {
        speechBody = await requestPlainTranslation(englishText, lang);
      } catch {
        speechBody = englishText;
      }
    }

    if (speechRequestSeqRef.current !== seq) return;

    await speakNaturalVoice(
      speechBody,
      (phase) => {
        if (speechRequestSeqRef.current !== seq) return;
        setLedgerPlaybackPhase(phase);
        if (phase === 'idle') {
          setSpeakingLedgerKey(null);
          setSpeakingLedgerLang(null);
        }
      },
      lang,
      (meta) => {
        if (speechRequestSeqRef.current !== seq) return;
        setActiveVoiceMeta(meta);
      }
    );
  };

  const handleAgencyUpdate = async (
    reportId: string,
    patch: { status?: ReportStatus; official_reply?: string | null }
  ) => {
    const res = await updateAgencyReport(reportId, patch);
    applyServerState(res.state);
  };

  const handleCreateProject = async (payload: CreateProjectPayload) => {
    const res = await createAgencyProject(payload);
    applyServerState(res.state);
  };

  const handleUpdateProject = async (
    projectId: string,
    patch: UpdateProjectPayload
  ) => {
    const res = await updateAgencyProject(projectId, patch);
    applyServerState(res.state);
  };

  const handleDeleteProject = async (projectId: string) => {
    const res = await deleteAgencyProject(projectId);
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
      clearConfirmedProjectIds();
      setMyReportIds([]);
      setConfirmedIds([]);
      setConfirmedProjectIds([]);
      setDraftPhotoUrls([]);
      setSavedVoiceDraft(null);
      setHeldSubmission(null);
      setIsLocationConfirmOpen(false);
      setIsPickingLocationForSubmit(false);
      setLastResult(null);
      setAnalyzeError(null);
      setFocusedReportId(null);
      setFocusedProjectId(null);
    } finally {
      setIsResetting(false);
    }
  };

  const cameraPhotoCountLabel =
    cameraTarget?.mode === 'draft'
      ? `Photo ${Math.min(3, draftPhotoUrls.length + 1)} of 3`
      : cameraTarget?.mode === 'proof' && cameraTarget.replace
      ? 'Replace Photo'
      : null;

  // ROUTE /agency: Full-width responsive MDA web dashboard (NOT squeezed into 430px)
  if (route === 'agency') {
    return (
      <AgencyView
        reports={appState.reports}
        flaggedLogs={appState.flaggedLogs}
        projects={appState.projects}
        moodCounts={appState.moodCounts}
        achievementsCount={appState.achievements.length}
        isResetting={isResetting}
        onNavigateCitizen={() => navigateTo('citizen')}
        onUpdateReport={handleAgencyUpdate}
        onCreateProject={handleCreateProject}
        onUpdateProject={handleUpdateProject}
        onDeleteProject={handleDeleteProject}
        onResetDemo={handleResetDemo}
      />
    );
  }

  // ROUTE /: Mobile-first Citizen Voice App (max-w-[430px] mx-auto)
  return (
    <div className="min-h-screen w-full bg-[#EDF0F5] flex justify-center overflow-x-clip">
      <div className="w-full max-w-[430px] min-h-screen bg-[#F7F8FA] flex flex-col relative sm:border-x sm:border-slate-200/80 sm:shadow-[0_0_40px_rgba(15,23,42,0.06)]">
        <TopBar
          guidePlaybackPhase={guidePlaybackPhase}
          activeGuideLang={activeGuideLang}
          guideVoiceMeta={guidePlaybackPhase !== 'idle' ? activeVoiceMeta : null}
          onSelectGuideLanguage={handleSelectGuideLanguage}
          onStopGuide={handleStopGuide}
          onOpenDemoModal={() => setIsDemoModalOpen(true)}
        />

        {/* Dedicated Location Context Strip below Top Bar */}
        <LocationStrip
          selectedLga={selectedLga}
          coords={coords}
          locationSource={locationSource}
          landmark={landmark}
          onOpenLgaModal={() => setIsLgaModalOpen(true)}
        />

        {/* Generous uniform edge spacing with safe-area bottom clearance for sticky BottomNav */}
        <main className="flex-1 w-full px-5 pt-5 pb-28 pb-[calc(7rem+env(safe-area-inset-bottom))] space-y-6">
          {citizenTab === 'speak' && (
            <SpeakTab
              selectedLga={selectedLga}
              deviceId={deviceId}
              myReportIds={myReportIds}
              reports={appState.reports}
              projects={appState.projects}
              confirmedIds={confirmedIds}
              linkedProject={linkedProject}
              attachedPhotoUrls={draftPhotoUrls}
              isAnalyzing={isAnalyzing}
              analyzeError={analyzeError}
              hasPendingRetry={pendingPayloadRef.current !== null}
              lastResult={lastResult}
              resultPlaybackPhase={resultPlaybackPhase}
              resultSpeechLang={resultSpeechLang}
              resultVoiceMeta={
                resultPlaybackPhase !== 'idle' ? activeVoiceMeta : null
              }
              speakingPulseReportId={speakingPulseReportId}
              pulsePlaybackPhase={pulsePlaybackPhase}
              speakingPulseLang={speakingPulseLang}
              pulseVoiceMeta={
                pulsePlaybackPhase !== 'idle' ? activeVoiceMeta : null
              }
              isVerifyingPhoto={isVerifyingPhoto}
              photoVerifyError={photoVerifyError}
              onOpenCameraForDraft={() => setCameraTarget({ mode: 'draft' })}
              onRemoveDraftPhoto={(idx) =>
                setDraftPhotoUrls((prev) => prev.filter((_, i) => i !== idx))
              }
              onClearLinkedProject={() => setLinkedProject(null)}
              onSubmitAnalyze={handleRequestSubmitAnalyze}
              clearTypedTextSignal={clearTypedTextSignal}
              hasSavedVoiceDraft={savedVoiceDraft !== null}
              onSendSavedVoiceDraft={handleSendSavedVoiceDraft}
              onDiscardSavedVoiceDraft={() => setSavedVoiceDraft(null)}
              onRetryAnalyze={handleRetryAnalyze}
              onDismissResult={handleDismissResult}
              onEditReport={handleCitizenEditReport}
              onToggleConfirm={handleToggleConfirm}
              onSelectSpeakResultLanguage={(lang, editedOverride) =>
                void handleSelectSpeakResultLanguage(lang, editedOverride)
              }
              onStopSpeakResult={resetAllAudioStates}
              onSpeakPulseReportInLanguage={(report, lang) =>
                void handleSpeakPulseReportInLanguage(report, lang)
              }
              onStopSpeakPulse={resetAllAudioStates}
              onAddPhotoProofToReport={(reportId) =>
                setCameraTarget({ mode: 'proof', reportId, replace: false })
              }
              onReplacePhotoProofOnReport={(reportId) =>
                setCameraTarget({ mode: 'proof', reportId, replace: true })
              }
              onRetryPhotoProof={() => {
                if (pendingProofRef.current) {
                  void submitPhotoProof(
                    pendingProofRef.current.reportId,
                    pendingProofRef.current.photoDataUrl,
                    { replace: pendingProofRef.current.replace }
                  );
                }
              }}
              onViewInMyReports={handleViewInMyReports}
              onOpenLinkedProject={handleOpenLinkedProject}
            />
          )}

          {citizenTab === 'projects' && (
            <ProjectsTab
              selectedLga={selectedLga}
              projects={appState.projects}
              reports={appState.reports}
              achievements={appState.achievements}
              confirmedProjectIds={confirmedProjectIds}
              focusedProjectId={focusedProjectId}
              speakingLedgerKey={speakingLedgerKey}
              ledgerPlaybackPhase={ledgerPlaybackPhase}
              speakingLedgerLang={speakingLedgerLang}
              ledgerVoiceMeta={
                ledgerPlaybackPhase !== 'idle' ? activeVoiceMeta : null
              }
              onClearFocusedProject={() => setFocusedProjectId(null)}
              onReportProject={handleReportProject}
              onToggleConfirmProject={handleToggleConfirmProject}
              onViewReport={handleViewInMyReports}
              onSpeakLedgerInLanguage={(key, text, lang) =>
                void handleSpeakLedgerInLanguage(key, text, lang)
              }
              onStopSpeakLedger={resetAllAudioStates}
            />
          )}

          {citizenTab === 'my-reports' && (
            <MyReportsTab
              reports={appState.reports}
              projects={appState.projects}
              deviceId={deviceId}
              myReportIds={myReportIds}
              focusedReportId={focusedReportId}
              speakingReportId={speakingReportId}
              reportPlaybackPhase={reportPlaybackPhase}
              speakingReportLang={speakingReportLang}
              reportVoiceMeta={
                reportPlaybackPhase !== 'idle' ? activeVoiceMeta : null
              }
              onClearFocusedReport={() => setFocusedReportId(null)}
              onSpeakReportInLanguage={(report, lang) =>
                void handleSpeakReportInLanguage(report, lang)
              }
              onStopSpeakReport={resetAllAudioStates}
              onEditReport={handleCitizenEditReport}
              onOpenLinkedProject={handleOpenLinkedProject}
              onGoToSpeak={() => setCitizenTab('speak')}
            />
          )}

          {/* Subtle Agency Portal Footer Strip above sticky BottomNav */}
          <footer className="pt-4 border-t border-slate-200/80 flex items-center justify-between gap-3">
            <span className="text-[11px] font-medium text-slate-400">
              KwaraTrack · Civic Voice
            </span>
            <a
              href="/agency"
              onClick={(e) => {
                e.preventDefault();
                navigateTo('agency');
              }}
              className="min-h-[44px] px-3 -mr-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-[#047857] hover:bg-emerald-50/70 inline-flex items-center gap-1.5 transition-[transform,background-color,color] duration-150 ease-out active:scale-[0.97] cursor-pointer"
            >
              <Building2 className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
              <span>Agency Portal</span>
              <ArrowUpRight className="w-3.5 h-3.5" strokeWidth={1.9} aria-hidden="true" />
            </a>
          </footer>
        </main>

        {!isKeyboardOpen && (
          <BottomNav
            activeTab={citizenTab}
            myReportCount={myReportIds.length}
            onChangeTab={(tab) => {
              setCitizenTab(tab);
              void syncState();
            }}
          />
        )}

        <LocationConfirmModal
          isOpen={isLocationConfirmOpen && heldSubmission !== null}
          currentLocationLabel={formatLgaWithArea(
            selectedLga,
            landmark.trim() ||
              detectNearestKwaraArea(coords.lat, coords.lng, selectedLga)
          )}
          draftKind={heldSubmission?.kind ?? 'text'}
          draftPreviewText={heldSubmission?.payload.text ?? null}
          onConfirmHere={handleConfirmLocationHere}
          onPickDifferentLocation={handlePickDifferentLocationForSubmit}
          onCancel={handleCancelLocationConfirm}
        />

        <LgaModal
          isOpen={isLgaModalOpen}
          selectedLga={selectedLga}
          coords={coords}
          landmark={landmark}
          locationSource={locationSource}
          gpsStatus={gpsStatus}
          confirmActionLabel={
            isPickingLocationForSubmit ? 'Pin & Submit' : 'Confirm'
          }
          onConfirmLocation={handleConfirmPinnedLocation}
          onRetryGps={() => {
            detectGpsLga(true);
            setIsLgaModalOpen(false);
            if (isPickingLocationForSubmitRef.current) {
              isPickingLocationForSubmitRef.current = false;
              setIsPickingLocationForSubmit(false);
              setIsLocationConfirmOpen(true);
            }
          }}
          onClose={() => {
            setIsLgaModalOpen(false);
            if (isPickingLocationForSubmitRef.current) {
              isPickingLocationForSubmitRef.current = false;
              setIsPickingLocationForSubmit(false);
              if (heldSubmission?.kind === 'voice') {
                setSavedVoiceDraft(heldSubmission.payload);
              }
              setHeldSubmission(null);
            }
          }}
        />

        <LiveCameraModal
          isOpen={cameraTarget !== null}
          lga={selectedLga}
          coords={coords}
          landmark={landmark}
          photoCountLabel={cameraPhotoCountLabel}
          onCapture={handleCameraCapture}
          onClose={() => setCameraTarget(null)}
        />

        <DemoToolsModal
          isOpen={isDemoModalOpen}
          isBusy={isAnalyzing}
          onTriggerScenario={handleTriggerDemoScenario}
          onOpenAgencyPortal={() => {
            setIsDemoModalOpen(false);
            navigateTo('agency');
          }}
          onClose={() => setIsDemoModalOpen(false)}
        />
      </div>
    </div>
  );
}
