import React, { useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  Compass,
  Flame,
  MapPin,
  Moon,
  Network,
  Radar,
  Sun,
  Sunset,
  Unlock,
  Volume2,
  VolumeX,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import {
  ALL_MODULES,
  DISTRICT_MAP,
  DISTRICTS,
  SYNTHESIS_QUESTS,
  getModuleById,
  getModulesByDistrict,
  getSynthesesByDistrict,
} from '../data';
import { DistrictId, RewardResult, ScannerLandmark, TimeOfDay } from '../types/science';
import { getScientistRank } from '../state/useGameStore';
import { NearbyPrompt } from '../world/OverworldCanvas';

interface HUDProps {
  activeDistrict: DistrictId;
  completedModules: string[];
  coreCompletedModules: string[];
  completedSyntheses: string[];
  xp: number;
  timeOfDay: TimeOfDay;
  muted: boolean;
  educatorUnlockAll: boolean;
  nearby: NearbyPrompt | null;
  activeLandmark: ScannerLandmark | null;
  lastScanReward: RewardResult | null;
  onFastTravel: (id: DistrictId) => void;
  onTriggerScanner: () => void;
  onOpenNexus: () => void;
  onOpenCodex: () => void;
  onOpenModule: (id: string) => void;
  onOpenSynthesis: (id: string) => void;
  onCycleTime: () => void;
  onToggleMute: () => void;
  onToggleEducator: () => void;
  onDismissLandmark: () => void;
}

export const HUD: React.FC<HUDProps> = ({
  activeDistrict,
  completedModules,
  coreCompletedModules,
  completedSyntheses,
  xp,
  timeOfDay,
  muted,
  educatorUnlockAll,
  nearby,
  activeLandmark,
  lastScanReward,
  onFastTravel,
  onTriggerScanner,
  onOpenNexus,
  onOpenCodex,
  onOpenModule,
  onOpenSynthesis,
  onCycleTime,
  onToggleMute,
  onToggleEducator,
  onDismissLandmark,
}) => {
  const [drawerOpen, setDrawerOpen] = useState(true);
  const district = DISTRICT_MAP[activeDistrict];
  const districtMods = getModulesByDistrict(activeDistrict);
  const districtSyns = getSynthesesByDistrict(activeDistrict);
  const totalPct = Math.round(
    ((completedModules.length + completedSyntheses.length) /
      (ALL_MODULES.length + SYNTHESIS_QUESTS.length)) *
      100
  );

  const nearbyLabel = (() => {
    if (!nearby) return null;
    if (nearby.kind === 'module') {
      const m = getModuleById(nearby.id);
      return m ? `${m.id}: ${m.questTitle}` : nearby.id;
    }
    if (nearby.kind === 'synthesis') {
      const s = SYNTHESIS_QUESTS.find((q) => q.id === nearby.id);
      return s ? `CRISIS: ${s.title}` : nearby.id;
    }
    return 'Field Scanner Landmark';
  })();

  return (
    <div className="fixed inset-0 z-20 pointer-events-none flex flex-col justify-between p-2.5 sm:p-4">
      {/* Top Bar */}
      <div className="flex flex-wrap items-start justify-between gap-2 sm:gap-3">
        {/* Top-Left: District Compass & Mastery */}
        <div className="pointer-events-auto glass-panel rounded-2xl px-3.5 sm:px-4 py-2.5 sm:py-3 min-w-[230px] sm:min-w-[280px] max-w-sm">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2 min-w-0">
              <span
                className="w-2.5 h-2.5 rounded-full animate-pulse shrink-0"
                style={{ backgroundColor: district.accentHex }}
              />
              <span className="font-display font-bold text-xs sm:text-sm text-white truncate">
                {district.name}
              </span>
            </div>
            <span className="font-mono-tech text-[11px] px-2 py-0.5 rounded-full bg-sky-500/15 text-sky-300 border border-sky-400/30 shrink-0">
              {xp} XP
            </span>
          </div>
          <div className="flex items-center justify-between gap-3 text-[11px] text-slate-400 mt-1">
            <span className="truncate">{getScientistRank(xp)}</span>
            <span className="font-mono-tech text-emerald-400 shrink-0">
              {completedModules.length}/45 Full{coreCompletedModules.length > 0 ? ` (+${coreCompletedModules.length} Core)` : ''} · {completedSyntheses.length}/{SYNTHESIS_QUESTS.length} Crises
            </span>
          </div>
          <div className="mt-2 h-1.5 w-full bg-slate-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-gradient-to-r from-emerald-400 via-sky-400 to-purple-400 transition-all duration-500"
              style={{ width: `${Math.max(4, totalPct)}%` }}
            />
          </div>
        </div>

        {/* Top-Right: Core Systems & Toggles */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 sm:gap-2">
          <button
            id="hud-open-nexus"
            type="button"
            onClick={onOpenNexus}
            aria-label="Open 3D Synapse Nexus"
            className="glass-panel hover:border-purple-400/60 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-purple-200 transition cursor-pointer"
            title="Open 3D Synapse Nexus [N]"
          >
            <Network className="w-4 h-4 text-purple-400" />
            <span>Synapse Nexus</span>
            <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] rounded bg-slate-800 text-slate-400">N</kbd>
          </button>

          <button
            id="hud-open-codex"
            type="button"
            onClick={onOpenCodex}
            aria-label="Open IGCSE Module Catalogue"
            className="glass-panel hover:border-sky-400/60 px-3 py-2 sm:px-3.5 sm:py-2.5 rounded-xl flex items-center gap-2 text-xs font-semibold text-sky-200 transition cursor-pointer"
            title="Open IGCSE Module Catalogue [C]"
          >
            <BookOpen className="w-4 h-4 text-sky-400" />
            <span>IGCSE Codex</span>
            <kbd className="hidden sm:inline px-1.5 py-0.5 text-[10px] rounded bg-slate-800 text-slate-400">C</kbd>
          </button>

          <button
            type="button"
            onClick={onCycleTime}
            aria-label={`Cycle Harbor lighting (current: ${timeOfDay})`}
            className="glass-panel hover:border-amber-400/50 p-2 sm:p-2.5 rounded-xl text-slate-200 transition cursor-pointer"
            title={`Atmosphere: ${timeOfDay}`}
          >
            {timeOfDay === 'day' ? (
              <Sun className="w-4 h-4 text-amber-300" />
            ) : timeOfDay === 'sunset' ? (
              <Sunset className="w-4 h-4 text-orange-400" />
            ) : (
              <Moon className="w-4 h-4 text-indigo-300" />
            )}
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            aria-label={muted ? 'Unmute Audio' : 'Mute Audio'}
            aria-pressed={muted}
            className="glass-panel hover:border-slate-500 p-2 sm:p-2.5 rounded-xl text-slate-200 transition cursor-pointer"
            title={muted ? 'Unmute Audio' : 'Mute Audio'}
          >
            {muted ? <VolumeX className="w-4 h-4 text-slate-500" /> : <Volume2 className="w-4 h-4 text-emerald-400" />}
          </button>

          <button
            type="button"
            onClick={onToggleEducator}
            aria-label={educatorUnlockAll ? 'Educator Mode: All Crises Open' : 'Enable Educator Mode'}
            aria-pressed={educatorUnlockAll}
            className={`glass-panel px-2.5 sm:px-3 py-2 sm:py-2.5 rounded-xl flex items-center gap-1.5 text-xs font-medium transition cursor-pointer ${
              educatorUnlockAll ? 'border-amber-400/60 text-amber-300' : 'text-slate-300'
            }`}
            title="Educator Mode: Unlock all Synthesis Crises immediately for classroom demos"
          >
            <Unlock className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">{educatorUnlockAll ? 'Educator: All Open' : 'Educator Mode'}</span>
          </button>
        </div>
      </div>

      {/* Middle Layer: Left District Quest Tracker + Right Scanner Discovery Card */}
      <div className="flex items-start justify-between gap-3 my-auto py-2 min-h-0">
        <div className="pointer-events-auto glass-panel rounded-2xl w-64 sm:w-72 overflow-hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen((v) => !v)}
            aria-expanded={drawerOpen}
            className="w-full px-3.5 sm:px-4 py-2.5 flex items-center justify-between text-left border-b border-slate-700/50 hover:bg-slate-800/40 cursor-pointer"
          >
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400">Active District Quests</div>
              <div className="text-xs font-semibold text-white">{district.mentorName}</div>
            </div>
            {drawerOpen ? <ChevronUp className="w-4 h-4 text-slate-400" /> : <ChevronDown className="w-4 h-4 text-slate-400" />}
          </button>

          {drawerOpen && (
            <div className="p-2.5 max-h-[38vh] sm:max-h-[46vh] overflow-y-auto custom-scroll space-y-1.5">
              {districtMods.map((mod) => {
                const doneFull = completedModules.includes(mod.id);
                const doneCore = !doneFull && coreCompletedModules.includes(mod.id);
                const dotColor =
                  mod.discipline === 'biology'
                    ? 'bg-emerald-400'
                    : mod.discipline === 'chemistry'
                    ? 'bg-sky-400'
                    : 'bg-purple-400';
                return (
                  <button
                    key={mod.id}
                    type="button"
                    onClick={() => onOpenModule(mod.id)}
                    className="w-full text-left px-2.5 py-2 rounded-xl bg-slate-900/60 hover:bg-slate-800/80 border border-slate-700/40 hover:border-sky-400/40 transition flex items-start gap-2 cursor-pointer"
                  >
                    <span className={`w-2 h-2 rounded-full mt-1.5 shrink-0 ${dotColor}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-mono-tech text-[10px] text-slate-400">{mod.id}</span>
                        {doneFull ? (
                          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                        ) : doneCore ? (
                          <span className="text-[9px] font-mono-tech text-sky-300">CORE</span>
                        ) : null}
                      </div>
                      <div className="text-xs font-medium text-slate-100 truncate">{mod.questTitle}</div>
                    </div>
                  </button>
                );
              })}

              {districtSyns.map((syn) => {
                const done = completedSyntheses.includes(syn.id);
                return (
                  <button
                    key={syn.id}
                    type="button"
                    onClick={() => onOpenSynthesis(syn.id)}
                    className="w-full text-left px-2.5 py-2 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/35 transition flex items-start gap-2 cursor-pointer"
                  >
                    <Flame className="w-3.5 h-3.5 text-amber-400 mt-0.5 shrink-0" />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-tech text-[10px] text-amber-300">SYNTHESIS CRISIS</span>
                        {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />}
                      </div>
                      <div className="text-xs font-semibold text-amber-100 truncate">{syn.title}</div>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Right: Field Scanner Tri-Science Landmark Card */}
        {activeLandmark && (
          <div className="pointer-events-auto glass-panel rounded-2xl p-4 w-72 sm:w-80 border-cyan-400/40 animate-in fade-in">
            <div className="flex items-center justify-between mb-2">
              <div className="flex items-center gap-2 text-cyan-300 text-xs font-bold uppercase tracking-wider">
                <Radar className="w-4 h-4" />
                <span>Tri-Science Field Scan</span>
              </div>
              <button
                type="button"
                onClick={onDismissLandmark}
                aria-label="Close Tri-Science Field Scan card"
                className="text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-white">{activeLandmark.name}</h3>
              {lastScanReward && (
                <span
                  className={`text-[10px] font-mono-tech px-2 py-0.5 rounded-full shrink-0 ${
                    !lastScanReward.persisted
                      ? 'bg-rose-500/25 text-rose-200 border border-rose-400/50'
                      : lastScanReward.alreadyCompleted
                      ? 'bg-slate-800 text-slate-300'
                      : 'bg-emerald-500/20 text-emerald-300'
                  }`}
                >
                  {!lastScanReward.persisted
                    ? 'Save Failed (Pending Retry)'
                    : lastScanReward.alreadyCompleted
                    ? 'Logged (+0 XP)'
                    : `+${lastScanReward.awardedXp} XP`}
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400 mb-3">{activeLandmark.everydayObject}</p>
            <div className="space-y-2 text-xs">
              <div className="p-2 rounded-lg bg-emerald-500/10 border border-emerald-500/25">
                <span className="font-bold text-emerald-400">Bio: </span>
                <span className="text-slate-200">{activeLandmark.bioNote}</span>
              </div>
              <div className="p-2 rounded-lg bg-sky-500/10 border border-sky-500/25">
                <span className="font-bold text-sky-400">Chem: </span>
                <span className="text-slate-200">{activeLandmark.chemNote}</span>
              </div>
              <div className="p-2 rounded-lg bg-purple-500/10 border border-purple-500/25">
                <span className="font-bold text-purple-400">Phys: </span>
                <span className="text-slate-200">{activeLandmark.physNote}</span>
              </div>
            </div>
            <div className="mt-3 flex flex-wrap gap-1.5">
              {activeLandmark.linkedModuleIds.map((id) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => onOpenModule(id)}
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-sky-500/20 border border-slate-600 text-[11px] font-mono-tech text-sky-300 cursor-pointer"
                >
                  Open {id} →
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Bar: Nearby Interaction Prompt + District Fast-Travel + Scanner */}
      <div className="flex flex-col items-center gap-2">
        {nearby && nearbyLabel && (
          <button
            type="button"
            onClick={() => {
              if (nearby.kind === 'module') onOpenModule(nearby.id);
              else if (nearby.kind === 'synthesis') onOpenSynthesis(nearby.id);
              else onTriggerScanner();
            }}
            className="pointer-events-auto glass-panel border-sky-400/60 px-4 sm:px-5 py-2 sm:py-2.5 rounded-full flex items-center gap-2.5 text-xs sm:text-sm font-semibold text-white shadow-lg shadow-sky-500/20 animate-pulse-glow cursor-pointer"
          >
            <kbd className="px-2 py-0.5 rounded bg-sky-500 text-slate-950 font-bold text-xs">E</kbd>
            <span>Enter {nearbyLabel}</span>
          </button>
        )}

        <div className="pointer-events-auto glass-panel rounded-2xl px-2.5 sm:px-3 py-1.5 sm:py-2 flex flex-wrap items-center justify-center gap-1 sm:gap-1.5">
          {DISTRICTS.map((d) => {
            const active = d.id === activeDistrict;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => onFastTravel(d.id)}
                aria-label={`Fast travel to ${d.name} [${d.index}]`}
                className={`px-2.5 sm:px-3 py-1.5 rounded-xl text-xs font-medium flex items-center gap-1.5 transition cursor-pointer ${
                  active
                    ? 'bg-slate-800 text-white border border-sky-400/50'
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800/50'
                }`}
              >
                <span className="font-mono-tech text-[10px] opacity-70">[{d.index}]</span>
                <MapPin className="w-3 h-3" style={{ color: d.accentHex }} />
                <span className="hidden md:inline">{d.name.split('&')[0].trim()}</span>
              </button>
            );
          })}

          <div className="w-px h-5 bg-slate-700 mx-1" />

          <button
            type="button"
            onClick={onTriggerScanner}
            aria-label="Scan nearby Tri-Science Field Landmark"
            className="px-3 py-1.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-200 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
            title="Pulse Tri-Science Field Scanner [F]"
          >
            <Compass className="w-3.5 h-3.5 text-cyan-400" />
            <span>Scan</span>
            <kbd className="text-[10px] opacity-75">F</kbd>
          </button>
        </div>
      </div>
    </div>
  );
};
