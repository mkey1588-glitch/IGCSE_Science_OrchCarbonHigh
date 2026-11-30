import {
  SimulationOutput,
  SynC3AcceptedSubmission,
  SynC3CitationMetric,
  SynC3CitationUnit,
  SynC3EvidenceDraft,
  SynC3IndependentVariable,
  SynC3RecommendationId,
  SynC3RowCitationPair,
  SynC3SingleCitation,
  SynC3TrialSnapshot,
} from '../types/science';
import { computeB06Photosynthesis } from './scienceMath';

export const SYN_C3_MODEL_VERSION = 'SYN-C3-v1.1';
export const SUPPORTED_SYN_C3_MODEL_VERSIONS = ['SYN-C3-v1.0', 'SYN-C3-v1.1'] as const;

/**
 * Documented Physical & Process Model Constants for SYN-C3 (`SYN-C3-v1.1`)
 * ("Conservatory Desalination & Heat-Recovery Trade-Off"):
 *
 * 1. Gross vs Net Single-Stage Vacuum Distillation Thermal Balance (65.0 °C boil, 72 L/h = 0.0200 kg/s distillate):
 *    - Evaporative latent heat (water at 65 °C, h_fg = 2,345 kJ/kg): 0.0200 × 2345 = 46.90 kW.
 *    - Sensible feed heating (144 L/h brackish estuary water +8 °C -> +65 °C, ΔT = 57 K, cp = 4.184 kJ/(kg·K)):
 *      0.0400 × 4.184 × 57 = 9.53 kW.
 *    - Vacuum vessel thermal losses: 1.57 kW.
 *    - Total gross thermal duty: 46.90 + 9.53 + 1.57 = 58.00 kW.
 *    - Internal vapour-condenser heat recovery (condensing 72 L/h vapour back-warms incoming estuary feed,
 *      separate from CHP allocation): Q_condenser_rec = 16.00 kW.
 *    - Net external thermal duty supplied by CHP recovered heat + electric trim boiler:
 *      Q_DESAL_NET_KW = 58.00 - 16.00 = 42.00 kW.
 *
 * 2. CHP Waste-Heat Allocation Balance (P05):
 *    - Total recovered CHP waste heat available: P_REC_AVAIL_KW = 50.0 kW.
 *    - Allocation: `recCanopyKw = 50.0 * (canopyHeatSharePct / 100)`.
 *    - Remaining CHP heat `recDesalAvailKw = 50.0 - recCanopyKw` offsets net distiller duty up to 42.0 kW
 *      (`recDesalUsedKw = min(42.0, recDesalAvailKw)`); surplus above 42.0 kW is vented (`recVentedKw`).
 *    - Exact CHP conservation: `recCanopyKw + recDesalUsedKw + recVentedKw === 50.0 kW`.
 *    - Electric trim boiler duty: `extDesalKw = 42.0 - recDesalUsedKw` (so `recDesalUsedKw + extDesalKw === 42.0 kW`,
 *      and total net + internal = 58.0 kW gross evaporator duty).
 *    - Glasshouse energy balance (ambient `8.0 °C`, glazing conductance `UA = 2.0 kW/°C`):
 *      `canopyTempC = 8.0 + recCanopyKw / 2.0`.
 *
 * 3. Salt Separation Balance (C10):
 *    - 50% water recovery (144 L/h brackish estuary feed -> 72 L/h potable distillate + 72 L/h brine).
 *    - Non-volatile dissolved NaCl rejection efficiency: `ETA_SALT_REJECTION = 0.990`.
 *      `productSalinityGL = feedSalinityGL * (1 - 0.990)` (e.g., 0.12 g/L at 12 g/L feed, 0.24 g/L at 24 g/L feed).
 *      `brineSalinityGL = 2 * feedSalinityGL - productSalinityGL` (exact salt mass conservation).
 *    - Scenario potable irrigation threshold: `productSalinityGL <= 0.50 g/L`.
 *
 * 4. Plant Response (B06):
 *    - Evaluates `computeB06Photosynthesis(lampDistCm, co2Pct, canopyTempC)` (max 60.0 O₂ bubbles/min ceiling at 28 °C).
 *
 * 5. Valid Ranges:
 *    - `canopyHeatSharePct ∈ [0, 100]%`, `lampDistCm ∈ [10, 40] cm`, `co2Pct ∈ [0.04, 0.18]%`, `feedSalinityGL ∈ [4, 24] g/L`.
 */
