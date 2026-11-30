import { DistrictId, GameSaveState, RewardResult, TimeOfDay } from '../types/science';

export const LEGACY_STORAGE_KEY_V1 = 'synapse_veridia_save_v1';
export const STORAGE_KEY_V2 = 'synapse_veridia_save_v2';
export const STORAGE_KEY = STORAGE_KEY_V2;
export const SYNC_CHANNEL_NAME = 'synapse_veridia_save_sync_v2';

export const DEFAULT_SAVE: GameSaveState = {
  completedModules: [],
  coreCompletedModules: [],
  completedSyntheses: [],
  discoveredLandmarks: [],
  activeDistrict: 'kitchen',
  timeOfDay: 'day',
  educatorUnlockAll: false,
  muted: false,
  xp: 0,
  hasStarted: false,
  rewardLedger: {},
  resetEpoch: 0,
};

export interface SaveTransactionResult extends RewardResult {
  save: GameSaveState;
}

export interface StorageWriteOutcome {
  persisted: boolean;
  storageError?: string;
}

function dedupeIds(list: unknown): string[] {
  if (!Array.isArray(list)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of list) {
    if (typeof item === 'string' && item.length > 0 && !seen.has(item)) {
      seen.add(item);
      out.push(item);
    }
  }
  return out;
}

function sanitizeLedger(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(raw as Record<string, unknown>)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 0) {
      out[k] = Math.round(v);
    }
  }
  return out;
}

export function sumRewardLedger(ledger: Record<string, number>): number {
  let total = 0;
  for (const val of Object.values(ledger)) {
    if (typeof val === 'number' && Number.isFinite(val) && val >= 0) {
      total += val;
    }
  }
  return Math.max(0, Math.round(total));
}

function normalizeDistrict(d: unknown): DistrictId {
  const valid: DistrictId[] = ['kitchen', 'conservatory', 'clinic', 'foundry', 'grid', 'observatory'];
  return typeof d === 'string' && valid.includes(d as DistrictId) ? (d as DistrictId) : 'kitchen';
}

function normalizeTimeOfDay(t: unknown): TimeOfDay {
  return t === 'day' || t === 'sunset' || t === 'night' ? t : 'day';
}

/**
 * Normalizes v1 or v2 saved state payloads and upgrades v1 records into the
 * atomic rewardLedger representation without losing IDs, discoveries, XP, or prefs.
 */
export function normalizeSave(raw: unknown): GameSaveState {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SAVE, rewardLedger: {} };
  }
  const parsed = raw as Partial<GameSaveState>;
  const completedModules = dedupeIds(parsed.completedModules);
  const completedSet = new Set(completedModules);
  const coreCompletedModules = dedupeIds(parsed.coreCompletedModules).filter((id) => !completedSet.has(id));
  const completedSyntheses = dedupeIds(parsed.completedSyntheses);
  const discoveredLandmarks = dedupeIds(parsed.discoveredLandmarks);

  let rewardLedger: Record<string, number>;
  if (parsed.rewardLedger && typeof parsed.rewardLedger === 'object') {
    rewardLedger = sanitizeLedger(parsed.rewardLedger);
  } else {
    rewardLedger = {};
    for (const id of completedModules) {
      rewardLedger[`module:${id}`] = 120;
    }
    for (const id of coreCompletedModules) {
      rewardLedger[`module-core:${id}`] = 80;
    }
    for (const id of completedSyntheses) {
      rewardLedger[`synthesis:${id}`] = 300;
    }
    for (const id of discoveredLandmarks) {
      rewardLedger[`landmark:${id}`] = 40;
    }
    const baseSum = sumRewardLedger(rewardLedger);
    const legacyXp =
      typeof parsed.xp === 'number' && Number.isFinite(parsed.xp)
        ? Math.max(0, Math.round(parsed.xp))
        : baseSum;
    if (legacyXp > baseSum) {
      rewardLedger['legacy:v1_bonus'] = legacyXp - baseSum;
    }
  }

  const xp = sumRewardLedger(rewardLedger);
  return {
    completedModules,
    coreCompletedModules,
    completedSyntheses,
    discoveredLandmarks,
    activeDistrict: normalizeDistrict(parsed.activeDistrict),
    timeOfDay: normalizeTimeOfDay(parsed.timeOfDay),
    educatorUnlockAll: Boolean(parsed.educatorUnlockAll),
    muted: Boolean(parsed.muted),
    xp,
    hasStarted: Boolean(parsed.hasStarted),
    rewardLedger,
    resetEpoch: typeof parsed.resetEpoch === 'number' && Number.isFinite(parsed.resetEpoch) ? parsed.resetEpoch : 0,
  };
}

/**
 * Merges an external/disk v2 snapshot with an in-memory snapshot.
 * - Higher resetEpoch always wins (preserves explicit intentional resets).
 * - Harbor location (`activeDistrict`) remains local to each tab (`mem.activeDistrict`).
 * - Global prefs (`muted`, `timeOfDay`, `educatorUnlockAll`) come from `disk`.
 * - Monotonic progress arrays take a set union; `rewardLedger` takes `disk` precedence
 *   on colliding keys so distinct concurrent rewards survive and duplicate attempts pay once.
 */
