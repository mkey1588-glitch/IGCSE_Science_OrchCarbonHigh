import { SimulationOutput } from '../types/science';
import { evaluateSynC3Simulation } from './synC3Model';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const round = (v: number, digits = 1) => {
  const f = Math.pow(10, digits);
  return Math.round(v * f) / f;
};

function num(params: Record<string, number>, key: string, fallback = 0): number {
  const val = params[key];
  return Number.isFinite(val) ? val : fallback;
}

const B06_CANOPY_MAX_RATE = 60;

/**
 * Single shared photosynthesis rate model used identically by B06 live telemetry,
 * graph sweep points, and the graph marker.
 * Canopy/apparatus output saturates at B06_CANOPY_MAX_RATE = 60.0 O₂ bubbles/min.
 */
export function computeB06Photosynthesis(
  distCm: number,
  co2Pct: number,
  tempC: number
) {
  const lightFlux = Math.pow(20 / Math.max(1, distCm), 2) * 35;
  const co2Capacity = (co2Pct / 0.14) * 58;
  const tempFactor = tempC > 38 ? 0.25 : Math.exp(-Math.pow((tempC - 28) / 12, 2));
  const substrateCeiling = Math.min(lightFlux, co2Capacity, B06_CANOPY_MAX_RATE);
  const bubbles = round(clamp(substrateCeiling * tempFactor, 1, B06_CANOPY_MAX_RATE), 1);

  const substrateAtCeiling = lightFlux >= B06_CANOPY_MAX_RATE && co2Capacity >= B06_CANOPY_MAX_RATE;
  const lightLimiting = lightFlux < co2Capacity && lightFlux < B06_CANOPY_MAX_RATE;
  const atOptimalTemp = Math.abs(tempC - 28) < 0.05;
  const atModelCeiling = substrateAtCeiling && atOptimalTemp && bubbles >= 59.95;

  let limitingFactor: string;
  if (tempC > 35) {
    limitingFactor = 'High Temp (>35 °C Denaturing)';
  } else if (atModelCeiling) {
    limitingFactor = 'Model Saturated (60.0 /min ceiling)';
  } else if (substrateAtCeiling && tempC < 28) {
    limitingFactor = `Temperature (${tempC} °C < 28 °C opt.)`;
  } else if (substrateAtCeiling && tempC > 28) {
    limitingFactor = `Temperature (${tempC} °C > 28 °C opt.)`;
  } else if (!atOptimalTemp) {
    limitingFactor = lightLimiting ? `Light (1/d²) & Temp (${tempC} °C)` : `CO₂ & Temp (${tempC} °C)`;
  } else if (lightLimiting) {
    limitingFactor = 'Light Intensity (1/d²)';
  } else {
    limitingFactor = 'CO₂ Concentration';
  }

  return {
    bubbles,
    lightFlux,
    co2Capacity,
    tempFactor,
    substrateAtCeiling,
    atModelCeiling,
    atOptimalTemp,
    limitingFactor,
  };
}

/**
 * Ideal 25 °C strong-acid (25.0 cm³ HCl) / strong-base (0.10 mol/dm³ NaOH) titration model:
 * - Complete dissociation of HCl and NaOH, unit activity coefficients (γ = 1)
 * - Additive solution volumes V_total = (25.0 + V_NaOH) / 1000 dm³
 * - Auto-ionisation constant Kw = 1.0 × 10⁻¹⁴ mol²/dm⁶ at 25 °C
 */
export function calculateC07TitrationPh(naohAddedCm3: number, acidMolarity: number): number {
  const molH = acidMolarity * 0.025;
  const molOH = 0.10 * (naohAddedCm3 / 1000);
  const totalVolDm3 = (25.0 + naohAddedCm3) / 1000;
  const excessDelta = (molH - molOH) / totalVolDm3;

  if (Math.abs(excessDelta) < 1e-12) {
    return 7.0;
  }
  const kw = 1e-14;
  if (excessDelta > 0) {
    const hConc = 0.5 * (excessDelta + Math.sqrt(excessDelta * excessDelta + 4 * kw));
    return round(-Math.log10(hConc), 2);
  }
  const ohDelta = -excessDelta;
  const ohConc = 0.5 * (ohDelta + Math.sqrt(ohDelta * ohDelta + 4 * kw));
  return round(14 + Math.log10(ohConc), 2);
}