export const SYN_C3_CONSTANTS = {
  recHeatAvailableKw: 50.0,
  ambientTempC: 8.0,
  canopyUaKwPerC: 2.0,
  latentHeatKjPerKg: 2345,
  evapLatentKw: 46.9,
  sensiblePreheatKw: 9.53,
  vesselLossKw: 1.57,
  grossDesalDutyKw: 58.0,
  internalCondenserRecoveryKw: 16.0,
  desalHeatDutyKw: 42.0,
  waterOutputLh: 72,
  saltRejectionFrac: 0.99,
  maxPotableSalinityGL: 0.5,
  minCropRatePerMin: 42.0,
  balancedMaxExtKw: 28.0,
} as const;

export const SYN_C3_DEFAULTS = {
  canopyHeatSharePct: 20,
  lampDistCm: 15,
  co2Pct: 0.14,
  feedSalinityGL: 12,
} as const;

export const SYN_C3_METRIC_META: Record<
  SynC3CitationMetric,
  { label: string; group: 'plant' | 'power'; unit: SynC3CitationUnit; decimals: number }
> = {
  photosynthesisRate: { label: 'Crop Photosynthesis Rate', group: 'plant', unit: '/min', decimals: 1 },
  canopyTempC: { label: 'Canopy Temperature', group: 'plant', unit: '°C', decimals: 1 },
  extDesalKw: { label: 'External Electric Boiler Power', group: 'power', unit: 'kW', decimals: 1 },
  recCanopyKw: { label: 'CHP Heat to Canopy', group: 'power', unit: 'kW', decimals: 1 },
  recDesalUsedKw: { label: 'CHP Heat to Desalination', group: 'power', unit: 'kW', decimals: 1 },
  productSalinityGL: { label: 'Distillate Salinity', group: 'plant', unit: 'g/L', decimals: 2 },
};

export interface SynC3ComputedState {
  canopyHeatSharePct: number;
  lampDistCm: number;
  co2Pct: number;
  feedSalinityGL: number;
  canopyTempC: number;
  recCanopyKw: number;
  recDesalUsedKw: number;
  recVentedKw: number;
  extDesalKw: number;
  grossDesalKw: number;
  internalCondenserKw: number;
  photosynthesisRate: number;
  limitingFactor: string;
  productSalinityGL: number;
  brineSalinityGL: number;
  waterOutputLh: number;
  ambientTempC: number;
}

const r1 = (n: number) => Math.round(n * 10) / 10;
const r2 = (n: number) => Math.round(n * 100) / 100;
const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

export function normalizeSynC3Params(params: Record<string, number>) {
  return {
    canopyHeatSharePct: clamp(
      Math.round(params.canopyHeatSharePct ?? SYN_C3_DEFAULTS.canopyHeatSharePct),
      0,
      100
    ),
    lampDistCm: r1(clamp(params.lampDistCm ?? SYN_C3_DEFAULTS.lampDistCm, 10, 40)),
    co2Pct: r2(clamp(params.co2Pct ?? SYN_C3_DEFAULTS.co2Pct, 0.04, 0.18)),
    feedSalinityGL: r1(clamp(params.feedSalinityGL ?? SYN_C3_DEFAULTS.feedSalinityGL, 4, 24)),
  };
}

export function computeSynC3State(params: Record<string, number>): SynC3ComputedState {
  const { canopyHeatSharePct, lampDistCm, co2Pct, feedSalinityGL } = normalizeSynC3Params(params);
  const recCanopyKw = r1(SYN_C3_CONSTANTS.recHeatAvailableKw * (canopyHeatSharePct / 100));
  const recDesalAvailKw = r1(SYN_C3_CONSTANTS.recHeatAvailableKw - recCanopyKw);
  const recDesalUsedKw = r1(Math.min(SYN_C3_CONSTANTS.desalHeatDutyKw, recDesalAvailKw));
  const recVentedKw = r1(Math.max(0, recDesalAvailKw - SYN_C3_CONSTANTS.desalHeatDutyKw));
  const extDesalKw = r1(Math.max(0, SYN_C3_CONSTANTS.desalHeatDutyKw - recDesalUsedKw));

  const canopyTempC = r1(
    SYN_C3_CONSTANTS.ambientTempC + recCanopyKw / SYN_C3_CONSTANTS.canopyUaKwPerC
  );

  const bio = computeB06Photosynthesis(lampDistCm, co2Pct, canopyTempC);

  const productSalinityGL = r2(feedSalinityGL * (1 - SYN_C3_CONSTANTS.saltRejectionFrac));
  const brineSalinityGL = r2(2 * feedSalinityGL - productSalinityGL);

  return {
    canopyHeatSharePct,
    lampDistCm,
    co2Pct,
    feedSalinityGL,
    canopyTempC,
    recCanopyKw,
    recDesalUsedKw,
    recVentedKw,
    extDesalKw,
    grossDesalKw: SYN_C3_CONSTANTS.grossDesalDutyKw,
    internalCondenserKw: SYN_C3_CONSTANTS.internalCondenserRecoveryKw,
    photosynthesisRate: bio.bubbles,
    limitingFactor: bio.limitingFactor,
    productSalinityGL,
    brineSalinityGL,
    waterOutputLh: SYN_C3_CONSTANTS.waterOutputLh,
    ambientTempC: SYN_C3_CONSTANTS.ambientTempC,
  };
}

