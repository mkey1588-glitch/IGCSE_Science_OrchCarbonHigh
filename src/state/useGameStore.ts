import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DistrictId, GameSaveState, RewardResult, TimeOfDay } from '../types/science';
import { audioEngine } from '../audio/audioEngine';
import {
  DEFAULT_SAVE,
  SaveTransactionResult,
  STORAGE_KEY_V2,
  SYNC_CHANNEL_NAME,
  mergeWithDiskSave,
  readSaveFromStorage,
  transactSave,
  txCompleteCoreModule,
  txCompleteModule,
  txCompleteSynthesis,
  txCycleTimeOfDay,
  txDiscoverLandmark,
  txResetProgress,
  txStartGame,
  txToggleEducatorUnlock,
  txToggleMuted,
  writeSaveToStorage,
} from './savePersistence';

const TAB_DISTRICT_KEY = 'synapse_tab_district_v2';
const VALID_DISTRICTS: DistrictId[] = ['kitchen', 'conservatory', 'clinic', 'foundry', 'grid', 'observatory'];

function loadInitialStore(): { save: GameSaveState; tabDistrict: DistrictId; storageWarning: string | null } {
  if (typeof window === 'undefined') {
    return { save: { ...DEFAULT_SAVE, rewardLedger: {} }, tabDistrict: 'kitchen', storageWarning: null };
  }
  const initial = readSaveFromStorage(window.localStorage);
  let tabDistrict: DistrictId = initial.save.activeDistrict;
  try {
    const rawTab = window.sessionStorage.getItem(TAB_DISTRICT_KEY);
    if (rawTab && VALID_DISTRICTS.includes(rawTab as DistrictId)) {
      tabDistrict = rawTab as DistrictId;
    } else {
      window.sessionStorage.setItem(TAB_DISTRICT_KEY, tabDistrict);
    }
  } catch {
    // Ignore sessionStorage errors
  }
  const warning = initial.persisted
    ? null
    : `Progress could not be durably saved to browser storage (${initial.storageError ?? 'storage error'}).`;
  return {
    save: { ...initial.save, activeDistrict: tabDistrict },
    tabDistrict,
    storageWarning: warning,
  };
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
  const initial = useMemo(loadInitialStore, []);
  const [persistedSave, setPersistedSave] = useState<GameSaveState>(initial.save);
  const [tabDistrict, setTabDistrict] = useState<DistrictId>(initial.tabDistrict);
  const [storageWarning, setStorageWarning] = useState<string | null>(initial.storageWarning);

  const save: GameSaveState = useMemo(
    () => ({ ...persistedSave, activeDistrict: tabDistrict }),
    [persistedSave, tabDistrict]
  );

  const saveRef = useRef<GameSaveState>(save);
  saveRef.current = save;
  const tabDistrictRef = useRef<DistrictId>(tabDistrict);
  tabDistrictRef.current = tabDistrict;

  // Keep Web Audio mute flag synchronized with current state without writing localStorage
  useEffect(() => {
    audioEngine.setMuted(save.muted);
  }, [save.muted]);

  // Listen for cross-tab v2 localStorage changes ONLY (ignoring legacy v1 writes from old tabs)
  useEffect(() => {
    if (typeof window === 'undefined') return;

    const syncFromDisk = () => {
      const { save: disk, persisted, storageError } = readSaveFromStorage(window.localStorage);
      const localDistrict = tabDistrictRef.current;
      const merged = { ...mergeWithDiskSave(disk, saveRef.current), activeDistrict: localDistrict };
      saveRef.current = merged;
      setPersistedSave(merged);
      if (!persisted && storageError) {
        setStorageWarning(`Progress could not be durably saved (${storageError}).`);
      }
    };

    const onStorage = (e: StorageEvent) => {
      // Strictly ignore legacy STORAGE_KEY v1 updates from still-open 364b062 tabs
      if (e.key === STORAGE_KEY_V2 || e.key === null) {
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
        setPersistedSave(res.save);
        return {
          awardedXp: res.awardedXp,
          alreadyCompleted: res.alreadyCompleted,
          persisted: true,
        };
      }
      const res = transactSave(window.localStorage, saveRef.current, mutator);
      const withTabDistrict = { ...res.save, activeDistrict: tabDistrictRef.current };
      saveRef.current = withTabDistrict;
      setPersistedSave(withTabDistrict);

      if (res.persisted) {
        setStorageWarning(null);
        broadcastUpdate();
      } else {
        setStorageWarning(
          `Progress was updated in this tab only — durable save failed (${res.storageError ?? 'storage unavailable'}). Free storage space or click Retry Save.`
        );
      }

      return {
        awardedXp: res.awardedXp,
        alreadyCompleted: res.alreadyCompleted,
        persisted: res.persisted,
        storageError: res.storageError,
      };
    },
    [broadcastUpdate]
  );

  const retryPersistSave = useCallback((): boolean => {
    if (typeof window === 'undefined') return true;
    const res = writeSaveToStorage(window.localStorage, saveRef.current);
    if (res.persisted) {
      setStorageWarning(null);
      broadcastUpdate();
    } else {
      setStorageWarning(
        `Retry save failed (${res.storageError ?? 'storage unavailable'}). Progress remains in memory for this tab only.`
      );
    }
    return res.persisted;
  }, [broadcastUpdate]);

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

  // Harbor location (avatar, HUD district, and scanner target) is strictly tab-local via sessionStorage
  const setActiveDistrict = useCallback((districtId: DistrictId) => {
    if (tabDistrictRef.current === districtId) return;
    tabDistrictRef.current = districtId;
    setTabDistrict(districtId);
    saveRef.current = { ...saveRef.current, activeDistrict: districtId };
    if (typeof window !== 'undefined') {
      try {
        window.sessionStorage.setItem(TAB_DISTRICT_KEY, districtId);
      } catch {
        // Ignore sessionStorage errors
      }
    }
  }, []);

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
    storageWarning,
    retryPersistSave,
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