export function evaluateModuleSimulation(
  moduleId: string,
  params: Record<string, number>
): SimulationOutput {
  switch (moduleId) {
    // =========================================================================
    // BIOLOGY (B01 - B21)
    // =========================================================================
    case 'B01': {
      const cls = Math.round(num(params, 'specimenClass', 0));
      const dna = num(params, 'dnaMatchPct', 50);
      const labels = ['Arachnid (4 pairs)', 'Insect (3 pairs)', 'Crustacean (2 ant.)', 'Fern (Spores)'];
      const taxonMatch = cls === 2;
      const goalMet = taxonMatch && dna >= 90;
      const progress = clamp((taxonMatch ? 50 : 15) + (dna / 90) * 50, 0, 100);
      const pts = Array.from({ length: 12 }, (_, i) => {
        const x = 40 + i * 5.5;
        return { x: round(x, 0), y: round(Math.exp(-Math.pow((100 - x) / 35, 2)) * 100, 1) };
      });
      return {
        metrics: [
          { label: 'Selected Taxon', value: labels[cls] ?? labels[0], highlight: taxonMatch },
          { label: 'DNA Alignment', value: `${dna}%`, highlight: dna >= 90 },
          { label: 'Binomial Status', value: goalMet ? 'Carcinus maenas ✓' : 'Unverified' },
        ],
        graph: {
          title: 'Evolutionary Closeness vs DNA Sequence Match',
          xLabel: 'Shared DNA Bases (%)',
          yLabel: 'Clade Confidence (%)',
          points: pts,
          markerX: dna,
          markerY: round(Math.exp(-Math.pow((100 - dna) / 35, 2)) * 100, 1),
        },
        goalMet,
        goalProgress: round(progress, 0),
        scientificFeedback: goalMet
          ? 'Morphological key (2 pairs antennae) + 90%+ DNA homology confirm Carcinus maenas!'
          : 'Select Crustacean (2 pairs antennae, >4 leg pairs) and boost DNA alignment ≥ 90%.',
        visualState: { specimenClass: cls, dnaMatch: dna, ringGlow: goalMet },
      };
    }

    case 'B02': {
      const cellType = Math.round(num(params, 'cellType', 0));
      const zoom = num(params, 'objectiveZoom', 200);
      const actualUm = cellType === 2 ? 2.5 : 40;
      const imageMm = (actualUm * zoom) / 1000;
      const isPlant = cellType === 1;
      const goalMet = isPlant && zoom >= 1000;
      const progress = clamp((isPlant ? 45 : 15) + clamp(zoom / 1000, 0, 1) * 55, 0, 100);
      const pts = Array.from({ length: 15 }, (_, i) => {
        const m = 100 + i * 100;
        return { x: m, y: round((actualUm * m) / 1000, 1) };
      });
      return {
        metrics: [
          { label: 'Specimen', value: ['Animal Cheek', 'Plant Palisade', 'Bacterium'][cellType] ?? 'Cell', highlight: isPlant },
          { label: 'Magnification M', value: `${zoom}×`, highlight: zoom >= 1000 },
          { label: 'Projected Image I', value: `${round(imageMm, 1)} mm (A=${actualUm} µm)` },
        ],
        graph: {
          title: 'Projected Image Size (I = M × A)',
          xLabel: 'Magnification (×)',
          yLabel: 'Image Size (mm)',
          points: pts,
          markerX: zoom,
          markerY: round(imageMm, 1),
        },
        goalMet,
        goalProgress: round(progress, 0),
        scientificFeedback: goalMet
          ? 'Plant cell wall, chloroplasts, large vacuole & mitochondria resolved cleanly at ≥ 1000×!'
          : 'Switch slide to Plant Palisade Cell and increase magnification to ≥ 1000×.',
        visualState: { cellType, zoom, sharpness: clamp(zoom / 1200, 0.2, 1) },
      };
    }

    case 'B03': {
      const solute = num(params, 'soluteConc', 0.8);
      const atp = num(params, 'atpSupply', 20);
      const turgor = clamp(100 - solute * 85, 10, 100);
      const activeRate = clamp(atp * 0.95, 0, 100);
      const goalMet = turgor > 85 && activeRate >= 65;
      const progress = clamp((turgor / 85) * 50 + (activeRate / 65) * 50, 0, 100);
      const pts = Array.from({ length: 11 }, (_, i) => {
        const c = round(i * 0.1, 1);
        return { x: c, y: round(clamp(100 - c * 85, 10, 100), 1) };
      });
      return {
        metrics: [
          { label: 'Leaf Turgor', value: `${round(turgor, 0)}%`, highlight: turgor > 85 },
          { label: 'Active Pump Rate', value: `${round(activeRate, 0)}%`, highlight: activeRate >= 65 },
          { label: 'Cell State', value: solute <= 0.2 ? 'Turgid (Crisp)' : solute >= 0.6 ? 'Plasmolysed' : 'Flaccid' },
        ],
        graph: {
          title: 'Plant Cell Turgor vs External Solute Concentration',
          xLabel: 'Bath Solute (mol/dm³)',
          yLabel: 'Turgor Pressure (%)',
          points: pts,
          markerX: solute,
          markerY: round(turgor, 1),
        },
        goalMet,
        goalProgress: round(progress, 0),
        scientificFeedback: goalMet
          ? 'Hypotonic mist restores crisp vacuole turgor via osmosis while ATP drives root active transport!'
          : 'Lower bath solute ≤ 0.1–0.2 mol/dm³ for inward osmosis and raise ATP supply ≥ 70%.',
        visualState: { solute, turgor, atp },
      };
    }

    case 'B04': {
      const test = Math.round(num(params, 'reagentTest', 0));
      const temp = num(params, 'bathTempC', 25);
      const isBenedicts = test === 1;
      const reactionPct = isBenedicts ? clamp(((temp - 40) / 45) * 100, 0, 100) : 100;
      const goalMet = isBenedicts && temp >= 80;
      const progress = isBenedicts ? clamp((temp / 80) * 100, 10, 100) : 25;
      const pts = Array.from({ length: 16 }, (_, i) => {
        const t = 20 + i * 5;
        return { x: t, y: round(clamp(((t - 40) / 45) * 100, 0, 100), 1) };
      });
      const results = ['Blue-Black (Starch +)', temp >= 80 ? 'Brick-Red Cu₂O ✓' : temp >= 60 ? 'Green/Orange' : 'Blue (Needs Heat)', 'Lilac/Purple (Protein +)', 'Milky White Emulsion'];
      return {
        metrics: [
          { label: 'Assay Result', value: results[test] ?? 'Blue', highlight: goalMet },
          { label: 'Water Bath', value: `${temp} °C`, highlight: temp >= 80 },
          { label: 'DNA Rule', value: 'A = T, C ≡ G' },
        ],
        graph: {
          title: 'Benedict’s Cu₂O Precipitate Formation vs Bath Temp',
          xLabel: 'Water Bath (°C)',
          yLabel: 'Reduction Progress (%)',
          points: pts,
          markerX: temp,
          markerY: round(reactionPct, 1),
        },
        goalMet,
        goalProgress: round(progress, 0),
        scientificFeedback: goalMet
          ? 'Benedict’s reagent turns brick-red at ≥ 80 °C, confirming reducing sugars alongside DNA base pairing!'
          : 'Select Benedict’s (Sugar) tube and heat the water bath to ≥ 80 °C.',
        visualState: { reagentTest: test, bathTempC: temp, brickRed: goalMet },
      };
    }

    case 'B05': {
      const temp = num(params, 'tempC', 74);
      const ph = num(params, 'pH', 3.5);
      const denatured = temp > 52 || ph < 4.5 || ph > 10.5;
      const tempFactor = temp <= 40 ? Math.exp(-Math.pow((temp - 40) / 17, 2)) : Math.exp(-Math.pow((temp - 40) / 8, 2));
      const phFactor = Math.exp(-Math.pow((ph - 7.8) / 1.9, 2));
      const rate = clamp(tempFactor * phFactor * 100, 0, 100);
      const goalMet = rate >= 90 && !denatured;
      const pts = Array.from({ length: 15 }, (_, i) => {
        const t = 10 + i * 5;
        const tf = t <= 40 ? Math.exp(-Math.pow((t - 40) / 17, 2)) : Math.exp(-Math.pow((t - 40) / 8, 2));
        return { x: t, y: round(tf * phFactor * 100, 1) };
      });
      return {
        metrics: [
          { label: 'Stain Digestion', value: `${round(rate, 0)}%`, highlight: rate >= 90 },
          { label: 'Active Site', value: denatured ? 'DENATURED ✕' : 'Intact Lock-Key ✓', highlight: !denatured },
          { label: 'Conditions', value: `${temp} °C | pH ${ph}` },
        ],
        graph: {
          title: 'Enzyme Reaction Rate vs Wash Temperature',
          xLabel: 'Temperature (°C)',
          yLabel: 'Digestion Rate (%)',
          points: pts,
          markerX: temp,
          markerY: round(rate, 1),
        },
        goalMet,
        goalProgress: round(rate, 0),
        scientificFeedback: goalMet
          ? 'Optimum 37–42 °C and alkaline pH ~7.8 yield peak protease lock-and-key catalysis!'
          : denatured
          ? 'Extreme heat or pH has broken tertiary bonds and denatured the active site! Move toward 38–40 °C, pH 7.5–8.0.'
          : 'Nudge temperature closer to 40 °C and pH near 7.8 to maximise collision rate.',
        visualState: { tempC: temp, pH: ph, rate, denatured },
      };
    }

    case 'B06': {
      const dist = num(params, 'lampDistCm', 50);
      const co2 = num(params, 'co2Pct', 0.04);
      const temp = num(params, 'tempC', 16);
      const state = computeB06Photosynthesis(dist, co2, temp);
      const goalMet = state.bubbles >= 42 && temp <= 35;

      const sampleDistances = Array.from(
        new Set([10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, dist].map((d) => round(clamp(d, 10, 60), 1)))
      ).sort((a, b) => a - b);

      const pts = sampleDistances.map((d) => ({
        x: d,
        y: computeB06Photosynthesis(d, co2, temp).bubbles,
      }));

      const rateText = state.bubbles.toFixed(1);
      const tempPct = Math.round(state.tempFactor * 100);
      let scientificFeedback: string;
      if (state.atModelCeiling) {
        scientificFeedback = `Mission target met (${rateText} /min ≥ 42.0 /min at optimal 28 °C). Achieved rate hits the 60.0 O₂ bubbles/min model ceiling — light, CO₂, and enzyme temperature are all at peak capacity.`;
      } else if (goalMet && state.substrateAtCeiling && !state.atOptimalTemp) {
        scientificFeedback = `Mission target met (${rateText} /min ≥ 42.0 /min at ${temp} °C), below the 60.0 /min model ceiling: light and CO₂ reach the 60.0 /min substrate cap, while ${temp < 28 ? 'cooler' : 'above-optimum'} ${temp} °C temperature holds leaf enzymes at ${tempPct}% of their 28 °C optimum (60.0 /min is reached at 28 °C).`;
      } else if (goalMet) {
        scientificFeedback = `Mission target met (${rateText} /min ≥ 42.0 /min at ${temp} °C), remaining below the 60.0 /min model ceiling due to ${state.limitingFactor}${!state.atOptimalTemp ? ` (enzyme activity ${tempPct}% of 28 °C peak)` : ''}.`;
      } else {
        scientificFeedback = `Mission unmet (${rateText} /min; need ≥ 42.0 /min at ≤ 35 °C, model ceiling 60.0 /min). Active constraint: ${state.limitingFactor}${!state.atOptimalTemp ? ` (enzyme activity ${tempPct}% of 28 °C peak)` : ''}.`;
      }

      return {
        metrics: [
          { label: 'O₂ Bubble Rate', value: `${rateText} /min`, highlight: goalMet },
          { label: 'Limiting Factor', value: state.limitingFactor, highlight: state.atModelCeiling && goalMet },
          { label: 'Light Flux (1/d²)', value: `${round(clamp(state.lightFlux, 1, 140), 0)} rel.` },
        ],
        graph: {
          title: 'Photosynthesis Rate vs Lamp Distance (1/d²)',
          xLabel: 'Lamp Distance (cm)',
          yLabel: 'O₂ Bubbles / min',
          points: pts,
          markerX: dist,
          markerY: state.bubbles,
        },
        goalMet,
        goalProgress: round(clamp((state.bubbles / 42) * 100, 0, 100), 0),
        scientificFeedback,
        visualState: { lampDistCm: dist, bubbles: state.bubbles, temp, saturated: state.atModelCeiling },
      };
    }

    case 'B07': {
      const bile = num(params, 'bileLevel', 10);
      const ph = num(params, 'gutPh', 3.0);
      const flow = num(params, 'villusFlow', 40);
      const phOpt = Math.exp(-Math.pow((ph - 7.8) / 1.4, 2));
      const absorption = clamp((0.25 + 0.75 * (bile / 100)) * phOpt * (0.4 + 0.6 * (flow / 100)) * 105, 5, 100);
      const goalMet = absorption >= 88 && bile >= 80 && ph >= 7.5;
      const pts = Array.from({ length: 15 }, (_, i) => {
        const p = 2 + i * 0.5;
        const pf = Math.exp(-Math.pow((p - 7.8) / 1.4, 2));
        return { x: p, y: round(clamp((0.25 + 0.75 * (bile / 100)) * pf * (0.4 + 0.6 * (flow / 100)) * 105, 5, 100), 1) };
      });
      return {
        metrics: [
          { label: 'Villus Absorption', value: `${round(absorption, 0)}%`, highlight: absorption >= 88 },
          { label: 'Fat Emulsification', value: `${bile}%`, highlight: bile >= 80 },
          { label: 'Duodenum pH', value: `${ph}`, highlight: ph >= 7.5 && ph <= 8.5 },
        ],
        graph: {
          title: 'Intestinal Lipase & Absorption vs Duodenum pH',
          xLabel: 'Duodenum pH',
          yLabel: 'Absorption Rate (%)',
          points: pts,
          markerX: ph,
          markerY: round(absorption, 1),
        },
        goalMet,
        goalProgress: round(clamp((absorption / 88) * 100, 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Bile salts emulsify lipids while alkaline pH & steep capillary blood flow power villus absorption!'
          : 'Increase bile emulsification ≥ 80%, set alkaline duodenum pH 7.5–8.5, and raise villus blood flow.',
        visualState: { bile, ph, flow, absorption },
      };
    }

    case 'B08': {
      const hum = num(params, 'humidityPct', 90);
      const wind = num(params, 'windSpeed', 0);
      const temp = num(params, 'tempC', 14);
      const rate = clamp(((100 - hum) / 65) * (1 + wind * 0.18) * (0.4 + (temp - 10) * 0.04) * 2.2, 0.2, 12);
      const goalMet = rate >= 3.5 && rate <= 5.5;
      const progress = goalMet ? 100 : clamp(100 - Math.abs(rate - 4.5) * 16, 10, 95);
      const pts = Array.from({ length: 11 }, (_, i) => {
        const w = i;
        const r = clamp(((100 - hum) / 65) * (1 + w * 0.18) * (0.4 + (temp - 10) * 0.04) * 2.2, 0.2, 12);
        return { x: w, y: round(r, 2) };
      });
      return {
        metrics: [
          { label: 'Potometer Bubble', value: `${round(rate, 2)} mm/min`, highlight: goalMet },
          { label: 'Plant Status', value: rate < 2 ? 'Stagnant' : rate > 6 ? 'Wilting!' : 'Healthy Stream ✓', highlight: goalMet },
          { label: 'Gradient', value: `${100 - hum}% dry` },
        ],
        graph: {
          title: 'Transpiration Rate vs Airflow Speed',
          xLabel: 'Wind Speed (m/s)',
          yLabel: 'Bubble Speed (mm/min)',
          points: pts,
          markerX: wind,
          markerY: round(rate, 2),
        },
        goalMet,
        goalProgress: round(progress, 0),
        scientificFeedback: goalMet
          ? 'Steady xylem cohesion-tension stream delivers water and mineral ions without wilting!'
          : rate < 3.5
          ? 'Transpiration too slow: lower humidity or raise wind/temperature slightly.'
          : 'Too fast—leaf will wilt! Raise humidity or slow the greenhouse fan.',
        visualState: { rate, wind, hum },
      };
    }

    case 'B09': {
      const bpm = num(params, 'heartRateBpm', 65);
      const plaque = num(params, 'plaquePct', 75);
      const strokeL = 0.095 * (1 - plaque / 140);
      const output = bpm * strokeL;
      const safeHr = bpm >= 135 && bpm <= 165;
      const goalMet = plaque <= 15 && safeHr && output >= 13.5;
      const pts = Array.from({ length: 15 }, (_, i) => {
        const hr = 55 + i * 10;
        return { x: hr, y: round(hr * strokeL, 1) };
      });
      return {
        metrics: [
          { label: 'Cardiac Output', value: `${round(output, 1)} L/min`, highlight: output >= 13.5 },
          { label: 'Coronary Lumen', value: `${100 - plaque}% open`, highlight: plaque <= 15 },
          { label: 'Pulse Rate', value: `${bpm} bpm`, highlight: safeHr },
        ],
        graph: {
          title: 'Cardiac Output vs Heart Rate (with Plaque Drag)',
          xLabel: 'Heart Rate (bpm)',
          yLabel: 'Output (L/min)',
          points: pts,
          markerX: bpm,
          markerY: round(output, 1),
        },
        goalMet,
        goalProgress: round(clamp(((100 - plaque) / 85) * 50 + (safeHr ? 50 : clamp(bpm / 145, 0, 1) * 35), 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Clear coronary blood flow + aerobic 135–165 bpm deliver strong double-circulation cardiac output!'
          : 'Clear coronary plaque ≤ 15% and set pacemaker pulse to 135–165 bpm.',
        visualState: { bpm, plaque, output },
      };
    }

    case 'B10': {
      const shape = Math.round(num(params, 'antibodyShape', 0));
      const vax = num(params, 'vaccineCoveragePct', 22);
      const match = shape === 1;
      const clearance = match ? clamp(vax * 1.05, 0, 100) : clamp(vax * 0.2, 0, 30);
      const goalMet = match && vax >= 86;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const v = 10 + i * 10;
        return { x: v, y: round(match ? clamp(v * 1.05, 0, 100) : v * 0.2, 1) };
      });
      return {
        metrics: [
          { label: 'Antigen Fit', value: match ? 'Complementary ✓' : 'Mismatch ✕', highlight: match },
          { label: 'Herd Protection', value: `${round(clearance, 0)}%`, highlight: goalMet },
          { label: 'Memory Cells', value: vax >= 86 ? 'Active Surge' : 'Low' },
        ],
        graph: {
          title: 'Outbreak Suppression vs Vaccination Coverage',
          xLabel: 'Vaccinated Population (%)',
          yLabel: 'Pathogen Clearance (%)',
          points: pts,
          markerX: vax,
          markerY: round(clearance, 1),
        },
        goalMet,
        goalProgress: round(clamp((match ? 45 : 10) + (vax / 86) * 55, 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Complementary Triangle antibodies agglutinate pathogens while memory cells stop community spread!'
          : 'Pick the matching Triangle Antibody site and raise vaccination coverage ≥ 86%.',
        visualState: { shape, match, vax },
      };
    }

    case 'B11': {
      const pull = num(params, 'diaphragmPull', 30);
      const health = num(params, 'alveolarHealth', 50);
      const oxy = clamp((pull / 100) * (health / 100) * 112, 10, 100);
      const goalMet = pull >= 80 && health >= 90 && oxy >= 90;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const p = (i + 1) * 10;
        return { x: p, y: round(clamp((p / 100) * (health / 100) * 112, 10, 100), 1) };
      });
      return {
        metrics: [
          { label: 'O₂ Uptake', value: `${round(oxy, 0)}%`, highlight: oxy >= 90 },
          { label: 'Thorax ΔP', value: `−${round(pull * 0.08, 1)} kPa`, highlight: pull >= 80 },
          { label: 'Alveolar Wall', value: health >= 90 ? 'Thin & Moist ✓' : 'Tar-Impaired' },
        ],
        graph: {
          title: 'Alveolar Blood Oxygenation vs Ventilation Effort',
          xLabel: 'Diaphragm Effort (%)',
          yLabel: 'Blood O₂ Saturation (%)',
          points: pts,
          markerX: pull,
          markerY: round(oxy, 1),
        },
        goalMet,
        goalProgress: round(clamp((oxy / 90) * 100, 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Diaphragm flattening drops thoracic pressure to draw air across clean, one-cell-thick alveoli!'
          : 'Increase diaphragm/intercostal effort ≥ 80% and keep alveoli clear ≥ 90%.',
        visualState: { pull, health, oxy },
      };
    }

    case 'B12': {
      const sprint = num(params, 'sprintIntensity', 90);
      const o2 = num(params, 'oxygenSupply', 25);
      const lactic = clamp((sprint - o2 * 0.95) * 0.14 + 0.8, 0.4, 14);
      const atpEff = clamp((o2 / Math.max(30, sprint)) * 95, 15, 100);
      const goalMet = o2 >= 80 && lactic <= 2.0 && atpEff >= 75;
      const pts = Array.from({ length: 9 }, (_, i) => {
        const ox = 20 + i * 10;
        return { x: ox, y: round(clamp((sprint - ox * 0.95) * 0.14 + 0.8, 0.4, 14), 2) };
      });
      return {
        metrics: [
          { label: 'Blood Lactic Acid', value: `${round(lactic, 1)} mmol/L`, highlight: lactic <= 2.0 },
          { label: 'Aerobic ATP Share', value: `${round(atpEff, 0)}%`, highlight: atpEff >= 75 },
          { label: 'Oxygen Debt', value: lactic <= 2.0 ? 'Repaid ✓' : 'High Debt' },
        ],
        graph: {
          title: 'Lactic Acid Clearance vs Recovery O₂ Supply',
          xLabel: 'O₂ Recovery Supply (%)',
          yLabel: 'Lactic Acid (mmol/L)',
          points: pts,
          markerX: o2,
          markerY: round(lactic, 2),
        },
        goalMet,
        goalProgress: round(clamp((o2 / 80) * 55 + clamp((2.0 / Math.max(0.5, lactic)) * 45, 0, 45), 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Extra recovery O₂ repays the oxygen debt, oxidising lactic acid cleanly in the liver!'
          : 'Boost post-sprint O₂ supply ≥ 80% (or ease sprint intensity) until lactic acid ≤ 2.0 mmol/L.',
        visualState: { sprint, o2, lactic },
      };
    }

    case 'B13': {
      const bar = num(params, 'filtrationBar', 3);
      const adh = num(params, 'adhLevel', 15);
      const ureaClear = clamp(Math.exp(-Math.pow((bar - 8) / 3.2, 2)) * 98, 10, 99);
      const waterBalance = 100 - Math.abs(adh - 65) * 1.1;
      const goalMet = bar >= 7 && bar <= 9 && adh >= 50 && adh <= 80;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const p = 2 + i;
        return { x: p, y: round(clamp(Math.exp(-Math.pow((p - 8) / 3.2, 2)) * 98, 10, 99), 1) };
      });
      return {
        metrics: [
          { label: 'Urea Clearance', value: `${round(ureaClear, 0)}%`, highlight: ureaClear >= 85 },
          { label: 'Glucose in Urine', value: '0.0% (100% Reabsorbed)', highlight: true },
          { label: 'Hydration Balance', value: `${round(clamp(waterBalance, 10, 100), 0)}%`, highlight: adh >= 50 && adh <= 80 },
        ],
        graph: {
          title: 'Nephrons Ultrafiltration Efficiency vs Blood Pressure',
          xLabel: 'Glomerular Pressure (kPa)',
          yLabel: 'Urea Clearance (%)',
          points: pts,
          markerX: bar,
          markerY: round(ureaClear, 1),
        },
        goalMet,
        goalProgress: round(clamp((ureaClear * 0.55) + (clamp(waterBalance, 0, 100) * 0.45), 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Glomerular ultrafiltration clears urea while selective reabsorption saves 100% glucose and ADH balances water!'
          : 'Hold glomerular pressure at 7–9 kPa and ADH reabsorption at 50–80%.',
        visualState: { bar, adh, ureaClear },
      };
    }

    case 'B14': {
      const ciliary = num(params, 'ciliaryTension', 10);
      const iris = num(params, 'irisCircular', 10);
      const dist = num(params, 'objectDistCm', 20);
      const neededCiliary = clamp(105 - dist * 0.9, 15, 95);
      const focalError = Math.abs(ciliary - neededCiliary);
      const goalMet = dist <= 25 && ciliary >= 80 && focalError <= 12 && iris >= 70;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const c = i * 10;
        const err = Math.abs(c - neededCiliary);
        return { x: c, y: round(clamp(100 - err * 1.4, 5, 100), 1) };
      });
      const sharpness = clamp(100 - focalError * 1.4, 5, 100);
      return {
        metrics: [
          { label: 'Retinal Sharpness', value: `${round(sharpness, 0)}%`, highlight: focalError <= 12 },
          { label: 'Focal Error', value: `${round(focalError, 1)}%`, highlight: focalError <= 12 },
          { label: 'Pupil Glare Shield', value: `${iris}%`, highlight: iris >= 70 },
        ],
        graph: {
          title: 'Fovea Image Sharpness vs Ciliary Contraction',
          xLabel: 'Ciliary Muscle Contraction (%)',
          yLabel: 'Image Sharpness (%)',
          points: pts,
          markerX: ciliary,
          markerY: round(sharpness, 1),
        },
        goalMet,
        goalProgress: round(clamp(sharpness * 0.6 + (iris >= 70 ? 40 : iris * 0.5), 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Contracted ciliary muscles thicken the lens for 20 cm near reading while circular iris muscles protect the retina!'
          : 'Keep reading distance near (≤ 25 cm), contract ciliary muscles ≥ 80%, and constrict circular iris ≥ 70%.',
        visualState: { ciliary, iris, dist, sharpness },
      };
    }

    case 'B15': {
      const drug = Math.round(num(params, 'drugType', 0));
      const days = num(params, 'courseDays', 2);
      const isAbx = drug === 2;
      const cleared = isAbx ? clamp((days / 7) * 98, 5, 100) : 5;
      const resistant = isAbx ? clamp((7 - days) * 14, 0, 80) : 85;
      const goalMet = isAbx && days >= 7;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const d = i + 1;
        return { x: d, y: round(isAbx ? clamp((d / 7) * 98, 5, 100) : 5, 1) };
      });
      return {
        metrics: [
          { label: 'Bacterial Clearance', value: `${round(cleared, 0)}%`, highlight: cleared >= 95 },
          { label: 'Resistant Survivors', value: `${round(resistant, 0)}%`, highlight: resistant === 0 },
          { label: 'Agent Type', value: ['Placebo', 'Antiviral', 'Antibiotic ✓'][drug] ?? 'None' },
        ],
        graph: {
          title: 'Bacterial Eradication vs Antibiotic Course Length',
          xLabel: 'Course Duration (days)',
          yLabel: 'Bacteria Cleared (%)',
          points: pts,
          markerX: days,
          markerY: round(cleared, 1),
        },
        goalMet,
        goalProgress: round(isAbx ? clamp((days / 7) * 100, 10, 100) : 15, 0),
        scientificFeedback: goalMet
          ? 'Full 7+ day targeted antibiotic course wipes out bacteria before MRSA resistance can emerge!'
          : 'Select the Targeted Antibiotic (not antiviral/placebo) and complete ≥ 7 days.',
        visualState: { drug, days, cleared, resistant },
      };
    }

    case 'B16': {
      const water = num(params, 'waterPct', 15);
      const o2 = num(params, 'oxygenPct', 6);
      const temp = num(params, 'warmthC', 5);
      const wScore = clamp(water / 65, 0, 1);
      const oScore = clamp(o2 / 15, 0, 1);
      const tScore = Math.exp(-Math.pow((temp - 22) / 8, 2));
      const germ = clamp(wScore * oScore * tScore * 100, 0, 100);
      const goalMet = water >= 60 && o2 >= 15 && temp >= 18 && temp <= 26 && germ >= 85;
      const pts = Array.from({ length: 12 }, (_, i) => {
        const t = 2 + i * 3;
        return { x: t, y: round(clamp(wScore * oScore * Math.exp(-Math.pow((t - 22) / 8, 2)) * 100, 0, 100), 1) };
      });
      return {
        metrics: [
          { label: 'Germination & Fertilisation', value: `${round(germ, 0)}%`, highlight: germ >= 85 },
          { label: 'WOW Status', value: `${water >= 60 ? 'W✓' : 'W✕'} ${o2 >= 15 ? 'O✓' : 'O✕'} ${temp >= 18 && temp <= 26 ? 'W✓' : 'W✕'}`, highlight: goalMet },
          { label: 'Pollen Tube', value: germ >= 85 ? 'Reached Ovule ✓' : 'Dormant' },
        ],
        graph: {
          title: 'Seed Germination & Pollen Tube Growth vs Warmth',
          xLabel: 'Orchard Temperature (°C)',
          yLabel: 'Sprout Success (%)',
          points: pts,
          markerX: temp,
          markerY: round(germ, 1),
        },
        goalMet,
        goalProgress: round(germ, 0),
        scientificFeedback: goalMet
          ? 'Water, Oxygen, and Warmth (WOW) awaken embryo enzymes while pollen tubes fertilise the ovule!'
          : 'Satisfy all WOW cues: Moisture ≥ 60%, Soil O₂ ≥ 15%, Warmth 18–26 °C.',
        visualState: { water, o2, temp, germ },
      };
    }

    case 'B17': {
      const div = Math.round(num(params, 'divisionMode', 0));
      const cross = Math.round(num(params, 'crossType', 0));
      const isMeiosis = div === 1;
      const isAbo = cross === 2;
      const goalMet = isMeiosis && isAbo;
      const progress = (isMeiosis ? 50 : 15) + (isAbo ? 50 : cross * 15);
      const pts = [
        { x: 1, y: isAbo ? 25 : cross === 1 ? 75 : 100 },
        { x: 2, y: isAbo ? 25 : cross === 1 ? 25 : 0 },
        { x: 3, y: isAbo ? 25 : 0 },
        { x: 4, y: isAbo ? 25 : 0 },
      ];
      return {
        metrics: [
          { label: 'Daughter Cells', value: isMeiosis ? '4 Haploid (n=23) ✓' : '2 Diploid (2n=46)', highlight: isMeiosis },
          { label: 'Cross Outcome', value: ['100% Aa', '3:1 Ratio', 'A, B, AB, O (1:1:1:1) ✓'][cross] ?? '', highlight: isAbo },
          { label: 'Genetic Diversity', value: isMeiosis ? 'High (Gametes)' : 'Clones' },
        ],
        graph: {
          title: 'Offspring Phenotype Distribution (%)',
          xLabel: 'Phenotype Class (1–4)',
          yLabel: 'Probability (%)',
          points: pts,
          markerX: isAbo ? 4 : 1,
          markerY: isAbo ? 25 : 75,
        },
        goalMet,
        goalProgress: round(progress, 0),
        scientificFeedback: goalMet
          ? 'Meiosis halves diploid chromosomes to 4 varied gametes while codominant IᴬIᴼ × IᴮIᴼ yields all 4 ABO phenotypes!'
          : 'Switch division to Meiosis (Gametes) and select the Codominant ABO cross (IᴬIᴼ × IᴮIᴼ).',
        visualState: { div, cross, goalMet },
      };
    }

    case 'B18': {
      const soot = num(params, 'sootLevel', 85);
      const gens = num(params, 'generations', 2);
      const targetPale = 100 - soot;
      const paleFreq = clamp(25 + (targetPale - 25) * (1 - Math.exp(-gens / 4.2)), 5, 96);
      const goalMet = soot <= 20 && gens >= 8 && paleFreq >= 80;
      const pts = Array.from({ length: 15 }, (_, i) => {
        const g = i + 1;
        return { x: g, y: round(clamp(25 + (targetPale - 25) * (1 - Math.exp(-g / 4.2)), 5, 96), 1) };
      });
      return {
        metrics: [
          { label: 'Pale Moth Allele', value: `${round(paleFreq, 0)}%`, highlight: paleFreq >= 80 },
          { label: 'Bark Soot Cover', value: `${soot}%`, highlight: soot <= 20 },
          { label: 'Generations', value: `${gens} gen`, highlight: gens >= 8 },
        ],
        graph: {
          title: 'Natural Selection Shift Over Generations',
          xLabel: 'Generations',
          yLabel: 'Pale Peppered Moth (%)',
          points: pts,
          markerX: gens,
          markerY: round(paleFreq, 1),
        },
        goalMet,
        goalProgress: round(clamp((soot <= 20 ? 45 : (100 - soot) * 0.4) + (paleFreq / 80) * 55, 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Clean lichen-covered birch bark gives pale moths camouflage survival advantage over 8+ generations!'
          : 'Reduce bark soot ≤ 20% and advance ≥ 8 generations to observe directional selection.',
        visualState: { soot, gens, paleFreq },
      };
    }

    case 'B19': {
      const npp = num(params, 'producerNPP', 15);
      const nitrify = num(params, 'nitrifyingPct', 25);
      const trophic4 = npp * 1000 * 0.001 * (0.5 + 0.65 * (nitrify / 100));
      const goalMet = npp >= 45 && nitrify >= 70 && trophic4 >= 45;
      const pts = [
        { x: 1, y: npp * 1000 },
        { x: 2, y: round(npp * 100, 0) },
        { x: 3, y: round(npp * 10, 0) },
        { x: 4, y: round(trophic4, 1) },
      ];
      return {
        metrics: [
          { label: 'Osprey (Level 4)', value: `${round(trophic4, 1)} kJ`, highlight: trophic4 >= 45 },
          { label: 'Soil NO₃⁻ Cycling', value: `${nitrify}%`, highlight: nitrify >= 70 },
          { label: 'Transfer Rule', value: '~10% per level' },
        ],
        graph: {
          title: '10% Trophic Energy Pyramid Decay',
          xLabel: 'Trophic Level (1→4)',
          yLabel: 'Available Energy (kJ)',
          points: pts,
          markerX: 4,
          markerY: round(trophic4, 1),
        },
        goalMet,
        goalProgress: round(clamp((trophic4 / 45) * 100, 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Strong seagrass energy base + active nitrifying bacteria sustain top osprey predators!'
          : 'Raise Seagrass Primary Energy ≥ 45×10³ kJ and Nitrifying Bacteria ≥ 70%.',
        visualState: { npp, nitrify, trophic4 },
      };
    }

    case 'B20': {
      const temp = num(params, 'coolingTempC', 50);
      const ph = num(params, 'fermenterPh', 5.0);
      const o2 = num(params, 'impellerO2', 30);
      const tFit = Math.exp(-Math.pow((temp - 36.5) / 5.5, 2));
      const pFit = Math.exp(-Math.pow((ph - 7.0) / 1.1, 2));
      const yieldPct = clamp(tFit * pFit * (0.2 + 0.8 * (o2 / 100)) * 104, 0, 100);
      const goalMet = temp >= 35 && temp <= 38 && ph >= 6.8 && ph <= 7.2 && o2 >= 80 && yieldPct >= 90;
      const pts = Array.from({ length: 12 }, (_, i) => {
        const t = 22 + i * 3;
        const tf = Math.exp(-Math.pow((t - 36.5) / 5.5, 2));
        return { x: t, y: round(clamp(tf * pFit * (0.2 + 0.8 * (o2 / 100)) * 104, 0, 100), 1) };
      });
      return {
        metrics: [
          { label: 'Insulin Yield', value: `${round(yieldPct, 0)}%`, highlight: yieldPct >= 90 },
          { label: 'Cooling Jacket', value: `${temp} °C`, highlight: temp >= 35 && temp <= 38 },
          { label: 'pH & Sterile Air', value: `pH ${ph} | ${o2}% O₂`, highlight: ph >= 6.8 && ph <= 7.2 && o2 >= 80 },
        ],
        graph: {
          title: 'Recombinant Insulin Yield vs Fermenter Temp',
          xLabel: 'Jacket Temp (°C)',
          yLabel: 'Insulin Yield (%)',
          points: pts,
          markerX: temp,
          markerY: round(yieldPct, 1),
        },
        goalMet,
        goalProgress: round(yieldPct, 0),
        scientificFeedback: goalMet
          ? 'Cooling jacket holds 36–37 °C, buffer keeps pH 7.0, and sterile sparging drives 90%+ insulin synthesis!'
          : 'Dial jacket to 35–38 °C, pH to 7.0, and sterile impeller aeration ≥ 80%.',
        visualState: { temp, ph, o2, yieldPct },
      };
    }

    case 'B21': {
      const nitrate = num(params, 'nitrateRunoff', 90);
      const reed = num(params, 'reedBufferPct', 10);
      const mesh = num(params, 'netMeshMm', 30);
      const effectiveN = nitrate * (1 - reed * 0.0055);
      const doMgL = clamp(10.8 - effectiveN * 0.085, 1.0, 10.5);
      const bioScore = clamp((doMgL / 9.5) * 60 + clamp(mesh / 90, 0, 1) * 40, 10, 100);
      const goalMet = nitrate <= 25 && reed >= 70 && mesh >= 80 && doMgL >= 8.0 && bioScore >= 85;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const n = 10 + i * 10;
        const e = n * (1 - reed * 0.0055);
        return { x: n, y: round(clamp(10.8 - e * 0.085, 1.0, 10.5), 2) };
      });
      return {
        metrics: [
          { label: 'Dissolved O₂', value: `${round(doMgL, 1)} mg/L`, highlight: doMgL >= 8.0 },
          { label: 'Fish Biodiversity', value: `${round(bioScore, 0)}%`, highlight: bioScore >= 85 },
          { label: 'Algal Bloom Risk', value: effectiveN > 35 ? 'Eutrophic!' : 'Clear River ✓', highlight: effectiveN <= 35 },
        ],
        graph: {
          title: 'River Dissolved Oxygen vs Nitrate Run-Off',
          xLabel: 'Fertiliser Run-Off (%)',
          yLabel: 'Dissolved O₂ (mg/L)',
          points: pts,
          markerX: nitrate,
          markerY: round(doMgL, 2),
        },
        goalMet,
        goalProgress: round(bioScore, 0),
        scientificFeedback: goalMet
          ? 'Low nitrate run-off + reed buffer strips clear algal mats while 80+ mm mesh spares juvenile fish!'
          : 'Cut fertiliser run-off ≤ 25%, build ≥ 70% reed buffer, and widen fishery net mesh ≥ 80 mm.',
        visualState: { nitrate, reed, mesh, doMgL },
      };
    }

    // =========================================================================
    // CHEMISTRY (C01 - C12)
    // =========================================================================
    case 'C01': {
      const heat = num(params, 'heatInput', 18);
      const mr = num(params, 'molMass', 56);
      const tempC = heat < 20 ? -20 + heat : heat < 35 ? 0 : heat < 65 ? ((heat - 35) / 30) * 100 : heat < 82 ? 100 : 100 + (heat - 82) * 2.5;
      const diffRate = clamp(Math.sqrt(4 / mr) * 180, 15, 100);
      const goalMet = heat > 82 && mr <= 20 && diffRate >= 75;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const h = i * 10;
        const t = h < 20 ? -20 + h : h < 35 ? 0 : h < 65 ? ((h - 35) / 30) * 100 : h < 82 ? 100 : 100 + (h - 82) * 2.5;
        return { x: h, y: round(t, 1) };
      });
      return {
        metrics: [
          { label: 'Sample Temp', value: `${round(tempC, 0)} °C`, highlight: tempC > 100 },
          { label: 'Phase State', value: heat < 20 ? 'Solid Ice' : heat < 35 ? 'Melting Plateau' : heat < 65 ? 'Liquid' : heat <= 82 ? 'Boiling 100°C' : 'Gas Steam ✓', highlight: heat > 82 },
          { label: 'Diffusion Speed', value: `${round(diffRate, 0)}%`, highlight: diffRate >= 75 },
        ],
        graph: {
          title: 'Heating Curve (Phase Plateaus at 0 °C & 100 °C)',
          xLabel: 'Thermal Energy Added (kJ)',
          yLabel: 'Temperature (°C)',
          points: pts,
          markerX: heat,
          markerY: round(tempC, 1),
        },
        goalMet,
        goalProgress: round(clamp((heat / 84) * 50 + (diffRate / 75) * 50, 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Latent heat plateaus conquered into gas phase, and low Mr boosts diffusion velocity across the room!'
          : 'Supply > 82 kJ to vaporise completely past the 100 °C plateau AND pick a light gas (Mr ≤ 20 g/mol).',
        visualState: { heat, mr, tempC, diffRate },
      };
    }

    case 'C02': {
      const lat = Math.round(num(params, 'latticeType', 0));
      const temp = num(params, 'tempC', 25);
      const moltenIonic = lat === 0 && temp >= 801;
      const cond = lat === 3 ? 98 : lat === 2 ? 85 : moltenIonic ? 82 : 0;
      const goalMet = cond >= 80;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const t = 25 + i * 95;
        const c = lat === 3 ? 98 : lat === 2 ? 85 : lat === 0 && t >= 801 ? 82 : 0;
        return { x: t, y: c };
      });
      return {
        metrics: [
          { label: 'Structure', value: ['Giant Ionic NaCl', 'Diamond (4-bond)', 'Graphite (3-bond + e⁻)', 'Metallic Cu'][lat] ?? '' },
          { label: 'Conductivity', value: `${cond} S/m`, highlight: goalMet },
          { label: 'Charge Carriers', value: lat === 0 ? (moltenIonic ? 'Mobile Ions ✓' : 'Locked Ions') : lat >= 2 ? 'Delocalised e⁻ ✓' : 'None' },
        ],
        graph: {
          title: 'Electrical Conductivity vs Temperature',
          xLabel: 'Temperature (°C)',
          yLabel: 'Conductivity (S/m)',
          points: pts,
          markerX: temp,
          markerY: cond,
        },
        goalMet,
        goalProgress: cond,
        scientificFeedback: goalMet
          ? lat === 0
            ? 'Melting NaCl above 801 °C frees Na⁺ and Cl⁻ ions to migrate and conduct!'
            : 'Delocalised electrons glide freely through the lattice to conduct electricity!'
          : 'Solid NaCl and Diamond have no mobile charges! Melt NaCl ≥ 801 °C or switch to Graphite/Copper.',
        visualState: { lat, temp, cond },
      };
    }

    case 'C03': {
      const mass = num(params, 'massAzide', 40);
      const purity = num(params, 'purityPct', 75);
      const pureMass = mass * (purity / 100);
      const molAzide = pureMass / 65;
      const molN2 = molAzide * 1.5;
      const volN2 = molN2 * 24;
      const goalMet = volN2 >= 60 && volN2 <= 72;
      const progress = goalMet ? 100 : clamp(100 - Math.abs(volN2 - 66) * 2.5, 5, 95);
      const pts = Array.from({ length: 11 }, (_, i) => {
        const m = 30 + i * 17;
        const v = ((m * (purity / 100)) / 65) * 1.5 * 24;
        return { x: m, y: round(v, 1) };
      });
      return {
        metrics: [
          { label: 'N₂ Gas Volume', value: `${round(volN2, 1)} dm³`, highlight: goalMet },
          { label: 'Moles N₂ (r.t.p.)', value: `${round(molN2, 2)} mol` },
          { label: 'Cushion Status', value: volN2 < 60 ? 'Under-inflated' : volN2 > 72 ? 'Over-pressured!' : 'Safe 60–72 dm³ ✓', highlight: goalMet },
        ],
        graph: {
          title: 'Airbag N₂ Gas Volume vs NaN₃ Mass',
          xLabel: 'Charge Mass (g)',
          yLabel: 'N₂ Volume (dm³)',
          points: pts,
          markerX: mass,
          markerY: round(volN2, 1),
        },
        goalMet,
        goalProgress: round(progress, 0),
        scientificFeedback: goalMet
          ? 'Exact stoichiometry (2NaN₃ → 3N₂ × 24 dm³/mol) fills the airbag cushion safely!'
          : 'Adjust NaN₃ mass and purity so N₂ volume lands cleanly inside 60.0–72.0 dm³.',
        visualState: { volN2, goalMet },
      };
    }

    case 'C04': {
      const mode = Math.round(num(params, 'electrolyteMode', 0));
      const amps = num(params, 'currentA', 1.0);
      const mins = num(params, 'minutes', 4);
      const cuMass = mode === 1 ? (amps * mins * 60 * 63.5) / (2 * 96485) : 0;
      const goalMet = mode === 1 && amps <= 4.0 && cuMass >= 1.2 && cuMass <= 2.4;
      const progress = mode === 1 ? clamp(100 - Math.abs(cuMass - 1.8) * 55, 10, 100) : 20;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const t = 3 + i * 3;
        return { x: t, y: round(mode === 1 ? (amps * t * 60 * 63.5) / (2 * 96485) : 0, 2) };
      });
      return {
        metrics: [
          { label: 'Cathode Cu Deposit', value: mode === 1 ? `${round(cuMass, 2)} g` : mode === 2 ? 'H₂O Exhaust' : 'H₂ + Cl₂ Gas', highlight: goalMet },
          { label: 'Cathode Half-Eq', value: mode === 1 ? 'Cu²⁺ + 2e⁻ → Cu' : mode === 2 ? 'O₂ + 4H⁺ + 4e⁻ → 2H₂O' : '2H⁺ + 2e⁻ → H₂' },
          { label: 'Finish Quality', value: amps > 4.0 ? 'Flaky (I > 4A)' : goalMet ? 'Mirror Plate ✓' : 'Incomplete' },
        ],
        graph: {
          title: 'Cathode Copper Mass Deposited vs Time',
          xLabel: 'Electrolysis Time (min)',
          yLabel: 'Copper Mass (g)',
          points: pts,
          markerX: mins,
          markerY: round(cuMass, 2),
        },
        goalMet,
        goalProgress: round(progress, 0),
        scientificFeedback: goalMet
          ? 'Smooth 1.2–2.4 g protective copper electroplated via Cu²⁺ + 2e⁻ → Cu at the cathode!'
          : 'Choose CuSO₄ (Copper Electrodes), keep current ≤ 4.0 A, and adjust time for 1.20–2.40 g deposit.',
        visualState: { mode, amps, cuMass },
      };
    }

    case 'C05': {
      const broken = num(params, 'bondsBroken', 480);
      const formed = num(params, 'bondsFormed', 430);
      const cat = num(params, 'catalystEa', 0);
      const deltaH = broken - formed;
      const ea = 140 * (1 - cat / 100);
      const goalMet = deltaH >= -75 && deltaH <= -40 && cat >= 25;
      const pts = [
        { x: 0, y: 100 },
        { x: 25, y: round(100 + ea, 0) },
        { x: 50, y: round(100 + ea * 0.9, 0) },
        { x: 75, y: round(100 + deltaH, 0) },
        { x: 100, y: round(100 + deltaH, 0) },
      ];
      return {
        metrics: [
          { label: 'Enthalpy ΔH', value: `${deltaH > 0 ? '+' : ''}${deltaH} kJ/mol`, highlight: deltaH <= -40 && deltaH >= -75 },
          { label: 'Reaction Type', value: deltaH < 0 ? 'Exothermic (Hot Pack)' : 'Endothermic (Cold)' },
          { label: 'Activation Energy Ea', value: `${round(ea, 0)} kJ/mol`, highlight: cat >= 25 },
        ],
        graph: {
          title: 'Reaction Pathway Energy Profile',
          xLabel: 'Reaction Progress (%)',
          yLabel: 'Potential Energy (kJ/mol)',
          points: pts,
          markerX: 25,
          markerY: round(100 + ea, 0),
        },
        goalMet,
        goalProgress: round(clamp((deltaH <= -40 && deltaH >= -75 ? 60 : 25) + (cat >= 25 ? 40 : cat * 1.2), 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Negative ΔH (−40 to −75 kJ/mol) heats the soup pouch while catalysis lowers the Ea barrier!'
          : 'Make Bonds Formed exceed Bonds Broken by 40–75 kJ/mol AND add ≥ 25% catalyst Ea reduction.',
        visualState: { deltaH, ea, cat },
      };
    }

    case 'C06': {
      const temp = num(params, 'tempC', 625);
      const press = num(params, 'pressureAtm', 40);
      const cat = Math.round(num(params, 'catalystOn', 0));
      const yieldPct = clamp(56 - (temp - 200) * 0.085 + press * 0.08, 4, 85);
      const rateIdx = clamp(((temp - 150) / 450) * 65 + (press / 300) * 20 + cat * 32, 5, 100);
      const goalMet = yieldPct >= 30 && rateIdx >= 65;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const t = 200 + i * 50;
        return { x: t, y: round(clamp(56 - (t - 200) * 0.085 + press * 0.08, 4, 85), 1) };
      });
      return {
        metrics: [
          { label: 'NH₃ Equilibrium Yield', value: `${round(yieldPct, 1)}%`, highlight: yieldPct >= 30 },
          { label: 'Collision Rate Index', value: `${round(rateIdx, 0)}%`, highlight: rateIdx >= 65 },
          { label: 'Iron Catalyst', value: cat ? 'Active ✓' : 'Off' },
        ],
        graph: {
          title: 'Haber NH₃ Equilibrium Yield vs Temperature',
          xLabel: 'Reactor Temp (°C)',
          yLabel: 'NH₃ Yield (%)',
          points: pts,
          markerX: temp,
          markerY: round(yieldPct, 1),
        },
        goalMet,
        goalProgress: round(clamp((yieldPct / 30) * 50 + (rateIdx / 65) * 50, 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Optimal Haber compromise (~400–450 °C, high pressure, Fe catalyst) balances yield & kinetic rate!'
          : 'Activate the Iron catalyst, raise pressure ≥ 180 atm, and moderate temperature (~400–450 °C).',
        visualState: { temp, press, cat, yieldPct, rateIdx },
      };
    }

    case 'C07': {
      const coarseVol = num(params, 'naohVol', 5.0);
      const fineDrop = num(params, 'fineDropCm3', 0.0);
      const totalVol = round(coarseVol + fineDrop, 2);
      const acidM = num(params, 'acidStrength', 0.10);
      const eqVol = round((25.0 * acidM) / 0.10, 2);
      const ph = calculateC07TitrationPh(totalVol, acidM);
      const atEquivalence = Math.abs(totalVol - eqVol) < 0.005;
      // Phenolphthalein indicator is colourless below pH 8.20 (including pH 7.00 equivalence),
      // pale pink across its transition band pH 8.20–10.00, and deep magenta above pH 10.00.
      const goalMet = ph >= 8.20 && ph <= 10.00;
      const indicatorLabel =
        ph < 8.20
          ? atEquivalence
            ? 'Colourless (pH 7.00 Eq.)'
            : 'Colourless (Acidic)'
          : ph <= 10.00
          ? 'Pale Pink Endpoint ✓'
          : 'Deep Magenta (Overshot)';

      const rawCurveVolumes = [
        ...Array.from({ length: 21 }, (_, i) => round(i * 2.5, 2)),
        eqVol - 1.0,
        eqVol - 0.5,
        eqVol - 0.1,
        eqVol - 0.02,
        eqVol,
        eqVol + 0.02,
        eqVol + 0.04,
        eqVol + 0.1,
        eqVol + 0.5,
        eqVol + 1.0,
        totalVol,
      ];
      const curveVolumes = Array.from(
        new Set(rawCurveVolumes.filter((v) => v >= 0 && v <= 50.1).map((v) => round(v, 2)))
      ).sort((a, b) => a - b);

      const pts = curveVolumes.map((v) => ({
        x: v,
        y: calculateC07TitrationPh(v, acidM),
      }));

      let scientificFeedback: string;
      if (goalMet) {
        scientificFeedback = `Pale-pink phenolphthalein endpoint reached at ${totalVol.toFixed(2)} cm³ (pH ${ph.toFixed(2)}), +${(totalVol - eqVol).toFixed(2)} cm³ past the colourless pH 7.00 equivalence point (${eqVol.toFixed(1)} cm³).`;
      } else if (atEquivalence) {
        scientificFeedback = `Stoichiometric equivalence reached at ${eqVol.toFixed(1)} cm³ (n(H⁺) = n(OH⁻), pH 7.00) — phenolphthalein stays colourless here. Add +0.02–0.04 cm³ via the Fine Dropwise Stopcock for the pale-pink endpoint (pH 8.20–10.00).`;
      } else if (ph < 8.20) {
        scientificFeedback = `Acid in excess (pH ${ph.toFixed(2)}, colourless). Ideal H⁺/OH⁻ equivalence is ${eqVol.toFixed(1)} cm³ (pH 7.00); phenolphthalein turns pale pink at ${(eqVol + 0.02).toFixed(2)}–${(eqVol + 0.04).toFixed(2)} cm³.`;
      } else {
        scientificFeedback = `Overshot past pH 10.00 (pH ${ph.toFixed(2)}, deep magenta). Back off to ${eqVol.toFixed(1)} cm³ + 0.02–0.04 cm³ fine stopcock addition for a sharp pale-pink endpoint.`;
      }

      const progress = goalMet
        ? 100
        : atEquivalence
        ? 92
        : ph < 8.20
        ? clamp(Math.round((totalVol / Math.max(1, eqVol)) * 88), 5, 90)
        : clamp(Math.round(90 - (ph - 10.0) * 18), 15, 88);

      return {
        metrics: [
          { label: 'Flask pH', value: ph.toFixed(2), highlight: goalMet },
          { label: 'Stoich. Equivalence', value: `${eqVol.toFixed(1)} cm³ (pH 7.00)` },
          { label: 'Phenolphthalein', value: indicatorLabel, highlight: goalMet },
        ],
        graph: {
          title: 'Ideal 25 °C HCl–NaOH Titration Curve',
          xLabel: 'Total NaOH Added (cm³)',
          yLabel: 'Flask pH',
          points: pts,
          markerX: totalVol,
          markerY: ph,
          xDecimals: 2,
          yDecimals: 2,
        },
        goalMet,
        goalProgress: progress,
        scientificFeedback,
        visualState: { vol: totalVol, ph, eqVol, atEquivalence, goalMet },
      };
    }

    case 'C08': {
      const m = Math.round(num(params, 'group1Metal', 0));
      const h = Math.round(num(params, 'halogenPair', 0));
      const vigor = [35, 68, 98][m] ?? 35;
      const displaced = h >= 1;
      const goalMet = m === 2 && displaced;
      const pts = [
        { x: 1, y: 35 },
        { x: 2, y: 68 },
        { x: 3, y: 98 },
      ];
      return {
        metrics: [
          { label: 'Alkali Metal Trough', value: ['Li (Gentle fizz)', 'Na (Melts into ball)', 'K (Lilac Flame ✓)'][m] ?? '', highlight: m === 2 },
          { label: 'Halogen Reaction', value: ['I₂ + KCl: None', 'Br₂ + KI → I₂ ✓', 'Cl₂ + KBr → Br₂ ✓'][h] ?? '', highlight: displaced },
          { label: 'Reactivity Index', value: `${vigor}%` },
        ],
        graph: {
          title: 'Group I Reactivity Increase Down Period 2→4',
          xLabel: 'Period (Li=1, Na=2, K=3)',
          yLabel: 'Water Reaction Vigour (%)',
          points: pts,
          markerX: m + 1,
          markerY: vigor,
        },
        goalMet,
        goalProgress: round((m === 2 ? 50 : m * 20) + (displaced ? 50 : 10), 0),
        scientificFeedback: goalMet
          ? 'Potassium loses its outer electron easiest (lilac flame), while more reactive halogens displace less reactive halides!'
          : 'Test Potassium (K) in water AND run an active halogen displacement (Cl₂ + KBr or Br₂ + KI).',
        visualState: { m, h, vigor },
      };
    }

    case 'C09': {
      const anode = Math.round(num(params, 'anodeMetal', 0));
      const cPct = num(params, 'carbonPct', 0.0);
      const rustRate = anode === 2 ? 0.02 : anode === 1 ? 0.45 : 0.95;
      const strength = clamp(45 + 90 * Math.exp(-Math.pow((cPct - 0.75) / 0.45, 2)) * 0.55, 45, 99);
      const goalMet = anode === 2 && rustRate < 0.05 && strength >= 80;
      const pts = Array.from({ length: 7 }, (_, i) => {
        const c = round(i * 0.25, 2);
        return { x: c, y: round(clamp(45 + 90 * Math.exp(-Math.pow((c - 0.75) / 0.45, 2)) * 0.55, 45, 99), 1) };
      });
      return {
        metrics: [
          { label: 'Hull Rust Rate', value: `${rustRate.toFixed(2)} mm/yr`, highlight: rustRate < 0.05 },
          { label: 'Steel Shear Strength', value: `${round(strength, 0)}%`, highlight: strength >= 80 },
          { label: 'Anode Status', value: anode === 2 ? 'Zn Sacrificial ✓' : anode === 0 ? 'Cu Accelerates Rust!' : 'Unprotected' },
        ],
        graph: {
          title: 'Alloy Strength vs Carbon Content (%)',
          xLabel: 'Carbon Alloy (%)',
          yLabel: 'Hull Strength (%)',
          points: pts,
          markerX: cPct,
          markerY: round(strength, 1),
        },
        goalMet,
        goalProgress: round((anode === 2 ? 50 : 15) + (strength >= 80 ? 50 : (strength / 80) * 40), 0),
        scientificFeedback: goalMet
          ? 'Zinc oxidises sacrificially in place of iron while distorted steel layers give high hull strength!'
          : 'Bolt on Zinc (Zn) sacrificial anodes and alloy steel with 0.50–1.00% carbon.',
        visualState: { anode, cPct, rustRate, strength },
      };
    }

    case 'C10': {
      const bed = num(params, 'carbonFilter', 20);
      const cl2 = num(params, 'chlorineDose', 0.0);
      const ghg = num(params, 'ghgIndex', 520);
      const clSafe = cl2 >= 1.0 && cl2 <= 2.5 ? 100 : cl2 < 1.0 ? cl2 * 60 : 60;
      const waterSafety = clamp(bed * 0.55 + clSafe * 0.45, 0, 100);
      const goalMet = waterSafety >= 95 && bed >= 80 && cl2 >= 1.0 && cl2 <= 2.5 && ghg <= 360;
      const pts = Array.from({ length: 9 }, (_, i) => {
        const g = 280 + i * 40;
        return { x: g, y: round((g - 280) * 0.011 + 0.2, 2) };
      });
      return {
        metrics: [
          { label: 'Potable Purity', value: `${round(waterSafety, 0)}%`, highlight: waterSafety >= 95 },
          { label: 'Chlorination', value: `${cl2.toFixed(1)} mg/L`, highlight: cl2 >= 1.0 && cl2 <= 2.5 },
          { label: 'Warming Anomaly', value: `+${round((ghg - 280) * 0.011 + 0.2, 1)} °C`, highlight: ghg <= 360 },
        ],
        graph: {
          title: 'Atmospheric IR Warming vs Greenhouse Load',
          xLabel: 'CO₂ + CH₄ Load (ppm eq)',
          yLabel: 'Warming (°C)',
          points: pts,
          markerX: ghg,
          markerY: round((ghg - 280) * 0.011 + 0.2, 2),
        },
        goalMet,
        goalProgress: round(clamp((waterSafety * 0.55) + (ghg <= 360 ? 45 : ((600 - ghg) / 240) * 35), 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Sand + carbon filtration and safe chlorination purify drinking water while low CO₂/CH₄ curbs IR trapping!'
          : 'Raise carbon filter ≥ 80%, set Cl₂ to 1.0–2.5 mg/L, and reduce GHG load ≤ 360 ppm eq.',
        visualState: { bed, cl2, ghg, waterSafety },
      };
    }

    case 'C11': {
      const tray = Math.round(num(params, 'trayHeight', 1));
      const crack = num(params, 'crackTempC', 350);
      const trayMatch = tray === 4 || tray === 5 ? 1 : 0.45;
      const crackFit = Math.exp(-Math.pow((crack - 600) / 130, 2));
      const yieldPct = clamp(trayMatch * crackFit * 98, 10, 98);
      const goalMet = (tray === 4 || tray === 5) && crack >= 550 && crack <= 650 && yieldPct >= 82;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const t = 300 + i * 50;
        return { x: t, y: round(clamp(trayMatch * Math.exp(-Math.pow((t - 600) / 130, 2)) * 98, 10, 98), 1) };
      });
      const fractions = ['Bitumen', 'Fuel Oil', 'Diesel', 'Kerosene', 'Naphtha/Petrol ✓', 'Refinery Gas'];
      return {
        metrics: [
          { label: 'Fraction Drawn', value: fractions[tray - 1] ?? 'Bitumen', highlight: tray === 4 || tray === 5 },
          { label: 'Alkene/Fuel Yield', value: `${round(yieldPct, 0)}%`, highlight: yieldPct >= 82 },
          { label: 'Bromine Test', value: yieldPct >= 82 ? 'Decolourises Br₂ ✓' : 'Saturated' },
        ],
        graph: {
          title: 'Useful Alkene & Petrol Yield vs Cracker Temp',
          xLabel: 'Cracking Temp (°C)',
          yLabel: 'Useful Yield (%)',
          points: pts,
          markerX: crack,
          markerY: round(yieldPct, 1),
        },
        goalMet,
        goalProgress: round(clamp((yieldPct / 82) * 100, 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Cool upper tray collects petrol/naphtha while 600 °C cracking turns long alkanes into reactive alkenes!'
          : 'Set draw-off tray to level 4–5 (Naphtha/Petrol) and catalytic cracker to 550–650 °C.',
        visualState: { tray, crack, yieldPct },
      };
    }

    case 'C12': {
      const front = num(params, 'solventFront', 2.5);
      const flame = Math.round(num(params, 'flameSample', 0));
      const spotTravel = front * 0.72;
      const resolved = front >= 7.5 && front <= 9.0;
      const cuFound = flame === 3;
      const goalMet = resolved && cuFound;
      const pts = Array.from({ length: 9 }, (_, i) => {
        const f = 2 + i;
        return { x: f, y: round(f * 0.72, 2) };
      });
      return {
        metrics: [
          { label: 'Measured Rf', value: `0.72 (${round(spotTravel, 1)} / ${front.toFixed(1)} cm)`, highlight: resolved },
          { label: 'Flame Ion ID', value: ['Na⁺ Yellow', 'Li⁺ Red', 'K⁺ Lilac', 'Cu²⁺ Blue-Green ✓'][flame] ?? '', highlight: cuFound },
          { label: 'Paper Status', value: front > 9.0 ? 'Overflowed!' : resolved ? 'Clean Resolution ✓' : 'Developing...' },
        ],
        graph: {
          title: 'Chromatography Dye Distance vs Solvent Front (Rf = 0.72)',
          xLabel: 'Solvent Front (cm)',
          yLabel: 'Dye Spot Distance (cm)',
          points: pts,
          markerX: front,
          markerY: round(spotTravel, 2),
        },
        goalMet,
        goalProgress: round((resolved ? 50 : clamp((front / 7.5) * 40, 0, 40)) + (cuFound ? 50 : 15), 0),
        scientificFeedback: goalMet
          ? 'Clean Rf = 0.72 separation flags the suspect dye and blue-green flame confirms Cu²⁺!'
          : 'Run solvent front cleanly between 7.5–9.0 cm AND identify the Cu²⁺ Blue-Green flame sample.',
        visualState: { front, flame, spotTravel },
      };
    }

    // =========================================================================
    // PHYSICS (P01 - P12)
    // =========================================================================
    case 'P01': {
      const decel = num(params, 'brakeDecel', 1.25);
      const cargoT = num(params, 'cargoMassKg', 130);
      const stopDist = (24 * 24) / (2 * decel);
      const stopTime = 24 / decel;
      const density = (45 + cargoT) / 195; // g/cm³ equivalent
      const goalMet = stopDist <= 95 && decel <= 4.0 && density < 0.90;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const t = round((stopTime * i) / 10, 1);
        return { x: t, y: round(Math.max(0, 24 - decel * t), 1) };
      });
      return {
        metrics: [
          { label: 'Braking Distance', value: `${round(stopDist, 1)} m`, highlight: stopDist <= 95 && decel <= 4.0 },
          { label: 'Barge Density ρ', value: `${round(density, 2)} g/cm³`, highlight: density < 0.90 },
          { label: 'Buoyancy', value: density < 1.025 ? (density < 0.90 ? 'High Freeboard ✓' : 'Low Float') : 'SINKING!' },
        ],
        graph: {
          title: 'Tram Speed–Time Braking Curve (Area = Distance)',
          xLabel: 'Time (s)',
          yLabel: 'Speed (m/s)',
          points: pts,
          markerX: round(stopTime, 1),
          markerY: 0,
        },
        goalMet,
        goalProgress: round((stopDist <= 95 && decel <= 4.0 ? 50 : 20) + (density < 0.90 ? 50 : 20), 0),
        scientificFeedback: goalMet
          ? 'Tram halts smoothly within 95 m under the v–t triangle area, and low-density barge floats safely!'
          : 'Set braking deceleration to 3.25–4.0 m/s² (distance ≤ 95 m) and keep barge cargo ≤ 120 t (ρ < 0.90).',
        visualState: { decel, stopDist, density },
      };
    }

    case 'P02': {
      const dist = num(params, 'counterDist', 3.0);
      const crumple = num(params, 'crumpleMs', 30);
      const netMoment = 10 * dist - 60; // 10 kN counterweight at dist vs 60 kN·m jib
      const impactKn = (1200 * 12) / (crumple * 1000) * 10; // scaled kN
      const realKn = (1200 * 3.5) / crumple; // 4200 / ms -> 140 kN at 30ms, 21 kN at 200ms
      const goalMet = Math.abs(netMoment) <= 3 && realKn < 25;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const ms = 20 + i * 20;
        return { x: ms, y: round(4200 / ms, 1) };
      });
      return {
        metrics: [
          { label: 'Net Crane Moment', value: `${netMoment > 0 ? '+' : ''}${round(netMoment, 1)} kN·m`, highlight: Math.abs(netMoment) <= 3 },
          { label: 'Peak Crash Force', value: `${round(realKn, 1)} kN`, highlight: realKn < 25 },
          { label: 'Equilibrium', value: Math.abs(netMoment) <= 3 ? 'Balanced ✓' : 'Tilting!' },
        ],
        graph: {
          title: 'Impulse Collision Force (F = Δp / Δt)',
          xLabel: 'Crumple Duration Δt (ms)',
          yLabel: 'Impact Force (kN)',
          points: pts,
          markerX: crumple,
          markerY: round(realKn, 1),
        },
        goalMet,
        goalProgress: round((Math.abs(netMoment) <= 3 ? 50 : clamp(50 - Math.abs(netMoment) * 1.2, 5, 45)) + (realKn < 25 ? 50 : clamp((25 / realKn) * 45, 5, 45)), 0),
        scientificFeedback: goalMet
          ? 'Balanced moments keep the crane level while extended crumple Δt cuts collision force below 25 kN!'
          : 'Place counterweight at 6.0 m (60 kN·m balance) AND lengthen crumple Δt ≥ 170 ms.',
        visualState: { dist, netMoment, realKn, impactKn },
      };
    }

    case 'P03': {
      const h = num(params, 'dropHeight', 12);
      const fric = num(params, 'frictionPct', 28);
      const ren = num(params, 'renewableMix', 20);
      const speed = Math.sqrt(2 * 9.8 * h * (1 - fric / 100));
      const eff = clamp((100 - fric) * 0.65 + ren * 0.35, 10, 99);
      const goalMet = speed >= 18 && eff >= 80;
      const pts = Array.from({ length: 8 }, (_, i) => {
        const hh = 10 + i * 5;
        return { x: hh, y: round(Math.sqrt(2 * 9.8 * hh * (1 - fric / 100)), 1) };
      });
      return {
        metrics: [
          { label: 'Valley Speed v', value: `${round(speed, 1)} m/s`, highlight: speed >= 18 },
          { label: 'System Efficiency', value: `${round(eff, 0)}%`, highlight: eff >= 80 },
          { label: 'Energy Store', value: `mgh → ½mv²` },
        ],
        graph: {
          title: 'Coaster Speed from Gravitational PE Conversion',
          xLabel: 'Hill Drop Height (m)',
          yLabel: 'Valley Speed (m/s)',
          points: pts,
          markerX: h,
          markerY: round(speed, 1),
        },
        goalMet,
        goalProgress: round(clamp((speed / 18) * 50 + (eff / 80) * 50, 0, 100), 0),
        scientificFeedback: goalMet
          ? 'High mgh drop + low friction power the coaster past 18 m/s while clean renewables boost grid efficiency!'
          : 'Raise drop height ≥ 20 m, cut track friction ≤ 15%, and raise Wind+Hydro share ≥ 70%.',
        visualState: { h, fric, speed, eff },
      };
    }

    case 'P04': {
      const vol = num(params, 'volumeL', 4.5);
      const tempC = num(params, 'tempC', 20);
      const tempK = tempC + 273;
      const pressure = (450 / vol) * (tempK / 293);
      const goalMet = pressure >= 300 && pressure <= 360;
      const progress = goalMet ? 100 : pressure > 400 ? 30 : clamp(100 - Math.abs(pressure - 330) * 0.4, 5, 92);
      const pts = Array.from({ length: 9 }, (_, i) => {
        const v = 1.0 + i * 0.5;
        return { x: v, y: round((450 / v) * (tempK / 293), 0) };
      });
      return {
        metrics: [
          { label: 'Gas Pressure p', value: `${round(pressure, 0)} kPa`, highlight: goalMet },
          { label: 'Absolute Temp T', value: `${tempK} K` },
          { label: 'Valve Status', value: pressure > 400 ? 'OVERPRESSURE!' : goalMet ? '300–360 kPa Target ✓' : 'Low Pressure', highlight: goalMet },
        ],
        graph: {
          title: 'Boyle’s Law Isotherm (p ∝ 1/V at Fixed T)',
          xLabel: 'Cylinder Volume (L)',
          yLabel: 'Pressure (kPa)',
          points: pts,
          markerX: vol,
          markerY: round(pressure, 0),
        },
        goalMet,
        goalProgress: round(progress, 0),
        scientificFeedback: goalMet
          ? 'Decreasing volume packs gas collisions against walls cleanly into the 300–360 kPa scuba target!'
          : pressure > 400
          ? 'Burst valve warning (> 400 kPa)! Increase volume slightly or cool gas.'
          : 'Compress piston volume (around 1.25–1.5 L) to raise pressure into 300–360 kPa.',
        visualState: { vol, tempK, pressure },
      };
    }

    case 'P05': {
      const vac = num(params, 'vacuumGap', 10);
      const finish = Math.round(num(params, 'surfaceFinish', 0));
      const seal = num(params, 'stopperSeal', 20);
      const condLoss = 22 * (1 - vac / 100);
      const convLoss = 18 * (1 - seal / 100);
      const radLoss = finish === 1 ? 2.5 : 14.0;
      const totalLoss = condLoss + convLoss + radLoss;
      const goalMet = vac >= 90 && finish === 1 && seal >= 90 && totalLoss < 8.0;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const v = i * 10;
        return { x: v, y: round(22 * (1 - v / 100) + convLoss + radLoss, 1) };
      });
      return {
        metrics: [
          { label: 'Total Heat Loss', value: `${round(totalLoss, 1)} W`, highlight: totalLoss < 8.0 },
          { label: 'IR Wall Finish', value: finish === 1 ? 'Shiny Silver ✓' : 'Matte Black', highlight: finish === 1 },
          { label: 'Insulated Modes', value: `Cond ${round(condLoss, 1)}W | Conv ${round(convLoss, 1)}W | IR ${radLoss}W` },
        ],
        graph: {
          title: 'Flask Heat Loss vs Vacuum Wall Evacuation',
          xLabel: 'Vacuum Evacuation (%)',
          yLabel: 'Heat Loss Rate (W)',
          points: pts,
          markerX: vac,
          markerY: round(totalLoss, 1),
        },
        goalMet,
        goalProgress: round(clamp((8.0 / Math.max(4, totalLoss)) * 100, 10, 100), 0),
        scientificFeedback: goalMet
          ? 'Vacuum defeats conduction, sealed stopper stops convection, and shiny silver wall reflects IR radiation!'
          : 'Evacuate vacuum gap ≥ 90%, seal stopper ≥ 90%, and switch to Shiny Silvered IR coating.',
        visualState: { vac, finish, seal, totalLoss },
      };
    }

    case 'P06': {
      const lambda = num(params, 'wavelengthM', 3);
      const gap = num(params, 'gapWidthM', 16);
      const freq = num(params, 'sonarFreqKHz', 10);
      const ratio = lambda / gap;
      const diffOk = ratio >= 0.75 && ratio <= 1.25;
      const isUltra = freq > 20;
      const goalMet = diffOk && isUltra;
      const pts = Array.from({ length: 15 }, (_, i) => {
        const l = 2 + i;
        const r = l / gap;
        return { x: l, y: round(Math.exp(-Math.pow((r - 1.0) / 0.35, 2)) * 100, 1) };
      });
      return {
        metrics: [
          { label: 'λ / Gap Ratio', value: `${round(ratio, 2)}`, highlight: diffOk },
          { label: 'SONAR Regime', value: isUltra ? `${freq} kHz (Ultrasound ✓)` : `${freq} kHz (Audible)`, highlight: isUltra },
          { label: '60 m Reef Echo', value: 't = 2d/v = 0.080 s' },
        ],
        graph: {
          title: 'Wave Diffraction Spreading vs Wavelength λ',
          xLabel: 'Wavelength λ (m)',
          yLabel: 'Diffraction Efficiency (%)',
          points: pts,
          markerX: lambda,
          markerY: round(Math.exp(-Math.pow((ratio - 1.0) / 0.35, 2)) * 100, 1),
        },
        goalMet,
        goalProgress: round((diffOk ? 50 : clamp((1 - Math.abs(ratio - 1)) * 45, 5, 45)) + (isUltra ? 50 : 15), 0),
        scientificFeedback: goalMet
          ? 'Matched wavelength ≈ gap width creates clean diffraction while > 20 kHz ultrasound maps the 60 m reef!'
          : 'Match λ / gap between 0.75–1.25 AND set SONAR frequency above 20 kHz.',
        visualState: { lambda, gap, freq, ratio },
      };
    }

    case 'P07': {
      const n = num(params, 'refractiveN', 1.50);
      const inc = num(params, 'incidenceDeg', 24);
      const focal = num(params, 'lensFocalCm', 34);
      const critDeg = (Math.asin(1 / n) * 180) / Math.PI;
      const tirActive = inc > critDeg;
      const lensOk = focal >= 16 && focal <= 24;
      const goalMet = tirActive && lensOk;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const nn = 1.30 + i * 0.05;
        return { x: round(nn, 2), y: round((Math.asin(1 / nn) * 180) / Math.PI, 1) };
      });
      return {
        metrics: [
          { label: 'Critical Angle c', value: `${round(critDeg, 1)}° (sin c = 1/n)` },
          { label: 'Optical Fibre', value: tirActive ? '100% TIR Locked ✓' : `Leaking (${inc}° ≤ ${round(critDeg, 1)}°)`, highlight: tirActive },
          { label: 'Lighthouse Lens', value: lensOk ? `Focused (${focal} cm) ✓` : `Out of Focus (${focal} cm)`, highlight: lensOk },
        ],
        graph: {
          title: 'Critical Angle c vs Glass Refractive Index n',
          xLabel: 'Refractive Index n',
          yLabel: 'Critical Angle (°)',
          points: pts,
          markerX: n,
          markerY: round(critDeg, 1),
        },
        goalMet,
        goalProgress: round((tirActive ? 50 : clamp((inc / critDeg) * 45, 10, 45)) + (lensOk ? 50 : 20), 0),
        scientificFeedback: goalMet
          ? 'Incidence angle exceeds critical angle for 100% Total Internal Reflection while the converging lens collimates the beacon!'
          : `Push incidence angle i above ${round(critDeg, 1)}° for TIR AND tune lens focal length to 16–24 cm.`,
        visualState: { n, inc, critDeg, tirActive, focal },
      };
    }

    case 'P08': {
      const lux = num(params, 'ambientLux', 85);
      const volt = num(params, 'supplyV', 22);
      const fuse = num(params, 'fuseRatingA', 2);
      const lampsOn = lux <= 25;
      const current = lampsOn ? volt / 4.8 : 0.2;
      const blown = current > fuse;
      const goalMet = lampsOn && !blown && (fuse === 5 || fuse === 8) && current >= 2.0;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const l = 10 + i * 10;
        const rLdr = Math.round(4500 / l);
        return { x: l, y: rLdr };
      });
      return {
        metrics: [
          { label: 'LDR Streetlamps', value: lampsOn ? 'ON (Dusk Relay) ✓' : 'OFF (Daylight)', highlight: lampsOn },
          { label: 'Circuit Current I', value: `${round(current, 2)} A`, highlight: !blown && lampsOn },
          { label: 'Fuse Status', value: blown ? `BLOWN! (${round(current, 1)}A > ${fuse}A)` : `${fuse} A Intact ✓`, highlight: !blown },
        ],
        graph: {
          title: 'LDR Resistance Curve vs Harbor Light Level',
          xLabel: 'Ambient Light (lux)',
          yLabel: 'LDR Resistance (Ω)',
          points: pts,
          markerX: lux,
          markerY: Math.round(4500 / lux),
        },
        goalMet,
        goalProgress: round((lampsOn ? 45 : 15) + (!blown && current >= 2.0 && (fuse === 5 || fuse === 8) ? 55 : 20), 0),
        scientificFeedback: goalMet
          ? 'Dusk raises LDR resistance to switch streetlamps ON while a 5 A or 8 A fuse safely carries load current!'
          : blown
          ? 'Overcurrent melted the fuse! Choose a 5 A or 8 A fuse or lower supply voltage.'
          : 'Dim harbor light ≤ 25 lux to trigger the LDR dusk relay, and install a 5 A or 8 A fuse.',
        visualState: { lux, lampsOn, blown, current },
      };
    }

    case 'P09': {
      const rpm = num(params, 'turbineRpm', 30);
      const ratio = num(params, 'turnsRatio', 1);
      const vGen = rpm * 0.11; // ~6.6 - 13.2 kV base
      const vLine = vGen * ratio;
      const iLine = 1000 / Math.max(1, vLine);
      const lossPct = clamp(iLine * iLine * 0.085, 0.2, 65);
      const goalMet = rpm >= 60 && ratio >= 12 && vLine >= 100 && lossPct < 3.0;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const r = 2 + i * 2;
        const vl = vGen * r;
        const il = 1000 / Math.max(1, vl);
        return { x: r, y: round(clamp(il * il * 0.085, 0.2, 65), 2) };
      });
      return {
        metrics: [
          { label: 'Grid Voltage Vs', value: `${round(vLine, 1)} kV`, highlight: vLine >= 100 },
          { label: 'Cable I²R Loss', value: `${round(lossPct, 2)}%`, highlight: lossPct < 3.0 },
          { label: 'Rotor Output', value: `${rpm} rpm AC`, highlight: rpm >= 60 },
        ],
        graph: {
          title: 'Cable I²R Heat Loss vs Transformer Step-Up Ratio',
          xLabel: 'Turns Ratio (Ns / Np)',
          yLabel: 'Power Lost (%)',
          points: pts,
          markerX: ratio,
          markerY: round(lossPct, 2),
        },
        goalMet,
        goalProgress: round(clamp((rpm / 60) * 35 + (ratio / 12) * 35 + (lossPct < 3 ? 30 : 10), 0, 100), 0),
        scientificFeedback: goalMet
          ? 'Step-up transformer boosts voltage ≥ 100 kV, cutting line current and slashing I²R heat losses below 3%!'
          : 'Increase wind rotor ≥ 60 rpm and step-up ratio ≥ 12× until voltage ≥ 100 kV and I²R loss < 3%.',
        visualState: { rpm, ratio, vLine, lossPct },
      };
    }

    case 'P10': {
      const em = Math.round(num(params, 'emissionType', 2));
      const shield = Math.round(num(params, 'shieldMaterial', 0));
      const hl = num(params, 'elapsedHalfLives', 0);
      const shieldTrans =
        em === 0 ? (shield >= 1 ? 0 : 1) : em === 1 ? (shield >= 2 ? 0.02 : shield === 1 ? 0.78 : 1) : shield === 3 ? 0.04 : shield === 2 ? 0.65 : 1;
      const decayFrac = Math.pow(0.5, hl);
      const dosePct = clamp(shieldTrans * decayFrac * 100, 0, 100);
      const goalMet = dosePct < 5.0;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const h = i * 0.5;
        return { x: h, y: round(Math.pow(0.5, h) * 100, 1) };
      });
      return {
        metrics: [
          { label: 'Transmitted Dose', value: `${round(dosePct, 1)}%`, highlight: goalMet },
          { label: 'Radiation', value: ['Alpha (⁴₂He)', 'Beta (⁰₋₁e)', 'Gamma (γ)'][em] ?? 'Gamma' },
          { label: 'Shielding', value: ['None', 'Paper', 'Aluminium', 'Thick Lead'][shield] ?? 'None', highlight: shieldTrans <= 0.05 },
        ],
        graph: {
          title: 'Exponential Radioactive Half-Life Decay',
          xLabel: 'Elapsed Half-Lives (t / t½)',
          yLabel: 'Remaining Activity (%)',
          points: pts,
          markerX: hl,
          markerY: round(decayFrac * 100, 1),
        },
        goalMet,
        goalProgress: round(clamp((5 / Math.max(2, dosePct)) * 100, 5, 100), 0),
        scientificFeedback: goalMet
          ? 'Proper barrier shielding + radioactive decay reduce transmitted dose safely below 5%!'
          : 'Match the barrier (Lead for γ, Al for β, Paper for α) or let ≥ 4 half-lives elapse.',
        visualState: { em, shield, hl, dosePct },
      };
    }

    case 'P11': {
      const tilt = num(params, 'axialTiltDeg', 0);
      const rad = num(params, 'orbitRadiusKm', 10); // ×10^3 km
      const tiltOk = Math.abs(tilt - 23.5) <= 1.5;
      const periodH = round(24 * Math.pow(rad / 42.16, 1.5), 1);
      const speedKms = round((2 * Math.PI * rad * 1000) / (periodH * 3600), 2);
      const orbitOk = rad >= 40;
      const goalMet = tiltOk && orbitOk;
      const pts = Array.from({ length: 8 }, (_, i) => {
        const r = 7 + i * 5;
        const tH = 24 * Math.pow(r / 42.16, 1.5);
        return { x: r, y: round((2 * Math.PI * r * 1000) / (tH * 3600), 2) };
      });
      return {
        metrics: [
          { label: 'Axial Tilt', value: `${tilt.toFixed(1)}°`, highlight: tiltOk },
          { label: 'Orbital Period T', value: `${periodH} h`, highlight: orbitOk },
          { label: 'Orbital Speed v', value: `${speedKms} km/s` },
        ],
        graph: {
          title: 'Satellite Orbital Speed (v = 2πr / T) vs Radius',
          xLabel: 'Orbit Radius (×10³ km)',
          yLabel: 'Speed (km/s)',
          points: pts,
          markerX: rad,
          markerY: speedKms,
        },
        goalMet,
        goalProgress: round((tiltOk ? 50 : clamp(50 - Math.abs(tilt - 23.5) * 1.8, 5, 45)) + (orbitOk ? 50 : (rad / 42) * 45), 0),
        scientificFeedback: goalMet
          ? '23.5° axial tilt matches Earth’s seasons while 42×10³ km radius locks a 24 h geostationary weather orbit!'
          : 'Align axial tilt to 23.5° (±1.5°) and move satellite radius out to ≥ 40×10³ km.',
        visualState: { tilt, rad, periodH },
      };
    }

    case 'P12': {
      const mass = num(params, 'starMassSolar', 1);
      const dist = num(params, 'galaxyDistMly', 100);
      const velKms = dist * 21.5; // ~H0 = 70 km/s/Mpc equivalent in Mly
      const fate = mass > 10 ? 'Supernova → Black Hole / Neutron Star ✓' : 'Red Giant → White Dwarf';
      const goalMet = mass > 10 && dist >= 600 && velKms >= 12000;
      const pts = Array.from({ length: 10 }, (_, i) => {
        const d = 100 + i * 100;
        return { x: d, y: round(d * 21.5, 0) };
      });
      return {
        metrics: [
          { label: 'Stellar Fate', value: fate, highlight: mass > 10 },
          { label: 'Recession Speed v', value: `${round(velKms, 0)} km/s`, highlight: velKms >= 12000 },
          { label: 'Universe Age (1/H₀)', value: '≈ 13.8 Billion Years' },
        ],
        graph: {
          title: 'Hubble’s Law: Galaxy Recession Velocity (v = H₀ d)',
          xLabel: 'Galaxy Distance (Mly)',
          yLabel: 'Velocity (km/s)',
          points: pts,
          markerX: dist,
          markerY: round(velKms, 0),
        },
        goalMet,
        goalProgress: round((mass > 10 ? 50 : (mass / 11) * 45) + (dist >= 600 ? 50 : (dist / 600) * 45), 0),
        scientificFeedback: goalMet
          ? 'Massive star collapses in a supernova while deep-field Redshift confirms v = H₀d cosmic expansion!'
          : 'Raise progenitor star mass > 10 M☉ and target distant galaxies ≥ 600 Mly.',
        visualState: { mass, dist, velKms },
      };
    }

    default:
      return {
        metrics: [{ label: 'Status', value: 'Ready' }],
        graph: { title: 'Telemetry', xLabel: 'X', yLabel: 'Y', points: [{ x: 0, y: 0 }, { x: 1, y: 1 }], markerX: 0, markerY: 0 },
        goalMet: false,
        goalProgress: 0,
        scientificFeedback: 'Adjust controls to begin.',
        visualState: {},
      };
  }
}