export function evaluateSynC3Simulation(params: Record<string, number>): SimulationOutput {
  const s = computeSynC3State(params);
  const cropOk = s.photosynthesisRate >= SYN_C3_CONSTANTS.minCropRatePerMin && s.canopyTempC <= 35;
  const waterOk = s.productSalinityGL <= SYN_C3_CONSTANTS.maxPotableSalinityGL;
  const balancedBudgetOk = s.extDesalKw <= SYN_C3_CONSTANTS.balancedMaxExtKw;
  const goalMet = cropOk && waterOk;

  const sweepShares = Array.from(
    new Set([0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100, s.canopyHeatSharePct])
  ).sort((a, b) => a - b);

  const pts = sweepShares.map((share) => {
    const pointState = computeSynC3State({ ...params, canopyHeatSharePct: share });
    return { x: share, y: pointState.photosynthesisRate };
  });

  const progress = Math.round(
    clamp(
      (s.photosynthesisRate / SYN_C3_CONSTANTS.minCropRatePerMin) * 70 +
        (waterOk ? 20 : 5) +
        (balancedBudgetOk ? 10 : 0),
      5,
      100
    )
  );

  const scientificFeedback = !waterOk
    ? `Distillate salinity (${s.productSalinityGL.toFixed(2)} g/L from ${s.feedSalinityGL} g/L feed) exceeds the scenario irrigation target (≤ 0.50 g/L).`
    : !cropOk
    ? `Crop rate ${s.photosynthesisRate.toFixed(1)} /min (canopy ${s.canopyTempC.toFixed(1)} °C) is below the ≥ 42.0 /min crop target; electric boiler duty is ${s.extDesalKw.toFixed(1)} kW and distillate holds at ${s.productSalinityGL.toFixed(2)} g/L (${s.feedSalinityGL} g/L feed -> ≤ 0.50 g/L target, ${s.waterOutputLh} L/h).`
    : `Viable crop output ${s.photosynthesisRate.toFixed(1)} /min at ${s.canopyTempC.toFixed(1)} °C, distillate ${s.productSalinityGL.toFixed(2)} g/L from ${s.feedSalinityGL} g/L feed (${s.waterOutputLh} L/h), CHP split ${s.recCanopyKw.toFixed(1)} / ${s.recDesalUsedKw.toFixed(1)} kW, electric boiler ${s.extDesalKw.toFixed(1)} kW.`;

  return {
    metrics: [
      {
        label: 'Photosynthesis (B06)',
        value: `${s.photosynthesisRate.toFixed(1)} /min`,
        highlight: cropOk,
      },
      {
        label: 'Canopy T & Power',
        value: `${s.canopyTempC.toFixed(1)} °C · Ext ${s.extDesalKw.toFixed(1)} kW`,
        highlight: cropOk && balancedBudgetOk,
      },
      {
        label: 'Distillate Salinity (C10)',
        value: `${s.productSalinityGL.toFixed(2)} g/L (${s.waterOutputLh} L/h)`,
        highlight: waterOk,
      },
    ],
    graph: {
      title: 'Strawberry Photosynthesis vs Canopy Heat Share',
      xLabel: 'Canopy Heat Share (%)',
      yLabel: 'O₂ Bubbles / min',
      points: pts,
      markerX: s.canopyHeatSharePct,
      markerY: s.photosynthesisRate,
      xDecimals: 0,
      yDecimals: 1,
    },
    goalMet,
    goalProgress: progress,
    scientificFeedback,
    visualState: {
      score: progress,
      canopyTempC: s.canopyTempC,
      photosynthesisRate: s.photosynthesisRate,
      recCanopyKw: s.recCanopyKw,
      recDesalUsedKw: s.recDesalUsedKw,
      extDesalKw: s.extDesalKw,
      productSalinityGL: s.productSalinityGL,
    },
  };
}

export function createEmptyCitation(
  trialId: 'A' | 'B' | '' = '',
  trialRevision: number | null = null,
  metric: SynC3CitationMetric | '' = '',
  unit: SynC3CitationUnit | '' = ''
): SynC3SingleCitation {
  return {
    trialId,
    trialRevision,
    metric,
    valueText: '',
    unit,
  };
}

export function createEmptyRowCitationPair(
  slot: 'A' | 'B',
  trialRevision: number | null = null
): SynC3RowCitationPair {
  return {
    plant: createEmptyCitation(slot, trialRevision, 'photosynthesisRate', '/min'),
    power: createEmptyCitation(slot, trialRevision, 'extDesalKw', 'kW'),
  };
}

