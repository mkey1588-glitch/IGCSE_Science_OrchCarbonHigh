import { useCallback, useEffect, useState } from 'react';
import { DISTRICTS, SCANNER_LANDMARKS, SYNTHESIS_QUESTS, getModuleById } from './data';
import { AssessmentTier, DistrictId, RewardResult, ScannerLandmark } from './types/science';
import { useGameStore } from './state/useGameStore';
import { OverworldCanvas, NearbyPrompt } from './world/OverworldCanvas';
import { TitleOverlay } from './components/TitleOverlay';
import { HUD } from './components/HUD';
import { LabWorkbenchModal } from './components/LabWorkbenchModal';
import { SynapseNexusModal } from './components/SynapseNexusModal';
import { SynthesisCrisisModal } from './components/SynthesisCrisisModal';
import { SyllabusCodexModal } from './components/SyllabusCodexModal';
import { audioEngine } from './audio/audioEngine';

export default function App() {
  const {
    save,
    storageWarning,
    retryPersistSave,
    startGame,
    completeModule,
    completeCoreModule,
    completeSynthesis,
    saveCrisisDraft,
    submitCrisisEvidence,
    discoverLandmark,
    setActiveDistrict,
    cycleTimeOfDay,
    toggleMuted,
    toggleEducatorUnlock,
  } = useGameStore();

  const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
  const [activeAssessmentTier, setActiveAssessmentTier] = useState<AssessmentTier>('Extended');
  const [activeSynthesisId, setActiveSynthesisId] = useState<string | null>(null);
  const [nexusOpen, setNexusOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);

  const [nearby, setNearby] = useState<NearbyPrompt | null>(null);
  const [activeLandmark, setActiveLandmark] = useState<ScannerLandmark | null>(null);
  const [lastScanReward, setLastScanReward] = useState<RewardResult | null>(null);
  const [scannerNonce, setScannerNonce] = useState(0);
  const [teleportSignal, setTeleportSignal] = useState<{ id: DistrictId; nonce: number } | null>(null);

  const subModalOpen = Boolean(activeModuleId || activeSynthesisId);
  const modalOpen = Boolean(!save.hasStarted || subModalOpen || nexusOpen || codexOpen);

  const handleFastTravel = useCallback(
    (id: DistrictId) => {
      audioEngine.playClick();
      setActiveDistrict(id);
      setTeleportSignal((prev) => ({ id, nonce: (prev?.nonce ?? 0) + 1 }));
    },
    [setActiveDistrict]
  );

  const handleTriggerScanner = useCallback(async () => {
    audioEngine.playScannerPulse();
    setScannerNonce((n) => n + 1);
    const districtLandmarks = SCANNER_LANDMARKS.filter((l) => l.districtId === save.activeDistrict);
    const pick =
      nearby?.kind === 'landmark'
        ? SCANNER_LANDMARKS.find((l) => l.id === nearby.id) ?? districtLandmarks[0]
        : districtLandmarks[0];
    if (pick) {
      setActiveLandmark(pick);
      setLastScanReward(null);
      const reward = await discoverLandmark(pick.id);
      setLastScanReward(reward);
    }
  }, [save.activeDistrict, nearby, discoverLandmark]);

  const handleSelectBeacon = useCallback(
    async (kind: 'module' | 'synthesis' | 'landmark', id: string) => {
      audioEngine.playClick();
      if (kind === 'module') {
        setActiveAssessmentTier('Extended');
        setActiveModuleId(id);
      } else if (kind === 'synthesis') {
        setActiveSynthesisId(id);
      } else {
        const lm = SCANNER_LANDMARKS.find((l) => l.id === id);
        if (lm) {
          audioEngine.playScannerPulse();
          setActiveLandmark(lm);
          setLastScanReward(null);
          const reward = await discoverLandmark(lm.id);
          setLastScanReward(reward);
        }
      }
    },
    [discoverLandmark]
  );

  const handleRetryPersistSave = useCallback(async () => {
    const ok = await retryPersistSave();
    if (ok && activeLandmark && lastScanReward && !lastScanReward.persisted) {
      setLastScanReward({ awardedXp: 40, alreadyCompleted: false, persisted: true });
    }
  }, [retryPersistSave, activeLandmark, lastScanReward]);

  // Global world keyboard shortcuts (modals handle Escape, Tab focus trap, and form controls)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      if (!save.hasStarted || modalOpen) return;

      const key = e.key.toLowerCase();
      if (key === 'escape') {
        setActiveLandmark(null);
      } else if (key === 'n') {
        setNexusOpen(true);
      } else if (key === 'c') {
        setCodexOpen(true);
      } else if (key === 'f') {
        handleTriggerScanner();
      } else if (key === 'e' && nearby) {
        handleSelectBeacon(nearby.kind, nearby.id);
      } else if (['1', '2', '3', '4', '5', '6'].includes(key)) {
        const dist = DISTRICTS[Number(key) - 1];
        if (dist) handleFastTravel(dist.id);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [save.hasStarted, modalOpen, nearby, handleFastTravel, handleTriggerScanner, handleSelectBeacon]);

  const activeModule = activeModuleId ? getModuleById(activeModuleId) ?? null : null;
  const activeSynthesis = activeSynthesisId
    ? SYNTHESIS_QUESTS.find((s) => s.id === activeSynthesisId) ?? null
    : null;

  return (
    <div className="relative w-screen h-screen overflow-hidden bg-[#060913]">
      {storageWarning && (
        <div
          role="alert"
          aria-live="assertive"
          className="fixed top-2 left-1/2 -translate-x-1/2 z-[60] max-w-xl w-[92vw] px-4 py-2.5 rounded-2xl bg-rose-950/95 border border-rose-400/70 text-rose-100 text-xs flex items-center justify-between gap-3 shadow-xl"
        >
          <span>{storageWarning}</span>
          <button
            type="button"
            onClick={() => void handleRetryPersistSave()}
            className="px-2.5 py-1 rounded-lg bg-rose-400 text-slate-950 font-bold shrink-0 cursor-pointer"
          >
            Retry Save
          </button>
        </div>
      )}

      {/* Background Overworld & HUD layer made inert while any modal dialog is open */}
      <div
        data-world-layer
        className="relative w-full h-full"
        inert={modalOpen || undefined}
        aria-hidden={modalOpen || undefined}
      >
        <OverworldCanvas
          initialDistrict={save.activeDistrict}
          paused={modalOpen}
          timeOfDay={save.timeOfDay}
          completedModules={save.completedModules}
          completedSyntheses={save.completedSyntheses}
          discoveredLandmarks={save.discoveredLandmarks}
          teleportDistrictSignal={teleportSignal}
          scannerPulseNonce={scannerNonce}
          onDistrictChange={setActiveDistrict}
          onNearbyChange={setNearby}
          onSelectBeacon={handleSelectBeacon}
        />

        {save.hasStarted && (
          <HUD
            activeDistrict={save.activeDistrict}
            completedModules={save.completedModules}
            coreCompletedModules={save.coreCompletedModules ?? []}
            completedSyntheses={save.completedSyntheses}
            xp={save.xp}
            timeOfDay={save.timeOfDay}
            muted={save.muted}
            educatorUnlockAll={save.educatorUnlockAll}
            nearby={nearby}
            activeLandmark={activeLandmark}
            lastScanReward={lastScanReward}
            onFastTravel={handleFastTravel}
            onTriggerScanner={handleTriggerScanner}
            onOpenNexus={() => {
              audioEngine.playClick();
              setNexusOpen(true);
            }}
            onOpenCodex={() => {
              audioEngine.playClick();
              setCodexOpen(true);
            }}
            onOpenModule={(id) => {
              audioEngine.playClick();
              setActiveAssessmentTier('Extended');
              setActiveModuleId(id);
            }}
            onOpenSynthesis={(id) => {
              audioEngine.playClick();
              setActiveSynthesisId(id);
            }}
            onCycleTime={cycleTimeOfDay}
            onToggleMute={toggleMuted}
            onToggleEducator={toggleEducatorUnlock}
            onDismissLandmark={() => setActiveLandmark(null)}
          />
        )}
      </div>

      {/* Title Screen */}
      {!save.hasStarted && (
        <TitleOverlay
          hasProgress={save.completedModules.length > 0}
          completedCount={save.completedModules.length}
          suspended={codexOpen || subModalOpen}
          onStart={startGame}
          onOpenCodex={() => setCodexOpen(true)}
        />
      )}

      {/* 3D Synapse Nexus Constellation */}
      {nexusOpen && (
        <SynapseNexusModal
          completedModules={save.completedModules}
          coreCompletedModules={save.coreCompletedModules ?? []}
          completedSyntheses={save.completedSyntheses}
          educatorUnlockAll={save.educatorUnlockAll}
          suspended={subModalOpen}
          onLaunchModule={(id) => {
            setActiveAssessmentTier('Extended');
            setActiveModuleId(id);
          }}
          onLaunchSynthesis={(id) => {
            setActiveSynthesisId(id);
          }}
          onClose={() => setNexusOpen(false)}
        />
      )}

      {/* IGCSE Module Catalogue (Codex) */}
      {codexOpen && (
        <SyllabusCodexModal
          completedModules={save.completedModules}
          coreCompletedModules={save.coreCompletedModules ?? []}
          suspended={subModalOpen}
          onLaunchModule={(id, tier) => {
            if (!save.hasStarted) startGame();
            setActiveAssessmentTier(tier);
            setActiveModuleId(id);
          }}
          onClose={() => setCodexOpen(false)}
        />
      )}

      {/* 3D Virtual Lab Workbench */}
      {activeModule && (
        <LabWorkbenchModal
          module={activeModule}
          initialAssessmentTier={activeAssessmentTier}
          completedModules={save.completedModules}
          coreCompletedModules={save.coreCompletedModules ?? []}
          onCompleteModule={completeModule}
          onCompleteCoreModule={completeCoreModule}
          onJumpToModule={(id) => {
            audioEngine.playClick();
            setActiveModuleId(id);
          }}
          onClose={() => setActiveModuleId(null)}
        />
      )}

      {/* Multi-Science Synthesis Crisis Modal */}
      {activeSynthesis && (
        <SynthesisCrisisModal
          quest={activeSynthesis}
          isCompleted={save.completedSyntheses.includes(activeSynthesis.id)}
          isEducatorMode={save.educatorUnlockAll}
          evidenceDraft={save.crisisEvidenceDrafts?.[activeSynthesis.id] ?? null}
          acceptedEvidence={save.acceptedCrisisEvidence?.[activeSynthesis.id] ?? null}
          onComplete={completeSynthesis}
          onSaveDraft={(draft) => saveCrisisDraft(activeSynthesis.id, draft)}
          onSubmitEvidence={(submission) => submitCrisisEvidence(activeSynthesis.id, submission)}
          onClose={() => setActiveSynthesisId(null)}
        />
      )}
    </div>
  );
}
