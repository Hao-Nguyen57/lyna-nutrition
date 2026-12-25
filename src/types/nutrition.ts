import { BiologicalSex, NutritionGoalId, WeightChangeRateKgPerWeek } from './user';

export interface ScientificReference {
  id: string;
  title: string;
  organization: string;
  year: number;
  version?: string;
  url: string;
  scope: string;
  note?: string;
}

export type BmiEvaluationMode =
  | 'adult'
  | 'pediatric_under5'
  | 'pediatric_5_to_19'
  | 'pediatric_missing_months';

export type PediatricBmiCategory =
  | 'severe_thinness'
  | 'thinness'
  | 'normal'
  | 'risk_of_overweight'
  | 'overweight'
  | 'obese';

export interface PediatricBmiSdCutoffs {
  sd3neg: number;
  sd2neg: number;
  sd1neg: number;
  median: number;
  sd1: number;
  sd2: number;
  sd3: number;
}

/**
 * Structured BMI reference attribution separating:
 * 1. Assessment guideline (classification criteria & method)
 * 2. Reference table (actual BMI-for-age SD cutoff table by sex & month)
 * 3. Calculation dataset (LMS parameters used for exact Z-score computation)
 */
export interface BmiReferenceSource {
  assessmentGuideline: string;
  referenceTable: string;
  calculationDataset: string;
  referenceId: string;
  sourceUrl?: string;
  tableSection?: string;
  minAgeMonths?: number;
  maxAgeMonths?: number;
}

export interface PediatricBmiEvaluation {
  status: 'evaluated' | 'insufficient_data';
  ageGroup: 'under_5' | '5_to_10' | '10_to_19';
  ageMonths: number | null;
  sex: BiologicalSex | null;
  /** Exact unrounded WHO LMS Z-score (used for classification) */
  zScore: number | null;
  /** Smart threshold-aware display string e.g. "+0,12 SD", "+2,005 SD", "> +2 SD" */
  zScoreDisplay: string | null;
  /** Human-readable SD band e.g. "Từ trung vị đến +1 SD" */
  zScoreBandLabel: string | null;
  category: PediatricBmiCategory | null;
  /** Short classification label e.g. "Bình thường" or "Chưa đủ dữ liệu tháng tuổi" */
  categoryLabel: string;
  /** Classification with Z-score cutoff range e.g. "Bình thường (−2 SD đến +1 SD)" */
  categoryDetailLabel: string;
  tone: 'severe' | 'warning' | 'normal' | 'caution' | 'high' | 'neutral';
  methodLabel: string;
  sourceCitation: string;
  /** Structured source metadata separating guideline, reference table, and LMS dataset */
  referenceSource: BmiReferenceSource;
  referenceId: string;
  /** Verified display SD cutoffs (directly from VDD QĐ 3777 for 61–191m; WHO 2006/2007 outside) */
  sdCutoffs: PediatricBmiSdCutoffs | null;
  /** Exact unrounded LMS-computed SD cutoffs (strictly separated from display cutoffs) */
  rawSdCutoffs?: PediatricBmiSdCutoffs | null;
  missingDataMessage?: string;
}

export interface BmiResult {
  /** Displayed BMI rounded to 1 decimal place */
  value: number;
  /** Exact unrounded BMI (weightKg / heightM^2) used for classification */
  rawValue?: number;
  evaluationMode: BmiEvaluationMode;
  /** True for profiles under 19 years old (uses pediatric BMI-for-age rather than adult 18.5/23/27.5 cutoffs) */
  isPediatric: boolean;
  /** Single-line human-readable classification matching the active age group */
  displaySummaryLabel: string;
  /** Accurate source attribution for the active evaluation */
  sourceCitation: string;
  /** Structured source metadata separating guideline, reference table, and calculation dataset */
  referenceSource?: BmiReferenceSource;
  /** Pediatric/adolescent BMI-for-age evaluation (< 19 years) */
  pediatric?: PediatricBmiEvaluation;
  /** Adult WHO global category (populated for adult >= 19y; null for pediatric) */
  globalCategory: 'underweight' | 'normal' | 'overweight' | 'obese' | null;
  globalLabel: string;
  /** Adult WHO Asian category (populated for adult >= 19y; null for pediatric) */
  asianCategory: 'underweight' | 'normal' | 'increased_risk' | 'high_risk' | null;
  asianLabel: string;
  /** Adult healthy weight range (18.5–24.9); strictly null for pediatric profiles (< 19y) */
  healthyWeightRangeGlobalKg: { min: number; max: number } | null;
  /** Adult Asian healthy weight range (18.5–22.9); strictly null for pediatric profiles (< 19y) */
  healthyWeightRangeAsianKg: { min: number; max: number } | null;
}

export interface ReeResult {
  kcal: number;
  formulaName: string;
  referenceId: string;
  /** Short verified source attribution (e.g. "FAO/WHO/UNU (2004)" or "Mifflin–St Jeor (1990)") */
  sourceLabel?: string;
  /** Traceable equation & age/sex bracket used */
  equationDetail?: string;
}

export interface TdeeResult {
  kcal: number;
  activityFactor: number;
  maintenanceKcal: number;
}

export interface EnergyGoalResult {
  goal: NutritionGoalId;
  effectiveGoal: NutritionGoalId;
  targetKcal: number;
  deltaKcal: number;
  deltaPercent: number;
  selectedRateKgPerWeek?: WeightChangeRateKgPerWeek | null;
  estimatedWeeklyRateKg?: number;
  isClampedBySafetyFloor?: boolean;
  isBelowSafetyFloor?: boolean;
  isBlockedBySafetyFloor?: boolean;
  requestedTargetKcal?: number;
  safetyFloorKcal?: number;
  isRestrictedBySafety: boolean;
  safetyAdjustmentReason?: string;
  energyBasisSource?: 'mifflin_st_jeor' | 'vdd_2025';
  energyBasisLabel?: string;
}

export interface MacroTargets {
  proteinGrams: number;
  carbGrams: number;
  lipidGrams: number;
  proteinKcal: number;
  carbKcal: number;
  lipidKcal: number;
  proteinPercent: number;
  carbPercent: number;
  lipidPercent: number;
  proteinGramsPerKg: number;
  totalMacroKcal: number;
  roundingDiffKcal: number;
  safeBounds: {
    proteinPercent: { min: number; max: number };
    carbPercent: { min: number; max: number };
    lipidPercent: { min: number; max: number };
  };
}

export interface MicronutrientAndLifestyleLimits {
  fiberGramsMin: number;
  freeSugarMaxGrams10Pct: number;
  freeSugarIdealGrams5Pct: number;
  sodiumMaxMg: number;
  saltMaxGrams: number;
  waterMinMl: number;
  waterMaxMl: number;
  waterRecommendedMl: number;
}

export interface SafetyEvaluation {
  isValidInput: boolean;
  isAdultTargetAge: boolean;
  requiresMedicalSupervision: boolean;
  blockWeightChangeGoal: boolean;
  errors: string[];
  warnings: string[];
  notices: string[];
}

export interface NutritionPlanSummary {
  safety: SafetyEvaluation;
  bmi: BmiResult;
  ree: ReeResult;
  tdee: TdeeResult;
  energy: EnergyGoalResult;
  macros: MacroTargets;
  limits: MicronutrientAndLifestyleLimits;
}
