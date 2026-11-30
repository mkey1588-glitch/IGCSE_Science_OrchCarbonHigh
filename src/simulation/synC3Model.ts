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

export const SYN_C3_MODEL_VERSION = 'SYN-C3-v2.0';
export const SUPPORTED_SYN_C3_MODEL_VERSIONS = ['SYN-C3-v1.0', 'SYN-C3-v1.1', 'SYN-C3-v2.0'] as const;

/**
 * Documented Physical & Process Model Constants for SYN-C3 (`SYN-C3-v2.0`)
 * ("Conservatory Desalination & Heat-Recovery Trade-Off"):
 *
 * 1. Gross vs Net Single-Stage Vacuum Distillation Thermal Balance (65.0 °C boil, 72 L/h = 0.0200 kg/s distillate):
 *    - Evaporative latent heat (water at 65 °C, h_fg = 2,345 kJ/kg): 0.0200 × 2345 = 46.90 kW.
 *    - Sensible feed heating (144 L/h = 0.0400 kg/s brackish estuary feed, 8.0 °C -> 65.0 °C,
 *      ΔT = 57.0 K, cp = 4.184 kJ/(kg·K)): 0.0400 × 4.184 × 57.0 = 9.54 kW.
 *      Split into:
 *        • Internal condenser feed preheater (8.0 °C -> 55.8 °C, 9.2 K pinch below 65.0 °C vapour): 8.00 kW.
 *        • Evaporator final sensible trim (55.8 °C -> 65.0 °C): 1.54 kW (8.00 + 1.54 = 9.54 kW).
 *    - Vacuum vessel & piping thermal losses: 1.56 kW.
 *    - Total gross distiller duty: 46.90 + 9.54 + 1.56 = 58.00 kW.
 *    - Condenser latent-heat partition (46.90 kW released when 72 L/h vapour condenses at 65.0 °C):
 *        • Internal feed preheating (bounded by < 9.54 kW sensible limit): 8.00 kW.
 *        • Heat rejected to estuary cooling-water loop: 46.90 - 8.00 = 38.90 kW.
 *    - Net external thermal duty supplied by CHP recovered heat + electric trim boiler:
 *      Q_DESAL_NET_KW = 58.00 - 8.00 = 50.00 kW (= 1.54 trim + 46.90 latent + 1.56 losses >= 48.46 kW).
 *
 * 2. CHP Waste-Heat Allocation Balance (P05):
 *    - Total recovered CHP waste heat available: P_REC_AVAIL_KW = 50.0 kW.
 *    - Allocation: `recCanopyKw = 50.0 * (canopyHeatSharePct / 100)`.
 *    - Remaining CHP heat `recDesalAvailKw = 50.0 - recCanopyKw` offsets net distiller duty up to 50.0 kW
 *      (`recDesalUsedKw = min(50.0, recDesalAvailKw)`); `recVentedKw = max(0, recDesalAvailKw - 50.0) = 0.0 kW`.
 *    - Exact CHP conservation: `recCanopyKw + recDesalUsedKw + recVentedKw === 50.0 kW`.
 *    - Electric trim boiler duty: `extDesalKw = 50.0 - recDesalUsedKw` (so `recDesalUsedKw + extDesalKw === 50.0 kW`,
 *      plus `8.00 kW` internal condenser feed preheat === `58.00 kW` gross still duty).
 *    - Continuous substation balanced trim-boiler budget: `balancedMaxExtKw = 35.0 kW` (so 60% at 30.0 kW and
 *      70% at 35.0 kW qualify as Balanced Allocation, while 80% Peak Crop requires 40.0 kW external trim).
 *    - Glasshouse energy balance (ambient `8.0 °C`, glazing conductance `UA = 2.0 kW/°C`):
 *      `canopyTempC = 8.0 + recCanopyKw / 2.0`.
 *
 * 3. Salt Separation Balance (C10):
 *    - 50% water recovery (144 L/h brackish estuary feed -> 72 L/h potable distillate + 72 L/h brine).
 *    - Non-volatile dissolved NaCl rejection efficiency: `ETA_SALT_REJECTION = 0.990`.
 *      `productSalinityGL = feedSalinityGL * (1 - 0.990)` (4 -> 0.04, 12 -> 0.12, 24 -> 0.24 g/L).
 *      `brineSalinityGL = 2 * feedSalinityGL - productSalinityGL` (exact salt mass conservation).
 *    - Scenario potable irrigation target: `productSalinityGL <= 0.50 g/L`.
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
  feedFlowLh: 144,
  boilTempC: 65.0,
  preheatOutTempC: 55.8,
  latentHeatKjPerKg: 2345,
  evapLatentKw: 46.9,
  sensiblePreheatKw: 9.54,
  vesselLossKw: 1.56,
  grossDesalDutyKw: 58.0,
  internalCondenserRecoveryKw: 8.0,
  condenserCoolingRejectKw: 38.9,
  desalHeatDutyKw: 50.0,
  waterOutputLh: 72,
  saltRejectionFrac: 0.99,
  maxPotableSalinityGL: 0.5,
  minCropRatePerMin: 42.0,
  balancedMaxExtKw: 35.0,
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
  condenserCoolingRejectKw: number;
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
    condenserCoolingRejectKw: SYN_C3_CONSTANTS.condenserCoolingRejectKw,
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
      condenserCoolingRejectKw: s.condenserCoolingRejectKw,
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
    summary: 'Hits ≥ 42.0 bubbles/min crop output while keeping external electric trim power ≤ 35.0 kW (30.0 kW at 60%, 35.0 kW at 70%).',
  },
  {
    id: 'peak_yield_80',
    label: 'Peak Crop Allocation (80% canopy heat share)',
    summary: 'Reaches the 28.0 °C enzyme optimum for maximum yield when 40.0 kW high-load external electric heat is available.',
  },
  {
    id: 'desal_first_0_40',
    label: 'Desalination-First Allocation (0%–40% canopy share)',
    summary: 'Minimises electric boiler power (0.0–20.0 kW) but chills canopy below the 42.0 bubbles/min harvest threshold.',
  },
  {
    id: 'canopy_all_100',
    label: 'Full Canopy Diversion (100% canopy share)',
    summary: 'Overshoots 28 °C optimum (33.0 °C, lowering rate) while forcing maximum 50.0 kW external boiler load.',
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

function normalizeProseUnit(rawUnit: string | undefined): SynC3CitationUnit | null {
  if (!rawUnit) return null;
  const u = rawUnit.toLowerCase().replace(/\s+/g, '');
  if (u === '/min' || u === 'bubbles/min') return '/min';
  if (u === '°c') return '°C';
  if (u === 'kw') return 'kW';
  if (u === 'g/l') return 'g/L';
  return null;
}

function matchesSnapshotForUnit(
  val: number,
  unit: SynC3CitationUnit,
  snap: SynC3TrialSnapshot,
  other: SynC3TrialSnapshot,
  ctx: string,
  allowSystemConstants: boolean
): boolean {
  if (unit === '/min') {
    if (Math.abs(val - snap.readings.photosynthesisRate) <= 0.05) return true;
    if (
      allowSystemConstants &&
      (Math.abs(val - 42) <= 0.05 || Math.abs(val - 60) <= 0.05) &&
      Math.abs(val - other.readings.photosynthesisRate) > 0.05 &&
      /(?:target|threshold|minimum|min\b|ceiling|max\b|harvest|viable|plateau|limit|≥|>=)/i.test(ctx)
    ) {
      return true;
    }
    return false;
  }

  if (unit === '°C') {
    if (Math.abs(val - snap.readings.canopyTempC) <= 0.05) return true;
    if (!allowSystemConstants) return false;
    if (
      Math.abs(val - 8) <= 0.05 &&
      Math.abs(val - other.readings.canopyTempC) > 0.05 &&
      /(?:ambient|outside|feed|inlet)/i.test(ctx)
    ) {
      return true;
    }
    if (
      Math.abs(val - 28) <= 0.05 &&
      Math.abs(val - other.readings.canopyTempC) > 0.05 &&
      /(?:opt|peak|enzyme|ceiling)/i.test(ctx)
    ) {
      return true;
    }
    if (
      Math.abs(val - 35) <= 0.05 &&
      Math.abs(val - other.readings.canopyTempC) > 0.05 &&
      /(?:max|limit|cap|≤|<=)/i.test(ctx)
    ) {
      return true;
    }
    if (
      (Math.abs(val - 55.8) <= 0.05 || Math.abs(val - 65) <= 0.05) &&
      /(?:preheat|boil|still|vacuum|condens)/i.test(ctx)
    ) {
      return true;
    }
    return false;
  }

  if (unit === 'kW') {
    if (Math.abs(val - snap.readings.extDesalKw) <= 0.05) return true;
    const isOtherExt = Math.abs(val - other.readings.extDesalKw) <= 0.05;
    const mentionsChpSplit = /\b(?:chp|split|recovered|canopy\s*heat|offset|desal\s*used|allocation)\b/i.test(
      ctx
    );
    if (
      (!isOtherExt || mentionsChpSplit) &&
      (Math.abs(val - snap.readings.recCanopyKw) <= 0.05 ||
        Math.abs(val - snap.readings.recDesalUsedKw) <= 0.05)
    ) {
      return true;
    }
    if (allowSystemConstants) {
      const sysConstants =
        snap.modelVersion === 'SYN-C3-v2.0'
          ? [50, 58, 8, 38.9, 46.9, 9.54, 1.54, 1.56, 35]
          : [50, 58, 16, 42, 46.9, 9.53, 1.57, 28, 32];
      const matchesSys = sysConstants.some((c) => Math.abs(val - c) <= 0.05);
      if (
        matchesSys &&
        !isOtherExt &&
        /\b(?:chp|total|available|gross|net|condenser|preheat|cool|reject|latent|loss|limit|budget|max|split|recovery)\b/i.test(
          ctx
        )
      ) {
        return true;
      }
    }
    return false;
  }

  // 'g/L'
  if (Math.abs(val - snap.readings.productSalinityGL) <= 0.005) return true;
  if (
    Math.abs(val - snap.settings.feedSalinityGL) <= 0.05 ||
    Math.abs(val - snap.readings.brineSalinityGL) <= 0.05
  ) {
    return true;
  }
  if (
    allowSystemConstants &&
    Math.abs(val - 0.5) <= 0.01 &&
    /(?:target|limit|threshold|below|under|irrigation|potable|≤|<=)/i.test(ctx)
  ) {
    return true;
  }
  return false;
}

/**
 *Splits multi-trial sentences at clause boundaries (including contrasting conjunctions such as
 * `whereas` / `while` and new `Trial A/B` subject anchors) while keeping inline comparative
 * prepositional references (`up from Trial A's baseline...`) inside the enclosing trial's span.
 */
