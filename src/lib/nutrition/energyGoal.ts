import { getRateDeltaKcalPerDay } from '../../data/goals';
import { NUTRITION_CONSTANTS } from '../../data/standards';
import { EnergyGoalResult } from '../../types/nutrition';
import {
  BiologicalSex,
  NutritionGoalId,
  WeightChangeRateKgPerWeek,
} from '../../types/user';

export function calculateEnergyGoal(
  tdeeKcal: number,
  reeKcal: number,
  goal: NutritionGoalId,
  biologicalSex: BiologicalSex,
  blockWeightChangeGoal: boolean,
  weightChangeRateKgPerWeek?: WeightChangeRateKgPerWeek | null
): EnergyGoalResult {
  const effectiveGoal: NutritionGoalId = blockWeightChangeGoal ? 'maintain' : goal;

  const explicitRateDelta =
    effectiveGoal === 'maintain'
      ? null
      : getRateDeltaKcalPerDay(effectiveGoal, weightChangeRateKgPerWeek);

  let targetKcal: number;

  if (explicitRateDelta !== null) {
    targetKcal = Math.round(tdeeKcal + explicitRateDelta);
  } else {
    let adjustmentRatio = 0;
    switch (effectiveGoal) {
      case 'maintain':
        adjustmentRatio = 0;
        break;
      case 'gain_weight':
        adjustmentRatio = 0.14; // +14% TDEE (moderate surplus)
        break;
      case 'gain_muscle':
        adjustmentRatio = 0.1; // +10% TDEE (lean surplus)
        break;
      case 'lose_weight':
        adjustmentRatio = -0.17; // -17% TDEE (moderate deficit)
        break;
      case 'lose_fat':
        adjustmentRatio = -0.14; // -14% TDEE (conservative deficit for muscle preservation)
        break;
    }
    targetKcal = Math.round(tdeeKcal * (1 + adjustmentRatio));
  }

  let isClampedBySafetyFloor = false;
  let safetyFloorKcal: number | undefined;

  // Safe floor for weight loss goals: never below sex-specific minimum or 95% of REE
  if (effectiveGoal === 'lose_weight' || effectiveGoal === 'lose_fat') {
    const minSafeFloor = Math.max(
      biologicalSex === 'male'
        ? NUTRITION_CONSTANTS.SAFE_MIN_KCAL_MALE
        : NUTRITION_CONSTANTS.SAFE_MIN_KCAL_FEMALE,
      Math.round(reeKcal * 0.95)
    );
    safetyFloorKcal = minSafeFloor;
    if (targetKcal < minSafeFloor && tdeeKcal > minSafeFloor) {
      targetKcal = minSafeFloor;
      isClampedBySafetyFloor = true;
    } else if (tdeeKcal <= minSafeFloor) {
      targetKcal = tdeeKcal;
      isClampedBySafetyFloor = true;
    }
  }

  const deltaKcal = targetKcal - tdeeKcal;
  const deltaPercent = tdeeKcal > 0 ? Math.round((deltaKcal / tdeeKcal) * 1000) / 10 : 0;
  // Standard tissue energy reference (~7.700 kcal/kg, indicative estimate only)
  const estimatedWeeklyRateKg =
    Math.round(((Math.abs(deltaKcal) * 7) / 7700) * 100) / 100;

  let safetyAdjustmentReason: string | undefined;
  if (blockWeightChangeGoal && goal !== 'maintain') {
    safetyAdjustmentReason =
      'Mục tiêu tăng/giảm cân tạm thời được chuyển về mức duy trì năng lượng để đảm bảo an toàn.';
  } else if (isClampedBySafetyFloor && safetyFloorKcal !== undefined) {
    safetyAdjustmentReason = `Mức thâm hụt đã chọn xuống thấp hơn ngưỡng an toàn (${safetyFloorKcal} kcal/ngày) nên hệ thống tự động giới hạn năng lượng mục tiêu ở mức ${targetKcal} kcal/ngày.`;
  }

  return {
    goal,
    effectiveGoal,
    targetKcal,
    deltaKcal,
    deltaPercent,
    selectedRateKgPerWeek:
      effectiveGoal === 'maintain' ? null : (weightChangeRateKgPerWeek ?? null),
    estimatedWeeklyRateKg,
    isClampedBySafetyFloor,
    safetyFloorKcal,
    isRestrictedBySafety: blockWeightChangeGoal && goal !== 'maintain',
    safetyAdjustmentReason,
  };
}
