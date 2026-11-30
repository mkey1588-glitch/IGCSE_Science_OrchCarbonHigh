import { useCallback, useEffect, useRef, useState } from 'react';
import { DistrictId, GameSaveState, RewardResult, TimeOfDay } from '../types/science';
import { audioEngine } from '../audio/audioEngine';
import {
  DEFAULT_SAVE,
  SaveTransactionResult,
  STORAGE_KEY,
  SYNC_CHANNEL_NAME,
  readSaveFromStorage,
  transactSave,
  txCompleteCoreModule,
  txCompleteModule,
  txCompleteSynthesis,
  txCycleTimeOfDay,
  txDiscoverLandmark,
  txResetProgress,
  txSetActiveDistrict,
  txStartGame,
  txToggleEducatorUnlock,
  txToggleMuted,
} from './savePersistence';

function loadInitialSave(): GameSaveState {
  if (typeof window === 'undefined') return { ...DEFAULT_SAVE, rewardLedger: {} };
  return readSaveFromStorage(window.localStorage);
}

export function getScientistRank(xp: number): string {
  if (xp >= 7000) return 'Grand Veridia Laureate';
  if (xp >= 5000) return 'Principal Synapse Architect';
  if (xp >= 3200) return 'Senior Systems Researcher';
  if (xp >= 1800) return 'Cross-Disciplinary Fellow';
  if (xp >= 700) return 'Field Investigator';
  return 'Apprentice Explorer';
}

export function useGameStore() {
  const [save, setSave] = useState<GameSaveState>(loadInitialSave);
  const saveRef = useRef<GameSaveState>(save);
  saveRef.current = save;

  // Keep Web Audio mute flag synchronized with current state without writing localStorage
  useEffect(() => {
    audioEngine.setMuted(save.muted);
  }, [save.muted]);

  // Listen for cross-tab localStorage changes and tab focus so tabs stay synchronized
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncFromDisk = () => {
      const disk = readSaveFromStorage(window.localStorage);
      saveRef.current = disk;
      setSave(disk);
    };

    const onStorage = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY || e.key === null) {
        syncFromDisk();
      }
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', syncFromDisk);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.onmessage = () => syncFromDisk();
      } catch {
        channel = null;
      }
    }

    return () => {
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', syncFromDisk);
      channel?.close();
    };
  }, []);

  const broadcastUpdate = useCallback(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      const ch = new BroadcastChannel(SYNC_CHANNEL_NAME);
      ch.postMessage({ ts: Date.now() });
      ch.close();
    } catch {
      // Ignore BroadcastChannel errors
    }
  }, []);

  const runTransaction = useCallback(
    (mutator: (base: GameSaveState) => SaveTransactionResult): RewardResult => {
      if (typeof window === 'undefined') {
        const res = mutator(saveRef.current);
        saveRef.current = res.save;
        setSave(res.save);
        return { awardedXp: res.awardedXp, alreadyCompleted: res.alreadyCompleted };
      }
      const res = transactSave(window.localStorage, saveRef.current, mutator);
      saveRef.current = res.save;
      setSave(res.save);
      broadcastUpdate();
      return { awardedXp: res.awardedXp, alreadyCompleted: res.alreadyCompleted };
    },
    [broadcastUpdate]
  );

  const startGame = useCallback(() => {
    audioEngine.startAmbient();
    audioEngine.playTargetLocked();
    runTransaction(txStartGame);
  }, [runTransaction]);

  const completeModule = useCallback(
    (moduleId: string, bonusMultiplier = 1): RewardResult => {
      return runTransaction((base) => txCompleteModule(base, moduleId, bonusMultiplier));
    },
    [runTransaction]
  );

  const completeCoreModule = useCallback(
    (moduleId: string, bonusMultiplier = 1): RewardResult => {
      return runTransaction((base) => txCompleteCoreModule(base, moduleId, bonusMultiplier));
    },
    [runTransaction]
  );

  const completeSynthesis = useCallback(
    (synthesisId: string): RewardResult => {
      return runTransaction((base) => txCompleteSynthesis(base, synthesisId));
    },
    [runTransaction]
  );

  const discoverLandmark = useCallback(
    (landmarkId: string): RewardResult => {
      return runTransaction((base) => txDiscoverLandmark(base, landmarkId));
    },
    [runTransaction]
  );

  const setActiveDistrict = useCallback(
    (districtId: DistrictId) => {
      runTransaction((base) => txSetActiveDistrict(base, districtId));
    },
    [runTransaction]
  );

  const cycleTimeOfDay = useCallback(() => {
    runTransaction(txCycleTimeOfDay);
  }, [runTransaction]);

  const toggleMuted = useCallback(() => {
    runTransaction(txToggleMuted);
  }, [runTransaction]);

  const toggleEducatorUnlock = useCallback(() => {
    runTransaction(txToggleEducatorUnlock);
  }, [runTransaction]);

  const resetProgress = useCallback(() => {
    runTransaction((base) => txResetProgress(base.resetEpoch ?? 0));
  }, [runTransaction]);

  return {
    save,
    startGame,
    completeModule,
    completeCoreModule,
    completeSynthesis,
    discoverLandmark,
    setActiveDistrict,
    cycleTimeOfDay,
    toggleMuted,
    toggleEducatorUnlock,
    resetProgress,
  };
}
export type { TimeOfDay };
