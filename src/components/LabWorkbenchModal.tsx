import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import {
  ArrowRight,
  Award,
  CheckCircle2,
  Eye,
  FlaskConical,
  Link2,
  RotateCcw,
  Sparkles,
  X,
  ZoomIn,
} from 'lucide-react';
import { AssessmentTier, RewardResult, ScienceModule } from '../types/science';
import { getLinksForModule, getModuleById } from '../data';
import { evaluateModuleSimulation } from '../simulation/scienceMath';
import { createLabSceneController } from '../simulation/renderers/labSceneFactory';
import { disposeObjectTree } from '../simulation/renderers/labUtils';
import { applyStudioIBL } from '../graphics/pbrMaterials';
import { LiveTelemetryChart } from './LiveTelemetryChart';
import { audioEngine } from '../audio/audioEngine';
import { useAccessibleDialog } from './useAccessibleDialog';

interface LabWorkbenchModalProps {
  module: ScienceModule;
  initialAssessmentTier?: AssessmentTier;
  completedModules: string[];
  coreCompletedModules: string[];
  onCompleteModule: (moduleId: string, multiplier: number) => Promise<RewardResult> | RewardResult;
  onCompleteCoreModule: (moduleId: string, multiplier: number) => Promise<RewardResult> | RewardResult;
  onJumpToModule: (moduleId: string) => void;
  onClose: () => void;
}

const DISC_ACCENT: Record<string, string> = {
  biology: '#10b981',
  chemistry: '#38bdf8',
  physics: '#a855f7',
};

