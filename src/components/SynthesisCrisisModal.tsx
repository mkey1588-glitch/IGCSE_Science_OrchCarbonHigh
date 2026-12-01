import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Link2, Sparkles, X } from 'lucide-react';
import { RewardResult, SynthesisQuest } from '../types/science';
import { getModuleById } from '../data';
import { evaluateSynthesisSimulation } from '../simulation/scienceMath';
import { createLabSceneController } from '../simulation/renderers/labSceneFactory';
import { disposeObjectTree } from '../simulation/renderers/labUtils';
import { LiveTelemetryChart } from './LiveTelemetryChart';
import { audioEngine } from '../audio/audioEngine';
import { useAccessibleDialog } from './useAccessibleDialog';

interface SynthesisCrisisModalProps {
  quest: SynthesisQuest;
  isCompleted: boolean;
  onComplete: (synthesisId: string) => Promise<RewardResult> | RewardResult;
  onClose: () => void;
}

export const SynthesisCrisisModal: React.FC<SynthesisCrisisModalProps> = ({
  quest,
  isCompleted,
  onComplete,
  onClose,
}) => {
  const candidates = useMemo(() => {
    const all = [...quest.requiredModuleIds, ...quest.distractorModuleIds];
    return all.sort();
  }, [quest]);

  const [selectedIds, setSelectedIds] = useState<string[]>(isCompleted ? [...quest.requiredModuleIds] : []);
  const [phase, setPhase] = useState<'loom' | 'sim'>(isCompleted ? 'sim' : 'loom');
  const [loomError, setLoomError] = useState<string | null>(null);
  const [resolutionOutcome, setResolutionOutcome] = useState<RewardResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const defaultParams = useMemo(
    () => Object.fromEntries(quest.controls.map((c) => [c.id, c.defaultValue])),
    [quest]
  );
  const [params, setParams] = useState<Record<string, number>>(defaultParams);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const firstSliderRef = useRef<HTMLInputElement>(null);

  useAccessibleDialog({
    dialogRef,
    isOpen: true,
    onClose,
    initialFocusRef: closeBtnRef,
  });

  useEffect(() => {
    setSelectedIds(isCompleted ? [...quest.requiredModuleIds] : []);
    setPhase(isCompleted ? 'sim' : 'loom');
    setLoomError(null);
    setResolutionOutcome(null);
    setParams(defaultParams);
    // Only reset modal state when switching to a different crisis quest; do NOT reset when `isCompleted` flips true upon resolution.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quest.id]);

  const sim = useMemo(() => evaluateSynthesisSimulation(quest.id, params), [quest.id, params]);

  // 3D Reactor Canvas in Phase 2
  const hostRef = useRef<HTMLDivElement>(null);
  const simRef = useRef(sim);
  simRef.current = sim;

  useEffect(() => {
    if (phase !== 'sim') return;
    firstSliderRef.current?.focus({ preventScroll: true });
    const host = hostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070b18);
    const camera = new THREE.PerspectiveCamera(44, host.clientWidth / Math.max(1, host.clientHeight), 0.1, 100);
    camera.position.set(4.5, 4.0, 5.5);
    camera.lookAt(0, 1.5, 0);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    host.appendChild(renderer.domElement);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.8));
    const key = new THREE.DirectionalLight(0xffffff, 1.4);
    key.position.set(5, 8, 5);
    scene.add(key);

    const controller = createLabSceneController(quest.id, params, simRef.current);
    scene.add(controller.group);

    let rafId = 0;
    let last = performance.now();
    let elapsed = 0;
    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - last) / 1000, 0.05);
      last = now;
      elapsed += dt;
      controller.tick(dt, elapsed, simRef.current);
      renderer.render(scene, camera);
    };
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      disposeObjectTree(scene);
      renderer.dispose();
      if (renderer.domElement.parentNode === host) host.removeChild(renderer.domElement);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, quest.id]);

  const toggleCandidate = (id: string) => {
    audioEngine.playClick();
    setLoomError(null);
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : prev.length < 3 ? [...prev, id] : prev
    );
  };

  const verifyLoom = () => {
    const reqSet = new Set(quest.requiredModuleIds);
    const ok = selectedIds.length === 3 && selectedIds.every((id) => reqSet.has(id));
    if (ok) {
      audioEngine.playTargetLocked();
      setPhase('sim');
    } else {
      audioEngine.playClick();
      setLoomError(
        `Hint: Wire the 3 exact sciences driving this emergency (${quest.requiredModuleIds
          .map((id) => getModuleById(id)?.discipline.toUpperCase())
          .join(' + ')}).`
      );
    }
  };

  const handleResolveCrisis = async () => {
    if (!sim.goalMet || isSubmitting) return;
    setIsSubmitting(true);
    try {
      audioEngine.playVictoryFanfare();
      const res = await onComplete(quest.id);
      setResolutionOutcome(res);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-2 sm:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="crisis-modal-title"
        tabIndex={-1}
        className="glass-panel w-full max-w-5xl max-h-[92vh] rounded-3xl overflow-hidden flex flex-col border-amber-400/35"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-700/60 flex items-center justify-between gap-3 bg-amber-500/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Flame className="w-6 h-6 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-mono-tech uppercase tracking-wider text-amber-300 truncate">
                Synapse Synthesis Town Crisis · Caller: {quest.npcCaller}
              </div>
              <h2 id="crisis-modal-title" className="text-base sm:text-lg font-bold text-white truncate">
                {quest.title}
              </h2>
            </div>
          </div>
          <button
            ref={closeBtnRef}
            type="button"
            onClick={onClose}
            aria-label={`Close ${quest.title} crisis dialog`}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 min-h-0 overflow-y-auto custom-scroll p-4 sm:p-6 space-y-5">
          <div className="glass-card rounded-2xl p-4 border-amber-400/30">
            <p className="text-sm text-slate-100 leading-relaxed">{quest.crisisScenario}</p>
          </div>

          {phase === 'loom' ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-bold text-sky-300 flex items-center gap-2">
                  <Link2 className="w-4 h-4" /> Phase 1: Wire the 3 Interconnected Science Modules ({selectedIds.length}/3)
                </h3>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3" role="group" aria-label="Candidate science modules to wire">
                {candidates.map((id) => {
                  const mod = getModuleById(id);
                  if (!mod) return null;
                  const picked = selectedIds.includes(id);
                  return (
                    <button
                      key={id}
                      type="button"
                      aria-pressed={picked}
                      onClick={() => toggleCandidate(id)}
                      className={`p-3.5 rounded-2xl text-left border transition cursor-pointer ${
                        picked
                          ? 'bg-amber-500/20 border-amber-400 text-white shadow-lg shadow-amber-500/15'
                          : 'bg-slate-900/60 border-slate-700/60 text-slate-300 hover:border-slate-500'
                      }`}
                    >
                      <div className="flex items-center justify-between mb-1">
                        <span className="font-mono-tech text-xs font-bold text-sky-300">{mod.id}</span>
                        <span className="text-[10px] uppercase text-slate-400">{mod.discipline}</span>
                      </div>
                      <div className="text-xs font-semibold text-white">{mod.title}</div>
                    </button>
                  );
                })}
              </div>

              {loomError && (
                <div role="status" className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
                  {loomError}
                </div>
              )}

              <button
                type="button"
                onClick={verifyLoom}
                disabled={selectedIds.length !== 3}
                className={`w-full py-3 rounded-xl font-bold text-sm transition ${
                  selectedIds.length === 3
                    ? 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 hover:brightness-110 cursor-pointer'
                    : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                }`}
              >
                Engage Coupled 3-Science Synthesis Simulator →
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-6 space-y-3">
                <div ref={hostRef} className="w-full h-56 sm:h-64 rounded-2xl overflow-hidden border border-slate-700/60" />
                <div className="glass-card rounded-2xl p-4">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400 mb-1">
                    Cross-Disciplinary Causal Chain
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{quest.causalChainExplanation}</p>
                </div>
              </div>

              <div className="lg:col-span-6 space-y-4">
                <div
                  className={`p-3.5 rounded-2xl border ${
                    sim.goalMet
                      ? 'bg-emerald-500/15 border-emerald-400/50'
                      : 'bg-slate-800/60 border-slate-700/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-white mb-1">
                    <span>{sim.goalMet ? 'Town Crisis Stabilised!' : 'Synthesis Target'}</span>
                    <span className="font-mono-tech text-amber-300">{sim.goalProgress}%</span>
                  </div>
                  <p className="text-xs text-slate-200">{quest.targetDescription}</p>
                  <p className="text-[11px] text-amber-300 mt-1.5">{sim.scientificFeedback}</p>
                </div>

                <div className="glass-card rounded-2xl p-4 space-y-3">
                  {quest.controls.map((c, idx) => {
                    const inputId = `crisis-control-${quest.id}-${c.id}`;
                    const currentVal = params[c.id] ?? c.defaultValue;
                    const accessibleName = c.unit ? `${c.label} (${c.unit})` : c.label;
                    const formattedVal = `${currentVal}${c.unit ? ` ${c.unit}` : ''}`;
                    return (
                      <div key={c.id} className="space-y-1">
                        <div className="flex justify-between text-xs gap-2">
                          <label htmlFor={inputId} className="text-slate-200 font-medium">
                            {accessibleName}
                          </label>
                          <span className="font-mono-tech text-amber-300 shrink-0">
                            {formattedVal}
                          </span>
                        </div>
                        <input
                          ref={idx === 0 ? firstSliderRef : undefined}
                          id={inputId}
                          type="range"
                          min={c.min}
                          max={c.max}
                          step={c.step}
                          value={currentVal}
                          aria-label={accessibleName}
                          aria-valuetext={formattedVal}
                          onChange={(e) => setParams((p) => ({ ...p, [c.id]: Number(e.target.value) }))}
                          className="w-full sci-slider"
                        />
                      </div>
                    );
                  })}
                </div>

                <LiveTelemetryChart graph={sim.graph} accentColor="#f59e0b" />

                {resolutionOutcome && (
                  <div
                    role={resolutionOutcome.persisted ? 'status' : 'alert'}
                    className={`p-3 rounded-xl border text-xs flex items-center justify-between gap-3 ${
                      resolutionOutcome.persisted
                        ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                        : 'bg-rose-500/20 border-rose-400/60 text-rose-100'
                    }`}
                  >
                    <span>
                      {!resolutionOutcome.persisted
                        ? `Progress could not be durably saved (${resolutionOutcome.storageError ?? 'browser storage error'}). Unsaved (+${resolutionOutcome.awardedXp} XP durably committed yet — click Retry Save above once storage recovers).`
                        : resolutionOutcome.alreadyCompleted
                        ? 'Already resolved — replay verified (+0 XP additional).'
                        : `Town crisis resolved! (+${resolutionOutcome.awardedXp} XP awarded, durably saved).`}
                    </span>
                    <button
                      type="button"
                      onClick={onClose}
                      className="px-3 py-1.5 rounded-lg bg-emerald-500 text-slate-950 font-bold shrink-0 cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                )}

                {!resolutionOutcome && (
                  <button
                    type="button"
                    disabled={!sim.goalMet || isSubmitting}
                    onClick={handleResolveCrisis}
                    className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition ${
                      sim.goalMet
                        ? 'bg-gradient-to-r from-emerald-500 to-amber-400 text-slate-950 hover:brightness-110 cursor-pointer'
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    {sim.goalMet ? (
                      <>
                        <Sparkles className="w-4 h-4" />
                        <span>{isCompleted ? 'Verify Replay (+0 XP)' : 'Resolve Town Crisis (+300 XP)'}</span>
                      </>
                    ) : (
                      <span>Stabilise All 3 Systems Above to Resolve</span>
                    )}
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
