import { NUTRITION_CONSTANTS } from '../../data/standards';
import {
  MicronutrientAndLifestyleLimits,
  NutritionPlanSummary,
} from '../../types/nutrition';
import { UserProfile } from '../../types/user';
import { calculateBmi } from './bmi';
import { calculateEnergyGoal } from './energyGoal';
import { calculateMacroTargets } from './macro';
import { calculateRee } from './ree';
import { evaluateSafetyRules } from './safetyRules';
import { calculateTdee } from './tdee';

export * from './bmi';
export * from './ree';
export * from './tdee';
export * from './energyGoal';
export * from './macro';
export * from './portion';
export * from './mealDistribution';
export * from './safetyRules';

export function calculateMicronutrientLimits(
  weightKg: number,
  targetKcal: number,
  workoutsPerWeek: number
): MicronutrientAndLifestyleLimits {
  const waterMinMl = Math.round(weightKg * NUTRITION_CONSTANTS.WATER_ML_PER_KG_MIN);
  const waterMaxMl = Math.round(weightKg * NUTRITION_CONSTANTS.WATER_ML_PER_KG_MAX);
  const exerciseBonusMl = workoutsPerWeek >= 3 ? 300 : 0;
  const waterRecommendedMl = Math.round(((waterMinMl + waterMaxMl) / 2 + exerciseBonusMl) / 50) * 50;

  return {
    fiberGramsMin: NUTRITION_CONSTANTS.WHO_FIBER_MIN_G,
    freeSugarMaxGrams10Pct: Math.round((targetKcal * NUTRITION_CONSTANTS.WHO_FREE_SUGAR_MAX_PCT) / 4),
    freeSugarIdealGrams5Pct: Math.round((targetKcal * NUTRITION_CONSTANTS.WHO_FREE_SUGAR_IDEAL_PCT) / 4),
    sodiumMaxMg: NUTRITION_CONSTANTS.WHO_SODIUM_MAX_MG,
    saltMaxGrams: NUTRITION_CONSTANTS.WHO_SALT_MAX_G,
    waterMinMl,
    waterMaxMl,
    waterRecommendedMl,
  };
}

export function computeNutritionPlan(profile: UserProfile): NutritionPlanSummary {
  const safeHeight = profile.heightCm > 0 ? profile.heightCm : 165;
  const safeWeight = profile.weightKg > 0 ? profile.weightKg : 60;
  const safeAge = profile.age > 0 ? profile.age : 28;

  const bmi = calculateBmi(safeWeight, safeHeight);
  const safety = evaluateSafetyRules(profile, bmi.value);
  const ree = calculateRee(safeWeight, safeHeight, safeAge, profile.biologicalSex);
  const tdee = calculateTdee(ree.kcal, profile.activityLevel);
  const energy = calculateEnergyGoal(
    tdee.kcal,
    ree.kcal,
    profile.goal,
    profile.biologicalSex,
    safety.blockWeightChangeGoal,
    profile.weightChangeRateKgPerWeek
  );
  const macros = calculateMacroTargets({
    weightKg: safeWeight,
    age: safeAge,
    biologicalSex: profile.biologicalSex,
    activityLevel: profile.activityLevel,
    workoutsPerWeek: profile.workoutsPerWeek,
    targetKcal: energy.targetKcal,
    effectiveGoal: energy.effectiveGoal,
    override: profile.macroOverride,
  });
  const limits = calculateMicronutrientLimits(
    safeWeight,
    energy.targetKcal,
    profile.workoutsPerWeek
  );

  return {
    safety,
    bmi,
    ree,
    tdee,
    energy,
    macros,
    limits,
  };
}
