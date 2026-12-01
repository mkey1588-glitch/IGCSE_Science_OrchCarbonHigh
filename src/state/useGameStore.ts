import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  DistrictId,
  GameSaveState,
  RewardResult,
  SynC3AcceptedSubmission,
  SynC3EvidenceDraft,
  TimeOfDay,
} from '../types/science';
import { audioEngine } from '../audio/audioEngine';
import {
  DEFAULT_SAVE,
  QueuedSaveOp,
  SaveTransactionResult,
  STORAGE_KEY_V2,
  SYNC_CHANNEL_NAME,
  commitSaveTransaction,
  mergeWithDiskSave,
  readSaveFromStorage,
  syncAuthoritativeSave,
  txCompleteCoreModule,
  txCompleteModule,
  txCompleteSynthesis,
  txCycleTimeOfDay,
  txDiscoverLandmark,
  txResetProgress,
  txSaveCrisisDraft,
  txSubmitCrisisEvidence,
  txStartGame,
  txToggleEducatorUnlock,
  txToggleMuted,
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
  const nextOpIdRef = useRef<number>(0);
  const pendingOpsRef = useRef<QueuedSaveOp[]>([]);
  const committedResultsRef = useRef<Map<number, SaveTransactionResult>>(new Map());

  // Keep Web Audio mute flag synchronized with current state without writing localStorage
  useEffect(() => {
    audioEngine.setMuted(save.muted);
  }, [save.muted]);

  // Listen for cross-tab v2 localStorage / IndexedDB commits (ignoring legacy v1 writes from old tabs)
  useEffect(() => {
    if (typeof window === 'undefined') return;
    let active = true;

    const syncFromDisk = async () => {
      const { save: disk, persisted, storageError } = await syncAuthoritativeSave(window.localStorage);
      if (!active) return;
      const localDistrict = tabDistrictRef.current;
      const merged = { ...mergeWithDiskSave(disk, saveRef.current), activeDistrict: localDistrict };
      saveRef.current = merged;
      setPersistedSave(merged);
      if (!persisted && storageError) {
        setStorageWarning(`Progress could not be durably saved (${storageError}).`);
      }
    };

    void syncFromDisk();

    const onStorage = (e: StorageEvent) => {
      // Strictly ignore legacy STORAGE_KEY v1 updates from still-open 364b062 tabs
      if (e.key === STORAGE_KEY_V2 || e.key === null) {
        void syncFromDisk();
      }
    };
    const onFocus = () => {
      void syncFromDisk();
    };

    window.addEventListener('storage', onStorage);
    window.addEventListener('focus', onFocus);

    let channel: BroadcastChannel | null = null;
    if (typeof BroadcastChannel !== 'undefined') {
      try {
        channel = new BroadcastChannel(SYNC_CHANNEL_NAME);
        channel.onmessage = () => {
          void syncFromDisk();
        };
      } catch {
        channel = null;
      }
    }

    return () => {
      active = false;
      window.removeEventListener('storage', onStorage);
      window.removeEventListener('focus', onFocus);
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
    async (mutator: (base: GameSaveState) => SaveTransactionResult): Promise<RewardResult> => {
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

      const opId = ++nextOpIdRef.current;
      pendingOpsRef.current = [...pendingOpsRef.current, { opId, mutator }];

      const res = await commitSaveTransaction({
        storage: window.localStorage,
        queuedOpsRef: pendingOpsRef,
        committedResults: committedResultsRef.current,
        targetOpId: opId,
      });
      const withTabDistrict = { ...res.save, activeDistrict: tabDistrictRef.current };
      saveRef.current = withTabDistrict;
      setPersistedSave(withTabDistrict);

      if (res.persisted) {
        const remainingCount = pendingOpsRef.current.length;
        if (remainingCount === 0) {
          setStorageWarning(null);
        } else {
          setStorageWarning(
            `Progress partially saved; ${remainingCount} unsaved change(s) still queued — click Retry Save if needed.`
          );
        }
        if (!res.staleDraftConflict && !res.educatorPreview) {
          broadcastUpdate();
        }
        return {
          awardedXp: res.awardedXp,
          alreadyCompleted: res.alreadyCompleted,
          educatorPreview: res.educatorPreview,
          staleDraftConflict: res.staleDraftConflict,
          latestDraft: res.latestDraft,
          savedDraft: res.savedDraft,
          persisted: true,
        };
      }

      const pendingCount = pendingOpsRef.current.length;
      setStorageWarning(
        `Progress could not be durably saved (${res.storageError ?? 'storage unavailable'}). ${pendingCount} unsaved change(s) queued — free storage space or click Retry Save.`
      );
      return {
        awardedXp: 0,
        alreadyCompleted: false,
        educatorPreview: res.educatorPreview,
        persisted: false,
        storageError: res.storageError,
      };
    },
    [broadcastUpdate]
  );

  const retryPersistSave = useCallback(async (): Promise<boolean> => {
    if (typeof window === 'undefined') return true;
    const maxOpIdAtRetryStart =
      pendingOpsRef.current.length > 0
        ? pendingOpsRef.current[pendingOpsRef.current.length - 1].opId
        : 0;

    const res = await commitSaveTransaction({
      storage: window.localStorage,
      queuedOpsRef: pendingOpsRef,
      committedResults: committedResultsRef.current,
      targetOpId: maxOpIdAtRetryStart,
      verifyDiskWhenEmpty: maxOpIdAtRetryStart === 0,
    });
    const withTabDistrict = { ...res.save, activeDistrict: tabDistrictRef.current };
    saveRef.current = withTabDistrict;
    setPersistedSave(withTabDistrict);

    if (res.persisted) {
      const remainingCount = pendingOpsRef.current.length;
      if (remainingCount === 0) {
        setStorageWarning(null);
      } else {
        setStorageWarning(
          `Previous changes saved; ${remainingCount} newer unsaved change(s) queued — waiting or click Retry Save if storage fails.`
        );
      }
      broadcastUpdate();
      return true;
    }

    setStorageWarning(
      `Retry save failed (${res.storageError ?? 'storage unavailable'}). ${pendingOpsRef.current.length} unsaved change(s) still queued — click Retry Save once storage recovers.`
    );
    return false;
  }, [broadcastUpdate]);

  const startGame = useCallback(() => {
    audioEngine.startAmbient();
    audioEngine.playTargetLocked();
    void runTransaction(txStartGame);
  }, [runTransaction]);

  const completeModule = useCallback(
    async (moduleId: string, bonusMultiplier = 1): Promise<RewardResult> => {
      return runTransaction((base) => txCompleteModule(base, moduleId, bonusMultiplier));
    },
    [runTransaction]
  );

  const completeCoreModule = useCallback(
    async (moduleId: string, bonusMultiplier = 1): Promise<RewardResult> => {
      return runTransaction((base) => txCompleteCoreModule(base, moduleId, bonusMultiplier));
    },
    [runTransaction]
  );

  const completeSynthesis = useCallback(
    async (synthesisId: string): Promise<RewardResult> => {
      return runTransaction((base) =>
        txCompleteSynthesis(base, synthesisId, { isEducatorMode: saveRef.current.educatorUnlockAll })
      );
    },
    [runTransaction]
  );

  const saveCrisisDraft = useCallback(
    async (crisisId: string, draft: SynC3EvidenceDraft): Promise<RewardResult> => {
      return runTransaction((base) =>
        txSaveCrisisDraft(base, crisisId, draft, {
          isEducatorMode: saveRef.current.educatorUnlockAll,
        })
      );
    },
    [runTransaction]
  );

  const submitCrisisEvidence = useCallback(
    async (crisisId: string, submission: SynC3AcceptedSubmission): Promise<RewardResult> => {
      return runTransaction((base) =>
        txSubmitCrisisEvidence(base, crisisId, submission, {
          isEducatorMode: saveRef.current.educatorUnlockAll,
        })
      );
    },
    [runTransaction]
  );

  const discoverLandmark = useCallback(
    async (landmarkId: string): Promise<RewardResult> => {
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
    saveCrisisDraft,
    submitCrisisEvidence,
    discoverLandmark,
    setActiveDistrict,
    cycleTimeOfDay,
    toggleMuted,
    toggleEducatorUnlock,
    resetProgress,
  };
}
export type { TimeOfDay };
