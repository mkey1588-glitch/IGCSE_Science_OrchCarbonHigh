import { useCallback, useEffect, useState } from 'react';
import { DistrictId, GameSaveState, TimeOfDay } from '../types/science';
import { audioEngine } from '../audio/audioEngine';

const STORAGE_KEY = 'synapse_veridia_save_v1';

const DEFAULT_SAVE: GameSaveState = {
  completedModules: [],
  completedSyntheses: [],
  discoveredLandmarks: [],
  activeDistrict: 'kitchen',
  timeOfDay: 'day',
  educatorUnlockAll: false,
  muted: false,
  xp: 0,
  hasStarted: false,
};

function loadInitialSave(): GameSaveState {
  if (typeof window === 'undefined') return DEFAULT_SAVE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_SAVE;
    const parsed = JSON.parse(raw) as Partial<GameSaveState>;
    return {
      ...DEFAULT_SAVE,
      ...parsed,
      completedModules: Array.isArray(parsed.completedModules) ? parsed.completedModules : [],
      completedSyntheses: Array.isArray(parsed.completedSyntheses) ? parsed.completedSyntheses : [],
      discoveredLandmarks: Array.isArray(parsed.discoveredLandmarks) ? parsed.discoveredLandmarks : [],
    };
  } catch {
    return DEFAULT_SAVE;
  }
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
  const [save, setSave] = useState<GameSaveState>(loadInitialSave);

  useEffect(() => {
    audioEngine.setMuted(save.muted);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    } catch {
      // Ignore storage quota errors
    }
  }, [save]);

  const startGame = useCallback(() => {
    audioEngine.startAmbient();
    audioEngine.playTargetLocked();
    setSave((prev) => ({ ...prev, hasStarted: true }));
  }, []);

  const completeModule = useCallback((moduleId: string, bonusMultiplier = 1) => {
    setSave((prev) => {
      if (prev.completedModules.includes(moduleId)) return prev;
      const gained = Math.round(120 * bonusMultiplier);
      return {
        ...prev,
        completedModules: [...prev.completedModules, moduleId],
        xp: prev.xp + gained,
      };
    });
  }, []);

  const completeSynthesis = useCallback((synthesisId: string) => {
    setSave((prev) => {
      if (prev.completedSyntheses.includes(synthesisId)) return prev;
      return {
        ...prev,
        completedSyntheses: [...prev.completedSyntheses, synthesisId],
        xp: prev.xp + 300,
      };
    });
  }, []);

  const discoverLandmark = useCallback((landmarkId: string) => {
    setSave((prev) => {
      if (prev.discoveredLandmarks.includes(landmarkId)) return prev;
      return {
        ...prev,
        discoveredLandmarks: [...prev.discoveredLandmarks, landmarkId],
        xp: prev.xp + 40,
      };
    });
  }, []);

  const setActiveDistrict = useCallback((districtId: DistrictId) => {
    setSave((prev) => (prev.activeDistrict === districtId ? prev : { ...prev, activeDistrict: districtId }));
  }, []);

  const cycleTimeOfDay = useCallback(() => {
    const order: TimeOfDay[] = ['day', 'sunset', 'night'];
    setSave((prev) => {
      const next = order[(order.indexOf(prev.timeOfDay) + 1) % order.length];
      return { ...prev, timeOfDay: next };
    });
  }, []);

  const toggleMuted = useCallback(() => {
    setSave((prev) => ({ ...prev, muted: !prev.muted }));
  }, []);

  const toggleEducatorUnlock = useCallback(() => {
    setSave((prev) => ({ ...prev, educatorUnlockAll: !prev.educatorUnlockAll }));
  }, []);

  const resetProgress = useCallback(() => {
    setSave({ ...DEFAULT_SAVE, hasStarted: true });
  }, []);

  return {
    save,
    startGame,
    completeModule,
    completeSynthesis,
    discoverLandmark,
    setActiveDistrict,
    cycleTimeOfDay,
    toggleMuted,
    toggleEducatorUnlock,
    resetProgress,
  };
}
