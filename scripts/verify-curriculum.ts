import * as THREE from 'three';
import {
  ALL_MODULES,
  BIOLOGY_MODULES,
  CHEMISTRY_MODULES,
  PHYSICS_MODULES,
  SYNAPSE_LINKS,
  SYNTHESIS_QUESTS,
  DISTRICTS,
  getLinksForModule,
} from '../src/data/index';
import {
  evaluateModuleSimulation,
  evaluateSynthesisSimulation,
  calculateC07TitrationPh,
  computeB06Photosynthesis,
} from '../src/simulation/scienceMath';
import {
  DEFAULT_SAVE,
  LEGACY_STORAGE_KEY_V1,
  QueuedSaveOp,
  STORAGE_KEY_V2,
  commitSaveTransaction,
  normalizeSave,
  readSaveFromStorage,
  transactSave,
  txCompleteCoreModule,
  txCompleteModule,
  txCompleteSynthesis,
  txDiscoverLandmark,
  txResetProgress,
  txSaveCrisisDraft,
  txSubmitCrisisEvidence,
  txToggleMuted,
} from '../src/state/savePersistence';
import {
  SYN_C3_CONSTANTS,
  SYN_C3_MODEL_VERSION,
  captureSynC3TrialSnapshot,
  computeSynC3State,
  validateSynC3Comparison,
  validateSynC3Submission,
} from '../src/simulation/synC3Model';
import { createLabSceneController } from '../src/simulation/renderers/labSceneFactory';
import { buildVeridiaWorld } from '../src/world/worldBuilder';
import { LabControl } from '../src/types/science';

function fail(msg: string): never {
  console.error(`FAIL: ${msg}`);
  throw new Error(msg);
}

function getSampleValues(ctrl: LabControl): number[] {
  if (ctrl.options && ctrl.options.length > 0) {
    return ctrl.options.map((o) => o.value);
  }
  const vals: number[] = [];
  const count = Math.round((ctrl.max - ctrl.min) / ctrl.step) + 1;
  if (count <= 35) {
    for (let i = 0; i < count; i++) {
      vals.push(Number((ctrl.min + i * ctrl.step).toFixed(4)));
    }
  } else {
    for (let i = 0; i <= 10; i++) {
      const raw = ctrl.min + ((ctrl.max - ctrl.min) * i) / 10;
      const snapped = ctrl.min + Math.round((raw - ctrl.min) / ctrl.step) * ctrl.step;
      vals.push(Number(Math.min(ctrl.max, Math.max(ctrl.min, snapped)).toFixed(4)));
    }
  }
  return Array.from(new Set(vals));
}

function findGoalMet(
  controls: LabControl[],
  evalFn: (p: Record<string, number>) => { goalMet: boolean }
): boolean {
  const lists = controls.map(getSampleValues);
  const current: Record<string, number> = {};

  function dfs(idx: number): boolean {
    if (idx === controls.length) {
      return evalFn(current).goalMet;
    }
    const ctrl = controls[idx];
    for (const v of lists[idx]) {
      current[ctrl.id] = v;
      if (dfs(idx + 1)) return true;
    }
    return false;
  }

  return dfs(0);
}

function countSceneStats(root: THREE.Object3D): { meshes: number; vertices: number } {
  let meshes = 0;
  let vertices = 0;
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      meshes += 1;
      const pos = obj.geometry?.attributes?.position;
      if (pos) vertices += pos.count;
    }
  });
  return { meshes, vertices };
}

const REQUIRED_SYLLABUS_TERMS: string[] = [
  // Biology
  'prokaryote', 'monocot', 'dicot', 'arachnid', 'osmosis', 'active transport', 'dcpip',
  'denatur', 'chlorophyll', 'peristalsis', 'villus', 'xylem', 'phloem', 'fibrinogen',
  'lymph', 'cholera', 'alveol', 'oxygen debt', 'deamination', 'nephron', 'vasodilation',
  'auxin', 'antibiotic', 'placenta', 'amniotic', 'codominan', 'sex-link', 'natural selection',
  'nitrifying', 'restriction enzyme', 'eutrophication',
  // Chemistry
  'cooling', 'isotop', 'graphite', 'sio', 'mole', 'empirical', 'electrolysis', 'cryolite',
  'enthalpy', 'haber', 'contact process', 'titration', 'alkali', 'halogen', 'sacrificial',
  'greenhouse', 'cracking', 'ester', 'chromatography', 'flame',
  // Physics
  'terminal velocity', 'centripetal', 'impulse', 'sankey', 'geothermal', 'boyle',
  'specific heat', 'diffraction', 'ultrasound', 'total internal reflection', 'myopia',
  'ldr', 'diode', 'double insulation', 'transformer', 'half-life', 'moderator',
  'orbital speed', 'supernova', 'redshift', 'hubble',
];