export function createEmptySynC3Citations(): { A: SynC3RowCitationPair; B: SynC3RowCitationPair } {
  return {
    A: createEmptyRowCitationPair('A', null),
    B: createEmptyRowCitationPair('B', null),
  };
}

export function normalizeTrialSnapshot(
  raw: unknown,
  fallbackSlot: 'A' | 'B',
  fallbackRevision: number
): SynC3TrialSnapshot | null {
  if (!raw || typeof raw !== 'object') return null;
  const t = raw as Partial<SynC3TrialSnapshot>;
  if (!t.settings || !t.readings) return null;
  return {
    trialId: t.trialId === 'A' || t.trialId === 'B' ? t.trialId : fallbackSlot,
    revision:
      typeof t.revision === 'number' && Number.isFinite(t.revision) && t.revision >= 1
        ? Math.floor(t.revision)
        : fallbackRevision,
    modelVersion: typeof t.modelVersion === 'string' && t.modelVersion ? t.modelVersion : 'SYN-C3-v1.0',
    capturedAt: typeof t.capturedAt === 'string' && t.capturedAt ? t.capturedAt : new Date().toISOString(),
    settings: t.settings,
    readings: t.readings,
  };
}

export function normalizeRowCitation(
  raw: Partial<SynC3SingleCitation> | undefined,
  defaultTrialId: 'A' | 'B',
  defaultMetric: SynC3CitationMetric,
  defaultUnit: SynC3CitationUnit
): SynC3SingleCitation {
  const metric =
    raw?.metric && raw.metric in SYN_C3_METRIC_META ? (raw.metric as SynC3CitationMetric) : defaultMetric;
  const trialId = raw?.trialId === 'A' || raw?.trialId === 'B' || raw?.trialId === '' ? raw.trialId : defaultTrialId;
  const unit =
    raw?.unit === '/min' || raw?.unit === '°C' || raw?.unit === 'kW' || raw?.unit === 'g/L' || raw?.unit === ''
      ? raw.unit
      : defaultUnit;
  const trialRevision =
    typeof raw?.trialRevision === 'number' && Number.isFinite(raw.trialRevision) && raw.trialRevision >= 1
      ? Math.floor(raw.trialRevision)
      : null;
  return {
    trialId,
    trialRevision,
    metric,
    valueText: typeof raw?.valueText === 'string' ? raw.valueText : '',
    unit,
  };
}

/**
 * Normalizes a saved draft (including legacy `SYN-C3-v1.0` drafts with no `revision` or `citations`).
 * Preserves recoverable trials and reasoning text while leaving missing citations blank/unbound so
 * explicit citation verification is still required before scoring.
 */
export function normalizeSynC3Draft(raw: unknown): SynC3EvidenceDraft {
  const parsed = (raw && typeof raw === 'object' ? raw : {}) as Partial<SynC3EvidenceDraft>;
  const trialA = normalizeTrialSnapshot(parsed.trialA, 'A', 1);
  const trialB = normalizeTrialSnapshot(parsed.trialB, 'B', trialA ? trialA.revision + 1 : 2);
  const selectedIndependentVar: SynC3IndependentVariable =
    parsed.selectedIndependentVar === 'lampDistCm' ||
    parsed.selectedIndependentVar === 'co2Pct' ||
    parsed.selectedIndependentVar === 'feedSalinityGL'
      ? parsed.selectedIndependentVar
      : 'canopyHeatSharePct';

  const rec =
    parsed.recommendationId === 'balanced_60_70' ||
    parsed.recommendationId === 'peak_yield_80' ||
    parsed.recommendationId === 'desal_first_0_40' ||
    parsed.recommendationId === 'canopy_all_100'
      ? parsed.recommendationId
      : '';

  const citations = {
    A: {
      plant: normalizeRowCitation(parsed.citations?.A?.plant, 'A', 'photosynthesisRate', '/min'),
      power: normalizeRowCitation(parsed.citations?.A?.power, 'A', 'extDesalKw', 'kW'),
    },
    B: {
      plant: normalizeRowCitation(parsed.citations?.B?.plant, 'B', 'photosynthesisRate', '/min'),
      power: normalizeRowCitation(parsed.citations?.B?.power, 'B', 'extDesalKw', 'kW'),
    },
  };

  return {
    draftRevision:
      typeof parsed.draftRevision === 'number' && Number.isFinite(parsed.draftRevision) && parsed.draftRevision >= 0
        ? Math.floor(parsed.draftRevision)
        : 0,
    ...(typeof parsed.writerId === 'string' && parsed.writerId.length > 0 ? { writerId: parsed.writerId } : {}),
    selectedIndependentVar,
    trialA,
    trialB,
    citations,
    recommendationId: rec,
    reasoningText: typeof parsed.reasoningText === 'string' ? parsed.reasoningText : '',
  };
}

