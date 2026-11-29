import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { Flame, Link2, Sparkles, X } from 'lucide-react';
import { SynthesisQuest } from '../types/science';
import { getModuleById } from '../data';
import { evaluateSynthesisSimulation } from '../simulation/scienceMath';
import { createLabSceneController } from '../simulation/renderers/labSceneFactory';
import { disposeObjectTree } from '../simulation/renderers/labUtils';
import { LiveTelemetryChart } from './LiveTelemetryChart';
import { audioEngine } from '../audio/audioEngine';

interface SynthesisCrisisModalProps {
  quest: SynthesisQuest;
  isCompleted: boolean;
  onComplete: (synthesisId: string) => void;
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

  const defaultParams = useMemo(
    () => Object.fromEntries(quest.controls.map((c) => [c.id, c.defaultValue])),
    [quest]
  );
  const [params, setParams] = useState<Record<string, number>>(defaultParams);

  useEffect(() => {
    setSelectedIds(isCompleted ? [...quest.requiredModuleIds] : []);
    setPhase(isCompleted ? 'sim' : 'loom');
    setLoomError(null);
    setParams(defaultParams);
  }, [quest.id, isCompleted, defaultParams, quest.requiredModuleIds]);

  const sim = useMemo(() => evaluateSynthesisSimulation(quest.id, params), [quest.id, params]);

  // 3D Reactor Canvas in Phase 2
  const hostRef = useRef<HTMLDivElement>(null);
  const simRef = useRef(sim);
  simRef.current = sim;

  useEffect(() => {
    if (phase !== 'sim') return;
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

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/90 backdrop-blur-md flex items-center justify-center p-4">
      <div className="glass-panel w-full max-w-5xl max-h-[92vh] rounded-3xl overflow-hidden flex flex-col border-amber-400/35">
        <div className="px-6 py-4 border-b border-slate-700/60 flex items-center justify-between bg-amber-500/10">
          <div className="flex items-center gap-3">
            <Flame className="w-6 h-6 text-amber-400" />
            <div>
              <div className="text-[11px] font-mono-tech uppercase tracking-wider text-amber-300">
                Synapse Synthesis Town Crisis · Caller: {quest.npcCaller}
              </div>
              <h2 className="text-lg font-bold text-white">{quest.title}</h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto custom-scroll p-6 space-y-5">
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

              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                {candidates.map((id) => {
                  const mod = getModuleById(id);
                  if (!mod) return null;
                  const picked = selectedIds.includes(id);
                  return (
                    <button
                      key={id}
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
                <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/40 text-xs text-rose-200">
                  {loomError}
                </div>
              )}

              <button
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
                <div ref={hostRef} className="w-full h-64 rounded-2xl overflow-hidden border border-slate-700/60" />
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
                  {quest.controls.map((c) => (
                    <div key={c.id} className="space-y-1">
                      <div className="flex justify-between text-xs">
                        <span className="text-slate-200 font-medium">{c.label}</span>
                        <span className="font-mono-tech text-amber-300">
                          {params[c.id]} {c.unit}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={c.min}
                        max={c.max}
                        step={c.step}
                        value={params[c.id] ?? c.defaultValue}
                        onChange={(e) => setParams((p) => ({ ...p, [c.id]: Number(e.target.value) }))}
                        className="w-full sci-slider"
                      />
                    </div>
                  ))}
                </div>

                <LiveTelemetryChart graph={sim.graph} accentColor="#f59e0b" />

                <button
                  disabled={!sim.goalMet}
                  onClick={() => {
                    audioEngine.playVictoryFanfare();
                    onComplete(quest.id);
                    onClose();
                  }}
                  className={`w-full py-3 rounded-xl font-bold text-sm flex items-center justify-center gap-2 transition ${
                    sim.goalMet
                      ? 'bg-gradient-to-r from-emerald-500 to-amber-400 text-slate-950 hover:brightness-110 cursor-pointer'
                      : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                  }`}
                >
                  {sim.goalMet ? (
                    <>
                      <Sparkles className="w-4 h-4" />
                      <span>{isCompleted ? 'Crisis Resolved (+0 XP Replay)' : 'Resolve Town Crisis (+300 XP)'}</span>
                    </>
                  ) : (
                    <span>Stabilise All 3 Systems Above to Resolve</span>
                  )}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
