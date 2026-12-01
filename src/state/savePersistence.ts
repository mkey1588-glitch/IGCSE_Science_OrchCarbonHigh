import {
  DistrictId,
  GameSaveState,
  RewardResult,
  SynC3AcceptedSubmission,
  SynC3EvidenceDraft,
  TimeOfDay,
} from '../types/science';
import { normalizeSynC3Draft } from '../simulation/synC3Model';

export const LEGACY_STORAGE_KEY_V1 = 'synapse_veridia_save_v1';
export const STORAGE_KEY_V2 = 'synapse_veridia_save_v2';
export const STORAGE_KEY = STORAGE_KEY_V2;
export const SYNC_CHANNEL_NAME = 'synapse_veridia_save_sync_v2';
export const SAVE_LOCK_NAME = 'synapse_veridia_save_lock_v2';
const IDB_NAME = 'synapse_veridia_commit_db_v2';
const IDB_STORE = 'commits';
const IDB_KEY = 'latest';
const PAGE_BOOT_TIME_MS = Date.now();

function generateLineageId(): string {
  return `lin_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
}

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
  commitSeq: 0,
  crisisEvidenceDrafts: {},
  acceptedCrisisEvidence: {},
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
  const crisisEvidenceDrafts: Record<string, SynC3EvidenceDraft> = {};
  if (parsed.crisisEvidenceDrafts && typeof parsed.crisisEvidenceDrafts === 'object') {
    for (const [k, v] of Object.entries(parsed.crisisEvidenceDrafts)) {
      crisisEvidenceDrafts[k] = normalizeSynC3Draft(v);
    }
  }
  const acceptedCrisisEvidence =
    parsed.acceptedCrisisEvidence && typeof parsed.acceptedCrisisEvidence === 'object'
      ? parsed.acceptedCrisisEvidence
      : {};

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
    commitSeq:
      typeof parsed.commitSeq === 'number' && Number.isFinite(parsed.commitSeq) && parsed.commitSeq >= 0
        ? Math.floor(parsed.commitSeq)
        : 0,
    ...(typeof parsed.lineageId === 'string' && parsed.lineageId.length > 0 ? { lineageId: parsed.lineageId } : {}),
    crisisEvidenceDrafts,
    acceptedCrisisEvidence,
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

  const commitSeq = Math.max(disk.commitSeq ?? 0, mem.commitSeq ?? 0);
  const lineageId = disk.lineageId || mem.lineageId;
  const mergedAccepted: Record<string, SynC3AcceptedSubmission> = {
    ...(mem.acceptedCrisisEvidence ?? {}),
    ...(disk.acceptedCrisisEvidence ?? {}),
  };
  const mergedDrafts: Record<string, SynC3EvidenceDraft> = {
    ...(disk.crisisEvidenceDrafts ?? {}),
  };
  for (const [k, memDraft] of Object.entries(mem.crisisEvidenceDrafts ?? {})) {
    const diskDraft = mergedDrafts[k];
    if (!diskDraft || (memDraft.draftRevision ?? 0) > (diskDraft.draftRevision ?? 0)) {
      mergedDrafts[k] = memDraft;
    }
  }
  for (const acceptedId of Object.keys(mergedAccepted)) {
    delete mergedDrafts[acceptedId];
  }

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
    commitSeq,
    ...(lineageId ? { lineageId } : {}),
    crisisEvidenceDrafts: mergedDrafts,
    acceptedCrisisEvidence: mergedAccepted,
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

interface IdbCommitRecord {
  save: GameSaveState;
  updatedAtMs: number;
}

function openCommitDb(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
      req.onblocked = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function readIdbCommittedSave(): Promise<IdbCommitRecord | null> {
  const db = await openCommitDb();
  if (!db) return null;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const store = tx.objectStore(IDB_STORE);
      const getReq = store.get(IDB_KEY);
      let result: IdbCommitRecord | null = null;
      getReq.onsuccess = () => {
        const raw = getReq.result as Partial<IdbCommitRecord> | undefined;
        if (raw && raw.save && typeof raw.updatedAtMs === 'number') {
          result = { save: normalizeSave(raw.save), updatedAtMs: raw.updatedAtMs };
        }
      };
      tx.oncomplete = () => {
        db.close();
        resolve(result);
      };
      tx.onerror = () => {
        db.close();
        resolve(null);
      };
      tx.onabort = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

async function writeIdbCommittedSave(save: GameSaveState): Promise<void> {
  const db = await openCommitDb();
  if (!db) return;
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put({ save, updatedAtMs: Date.now() } satisfies IdbCommitRecord, IDB_KEY);
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
      tx.onabort = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

let inProcessCommitQueue: Promise<unknown> = Promise.resolve();

function withCommitLock<T>(fn: () => Promise<T>): Promise<T> {
  const runLocked = async (): Promise<T> => {
    if (typeof navigator !== 'undefined' && navigator.locks && typeof navigator.locks.request === 'function') {
      return (await navigator.locks.request(SAVE_LOCK_NAME, { mode: 'exclusive' }, () => fn())) as T;
    }
    return fn();
  };
  const next = inProcessCommitQueue.then(runLocked, runLocked);
  inProcessCommitQueue = next.then(
    () => undefined,
    () => undefined
  );
  return next;
}

async function readAuthoritativeSaveInLock(
  storage: Pick<Storage, 'getItem'> & Partial<Pick<Storage, 'setItem'>>
): Promise<{ save: GameSaveState; persisted: boolean; storageError?: string; recoveredFromIdb?: boolean }> {
  const idbRec = await readIdbCommittedSave();
  let rawV2: string | null = null;
  let rawV1: string | null = null;
  try {
    rawV2 = storage.getItem(STORAGE_KEY_V2);
    rawV1 = storage.getItem(LEGACY_STORAGE_KEY_V1);
  } catch (err) {
    return {
      save: idbRec ? normalizeSave(idbRec.save) : { ...DEFAULT_SAVE, rewardLedger: {} },
      persisted: false,
      storageError: err instanceof Error ? err.message : 'Unable to read saved progress',
    };
  }

  if (rawV2 !== null) {
    try {
      const lsSave = normalizeSave(JSON.parse(rawV2));
      if (
        idbRec &&
        lsSave.lineageId &&
        idbRec.save.lineageId === lsSave.lineageId &&
        (idbRec.save.commitSeq ?? 0) > (lsSave.commitSeq ?? 0)
      ) {
        const recovered = normalizeSave(idbRec.save);
        if (storage.setItem) {
          writeSaveToStorage(storage as Pick<Storage, 'getItem' | 'setItem'>, recovered);
        }
        return { save: recovered, persisted: true, recoveredFromIdb: true };
      }
      return {
        save: lsSave.lineageId ? lsSave : { ...lsSave, lineageId: generateLineageId() },
        persisted: true,
      };
    } catch (err) {
      return {
        save: { ...DEFAULT_SAVE, rewardLedger: {} },
        persisted: false,
        storageError: err instanceof Error ? err.message : 'Unable to parse saved progress',
      };
    }
  }

  if (rawV1 === null && idbRec && idbRec.updatedAtMs >= PAGE_BOOT_TIME_MS) {
    const recovered = normalizeSave(idbRec.save);
    if (storage.setItem) {
      writeSaveToStorage(storage as Pick<Storage, 'getItem' | 'setItem'>, recovered);
    }
    return { save: recovered, persisted: true, recoveredFromIdb: true };
  }

  const migratedOrDefault = readSaveFromStorage(storage);
  const withLineage = migratedOrDefault.save.lineageId
    ? migratedOrDefault.save
    : { ...migratedOrDefault.save, lineageId: generateLineageId() };
  return {
    save: withLineage,
    persisted: migratedOrDefault.persisted,
    storageError: migratedOrDefault.storageError,
  };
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
  const finalSave = normalizeSave({
    ...res.save,
    lineageId: res.save.lineageId || base.lineageId || generateLineageId(),
    commitSeq: (base.commitSeq ?? 0) + 1,
  });
  const writeOutcome = writeSaveToStorage(storage, finalSave);
  if (!diskReadOk || !writeOutcome.persisted) {
    return {
      save: base,
      awardedXp: 0,
      alreadyCompleted: false,
      persisted: false,
      storageError: writeOutcome.storageError ?? readError,
    };
  }
  return {
    save: finalSave,
    awardedXp: res.awardedXp,
    alreadyCompleted: res.alreadyCompleted,
    educatorPreview: res.educatorPreview,
    staleDraftConflict: res.staleDraftConflict,
    latestDraft: res.latestDraft,
    savedDraft: res.savedDraft,
    persisted: diskReadOk && writeOutcome.persisted,
    storageError: writeOutcome.storageError ?? readError,
  };
}

export async function syncAuthoritativeSave(
  storage: Pick<Storage, 'getItem' | 'setItem'>
): Promise<{ save: GameSaveState; persisted: boolean; storageError?: string }> {
  return withCommitLock(() => readAuthoritativeSaveInLock(storage));
}

export interface QueuedSaveOp {
  opId: number;
  mutator: (base: GameSaveState) => SaveTransactionResult;
}

/**
 * Serializes cross-tab commits under `navigator.locks` (and an in-process queue)
 * and persists both to `localStorage` and IndexedDB before releasing the lock.
 * Initial read happens before `beforeCommit` so tests can deterministically force
 * two callers to read the same pre-commit snapshot before entering the lock.
 *
 * When `queuedOpsRef` is provided, operations are evaluated inside the lock up to
 * `targetOpId` and only actually-persisted `opId`s are acknowledged upon a verified
 * write, preserving both failed operations and any new operations queued mid-flight.
 */
export async function commitSaveTransaction(options: {
  storage: Pick<Storage, 'getItem' | 'setItem'>;
  mutators?: Array<(base: GameSaveState) => SaveTransactionResult>;
  queuedOpsRef?: { current: QueuedSaveOp[] };
  committedResults?: Map<number, SaveTransactionResult>;
  targetOpId?: number;
  verifyDiskWhenEmpty?: boolean;
  beforeCommit?: () => Promise<void> | void;
}): Promise<SaveTransactionResult> {
  // 1. Initial pre-commit read (before waiting on exclusive commit lock)
  readSaveFromStorage(options.storage);
  if (options.beforeCommit) {
    await options.beforeCommit();
  }
  const testHook = (globalThis as { __SYNAPSE_COMMIT_HOOK__?: () => Promise<void> | void })
    .__SYNAPSE_COMMIT_HOOK__;
  if (typeof testHook === 'function') {
    await testHook();
  }

  // 2. Exclusive commit boundary: re-read latest durable state, apply mutators, verify write
  return withCommitLock(async () => {
    const auth = await readAuthoritativeSaveInLock(options.storage);
    const base = auth.save;

    if (
      options.targetOpId !== undefined &&
      options.targetOpId > 0 &&
      options.committedResults?.has(options.targetOpId)
    ) {
      const cached = options.committedResults.get(options.targetOpId)!;
      return {
        ...cached,
        save: base,
        persisted: true,
      };
    }

    const batch: QueuedSaveOp[] = options.queuedOpsRef
      ? options.queuedOpsRef.current.filter(
          (entry) => options.targetOpId === undefined || entry.opId <= options.targetOpId
        )
      : (options.mutators ?? []).map((mutator, idx) => ({ opId: -(idx + 1), mutator }));

    if (batch.length === 0) {
      if (options.verifyDiskWhenEmpty) {
        if (!auth.persisted) {
          return {
            save: base,
            awardedXp: 0,
            alreadyCompleted: false,
            persisted: false,
            storageError: auth.storageError,
          };
        }
        const checkOutcome = writeSaveToStorage(options.storage, base);
        return {
          save: base,
          awardedXp: 0,
          alreadyCompleted: false,
          persisted: checkOutcome.persisted,
          storageError: checkOutcome.storageError,
        };
      }
      return {
        save: base,
        awardedXp: 0,
        alreadyCompleted: false,
        persisted: true,
      };
    }

    const lineageId = base.lineageId || generateLineageId();
    let working = base;
    let totalAwardedXp = 0;
    let hasStateMutation = false;
    const perOpResults = new Map<number, SaveTransactionResult>();
    let lastRes: SaveTransactionResult = {
      save: base,
      awardedXp: 0,
      alreadyCompleted: false,
      persisted: true,
    };

    for (const entry of batch) {
      const opRes = entry.mutator(working);
      perOpResults.set(entry.opId, opRes);
      if (opRes.staleDraftConflict || opRes.educatorPreview) {
        lastRes = opRes;
        continue;
      }
      hasStateMutation = true;
      lastRes = opRes;
      working = opRes.save;
      totalAwardedXp += opRes.awardedXp;
    }

    if (!hasStateMutation) {
      if (options.queuedOpsRef) {
        const handledIds = new Set(batch.map((entry) => entry.opId));
        options.queuedOpsRef.current = options.queuedOpsRef.current.filter(
          (entry) => !handledIds.has(entry.opId)
        );
        if (options.committedResults) {
          for (const [opId, opRes] of perOpResults.entries()) {
            options.committedResults.set(opId, {
              ...opRes,
              save: base,
              persisted: true,
            });
          }
        }
      }
      const callerRes =
        options.targetOpId !== undefined ? perOpResults.get(options.targetOpId) : undefined;
      const resolved = callerRes ?? lastRes;
      return {
        save: base,
        awardedXp: 0,
        alreadyCompleted: resolved.alreadyCompleted,
        educatorPreview: resolved.educatorPreview,
        staleDraftConflict: resolved.staleDraftConflict,
        latestDraft: resolved.latestDraft,
        persisted: true,
      };
    }

    const finalSave: GameSaveState = {
      ...normalizeSave(working),
      lineageId: working.lineageId || lineageId,
      commitSeq: (base.commitSeq ?? 0) + 1,
    };

    const writeOutcome = writeSaveToStorage(options.storage, finalSave);
    if (!writeOutcome.persisted) {
      return {
        save: base,
        awardedXp: 0,
        alreadyCompleted: false,
        persisted: false,
        storageError: writeOutcome.storageError ?? auth.storageError,
      };
    }

    await writeIdbCommittedSave(finalSave);

    if (options.queuedOpsRef) {
      const committedIds = new Set(batch.map((entry) => entry.opId));
      options.queuedOpsRef.current = options.queuedOpsRef.current.filter(
        (entry) => !committedIds.has(entry.opId)
      );
      if (options.committedResults) {
        for (const [opId, opRes] of perOpResults.entries()) {
          options.committedResults.set(opId, {
            ...opRes,
            save: finalSave,
            persisted: true,
          });
        }
        while (options.committedResults.size > 200) {
          const oldestKey = options.committedResults.keys().next().value;
          if (oldestKey === undefined) break;
          options.committedResults.delete(oldestKey);
        }
      }
    }

    const callerRes =
      options.targetOpId !== undefined ? perOpResults.get(options.targetOpId) : undefined;
    const resolved = callerRes ?? lastRes;
    return {
      save: finalSave,
      awardedXp: callerRes ? callerRes.awardedXp : totalAwardedXp,
      alreadyCompleted: resolved.alreadyCompleted,
      educatorPreview: resolved.educatorPreview,
      staleDraftConflict: resolved.staleDraftConflict,
      latestDraft: resolved.latestDraft,
      savedDraft: resolved.savedDraft,
      persisted: true,
    };
  });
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
      hasStarted: true,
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
      hasStarted: true,
      coreCompletedModules: [...(base.coreCompletedModules ?? []), moduleId],
      rewardLedger: ledger,
      xp: sumRewardLedger(ledger),
    },
    awardedXp: coreXp,
    alreadyCompleted: false,
    persisted: true,
  };
}

export function txCompleteSynthesis(
  base: GameSaveState,
  synthesisId: string,
  options?: { isEducatorMode?: boolean }
): SaveTransactionResult {
  if (options?.isEducatorMode) {
    return {
      save: base,
      awardedXp: 0,
      alreadyCompleted: base.completedSyntheses.includes(synthesisId),
      educatorPreview: true,
      persisted: true,
    };
  }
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

export function txSaveCrisisDraft(
  base: GameSaveState,
  crisisId: string,
  draft: SynC3EvidenceDraft,
  options?: { isEducatorMode?: boolean }
): SaveTransactionResult {
  if (options?.isEducatorMode) {
    return {
      save: base,
      awardedXp: 0,
      alreadyCompleted: false,
      educatorPreview: true,
      persisted: true,
    };
  }
  const prevRaw = base.crisisEvidenceDrafts?.[crisisId];
  const prev = prevRaw ? normalizeSynC3Draft(prevRaw) : null;
  const sameWriter = Boolean(prev?.writerId && draft.writerId && prev.writerId === draft.writerId);
  if (prev && !sameWriter && (prev.draftRevision ?? 0) > (draft.draftRevision ?? 0)) {
    return {
      save: base,
      awardedXp: 0,
      alreadyCompleted: false,
      staleDraftConflict: true,
      latestDraft: prev,
      persisted: true,
    };
  }

  const normalized = normalizeSynC3Draft(draft);
  const nextDraftRevision = (prev?.draftRevision ?? 0) + 1;
  const maxExistingTrialRev = Math.max(
    prev?.trialA?.revision ?? 0,
    prev?.trialB?.revision ?? 0
  );

  let nextTrialA = normalized.trialA;
  if (
    nextTrialA &&
    prev?.trialA &&
    nextTrialA.capturedAt !== prev.trialA.capturedAt &&
    nextTrialA.revision <= maxExistingTrialRev
  ) {
    nextTrialA = { ...nextTrialA, revision: maxExistingTrialRev + 1 };
  }
  let nextTrialB = normalized.trialB;
  if (
    nextTrialB &&
    prev?.trialB &&
    nextTrialB.capturedAt !== prev.trialB.capturedAt &&
    nextTrialB.revision <= Math.max(maxExistingTrialRev, nextTrialA?.revision ?? 0)
  ) {
    nextTrialB = {
      ...nextTrialB,
      revision: Math.max(maxExistingTrialRev, nextTrialA?.revision ?? 0) + 1,
    };
  }

  const nextDraft: SynC3EvidenceDraft = {
    ...normalized,
    ...(normalized.writerId ? { writerId: normalized.writerId } : {}),
    trialA: nextTrialA,
    trialB: nextTrialB,
    draftRevision: nextDraftRevision,
  };

  return {
    save: {
      ...base,
      crisisEvidenceDrafts: {
        ...(base.crisisEvidenceDrafts ?? {}),
        [crisisId]: nextDraft,
      },
    },
    awardedXp: 0,
    alreadyCompleted: false,
    savedDraft: nextDraft,
    persisted: true,
  };
}

export function txSubmitCrisisEvidence(
  base: GameSaveState,
  crisisId: string,
  submission: SynC3AcceptedSubmission,
  options?: { isEducatorMode?: boolean }
): SaveTransactionResult {
  if (options?.isEducatorMode) {
    return {
      save: base,
      awardedXp: 0,
      alreadyCompleted: base.completedSyntheses.includes(crisisId),
      educatorPreview: true,
      persisted: true,
    };
  }
  if (base.completedSyntheses.includes(crisisId)) {
    return {
      save: base,
      awardedXp: 0,
      alreadyCompleted: true,
      persisted: true,
    };
  }

  const latestRaw = base.crisisEvidenceDrafts?.[crisisId];
  if (latestRaw) {
    const latest = normalizeSynC3Draft(latestRaw);
    const revMismatch = (latest.draftRevision ?? 0) > submission.basedOnDraftRevision;
    const trialAMismatch = Boolean(latest.trialA && latest.trialA.revision !== submission.trialA.revision);
    const trialBMismatch = Boolean(latest.trialB && latest.trialB.revision !== submission.trialB.revision);
    if (revMismatch || trialAMismatch || trialBMismatch) {
      return {
        save: base,
        awardedXp: 0,
        alreadyCompleted: false,
        staleDraftConflict: true,
        latestDraft: latest,
        persisted: true,
      };
    }
  }

  const ledger = { ...(base.rewardLedger ?? {}), [`synthesis:${crisisId}`]: 300 };
  const remainingDrafts = { ...(base.crisisEvidenceDrafts ?? {}) };
  delete remainingDrafts[crisisId];
  return {
    save: {
      ...base,
      completedSyntheses: [...base.completedSyntheses, crisisId],
      rewardLedger: ledger,
      xp: sumRewardLedger(ledger),
      crisisEvidenceDrafts: remainingDrafts,
      acceptedCrisisEvidence: {
        ...(base.acceptedCrisisEvidence ?? {}),
        [crisisId]: submission,
      },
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
      commitSeq: 0,
      lineageId: generateLineageId(),
    },
    awardedXp: 0,
    alreadyCompleted: false,
    persisted: true,
  };
}
