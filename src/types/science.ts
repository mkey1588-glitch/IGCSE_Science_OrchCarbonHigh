export type Discipline = 'biology' | 'chemistry' | 'physics';

export type DistrictId =
  | 'kitchen'
  | 'conservatory'
  | 'clinic'
  | 'foundry'
  | 'grid'
  | 'observatory';

export type TimeOfDay = 'day' | 'sunset' | 'night';

export interface LabControlOption {
  label: string;
  value: number;
}

export interface LabControl {
  id: string;
  label: string;
  unit: string;
  min: number;
  max: number;
  step: number;
  defaultValue: number;
  options?: LabControlOption[];
}

export type AssessmentTier = 'Core' | 'Extended';

export interface LearningObjective {
  code: string;
  tier: AssessmentTier;
  tierBadgeLabel?: string;
  text: string;
  syllabusRef?: string;
}

export interface QuizQuestion {
  question: string;
  tier: AssessmentTier;
  options: string[];
  correctIndex: number;
  explanation: string;
}

export interface ScienceModule {
  id: string; // e.g., 'B01'..'B21', 'C01'..'C12', 'P01'..'P12'
  code: string; // e.g., 'IGCSE Bio 0610-01'
  discipline: Discipline;
  districtId: DistrictId;
  title: string;
  questTitle: string;
  npcName: string;
  npcRole: string;
  everydayScenario: string;
  questBrief: string;
  keyEquations: string[];
  keyFacts?: string[];
  syllabusMappingNote?: string;
  objectives: LearningObjective[];
  controls: LabControl[];
  missionGoalDescription: string;
  quiz: QuizQuestion[];
  worldOffset: [number, number]; // Offset from district center [dx, dz]
}

export interface SimulationMetric {
  label: string;
  value: string;
  highlight?: boolean;
}

export interface SimulationGraph {
  title: string;
  xLabel: string;
  yLabel: string;
  points: { x: number; y: number }[];
  markerX: number;
  markerY: number;
  xDecimals?: number;
  yDecimals?: number;
  secondaryPoints?: { x: number; y: number }[];
}

export interface SimulationOutput {
  metrics: SimulationMetric[];
  graph: SimulationGraph;
  goalMet: boolean;
  goalProgress: number; // 0..100
  scientificFeedback: string;
  visualState: Record<string, number | string | boolean>;
}

export interface SynapseLink {
  id: string;
  fromId: string;
  toId: string;
  title: string;
  sharedMechanism: string;
  everydayExample: string;
  insightBonusTitle: string;
}

export type SynC3IndependentVariable =
  | 'canopyHeatSharePct'
  | 'lampDistCm'
  | 'co2Pct'
  | 'feedSalinityGL';

export type SynC3RecommendationId =
  | 'balanced_60_70'
  | 'peak_yield_80'
  | 'desal_first_0_40'
  | 'canopy_all_100';

export type SynC3CitationMetric =
  | 'photosynthesisRate'
  | 'canopyTempC'
  | 'extDesalKw'
  | 'recCanopyKw'
  | 'recDesalUsedKw'
  | 'productSalinityGL';

export type SynC3CitationUnit = '/min' | '°C' | 'kW' | 'g/L';

export interface SynC3SingleCitation {
  trialId: 'A' | 'B' | '';
  trialRevision: number | null;
  metric: SynC3CitationMetric | '';
  valueText: string;
  unit: SynC3CitationUnit | '';
}

export interface SynC3RowCitationPair {
  plant: SynC3SingleCitation;
  power: SynC3SingleCitation;
}

export interface SynC3TrialSnapshot {
  trialId: 'A' | 'B';
  revision: number;
  modelVersion: string;
  capturedAt: string;
  settings: {
    canopyHeatSharePct: number;
    lampDistCm: number;
    co2Pct: number;
    feedSalinityGL: number;
  };
  readings: {
    canopyTempC: number;
    photosynthesisRate: number;
    recCanopyKw: number;
    recDesalUsedKw: number;
    recVentedKw: number;
    extDesalKw: number;
    grossDesalKw?: number;
    internalCondenserKw?: number;
    condenserCoolingRejectKw?: number;
    productSalinityGL: number;
    brineSalinityGL: number;
    waterOutputLh: number;
  };
}

export interface SynC3EvidenceDraft {
  draftRevision?: number;
  writerId?: string;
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

export interface SynC3AcceptedSubmission {
  modelVersion: string;
  basedOnDraftRevision: number;
  selectedIndependentVar: SynC3IndependentVariable;
  trialA: SynC3TrialSnapshot;
  trialB: SynC3TrialSnapshot;
  citations: {
    A: SynC3RowCitationPair;
    B: SynC3RowCitationPair;
  };
  recommendationId: SynC3RecommendationId;
  reasoningText: string;
  submittedAt: string;
}

export interface SynthesisQuest {
  id: string;
  districtId: DistrictId;
  title: string;
  crisisScenario: string;
  npcCaller: string;
  requiredModuleIds: [string, string, string];
  distractorModuleIds: string[];
  causalChainExplanation: string;
  controls: LabControl[];
  targetDescription: string;
  worldOffset: [number, number];
  requiresEvidenceWorkflow?: boolean;
}

export interface ScannerLandmark {
  id: string;
  districtId: DistrictId;
  name: string;
  everydayObject: string;
  bioNote: string;
  chemNote: string;
  physNote: string;
  linkedModuleIds: string[];
  worldOffset: [number, number];
}

export interface District {
  id: DistrictId;
  index: number; // 1..6 for fast travel
  name: string;
  subtitle: string;
  description: string;
  mentorName: string;
  mentorRole: string;
  accentHex: string;
  center: [number, number]; // [x, z] in 3D Veridia Harbor
}

export interface GameSaveState {
  completedModules: string[];
  coreCompletedModules: string[];
  completedSyntheses: string[];
  discoveredLandmarks: string[];
  activeDistrict: DistrictId;
  timeOfDay: TimeOfDay;
  educatorUnlockAll: boolean;
  muted: boolean;
  xp: number;
  hasStarted: boolean;
  rewardLedger?: Record<string, number>;
  resetEpoch?: number;
  commitSeq?: number;
  lineageId?: string;
  crisisEvidenceDrafts?: Record<string, SynC3EvidenceDraft>;
  acceptedCrisisEvidence?: Record<string, SynC3AcceptedSubmission>;
}

export interface RewardResult {
  awardedXp: number;
  alreadyCompleted: boolean;
  persisted: boolean;
  educatorPreview?: boolean;
  staleDraftConflict?: boolean;
  latestDraft?: SynC3EvidenceDraft;
  savedDraft?: SynC3EvidenceDraft;
  storageError?: string;
}