function splitSentenceIntoTrialSpans(sentence: string): string[] {
  const rawParts = sentence
    .split(/,?\s*\b(?:whereas|while|whilst|but|and|vs\.?|versus)\b\s*(?=[^.;]*\btrial\s*[ab]\b)/i)
    .map((s) => s.trim())
    .filter(Boolean);

  const out: string[] = [];
  for (const part of rawParts) {
    const anchors = Array.from(part.matchAll(/\btrial\s*([ab])\b/gi));
    const splitPoints: number[] = [];
    for (let i = 1; i < anchors.length; i++) {
      const idx = anchors[i].index ?? 0;
      const before = part.slice(Math.max(0, idx - 32), idx);
      if (!/\b(?:from|than|with|to|of|against|for|in)\s*$/i.test(before)) {
        splitPoints.push(idx);
      }
    }
    if (splitPoints.length === 0) {
      out.push(part);
    } else {
      let prev = 0;
      for (const sp of splitPoints) {
        const piece = part.slice(prev, sp).trim();
        if (piece) out.push(piece);
        prev = sp;
      }
      const tail = part.slice(prev).trim();
      if (tail) out.push(tail);
    }
  }
  return out;
}

const COMPARATIVE_PHRASE_RE =
  /\b(?:(?:up|down|rising|risen|rose|increased|increasing|decreased|decreasing|fell|climbing|jumped|starting)\s+from|from\s+(?:the\s+|a\s+)?(?:cold\s+|low\s+|initial\s+)?baseline(?:\s+of)?|against\s+(?:the\s+|a\s+)?baseline(?:\s+of)?|compared\s+(?:with|to)(?:\s+a\s+baseline\s+of)?|rather\s+than|instead\s+of)\s+(?:(?:the\s+|a\s+)?(?:cold\s+|low\s+)?baseline\s+(?:of\s+)?|(?:trial\s*([ab])(?:'s)?\s*(?:cold\s+)?(?:baseline\s+(?:of\s+)?|reading\s+(?:of\s+)?|rate\s+(?:of\s+)?|at\s+|of\s+)?))?(\d+(?:\.\d+)?)\s*(bubbles\s*\/\s*min|\/min|°c|kw|g\/l|%)?(?:\s+(?:for|in)\s+trial\s*([ab]))?/gi;

/**
 * Deterministically grades every assessable scientific claim in prose against captured
 * Trial A and Trial B snapshots:
 * - Splits single-sentence swaps ("Trial A gives ..., whereas Trial B gives ...") cleanly
 * - Validates and masks explicit baseline-reference phrases ("up from the baseline of 12.2 /min")
 * - Checks attributed %, /min, °C, kW, and g/L claims against the bound trial's readings
 */
function validateProseTrialClaims(
  text: string,
  trialA: SynC3TrialSnapshot,
  trialB: SynC3TrialSnapshot
): { A: string[]; B: string[] } {
  const rowErrors = { A: [] as string[], B: [] as string[] };
  const sentences = text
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

  for (const sentence of sentences) {
    const spans = splitSentenceIntoTrialSpans(sentence);
    for (const span of spans) {
      const mTrial = span.match(/\btrial\s*([ab])\b/i);
      let slot: 'A' | 'B' | null = mTrial ? (mTrial[1].toUpperCase() as 'A' | 'B') : null;

      if (!slot) {
        const shareMentions = Array.from(span.matchAll(/(?<![0-9.])(\d{1,3})\s*%/g)).map((m) =>
          Number(m[1])
        );
        const matchesA = shareMentions.includes(trialA.settings.canopyHeatSharePct);
        const matchesB = shareMentions.includes(trialB.settings.canopyHeatSharePct);
        if (matchesA && !matchesB) slot = 'A';
        else if (matchesB && !matchesA) slot = 'B';
      }

      if (!slot) {
        // Completely unanchored clause: reject any unit-tagged claim that matches neither trial nor system constants
        for (const mUnit of span.matchAll(/(?<![0-9.])(\d+(?:\.\d+)?)\s*(bubbles\s*\/\s*min|\/min|°c|kw|g\/l)\b/gi)) {
          const val = Number(mUnit[1]);
          const unit = normalizeProseUnit(mUnit[2]);
          if (!unit) continue;
          const idx = mUnit.index ?? 0;
          const ctx = span.slice(Math.max(0, idx - 35), idx + mUnit[0].length + 35);
          const okA = matchesSnapshotForUnit(val, unit, trialA, trialB, ctx, true);
          const okB = matchesSnapshotForUnit(val, unit, trialB, trialA, ctx, true);
          if (!okA && !okB) {
            rowErrors.A.push(
              `Row A/B needs attention: written claim '${mUnit[1]} ${unit}' does not match either captured trial.`
            );
            break;
          }
        }
        continue;
      }

      const snap = slot === 'A' ? trialA : trialB;
      const other = slot === 'A' ? trialB : trialA;
      const otherSlot: 'A' | 'B' = slot === 'A' ? 'B' : 'A';
      const exclusiveOther = slot === 'A' ? exclusiveB : exclusiveA;

      // 1. Validate & mask explicit comparative baseline phrases ("up from the baseline of 12.2 /min")
      let directSpan = span.replace(
        COMPARATIVE_PHRASE_RE,
        (full, preTrial, rawNum, rawUnit, postTrial, offset) => {
          const refSlot = (preTrial || postTrial || otherSlot).toUpperCase() as 'A' | 'B';
          const refSnap = refSlot === 'A' ? trialA : trialB;
          const refOther = refSlot === 'A' ? trialB : trialA;
          const refVal = Number(rawNum);
          const refUnit = normalizeProseUnit(rawUnit);
          const ctx = span.slice(Math.max(0, offset - 25), offset + full.length + 25);

          if (rawUnit && rawUnit.trim() === '%') {
            if (Math.round(refVal) !== refSnap.settings.canopyHeatSharePct) {
              rowErrors[slot].push(
                `Row ${slot} needs attention: comparative baseline cites ${rawNum}% for Trial ${refSlot} (captured at ${refSnap.settings.canopyHeatSharePct}%).`
              );
            }
          } else if (refUnit) {
            if (!matchesSnapshotForUnit(refVal, refUnit, refSnap, refOther, ctx, true)) {
              rowErrors[slot].push(
                `Row ${slot} needs attention: comparative baseline cites ${rawNum} ${refUnit} for Trial ${refSlot}, which does not match Trial ${refSlot}'s captured readings.`
              );
            }
          } else {
            const validBare =
              Math.abs(refVal - refSnap.readings.photosynthesisRate) <= 0.05 ||
              Math.abs(refVal - refSnap.readings.canopyTempC) <= 0.05 ||
              Math.abs(refVal - refSnap.readings.extDesalKw) <= 0.05 ||
              Math.abs(refVal - refSnap.readings.productSalinityGL) <= 0.005;
            if (!validBare) {
              rowErrors[slot].push(
                `Row ${slot} needs attention: comparative baseline cites '${rawNum}', which does not match Trial ${refSlot}.`
              );
            }
          }
          return ' '.repeat(full.length);
        }
      );

      // Strip secondary comparative "X%–Y%" range descriptions (e.g. "60%-70%")
      directSpan = directSpan.replace(/\b\d{1,3}\s*%\s*[–-]\s*\d{1,3}\s*%/g, (m) => ' '.repeat(m.length));

      // 2. Validate percentage canopy heat share attributed directly to this Trial
      for (const mShare of directSpan.matchAll(/(?<![0-9.])(\d{1,3})\s*%/g)) {
        const share = Number(mShare[1]);
        const idx = mShare.index ?? 0;
        const ctx = directSpan.slice(Math.max(0, idx - 30), idx + mShare[0].length + 30);
        if ((share === 99 || share === 1) && /(?:reject|salin|nacl|salt|feed|retention)/i.test(ctx)) {
          continue;
        }
        if (share !== snap.settings.canopyHeatSharePct) {
          rowErrors[slot].push(
            `Row ${slot} needs attention: prose assigns ${share}% to Trial ${slot}, which is captured at ${snap.settings.canopyHeatSharePct}%.`
          );
          break;
        }
      }

      // 3. Validate every unit-tagged metric value attributed directly to this Trial
      let unitFlagged = false;
      for (const mUnit of directSpan.matchAll(/(?<![0-9.])(\d+(?:\.\d+)?)\s*(bubbles\s*\/\s*min|\/min|°c|kw|g\/l)\b/gi)) {
        const val = Number(mUnit[1]);
        const unit = normalizeProseUnit(mUnit[2]);
        if (!unit) continue;
        const idx = mUnit.index ?? 0;
        const ctx = directSpan.slice(Math.max(0, idx - 35), idx + mUnit[0].length + 35);
        if (!matchesSnapshotForUnit(val, unit, snap, other, ctx, true)) {
          rowErrors[slot].push(
            `Row ${slot} needs attention: your written explanation attributes ${mUnit[1]} ${unit} to Trial ${slot}, which is inconsistent with Trial ${slot}'s captured readings (${snap.readings.photosynthesisRate.toFixed(
              1
            )} /min, ${snap.readings.canopyTempC.toFixed(1)} °C, ${snap.readings.extDesalKw.toFixed(1)} kW).`
          );
          unitFlagged = true;
          break;
        }
      }

      // 4. Catch unit-less swapped decimals matching the other trial's exclusive readings
      if (!unitFlagged) {
        for (const otherVal of exclusiveOther) {
          if (clauseMentionsNumber(directSpan, otherVal)) {
            rowErrors[slot].push(
              `Row ${slot} needs attention: your written explanation attributes ${otherVal.toFixed(1)} (a Trial ${otherSlot} value) to Trial ${slot}.`
            );
            break;
          }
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
  const tol = cit.metric === 'productSalinityGL' ? 0.005 : 0.05;
  if (Math.abs(parsed - actual) > tol) {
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
      'Recommendation rejected by physical constraints: 100% canopy diversion pushes temperature above the 28 °C enzyme optimum (to 33.0 °C) while driving external electric boiler duty to its maximum 50.0 kW.'
    );
  } else if (trialA && trialB) {
    if (input.recommendationId === 'balanced_60_70') {
      const hasBalancedTrial = [trialA, trialB].some((t) => {
        const limitKw =
          t.modelVersion === SYN_C3_MODEL_VERSION ? SYN_C3_CONSTANTS.balancedMaxExtKw : 28.0;
        return (
          t.settings.canopyHeatSharePct >= 60 &&
          t.settings.canopyHeatSharePct <= 70 &&
          t.readings.photosynthesisRate >= SYN_C3_CONSTANTS.minCropRatePerMin &&
          t.readings.extDesalKw <= limitKw &&
          t.readings.productSalinityGL <= SYN_C3_CONSTANTS.maxPotableSalinityGL
        );
      });
      if (!hasBalancedTrial) {
        errors.push(
          'To recommend Balanced Allocation (60%–70%), capture at least one trial in 60%–70% achieving ≥ 42.0 bubbles/min with external electric trim power ≤ 35.0 kW.'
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
          'To recommend Peak Crop Allocation (80%), capture an 80% canopy-share trial showing the 28.0 °C peak yield alongside its 40.0 kW external power trade-off.'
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
      const proseContradictions = validateProseTrialClaims(text, trialA, trialB);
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
