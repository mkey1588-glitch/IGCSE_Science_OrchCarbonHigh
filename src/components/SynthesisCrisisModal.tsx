import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import { ClipboardCheck, Flame, Info, Link2, Sparkles, Table2, X } from 'lucide-react';
import {
  RewardResult,
  SynC3AcceptedSubmission,
  SynC3CitationMetric,
  SynC3CitationUnit,
  SynC3EvidenceDraft,
  SynC3IndependentVariable,
  SynC3RecommendationId,
  SynC3SingleCitation,
  SynthesisQuest,
} from '../types/science';
import { getModuleById } from '../data';
import { evaluateSynthesisSimulation } from '../simulation/scienceMath';
import {
  SYN_C3_CONSTANTS,
  SYN_C3_METRIC_META,
  SYN_C3_MODEL_VERSION,
  SYN_C3_RECOMMENDATION_OPTIONS,
  captureSynC3TrialSnapshot,
  computeSynC3State,
  createEmptySynC3Citations,
  normalizeSynC3Draft,
  validateSynC3Comparison,
  validateSynC3Submission,
} from '../simulation/synC3Model';
import { createLabSceneController } from '../simulation/renderers/labSceneFactory';
import { disposeObjectTree } from '../simulation/renderers/labUtils';
import { LiveTelemetryChart } from './LiveTelemetryChart';
import { audioEngine } from '../audio/audioEngine';
import { useAccessibleDialog } from './useAccessibleDialog';

interface SynthesisCrisisModalProps {
  quest: SynthesisQuest;
  isCompleted: boolean;
  isEducatorMode?: boolean;
  evidenceDraft?: SynC3EvidenceDraft | null;
  acceptedEvidence?: SynC3AcceptedSubmission | null;
  onComplete: (synthesisId: string) => Promise<RewardResult> | RewardResult;
  onSaveDraft?: (draft: SynC3EvidenceDraft) => Promise<RewardResult> | RewardResult;
  onSubmitEvidence?: (submission: SynC3AcceptedSubmission) => Promise<RewardResult> | RewardResult;
  onClose: () => void;
}

const EMPTY_DRAFT: SynC3EvidenceDraft = {
  draftRevision: 0,
  selectedIndependentVar: 'canopyHeatSharePct',
  trialA: null,
  trialB: null,
  citations: createEmptySynC3Citations(),
  recommendationId: '',
  reasoningText: '',
};

const PLANT_CITATION_METRICS: SynC3CitationMetric[] = [
  'photosynthesisRate',
  'canopyTempC',
  'productSalinityGL',
];
const POWER_CITATION_METRICS: SynC3CitationMetric[] = [
  'extDesalKw',
  'recCanopyKw',
  'recDesalUsedKw',
];
const CITATION_UNITS: SynC3CitationUnit[] = ['/min', '°C', 'kW', 'g/L'];

