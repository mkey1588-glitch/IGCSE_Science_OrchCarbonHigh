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
} from '../src/simulation/scienceMath';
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

function verify() {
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

  console.log(
    `PASS: Verified 45 IGCSE modules (135+ quiz Qs, ${REQUIRED_SYLLABUS_TERMS.length} syllabus checkpoints), ${SYNAPSE_LINKS.length} Synapse links, 12 Synthesis crises. 3D detail min=${minLabMeshes} meshes / ${minLabVerts} verts per lab; Overworld=${worldStats.meshes} meshes / ${worldStats.vertices} verts.`
  );
}

verify();
