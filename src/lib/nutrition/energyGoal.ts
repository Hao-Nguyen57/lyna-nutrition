import { NUTRITION_CONSTANTS } from '../../data/standards';
import { EnergyGoalResult } from '../../types/nutrition';
import { BiologicalSex, NutritionGoalId } from '../../types/user';

export function calculateEnergyGoal(
  tdeeKcal: number,
  reeKcal: number,
  goal: NutritionGoalId,
  biologicalSex: BiologicalSex,
  blockWeightChangeGoal: boolean
): EnergyGoalResult {
  const effectiveGoal: NutritionGoalId = blockWeightChangeGoal ? 'maintain' : goal;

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

  let targetKcal = Math.round(tdeeKcal * (1 + adjustmentRatio));

  // Safe floor for weight loss goals: never below sex-specific minimum or 90% of REE
  if (effectiveGoal === 'lose_weight' || effectiveGoal === 'lose_fat') {
    const minSafeFloor = Math.max(
      biologicalSex === 'male'
        ? NUTRITION_CONSTANTS.SAFE_MIN_KCAL_MALE
        : NUTRITION_CONSTANTS.SAFE_MIN_KCAL_FEMALE,
      Math.round(reeKcal * 0.95)
    );
    if (targetKcal < minSafeFloor && tdeeKcal > minSafeFloor) {
      targetKcal = minSafeFloor;
    } else if (tdeeKcal <= minSafeFloor) {
      targetKcal = tdeeKcal;
    }
  }

  const deltaKcal = targetKcal - tdeeKcal;
  const deltaPercent = tdeeKcal > 0 ? Math.round((deltaKcal / tdeeKcal) * 1000) / 10 : 0;

  return {
    goal,
    effectiveGoal,
    targetKcal,
    deltaKcal,
    deltaPercent,
    isRestrictedBySafety: blockWeightChangeGoal && goal !== 'maintain',
    safetyAdjustmentReason:
      blockWeightChangeGoal && goal !== 'maintain'
        ? 'Mục tiêu tăng/giảm cân tạm thời được chuyển về mức duy trì năng lượng để đảm bảo an toàn.'
        : undefined,
  };
}
