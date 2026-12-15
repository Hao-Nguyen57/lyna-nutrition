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
  let effectiveGoal: NutritionGoalId = blockWeightChangeGoal ? 'maintain' : goal;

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

  const rawRequestedTargetKcal = targetKcal;
  let isBelowSafetyFloor = false;
  let isClampedBySafetyFloor = false;
  let isBlockedBySafetyFloor = false;
  let safetyFloorKcal: number | undefined;

  // Enforce safe minimum floor for weight-loss goals:
  // - Expose `requestedTargetKcal` (e.g. 368 kcal) ONLY to explain why the selected rate is blocked.
  // - NEVER allow the unsafe below-floor kcal to become the applied `targetKcal` for Diary, Suggestions, Portions, Meal Planner, or Copy Summary.
  if (effectiveGoal === 'lose_weight' || effectiveGoal === 'lose_fat') {
    const sexFloor =
      biologicalSex === 'male'
        ? NUTRITION_CONSTANTS.SAFE_MIN_KCAL_MALE
        : NUTRITION_CONSTANTS.SAFE_MIN_KCAL_FEMALE;
    const minSafeFloor = Math.max(sexFloor, Math.round(reeKcal * 0.95));
    safetyFloorKcal = minSafeFloor;

    if (rawRequestedTargetKcal < minSafeFloor) {
      isBelowSafetyFloor = true;
      isClampedBySafetyFloor = true;
      isBlockedBySafetyFloor = true;
      if (tdeeKcal > minSafeFloor) {
        // Raised to safety floor, still below maintenance (remains a weight-loss deficit)
        targetKcal = minSafeFloor;
      } else {
        // TDEE itself is at or below safety floor -> applied target equals maintenance (delta = 0)
        targetKcal = Math.max(1, Math.round(tdeeKcal));
        effectiveGoal = 'maintain';
      }
    }
  }

  targetKcal = Math.max(1, targetKcal);

  const deltaKcal = targetKcal - tdeeKcal;
  const deltaPercent = tdeeKcal > 0 ? Math.round((deltaKcal / tdeeKcal) * 1000) / 10 : 0;
  // Standard tissue energy reference (~7.700 kcal/kg, indicative estimate only)
  const estimatedWeeklyRateKg =
    Math.round(((Math.abs(deltaKcal) * 7) / 7700) * 100) / 100;

  let safetyAdjustmentReason: string | undefined;
  if (blockWeightChangeGoal && goal !== 'maintain') {
    safetyAdjustmentReason =
      'Mục tiêu tăng/giảm cân tạm thời được chuyển về mức duy trì năng lượng để đảm bảo an toàn.';
  } else if (isBlockedBySafetyFloor && safetyFloorKcal !== undefined) {
    const reqDisplay = Math.max(0, Math.round(rawRequestedTargetKcal)).toLocaleString('vi-VN');
    const appliedDisplay = targetKcal.toLocaleString('vi-VN');
    const floorDisplay = safetyFloorKcal.toLocaleString('vi-VN');
    if (tdeeKcal <= safetyFloorKcal) {
      safetyAdjustmentReason = `Mức theo tốc độ đã chọn là ${reqDisplay} kcal/ngày — thấp hơn ngưỡng an toàn tối thiểu (${floorDisplay} kcal/ngày) nên tốc độ này bị chặn tạo/cập nhật thực đơn tự động. Mục tiêu áp dụng đã điều chỉnh về mức duy trì an toàn ${appliedDisplay} kcal/ngày (TDEE); Nhật ký vẫn cho ghi lượng ăn thực tế.`;
    } else {
      safetyAdjustmentReason = `Mức theo tốc độ đã chọn là ${reqDisplay} kcal/ngày — thấp hơn ngưỡng an toàn tối thiểu (${floorDisplay} kcal/ngày) nên tốc độ này bị chặn tạo/cập nhật thực đơn tự động. Mục tiêu áp dụng đã điều chỉnh về ngưỡng an toàn ${appliedDisplay} kcal/ngày; hãy chọn tốc độ giảm nhẹ hơn để lập thực đơn.`;
    }
  }

  return {
    goal,
    effectiveGoal,
    targetKcal,
    requestedTargetKcal: rawRequestedTargetKcal,
    deltaKcal,
    deltaPercent,
    selectedRateKgPerWeek:
      effectiveGoal === 'maintain' ? null : (weightChangeRateKgPerWeek ?? null),
    estimatedWeeklyRateKg,
    isClampedBySafetyFloor,
    isBelowSafetyFloor,
    isBlockedBySafetyFloor,
    safetyFloorKcal,
    isRestrictedBySafety: blockWeightChangeGoal && goal !== 'maintain',
    safetyAdjustmentReason,
  };
}