export function captureSynC3TrialSnapshot(
  trialId: 'A' | 'B',
  params: Record<string, number>,
  revision = 1
): SynC3TrialSnapshot {
  const s = computeSynC3State(params);
  return {
    trialId,
    revision,
    modelVersion: SYN_C3_MODEL_VERSION,
    capturedAt: new Date().toISOString(),
    settings: {
      canopyHeatSharePct: s.canopyHeatSharePct,
      lampDistCm: s.lampDistCm,
      co2Pct: s.co2Pct,
      feedSalinityGL: s.feedSalinityGL,
    },
    readings: {
      canopyTempC: s.canopyTempC,
      photosynthesisRate: s.photosynthesisRate,
      recCanopyKw: s.recCanopyKw,
      recDesalUsedKw: s.recDesalUsedKw,
      recVentedKw: s.recVentedKw,
      extDesalKw: s.extDesalKw,
      grossDesalKw: s.grossDesalKw,
      internalCondenserKw: s.internalCondenserKw,
      productSalinityGL: s.productSalinityGL,
      brineSalinityGL: s.brineSalinityGL,
      waterOutputLh: s.waterOutputLh,
    },
  };
}

export const SYN_C3_RECOMMENDATION_OPTIONS: {
  id: SynC3RecommendationId;
  label: string;
  summary: string;
}[] = [
  {
    id: 'balanced_60_70',
    label: 'Balanced Allocation (60%–70% canopy heat share)',
    summary: 'Hits ≥ 42.0 bubbles/min crop output while keeping external desalination power ≤ 28.0 kW.',
  },
  {
    id: 'peak_yield_80',
    label: 'Peak Crop Allocation (80% canopy heat share)',
    summary: 'Reaches the 28.0 °C enzyme optimum for maximum yield when ≥ 32.0 kW external electric heat is available.',
  },
  {
    id: 'desal_first_0_40',
    label: 'Desalination-First Allocation (0%–40% canopy share)',
    summary: 'Minimises electric boiler power but chills canopy below the 42.0 bubbles/min harvest threshold.',
  },
  {
    id: 'canopy_all_100',
    label: 'Full Canopy Diversion (100% canopy share)',
    summary: 'Overshoots 28 °C optimum (33.0 °C, lowering rate) while forcing maximum 42.0 kW external boiler load.',
  },
];

export interface SynC3ComparisonValidation {
  valid: boolean;
  errors: string[];
}

