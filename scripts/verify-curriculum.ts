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
  txToggleMuted,
} from '../src/state/savePersistence';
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
  if (SYNTHESIS_QUESTS.length !== 12) fail(`Expected 12 Synthesis quests, got ${SYNTHESIS_QUESTS.length}`);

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

    // Same-reward overlap from same empty snapshot -> one +40 XP, one +0 XP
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

  console.log(
    `PASS: Verified 45 IGCSE modules (135+ quiz Qs, ${REQUIRED_SYLLABUS_TERMS.length} syllabus checkpoints), ${SYNAPSE_LINKS.length} Synapse links, 12 Synthesis crises, Round 1 regressions (Findings 1-4 + commit concurrency + P04). 3D detail min=${minLabMeshes} meshes / ${minLabVerts} verts per lab; Overworld=${worldStats.meshes} meshes / ${worldStats.vertices} verts.`
  );
}

void verify();
