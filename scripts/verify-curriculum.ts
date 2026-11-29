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

  for (const mod of ALL_MODULES) {
    const hasCore = mod.objectives.some((o) => o.tier === 'Core');
    const hasExt = mod.objectives.some((o) => o.tier === 'Extended');
    if (!hasCore || !hasExt) {
      fail(`Module ${mod.id} missing Core or Extended learning objective`);
    }
    if (mod.quiz.length < 2) {
      fail(`Module ${mod.id} needs >= 2 quiz questions`);
    }

    const defaults = Object.fromEntries(mod.controls.map((c) => [c.id, c.defaultValue]));
    const defaultOut = evaluateModuleSimulation(mod.id, defaults);

    if (defaultOut.goalMet) {
      fail(`Module ${mod.id} already has goalMet === true at default values! Player must solve it.`);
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
  }

  console.log(
    `PASS: Verified 45 IGCSE modules (21 Bio, 12 Chem, 12 Phys), ${SYNAPSE_LINKS.length} Synapse links, and 12 Synthesis quests. All defaults unsolved, all goals reachable, zero NaNs.`
  );
}

verify();
