import { NUTRITION_CONSTANTS } from '../../data/standards';
import { MacroTargets } from '../../types/nutrition';
import {
  ActivityLevelId,
  BiologicalSex,
  MacroRatioOverride,
  NutritionGoalId,
} from '../../types/user';

export const MACRO_SAFE_BOUNDS = {
  proteinPercent: { min: 13, max: 35 },
  carbPercent: { min: 40, max: 65 },
  lipidPercent: { min: 20, max: 35 },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

/**
 * Tính toán nhu cầu Protein, Carbohydrate và Lipid cá nhân hóa.
 * Không dùng một tỷ lệ cố định cho mọi đối tượng; điều chỉnh theo cân nặng,
 * tuổi, giới tính, mức độ vận động, số buổi tập và mục tiêu.
 */
export function calculateMacroTargets(params: {
  weightKg: number;
  age: number;
  biologicalSex: BiologicalSex;
  activityLevel: ActivityLevelId;
  workoutsPerWeek: number;
  targetKcal: number;
  effectiveGoal: NutritionGoalId;
  override?: MacroRatioOverride | null;
}): MacroTargets {
  const {
    weightKg,
    age,
    biologicalSex,
    activityLevel,
    workoutsPerWeek,
    targetKcal,
    effectiveGoal,
    override,
  } = params;

  let proteinPct: number;
  let lipidPct: number;
  let carbPct: number;

  if (
    override &&
    Math.abs(override.proteinPercent + override.carbPercent + override.lipidPercent - 100) <= 0.5
  ) {
    proteinPct = clamp(
      Math.round(override.proteinPercent),
      MACRO_SAFE_BOUNDS.proteinPercent.min,
      MACRO_SAFE_BOUNDS.proteinPercent.max
    );
    lipidPct = clamp(
      Math.round(override.lipidPercent),
      MACRO_SAFE_BOUNDS.lipidPercent.min,
      MACRO_SAFE_BOUNDS.lipidPercent.max
    );
    carbPct = 100 - proteinPct - lipidPct;
    if (carbPct < MACRO_SAFE_BOUNDS.carbPercent.min || carbPct > MACRO_SAFE_BOUNDS.carbPercent.max) {
      carbPct = clamp(
        carbPct,
        MACRO_SAFE_BOUNDS.carbPercent.min,
        MACRO_SAFE_BOUNDS.carbPercent.max
      );
      const remaining = 100 - carbPct;
      const sumPL = proteinPct + lipidPct || 1;
      proteinPct = Math.round((proteinPct / sumPL) * remaining);
      lipidPct = 100 - carbPct - proteinPct;
    }
  } else {
    // 1. Protein g/kg cá nhân hóa theo mục tiêu, vận động và tuổi
    let proteinPerKg = 1.15; // Nền tảng VN NIN 2016 (~1.13 g/kg)
    if (effectiveGoal === 'maintain') {
      proteinPerKg = activityLevel === 'sedentary' ? 1.1 : 1.3;
    } else if (effectiveGoal === 'gain_weight') {
      proteinPerKg = 1.4;
    } else if (effectiveGoal === 'lose_weight') {
      proteinPerKg = 1.5;
    } else if (effectiveGoal === 'gain_muscle') {
      proteinPerKg = workoutsPerWeek >= 4 ? 1.8 : 1.65;
    } else if (effectiveGoal === 'lose_fat') {
      proteinPerKg = workoutsPerWeek >= 3 ? 1.85 : 1.7;
    }

    // Điều chỉnh nhẹ theo tuổi (>45 tuổi cần đạm nhỉnh hơn để bảo toàn khối cơ) & giới tính
    if (age >= 45) {
      proteinPerKg += 0.1;
    }
    if (biologicalSex === 'female' && effectiveGoal === 'maintain') {
      proteinPerKg = Math.max(1.05, proteinPerKg - 0.05);
    }

    const rawProteinGrams = weightKg * proteinPerKg;
    const rawProteinPct = Math.round(
      ((rawProteinGrams * NUTRITION_CONSTANTS.ATWATER_PROTEIN_KCAL_PER_G) / targetKcal) * 100
    );
    proteinPct = clamp(
      rawProteinPct,
      MACRO_SAFE_BOUNDS.proteinPercent.min,
      MACRO_SAFE_BOUNDS.proteinPercent.max
    );

    // 2. Lipid % theo mục tiêu và khuyến nghị 20-30%
    if (effectiveGoal === 'maintain') {
      lipidPct = 24;
    } else if (effectiveGoal === 'gain_weight') {
      lipidPct = 26;
    } else if (effectiveGoal === 'gain_muscle') {
      lipidPct = 23;
    } else if (effectiveGoal === 'lose_weight' || effectiveGoal === 'lose_fat') {
      lipidPct = 25;
    } else {
      lipidPct = 25;
    }

    // 3. Carbohydrate là phần năng lượng còn lại trong phạm vi an toàn 40-65%
    carbPct = 100 - proteinPct - lipidPct;
    if (carbPct < MACRO_SAFE_BOUNDS.carbPercent.min) {
      const deficit = MACRO_SAFE_BOUNDS.carbPercent.min - carbPct;
      carbPct = MACRO_SAFE_BOUNDS.carbPercent.min;
      proteinPct = Math.max(MACRO_SAFE_BOUNDS.proteinPercent.min, proteinPct - deficit);
      lipidPct = 100 - carbPct - proteinPct;
    } else if (carbPct > MACRO_SAFE_BOUNDS.carbPercent.max) {
      const excess = carbPct - MACRO_SAFE_BOUNDS.carbPercent.max;
      carbPct = MACRO_SAFE_BOUNDS.carbPercent.max;
      lipidPct = Math.min(MACRO_SAFE_BOUNDS.lipidPercent.max, lipidPct + excess);
      proteinPct = 100 - carbPct - lipidPct;
    }
  }

  // Tính gram từ phần trăm và xử lý sai số làm tròn theo hệ số 4-4-9
  const proteinGrams = Math.round(
    (targetKcal * (proteinPct / 100)) / NUTRITION_CONSTANTS.ATWATER_PROTEIN_KCAL_PER_G
  );
  const lipidGrams = Math.round(
    (targetKcal * (lipidPct / 100)) / NUTRITION_CONSTANTS.ATWATER_LIPID_KCAL_PER_G
  );
  const remainingKcalForCarb = Math.max(
    0,
    targetKcal -
      proteinGrams * NUTRITION_CONSTANTS.ATWATER_PROTEIN_KCAL_PER_G -
      lipidGrams * NUTRITION_CONSTANTS.ATWATER_LIPID_KCAL_PER_G
  );
  const carbGrams = Math.round(
    remainingKcalForCarb / NUTRITION_CONSTANTS.ATWATER_CARB_KCAL_PER_G
  );

  const proteinKcal = proteinGrams * NUTRITION_CONSTANTS.ATWATER_PROTEIN_KCAL_PER_G;
  const carbKcal = carbGrams * NUTRITION_CONSTANTS.ATWATER_CARB_KCAL_PER_G;
  const lipidKcal = lipidGrams * NUTRITION_CONSTANTS.ATWATER_LIPID_KCAL_PER_G;
  const totalMacroKcal = proteinKcal + carbKcal + lipidKcal;
  const roundingDiffKcal = totalMacroKcal - targetKcal;

  const actualProteinPct = totalMacroKcal > 0 ? Math.round((proteinKcal / totalMacroKcal) * 1000) / 10 : proteinPct;
  const actualLipidPct = totalMacroKcal > 0 ? Math.round((lipidKcal / totalMacroKcal) * 1000) / 10 : lipidPct;
  const actualCarbPct = Math.round((100 - actualProteinPct - actualLipidPct) * 10) / 10;

  return {
    proteinGrams,
    carbGrams,
    lipidGrams,
    proteinKcal,
    carbKcal,
    lipidKcal,
    proteinPercent: actualProteinPct,
    carbPercent: actualCarbPct,
    lipidPercent: actualLipidPct,
    proteinGramsPerKg: Math.round((proteinGrams / weightKg) * 100) / 100,
    totalMacroKcal,
    roundingDiffKcal,
    safeBounds: MACRO_SAFE_BOUNDS,
  };
}

/**
 * Tự động cân bằng 2 chất còn lại trong phạm vi an toàn khi người dùng kéo slider 1 chất.
 */
export function rebalanceMacroPercentages(
  changed: 'proteinPercent' | 'carbPercent' | 'lipidPercent',
  newValue: number,
  current: MacroRatioOverride
): MacroRatioOverride {
  const bounds = MACRO_SAFE_BOUNDS;
  const clampedNew = clamp(Math.round(newValue), bounds[changed].min, bounds[changed].max);
  const remaining = 100 - clampedNew;

  const keys: Array<'proteinPercent' | 'carbPercent' | 'lipidPercent'> = [
    'proteinPercent',
    'carbPercent',
    'lipidPercent',
  ];
  const others = keys.filter((k) => k !== changed);
  const [k1, k2] = others;

  const minSum = bounds[k1].min + bounds[k2].min;
  const maxSum = bounds[k1].max + bounds[k2].max;
  if (remaining < minSum || remaining > maxSum) {
    // Fallback if remaining cannot fit in other two bounds
    const adjustedChanged =
      remaining < minSum ? 100 - minSum : 100 - maxSum;
    return rebalanceMacroPercentages(changed, adjustedChanged, current);
  }

  const prevSum = current[k1] + current[k2];
  let v1 =
    prevSum > 0
      ? Math.round((current[k1] / prevSum) * remaining)
      : Math.round(remaining / 2);

  v1 = clamp(v1, bounds[k1].min, bounds[k1].max);
  let v2 = remaining - v1;

  if (v2 < bounds[k2].min) {
    v2 = bounds[k2].min;
    v1 = remaining - v2;
  } else if (v2 > bounds[k2].max) {
    v2 = bounds[k2].max;
    v1 = remaining - v2;
  }

  return {
    ...current,
    [changed]: clampedNew,
    [k1]: v1,
    [k2]: v2,
  };
}