export const LabWorkbenchModal: React.FC<LabWorkbenchModalProps> = ({
  module,
  initialAssessmentTier = 'Extended',
  completedModules,
  coreCompletedModules,
  onCompleteModule,
  onCompleteCoreModule,
  onJumpToModule,
  onClose,
}) => {
  const defaultParams = useMemo(
    () => Object.fromEntries(module.controls.map((c) => [c.id, c.defaultValue])),
    [module]
  );

  const [params, setParams] = useState<Record<string, number>>(defaultParams);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<number, number>>({});
  const [assessmentTier, setAssessmentTier] = useState<AssessmentTier>(initialAssessmentTier);
  const [showQuiz, setShowQuiz] = useState(false);
  const [quizSubmitted, setQuizSubmitted] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submissionOutcome, setSubmissionOutcome] = useState<{
    awardedXp: number;
    alreadyCompleted: boolean;
    persisted: boolean;
    storageError?: string;
    tier: AssessmentTier;
  } | null>(null);
  const [activeTab, setActiveTab] = useState<'experiment' | 'objectives' | 'synapses'>('experiment');

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const quizStartRef = useRef<HTMLButtonElement>(null);

  useAccessibleDialog({
    dialogRef,
    isOpen: true,
    onClose,
    initialFocusRef: closeBtnRef,
  });

  const camPresetRef = useRef<{ yaw: number; pitch: number; dist: number; autoRotate: boolean }>({
    yaw: 0.45,
    pitch: 0.38,
    dist: 6.8,
    autoRotate: true,
  });

  useEffect(() => {
    setParams(defaultParams);
    setSelectedAnswers({});
    setAssessmentTier(initialAssessmentTier);
    setShowQuiz(false);
    setQuizSubmitted(false);
    setSubmissionOutcome(null);
    setActiveTab('experiment');
    camPresetRef.current = { yaw: 0.45, pitch: 0.38, dist: 6.8, autoRotate: true };
  }, [module.id, defaultParams, initialAssessmentTier]);

  const sim = useMemo(() => evaluateModuleSimulation(module.id, params), [module.id, params]);

  const prevGoalRef = useRef(false);
  useEffect(() => {
    if (sim.goalMet && !prevGoalRef.current) {
      audioEngine.playTargetLocked();
    }
    prevGoalRef.current = sim.goalMet;
  }, [sim.goalMet]);

  const links = useMemo(() => getLinksForModule(module.id), [module.id]);
  const activeResonanceCount = useMemo(
    () =>
      links.filter((l) => {
        const other = l.fromId === module.id ? l.toId : l.fromId;
        return completedModules.includes(other);
      }).length,
    [links, module.id, completedModules]
  );
  const bonusMultiplier = 1 + activeResonanceCount * 0.15;

  const canvasHostRef = useRef<HTMLDivElement>(null);
  const controllerRef = useRef<ReturnType<typeof createLabSceneController> | null>(null);
  const simRef = useRef(sim);
  simRef.current = sim;

  useEffect(() => {
    const host = canvasHostRef.current;
    if (!host) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x070d1d);

    const camera = new THREE.PerspectiveCamera(
      42,
      host.clientWidth / Math.max(1, host.clientHeight),
      0.1,
      100
    );

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(host.clientWidth, host.clientHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    host.appendChild(renderer.domElement);

    const disposeIBL = applyStudioIBL(renderer, scene);

    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloom = new UnrealBloomPass(
      new THREE.Vector2(host.clientWidth, host.clientHeight),
      0.28,
      0.42,
      0.86
    );
    composer.addPass(bloom);

    scene.add(new THREE.AmbientLight(0xdbeafe, 0.72));
    const keyLight = new THREE.DirectionalLight(0xffffff, 1.55);
    keyLight.position.set(5, 9, 6);
    keyLight.castShadow = true;
    scene.add(keyLight);
    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.95);
    rimLight.position.set(-6, 4, -5);
    scene.add(rimLight);
    const fillLight = new THREE.DirectionalLight(0xfef08a, 0.45);
    fillLight.position.set(0, -3, 5);
    scene.add(fillLight);

    const controller = createLabSceneController(module.id, params, simRef.current);
    controllerRef.current = controller;
    scene.add(controller.group);

    let dragging = false;
    let last = { x: 0, y: 0 };

    const onDown = (e: MouseEvent) => {
      dragging = true;
      camPresetRef.current.autoRotate = false;
      last = { x: e.clientX, y: e.clientY };
    };
    const onMove = (e: MouseEvent) => {
      if (!dragging) return;
      camPresetRef.current.yaw -= (e.clientX - last.x) * 0.008;
      camPresetRef.current.pitch = THREE.MathUtils.clamp(
        camPresetRef.current.pitch + (e.clientY - last.y) * 0.006,
        0.1,
        1.35
      );
      last = { x: e.clientX, y: e.clientY };
    };
    const onUp = () => {
      dragging = false;
    };
    const onWheel = (e: WheelEvent) => {
      camPresetRef.current.dist = THREE.MathUtils.clamp(
        camPresetRef.current.dist + e.deltaY * 0.01,
        3.8,
        13.5
      );
    };

    renderer.domElement.addEventListener('mousedown', onDown);
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    renderer.domElement.addEventListener('wheel', onWheel, { passive: true });

    const onResize = () => {
      if (!host) return;
      const w = host.clientWidth;
      const h = Math.max(1, host.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let rafId = 0;
    let lastNow = performance.now();
    let elapsed = 0;

    const animate = (now: number) => {
      rafId = requestAnimationFrame(animate);
      const dt = Math.min((now - lastNow) / 1000, 0.05);
      lastNow = now;
      elapsed += dt;

      if (!dragging && camPresetRef.current.autoRotate) {
        camPresetRef.current.yaw += dt * 0.14;
      }

      const { yaw, pitch, dist } = camPresetRef.current;
      camera.position.set(
        Math.sin(yaw) * Math.cos(pitch) * dist,
        1.45 + Math.sin(pitch) * dist,
        Math.cos(yaw) * Math.cos(pitch) * dist
      );
      camera.lookAt(0, 1.35, 0);

      controller.tick(dt, elapsed, simRef.current);
      composer.render();
    };

    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      renderer.domElement.removeEventListener('mousedown', onDown);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      renderer.domElement.removeEventListener('wheel', onWheel);
      window.removeEventListener('resize', onResize);
      controller.dispose?.();
      controllerRef.current = null;
      disposeIBL();
      disposeObjectTree(scene);
      composer.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === host) {
        host.removeChild(renderer.domElement);
      }
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [module.id]);

  useEffect(() => {
    controllerRef.current?.updateParams(params, sim);
  }, [params, sim]);

  useEffect(() => {
    if (!showQuiz) return;
    quizStartRef.current?.focus({ preventScroll: true });
  }, [showQuiz]);

  const activeQuiz = useMemo(() => {
    const coreOnly = module.quiz.filter((q) => q.tier === 'Core');
    if (assessmentTier === 'Core' && coreOnly.length > 0) {
      return coreOnly;
    }
    return module.quiz;
  }, [module.quiz, assessmentTier]);

  const allQuizCorrect = activeQuiz.every((q, idx) => selectedAnswers[idx] === q.correctIndex);
  const isCompletedFull = completedModules.includes(module.id);
  const isCompletedCoreOnly = !isCompletedFull && coreCompletedModules.includes(module.id);

  const handleSelectTier = (nextTier: AssessmentTier) => {
    audioEngine.playClick();
    setAssessmentTier(nextTier);
    setSelectedAnswers({});
    setQuizSubmitted(false);
    setSubmissionOutcome(null);
  };

  const handleSubmitQuiz = async () => {
    if (!sim.goalMet || isSubmitting) return;
    setQuizSubmitted(true);
    if (allQuizCorrect) {
      setIsSubmitting(true);
      try {
        audioEngine.playVictoryFanfare();
        const res =
          assessmentTier === 'Core'
            ? await onCompleteCoreModule(module.id, bonusMultiplier)
            : await onCompleteModule(module.id, bonusMultiplier);
        setSubmissionOutcome({
          awardedXp: res.awardedXp,
          alreadyCompleted: res.alreadyCompleted,
          persisted: res.persisted,
          storageError: res.storageError,
          tier: assessmentTier,
        });
      } finally {
        setIsSubmitting(false);
      }
    } else {
      audioEngine.playClick();
      setSubmissionOutcome(null);
    }
  };

  const accent = DISC_ACCENT[module.discipline] ?? '#38bdf8';

  return (
    <div className="fixed inset-0 z-40 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-2 md:p-4">
      <div
        ref={dialogRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="lab-modal-title"
        tabIndex={-1}
        className="glass-panel w-full max-w-7xl h-[94vh] rounded-3xl overflow-hidden flex flex-col"
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-3 border-b border-slate-700/60 flex items-center justify-between gap-3 bg-slate-900/65 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="px-2.5 py-1 rounded-lg font-mono-tech text-xs font-bold text-slate-950 shrink-0"
              style={{ backgroundColor: accent }}
            >
              {module.id}
            </span>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 id="lab-modal-title" className="text-sm md:text-lg font-bold text-white truncate">
                  {module.questTitle}
                </h2>
                {isCompletedFull ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> Mastered (Full)
                  </span>
                ) : isCompletedCoreOnly ? (
                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] bg-sky-500/20 text-sky-300 border border-sky-500/40 shrink-0">
                    <CheckCircle2 className="w-3 h-3" /> Core Completed (Supplement Pending)
                  </span>
                ) : null}
              </div>
              <p className="text-xs text-slate-400 truncate">
                {module.code} · {module.title} · Mentor: {module.npcName}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {activeResonanceCount > 0 && (
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-500/15 border border-amber-400/40 text-amber-300 text-xs font-semibold">
                <Sparkles className="w-3.5 h-3.5" />
                +{Math.round((bonusMultiplier - 1) * 100)}% Synapse Resonance
              </span>
            )}
            <button
              ref={closeBtnRef}
              type="button"
              onClick={onClose}
              aria-label={`Close ${module.questTitle} and return`}
              className="p-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white transition cursor-pointer"
              title="Close Lab [Esc]"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Main Body: Side-by-side at md+, single scrollable flow at 390x844 mobile */}
        <div className="flex-1 min-h-0 grid grid-cols-1 md:grid-cols-12 overflow-y-auto md:overflow-hidden custom-scroll">
          {/* Left 3D Virtual Experiment Column */}
          <div className="md:col-span-7 flex flex-col bg-slate-950 border-b md:border-b-0 md:border-r border-slate-700/60 min-h-[270px] md:min-h-[340px]">
            {/* Compact Everyday Scenario Bar Above 3D Viewport */}
            <div className="px-4 py-2 bg-slate-900/75 border-b border-slate-800 flex items-center justify-between gap-3">
              <p className="text-xs text-slate-200 leading-snug line-clamp-2">
                <span className="text-sky-400 font-semibold uppercase tracking-wider text-[10px] mr-1.5">
                  Real-Life Context:
                </span>
                {module.everydayScenario}
              </p>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    camPresetRef.current = { yaw: 0.45, pitch: 0.38, dist: 6.8, autoRotate: true };
                  }}
                  aria-label="Reset 3D apparatus camera"
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"
                  title="Reset 3D Camera"
                >
                  <Eye className="w-3 h-3" /> Reset
                </button>
                <button
                  type="button"
                  onClick={() => {
                    camPresetRef.current.dist = Math.max(4.0, camPresetRef.current.dist - 1.2);
                  }}
                  aria-label="Zoom in 3D apparatus camera"
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 flex items-center gap-1 cursor-pointer"
                  title="Zoom In"
                >
                  <ZoomIn className="w-3 h-3" /> Zoom+
                </button>
                <button
                  type="button"
                  onClick={() => {
                    camPresetRef.current = { yaw: 0.0, pitch: 1.15, dist: 7.5, autoRotate: false };
                  }}
                  aria-label="Switch to top-down 3D camera view"
                  className="px-2 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-[10px] text-slate-300 cursor-pointer"
                  title="Top-Down View"
                >
                  Top
                </button>
              </div>
            </div>

            {/* Completely Unobstructed 3D Canvas */}
            <div className="relative flex-1 min-h-[200px] md:min-h-[240px]">
              <div ref={canvasHostRef} className="w-full h-full cursor-grab active:cursor-grabbing" />
              <div className="absolute top-2.5 right-3 pointer-events-none text-[10px] px-2.5 py-1 rounded-full bg-slate-900/70 border border-slate-700/60 text-slate-400">
                Drag Orbit · Scroll Zoom
              </div>
            </div>

            {/* Compact Telemetry Readout Strip Below 3D Viewport */}
            <div className="px-3 py-2 bg-slate-900/80 border-t border-slate-800 grid grid-cols-3 gap-2">
              {sim.metrics.map((m) => (
                <div
                  key={m.label}
                  className={`rounded-xl px-2.5 py-1.5 border ${
                    m.highlight
                      ? 'border-emerald-400/50 bg-emerald-950/35'
                      : 'border-slate-700/60 bg-slate-950/60'
                  }`}
                >
                  <div className="text-[10px] uppercase tracking-wider text-slate-400 truncate">
                    {m.label}
                  </div>
                  <div
                    className={`font-mono-tech text-xs font-bold truncate mt-0.5 ${
                      m.highlight ? 'text-emerald-300' : 'text-white'
                    }`}
                  >
                    {m.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Right Panel: Controls, Live Graph, Objectives & Key Facts, Synapses, Quiz */}
          <div className="md:col-span-5 flex flex-col md:min-h-0 bg-slate-900/45">
            <div className="px-4 pt-3 pb-2 border-b border-slate-700/50 flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Laboratory workspace sections">
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'experiment'}
                onClick={() => setActiveTab('experiment')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'experiment' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                3D Experiment &amp; Data
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'objectives'}
                onClick={() => setActiveTab('objectives')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'objectives' ? 'bg-sky-500 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                Syllabus &amp; Facts ({module.objectives.length})
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={activeTab === 'synapses'}
                onClick={() => setActiveTab('synapses')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition cursor-pointer ${
                  activeTab === 'synapses' ? 'bg-purple-500 text-white' : 'text-slate-300 hover:bg-slate-800'
                }`}
              >
                Synapses ({links.length})
              </button>
            </div>

            <div className="md:flex-1 md:overflow-y-auto custom-scroll p-4 space-y-3.5">
              {activeTab === 'experiment' && (
                <>
                  <div
                    className={`rounded-2xl p-3.5 border transition ${
                      sim.goalMet
                        ? 'bg-emerald-500/15 border-emerald-400/50'
                        : 'bg-slate-800/50 border-slate-700/60'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <span className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5 text-white">
                        <FlaskConical className="w-4 h-4 text-sky-400" />
                        {sim.goalMet ? 'Experiment Target Achieved!' : 'Lab Mission Objective'}
                      </span>
                      <span className="font-mono-tech text-xs text-sky-300">
                        {sim.goalProgress}%
                      </span>
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">
                      {module.missionGoalDescription}
                    </p>
                    <div className="mt-2 h-1.5 w-full bg-slate-900 rounded-full overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          sim.goalMet ? 'bg-emerald-400' : 'bg-sky-400'
                        }`}
                        style={{ width: `${sim.goalProgress}%` }}
                      />
                    </div>
                    <p className="text-[11px] text-amber-300/90 mt-2">
                      {sim.scientificFeedback}
                    </p>
                  </div>

                  <div className="glass-card rounded-2xl p-3.5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-slate-300">
                        Interactive Apparatus Controls
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          audioEngine.playClick();
                          setParams(defaultParams);
                        }}
                        aria-label="Reset apparatus controls to defaults"
                        className="text-[11px] text-slate-400 hover:text-white flex items-center gap-1 cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" /> Reset Controls
                      </button>
                    </div>

                    {module.controls.map((ctrl) => {
                      const controlInputId = `lab-control-${module.id}-${ctrl.id}`;
                      const currentVal = params[ctrl.id] ?? ctrl.defaultValue;
                      const formattedVal = ctrl.options
                        ? ctrl.options.find((o) => o.value === currentVal)?.label ?? String(currentVal)
                        : `${ctrl.step < 0.1 ? currentVal.toFixed(2) : currentVal}${ctrl.unit ? ` ${ctrl.unit}` : ''}`;
                      const accessibleName = ctrl.unit ? `${ctrl.label} (${ctrl.unit})` : ctrl.label;

                      return (
                        <div key={ctrl.id} className="space-y-1.5">
                          <div className="flex items-center justify-between text-xs gap-2">
                            <label htmlFor={ctrl.options ? undefined : controlInputId} className="font-medium text-slate-200">
                              {accessibleName}
                            </label>
                            <span className="font-mono-tech text-sky-300 font-semibold shrink-0">
                              {formattedVal}
                            </span>
                          </div>

                          {ctrl.options ? (
                            <div className="grid grid-cols-2 gap-1.5" role="group" aria-label={accessibleName}>
                              {ctrl.options.map((opt) => {
                                const active = currentVal === opt.value;
                                return (
                                  <button
                                    key={opt.value}
                                    type="button"
                                    aria-pressed={active}
                                    onClick={() => {
                                      audioEngine.playClick();
                                      setParams((prev) => ({ ...prev, [ctrl.id]: opt.value }));
                                    }}
                                    className={`px-2.5 py-2 rounded-xl text-[11px] font-medium border text-left transition cursor-pointer ${
                                      active
                                        ? 'bg-sky-500/20 border-sky-400 text-white'
                                        : 'bg-slate-900/60 border-slate-700/60 text-slate-300 hover:border-slate-500'
                                    }`}
                                  >
                                    {opt.label}
                                  </button>
                                );
                              })}
                            </div>
                          ) : (
                            <input
                              id={controlInputId}
                              type="range"
                              min={ctrl.min}
                              max={ctrl.max}
                              step={ctrl.step}
                              value={currentVal}
                              aria-label={accessibleName}
                              aria-valuetext={formattedVal}
                              onChange={(e) => {
                                setParams((prev) => ({ ...prev, [ctrl.id]: Number(e.target.value) }));
                              }}
                              className="w-full sci-slider"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <LiveTelemetryChart graph={sim.graph} accentColor={accent} />

                  <div className="glass-card rounded-2xl p-4">
                    {!showQuiz ? (
                      <div className="flex items-center justify-between gap-3">
                        <div>
                          <div className="text-xs font-bold text-white">
                            Complete Quest &amp; Verify Mastery ({activeQuiz.length}{' '}
                            {assessmentTier === 'Core' ? 'Core' : 'Core + Supplement'} Questions)
                          </div>
                          <div className="text-[11px] text-slate-400">
                            {sim.goalMet
                              ? assessmentTier === 'Core'
                                ? 'Experiment target achieved! Pass Core check (no Supplement credit).'
                                : 'Experiment complete! Pass Core + Supplement mastery check to earn full XP.'
                              : 'Solve the 3D virtual experiment target above first, or preview questions.'}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            audioEngine.playClick();
                            setShowQuiz(true);
                          }}
                          className={`px-4 py-2 rounded-xl text-xs font-bold transition shrink-0 cursor-pointer ${
                            sim.goalMet
                              ? 'bg-emerald-500 hover:bg-emerald-400 text-slate-950 shadow-lg shadow-emerald-500/25'
                              : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-600'
                          }`}
                        >
                          {isCompletedFull ? 'Review Quiz' : 'Mastery Check →'}
                        </button>
                      </div>
                    ) : (
                      <div className="space-y-4">
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                            <Award className="w-4 h-4" />
                            {assessmentTier === 'Core'
                              ? 'Core Mastery Check (No Supplement Credit)'
                              : 'Full Mastery Check (Core + Supplement)'}
                          </span>
                          <button
                            type="button"
                            onClick={() => setShowQuiz(false)}
                            className="text-xs text-slate-400 hover:text-white cursor-pointer"
                          >
                            Collapse
                          </button>
                        </div>

                        <div className="flex items-center gap-1.5" role="group" aria-label="Assessment tier path">
                          <button
                            ref={quizStartRef}
                            type="button"
                            aria-pressed={assessmentTier === 'Core'}
                            onClick={() => handleSelectTier('Core')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              assessmentTier === 'Core'
                                ? 'bg-sky-500 text-slate-950'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            Core Only
                          </button>
                          <button
                            type="button"
                            aria-pressed={assessmentTier === 'Extended'}
                            onClick={() => handleSelectTier('Extended')}
                            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold cursor-pointer ${
                              assessmentTier === 'Extended'
                                ? 'bg-purple-500 text-white'
                                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
                            }`}
                          >
                            Full (Core + Supplement)
                          </button>
                        </div>

                        {activeQuiz.map((q, qIdx) => (
                          <div key={`${assessmentTier}-${qIdx}`} className="space-y-2 border-t border-slate-700/50 pt-3">
                            <div className="flex items-start gap-2">
                              <span
                                className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                                  q.tier === 'Extended'
                                    ? 'bg-purple-500/20 text-purple-300 border border-purple-400/30'
                                    : 'bg-sky-500/20 text-sky-300 border border-sky-400/30'
                                }`}
                              >
                                {q.tier === 'Extended' ? 'Supplement' : 'Core'}
                              </span>
                              <p className="text-xs font-medium text-slate-100 leading-relaxed">
                                {q.question}
                              </p>
                            </div>
                            <div className="space-y-1.5" role="group" aria-label={`Answer choices for question ${qIdx + 1}`}>
                              {q.options.map((opt, oIdx) => {
                                const picked = selectedAnswers[qIdx] === oIdx;
                                const right = quizSubmitted && oIdx === q.correctIndex;
                                const wrong = quizSubmitted && picked && oIdx !== q.correctIndex;
                                return (
                                  <button
                                    key={oIdx}
                                    type="button"
                                    aria-pressed={picked}
                                    onClick={() =>
                                      setSelectedAnswers((prev) => ({ ...prev, [qIdx]: oIdx }))
                                    }
                                    className={`w-full text-left px-3 py-2 rounded-xl text-xs border transition cursor-pointer ${
                                      right
                                        ? 'bg-emerald-500/20 border-emerald-400 text-emerald-200'
                                        : wrong
                                        ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                                        : picked
                                        ? 'bg-sky-500/20 border-sky-400 text-white'
                                        : 'bg-slate-900/60 border-slate-700/50 text-slate-300 hover:border-slate-500'
                                    }`}
                                  >
                                    {opt}
                                  </button>
                                );
                              })}
                            </div>
                            {quizSubmitted && (
                              <p className="text-[11px] text-slate-300 bg-slate-950/60 p-2 rounded-lg">
                                {q.explanation}
                              </p>
                            )}
                          </div>
                        ))}

                        {quizSubmitted && !allQuizCorrect && (
                          <div role="status" className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-[11px] text-rose-200">
                            Check your highlighted answers above (+0 XP awarded until every question is correct).
                          </div>
                        )}

                        {submissionOutcome && (
                          <div
                            role={submissionOutcome.persisted ? 'status' : 'alert'}
                            className={`p-2.5 rounded-xl border text-[11px] ${
                              submissionOutcome.persisted
                                ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200'
                                : 'bg-rose-500/20 border-rose-400/60 text-rose-100'
                            }`}
                          >
                            {!submissionOutcome.persisted ? (
                              <>
                                Progress could not be durably saved ({submissionOutcome.storageError ?? 'browser storage error'}). Unsaved (+{submissionOutcome.awardedXp} XP durably committed yet — click Retry Save above once storage recovers).
                              </>
                            ) : submissionOutcome.alreadyCompleted ? (
                              `Already mastered — replay verified (+0 XP additional, durably saved).`
                            ) : submissionOutcome.tier === 'Core' ? (
                              `Core path completed! (+${submissionOutcome.awardedXp} XP · Zero Supplement credit granted, durably saved). Switch to Full (Core + Supplement) anytime to earn the remaining Supplement mastery.`
                            ) : (
                              `Full mastery unlocked! (+${submissionOutcome.awardedXp} XP, durably saved).`
                            )}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={handleSubmitQuiz}
                          disabled={!sim.goalMet || isSubmitting}
                          className={`w-full py-2.5 rounded-xl text-xs font-bold transition ${
                            sim.goalMet
                              ? 'bg-gradient-to-r from-emerald-500 to-sky-500 text-slate-950 hover:brightness-110 cursor-pointer'
                              : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                          }`}
                        >
                          {!sim.goalMet
                            ? 'Complete the 3D Experiment Target Above First (+0 XP)'
                            : submissionOutcome
                            ? submissionOutcome.alreadyCompleted
                              ? 'Replay Verified (+0 XP)'
                              : submissionOutcome.tier === 'Core'
                              ? `Core Completed! (+${submissionOutcome.awardedXp} XP · No Supplement Credit)`
                              : `Quest Mastered! (+${submissionOutcome.awardedXp} XP)`
                            : 'Submit Answers & Complete Quest'}
                        </button>
                      </div>
                    )}
                  </div>
                </>
              )}

              {activeTab === 'objectives' && (
                <div className="space-y-3">
                  <div className="glass-card rounded-2xl p-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-slate-400 mb-2">
                      NPC Quest Briefing — {module.npcName}
                    </div>
                    <p className="text-xs text-slate-200 leading-relaxed">{module.questBrief}</p>
                    {module.syllabusMappingNote && (
                      <p className="text-[11px] font-mono-tech text-sky-300 mt-2">
                        {module.syllabusMappingNote}
                      </p>
                    )}
                  </div>

                  <div className="glass-card rounded-2xl p-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-sky-400 mb-2">
                      Key Equations &amp; Principles
                    </div>
                    <div className="space-y-1.5">
                      {module.keyEquations.map((eq, i) => (
                        <div
                          key={i}
                          className="font-mono-tech text-xs text-amber-200 bg-slate-950/70 px-3 py-2 rounded-lg border border-slate-700/60"
                        >
                          {eq}
                        </div>
                      ))}
                    </div>
                  </div>

                  {module.keyFacts && module.keyFacts.length > 0 && (
                    <div className="glass-card rounded-2xl p-4 space-y-2">
                      <div className="text-xs font-bold uppercase tracking-wider text-amber-300">
                        High-Yield IGCSE Exam Notes
                      </div>
                      <ul className="space-y-1.5">
                        {module.keyFacts.map((fact, idx) => (
                          <li key={idx} className="text-xs text-slate-200 flex items-start gap-2">
                            <span className="text-amber-400 font-bold">•</span>
                            <span>{fact}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div className="glass-card rounded-2xl p-4 space-y-2.5">
                    <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                      Cambridge IGCSE Learning Objectives
                    </div>
                    {module.objectives.map((lo) => (
                      <div
                        key={lo.code}
                        className="p-2.5 rounded-xl bg-slate-950/50 border border-slate-700/50 flex items-start gap-2.5"
                      >
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-bold shrink-0 ${
                            lo.tierBadgeLabel?.includes('Core') && lo.tierBadgeLabel?.includes('Supplement')
                              ? 'bg-amber-500/20 text-amber-200 border border-amber-400/30'
                              : lo.tier === 'Extended'
                              ? 'bg-purple-500/20 text-purple-300'
                              : 'bg-sky-500/20 text-sky-300'
                          }`}
                        >
                          {lo.tierBadgeLabel ?? (lo.tier === 'Extended' ? 'Supplement' : 'Core')}
                        </span>
                        <div>
                          <span className="font-mono-tech text-[11px] text-slate-400 mr-1.5">
                            [{lo.syllabusRef ?? lo.code}]
                          </span>
                          <span className="text-xs text-slate-200">{lo.text}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {activeTab === 'synapses' && (
                <div className="space-y-3">
                  <div className="glass-card rounded-2xl p-4">
                    <div className="text-xs font-bold uppercase tracking-wider text-purple-300 flex items-center gap-1.5 mb-1">
                      <Link2 className="w-4 h-4" /> Cross-Disciplinary Synapse Bridges
                    </div>
                    <p className="text-xs text-slate-400">
                      Complete connected modules in Biology, Chemistry, and Physics to light up Resonance Insight Lenses (+15% XP each).
                    </p>
                  </div>

                  {links.map((link) => {
                    const otherId = link.fromId === module.id ? link.toId : link.fromId;
                    const other = getModuleById(otherId);
                    const unlocked = completedModules.includes(otherId);
                    return (
                      <div
                        key={link.id}
                        className={`glass-card rounded-2xl p-4 border transition ${
                          unlocked ? 'border-amber-400/50 bg-amber-500/10' : 'border-slate-700/60'
                        }`}
                      >
                        <div className="flex items-center justify-between gap-2 mb-1.5">
                          <span className="text-xs font-bold text-white">{link.title}</span>
                          <span
                            className={`text-[10px] font-mono-tech px-2 py-0.5 rounded-full ${
                              unlocked
                                ? 'bg-amber-400/20 text-amber-300'
                                : 'bg-slate-800 text-slate-400'
                            }`}
                          >
                            {unlocked ? 'Resonance Active ✓' : `Link: ${otherId}`}
                          </span>
                        </div>
                        <p className="text-xs text-sky-300 mb-1">{link.sharedMechanism}</p>
                        <p className="text-[11px] text-slate-300 leading-relaxed mb-3">
                          {link.everydayExample}
                        </p>
                        {other && (
                          <button
                            type="button"
                            onClick={() => onJumpToModule(other.id)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-sky-500/20 border border-slate-600 text-xs font-medium text-sky-200 cursor-pointer"
                          >
                            <span>
                              Explore {other.id}: {other.title}
                            </span>
                            <ArrowRight className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
