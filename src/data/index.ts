import { BIOLOGY_MODULES } from './biologyModules';
import { CHEMISTRY_MODULES } from './chemistryModules';
import { PHYSICS_MODULES } from './physicsModules';
import { DISTRICTS, SCANNER_LANDMARKS } from './districts';
import { SYNAPSE_LINKS, SYNTHESIS_QUESTS } from './synapseNetwork';
import { District, DistrictId, ScienceModule, SynapseLink, SynthesisQuest } from '../types/science';

export const ALL_MODULES: ScienceModule[] = [
  ...BIOLOGY_MODULES,
  ...CHEMISTRY_MODULES,
  ...PHYSICS_MODULES,
];

export const MODULE_MAP: Record<string, ScienceModule> = Object.fromEntries(
  ALL_MODULES.map((m) => [m.id, m])
);

export const DISTRICT_MAP: Record<DistrictId, District> = Object.fromEntries(
  DISTRICTS.map((d) => [d.id, d])
) as Record<DistrictId, District>;

export function getModuleById(id: string): ScienceModule | undefined {
  return MODULE_MAP[id];
}

export function getModulesByDistrict(districtId: DistrictId): ScienceModule[] {
  return ALL_MODULES.filter((m) => m.districtId === districtId);
}

export function getLinksForModule(moduleId: string): SynapseLink[] {
  return SYNAPSE_LINKS.filter((l) => l.fromId === moduleId || l.toId === moduleId);
}

export function getConnectedModuleIds(moduleId: string): string[] {
  const ids = new Set<string>();
  for (const link of SYNAPSE_LINKS) {
    if (link.fromId === moduleId) ids.add(link.toId);
    if (link.toId === moduleId) ids.add(link.fromId);
  }
  return Array.from(ids);
}

export function getSynthesesByDistrict(districtId: DistrictId): SynthesisQuest[] {
  return SYNTHESIS_QUESTS.filter((s) => s.districtId === districtId);
}

export {
  BIOLOGY_MODULES,
  CHEMISTRY_MODULES,
  PHYSICS_MODULES,
  DISTRICTS,
  SCANNER_LANDMARKS,
  SYNAPSE_LINKS,
  SYNTHESIS_QUESTS,
};
