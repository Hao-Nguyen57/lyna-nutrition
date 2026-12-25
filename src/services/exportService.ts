import { APP_VERSION_TAG } from '../config/appVersion';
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
  // Use effectiveGoal resolved by calculateEnergyGoal (which switches to 'maintain' when safety floor adjusts target to maintenance TDEE,
  // while keeping 'lose_weight'/'lose_fat' when clamped to safety floor yet still below TDEE).
  const appliedGoalId =
    plan.energy.isClampedBySafetyFloor &&
    plan.energy.deltaKcal === 0 &&
    (plan.energy.effectiveGoal === 'lose_weight' || plan.energy.effectiveGoal === 'lose_fat')
      ? 'maintain'
      : plan.energy.effectiveGoal;
  const goalObj = NUTRITION_GOALS.find((g) => g.id === appliedGoalId);
  const isVddChildEnergy = plan.energy.energyBasisSource === 'vdd_2025';

  const energyLines = isVddChildEnergy
    ? [
        `Năng lượng lúc nghỉ (${plan.ree.formulaName}): ${formatNumber(plan.ree.kcal)} kcal/ngày`,
        `Mốc năng lượng tham khảo (VDD 2025, Bảng 5): ${formatNumber(plan.tdee.kcal)} kcal/ngày${
          plan.energy.energyBasisLabel ? ` (${plan.energy.energyBasisLabel})` : ''
        }`,
        `Năng lượng mục tiêu áp dụng: ${formatNumber(plan.energy.targetKcal)} kcal/ngày`,
      ]
    : [
        `REE (Mifflin-St Jeor): ${formatNumber(plan.ree.kcal)} kcal/ngày`,
        `TDEE (Duy trì): ${formatNumber(plan.tdee.kcal)} kcal/ngày`,
        `Năng lượng mục tiêu: ${formatNumber(plan.energy.targetKcal)} kcal/ngày (${formatSignedKcal(plan.energy.deltaKcal)})`,
      ];

  const warningLines =
    plan.safety.warnings.length > 0
      ? ['', '--- LƯU Ý & CẢNH BÁO AN TOÀN ---', ...plan.safety.warnings.map((w) => `- ${w}`)]
      : [];

  const sexLabel = profile.biologicalSex === 'male' ? 'Nam' : 'Nữ';
  const ageHeader =
    profile.age < 19 && profile.ageExtraMonths !== null && profile.ageExtraMonths !== undefined
      ? `${profile.age} tuổi ${profile.ageExtraMonths} tháng (${Math.floor(profile.age) * 12 + profile.ageExtraMonths} tháng)`
      : `${profile.age} tuổi`;

  const bmiLines = plan.bmi.isPediatric
    ? plan.bmi.pediatric?.status === 'evaluated'
      ? [
          `BMI: ${plan.bmi.value} kg/m² — ${plan.bmi.pediatric.categoryLabel} (${plan.bmi.pediatric.zScoreBandLabel}, Z-score: ${plan.bmi.pediatric.zScoreDisplay})`,
          `Phương pháp đánh giá BMI: ${plan.bmi.pediatric.methodLabel} (${plan.bmi.pediatric.ageMonths} tháng, ${sexLabel})`,
          `Hướng dẫn đánh giá: ${plan.bmi.pediatric.referenceSource.assessmentGuideline}`,
          `Bảng tham chiếu: ${plan.bmi.pediatric.referenceSource.referenceTable}`,
          `Tham số tính Z-score: ${plan.bmi.pediatric.referenceSource.calculationDataset}`,
        ]
      : [
          `BMI: ${plan.bmi.value} kg/m² — Chưa đủ dữ liệu tháng tuổi để phân loại BMI theo tuổi và giới tính (không áp dụng ngưỡng người trưởng thành)`,
        ]
    : [`BMI: ${plan.bmi.value} kg/m² (${plan.bmi.asianLabel})`];

  const lines = [
    `=== LYNA NUTRITION ${APP_VERSION_TAG} ===`,
    `Hồ sơ: ${profile.name} (${ageHeader}, ${sexLabel})`,
    `Chỉ số nhân trắc: Cao ${profile.heightCm} cm | Nặng ${profile.weightKg} kg | Mục tiêu cân nặng: ${profile.targetWeightKg} kg`,
    `Mục tiêu áp dụng: ${goalObj?.label ?? plan.energy.effectiveGoal}`,
    '',
    '--- CHỈ SỐ CHÍNH ---',
    ...bmiLines,
    ...energyLines,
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
        `- ${it.food.name}: ${it.grams} g | ${it.kcal} kcal`
    ),
    '',
    '--- PHÂN BỔ THEO BỮA ĂN ---',
    ...meals.meals.map(
      (m) =>
        `- ${m.label} (${m.percentage}%): ${m.targetKcal} kcal (P ${m.targetProteinGrams}g / C ${m.targetCarbGrams}g / L ${m.targetLipidGrams}g)`
    ),
    ...warningLines,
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
  } catch {
    // Fallback below for restricted clipboard contexts
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export function triggerPrintPdf(): void {
  window.print();
}