export function mergeWithDiskSave(disk: GameSaveState, mem: GameSaveState): GameSaveState {
  const diskEpoch = disk.resetEpoch ?? 0;
  const memEpoch = mem.resetEpoch ?? 0;
  if (diskEpoch > memEpoch) {
    return { ...normalizeSave(disk), activeDistrict: normalizeDistrict(mem.activeDistrict) };
  }
  if (memEpoch > diskEpoch) {
    return normalizeSave(mem);
  }

  const completedModules = dedupeIds([...disk.completedModules, ...mem.completedModules]);
  const completedSet = new Set(completedModules);
  const coreCompletedModules = dedupeIds([
    ...(disk.coreCompletedModules ?? []),
    ...(mem.coreCompletedModules ?? []),
  ]).filter((id) => !completedSet.has(id));
  const completedSyntheses = dedupeIds([...disk.completedSyntheses, ...mem.completedSyntheses]);
  const discoveredLandmarks = dedupeIds([...disk.discoveredLandmarks, ...mem.discoveredLandmarks]);

  const diskLedger = disk.rewardLedger ?? {};
  const memLedger = mem.rewardLedger ?? {};
  const mergedLedger: Record<string, number> = {
    ...memLedger,
    ...diskLedger,
  };

  return {
    completedModules,
    coreCompletedModules,
    completedSyntheses,
    discoveredLandmarks,
    activeDistrict: normalizeDistrict(mem.activeDistrict),
    timeOfDay: disk.timeOfDay,
    educatorUnlockAll: disk.educatorUnlockAll,
    muted: disk.muted,
    hasStarted: disk.hasStarted || mem.hasStarted,
    rewardLedger: mergedLedger,
    resetEpoch: diskEpoch,
    xp: sumRewardLedger(mergedLedger),
  };
}

/**
 * Authoritative Upgrade & Isolation Rule:
 * - If `STORAGE_KEY_V2` (`synapse_veridia_save_v2`) exists, ONLY `v2` is authoritative;
 *   any writes to `LEGACY_STORAGE_KEY_V1` (`synapse_veridia_save_v1`) from still-open
 *   legacy tabs are ignored cleanly so they can never overwrite confirmed `v2` state.
 * - If `STORAGE_KEY_V2` does not yet exist and `LEGACY_STORAGE_KEY_V1` is present, `v1` is
 *   migrated once (preserving all completions, discoveries, XP, and preferences) and
 *   persisted under `STORAGE_KEY_V2`.
 */
export function readSaveFromStorage(
  storage: Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem'>>
): { save: GameSaveState; persisted: boolean; storageError?: string } {
  try {
    const rawV2 = storage.getItem(STORAGE_KEY_V2);
    if (rawV2) {
      return { save: normalizeSave(JSON.parse(rawV2)), persisted: true };
    }
    const rawV1 = storage.getItem(LEGACY_STORAGE_KEY_V1);
    if (rawV1) {
      const migrated = normalizeSave(JSON.parse(rawV1));
      if (storage.setItem) {
        const writeOutcome = writeSaveToStorage(storage as Pick<Storage, 'getItem' | 'setItem'>, migrated);
        return { save: migrated, ...writeOutcome };
      }
      return { save: migrated, persisted: true };
    }
    return { save: { ...DEFAULT_SAVE, rewardLedger: {} }, persisted: true };
  } catch (err) {
    return {
      save: { ...DEFAULT_SAVE, rewardLedger: {} },
      persisted: false,
      storageError: err instanceof Error ? err.message : 'Unable to read saved progress',
    };
  }
}

export function writeSaveToStorage(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  state: GameSaveState
): StorageWriteOutcome {
  try {
    const serialized = JSON.stringify(state);
    storage.setItem(STORAGE_KEY_V2, serialized);
    const readBack = storage.getItem(STORAGE_KEY_V2);
    if (readBack !== serialized) {
      return {
        persisted: false,
        storageError: 'Storage verification mismatch after write',
      };
    }
    return { persisted: true };
  } catch (err) {
    return {
      persisted: false,
      storageError: err instanceof Error ? err.message : 'Browser storage write failed',
    };
  }
}

/**
 * Performs an atomic read-merge-mutate-write against `STORAGE_KEY_V2`.
 * Always returns `persisted` and any `storageError` so UI can surface durable-save failures.
 */
export function transactSave(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  memSnapshot: GameSaveState,
  mutator: (base: GameSaveState) => SaveTransactionResult
): SaveTransactionResult {
  const { save: diskSave, persisted: diskReadOk, storageError: readError } = readSaveFromStorage(storage);
  const hasDiskData = Boolean(storage.getItem(STORAGE_KEY_V2));
  const base = hasDiskData ? mergeWithDiskSave(diskSave, memSnapshot) : normalizeSave(memSnapshot);
  const res = mutator(base);
  const finalSave = normalizeSave(res.save);
  const writeOutcome = writeSaveToStorage(storage, finalSave);
  return {
    save: finalSave,
    awardedXp: res.awardedXp,
    alreadyCompleted: res.alreadyCompleted,
    persisted: diskReadOk && writeOutcome.persisted,
    storageError: writeOutcome.storageError ?? readError,
  };
}

