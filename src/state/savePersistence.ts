import { DistrictId, GameSaveState, RewardResult, TimeOfDay } from '../types/science';

export const STORAGE_KEY = 'synapse_veridia_save_v1';
export const SYNC_CHANNEL_NAME = 'synapse_veridia_save_sync_v1';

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
    // Upgrade legacy v1 save cleanly while preserving all earned XP (including bonuses)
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
    const legacyXp = typeof parsed.xp === 'number' && Number.isFinite(parsed.xp) ? Math.max(0, Math.round(parsed.xp)) : baseSum;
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
 * Merges an external/disk snapshot with an in-memory snapshot.
 * - Higher resetEpoch always wins (preserves explicit intentional resets).
 * - Under matching epochs, preferences come from `disk` (preserving latest other-tab prefs),
 *   progress arrays take a set union, and `rewardLedger` takes `disk` precedence per reward key
 *   so independent and near-simultaneous writes preserve all distinct rewards without double-crediting.
 */
export function mergeWithDiskSave(disk: GameSaveState, mem: GameSaveState): GameSaveState {
  const diskEpoch = disk.resetEpoch ?? 0;
  const memEpoch = mem.resetEpoch ?? 0;
  if (diskEpoch > memEpoch) return normalizeSave(disk);
  if (memEpoch > diskEpoch) return normalizeSave(mem);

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
    activeDistrict: disk.activeDistrict,
    timeOfDay: disk.timeOfDay,
    educatorUnlockAll: disk.educatorUnlockAll,
    muted: disk.muted,
    hasStarted: disk.hasStarted || mem.hasStarted,
    rewardLedger: mergedLedger,
    resetEpoch: diskEpoch,
    xp: sumRewardLedger(mergedLedger),
  };
}

export function readSaveFromStorage(storage: Pick<Storage, 'getItem'>): GameSaveState {
  try {
    const raw = storage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_SAVE, rewardLedger: {} };
    return normalizeSave(JSON.parse(raw));
  } catch {
    return { ...DEFAULT_SAVE, rewardLedger: {} };
  }
}

export function writeSaveToStorage(storage: Pick<Storage, 'setItem'>, state: GameSaveState): void {
  try {
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Performs an atomic read-merge-mutate-write against `storage` so preference writes
 * never clobber progress written by another tab and concurrent completions merge cleanly.
 */
export function transactSave(
  storage: Pick<Storage, 'getItem' | 'setItem'>,
  memSnapshot: GameSaveState,
  mutator: (base: GameSaveState) => SaveTransactionResult
): SaveTransactionResult {
  const rawDisk = storage.getItem(STORAGE_KEY);
  const base = rawDisk ? mergeWithDiskSave(readSaveFromStorage(storage), memSnapshot) : normalizeSave(memSnapshot);
  const res = mutator(base);
  const finalSave = normalizeSave(res.save);
  writeSaveToStorage(storage, finalSave);
  return {
    save: finalSave,
    awardedXp: res.awardedXp,
    alreadyCompleted: res.alreadyCompleted,
  };
}

export function txStartGame(base: GameSaveState): SaveTransactionResult {
  return {
    save: { ...base, hasStarted: true },
    awardedXp: 0,
    alreadyCompleted: false,
  };
}

export function txCompleteModule(
  base: GameSaveState,
  moduleId: string,
  bonusMultiplier = 1
): SaveTransactionResult {
  if (base.completedModules.includes(moduleId)) {
    return { save: base, awardedXp: 0, alreadyCompleted: true };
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
    return { save: base, awardedXp: 0, alreadyCompleted: true };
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
  };
}

export function txCompleteSynthesis(base: GameSaveState, synthesisId: string): SaveTransactionResult {
  if (base.completedSyntheses.includes(synthesisId)) {
    return { save: base, awardedXp: 0, alreadyCompleted: true };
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
  };
}

export function txDiscoverLandmark(base: GameSaveState, landmarkId: string): SaveTransactionResult {
  if (base.discoveredLandmarks.includes(landmarkId)) {
    return { save: base, awardedXp: 0, alreadyCompleted: true };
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
  };
}

export function txSetActiveDistrict(base: GameSaveState, districtId: DistrictId): SaveTransactionResult {
  return {
    save: base.activeDistrict === districtId ? base : { ...base, activeDistrict: districtId },
    awardedXp: 0,
    alreadyCompleted: false,
  };
}

export function txCycleTimeOfDay(base: GameSaveState): SaveTransactionResult {
  const order: TimeOfDay[] = ['day', 'sunset', 'night'];
  const next = order[(order.indexOf(base.timeOfDay) + 1) % order.length];
  return {
    save: { ...base, timeOfDay: next },
    awardedXp: 0,
    alreadyCompleted: false,
  };
}

export function txToggleMuted(base: GameSaveState): SaveTransactionResult {
  return {
    save: { ...base, muted: !base.muted },
    awardedXp: 0,
    alreadyCompleted: false,
  };
}

export function txToggleEducatorUnlock(base: GameSaveState): SaveTransactionResult {
  return {
    save: { ...base, educatorUnlockAll: !base.educatorUnlockAll },
    awardedXp: 0,
    alreadyCompleted: false,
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
  };
}
