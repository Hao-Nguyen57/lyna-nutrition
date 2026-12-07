import { NUTRITION_GOALS } from '../data/goals';
import { DailyPortionPlan } from '../types/food';
import { MealDistributionResult } from '../types/meal';
import { NutritionPlanSummary } from '../types/nutrition';
import { UserProfile } from '../types/user';
import { formatNumber, formatSignedKcal } from '../utils/format';

export function buildNutritionSummaryText(
  profile: UserProfile,
  plan: NutritionPlanSummary,
  portions: DailyPortionPlan,
  meals: MealDistributionResult
): string {
  const goalObj = NUTRITION_GOALS.find((g) => g.id === plan.energy.effectiveGoal);

  const lines = [
    '=== LYNA NUTRITION LITE v0.1 ===',
    `Hồ sơ: ${profile.name} (${profile.age} tuổi, ${profile.biologicalSex === 'male' ? 'Nam' : 'Nữ'})`,
    `Chỉ số nhân trắc: Cao ${profile.heightCm} cm | Nặng ${profile.weightKg} kg | Mục tiêu cân nặng: ${profile.targetWeightKg} kg`,
    `Mục tiêu áp dụng: ${goalObj?.label ?? plan.energy.effectiveGoal}`,
    '',
    '--- CHỈ SỐ CHÍNH ---',
    `BMI: ${plan.bmi.value} kg/m² (${plan.bmi.asianLabel})`,
    `REE (Mifflin-St Jeor): ${formatNumber(plan.ree.kcal)} kcal/ngày`,
    `TDEE (Duy trì): ${formatNumber(plan.tdee.kcal)} kcal/ngày`,
    `Năng lượng mục tiêu: ${formatNumber(plan.energy.targetKcal)} kcal/ngày (${formatSignedKcal(plan.energy.deltaKcal)})`,
    '',
    '--- PHÂN BỔ MACRO HẰNG NGÀY ---',
    `Protein: ${plan.macros.proteinGrams} g (${plan.macros.proteinKcal} kcal | ${plan.macros.proteinPercent}% | ${plan.macros.proteinGramsPerKg} g/kg)`,
    `Carbohydrate: ${plan.macros.carbGrams} g (${plan.macros.carbKcal} kcal | ${plan.macros.carbPercent}%)`,
    `Lipid: ${plan.macros.lipidGrams} g (${plan.macros.lipidKcal} kcal | ${plan.macros.lipidPercent}%)`,
    `Chất xơ khuyến nghị: >= ${plan.limits.fiberGramsMin} g/ngày | Nước uống tham khảo: ${formatNumber(plan.limits.waterRecommendedMl)} ml/ngày`,
    `Giới hạn đường tự do: < ${plan.limits.freeSugarMaxGrams10Pct} g/ngày (lý tưởng < ${plan.limits.freeSugarIdealGrams5Pct} g) | Muối: < ${plan.limits.saltMaxGrams} g/ngày`,
    '',
    '--- KHẨU PHẦN THỰC PHẨM THAM KHẢO ---',
    ...portions.items.map(
      (it) =>
        `- ${it.food.name}: ${it.grams} g${it.householdUnitText ? ` (${it.householdUnitText})` : ''} | ${it.kcal} kcal`
    ),
    '',
    '--- PHÂN BỔ THEO BỮA ĂN ---',
    ...meals.meals.map(
      (m) =>
        `- ${m.label} (${m.percentage}%): ${m.targetKcal} kcal (P ${m.targetProteinGrams}g / C ${m.targetCarbGrams}g / L ${m.targetLipidGrams}g)`
    ),
    '',
    'Lưu ý: Kết quả mang tính tham khảo khoa học, không thay thế chẩn đoán y khoa.',
  ];

  return lines.join('\n');
}

export async function copySummaryToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function triggerPrintPdf(): void {
  window.print();
}