export function txStartGame(base: GameSaveState): SaveTransactionResult {
  return {
    save: { ...base, hasStarted: true },
    awardedXp: 0,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txCompleteModule(
  base: GameSaveState,
  moduleId: string,
  bonusMultiplier = 1
): SaveTransactionResult {
  if (base.completedModules.includes(moduleId)) {
    return { save: base, awardedXp: 0, alreadyCompleted: true, persisted: true };
  }
  const ledger = { ...(base.rewardLedger ?? {}) };
  const targetXp = Math.max(0, Math.round(120 * bonusMultiplier));
  const corePriorKey = `module-core:${moduleId}`;
  const fullKey = `module:${moduleId}`;
  let gained = 0;

  if (ledger[corePriorKey] !== undefined) {
    gained = Math.max(0, targetXp - ledger[corePriorKey]);
    ledger[`module-supplement:${moduleId}`] = gained;
  } else {
    gained = targetXp;
    ledger[fullKey] = gained;
  }

  return {
    save: {
      ...base,
      completedModules: [...base.completedModules, moduleId],
      coreCompletedModules: (base.coreCompletedModules ?? []).filter((id) => id !== moduleId),
      rewardLedger: ledger,
      xp: sumRewardLedger(ledger),
    },
    awardedXp: gained,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txCompleteCoreModule(
  base: GameSaveState,
  moduleId: string,
  bonusMultiplier = 1
): SaveTransactionResult {
  const alreadyCore = (base.coreCompletedModules ?? []).includes(moduleId);
  const alreadyFull = base.completedModules.includes(moduleId);
  if (alreadyCore || alreadyFull) {
    return { save: base, awardedXp: 0, alreadyCompleted: true, persisted: true };
  }
  const ledger = { ...(base.rewardLedger ?? {}) };
  const coreXp = Math.max(0, Math.round(80 * bonusMultiplier));
  ledger[`module-core:${moduleId}`] = coreXp;
  return {
    save: {
      ...base,
      coreCompletedModules: [...(base.coreCompletedModules ?? []), moduleId],
      rewardLedger: ledger,
      xp: sumRewardLedger(ledger),
    },
    awardedXp: coreXp,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txCompleteSynthesis(base: GameSaveState, synthesisId: string): SaveTransactionResult {
  if (base.completedSyntheses.includes(synthesisId)) {
    return { save: base, awardedXp: 0, alreadyCompleted: true, persisted: true };
  }
  const ledger = { ...(base.rewardLedger ?? {}), [`synthesis:${synthesisId}`]: 300 };
  return {
    save: {
      ...base,
      completedSyntheses: [...base.completedSyntheses, synthesisId],
      rewardLedger: ledger,
      xp: sumRewardLedger(ledger),
    },
    awardedXp: 300,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txDiscoverLandmark(base: GameSaveState, landmarkId: string): SaveTransactionResult {
  if (base.discoveredLandmarks.includes(landmarkId)) {
    return { save: base, awardedXp: 0, alreadyCompleted: true, persisted: true };
  }
  const ledger = { ...(base.rewardLedger ?? {}), [`landmark:${landmarkId}`]: 40 };
  return {
    save: {
      ...base,
      discoveredLandmarks: [...base.discoveredLandmarks, landmarkId],
      rewardLedger: ledger,
      xp: sumRewardLedger(ledger),
    },
    awardedXp: 40,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txSetActiveDistrict(base: GameSaveState, districtId: DistrictId): SaveTransactionResult {
  return {
    save: base.activeDistrict === districtId ? base : { ...base, activeDistrict: districtId },
    awardedXp: 0,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txCycleTimeOfDay(base: GameSaveState): SaveTransactionResult {
  const order: TimeOfDay[] = ['day', 'sunset', 'night'];
  const next = order[(order.indexOf(base.timeOfDay) + 1) % order.length];
  return {
    save: { ...base, timeOfDay: next },
    awardedXp: 0,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txToggleMuted(base: GameSaveState): SaveTransactionResult {
  return {
    save: { ...base, muted: !base.muted },
    awardedXp: 0,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txToggleEducatorUnlock(base: GameSaveState): SaveTransactionResult {
  return {
    save: { ...base, educatorUnlockAll: !base.educatorUnlockAll },
    awardedXp: 0,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txResetProgress(prevEpoch = 0): SaveTransactionResult {
  const nextEpoch = Math.max(Date.now(), prevEpoch + 1);
  return {
    save: {
      ...DEFAULT_SAVE,
      hasStarted: true,
      rewardLedger: {},
      resetEpoch: nextEpoch,
    },
    awardedXp: 0,
    alreadyCompleted: false,
    persisted: true,
  };
}