async function verify() {
  if (BIOLOGY_MODULES.length !== 21) fail(`Expected 21 Biology modules, got ${BIOLOGY_MODULES.length}`);
  if (CHEMISTRY_MODULES.length !== 12) fail(`Expected 12 Chemistry modules, got ${CHEMISTRY_MODULES.length}`);
  if (PHYSICS_MODULES.length !== 12) fail(`Expected 12 Physics modules, got ${PHYSICS_MODULES.length}`);
  if (ALL_MODULES.length !== 45) fail(`Expected 45 total modules, got ${ALL_MODULES.length}`);
  if (DISTRICTS.length !== 6) fail(`Expected 6 districts, got ${DISTRICTS.length}`);
  if (SYNAPSE_LINKS.length < 65) fail(`Expected >= 65 Synapse links, got ${SYNAPSE_LINKS.length}`);
  if (SYNTHESIS_QUESTS.length !== 13) fail(`Expected 13 Synthesis quests, got ${SYNTHESIS_QUESTS.length}`);

  const moduleIds = new Set(ALL_MODULES.map((m) => m.id));
  if (moduleIds.size !== 45) fail('Duplicate module IDs detected');

  let minLabMeshes = Infinity;
  let minLabVerts = Infinity;

  const fullCorpus = ALL_MODULES.map((m) =>
    [
      m.title,
      m.everydayScenario,
      m.questBrief,
      ...m.keyEquations,
      ...(m.keyFacts ?? []),
      ...m.objectives.map((o) => o.text),
      ...m.quiz.map((q) => `${q.question} ${q.explanation}`),
    ]
      .join(' ')
      .toLowerCase()
  ).join(' ');

  for (const term of REQUIRED_SYLLABUS_TERMS) {
    if (!fullCorpus.includes(term.toLowerCase())) {
      fail(`Syllabus coverage gap detected: missing required IGCSE term "${term}"`);
    }
  }

  for (const mod of ALL_MODULES) {
    const hasCore = mod.objectives.some((o) => o.tier === 'Core');
    const hasExt = mod.objectives.some((o) => o.tier === 'Extended');
    if (!hasCore || !hasExt) {
      fail(`Module ${mod.id} missing Core or Extended learning objective`);
    }
    if (mod.objectives.length < 4) {
      fail(`Module ${mod.id} needs >= 4 objectives, got ${mod.objectives.length}`);
    }
    if (!mod.keyFacts || mod.keyFacts.length < 4) {
      fail(`Module ${mod.id} needs >= 4 keyFacts, got ${mod.keyFacts?.length ?? 0}`);
    }
    if (mod.quiz.length < 3) {
      fail(`Module ${mod.id} needs >= 3 quiz questions, got ${mod.quiz.length}`);
    }

    const defaults = Object.fromEntries(mod.controls.map((c) => [c.id, c.defaultValue]));
    const defaultOut = evaluateModuleSimulation(mod.id, defaults);

    if (defaultOut.goalMet) {
      fail(`Module ${mod.id} already has goalMet === true at default values!`);
    }

    for (const pt of defaultOut.graph.points) {
      if (!Number.isFinite(pt.x) || !Number.isFinite(pt.y)) {
        fail(`Module ${mod.id} produced NaN/Infinite graph point`);
      }
    }

    const reachable = findGoalMet(mod.controls, (p) => evaluateModuleSimulation(mod.id, p));
    if (!reachable) {
      fail(`Module ${mod.id} has NO reachable goalMet === true parameter combination!`);
    }

    const links = getLinksForModule(mod.id);
    if (links.length < 2) {
      fail(`Module ${mod.id} has only ${links.length} SynapseLink(s); minimum 2 required.`);
    }

    // Headless 3D Lab Scene Mesh & Vertex Audit
    const ctrl = createLabSceneController(mod.id, defaults, defaultOut);
    ctrl.updateParams(defaults, defaultOut);
    ctrl.tick(0.016, 1.5, defaultOut);
    const stats = countSceneStats(ctrl.group);
    minLabMeshes = Math.min(minLabMeshes, stats.meshes);
    minLabVerts = Math.min(minLabVerts, stats.vertices);
    if (stats.meshes < 18 || stats.vertices < 1500) {
      fail(
        `Lab 3D model ${mod.id} below AAA detail floor: ${stats.meshes} meshes, ${stats.vertices} vertices (need >= 18 meshes, >= 1500 vertices)`
      );
    }
    ctrl.dispose?.();
  }

  for (const link of SYNAPSE_LINKS) {
    if (!moduleIds.has(link.fromId) || !moduleIds.has(link.toId)) {
      fail(`SynapseLink ${link.id} references unknown module ${link.fromId} -> ${link.toId}`);
    }
  }

  for (const syn of SYNTHESIS_QUESTS) {
    for (const reqId of syn.requiredModuleIds) {
      if (!moduleIds.has(reqId)) fail(`Synthesis ${syn.id} references unknown module ${reqId}`);
    }
    const defaults = Object.fromEntries(syn.controls.map((c) => [c.id, c.defaultValue]));
    const defOut = evaluateSynthesisSimulation(syn.id, defaults);
    if (defOut.goalMet) {
      fail(`Synthesis ${syn.id} starts solved at defaults!`);
    }
    const reachable = findGoalMet(syn.controls, (p) => evaluateSynthesisSimulation(syn.id, p));
    if (!reachable) {
      fail(`Synthesis ${syn.id} has NO reachable goalMet === true combination!`);
    }
    const synCtrl = createLabSceneController(syn.id, defaults, defOut);
    synCtrl.tick(0.016, 1.0, defOut);
    const synStats = countSceneStats(synCtrl.group);
    if (synStats.meshes < 18) fail(`Synthesis 3D scene ${syn.id} has only ${synStats.meshes} meshes`);
    synCtrl.dispose?.();
  }

  // Headless Overworld Geometry Audit
  const world = buildVeridiaWorld();
  world.animateWorld(1.5, false);
  const worldStats = countSceneStats(world.root);
  if (worldStats.meshes < 250) {
    fail(`Overworld mesh count too low: ${worldStats.meshes} (need >= 250)`);
  }

  // =========================================================================
  // Round 1 & Round 1.1 Regression Checks (Findings 1-4 + P04 guard)
  // =========================================================================
  // Finding 1 & 1.1: Cross-tab save persistence, v1 -> v2 upgrade protection, failure reporting & replay idempotency
  {
    const store = new Map<string, string>();
    const mockStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => {
        store.set(k, v);
      },
    };
    const v1Seed = {
      completedModules: ['B06'],
      completedSyntheses: [],
      discoveredLandmarks: [],
      activeDistrict: 'kitchen',
      timeOfDay: 'sunset',
      educatorUnlockAll: true,
      muted: false,
      xp: 138, // 120 + 18 legacy bonus
      hasStarted: true,
    };
    mockStorage.setItem(LEGACY_STORAGE_KEY_V1, JSON.stringify(v1Seed));
    const migrated = readSaveFromStorage(mockStorage);
    if (
      migrated.save.xp !== 138 ||
      migrated.save.timeOfDay !== 'sunset' ||
      !migrated.save.educatorUnlockAll ||
      !store.has(STORAGE_KEY_V2)
    ) {
      fail(`Finding 1.1: v1->v2 migration failed to preserve IDs, XP, or prefs: ${JSON.stringify(migrated)}`);
    }

    const tabAMem = normalizeSave(JSON.parse(store.get(STORAGE_KEY_V2)!));
    const tabBMem = normalizeSave(JSON.parse(store.get(STORAGE_KEY_V2)!));
    // Simulate a still-open legacy 364b062 tab overwriting LEGACY_STORAGE_KEY_V1 with 0 XP & muted:true
    mockStorage.setItem(
      LEGACY_STORAGE_KEY_V1,
      JSON.stringify({ ...v1Seed, completedModules: [], xp: 0, muted: true })
    );

    // Tab A scans landmark -> 178 XP; must NOT read legacy v1 overwrite
    const rA1 = transactSave(mockStorage, tabAMem, (b) => txDiscoverLandmark(b, 'lm-kitchen'));
    if (rA1.save.xp !== 178 || rA1.awardedXp !== 40 || !rA1.persisted) {
      fail(`Finding 1.1: expected 178 XP & persisted=true after landmark, got ${JSON.stringify(rA1)}`);
    }
    // Stale Tab B toggles muted -> must preserve Tab A's 178 XP and landmark
    const rB1 = transactSave(mockStorage, tabBMem, txToggleMuted);
    if (rB1.save.xp !== 178 || !rB1.save.muted || !rB1.save.discoveredLandmarks.includes('lm-kitchen')) {
      fail(`Finding 1: stale preference write clobbered progress: ${JSON.stringify(rB1.save)}`);
    }
    // Storage write failure reporting
    const failingStorage = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: () => {
        throw new Error('QuotaExceededError: mock storage full');
      },
    };
    const failedTx = transactSave(failingStorage, rB1.save, (b) => txDiscoverLandmark(b, 'lm-clinic'));
    if (failedTx.persisted || !failedTx.storageError?.includes('QuotaExceededError')) {
      fail(`Finding 1.1: expected persisted=false with storageError on write failure: ${JSON.stringify(failedTx)}`);
    }

    // Replaying same completion awards 0 XP
    const replayMod = transactSave(mockStorage, rA1.save, (b) => txCompleteModule(b, 'B06', 1));
    if (replayMod.awardedXp !== 0 || !replayMod.alreadyCompleted || replayMod.save.xp !== 178) {
      fail(`Finding 1: module replay must award 0 XP, got ${replayMod.awardedXp}`);
    }
    const replaySyn = transactSave(mockStorage, replayMod.save, (b) => txCompleteSynthesis(b, 'SYN-K1'));
    const replaySyn2 = transactSave(mockStorage, replayMod.save, (b) => txCompleteSynthesis(b, 'SYN-K1'));
    if (replaySyn.awardedXp !== 300 || replaySyn2.awardedXp !== 0 || replaySyn2.save.xp !== 478) {
      fail(`Finding 1: concurrent crisis award mismatch (${replaySyn.awardedXp}, ${replaySyn2.awardedXp})`);
    }
    // Core-only completion grants zero Supplement credit
    const coreRes = transactSave(mockStorage, replaySyn2.save, (b) => txCompleteCoreModule(b, 'C07', 1));
    if (coreRes.save.completedModules.includes('C07') || !coreRes.save.coreCompletedModules.includes('C07')) {
      fail('Finding 1/4: Core-only completion must not grant full/Supplement module completion');
    }
    // Explicit reset clears progress intentionally
    const resetRes = transactSave(mockStorage, coreRes.save, (b) => txResetProgress(b.resetEpoch ?? 0));
    if (resetRes.save.xp !== 0 || resetRes.save.completedModules.length !== 0) {
      fail('Finding 1: explicit resetProgress did not reset cleanly');
    }
    if (DEFAULT_SAVE.xp !== 0) fail('DEFAULT_SAVE baseline check failed');
  }

  // Finding 2 & 1.1: C07 ideal titration stoichiometry, equivalence vs phenolphthalein endpoint & 12.2 ref
  {
    const ph245 = calculateC07TitrationPh(24.5, 0.10);
    const ph250 = calculateC07TitrationPh(25.0, 0.10);
    const ph255 = calculateC07TitrationPh(25.5, 0.10);
    if (Math.abs(ph245 - 3.0) > 0.02 || ph250 !== 7.0 || Math.abs(ph255 - 11.0) > 0.02) {
      fail(`Finding 2: C07 reference pHs wrong: ${ph245}, ${ph250}, ${ph255}`);
    }
    const simEq = evaluateModuleSimulation('C07', { naohVol: 25.0, fineDropCm3: 0.0, acidStrength: 0.10 });
    if (simEq.goalMet || !simEq.metrics[2].value.toLowerCase().includes('colourless')) {
      fail(`Finding 2: C07 at pH 7.00 must be colourless and not endpoint-met: ${JSON.stringify(simEq.metrics)}`);
    }
    for (const acidM of [0.08, 0.10, 0.12, 0.14]) {
      const eqVol = (25 * acidM) / 0.10;
      const endpointSim = evaluateModuleSimulation('C07', { naohVol: eqVol, fineDropCm3: 0.02, acidStrength: acidM });
      if (!endpointSim.goalMet || endpointSim.graph.markerY !== Number(endpointSim.metrics[0].value)) {
        fail(`Finding 2: C07 failed reachability or graph sync at acidStrength=${acidM}`);
      }
      const matchingCurvePt = endpointSim.graph.points.find((p) => p.x === endpointSim.graph.markerX);
      if (!matchingCurvePt || matchingCurvePt.y !== endpointSim.graph.markerY) {
        fail(`Finding 2: C07 graph point mismatch at acidStrength=${acidM}`);
      }
    }
    const c07Mod = ALL_MODULES.find((m) => m.id === 'C07')!;
    if (!c07Mod.syllabusMappingNote?.includes('12.2') || c07Mod.syllabusMappingNote?.includes('12.3')) {
      fail(`Finding 1.1: C07 syllabusMappingNote must cite 12.2 (not 12.3): ${c07Mod.syllabusMappingNote}`);
    }
    if (!c07Mod.quiz[0].explanation.includes('12.2')) {
      fail('Finding 1.1: C07 Q1 explanation must cite 12.2');
    }
  }

  // Finding 3 & 1.1: B06 single-formula agreement, temperature constraint at 24 °C & saturation ceiling
  {
    const b12 = evaluateModuleSimulation('B06', { lampDistCm: 10, co2Pct: 0.12, tempC: 28 });
    const b16 = evaluateModuleSimulation('B06', { lampDistCm: 10, co2Pct: 0.16, tempC: 28 });
    const b24 = evaluateModuleSimulation('B06', { lampDistCm: 10, co2Pct: 0.16, tempC: 24 });
    const pt12 = b12.graph.points.find((p) => p.x === 10);
    const pt16 = b16.graph.points.find((p) => p.x === 10);
    if (b12.metrics[1].value.includes('All Balanced') || b16.metrics[1].value.includes('All Balanced')) {
      fail('Finding 3: B06 still conflates goalMet with All Balanced');
    }
    if (!pt12 || pt12.y !== b12.graph.markerY || !pt16 || pt16.y !== b16.graph.markerY) {
      fail(`Finding 3: B06 curve/marker discrepancy: 0.12=${pt12?.y}/${b12.graph.markerY}, 0.16=${pt16?.y}/${b16.graph.markerY}`);
    }
    if (b16.graph.markerY !== 60 || !b16.metrics[1].value.includes('Saturated')) {
      fail(`Finding 3: B06 at 0.16%, 28 °C must report 60.0 saturation: ${JSON.stringify(b16.metrics)}`);
    }
    if (b24.metrics[0].value !== '53.7 /min' || !b24.metrics[1].value.includes('Temperature') || b24.metrics[1].value.includes('Saturated')) {
      fail(`Finding 1.1: B06 at 10 cm, 0.16%, 24 °C must report 53.7 /min with Temperature constraint (not Saturated): ${JSON.stringify(b24.metrics)}`);
    }
    if (!b24.scientificFeedback.includes('below the 60.0 /min model ceiling') || !b24.scientificFeedback.includes('24 °C')) {
      fail(`Finding 1.1: B06 24 °C feedback must explain temperature effect and distinguish 60.0 /min ceiling: ${b24.scientificFeedback}`);
    }
    const rLow = computeB06Photosynthesis(45, 0.16, 28);
    if (!rLow.limitingFactor.includes('Light')) {
      fail(`Finding 3: Expected Light limiting at 45 cm, got ${rLow.limitingFactor}`);
    }
  }

  // Finding 4 & 1.1: B06 Core vs Supplement split (0654 B6.1(7-8) vs 0610 6.1(5-6))
  {
    const b06 = ALL_MODULES.find((m) => m.id === 'B06')!;
    const badCoreObj = b06.objectives.find((o) => o.tier === 'Core' && o.text.includes('6CO₂'));
    if (badCoreObj) fail('Finding 4: B06 still tags balanced symbol equation under Core');
    const b06CoreQs = b06.quiz.filter((q) => q.tier === 'Core');
    const b06ExtQs = b06.quiz.filter((q) => q.tier === 'Extended');
    if (b06CoreQs.some((q) => q.question.toLowerCase().includes('nitrate') || q.question.toLowerCase().includes('balanced chemical'))) {
      fail('Finding 1.1: B06 shared Core quiz must only assess content Core in BOTH 0654 and 0610');
    }
    if (b06CoreQs.length < 2 || b06ExtQs.length < 2) {
      fail('Finding 4: B06 needs both Core-only and Supplement questions');
    }
  }

  // P04 regression guard
  {
    const p45 = evaluateModuleSimulation('P04', { volumeL: 4.5, tempC: 20 });
    const p225 = evaluateModuleSimulation('P04', { volumeL: 2.25, tempC: 20 });
    if (p45.metrics[0].value !== '100 kPa' || p225.metrics[0].value !== '200 kPa') {
      fail(`P04 regression failed: 4.50L=${p45.metrics[0].value}, 2.25L=${p225.metrics[0].value}`);
    }
  }

  // Finding 1.2 (PR #1): Forced commit-boundary interleaving for distinct & duplicate rewards + Retry Save
  {
    for (const order of ['A_then_B', 'B_then_A'] as const) {
      const shared: Record<string, string> = {
        [STORAGE_KEY_V2]: JSON.stringify({ ...DEFAULT_SAVE, hasStarted: true, rewardLedger: {} }),
      };
      const sharedStorage = {
        getItem: (k: string) => (k in shared ? shared[k] : null),
        setItem: (k: string, v: string) => {
          shared[k] = v;
        },
      };
      let bothReadResolve!: () => void;
      const bothRead = new Promise<void>((r) => {
        bothReadResolve = r;
      });
      let entered = 0;
      const barrier = async () => {
        entered += 1;
        if (entered === 2) bothReadResolve();
        await bothRead;
      };
      let releaseSecond!: () => void;
      const waitForFirstCommit = new Promise<void>((r) => {
        releaseSecond = r;
      });

      const runA = async () => {
        const res = await commitSaveTransaction({
          storage: sharedStorage,
          mutators: [(b) => txDiscoverLandmark(b, 'lm-espresso')],
          beforeCommit: async () => {
            await barrier();
            if (order === 'B_then_A') await waitForFirstCommit;
          },
        });
        if (order === 'A_then_B') releaseSecond();
        return res;
      };
      const runB = async () => {
        const res = await commitSaveTransaction({
          storage: sharedStorage,
          mutators: [(b) => txDiscoverLandmark(b, 'lm-greenhouse')],
          beforeCommit: async () => {
            await barrier();
            if (order === 'A_then_B') await waitForFirstCommit;
          },
        });
        if (order === 'B_then_A') releaseSecond();
        return res;
      };

      const [resA, resB] = await Promise.all([runA(), runB()]);
      const fresh = readSaveFromStorage(sharedStorage).save;
      if (
        resA.awardedXp !== 40 ||
        resB.awardedXp !== 40 ||
        !resA.persisted ||
        !resB.persisted ||
        fresh.xp !== 80 ||
        !fresh.discoveredLandmarks.includes('lm-espresso') ||
        !fresh.discoveredLandmarks.includes('lm-greenhouse')
      ) {
        fail(`PR1 interleaving ${order} failed: fresh=${JSON.stringify(fresh)}`);
      }
    }

    const dupShared: Record<string, string> = {
      [STORAGE_KEY_V2]: JSON.stringify({ ...DEFAULT_SAVE, hasStarted: true, rewardLedger: {} }),
    };
    const dupStorage = {
      getItem: (k: string) => (k in dupShared ? dupShared[k] : null),
      setItem: (k: string, v: string) => {
        dupShared[k] = v;
      },
    };
    let dupEntered = 0;
    let dupGo!: () => void;
    const dupBarrier = new Promise<void>((r) => {
      dupGo = r;
    });
    const hook = async () => {
      dupEntered += 1;
      if (dupEntered === 2) dupGo();
      await dupBarrier;
    };
    const [d1, d2] = await Promise.all([
      commitSaveTransaction({ storage: dupStorage, mutators: [(b) => txDiscoverLandmark(b, 'lm-espresso')], beforeCommit: hook }),
      commitSaveTransaction({ storage: dupStorage, mutators: [(b) => txDiscoverLandmark(b, 'lm-espresso')], beforeCommit: hook }),
    ]);
    const freshDup = readSaveFromStorage(dupStorage).save;
    if (d1.awardedXp + d2.awardedXp !== 40 || freshDup.xp !== 40 || freshDup.discoveredLandmarks.length !== 1) {
      fail(`PR1 duplicate interleaving failed: d1=${d1.awardedXp}, d2=${d2.awardedXp}, fresh=${JSON.stringify(freshDup)}`);
    }

    // Pending-operation ledger: two overlapping QuotaExceededError failures + Retry Save + op arriving mid-retry
    {
      let throwQuota = false;
      const storeMap: Record<string, string> = {
        [STORAGE_KEY_V2]: JSON.stringify({ ...DEFAULT_SAVE, hasStarted: true, rewardLedger: {} }),
      };
      const quotaStorage = {
        getItem: (k: string) => (k in storeMap ? storeMap[k] : null),
        setItem: (k: string, v: string) => {
          if (throwQuota) {
            throw new Error('QuotaExceededError: simulated full quota');
          }
          storeMap[k] = v;
        },
      };
      const queuedOpsRef: { current: QueuedSaveOp[] } = { current: [] };
      const pendingLen = () => queuedOpsRef.current.length;
      const committedResults = new Map<number, ReturnType<typeof txDiscoverLandmark>>();
      const enqueueOp = (
        mutator: (b: typeof DEFAULT_SAVE) => ReturnType<typeof txDiscoverLandmark>,
        opId: number,
        beforeCommit?: () => Promise<void> | void
      ) => {
        queuedOpsRef.current = [...queuedOpsRef.current, { opId, mutator }];
        return commitSaveTransaction({
          storage: quotaStorage,
          queuedOpsRef,
          committedResults,
          targetOpId: opId,
          beforeCommit,
        });
      };

      let releaseOp1!: () => void;
      const waitOp1 = new Promise<void>((r) => {
        releaseOp1 = r;
      });
      throwQuota = true;
      const op1Promise = enqueueOp((b) => txDiscoverLandmark(b, 'lm-espresso'), 1, () => waitOp1);
      const op2Promise = enqueueOp((b) => txDiscoverLandmark(b, 'lm-greenhouse'), 2);
      releaseOp1();
      const [r1, r2] = await Promise.all([op1Promise, op2Promise]);
      const midSave = readSaveFromStorage(quotaStorage).save;
      if (r1.persisted || r2.persisted || pendingLen() !== 2 || midSave.xp !== 0) {
        fail(
          `Expected 2 queued unsaved operations after dual failure, got persisted=(${r1.persisted},${r2.persisted}), queued=${pendingLen()}, xp=${midSave.xp}`
        );
      }

      // Restore storage and click Retry Save -> persists both operations (80 XP), leaving 0 queued
      throwQuota = false;
      const retry1 = await commitSaveTransaction({
        storage: quotaStorage,
        queuedOpsRef,
        committedResults,
        targetOpId: 2,
      });
      const afterRetry1 = readSaveFromStorage(quotaStorage).save;
      if (
        !retry1.persisted ||
        pendingLen() !== 0 ||
        afterRetry1.xp !== 80 ||
        !afterRetry1.discoveredLandmarks.includes('lm-espresso') ||
        !afterRetry1.discoveredLandmarks.includes('lm-greenhouse')
      ) {
        fail(`Dual failure Retry Save recovery failed: retry=${JSON.stringify(retry1)}, fresh=${JSON.stringify(afterRetry1)}`);
      }

      // Extra retry & replay must add 0 XP
      const extraRetry = await commitSaveTransaction({
        storage: quotaStorage,
        queuedOpsRef,
        committedResults,
        targetOpId: 0,
        verifyDiskWhenEmpty: true,
      });
      const replayRes = await enqueueOp((b) => txDiscoverLandmark(b, 'lm-greenhouse'), 3);
      if (
        !extraRetry.persisted ||
        extraRetry.awardedXp !== 0 ||
        replayRes.awardedXp !== 0 ||
        !replayRes.alreadyCompleted ||
        readSaveFromStorage(quotaStorage).save.xp !== 80
      ) {
        fail(`Extra retry/replay added unexpected XP: extra=${extraRetry.awardedXp}, replay=${replayRes.awardedXp}`);
      }

      // New operation arriving while Retry Save is in progress must survive independently even if it fails once
      throwQuota = true;
      const failOp4 = await enqueueOp((b) => txDiscoverLandmark(b, 'lm-clinic-wing'), 4);
      if (failOp4.persisted || pendingLen() !== 1) {
        fail(`Expected op 4 queued on quota failure`);
      }

      let releaseRetryGate!: () => void;
      const retryGate = new Promise<void>((r) => {
        releaseRetryGate = r;
      });
      let releaseRetryEntered!: () => void;
      const retryEntered = new Promise<void>((r) => {
        releaseRetryEntered = r;
      });

      throwQuota = false;
      const maxOpIdForRetry = queuedOpsRef.current[queuedOpsRef.current.length - 1].opId;
      const retryInFlightPromise = commitSaveTransaction({
        storage: quotaStorage,
        queuedOpsRef,
        committedResults,
        targetOpId: maxOpIdForRetry,
        beforeCommit: async () => {
          releaseRetryEntered();
          await retryGate;
        },
      });
      await retryEntered;
      // Enqueue op 5 while Retry Save is in flight; make op 5 hit a transient quota error
      const origSet = quotaStorage.setItem;
      quotaStorage.setItem = (k: string, v: string) => {
        if (v.includes('lm-drydock')) {
          throw new Error('QuotaExceededError: transient failure on op5');
        }
        origSet(k, v);
      };
      let releaseOp5Gate!: () => void;
      const op5Gate = new Promise<void>((r) => {
        releaseOp5Gate = r;
      });
      const op5Promise = enqueueOp((b) => txDiscoverLandmark(b, 'lm-drydock'), 5, () => op5Gate);
      releaseRetryGate();
      const retryDone = await retryInFlightPromise;
      releaseOp5Gate();
      const op5Res = await op5Promise;
      quotaStorage.setItem = origSet;

      if (
        !retryDone.persisted ||
        op5Res.persisted ||
        pendingLen() !== 1 ||
        queuedOpsRef.current[0].opId !== 5 ||
        readSaveFromStorage(quotaStorage).save.xp !== 120
      ) {
        fail(
          `Expected Retry Save (op4 -> 120 XP) to acknowledge only op4 and leave op5 queued, got retry=${retryDone.persisted}, op5=${op5Res.persisted}, queued=${queuedOpsRef.current.map((e) => e.opId).join(',')}, xp=${readSaveFromStorage(quotaStorage).save.xp}`
        );
      }

      const finalRetry = await commitSaveTransaction({
        storage: quotaStorage,
        queuedOpsRef,
        committedResults,
        targetOpId: 5,
      });
      const finalLedgerSave = readSaveFromStorage(quotaStorage).save;
      if (!finalRetry.persisted || pendingLen() !== 0 || finalLedgerSave.xp !== 160 || finalLedgerSave.discoveredLandmarks.length !== 4) {
        fail(`Final retry after mid-flight op5 failed: ${JSON.stringify(finalLedgerSave)}`);
      }
    }
  }

  // Round 2: SYN-C3 Conservatory Desalination & Heat-Recovery Trade-Off (SYN-C3-v2.0)
  {
    const base20 = { canopyHeatSharePct: 20, lampDistCm: 15, co2Pct: 0.14, feedSalinityGL: 12 };
    const mid60 = { canopyHeatSharePct: 60, lampDistCm: 15, co2Pct: 0.14, feedSalinityGL: 12 };
    const mid70 = { canopyHeatSharePct: 70, lampDistCm: 15, co2Pct: 0.14, feedSalinityGL: 12 };
    const high80 = { canopyHeatSharePct: 80, lampDistCm: 15, co2Pct: 0.14, feedSalinityGL: 12 };

    const s20 = computeSynC3State(base20);
    const s60 = computeSynC3State(mid60);
    const s70 = computeSynC3State(mid70);
    const s80 = computeSynC3State(high80);
    if (
      s20.canopyTempC !== 13.0 ||
      s20.photosynthesisRate !== 12.2 ||
      s20.recCanopyKw !== 10.0 ||
      s20.recDesalUsedKw !== 40.0 ||
      s20.recVentedKw !== 0.0 ||
      s20.extDesalKw !== 10.0 ||
      s20.grossDesalKw !== 58.0 ||
      s20.internalCondenserKw !== 8.0 ||
      s20.condenserCoolingRejectKw !== 38.9 ||
      s20.productSalinityGL !== 0.12 ||
      s20.brineSalinityGL !== 23.88
    ) {
      fail(`Round 2 SYN-C3-v2.0 20% baseline mismatch: ${JSON.stringify(s20)}`);
    }
    if (
      s60.canopyTempC !== 23.0 ||
      s60.photosynthesisRate !== 48.8 ||
      s60.recCanopyKw !== 30.0 ||
      s60.recDesalUsedKw !== 20.0 ||
      s60.recVentedKw !== 0.0 ||
      s60.extDesalKw !== 30.0 ||
      s60.extDesalKw > SYN_C3_CONSTANTS.balancedMaxExtKw ||
      s60.productSalinityGL !== 0.12
    ) {
      fail(`Round 2 SYN-C3-v2.0 60% balanced point mismatch: ${JSON.stringify(s60)}`);
    }
    if (s70.extDesalKw !== 35.0 || s70.extDesalKw > SYN_C3_CONSTANTS.balancedMaxExtKw) {
      fail(`Round 2 SYN-C3-v2.0 70% balanced upper bound mismatch: ${JSON.stringify(s70)}`);
    }
    if (
      s80.canopyTempC !== 28.0 ||
      s80.photosynthesisRate !== 58.0 ||
      s80.recCanopyKw !== 40.0 ||
      s80.recDesalUsedKw !== 10.0 ||
      s80.extDesalKw !== 40.0
    ) {
      fail(`Round 2 SYN-C3-v2.0 80% peak-yield point mismatch: ${JSON.stringify(s80)}`);
    }

    // Reconciled heat sources & sinks:
    // Gross = 46.90 (latent) + 9.54 (sensible 8->65 °C on 144 L/h) + 1.56 (jacket loss) = 58.00 kW
    // Condenser (46.90 kW) -> 8.00 kW feed preheat (8->55.8 °C, < 9.54 kW limit) + 38.90 kW cooling reject
    // Net external demand = 58.00 - 8.00 = 50.00 kW (>= 48.46 kW ideal limit)
    if (
      Number((SYN_C3_CONSTANTS.evapLatentKw + SYN_C3_CONSTANTS.sensiblePreheatKw + SYN_C3_CONSTANTS.vesselLossKw).toFixed(2)) !== 58.0 ||
      Number((SYN_C3_CONSTANTS.internalCondenserRecoveryKw + SYN_C3_CONSTANTS.condenserCoolingRejectKw).toFixed(2)) !==
        SYN_C3_CONSTANTS.evapLatentKw ||
      SYN_C3_CONSTANTS.internalCondenserRecoveryKw >= SYN_C3_CONSTANTS.sensiblePreheatKw ||
      SYN_C3_CONSTANTS.grossDesalDutyKw - SYN_C3_CONSTANTS.internalCondenserRecoveryKw !== SYN_C3_CONSTANTS.desalHeatDutyKw
    ) {
      fail('Round 2 SYN-C3-v2.0 thermal balance constants inconsistent');
    }

    // Feed salinity checks at 4, 12, and 24 g/L, invariant across 0..100% heat share
    for (const [feedGL, expectedProdGL] of [[4, 0.04], [12, 0.12], [24, 0.24]] as const) {
      for (let share = 0; share <= 100; share += 10) {
        const state = computeSynC3State({ ...base20, canopyHeatSharePct: share, feedSalinityGL: feedGL });
        const totalRec = Number((state.recCanopyKw + state.recDesalUsedKw + state.recVentedKw).toFixed(2));
        if (totalRec !== SYN_C3_CONSTANTS.recHeatAvailableKw) {
          fail(`Round 2 SYN-C3 CHP heat not conserved at share=${share}%: total=${totalRec}`);
        }
        const totalNet = Number((state.recDesalUsedKw + state.extDesalKw).toFixed(2));
        if (totalNet !== SYN_C3_CONSTANTS.desalHeatDutyKw) {
          fail(`Round 2 SYN-C3 net desal duty not conserved at share=${share}%: ${totalNet}`);
        }
        if (state.productSalinityGL !== expectedProdGL) {
          fail(`Round 2 SYN-C3 salinity changed at feed=${feedGL}, share=${share}%: ${state.productSalinityGL}`);
        }
        const feedSaltMass = feedGL * 144;
        const outSaltMass = Number((state.productSalinityGL * 72 + state.brineSalinityGL * 72).toFixed(2));
        if (Math.abs(feedSaltMass - outSaltMass) > 0.5) {
          fail(`Round 2 SYN-C3 salt mass balance failed at feed=${feedGL}, share=${share}%`);
        }
      }
    }

    const eval60 = evaluateSynthesisSimulation('SYN-C3', mid60);
    const snap60 = captureSynC3TrialSnapshot('B', mid60, 2);
    const pt60 = eval60.graph.points.find((p) => p.x === 60);
    if (
      snap60.modelVersion !== SYN_C3_MODEL_VERSION ||
      eval60.metrics[0].value !== `${snap60.readings.photosynthesisRate.toFixed(1)} /min` ||
      eval60.graph.markerX !== 60 ||
      eval60.graph.markerY !== snap60.readings.photosynthesisRate ||
      !pt60 ||
      pt60.y !== snap60.readings.photosynthesisRate
    ) {
      fail(`Round 2 SYN-C3 display/graph/snapshot mismatch at 60%: ${JSON.stringify(eval60.metrics)}`);
    }

    const snap20A = captureSynC3TrialSnapshot('A', base20, 1);
    const snap20B = captureSynC3TrialSnapshot('B', base20, 2);
    const snapConfounded = captureSynC3TrialSnapshot('B', { ...mid60, lampDistCm: 25 }, 2);
    const snap40A = captureSynC3TrialSnapshot('A', { ...base20, canopyHeatSharePct: 40 }, 3);
    const snap80B = captureSynC3TrialSnapshot('B', high80, 3);

    if (!validateSynC3Comparison(snap20A, snap60, 'canopyHeatSharePct').valid) {
      fail('Round 2 SYN-C3 valid reference pair (20% + 60%) should pass comparison check');
    }
    if (validateSynC3Comparison(snap20A, snap20B, 'canopyHeatSharePct').valid) {
      fail('Round 2 SYN-C3 identical pair must be rejected');
    }
    const confRes = validateSynC3Comparison(snap20A, snapConfounded, 'canopyHeatSharePct');
    if (confRes.valid || !confRes.errors.some((e) => e.toLowerCase().includes('lamp distance'))) {
      fail(`Round 2 SYN-C3 confounded pair must identify lamp distance mismatch: ${JSON.stringify(confRes)}`);
    }

    const validCitations20_60 = {
      A: {
        plant: { trialId: 'A' as const, trialRevision: 1, metric: 'photosynthesisRate' as const, valueText: '12.2', unit: '/min' as const },
        power: { trialId: 'A' as const, trialRevision: 1, metric: 'extDesalKw' as const, valueText: '10.0', unit: 'kW' as const },
      },
      B: {
        plant: { trialId: 'B' as const, trialRevision: 2, metric: 'photosynthesisRate' as const, valueText: '48.8', unit: '/min' as const },
        power: { trialId: 'B' as const, trialRevision: 2, metric: 'extDesalKw' as const, valueText: '30.0', unit: 'kW' as const },
      },
    };

    // Retained 372d6c2 (SYN-C3-v1.1: 12.2/2.0 vs 48.8/22.0) verbatim citation regressions
    const v11SnapA = { ...snap20A, modelVersion: 'SYN-C3-v1.1', readings: { ...snap20A.readings, extDesalKw: 2.0, internalCondenserKw: 16.0 } };
    const v11SnapB = { ...snap60, modelVersion: 'SYN-C3-v1.1', readings: { ...snap60.readings, extDesalKw: 22.0, internalCondenserKw: 16.0 } };
    const v11Cits = {
      A: {
        plant: { trialId: 'A' as const, trialRevision: 1, metric: 'photosynthesisRate' as const, valueText: '12.2', unit: '/min' as const },
        power: { trialId: 'A' as const, trialRevision: 1, metric: 'extDesalKw' as const, valueText: '2.0', unit: 'kW' as const },
      },
      B: {
        plant: { trialId: 'B' as const, trialRevision: 2, metric: 'photosynthesisRate' as const, valueText: '48.8', unit: '/min' as const },
        power: { trialId: 'B' as const, trialRevision: 2, metric: 'extDesalKw' as const, valueText: '22.0', unit: 'kW' as const },
      },
    };
    const v11SwappedSingle = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: v11SnapA,
      trialB: v11SnapB,
      citations: v11Cits,
      recommendationId: 'balanced_60_70',
      reasoningText:
        'Trial A gives 48.8 /min at 22.0 kW, whereas Trial B gives 12.2 /min at 2.0 kW. I used these readings to compare crop output and heating power.',
    });
    const v11BaselineValid = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: v11SnapA,
      trialB: v11SnapB,
      citations: v11Cits,
      recommendationId: 'balanced_60_70',
      reasoningText:
        'Trial A gave 12.2 /min at 2.0 kW. Trial B reached 48.8 /min, up from the baseline of 12.2 /min, and required 22.0 kW external power.',
    });
    if (v11SwappedSingle.valid || v11SwappedSingle.rowErrors.A.length === 0 || v11SwappedSingle.rowErrors.B.length === 0 || !v11BaselineValid.valid) {
      fail(
        `Retained 372d6c2 (v1.1) citation regression failed: swap=${JSON.stringify(v11SwappedSingle)}, baseline=${JSON.stringify(v11BaselineValid)}`
      );
    }

    // SYN-C3-v2.0 Finding 1 checks: swapped structured/prose (single- and multi-sentence), wrong metric/unit,
    // valid single-sentence comparison, and valid multi-sentence baseline comparison
    const swappedFields = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap20A,
      trialB: snap60,
      citations: {
        A: {
          plant: { trialId: 'A', trialRevision: 1, metric: 'photosynthesisRate', valueText: '48.8', unit: '/min' },
          power: { trialId: 'A', trialRevision: 1, metric: 'extDesalKw', valueText: '30.0', unit: 'kW' },
        },
        B: {
          plant: { trialId: 'B', trialRevision: 2, metric: 'photosynthesisRate', valueText: '12.2', unit: '/min' },
          power: { trialId: 'B', trialRevision: 2, metric: 'extDesalKw', valueText: '10.0', unit: 'kW' },
        },
      },
      recommendationId: 'balanced_60_70',
      reasoningText: 'Trial A gives 48.8 /min at 30.0 kW. Trial B gives 12.2 /min at 10.0 kW. I used these readings to compare crop output and heating power.',
    });
    const swappedSingleV2 = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap20A,
      trialB: snap60,
      citations: validCitations20_60,
      recommendationId: 'balanced_60_70',
      reasoningText: 'Trial A gives 48.8 /min at 30.0 kW, whereas Trial B gives 12.2 /min at 10.0 kW. I used these readings to compare crop output and heating power.',
    });
    const swappedMultiV2 = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap20A,
      trialB: snap60,
      citations: validCitations20_60,
      recommendationId: 'balanced_60_70',
      reasoningText: 'Trial A gives 48.8 /min at 30.0 kW. Trial B gives 12.2 /min at 10.0 kW. I used these readings to compare crop output and heating power.',
    });
    if (
      swappedFields.valid ||
      swappedSingleV2.valid ||
      swappedSingleV2.rowErrors.A.length === 0 ||
      swappedSingleV2.rowErrors.B.length === 0 ||
      swappedMultiV2.valid
    ) {
      fail(`Round 2 v2.0 swapped citations/prose must fail: single=${JSON.stringify(swappedSingleV2)}`);
    }

    const wrongMetricProse = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap20A,
      trialB: snap60,
      citations: validCitations20_60,
      recommendationId: 'balanced_60_70',
      reasoningText: 'Trial A gave 13.0 /min at 10.0 kW, whereas Trial B gave 48.8 /min at 30.0 kW.',
    });
    const wrongUnitProse = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap20A,
      trialB: snap60,
      citations: validCitations20_60,
      recommendationId: 'balanced_60_70',
      reasoningText: 'Trial A gave 12.2 °C at 10.0 kW, whereas Trial B gave 48.8 /min at 30.0 kW.',
    });
    const validSingleV2 = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap20A,
      trialB: snap60,
      citations: validCitations20_60,
      recommendationId: 'balanced_60_70',
      reasoningText: 'Trial A gives 12.2 /min at 10.0 kW, whereas Trial B gives 48.8 /min at 30.0 kW with steady 0.12 g/L distillate.',
    });
    const validBaselineV2 = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap20A,
      trialB: snap60,
      citations: validCitations20_60,
      recommendationId: 'balanced_60_70',
      reasoningText: 'Trial A gave 12.2 /min at 10.0 kW. Trial B reached 48.8 /min, up from the baseline of 12.2 /min, and required 30.0 kW external power.',
    });
    if (wrongMetricProse.valid || wrongUnitProse.valid || !validSingleV2.valid || !validBaselineV2.valid) {
      fail(
        `Round 2 v2.0 prose metric/unit/baseline check failed: metric=${wrongMetricProse.valid}, unit=${wrongUnitProse.valid}, single=${validSingleV2.valid}, base=${validBaselineV2.valid}`
      );
    }

    // Wrong structured unit & reused trial citation must fail
    const wrongUnit = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap20A,
      trialB: snap60,
      citations: {
        ...validCitations20_60,
        A: {
          ...validCitations20_60.A,
          plant: { trialId: 'A', trialRevision: 1, metric: 'photosynthesisRate', valueText: '12.2', unit: 'kW' },
        },
      },
      recommendationId: 'balanced_60_70',
      reasoningText: 'Trial A (12.2 /min, 10.0 kW) vs Trial B (48.8 /min, 30.0 kW) warming crop enzymes and keeping distillate salinity steady.',
    });
    if (wrongUnit.valid || wrongUnit.rowErrors.A.length === 0) {
      fail(`Round 2 Fix 1 wrong unit must fail Row A: ${JSON.stringify(wrongUnit)}`);
    }
    const reusedCitation = validateSynC3Submission({
      draftRevision: 2,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap20A,
      trialB: snap60,
      citations: {
        A: {
          plant: { trialId: 'B', trialRevision: 2, metric: 'photosynthesisRate', valueText: '48.8', unit: '/min' },
          power: { trialId: 'B', trialRevision: 2, metric: 'extDesalKw', valueText: '30.0', unit: 'kW' },
        },
        B: validCitations20_60.B,
      },
      recommendationId: 'balanced_60_70',
      reasoningText: 'Trial A (12.2 /min, 10.0 kW) vs Trial B (48.8 /min, 30.0 kW) trade-off with distillation heating.',
    });
    if (reusedCitation.valid || reusedCitation.rowErrors.A.length === 0) {
      fail(`Round 2 Fix 1 reused Trial B citation on Row A must fail Row A: ${JSON.stringify(reusedCitation)}`);
    }

    // Replaced trial (rev 1 -> rev 3) invalidates old Row A citation (rev 1)
    const replacedInvalid = validateSynC3Submission({
      draftRevision: 3,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: snap40A,
      trialB: snap60,
      citations: validCitations20_60,
      recommendationId: 'balanced_60_70',
      reasoningText: 'Warming the canopy increases photosynthesis rate while increasing electric desalination boiler power and keeping salinity constant.',
    });
    if (replacedInvalid.valid || replacedInvalid.rowErrors.A.length === 0) {
      fail(`Round 2 replaced trial with stale revision citation must fail Row A: ${JSON.stringify(replacedInvalid)}`);
    }

    // Valid balanced submission passes (including historical SYN-C3-v1.1 accepted snapshot preservation)
    const validBalanced = validSingleV2;
    const histAcceptedSave = normalizeSave({
      xp: 420,
      completedModules: ['B06'],
      completedSyntheses: ['SYN-C3'],
      acceptedCrisisEvidence: {
        'SYN-C3': v11BaselineValid.submission,
      },
    });
    if (
      histAcceptedSave.xp !== 420 ||
      histAcceptedSave.acceptedCrisisEvidence?.['SYN-C3']?.modelVersion !== 'SYN-C3-v1.1' ||
      histAcceptedSave.acceptedCrisisEvidence?.['SYN-C3']?.trialB.readings.extDesalKw !== 22.0
    ) {
      fail(`Historical SYN-C3-v1.1 accepted snapshot must remain intact: ${JSON.stringify(histAcceptedSave)}`);
    }

    // Legacy SYN-C3-v1.0 draft recovery preserves trials & reasoning while still requiring bound citations before scoring
    const v1Draft = normalizeSave({
      xp: 120,
      completedModules: ['B06'],
      crisisEvidenceDrafts: {
        'SYN-C3': {
          selectedIndependentVar: 'canopyHeatSharePct',
          trialA: { ...snap20A, modelVersion: 'SYN-C3-v1.0', readings: { ...snap20A.readings, extDesalKw: 2.0 }, revision: undefined },
          trialB: { ...snap60, modelVersion: 'SYN-C3-v1.0', readings: { ...snap60.readings, extDesalKw: 22.0 }, revision: undefined },
          recommendationId: 'balanced_60_70',
          reasoningText: 'Legacy v1.0 draft reasoning explaining photosynthesis and kW trade-off.',
        },
      },
    }).crisisEvidenceDrafts!['SYN-C3'];
    if (
      v1Draft.trialA?.modelVersion !== 'SYN-C3-v1.0' ||
      v1Draft.trialB?.modelVersion !== 'SYN-C3-v1.0' ||
      !v1Draft.reasoningText.includes('Legacy v1.0 draft') ||
      validateSynC3Submission(v1Draft).valid
    ) {
      fail(`Round 2 v1.0 draft recovery check failed: ${JSON.stringify(v1Draft)}`);
    }

    // Fix 2: Stale pre-award submission rejected before first award + Educator Mode 0 XP + v1.0 draft recovery
    const mem: Record<string, string> = {};
    const mockStorage = {
      getItem: (k: string) => (k in mem ? mem[k] : null),
      setItem: (k: string, v: string) => { mem[k] = v; },
      removeItem: (k: string) => { delete mem[k]; },
    };
    const seed = transactSave(mockStorage, DEFAULT_SAVE, (b) => txCompleteModule(b, 'B06', 1));
    const draftA = transactSave(mockStorage, seed.save, (b) =>
      txSaveCrisisDraft(b, 'SYN-C3', {
        draftRevision: 0,
        selectedIndependentVar: 'canopyHeatSharePct',
        trialA: snap20A,
        trialB: snap60,
        citations: validCitations20_60,
        recommendationId: 'balanced_60_70',
        reasoningText: validBalanced.submission!.reasoningText,
      })
    );
    // Tab B replaces Trial B with 80% before either has completed
    const draftB = transactSave(mockStorage, draftA.save, (b) =>
      txSaveCrisisDraft(b, 'SYN-C3', {
        ...draftA.save.crisisEvidenceDrafts!['SYN-C3'],
        trialB: snap80B,
        recommendationId: 'peak_yield_80',
      })
    );
    // Tab A tries to submit older 20%/60% draft -> staleDraftConflict, 0 XP, 80% draft intact, incomplete
    const staleFirst = await commitSaveTransaction({
      storage: mockStorage,
      mutators: [(b) => txSubmitCrisisEvidence(b, 'SYN-C3', validBalanced.submission!)],
    });
    if (
      !staleFirst.staleDraftConflict ||
      staleFirst.awardedXp !== 0 ||
      staleFirst.save.completedSyntheses.includes('SYN-C3') ||
      staleFirst.save.crisisEvidenceDrafts?.['SYN-C3']?.trialB?.settings.canopyHeatSharePct !== 80 ||
      staleFirst.save.xp !== 120
    ) {
      fail(`Round 2 Fix 2 stale pre-award submission must fail cleanly: ${JSON.stringify(staleFirst)}`);
    }

    // Educator Mode preview awards 0 XP and preserves learner 80% draft
    const eduRes = await commitSaveTransaction({
      storage: mockStorage,
      mutators: [
        (b) => txSubmitCrisisEvidence(b, 'SYN-C3', validBalanced.submission!, { isEducatorMode: true }),
      ],
    });
    if (eduRes.awardedXp !== 0 || !eduRes.educatorPreview || eduRes.save.xp !== 120) {
      fail(`Round 2 Educator Mode must award 0 assessed XP: ${JSON.stringify(eduRes)}`);
    }

    // Now submit valid updated 80% comparison matching current draftRevision -> +300 XP once (total 420)
    const currentDraft = draftB.save.crisisEvidenceDrafts!['SYN-C3'];
    const validPeak = validateSynC3Submission({
      draftRevision: currentDraft.draftRevision,
      selectedIndependentVar: 'canopyHeatSharePct',
      trialA: currentDraft.trialA,
      trialB: currentDraft.trialB,
      citations: {
        A: validCitations20_60.A,
        B: {
          plant: { trialId: 'B', trialRevision: currentDraft.trialB!.revision, metric: 'photosynthesisRate', valueText: '58.0', unit: '/min' },
          power: { trialId: 'B', trialRevision: currentDraft.trialB!.revision, metric: 'extDesalKw', valueText: '40.0', unit: 'kW' },
        },
      },
      recommendationId: 'peak_yield_80',
      reasoningText: 'Trial A (20%) reaches only 12.2 /min at 10.0 kW; Trial B (80%) peaks at 58.0 /min and 28.0 °C with 40.0 kW electric boiler power while keeping distillate at 0.12 g/L.',
    });
    if (!validPeak.valid || !validPeak.submission) {
      fail(`Round 2 updated 80% submission invalid: ${JSON.stringify(validPeak)}`);
    }
    const finalCommit = await commitSaveTransaction({
      storage: mockStorage,
      mutators: [(b) => txSubmitCrisisEvidence(b, 'SYN-C3', validPeak.submission!)],
    });
    if (finalCommit.awardedXp !== 300 || finalCommit.save.xp !== 420 || !finalCommit.save.completedSyntheses.includes('SYN-C3')) {
      fail(`Round 2 final updated commit failed: ${JSON.stringify(finalCommit)}`);
    }
    const replayCommit = await commitSaveTransaction({
      storage: mockStorage,
      mutators: [(b) => txSubmitCrisisEvidence(b, 'SYN-C3', validBalanced.submission!)],
    });
    if (replayCommit.awardedXp !== 0 || !replayCommit.alreadyCompleted || replayCommit.save.xp !== 420) {
      fail(`Round 2 replay must award 0 extra XP: ${JSON.stringify(replayCommit)}`);
    }
  }

  console.log(
    `PASS: Verified 45 IGCSE modules (135+ quiz Qs, ${REQUIRED_SYLLABUS_TERMS.length} syllabus checkpoints), ${SYNAPSE_LINKS.length} Synapse links, ${SYNTHESIS_QUESTS.length} Synthesis crises, Round 1 (Findings 1-4 + commit concurrency + P04) & Round 2 (SYN-C3-v2.0) regressions. 3D detail min=${minLabMeshes} meshes / ${minLabVerts} verts per lab; Overworld=${worldStats.meshes} meshes / ${worldStats.vertices} verts.`
  );
}

void verify();
