export type BiologicalSex = 'male' | 'female';

export type ActivityLevelId =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'very_active';

export type NutritionGoalId =
  | 'maintain'
  | 'gain_weight'
  | 'lose_weight'
  | 'gain_muscle'
  | 'lose_fat';

export type SpecialConditionId =
  | 'none'
  | 'pregnant'
  | 'breastfeeding'
  | 'medical_condition'
  | 'eating_disorder_risk';

export interface MacroRatioOverride {
  proteinPercent: number;
  carbPercent: number;
  lipidPercent: number;
}

export interface UserProfile {
  id: string;
  name: string;
  age: number;
  biologicalSex: BiologicalSex;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  bodyFatPercent?: number | null;
  waistCm?: number | null;
  activityLevel: ActivityLevelId;
  workoutsPerWeek: number;
  mealsPerDay: 3 | 4 | 5 | 6;
  goal: NutritionGoalId;
  specialCondition: SpecialConditionId;
  /** Optional clinical flag for fluid or electrolyte (sodium/potassium) restriction (v0.3) */
  fluidOrElectrolyteRestriction?: boolean;
  macroOverride?: MacroRatioOverride | null;
  mealEnergyPercentages?: number[] | null;
  selectedFoodIdsByGroup?: Record<string, string[]>;
  updatedAt: string;
}

export interface ActivityLevelOption {
  id: ActivityLevelId;
  label: string;
  factor: number;
  shortDesc: string;
  examples: string;
}

export interface NutritionGoalOption {
  id: NutritionGoalId;
  label: string;
  shortDesc: string;
  detail: string;
}