export const SynthesisCrisisModal: React.FC<SynthesisCrisisModalProps> = ({
  quest,
  isCompleted,
  isEducatorMode = false,
  evidenceDraft = null,
  acceptedEvidence = null,
  onComplete,
  onSaveDraft,
  onSubmitEvidence,
  onClose,
}) => {
  const candidates = useMemo(() => {
    const all = [...quest.requiredModuleIds, ...quest.distractorModuleIds];
    return all.sort();
  }, [quest]);

  const acceptedAsDraft = acceptedEvidence
    ? normalizeSynC3Draft({
        draftRevision: acceptedEvidence.basedOnDraftRevision,
        selectedIndependentVar: acceptedEvidence.selectedIndependentVar,
        trialA: acceptedEvidence.trialA,
        trialB: acceptedEvidence.trialB,
        citations: acceptedEvidence.citations,
        recommendationId: acceptedEvidence.recommendationId,
        reasoningText: acceptedEvidence.reasoningText,
      })
    : null;
  const initialDraft =
    (isCompleted && acceptedAsDraft
      ? acceptedAsDraft
      : evidenceDraft
      ? normalizeSynC3Draft(evidenceDraft)
      : acceptedAsDraft) ?? EMPTY_DRAFT;

  const hasSavedWork = Boolean(
    isCompleted ||
      initialDraft.trialA ||
      initialDraft.trialB ||
      initialDraft.reasoningText.trim().length > 0 ||
      initialDraft.recommendationId
  );

  const [selectedIds, setSelectedIds] = useState<string[]>(hasSavedWork ? [...quest.requiredModuleIds] : []);
  const [phase, setPhase] = useState<'loom' | 'sim'>(hasSavedWork ? 'sim' : 'loom');
  const [loomError, setLoomError] = useState<string | null>(null);
  const [resolutionOutcome, setResolutionOutcome] = useState<RewardResult | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Evidence workflow state for SYN-C3 (restored across refresh from saved drafts)
  const [draft, setDraft] = useState<SynC3EvidenceDraft>(initialDraft);
  const tabWriterIdRef = useRef<string>(
    `tab_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
  );
  const draftRef = useRef<SynC3EvidenceDraft>(draft);
  draftRef.current = draft;
  const lastDraftSavePromiseRef = useRef<Promise<void>>(Promise.resolve());
  const staleConflictRef = useRef<boolean>(false);
  const [evidenceErrors, setEvidenceErrors] = useState<string[]>([]);
  const [rowErrors, setRowErrors] = useState<{ A: string[]; B: string[] }>({ A: [], B: [] });
  const [staleConflict, setStaleConflict] = useState<{
    message: string;
    latestDraft: SynC3EvidenceDraft;
  } | null>(null);
  const [showRubric, setShowRubric] = useState(false);

  const defaultParams = useMemo(
    () => Object.fromEntries(quest.controls.map((c) => [c.id, c.defaultValue])),
    [quest]
  );
  const [params, setParams] = useState<Record<string, number>>(defaultParams);

  const dialogRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const firstSliderRef = useRef<HTMLInputElement>(null);
  const alertBoxRef = useRef<HTMLDivElement>(null);

  useAccessibleDialog({
    dialogRef,
    isOpen: true,
    onClose,
    initialFocusRef: closeBtnRef,
  });

  useEffect(() => {
    const restoredAccepted = acceptedEvidence
      ? normalizeSynC3Draft({
          draftRevision: acceptedEvidence.basedOnDraftRevision,
          selectedIndependentVar: acceptedEvidence.selectedIndependentVar,
          trialA: acceptedEvidence.trialA,
          trialB: acceptedEvidence.trialB,
          citations: acceptedEvidence.citations,
          recommendationId: acceptedEvidence.recommendationId,
          reasoningText: acceptedEvidence.reasoningText,
        })
      : null;
    const restoredDraft =
      (isCompleted && restoredAccepted
        ? restoredAccepted
        : evidenceDraft
        ? normalizeSynC3Draft(evidenceDraft)
        : restoredAccepted) ?? EMPTY_DRAFT;
    const openInSim = Boolean(
      isCompleted ||
        restoredDraft.trialA ||
        restoredDraft.trialB ||
        restoredDraft.reasoningText.trim().length > 0 ||
        restoredDraft.recommendationId
    );
    setSelectedIds(openInSim ? [...quest.requiredModuleIds] : []);
    setPhase(openInSim ? 'sim' : 'loom');
    setLoomError(null);
    setResolutionOutcome(null);
    draftRef.current = restoredDraft;
    setDraft(restoredDraft);
    setEvidenceErrors([]);
    setRowErrors({ A: [], B: [] });
    setStaleConflict(null);
    setParams(defaultParams);
    // Reset only when switching crisis quest ID (preserve local/draft state on save updates)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quest.id]);

  // Surface a non-destructive notice if another tab committed a newer draft revision
  const externalNewerDraft =
    quest.requiresEvidenceWorkflow &&
    !isCompleted &&
    evidenceDraft &&
    (evidenceDraft.draftRevision ?? 0) > (draft.draftRevision ?? 0)
      ? normalizeSynC3Draft(evidenceDraft)
      : null;

  const sim = useMemo(() => evaluateSynthesisSimulation(quest.id, params), [quest.id, params]);
  const liveSynC3 = useMemo(
    () => (quest.id === 'SYN-C3' ? computeSynC3State(params) : null),
    [quest.id, params]
  );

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

  const updateDraft = (updater: (prev: SynC3EvidenceDraft) => SynC3EvidenceDraft) => {
    const prev = draftRef.current;
    const next = {
      ...updater(prev),
      writerId: tabWriterIdRef.current,
    };
    draftRef.current = next;
    setDraft(next);
    setEvidenceErrors([]);
    setRowErrors({ A: [], B: [] });
    setResolutionOutcome(null);

    if (onSaveDraft) {
      const savePromise = Promise.resolve(onSaveDraft(next)).then((res) => {
        if (res?.staleDraftConflict && res.latestDraft) {
          staleConflictRef.current = true;
          setStaleConflict({
            message:
              'Draft update blocked (+0 XP): another tab replaced or updated a trial since this form opened. Load the latest saved draft below to review and verify citations.',
            latestDraft: res.latestDraft,
          });
        } else if (res?.savedDraft) {
          draftRef.current = {
            ...draftRef.current,
            draftRevision: Math.max(
              draftRef.current.draftRevision ?? 0,
              res.savedDraft.draftRevision ?? 0
            ),
          };
          setDraft(draftRef.current);
        }
      });
      lastDraftSavePromiseRef.current = savePromise;
    }
  };

  const handleLoadLatestDraft = () => {
    const src = staleConflict?.latestDraft ?? externalNewerDraft;
    if (!src) return;
    audioEngine.playClick();
    const normalized = normalizeSynC3Draft(src);
    draftRef.current = normalized;
    setDraft(normalized);
    staleConflictRef.current = false;
    setStaleConflict(null);
    setEvidenceErrors([]);
    setRowErrors({ A: [], B: [] });
    setResolutionOutcome(null);
  };

  const handleCaptureTrial = (slot: 'A' | 'B') => {
    audioEngine.playClick();
    const prev = draftRef.current;
    const nextRev = Math.max(prev.trialA?.revision ?? 0, prev.trialB?.revision ?? 0, 0) + 1;
    const snapshot = captureSynC3TrialSnapshot(slot, params, nextRev);
    updateDraft((cur) => {
      const cits = cur.citations ?? createEmptySynC3Citations();
      const hadPrior = Boolean(slot === 'A' ? cur.trialA : cur.trialB);
      const updatedRow = hadPrior
        ? {
            plant: { ...cits[slot].plant, trialRevision: null },
            power: { ...cits[slot].power, trialRevision: null },
          }
        : {
            plant: { ...cits[slot].plant, trialId: slot, trialRevision: snapshot.revision },
            power: { ...cits[slot].power, trialId: slot, trialRevision: snapshot.revision },
          };
      return {
        ...cur,
        [slot === 'A' ? 'trialA' : 'trialB']: snapshot,
        citations: {
          ...cits,
          [slot]: updatedRow,
        },
      };
    });
  };

  const updateRowCitation = (
    slot: 'A' | 'B',
    field: 'plant' | 'power',
    patch: Partial<SynC3SingleCitation>
  ) => {
    updateDraft((cur) => {
      const cits = cur.citations ?? createEmptySynC3Citations();
      const nextCit: SynC3SingleCitation = { ...cits[slot][field], ...patch };
      const boundSnap =
        nextCit.trialId === 'A' ? cur.trialA : nextCit.trialId === 'B' ? cur.trialB : null;
      nextCit.trialRevision = boundSnap ? boundSnap.revision : null;
      return {
        ...cur,
        citations: {
          ...cits,
          [slot]: {
            ...cits[slot],
            [field]: nextCit,
          },
        },
      };
    });
  };

  const comparisonCheck = useMemo(() => {
    if (!quest.requiresEvidenceWorkflow) return { valid: true, errors: [] };
    return validateSynC3Comparison(draft.trialA, draft.trialB, draft.selectedIndependentVar);
  }, [quest.requiresEvidenceWorkflow, draft.trialA, draft.trialB, draft.selectedIndependentVar]);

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

  const handleSubmitEvidence = async () => {
    if (isSubmitting) return;
    setIsSubmitting(true);
    try {
      await lastDraftSavePromiseRef.current;
      if (staleConflictRef.current) {
        audioEngine.playClick();
        window.requestAnimationFrame(() => alertBoxRef.current?.focus({ preventScroll: true }));
        return;
      }
      const validation = validateSynC3Submission(draftRef.current);
      if (!validation.valid || !validation.submission) {
        audioEngine.playClick();
        setEvidenceErrors(validation.errors);
        setRowErrors(validation.rowErrors);
        setResolutionOutcome(null);
        window.requestAnimationFrame(() => alertBoxRef.current?.focus({ preventScroll: true }));
        return;
      }
      setEvidenceErrors([]);
      setRowErrors({ A: [], B: [] });
      staleConflictRef.current = false;
      setStaleConflict(null);
      const res = onSubmitEvidence
        ? await onSubmitEvidence(validation.submission)
        : await onComplete(quest.id);
      if (res.staleDraftConflict && res.latestDraft) {
        audioEngine.playClick();
        staleConflictRef.current = true;
        setStaleConflict({
          message:
            'Conflict — stale evidence rejected (+0 XP): Another tab modified the saved trials or draft revision while this tab was open. Load the latest saved draft, re-verify affected row citations, and submit once ready.',
          latestDraft: res.latestDraft,
        });
        setResolutionOutcome(null);
        window.requestAnimationFrame(() => alertBoxRef.current?.focus({ preventScroll: true }));
        return;
      }
      if (res.persisted) {
        audioEngine.playVictoryFanfare();
      }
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
        className="glass-panel w-full max-w-6xl max-h-[93vh] rounded-3xl overflow-hidden flex flex-col border-amber-400/35"
      >
        <div className="px-4 sm:px-6 py-4 border-b border-slate-700/60 flex items-center justify-between gap-3 bg-amber-500/10 shrink-0">
          <div className="flex items-center gap-3 min-w-0">
            <Flame className="w-6 h-6 text-amber-400 shrink-0" />
            <div className="min-w-0">
              <div className="text-[11px] font-mono-tech uppercase tracking-wider text-amber-300 truncate">
                {quest.requiresEvidenceWorkflow ? 'Assessed Evidence Crisis' : 'Synapse Synthesis Town Crisis'} · Caller: {quest.npcCaller}
                {isEducatorMode ? ' · Educator Preview (0 Assessed XP)' : ''}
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
              {/* Left Column: 3D Reactor + Live Readouts + Causal & Conservation Notes */}
              <div className="lg:col-span-5 space-y-3">
                <div ref={hostRef} className="w-full h-56 sm:h-64 rounded-2xl overflow-hidden border border-slate-700/60" />

                {/* Live Telemetry Readout Strip */}
                <div className="grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-2">
                  {sim.metrics.map((m) => (
                    <div
                      key={m.label}
                      className={`rounded-xl px-3 py-2 border ${
                        m.highlight
                          ? 'border-emerald-400/50 bg-emerald-950/35'
                          : 'border-slate-700/60 bg-slate-950/60'
                      }`}
                    >
                      <div className="text-[10px] uppercase tracking-wider text-slate-400">
                        {m.label}
                      </div>
                      <div className={`font-mono-tech text-xs font-bold mt-0.5 ${m.highlight ? 'text-emerald-300' : 'text-white'}`}>
                        {m.value}
                      </div>
                    </div>
                  ))}
                </div>

                <div className="glass-card rounded-2xl p-4 space-y-2">
                  <div className="text-xs font-bold uppercase tracking-wider text-emerald-400">
                    Cross-Disciplinary Causal Chain
                  </div>
                  <p className="text-xs text-slate-200 leading-relaxed">{quest.causalChainExplanation}</p>
                  {quest.requiresEvidenceWorkflow && liveSynC3 && (
                    <div className="pt-2 border-t border-slate-700/50 text-[11px] text-slate-300 space-y-1">
                      <div className="font-semibold text-sky-300 flex items-center gap-1.5">
                        <Info className="w-3.5 h-3.5 shrink-0" /> Heat &amp; Salt Balances ({SYN_C3_MODEL_VERSION})
                      </div>
                      <p>
                        • Conserved {SYN_C3_CONSTANTS.recHeatAvailableKw.toFixed(1)} kW CHP split: Q_canopy ({liveSynC3.recCanopyKw.toFixed(1)} kW) + Q_desal_rec ({liveSynC3.recDesalUsedKw.toFixed(1)} kW) + Q_vented ({liveSynC3.recVentedKw.toFixed(1)} kW) = 50.0 kW; canopy T ({liveSynC3.canopyTempC.toFixed(1)} °C) is a measured outcome above 8.0 °C ambient (UA = 2.0 kW/°C).
                      </p>
                      <p>
                        • Vacuum distiller demand (65.0 °C, {SYN_C3_CONSTANTS.waterOutputLh} L/h from {SYN_C3_CONSTANTS.feedFlowLh} L/h feed at {SYN_C3_CONSTANTS.ambientTempC.toFixed(1)} °C): {SYN_C3_CONSTANTS.grossDesalDutyKw.toFixed(1)} kW gross ({SYN_C3_CONSTANTS.evapLatentKw.toFixed(2)} kW evaporation at {SYN_C3_CONSTANTS.latentHeatKjPerKg.toLocaleString()} kJ/kg + {SYN_C3_CONSTANTS.sensiblePreheatKw.toFixed(2)} kW sensible preheat + {SYN_C3_CONSTANTS.vesselLossKw.toFixed(2)} kW losses). Condensing vapour releases {SYN_C3_CONSTANTS.evapLatentKw.toFixed(2)} kW: {SYN_C3_CONSTANTS.internalCondenserRecoveryKw.toFixed(1)} kW preheats feed to {SYN_C3_CONSTANTS.preheatOutTempC.toFixed(1)} °C and {SYN_C3_CONSTANTS.condenserCoolingRejectKw.toFixed(2)} kW rejects to the cooling loop, leaving {SYN_C3_CONSTANTS.desalHeatDutyKw.toFixed(1)} kW net external demand ({liveSynC3.recDesalUsedKw.toFixed(1)} kW CHP + {liveSynC3.extDesalKw.toFixed(1)} kW electric trim boiler; balanced limit ≤ {SYN_C3_CONSTANTS.balancedMaxExtKw.toFixed(1)} kW).
                      </p>
                      <p>
                        • Live distillate salinity: {liveSynC3.productSalinityGL.toFixed(2)} g/L from {liveSynC3.feedSalinityGL} g/L brackish feed (99.0% non-volatile salt rejection at {SYN_C3_CONSTANTS.waterOutputLh} L/h; 12 g/L reference = 0.12 g/L; scenario irrigation target ≤ {SYN_C3_CONSTANTS.maxPotableSalinityGL.toFixed(2)} g/L). Stays constant when only heat share changes because vapour separation rejects ions regardless of heat source.
                      </p>
                    </div>
                  )}
                </div>

                <LiveTelemetryChart graph={sim.graph} accentColor="#f59e0b" />
              </div>

              {/* Right Column: Controls + Either Standard Resolution or SYN-C3 Evidence Workbench */}
              <div className="lg:col-span-7 space-y-4">
                <div
                  className={`p-3.5 rounded-2xl border ${
                    sim.goalMet
                      ? 'bg-emerald-500/15 border-emerald-400/50'
                      : 'bg-slate-800/60 border-slate-700/60'
                  }`}
                >
                  <div className="flex items-center justify-between text-xs font-bold text-white mb-1">
                    <span>
                      {sim.goalMet
                        ? quest.requiresEvidenceWorkflow
                          ? 'Viable Operating Point Active'
                          : 'Town Crisis Stabilised!'
                        : 'Crisis Objective'}
                    </span>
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
                    const formattedVal = `${c.step < 0.1 ? currentVal.toFixed(2) : currentVal}${c.unit ? ` ${c.unit}` : ''}`;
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

                {!quest.requiresEvidenceWorkflow ? (
                  <>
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
                            : resolutionOutcome.educatorPreview
                            ? 'Educator Mode preview resolved (+0 assessed XP; student progress preserved).'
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
                          sim.goalMet && !isSubmitting
                            ? 'bg-gradient-to-r from-emerald-500 to-amber-400 text-slate-950 hover:brightness-110 cursor-pointer'
                            : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        {sim.goalMet ? (
                          <>
                            <Sparkles className="w-4 h-4" />
                            <span>
                              {isEducatorMode
                                ? 'Preview Resolve Town Crisis (+0 Assessed XP)'
                                : isCompleted
                                ? 'Verify Replay (+0 XP)'
                                : 'Resolve Town Crisis (+300 XP)'}
                            </span>
                          </>
                        ) : (
                          <span>Stabilise All 3 Systems Above to Resolve</span>
                        )}
                      </button>
                    )}
                  </>
                ) : (
                  /* SYN-C3 Controlled Comparison & Evidence Justification Workflow */
                  <div className="space-y-4">
                    {/* Evidence Step 1: Independent Variable & Trial A/B Capture Table */}
                    <div className="glass-card rounded-2xl p-4 space-y-3 border-sky-400/30">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-sky-300 flex items-center gap-1.5">
                          <Table2 className="w-4 h-4" /> Evidence Step 1: Record Controlled Comparison (Trial A &amp; Trial B)
                        </h3>
                        <span className="font-mono-tech text-[10px] text-slate-400">
                          {SYN_C3_MODEL_VERSION}
                        </span>
                      </div>

                      <div>
                        <label htmlFor="sync3-independent-var" className="block text-xs font-medium text-slate-200 mb-1">
                          Investigated Independent Variable (hold all control variables fixed)
                        </label>
                        <select
                          id="sync3-independent-var"
                          value={draft.selectedIndependentVar}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              selectedIndependentVar: e.target.value as SynC3IndependentVariable,
                            }))
                          }
                          aria-label="Investigated independent variable for controlled comparison"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
                        >
                          <option value="canopyHeatSharePct">Canopy Share of Recovered Heat (%)</option>
                          <option value="lampDistCm">LED Lamp Distance d (cm) [Control]</option>
                          <option value="co2Pct">Glasshouse CO₂ (%) [Control]</option>
                          <option value="feedSalinityGL">Brackish Feed Salinity (g/L) [Control]</option>
                        </select>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <button
                          id="sync3-capture-a"
                          type="button"
                          onClick={() => handleCaptureTrial('A')}
                          className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-sky-500/20 hover:bg-sky-500/30 border border-sky-400/50 text-sky-100 text-xs font-semibold cursor-pointer"
                        >
                          {draft.trialA ? 'Replace Trial A' : 'Capture Trial A'} ({params.canopyHeatSharePct ?? 20}%)
                        </button>
                        <button
                          id="sync3-capture-b"
                          type="button"
                          onClick={() => handleCaptureTrial('B')}
                          className="flex-1 min-w-[140px] py-2 px-3 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 border border-amber-400/50 text-amber-100 text-xs font-semibold cursor-pointer"
                        >
                          {draft.trialB ? 'Replace Trial B' : 'Capture Trial B'} ({params.canopyHeatSharePct ?? 20}%)
                        </button>
                      </div>

                      <div
                        role="region"
                        aria-label="Captured controlled comparison trials table"
                        tabIndex={0}
                        className="overflow-x-auto rounded-xl border border-slate-700/60 bg-slate-950/60"
                      >
                        <table className="w-full text-left text-[11px] border-collapse">
                          <thead>
                            <tr className="border-b border-slate-700/60 text-slate-400">
                              <th className="py-2 px-2.5">Trial</th>
                              <th className="py-2 px-2.5">Heat Share</th>
                              <th className="py-2 px-2.5">Controls (d / CO₂ / Feed)</th>
                              <th className="py-2 px-2.5">Canopy T</th>
                              <th className="py-2 px-2.5">Plant Rate</th>
                              <th className="py-2 px-2.5">Ext Power</th>
                              <th className="py-2 px-2.5">Salinity (72 L/h)</th>
                            </tr>
                          </thead>
                          <tbody className="font-mono-tech text-slate-200">
                            {(['A', 'B'] as const).map((slot) => {
                              const t = slot === 'A' ? draft.trialA : draft.trialB;
                              return (
                                <tr key={slot} className="border-b border-slate-800/70 last:border-b-0">
                                  <td className="py-2 px-2.5 font-bold text-amber-300">
                                    Trial {slot}
                                    {t && <div className="text-[9px] text-slate-500 font-normal">{t.modelVersion}</div>}
                                  </td>
                                  {t ? (
                                    <>
                                      <td className="py-2 px-2.5">{t.settings.canopyHeatSharePct}%</td>
                                      <td className="py-2 px-2.5 text-slate-300">
                                        {t.settings.lampDistCm}cm · {t.settings.co2Pct.toFixed(2)}% · {t.settings.feedSalinityGL}g/L
                                      </td>
                                      <td className="py-2 px-2.5">{t.readings.canopyTempC.toFixed(1)} °C</td>
                                      <td className="py-2 px-2.5">{t.readings.photosynthesisRate.toFixed(1)} /min</td>
                                      <td className="py-2 px-2.5">{t.readings.extDesalKw.toFixed(1)} kW</td>
                                      <td className="py-2 px-2.5">{t.readings.productSalinityGL.toFixed(2)} g/L</td>
                                    </>
                                  ) : (
                                    <td colSpan={6} className="py-2 px-2.5 text-slate-500 font-sans italic">
                                      Not captured yet — set controls and click Capture Trial {slot}.
                                    </td>
                                  )}
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>

                      <div
                        className={`text-[11px] px-3 py-2 rounded-xl border ${
                          comparisonCheck.valid
                            ? 'bg-emerald-500/10 border-emerald-400/40 text-emerald-200'
                            : 'bg-slate-900/70 border-slate-700/70 text-slate-300'
                        }`}
                      >
                        {comparisonCheck.valid
                          ? 'Controlled comparison valid ✓ (all control variables held fixed; live slider changes will not alter captured rows unless replaced).'
                          : comparisonCheck.errors[0]}
                      </div>
                    </div>

                    {/* Evidence Step 2: Recommendation, Citations & Teacher Rubric */}
                    <div className="glass-card rounded-2xl p-4 space-y-3 border-emerald-400/30">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-300 flex items-center gap-1.5">
                          <ClipboardCheck className="w-4 h-4" /> Evidence Step 2: Recommendation &amp; Cited Trade-Off
                        </h3>
                        <button
                          type="button"
                          aria-expanded={showRubric}
                          onClick={() => setShowRubric((v) => !v)}
                          className="text-[11px] text-sky-300 hover:text-sky-200 underline cursor-pointer"
                        >
                          {showRubric ? 'Hide Teacher Rubric' : 'View Teacher Rubric'}
                        </button>
                      </div>

                      {(staleConflict || externalNewerDraft) && (
                        <div
                          role="status"
                          className="p-3 rounded-xl bg-amber-500/15 border border-amber-400/50 text-xs text-amber-100 flex flex-wrap items-center justify-between gap-2"
                        >
                          <span>
                            {staleConflict
                              ? staleConflict.message
                              : `Another tab saved a newer comparison draft (rev #${externalNewerDraft?.draftRevision}). Load it to avoid submitting outdated rows.`}
                          </span>
                          <button
                            id="sync3-load-latest-draft"
                            type="button"
                            onClick={handleLoadLatestDraft}
                            className="px-3 py-1.5 rounded-lg bg-amber-400 text-slate-950 font-bold text-xs shrink-0 cursor-pointer"
                          >
                            Load Latest Saved Draft &amp; Review
                          </button>
                        </div>
                      )}

                      {showRubric && (
                        <div className="p-3 rounded-xl bg-slate-950/75 border border-slate-700/70 text-[11px] text-slate-300 space-y-1">
                          <div className="font-bold text-amber-300">
                            Teacher Science Reasoning Rubric (Human-Reviewed Against Your Captured Rows)
                          </div>
                          <p>1. <strong>Fair Test Control:</strong> Varies only Canopy Heat Share while holding lamp distance, CO₂, ambient temp, feed salinity, and 72 L/h output constant.</p>
                          <p>
                            2. <strong>Accurate Evidence Synthesis:</strong>{' '}
                            {draft.trialA && draft.trialB
                              ? `Uses captured Trial A (${draft.trialA.settings.canopyHeatSharePct}%: ${draft.trialA.readings.canopyTempC.toFixed(1)} °C, ${draft.trialA.readings.photosynthesisRate.toFixed(1)} /min, ${draft.trialA.readings.extDesalKw.toFixed(1)} kW) and Trial B (${draft.trialB.settings.canopyHeatSharePct}%: ${draft.trialB.readings.canopyTempC.toFixed(1)} °C, ${draft.trialB.readings.photosynthesisRate.toFixed(1)} /min, ${draft.trialB.readings.extDesalKw.toFixed(1)} kW).`
                              : 'Quotes exact readings matching both captured Trial A and Trial B rows.'}
                          </p>
                          <p>3. <strong>Trade-Off Mechanism:</strong> Explains how shifting 50.0 kW CHP heat toward the canopy warms enzymes (P05→B06) while increasing electric boiler trim power toward 50.0 kW net (58.0 kW gross minus 8.0 kW internal condenser feed preheating to 55.8 °C, with 38.9 kW rejected to the cooling loop; balanced boiler limit ≤ 35.0 kW).</p>
                          <p>
                            4. <strong>Salinity Justification:</strong>{' '}
                            {draft.trialA && draft.trialB
                              ? `Accounts for why distillate salinity stays ${draft.trialA.readings.productSalinityGL.toFixed(2)} g/L (1.0% of ${draft.trialA.settings.feedSalinityGL} g/L feed, within ≤ 0.50 g/L scenario irrigation target) across both captured trials under constant-output distillation (C10).`
                              : 'Accounts for why distillate salinity (1.0% of chosen feed salinity: 0.04, 0.12, 0.24 g/L at 4, 12, 24 g/L vs ≤ 0.50 g/L scenario irrigation target) stays invariant across heat splits (C10).'}
                          </p>
                        </div>
                      )}

                      <div>
                        <label htmlFor="sync3-recommendation" className="block text-xs font-medium text-slate-200 mb-1">
                          Select Operating Recommendation
                        </label>
                        <select
                          id="sync3-recommendation"
                          value={draft.recommendationId}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              recommendationId: e.target.value as SynC3RecommendationId | '',
                            }))
                          }
                          aria-label="Select operating recommendation"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white"
                        >
                          <option value="">— Choose a defensible operating allocation —</option>
                          {SYN_C3_RECOMMENDATION_OPTIONS.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.label}
                            </option>
                          ))}
                        </select>
                      </div>

                      {/* Structured Mechanically Verified Per-Row Citations */}
                      <div className="space-y-2.5">
                        <div className="text-[11px] font-bold uppercase tracking-wider text-sky-300">
                          Mechanically Verified Citations (Bound to Captured Rows &amp; Revisions)
                        </div>
                        {(['A', 'B'] as const).map((slot) => {
                          const cits = draft.citations ?? createEmptySynC3Citations();
                          const rowCit = cits[slot];
                          const capturedRow = slot === 'A' ? draft.trialA : draft.trialB;
                          const errs = rowErrors[slot];
                          const isVerified =
                            Boolean(capturedRow) &&
                            errs.length === 0 &&
                            rowCit.plant.trialId === slot &&
                            rowCit.plant.trialRevision === capturedRow?.revision &&
                            rowCit.plant.valueText.trim().length > 0 &&
                            rowCit.power.trialId === slot &&
                            rowCit.power.trialRevision === capturedRow?.revision &&
                            rowCit.power.valueText.trim().length > 0;
                          return (
                            <div
                              key={slot}
                              id={`sync3-cite-row-${slot}`}
                              className={`p-3 rounded-xl border space-y-2 ${
                                errs.length > 0
                                  ? 'border-rose-400/60 bg-rose-950/25'
                                  : isVerified
                                  ? 'border-emerald-400/40 bg-emerald-950/20'
                                  : 'border-slate-700/70 bg-slate-950/50'
                              }`}
                            >
                              <div className="flex items-center justify-between gap-2 flex-wrap text-xs">
                                <span className="font-bold text-amber-300">
                                  Row {slot} Citation{' '}
                                  <span className="font-mono-tech text-[10px] text-slate-400">
                                    {capturedRow
                                      ? `(Trial ${slot} rev #${capturedRow.revision} · ${capturedRow.settings.canopyHeatSharePct}%)`
                                      : `(Capture Trial ${slot} first)`}
                                  </span>
                                </span>
                                <span
                                  className={`text-[10px] font-mono-tech px-2 py-0.5 rounded-full ${
                                    errs.length > 0
                                      ? 'bg-rose-500/25 text-rose-200'
                                      : isVerified
                                      ? 'bg-emerald-500/25 text-emerald-200'
                                      : 'bg-slate-800 text-slate-400'
                                  }`}
                                >
                                  {errs.length > 0 ? `Row ${slot} Needs Attention` : isVerified ? 'Citations Bound ✓' : 'Pending Citation'}
                                </span>
                              </div>

                              {(['plant', 'power'] as const).map((field) => {
                                const cit = rowCit[field];
                                const metricOptions =
                                  field === 'plant' ? PLANT_CITATION_METRICS : POWER_CITATION_METRICS;
                                return (
                                  <div key={field} className="space-y-1">
                                    <div className="text-[10px] uppercase tracking-wider text-slate-400">
                                      {field === 'plant' ? `Trial ${slot} Plant / Temp Reading` : `Trial ${slot} Heating Power Reading`}
                                    </div>
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
                                      <select
                                        id={`sync3-cite-${slot}-${field}-trial`}
                                        aria-label={`Row ${slot} ${field} bound trial`}
                                        value={cit.trialId}
                                        onChange={(e) =>
                                          updateRowCitation(slot, field, {
                                            trialId: e.target.value as 'A' | 'B' | '',
                                          })
                                        }
                                        className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white"
                                      >
                                        <option value="">Trial…</option>
                                        <option value="A">
                                          Trial A {draft.trialA ? `(rev #${draft.trialA.revision})` : ''}
                                        </option>
                                        <option value="B">
                                          Trial B {draft.trialB ? `(rev #${draft.trialB.revision})` : ''}
                                        </option>
                                      </select>

                                      <select
                                        id={`sync3-cite-${slot}-${field}-metric`}
                                        aria-label={`Row ${slot} ${field} metric`}
                                        value={cit.metric}
                                        onChange={(e) => {
                                          const m = e.target.value as SynC3CitationMetric;
                                          updateRowCitation(slot, field, {
                                            metric: m,
                                            unit: SYN_C3_METRIC_META[m]?.unit ?? cit.unit,
                                          });
                                        }}
                                        className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white"
                                      >
                                        {metricOptions.map((m) => (
                                          <option key={m} value={m}>
                                            {SYN_C3_METRIC_META[m].label}
                                          </option>
                                        ))}
                                      </select>

                                      <input
                                        id={`sync3-cite-${slot}-${field}-value`}
                                        type="text"
                                        inputMode="decimal"
                                        aria-label={`Row ${slot} ${field} numeric value`}
                                        placeholder={field === 'plant' ? 'e.g. 12.2' : 'e.g. 10.0'}
                                        value={cit.valueText}
                                        onChange={(e) =>
                                          updateRowCitation(slot, field, { valueText: e.target.value })
                                        }
                                        className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] font-mono-tech text-white placeholder-slate-500"
                                      />

                                      <select
                                        id={`sync3-cite-${slot}-${field}-unit`}
                                        aria-label={`Row ${slot} ${field} unit`}
                                        value={cit.unit}
                                        onChange={(e) =>
                                          updateRowCitation(slot, field, {
                                            unit: e.target.value as SynC3CitationUnit | '',
                                          })
                                        }
                                        className="px-2 py-1.5 rounded-lg bg-slate-900 border border-slate-700 text-[11px] text-white"
                                      >
                                        <option value="">Unit…</option>
                                        {CITATION_UNITS.map((u) => (
                                          <option key={u} value={u}>
                                            {u}
                                          </option>
                                        ))}
                                      </select>
                                    </div>
                                  </div>
                                );
                              })}

                              {errs.length > 0 && (
                                <ul className="text-[11px] text-rose-200 list-disc pl-4 space-y-0.5 pt-1">
                                  {errs.map((re, idx) => (
                                    <li key={idx}>{re}</li>
                                  ))}
                                </ul>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      <div>
                        <label htmlFor="sync3-reasoning" className="block text-xs font-medium text-slate-200 mb-1">
                          Scientific Reasoning Explanation (Teacher Rubric Review — Cite Your Captured Trials Consistently)
                        </label>
                        <textarea
                          id="sync3-reasoning"
                          rows={3}
                          value={draft.reasoningText}
                          onChange={(e) =>
                            updateDraft((prev) => ({
                              ...prev,
                              reasoningText: e.target.value,
                            }))
                          }
                          placeholder="Explain how warming the canopy changes strawberry enzyme kinetics (B06), electric boiler trim duty (P05), and constant-output distillate salinity (C10)..."
                          aria-label="Explain trade-off for teacher rubric review"
                          className="w-full px-3 py-2 rounded-xl bg-slate-950/80 border border-slate-700 text-xs text-white placeholder-slate-500"
                        />
                      </div>

                      {(evidenceErrors.length > 0 || staleConflict) && (
                        <div
                          ref={alertBoxRef}
                          tabIndex={-1}
                          role="alert"
                          aria-live="assertive"
                          className="p-3 rounded-xl bg-rose-500/15 border border-rose-400/50 text-xs text-rose-100 space-y-1"
                        >
                          <div className="font-bold">
                            {staleConflict
                              ? 'Stale evidence submission rejected (+0 XP):'
                              : 'Evidence submission incomplete (+0 XP):'}
                          </div>
                          {staleConflict ? (
                            <p>{staleConflict.message}</p>
                          ) : (
                            <ul className="list-disc pl-4 space-y-0.5">
                              {evidenceErrors.map((err, i) => (
                                <li key={i}>{err}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      )}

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
                              : resolutionOutcome.educatorPreview
                              ? 'Educator Mode preview validated (+0 assessed XP awarded; previously earned progress preserved).'
                              : resolutionOutcome.alreadyCompleted
                              ? 'Already resolved — replay submission verified (+0 extra XP awarded; original accepted evidence preserved).'
                              : `Evidence accepted & crisis resolved! (+${resolutionOutcome.awardedXp} XP awarded, durably saved).`}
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

                      <button
                        id="sync3-submit-evidence"
                        type="button"
                        disabled={isSubmitting}
                        onClick={handleSubmitEvidence}
                        className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-emerald-500 to-amber-400 text-slate-950 hover:brightness-110 disabled:opacity-60 flex items-center justify-center gap-2 transition cursor-pointer"
                      >
                        <Sparkles className="w-4 h-4" />
                        <span>
                          {isEducatorMode
                            ? 'Validate Evidence (Educator Preview: +0 Assessed XP)'
                            : isCompleted
                            ? 'Resubmit Evidence (Replay: +0 Extra XP)'
                            : 'Submit Evidence & Resolve Crisis (+300 XP)'}
                        </span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
