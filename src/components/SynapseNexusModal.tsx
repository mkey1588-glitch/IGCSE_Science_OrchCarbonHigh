import React, { useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Flame, Network, X } from 'lucide-react';
import { ALL_MODULES, SYNTHESIS_QUESTS, getLinksForModule, getModuleById } from '../data';
import { SynapseNexusCanvas } from '../world/SynapseNexusCanvas';
import { useAccessibleDialog } from './useAccessibleDialog';

interface SynapseNexusModalProps {
  completedModules: string[];
  coreCompletedModules?: string[];
  completedSyntheses: string[];
  educatorUnlockAll: boolean;
  suspended?: boolean;
  onLaunchModule: (moduleId: string) => void;
  onLaunchSynthesis: (synthesisId: string) => void;
  onClose: () => void;
}

export const SynapseNexusModal: React.FC<SynapseNexusModalProps> = ({
  completedModules,
  coreCompletedModules = [],
  completedSyntheses,
  educatorUnlockAll,
  suspended = false,
  onLaunchModule,
  onLaunchSynthesis,
  onClose,
}) => {
  const [selectedId, setSelectedId] = useState<string>('B06');
  const selectedMod = getModuleById(selectedId) ?? ALL_MODULES[0];
  const links = useMemo(() => getLinksForModule(selectedMod.id), [selectedMod.id]);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  useAccessibleDialog({
    dialogRef,
    isOpen: true,
    suspended,
    onClose,
    initialFocusRef: closeBtnRef,
    fallbackReturnFocusSelector: '#hud-open-nexus',
  });

  return (
    <div
      hidden={suspended}
      className="fixed inset-0 z-40 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4 md:p-5"
    >
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="nexus-modal-title"
        tabIndex={-1}
        className="glass-panel w-full max-w-7xl h-[92vh] rounded-3xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3.5 border-b border-slate-700/60 flex items-center justify-between gap-3 bg-slate-900/60 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Network className="w-5 h-5 text-purple-400 shrink-0" />
            <div className="min-w-0">
              <h2 id="nexus-modal-title" className="text-sm sm:text-base md:text-lg font-bold text-white truncate">
                The 3D Synapse Nexus — Cross-Disciplinary Knowledge Web
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">
                Top Ring: Biology (21) · Middle Ring: Chemistry (12) · Bottom Ring: Physics (12) · Drag to rotate or pick node below
              </p>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label="Close 3D Synapse Nexus"
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 overflow-y-auto lg:overflow-hidden custom-scroll">
          {/* 3D Constellation Viewport */}
          <div className="lg:col-span-7 relative bg-[#050814] border-b lg:border-b-0 lg:border-r border-slate-700/60 min-h-[240px] lg:min-h-[280px]">
            <SynapseNexusCanvas
              completedModules={completedModules}
              selectedModuleId={selectedMod.id}
              onSelectModule={setSelectedId}
            />
            <div className="absolute bottom-3 left-3 flex flex-wrap gap-2 pointer-events-none">
              <span className="px-2.5 py-1 rounded-full text-[11px] bg-emerald-500/20 border border-emerald-400/40 text-emerald-300">
                ● Biology (B01–B21)
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] bg-sky-500/20 border border-sky-400/40 text-sky-300">
                ● Chemistry (C01–C12)
              </span>
              <span className="px-2.5 py-1 rounded-full text-[11px] bg-purple-500/20 border border-purple-400/40 text-purple-300">
                ● Physics (P01–P12)
              </span>
            </div>
          </div>

          {/* Right Inspector: Selected Node Bridges + 12 Synthesis Crises */}
          <div className="lg:col-span-5 lg:overflow-y-auto custom-scroll p-4 space-y-4 bg-slate-900/45">
            <div className="glass-card rounded-2xl p-3">
              <label htmlFor="nexus-node-select" className="block text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                Inspect Module Node (Keyboard Selector)
              </label>
              <select
                id="nexus-node-select"
                value={selectedMod.id}
                onChange={(e) => setSelectedId(e.target.value)}
                aria-label="Inspect Synapse Nexus module node"
                className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
              >
                {ALL_MODULES.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id} — {m.title}
                  </option>
                ))}
              </select>
            </div>

            <div className="glass-card rounded-2xl p-4">
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <span className="font-mono-tech text-xs px-2 py-0.5 rounded bg-sky-500/20 text-sky-300">
                  {selectedMod.id} · {selectedMod.discipline.toUpperCase()}
                </span>
                {completedModules.includes(selectedMod.id) ? (
                  <span className="text-xs text-emerald-400 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Mastered (Full)
                  </span>
                ) : coreCompletedModules.includes(selectedMod.id) ? (
                  <span className="text-xs text-sky-300 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Core Only
                  </span>
                ) : null}
              </div>
              <h3 className="text-base font-bold text-white">{selectedMod.title}</h3>
              <p className="text-xs text-slate-300 mt-1 mb-3">{selectedMod.everydayScenario}</p>
              <button
                type="button"
                onClick={() => onLaunchModule(selectedMod.id)}
                className="w-full py-2 px-3 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <span className="truncate">Open 3D Lab: {selectedMod.questTitle}</span>
                <ArrowRight className="w-4 h-4 shrink-0" />
              </button>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                Connected Science Bridges ({links.length})
              </div>
              {links.map((l) => {
                const otherId = l.fromId === selectedMod.id ? l.toId : l.fromId;
                const other = getModuleById(otherId);
                return (
                  <div
                    key={l.id}
                    className="glass-card rounded-xl p-3 flex items-start justify-between gap-2"
                  >
                    <div>
                      <div className="text-xs font-semibold text-white">{l.title}</div>
                      <div className="text-[11px] text-slate-400 mt-0.5">{l.everydayExample}</div>
                    </div>
                    {other && (
                      <button
                        type="button"
                        onClick={() => setSelectedId(other.id)}
                        aria-label={`Select connected node ${other.id}: ${other.title}`}
                        className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-purple-500/30 text-[11px] font-mono-tech text-purple-300 shrink-0 cursor-pointer"
                      >
                        {other.id}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>

            <div className="space-y-2 pt-2 border-t border-slate-700/50">
              <div className="text-xs font-bold uppercase tracking-wider text-amber-400 flex items-center gap-1.5">
                <Flame className="w-4 h-4" /> {SYNTHESIS_QUESTS.length} Synapse Synthesis Town Crises
              </div>
              <div className="grid grid-cols-1 gap-2">
                {SYNTHESIS_QUESTS.map((syn) => {
                  const done = completedSyntheses.includes(syn.id);
                  const unlocked =
                    educatorUnlockAll ||
                    syn.requiredModuleIds.some((id) => completedModules.includes(id)) ||
                    completedModules.length >= 2;
                  return (
                    <button
                      key={syn.id}
                      type="button"
                      onClick={() => onLaunchSynthesis(syn.id)}
                      className="text-left p-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-400/30 transition flex items-center justify-between gap-2 cursor-pointer"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-tech text-[10px] text-amber-300">
                            {syn.requiredModuleIds.join(' + ')}
                          </span>
                          {!unlocked && (
                            <span className="text-[10px] text-slate-400">(Recommended: 2+ labs)</span>
                          )}
                        </div>
                        <div className="text-xs font-semibold text-white truncate">{syn.title}</div>
                      </div>
                      {done ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                      ) : (
                        <ArrowRight className="w-4 h-4 text-amber-300 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