export function validateSynC3Comparison(
  trialA: SynC3TrialSnapshot | null,
  trialB: SynC3TrialSnapshot | null,
  independentVar: SynC3IndependentVariable
): SynC3ComparisonValidation {
  const errors: string[] = [];

  if (independentVar !== 'canopyHeatSharePct') {
    errors.push(
      'This crisis evaluates the heat-allocation trade-off: select "Canopy Share of Recovered Heat (%)" as the independent variable and hold lighting, CO₂, and feed salinity constant.'
    );
  }
  if (!trialA || !trialB) {
    errors.push('Capture both Trial A and Trial B before validating or submitting the controlled comparison.');
    return { valid: false, errors };
  }
  if (
    !SUPPORTED_SYN_C3_MODEL_VERSIONS.includes(trialA.modelVersion as (typeof SUPPORTED_SYN_C3_MODEL_VERSIONS)[number]) ||
    !SUPPORTED_SYN_C3_MODEL_VERSIONS.includes(trialB.modelVersion as (typeof SUPPORTED_SYN_C3_MODEL_VERSIONS)[number])
  ) {
    errors.push(`Re-capture trials under the current simulation model version (${SYN_C3_MODEL_VERSION}).`);
  }

  const confounded: string[] = [];
  if (trialA.settings.lampDistCm !== trialB.settings.lampDistCm) {
    confounded.push(
      `LED lamp distance changed (${trialA.settings.lampDistCm} cm in Trial A vs ${trialB.settings.lampDistCm} cm in Trial B)`
    );
  }
  if (trialA.settings.co2Pct !== trialB.settings.co2Pct) {
    confounded.push(
      `CO₂ concentration changed (${trialA.settings.co2Pct.toFixed(2)}% in Trial A vs ${trialB.settings.co2Pct.toFixed(2)}% in Trial B)`
    );
  }
  if (trialA.settings.feedSalinityGL !== trialB.settings.feedSalinityGL) {
    confounded.push(
      `Feed salinity changed (${trialA.settings.feedSalinityGL} g/L in Trial A vs ${trialB.settings.feedSalinityGL} g/L in Trial B)`
    );
  }
  if (confounded.length > 0) {
    errors.push(
      `Confounded comparison — hold all control variables constant between Trial A and Trial B: ${confounded.join('; ')}.`
    );
  }

  if (trialA.settings.canopyHeatSharePct === trialB.settings.canopyHeatSharePct) {
    errors.push(
      `Identical trials cannot demonstrate a trade-off: both Trial A and Trial B are at ${trialA.settings.canopyHeatSharePct}% canopy heat share. Adjust canopy share before capturing a replacement trial.`
    );
  }

  const anyViable = [trialA, trialB].some(
    (t) =>
      t.readings.photosynthesisRate >= SYN_C3_CONSTANTS.minCropRatePerMin &&
      t.readings.canopyTempC <= 35 &&
      t.readings.productSalinityGL <= SYN_C3_CONSTANTS.maxPotableSalinityGL
  );
  if (!anyViable) {
    errors.push(
      'At least one captured trial in your comparison must meet the viable conservatory target (≥ 42.0 bubbles/min, canopy ≤ 35 °C, product salinity ≤ 0.50 g/L); a cold/low-allocation baseline may serve as the other trial.'
    );
  }

  return { valid: errors.length === 0, errors };
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function clauseMentionsNumber(clause: string, val: number): boolean {
  const dec = val.toFixed(1);
  if (new RegExp(`(^|[^0-9.])${escapeRegExp(dec)}(?![0-9.]|\\s*%)`).test(clause)) return true;
  if (Math.abs(val - Math.round(val)) < 1e-9) {
    return new RegExp(`(^|[^0-9.])${escapeRegExp(val.toFixed(0))}\\s*(?:/min|bubbles|°c|deg|kw\\b)`, 'i').test(
      clause
    );
  }
  return false;
}

/**
 * Detects swapped prose claims (e.g. assigning Trial B's 48.8 /min or 22.0 kW to "Trial A" and
 * Trial A's 12.2 /min or 2.0 kW to "Trial B").
 */
function checkProseClauseContradictions(
  text: string,
  trialA: SynC3TrialSnapshot,
  trialB: SynC3TrialSnapshot
): { A: string[]; B: string[] } {
  const rowErrors = { A: [] as string[], B: [] as string[] };
  const clauses = text
    .split(/(?:[;\n]+|\.(?=\s|$))/)
    .map((s) => s.trim())
    .filter(Boolean);
  const exclusiveA = [
    trialA.readings.photosynthesisRate,
    trialA.readings.canopyTempC,
    trialA.readings.extDesalKw,
  ].filter(
    (v) =>
      Math.abs(v - trialB.readings.photosynthesisRate) > 0.25 &&
      Math.abs(v - trialB.readings.canopyTempC) > 0.25 &&
      Math.abs(v - trialB.readings.extDesalKw) > 0.25
  );
  const exclusiveB = [
    trialB.readings.photosynthesisRate,
    trialB.readings.canopyTempC,
    trialB.readings.extDesalKw,
  ].filter(
    (v) =>
      Math.abs(v - trialA.readings.photosynthesisRate) > 0.25 &&
      Math.abs(v - trialA.readings.canopyTempC) > 0.25 &&
      Math.abs(v - trialA.readings.extDesalKw) > 0.25
  );

  for (const clause of clauses) {
    const hasA = /\btrial\s*a\b/i.test(clause);
    const hasB = /\btrial\s*b\b/i.test(clause);
    if (hasA && !hasB) {
      const mShare = clause.match(/\btrial\s*a\b[^%]{0,24}?(?<![0-9.])(\d{1,3})\s*%/i);
      if (mShare && Number(mShare[1]) !== trialA.settings.canopyHeatSharePct) {
        rowErrors.A.push(
          `Row A needs attention: prose assigns ${mShare[1]}% to Trial A, which is captured at ${trialA.settings.canopyHeatSharePct}%.`
        );
      }
      for (const bVal of exclusiveB) {
        if (clauseMentionsNumber(clause, bVal)) {
          rowErrors.A.push(
            `Row A needs attention: your written explanation attributes ${bVal.toFixed(1)} (a Trial B value) to Trial A.`
          );
          break;
        }
      }
    } else if (hasB && !hasA) {
      const mShare = clause.match(/\btrial\s*b\b[^%]{0,24}?(?<![0-9.])(\d{1,3})\s*%/i);
      if (mShare && Number(mShare[1]) !== trialB.settings.canopyHeatSharePct) {
        rowErrors.B.push(
          `Row B needs attention: prose assigns ${mShare[1]}% to Trial B, which is captured at ${trialB.settings.canopyHeatSharePct}%.`
        );
      }
      for (const aVal of exclusiveA) {
        if (clauseMentionsNumber(clause, aVal)) {
          rowErrors.B.push(
            `Row B needs attention: your written explanation attributes ${aVal.toFixed(1)} (a Trial A value) to Trial B.`
          );
          break;
        }
      }
    }
  }
  return rowErrors;
}

function validateSingleBoundCitation(
  cit: SynC3SingleCitation,
  slot: 'A' | 'B',
  expectedGroup: 'plant' | 'power',
  snapshot: SynC3TrialSnapshot
): string | null {
  if (cit.trialId !== slot) {
    return `Row ${slot} needs attention: ${expectedGroup} citation is bound to ${
      cit.trialId ? `Trial ${cit.trialId}` : 'no trial'
    } instead of Trial ${slot} — bind each row to its own captured trial rather than reusing one trial's citation.`;
  }
  if (!cit.metric || !(cit.metric in SYN_C3_METRIC_META)) {
    return `Row ${slot} needs attention: select a verified ${expectedGroup} metric.`;
  }
  const meta = SYN_C3_METRIC_META[cit.metric];
  if (meta.group !== expectedGroup) {
    return `Row ${slot} needs attention: ${meta.label} is not a valid ${expectedGroup} citation metric.`;
  }
  if (cit.trialRevision !== snapshot.revision) {
    return `Row ${slot} needs attention: Trial ${slot} was captured/replaced at rev #${snapshot.revision} (${snapshot.settings.canopyHeatSharePct}%), invalidating your previous citation (rev ${
      cit.trialRevision ?? 'unbound'
    }); re-enter Row ${slot}'s readings.`;
  }
  const trimmed = cit.valueText.trim();
  if (!trimmed) {
    return `Row ${slot} needs attention: enter the captured ${meta.label} reading (${snapshot.readings[cit.metric].toFixed(
      meta.decimals
    )} ${meta.unit}).`;
  }
  const parsed = Number(trimmed);
  if (!Number.isFinite(parsed)) {
    return `Row ${slot} needs attention: '${cit.valueText}' is not a valid numeric value for ${meta.label}.`;
  }
  if (cit.unit !== meta.unit) {
    return `Row ${slot} needs attention: ${meta.label} requires unit '${meta.unit}', not '${cit.unit || 'missing'}'.`;
  }
  const actual = snapshot.readings[cit.metric];
  if (Math.abs(parsed - actual) > 0.05) {
    return `Row ${slot} needs attention: ${meta.label} in Trial ${slot} (rev #${snapshot.revision}, ${snapshot.settings.canopyHeatSharePct}%) is ${actual.toFixed(
      meta.decimals
    )} ${meta.unit}, not ${trimmed} ${cit.unit}.`;
  }
  return null;
}

export interface SynC3SubmissionInput {
  draftRevision?: number;
  selectedIndependentVar: SynC3IndependentVariable;
  trialA: SynC3TrialSnapshot | null;
  trialB: SynC3TrialSnapshot | null;
  citations?: {
    A: SynC3RowCitationPair;
    B: SynC3RowCitationPair;
  };
  recommendationId: SynC3RecommendationId | '';
  reasoningText: string;
}

export interface SynC3SubmissionValidation {
  valid: boolean;
  errors: string[];
  rowErrors: { A: string[]; B: string[] };
  submission?: SynC3AcceptedSubmission;
}

export function validateSynC3Submission(input: SynC3SubmissionInput): SynC3SubmissionValidation {
  const comp = validateSynC3Comparison(input.trialA, input.trialB, input.selectedIndependentVar);
  const errors = [...comp.errors];
  const rowErrors: { A: string[]; B: string[] } = { A: [], B: [] };

  const trialA = input.trialA;
  const trialB = input.trialB;

  if (!input.recommendationId) {
    errors.push('Select an operating recommendation supported by your captured comparison.');
  } else if (input.recommendationId === 'desal_first_0_40') {
    errors.push(
      'Recommendation rejected by physical constraints: 0%–40% canopy allocation fails to maintain ≥ 42.0 bubbles/min crop photosynthesis in 8.0 °C ambient conditions.'
    );
  } else if (input.recommendationId === 'canopy_all_100') {
    errors.push(
      'Recommendation rejected by physical constraints: 100% canopy diversion pushes temperature above the 28 °C enzyme optimum (to 33.0 °C) while driving external electric boiler duty to its maximum 42.0 kW.'
    );
  } else if (trialA && trialB) {
    if (input.recommendationId === 'balanced_60_70') {
      const hasBalancedTrial = [trialA, trialB].some(
        (t) =>
          t.settings.canopyHeatSharePct >= 60 &&
          t.settings.canopyHeatSharePct <= 70 &&
          t.readings.photosynthesisRate >= SYN_C3_CONSTANTS.minCropRatePerMin &&
          t.readings.extDesalKw <= SYN_C3_CONSTANTS.balancedMaxExtKw &&
          t.readings.productSalinityGL <= SYN_C3_CONSTANTS.maxPotableSalinityGL
      );
      if (!hasBalancedTrial) {
        errors.push(
          'To recommend Balanced Allocation (60%–70%), capture at least one trial in 60%–70% achieving ≥ 42.0 bubbles/min with external desalination power ≤ 28.0 kW.'
        );
      }
    } else if (input.recommendationId === 'peak_yield_80') {
      const hasPeakTrial = [trialA, trialB].some(
        (t) =>
          t.settings.canopyHeatSharePct === 80 &&
          t.readings.photosynthesisRate >= SYN_C3_CONSTANTS.minCropRatePerMin &&
          t.readings.productSalinityGL <= SYN_C3_CONSTANTS.maxPotableSalinityGL
      );
      if (!hasPeakTrial) {
        errors.push(
          'To recommend Peak Crop Allocation (80%), capture an 80% canopy-share trial showing the 28.0 °C peak yield alongside its 32.0 kW external power trade-off.'
        );
      }
    }
  }

  const normalizedCitations = input.citations ?? createEmptySynC3Citations();

  if (trialA && trialB) {
    const errA1 = validateSingleBoundCitation(normalizedCitations.A.plant, 'A', 'plant', trialA);
    const errA2 = validateSingleBoundCitation(normalizedCitations.A.power, 'A', 'power', trialA);
    const errB1 = validateSingleBoundCitation(normalizedCitations.B.plant, 'B', 'plant', trialB);
    const errB2 = validateSingleBoundCitation(normalizedCitations.B.power, 'B', 'power', trialB);

    if (errA1) rowErrors.A.push(errA1);
    if (errA2) rowErrors.A.push(errA2);
    if (errB1) rowErrors.B.push(errB1);
    if (errB2) rowErrors.B.push(errB2);

    // Reject reusing the exact same citation signature across both trials
    const sigA = `${normalizedCitations.A.plant.trialId}:${normalizedCitations.A.plant.metric}:${normalizedCitations.A.plant.valueText.trim()}|${normalizedCitations.A.power.trialId}:${normalizedCitations.A.power.metric}:${normalizedCitations.A.power.valueText.trim()}`;
    const sigB = `${normalizedCitations.B.plant.trialId}:${normalizedCitations.B.plant.metric}:${normalizedCitations.B.plant.valueText.trim()}|${normalizedCitations.B.power.trialId}:${normalizedCitations.B.power.metric}:${normalizedCitations.B.power.valueText.trim()}`;
    if (
      normalizedCitations.A.plant.valueText.trim() &&
      sigA === sigB
    ) {
      rowErrors.B.push(
        'Row B needs attention: identical citation set cannot be reused for both Trial A and Trial B.'
      );
    }
  }

  const text = input.reasoningText.trim();
  const lower = text.toLowerCase();
  if (text.length < 30) {
    errors.push(
      'Write a scientific explanation (≥ 30 characters) for teacher rubric review explaining the trade-off between crop output, heating power, and constant distillate purity.'
    );
  } else {
    const mentionsBio = /(photosynth|bubble|\/min|crop|enzyme|temp|°c)/i.test(lower);
    const mentionsEnergyOrSalt = /(kw|power|electric|boiler|heat|desal|salinit|g\/l)/i.test(lower);
    if (!mentionsBio || !mentionsEnergyOrSalt) {
      errors.push(
        'Your written explanation (for teacher review) must address both strawberry photosynthesis/canopy temperature AND desalination power or distillate salinity.'
      );
    }
    if (trialA && trialB) {
      const proseContradictions = checkProseClauseContradictions(text, trialA, trialB);
      rowErrors.A.push(...proseContradictions.A);
      rowErrors.B.push(...proseContradictions.B);
    }
  }

  errors.push(...rowErrors.A, ...rowErrors.B);

  if (errors.length > 0 || !trialA || !trialB || !input.recommendationId) {
    return { valid: false, errors, rowErrors };
  }

  return {
    valid: true,
    errors: [],
    rowErrors: { A: [], B: [] },
    submission: {
      modelVersion: trialB.modelVersion === SYN_C3_MODEL_VERSION ? SYN_C3_MODEL_VERSION : trialA.modelVersion,
      basedOnDraftRevision: input.draftRevision ?? 0,
      selectedIndependentVar: input.selectedIndependentVar,
      trialA,
      trialB,
      citations: normalizedCitations,
      recommendationId: input.recommendationId,
      reasoningText: text,
      submittedAt: new Date().toISOString(),
    },
  };
}
