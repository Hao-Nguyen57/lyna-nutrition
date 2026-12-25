import { NUTRITION_CONSTANTS } from '../../data/standards';
import {
  MicronutrientAndLifestyleLimits,
  NutritionPlanSummary,
} from '../../types/nutrition';
import { UserProfile } from '../../types/user';
import {
  buildVdd2025MacroProposal,
  classifyProfileForVdd2025,
  getVdd2025ReferenceEnergy,
} from '../vdd2025/vdd2025Engine';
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

  const bmi = calculateBmi(safeWeight, safeHeight, {
    age: safeAge,
    ageExtraMonths: profile.ageExtraMonths,
    birthDate: profile.birthDate,
    biologicalSex: profile.biologicalSex,
  });
  const safety = evaluateSafetyRules(profile, bmi);
  const isChildOrAdolescent = safeAge < 18;

  const rawRee = calculateRee(safeWeight, safeHeight, safeAge, profile.biologicalSex);
  const rawTdee = calculateTdee(rawRee.kcal, profile.activityLevel);

  let ree = rawRee;
  let tdee = rawTdee;
  let energy = calculateEnergyGoal(
    rawTdee.kcal,
    rawRee.kcal,
    profile.goal,
    profile.biologicalSex,
    safety.blockWeightChangeGoal,
    profile.weightChangeRateKgPerWeek
  );

  let limits = calculateMicronutrientLimits(
    safeWeight,
    energy.targetKcal,
    profile.workoutsPerWeek
  );

  if (isChildOrAdolescent) {
    // Pediatric REE (< 18y) uses Schofield / FAO/WHO/UNU (2004) from calculateRee() above (never adult Mifflin–St Jeor).
    // Daily reference energy & target energy continue to follow VDD 2025 Bảng 5 consistently.
    const vddEnergy = getVdd2025ReferenceEnergy(profile);
    const vddClassification = classifyProfileForVdd2025(profile);
    const vddMacroProp = buildVdd2025MacroProposal(profile, vddClassification, vddEnergy.kcal);

    ree = rawRee;
    tdee = {
      kcal: vddEnergy.kcal,
      activityFactor: rawTdee.activityFactor,
      maintenanceKcal: vddEnergy.kcal,
    };
    energy = {
      goal: profile.goal,
      effectiveGoal: 'maintain',
      targetKcal: vddEnergy.kcal,
      deltaKcal: 0,
      deltaPercent: 0,
      selectedRateKgPerWeek: null,
      estimatedWeeklyRateKg: 0,
      isClampedBySafetyFloor: false,
      isRestrictedBySafety: profile.goal !== 'maintain',
      safetyAdjustmentReason:
        profile.goal !== 'maintain'
          ? 'Hồ sơ dưới 18 tuổi được giữ ở mức năng lượng tham khảo VDD 2025 (Bảng 5) để đảm bảo an toàn tăng trưởng.'
          : undefined,
      energyBasisSource: 'vdd_2025',
      energyBasisLabel: `Viện Dinh dưỡng VN 2025 — Bảng 5 (${vddEnergy.ageBracketLabel}, ${vddEnergy.palLabel.toLowerCase()})`,
    };

    const childSodiumMaxMg =
      vddClassification.ageBracketId === '3_5'
        ? 1400
        : vddClassification.ageBracketId === '6_7'
        ? 1800
        : 2000;
    const childSaltMaxGrams =
      vddClassification.ageBracketId === '3_5'
        ? 3.5
        : vddClassification.ageBracketId === '6_7'
        ? 4.5
        : 5;

    limits = {
      fiberGramsMin: vddMacroProp.fiber.minGrams,
      freeSugarMaxGrams10Pct: vddMacroProp.freeSugars.max10PctGrams,
      freeSugarIdealGrams5Pct: vddMacroProp.freeSugars.ideal5PctGrams,
      sodiumMaxMg: childSodiumMaxMg,
      saltMaxGrams: childSaltMaxGrams,
      waterMinMl: Math.max(600, vddMacroProp.water.recommendedMl - 150),
      waterMaxMl: vddMacroProp.water.recommendedMl + 150,
      waterRecommendedMl: vddMacroProp.water.recommendedMl,
    };
  } else {
    const isFemaleMaternal =
      profile.biologicalSex === 'female' &&
      (profile.specialCondition === 'pregnant' || profile.specialCondition === 'breastfeeding');
    if (isFemaleMaternal) {
      const vddEnergy = getVdd2025ReferenceEnergy(profile);
      const maternalDelta = vddEnergy.maternalDeltaKcal;
      const maternalTargetKcal = rawTdee.kcal + maternalDelta;
      const maternalLabel =
        profile.specialCondition === 'pregnant'
          ? `thai kỳ (${
              (profile.pregnancyTrimester ?? 2) === 1
                ? '3 tháng đầu +50 kcal'
                : (profile.pregnancyTrimester ?? 2) === 2
                ? '3 tháng giữa +250 kcal'
                : '3 tháng cuối +450 kcal'
            })`
          : 'cho con bú (+500 kcal)';
      energy = {
        ...energy,
        targetKcal: maternalTargetKcal,
        deltaKcal: maternalDelta,
        deltaPercent:
          rawTdee.kcal > 0 ? Math.round((maternalDelta / rawTdee.kcal) * 1000) / 10 : 0,
        energyBasisSource: 'mifflin_st_jeor',
        energyBasisLabel: `Duy trì cá thể (Mifflin–St Jeor × PAL) + năng lượng cộng thêm VDD 2025 cho ${maternalLabel}`,
      };
    } else {
      energy = {
        ...energy,
        energyBasisSource: 'mifflin_st_jeor',
        energyBasisLabel:
          'Mifflin–St Jeor (1990) × PAL (cá thể hóa theo chiều cao/cân nặng; đối chiếu song song Bảng 5 VDD 2025)',
      };
    }
  }

  const finalSafety =
    energy.isBelowSafetyFloor && energy.safetyAdjustmentReason
      ? {
          ...safety,
          warnings: [...safety.warnings, energy.safetyAdjustmentReason],
        }
      : safety;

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

  return {
    safety: finalSafety,
    bmi,
    ree,
    tdee,
    energy,
    macros,
    limits,
  };
}
