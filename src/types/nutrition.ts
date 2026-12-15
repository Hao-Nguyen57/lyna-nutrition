import { NutritionGoalId, WeightChangeRateKgPerWeek } from './user';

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

export interface BmiResult {
  value: number;
  globalCategory: 'underweight' | 'normal' | 'overweight' | 'obese';
  globalLabel: string;
  asianCategory: 'underweight' | 'normal' | 'increased_risk' | 'high_risk';
  asianLabel: string;
  healthyWeightRangeGlobalKg: { min: number; max: number };
  healthyWeightRangeAsianKg: { min: number; max: number };
}

export interface ReeResult {
  kcal: number;
  formulaName: string;
  referenceId: string;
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
