import { useCallback, useEffect, useState } from 'react';
import { DISTRICTS, SCANNER_LANDMARKS, SYNTHESIS_QUESTS, getModuleById } from './data';
import { DistrictId, ScannerLandmark } from './types/science';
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
    startGame,
    completeModule,
    completeSynthesis,
    discoverLandmark,
    setActiveDistrict,
    cycleTimeOfDay,
    toggleMuted,
    toggleEducatorUnlock,
  } = useGameStore();

  const [activeModuleId, setActiveModuleId] = useState<string | null>(null);
  const [activeSynthesisId, setActiveSynthesisId] = useState<string | null>(null);
  const [nexusOpen, setNexusOpen] = useState(false);
  const [codexOpen, setCodexOpen] = useState(false);

  const [nearby, setNearby] = useState<NearbyPrompt | null>(null);
  const [activeLandmark, setActiveLandmark] = useState<ScannerLandmark | null>(null);
  const [scannerNonce, setScannerNonce] = useState(0);
  const [teleportSignal, setTeleportSignal] = useState<{ id: DistrictId; nonce: number } | null>(null);

  const modalOpen = Boolean(
    !save.hasStarted || activeModuleId || activeSynthesisId || nexusOpen || codexOpen
  );

  const handleFastTravel = useCallback(
    (id: DistrictId) => {
      audioEngine.playClick();
      setActiveDistrict(id);
      setTeleportSignal((prev) => ({ id, nonce: (prev?.nonce ?? 0) + 1 }));
    },
    [setActiveDistrict]
  );

  const handleTriggerScanner = useCallback(() => {
    audioEngine.playScannerPulse();
    setScannerNonce((n) => n + 1);
    const districtLandmarks = SCANNER_LANDMARKS.filter((l) => l.districtId === save.activeDistrict);
    const pick =
      nearby?.kind === 'landmark'
        ? SCANNER_LANDMARKS.find((l) => l.id === nearby.id) ?? districtLandmarks[0]
        : districtLandmarks[0];
    if (pick) {
      setActiveLandmark(pick);
      discoverLandmark(pick.id);
    }
  }, [save.activeDistrict, nearby, discoverLandmark]);

  const handleSelectBeacon = useCallback(
    (kind: 'module' | 'synthesis' | 'landmark', id: string) => {
      audioEngine.playClick();
      if (kind === 'module') {
        setActiveModuleId(id);
      } else if (kind === 'synthesis') {
        setActiveSynthesisId(id);
      } else {
        const lm = SCANNER_LANDMARKS.find((l) => l.id === id);
        if (lm) {
          audioEngine.playScannerPulse();
          setActiveLandmark(lm);
          discoverLandmark(lm.id);
        }
      }
    },
    [discoverLandmark]
  );

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
      const key = e.key.toLowerCase();

      if (key === 'escape') {
        setActiveModuleId(null);
        setActiveSynthesisId(null);
        setNexusOpen(false);
        setCodexOpen(false);
        return;
      }

      if (!save.hasStarted) return;

      if (key === 'n') {
        setActiveModuleId(null);
        setActiveSynthesisId(null);
        setCodexOpen(false);
        setNexusOpen((v) => !v);
      } else if (key === 'c') {
        setActiveModuleId(null);
        setActiveSynthesisId(null);
        setNexusOpen(false);
        setCodexOpen((v) => !v);
      } else if (!modalOpen) {
        if (key === 'f') {
          handleTriggerScanner();
        } else if (key === 'e' && nearby) {
          handleSelectBeacon(nearby.kind, nearby.id);
        } else if (['1', '2', '3', '4', '5', '6'].includes(key)) {
          const dist = DISTRICTS[Number(key) - 1];
          if (dist) handleFastTravel(dist.id);
        }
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
      {/* 3D Veridia Harbor Open World */}
      <OverworldCanvas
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

      {/* In-Game HUD */}
      {save.hasStarted && (
        <HUD
          activeDistrict={save.activeDistrict}
          completedModules={save.completedModules}
          completedSyntheses={save.completedSyntheses}
          xp={save.xp}
          timeOfDay={save.timeOfDay}
          muted={save.muted}
          educatorUnlockAll={save.educatorUnlockAll}
          nearby={nearby}
          activeLandmark={activeLandmark}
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

      {/* Title Screen */}
      {!save.hasStarted && !codexOpen && (
        <TitleOverlay
          hasProgress={save.completedModules.length > 0}
          completedCount={save.completedModules.length}
          onStart={startGame}
          onOpenCodex={() => setCodexOpen(true)}
        />
      )}

      {/* 3D Virtual Lab Workbench */}
      {activeModule && (
        <LabWorkbenchModal
          module={activeModule}
          completedModules={save.completedModules}
          onCompleteModule={completeModule}
          onJumpToModule={(id) => {
            audioEngine.playClick();
            setActiveModuleId(id);
          }}
          onClose={() => setActiveModuleId(null)}
        />
      )}

      {/* 3D Synapse Nexus Constellation */}
      {nexusOpen && (
        <SynapseNexusModal
          completedModules={save.completedModules}
          completedSyntheses={save.completedSyntheses}
          educatorUnlockAll={save.educatorUnlockAll}
          onLaunchModule={(id) => {
            setNexusOpen(false);
            setActiveModuleId(id);
          }}
          onLaunchSynthesis={(id) => {
            setNexusOpen(false);
            setActiveSynthesisId(id);
          }}
          onClose={() => setNexusOpen(false)}
        />
      )}

      {/* Multi-Science Synthesis Crisis Modal */}
      {activeSynthesis && (
        <SynthesisCrisisModal
          quest={activeSynthesis}
          isCompleted={save.completedSyntheses.includes(activeSynthesis.id)}
          onComplete={completeSynthesis}
          onClose={() => setActiveSynthesisId(null)}
        />
      )}

      {/* Complete IGCSE Syllabus Matrix Codex */}
      {codexOpen && (
        <SyllabusCodexModal
          completedModules={save.completedModules}
          onLaunchModule={(id) => {
            if (!save.hasStarted) startGame();
            setCodexOpen(false);
            setActiveModuleId(id);
          }}
          onClose={() => setCodexOpen(false)}
        />
      )}
    </div>
  );
}