export function evaluateSynthesisSimulation(
  synthesisId: string,
  params: Record<string, number>
): SimulationOutput {
  switch (synthesisId) {
    case 'SYN-K1': {
      const t = num(params, 'washTempC', 68);
      const ph = num(params, 'bufferPh', 4.0);
      const ins = num(params, 'vacuumInsulation', 20);
      const eFit = Math.exp(-Math.pow((t - 39) / 7, 2)) * Math.exp(-Math.pow((ph - 7.7) / 1.4, 2));
      const score = clamp(eFit * 70 + ins * 0.3, 0, 100);
      const goalMet = t >= 36 && t <= 42 && ph >= 7.0 && ph <= 8.5 && ins >= 85 && score >= 90;
      const pts = Array.from({ length: 11 }, (_, i) => {
        const temp = 20 + i * 5;
        return { x: temp, y: round(Math.exp(-Math.pow((temp - 39) / 7, 2)) * Math.exp(-Math.pow((ph - 7.7) / 1.4, 2)) * 70 + ins * 0.3, 1) };
      });
      return {
        metrics: [
          { label: 'Bio-Wash Efficiency', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'Heat-Loop Temp', value: `${t} °C`, highlight: t >= 36 && t <= 42 },
          { label: 'Buffer & Pipe', value: `pH ${ph} | ${ins}% Vac`, highlight: ph >= 7 && ph <= 8.5 && ins >= 85 },
        ],
        graph: { title: 'Coupled Enzyme–Thermal Wash Efficiency', xLabel: 'Temp (°C)', yLabel: 'Score (%)', points: pts, markerX: t, markerY: round(score, 1) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'Vacuum loop + pH buffer keep laundry protease at peak non-denatured catalysis!' : 'Set temp 36–42 °C, pH 7.0–8.5, and insulation ≥ 85%.',
        visualState: { score },
      };
    }

    case 'SYN-K2': {
      const sol = num(params, 'mistSolute', 0.7);
      const t = num(params, 'coolerTempC', 28);
      const rf = num(params, 'rfScanCheck', 3);
      const score = clamp((sol <= 0.1 ? 38 : 10) + (t <= 8 ? 35 : (35 - t) * 1.1) + (rf >= 7 && rf <= 9 ? 27 : 10), 5, 100);
      const goalMet = sol <= 0.1 && t <= 8 && rf >= 7 && rf <= 9 && score >= 90;
      const pts = Array.from({ length: 9 }, (_, i) => ({ x: i * 4, y: round(clamp(100 - i * 8, 20, 100), 0) }));
      return {
        metrics: [
          { label: 'Freshness & Safety', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'Osmotic Turgor', value: sol <= 0.1 ? 'Crisp ✓' : 'Wilting', highlight: sol <= 0.1 },
          { label: 'Cooler & Rf', value: `${t} °C | ${rf} cm`, highlight: t <= 8 && rf >= 7 && rf <= 9 },
        ],
        graph: { title: 'Produce Freshness vs Cooler Temperature', xLabel: 'Temp (°C)', yLabel: 'Freshness (%)', points: pts, markerX: t, markerY: round(score, 0) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'Pure mist restores turgor, cool storage tames gas pressure, and chromatography clears dyes!' : 'Lower mist salinity ≤ 0.1, chill ≤ 8 °C, and develop chromatogram 7–9 cm.',
        visualState: { score },
      };
    }

    case 'SYN-C1': {
      const nm = num(params, 'ledWavelengthNm', 540);
      const co2 = num(params, 'co2Supply', 0.04);
      const temp = num(params, 'leafTempC', 14);
      const photonAbs = nm <= 470 || nm >= 640 ? 1.0 : 0.3;
      const score = clamp(photonAbs * 42 + clamp(co2 / 0.14, 0, 1) * 32 + Math.exp(-Math.pow((temp - 27) / 8, 2)) * 28, 5, 100);
      const goalMet = (nm <= 470 || nm >= 640) && co2 >= 0.12 && temp >= 24 && temp <= 30 && score >= 90;
      const pts = Array.from({ length: 12 }, (_, i) => {
        const w = 450 + i * 20;
        const abs = w <= 470 || w >= 640 ? 95 : 28;
        return { x: w, y: abs };
      });
      return {
        metrics: [
          { label: 'Crop Yield', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'LED Spectrum', value: nm <= 470 ? 'Blue Peak ✓' : nm >= 640 ? 'Red Peak ✓' : 'Green Reflected ✕', highlight: photonAbs === 1 },
          { label: 'CO₂ & Canopy', value: `${co2.toFixed(2)}% | ${temp} °C`, highlight: co2 >= 0.12 && temp >= 24 && temp <= 30 },
        ],
        graph: { title: 'Chlorophyll Photon Absorption Spectrum', xLabel: 'Wavelength (nm)', yLabel: 'Absorption (%)', points: pts, markerX: nm, markerY: photonAbs * 95 },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'Red/Blue LEDs + enriched CO₂ + 27 °C canopy push endothermic strawberry growth past 90%!' : 'Avoid reflected green (choose ≤ 470 nm or ≥ 640 nm), raise CO₂ ≥ 0.12%, and warm to 24–30 °C.',
        visualState: { score },
      };
    }

    case 'SYN-C2': {
      const nit = num(params, 'nitrateLoad', 90);
      const reed = num(params, 'reedFilter', 15);
      const weir = num(params, 'weirDepthM', 9);
      const weirOk = weir >= 3 && weir <= 5;
      const score = clamp(((100 - nit) / 75) * 40 + (reed / 75) * 35 + (weirOk ? 25 : 8), 5, 100);
      const goalMet = nit <= 25 && reed >= 75 && weirOk && score >= 88;
      const pts = Array.from({ length: 10 }, (_, i) => ({ x: 10 + i * 10, y: round(clamp(100 - i * 8, 15, 100), 0) }));
      return {
        metrics: [
          { label: 'Estuary Health', value: `${round(score, 0)}%`, highlight: score >= 88 },
          { label: 'Weir Head Pressure', value: `${round(weir * 9.8, 0)} kPa (${weir}m)`, highlight: weirOk },
          { label: 'Nitrate & Reeds', value: `${nit}% | ${reed}%`, highlight: nit <= 25 && reed >= 75 },
        ],
        graph: { title: 'River Oxygen vs Fertiliser Run-Off', xLabel: 'Run-Off (%)', yLabel: 'Health (%)', points: pts, markerX: nit, markerY: round(score, 0) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'Controlled weir pressure + reed beds clear nitrates and restore aquatic oxygen!' : 'Cap fertiliser ≤ 25%, raise reed filter ≥ 75%, and set weir head 3–5 m.',
        visualState: { score },
      };
    }

    case 'SYN-C3':
      return evaluateSynC3Simulation(params);

    case 'SYN-H1': {
      const o2 = num(params, 'o2MaskPct', 25);
      const bpm = num(params, 'cardiacBpm', 70);
      const khz = num(params, 'ultrasoundKHz', 10);
      const hrOk = bpm >= 120 && bpm <= 150;
      const score = clamp((o2 / 80) * 40 + (hrOk ? 35 : 15) + (khz > 20 ? 25 : 5), 5, 100);
      const goalMet = o2 >= 75 && hrOk && khz > 20 && score >= 90;
      const pts = Array.from({ length: 9 }, (_, i) => ({ x: 20 + i * 10, y: round(clamp(25 + i * 9.5, 20, 100), 0) }));
      return {
        metrics: [
          { label: 'Athlete Recovery', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'Ultrasound Mode', value: khz > 20 ? `${khz} kHz ✓` : 'Audible (<20 kHz)', highlight: khz > 20 },
          { label: 'O₂ & Circulation', value: `${o2}% | ${bpm} bpm`, highlight: o2 >= 75 && hrOk },
        ],
        graph: { title: 'Lactic Acid Clearance vs Recovery O₂', xLabel: 'O₂ (%)', yLabel: 'Recovery (%)', points: pts, markerX: o2, markerY: round(score, 0) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'High O₂ + strong cardiac output repay oxygen debt under > 20 kHz Doppler monitoring!' : 'Set O₂ ≥ 75%, heart rate 120–150 bpm, and ultrasound > 20 kHz.',
        visualState: { score },
      };
    }

    case 'SYN-H2': {
      const t = num(params, 'fermenterTemp', 50);
      const mol = num(params, 'dialysateMolar', 1);
      const flow = num(params, 'jacketFlow', 20);
      const tOk = t >= 36 && t <= 38;
      const mOk = mol >= 5 && mol <= 6;
      const score = clamp((tOk ? 40 : 12) + (mOk ? 35 : 10) + (flow >= 80 ? 25 : flow * 0.25), 5, 100);
      const goalMet = tOk && mOk && flow >= 80 && score >= 90;
      const pts = Array.from({ length: 12 }, (_, i) => ({ x: 22 + i * 3, y: round(Math.exp(-Math.pow((22 + i * 3 - 37) / 6, 2)) * 100, 1) }));
      return {
        metrics: [
          { label: 'Clinical Readiness', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'Fermenter Temp', value: `${t} °C`, highlight: tOk },
          { label: 'Dialysate & Flow', value: `${mol} mmol/L | ${flow}%`, highlight: mOk && flow >= 80 },
        ],
        graph: { title: 'Insulin Bioreactor Thermal Curve', xLabel: 'Temp (°C)', yLabel: 'Yield (%)', points: pts, markerX: t, markerY: round(score, 0) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'Coolant conduction holds 37 °C insulin synthesis while exact molar stoichiometry protects dialysis patients!' : 'Set fermenter 36–38 °C, dialysate 5–6 mmol/L, and coolant flow ≥ 80%.',
        visualState: { score },
      };
    }

    case 'SYN-F1': {
      const fc = num(params, 'fuelCellV', 25);
      const zn = num(params, 'zincAnodePct', 10);
      const flux = num(params, 'motorFieldT', 30);
      const score = clamp(fc * 0.35 + zn * 0.35 + flux * 0.30, 5, 100);
      const goalMet = fc >= 80 && zn >= 80 && flux >= 80 && score >= 90;
      const pts = Array.from({ length: 10 }, (_, i) => ({ x: (i + 1) * 10, y: round((i + 1) * 9.5, 0) }));
      return {
        metrics: [
          { label: 'Ferry Readiness', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'H₂ Cell & Motor', value: `${fc}% | ${flux}% Flux`, highlight: fc >= 80 && flux >= 80 },
          { label: 'Sacrificial Zn', value: `${zn}% Hull Shield`, highlight: zn >= 80 },
        ],
        graph: { title: 'Zero-Emission Propulsion Output', xLabel: 'Power Input (%)', yLabel: 'Readiness (%)', points: pts, markerX: fc, markerY: round(score, 0) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'Clean H₂–O₂ fuel cell drives motor coils while sacrificial Zn anodes protect the hull!' : 'Raise Fuel Cell ≥ 80%, Zn Anodes ≥ 80%, and Motor Flux ≥ 80%.',
        visualState: { score },
      };
    }

    case 'SYN-F2': {
      const m = num(params, 'azideDosageG', 70);
      const cat = num(params, 'catTempC', 125);
      const vent = num(params, 'bayVentPct', 20);
      const mOk = m >= 120 && m <= 135;
      const score = clamp((mOk ? 35 : 12) + (cat >= 350 ? 35 : (cat / 350) * 28) + (vent >= 85 ? 30 : vent * 0.3), 5, 100);
      const goalMet = mOk && cat >= 350 && vent >= 85 && score >= 90;
      const pts = Array.from({ length: 10 }, (_, i) => ({ x: 60 + i * 12, y: round(((60 + i * 12) / 65) * 1.5 * 24, 1) }));
      return {
        metrics: [
          { label: 'Safety Audit Score', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'N₂ Airbag Yield', value: `${round((m / 65) * 1.5 * 24, 1)} dm³`, highlight: mOk },
          { label: 'Catalyst & Air', value: `${cat} °C | ${vent}%`, highlight: cat >= 350 && vent >= 85 },
        ],
        graph: { title: 'Airbag Gas Stoichiometry vs Charge Mass', xLabel: 'NaN₃ Mass (g)', yLabel: 'N₂ Volume (dm³)', points: pts, markerX: m, markerY: round((m / 65) * 1.5 * 24, 1) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'Exact stoichiometry, hot catalytic converter, and fresh alveolar airflow keep the foundry safe!' : 'Dose 120–135 g NaN₃, warm catalyst ≥ 350 °C, and raise fresh ventilation ≥ 85%.',
        visualState: { score },
      };
    }

    case 'SYN-G1': {
      const rpm = num(params, 'windPitch', 30);
      const ratio = num(params, 'stepUpRatio', 2);
      const coal = num(params, 'fossilCutoff', 10);
      const score = clamp((rpm >= 80 ? 35 : (rpm / 80) * 28) + (ratio >= 14 ? 35 : (ratio / 14) * 28) + (coal >= 90 ? 30 : coal * 0.3), 5, 100);
      const goalMet = rpm >= 80 && ratio >= 14 && coal >= 90 && score >= 90;
      const pts = Array.from({ length: 10 }, (_, i) => ({ x: 2 + i * 2, y: round(clamp(100 - 80 / (2 + i * 2), 20, 99), 1) }));
      return {
        metrics: [
          { label: 'Clean Grid Score', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'Turbine & Step-Up', value: `${rpm} rpm | ${ratio}×`, highlight: rpm >= 80 && ratio >= 14 },
          { label: 'Coal Phase-Out', value: `${coal}%`, highlight: coal >= 90 },
        ],
        graph: { title: 'Grid Transmission Efficiency vs Step-Up Ratio', xLabel: 'Step-Up Ratio', yLabel: 'Efficiency (%)', points: pts, markerX: ratio, markerY: round(score, 1) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'Composite blades + 132 kV step-up grid cut I²R waste and retire coal power!' : 'Set rotor ≥ 80 rpm, transformer ratio ≥ 14×, and coal phase-out ≥ 90%.',
        visualState: { score },
      };
    }

    case 'SYN-G2': {
      const lux = num(params, 'duskLux', 65);
      const ang = num(params, 'fibreAngleDeg', 25);
      const focus = num(params, 'beamLuxNorm', 30);
      const fOk = focus >= 70 && focus <= 90;
      const score = clamp((lux <= 20 ? 35 : 10) + (ang >= 48 ? 35 : (ang / 48) * 28) + (fOk ? 30 : 12), 5, 100);
      const goalMet = lux <= 20 && ang >= 48 && fOk && score >= 90;
      const pts = Array.from({ length: 11 }, (_, i) => ({ x: 20 + i * 5, y: 20 + i * 5 >= 42 ? 100 : 25 }));
      return {
        metrics: [
          { label: 'Navigation Lock', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'Fibre TIR Angle', value: `${ang}°`, highlight: ang >= 48 },
          { label: 'Dusk & Pupil Safe', value: `${lux} lux | ${focus}%`, highlight: lux <= 20 && fOk },
        ],
        graph: { title: 'Optical Fibre Total Internal Reflection Threshold', xLabel: 'Incidence Angle (°)', yLabel: 'Signal Retained (%)', points: pts, markerX: ang, markerY: ang >= 42 ? 100 : 25 },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'LDR triggers dusk beacon, TIR locks fibre telemetry, and glare-safe focus protects pilots’ eyes!' : 'Set dusk trigger ≤ 20 lux, fibre angle ≥ 48°, and beam focus 70–90%.',
        visualState: { score },
      };
    }

    case 'SYN-O1': {
      const lead = num(params, 'leadMm', 5);
      const hl = num(params, 'tracerHalfLives', 0.5);
      const gain = num(params, 'detectorGain', 30);
      const score = clamp((lead >= 40 ? 35 : (lead / 40) * 28) + (hl >= 3.0 ? 35 : (hl / 3.0) * 28) + (gain >= 80 ? 30 : gain * 0.3), 5, 100);
      const goalMet = lead >= 40 && hl >= 3.0 && gain >= 80 && score >= 90;
      const pts = Array.from({ length: 11 }, (_, i) => ({ x: i * 0.5, y: round(Math.pow(0.5, i * 0.5) * 100, 1) }));
      return {
        metrics: [
          { label: 'Safe Diagnostics', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'Lead Shield & Hold', value: `${lead} mm | ${hl} t½`, highlight: lead >= 40 && hl >= 3.0 },
          { label: 'Gamma Collimation', value: `${gain}%`, highlight: gain >= 80 },
        ],
        graph: { title: 'Patient Tc-99m Gamma Decay Curve', xLabel: 'Half-Lives (t½)', yLabel: 'Activity (%)', points: pts, markerX: hl, markerY: round(Math.pow(0.5, hl) * 100, 1) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? 'Thick lead + half-life decay shield DNA while collimated Tc-99m images heart flow!' : 'Set Lead ≥ 40 mm, Decay Hold ≥ 3.0 t½, and Collimation ≥ 80%.',
        visualState: { score },
      };
    }

    case 'SYN-O2': {
      const tilt = num(params, 'earthTilt', 5);
      const dist = num(params, 'redshiftDist', 150);
      const res = num(params, 'spectralRes', 30);
      const tOk = Math.abs(tilt - 23.5) <= 1.0;
      const score = clamp((tOk ? 35 : 10) + (dist >= 650 ? 35 : (dist / 650) * 28) + (res >= 85 ? 30 : res * 0.3), 5, 100);
      const goalMet = tOk && dist >= 650 && res >= 85 && score >= 90;
      const pts = Array.from({ length: 10 }, (_, i) => ({ x: 100 + i * 100, y: (100 + i * 100) * 21.5 }));
      return {
        metrics: [
          { label: 'Deep-Sky Calibration', value: `${round(score, 0)}%`, highlight: score >= 90 },
          { label: 'Axial Tilt Lock', value: `${tilt.toFixed(1)}°`, highlight: tOk },
          { label: 'Redshift & Lines', value: `${dist} Mly | ${res}%`, highlight: dist >= 650 && res >= 85 },
        ],
        graph: { title: 'Hubble Redshift Recession Velocity', xLabel: 'Distance (Mly)', yLabel: 'Velocity (km/s)', points: pts, markerX: dist, markerY: round(dist * 21.5, 0) },
        goalMet,
        goalProgress: round(score, 0),
        scientificFeedback: goalMet ? '23.5° solar calibration pairs with cosmic Redshift & Periodic Table element spectroscopy!' : 'Lock axial tilt 22.5–24.5°, target galaxies ≥ 650 Mly, and set spectral resolution ≥ 85%.',
        visualState: { score },
      };
    }

    default:
      return evaluateModuleSimulation(synthesisId, params);
  }
}
