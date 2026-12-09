import { getCategoryLabelV2 } from '../../data/foodCategoriesV2';
import { FoodRecommendation } from '../../types/diary';
import { Food } from '../../types/food';
import { NutritionGoalId } from '../../types/user';
import { calculateNutrientsForWeight } from './portionMath';
import { matchesDietaryAndAllergyConstraints } from './dietaryFilter';
import { RECOMMENDATION_CONFIG } from './recommendationConfig';

export interface RecommendationInput {
  foods: Food[];
  targetKcal: number;
  targetProteinG: number;
  targetCarbG: number;
  targetFatG: number;
  consumedKcal: number;
  consumedProteinG: number;
  consumedCarbG: number;
  consumedFatG: number;
  remainingMealsCount: number;
  goal: NutritionGoalId;
  favoriteFoodIds?: string[];
  excludedFoodIds?: string[];
  dietaryPreferences?: string[];
  hasIncompleteMacros?: boolean;
  incompleteMacroKcal?: number;
}

export interface RecommendationOutput {
  recommendations: FoodRecommendation[];
  remaining: {
    kcal: number;
    proteinG: number;
    carbG: number;
    fatG: number;
  };
  hasIncompleteMacros: boolean;
  incompleteMacroKcal: number;
  limitNotice: string | null;
}

function getMaxRealisticGrams(food: Food): number {
  if (food.category === 'beverages') return RECOMMENDATION_CONFIG.portionBounds.maxGramsBeverage;
  if (food.category === 'legumes_nuts' && food.nutrientsPer100g.energyKcal > 400) {
    return RECOMMENDATION_CONFIG.portionBounds.maxGramsNuts;
  }
  if (food.category === 'fats_oils') return RECOMMENDATION_CONFIG.portionBounds.maxGramsOil;
  return RECOMMENDATION_CONFIG.portionBounds.maxGramsGeneral;
}

function roundToTen(val: number): number {
  return Math.max(10, Math.round(val / 10) * 10);
}

export function generateFoodRecommendations(
  input: RecommendationInput
): RecommendationOutput {
  const {
    foods,
    targetKcal,
    targetProteinG,
    targetCarbG,
    targetFatG,
    consumedKcal,
    consumedProteinG,
    consumedCarbG,
    consumedFatG,
    remainingMealsCount,
    goal,
    favoriteFoodIds = [],
    excludedFoodIds = [],
    dietaryPreferences = [],
    hasIncompleteMacros = false,
    incompleteMacroKcal = 0,
  } = input;

  const remKcal = targetKcal - consumedKcal;
  const remP = targetProteinG - consumedProteinG;
  const remC = targetCarbG - consumedCarbG;
  const remF = targetFatG - consumedFatG;

  const remaining = {
    kcal: Math.round(remKcal),
    proteinG: Math.round(remP * 10) / 10,
    carbG: Math.round(remC * 10) / 10,
    fatG: Math.round(remF * 10) / 10,
  };

  // Nếu đã đạt hoặc vượt mục tiêu năng lượng đáng kể
  if (remKcal < RECOMMENDATION_CONFIG.tightCalorieThresholdKcal) {
    return {
      recommendations: [],
      remaining,
      hasIncompleteMacros,
      incompleteMacroKcal,
      limitNotice:
        remKcal <= 0
          ? 'Năng lượng ghi nhận hôm nay đã đạt hoặc vượt mục tiêu. Không cần bổ sung thêm khẩu phần năng lượng lớn; bạn có thể điều chỉnh cân đối ở thực đơn ngày tiếp theo.'
          : `Năng lượng còn lại rất ít (${Math.round(remKcal)} kcal). Bạn có thể chọn nước lọc, trà không đường hoặc rau xanh nhẹ nếu cần, thay vì ép ăn thêm.`,
    };
  }

  const isLipidOver = remF <= 2;
  const proteinGapRatio = targetProteinG > 0 ? remP / targetProteinG : 0;
  const carbGapRatio = targetCarbG > 0 ? remC / targetCarbG : 0;

  // Xác định trọng tâm còn thiếu
  const priorityMacro: 'protein' | 'carb' | 'balanced' =
    proteinGapRatio >= 0.2 && proteinGapRatio >= carbGapRatio
      ? 'protein'
      : carbGapRatio >= 0.25
      ? 'carb'
      : 'balanced';

  const mealDivisor = Math.max(1, remainingMealsCount);
  const perMealKcalBudget = Math.min(remKcal, Math.max(120, remKcal / mealDivisor));

  const candidates: Array<{
    food: Food;
    weightG: number;
    nutrients: ReturnType<typeof calculateNutrientsForWeight>;
    score: number;
    reason: string;
    coveragePct: number;
  }> = [];

  for (const food of foods) {
    if (
      !matchesDietaryAndAllergyConstraints(food, {
        excludedFoodIds,
        dietaryPreferences,
      })
    ) {
      continue;
    }
    if (food.category === 'seasonings' || food.category === 'fats_oils') continue;
    if (food.nutrientsPer100g.energyKcal <= 5) continue;
    // Ưu tiên thực phẩm chín hoặc ăn liền để người dùng thêm trực tiếp vào bữa ăn
    if (food.preparationState === 'raw' && food.category !== 'fruits' && food.category !== 'vegetables') {
      continue;
    }

    const p100 = food.nutrientsPer100g.proteinG ?? 0;
    const c100 = food.nutrientsPer100g.carbohydrateG ?? 0;
    const f100 = food.nutrientsPer100g.fatG ?? 0;
    const kcal100 = food.nutrientsPer100g.energyKcal;

    // Nếu lipid đã vượt mục tiêu, loại các món quá nhiều béo (>12g fat / 100g)
    if (isLipidOver && f100 > 12) continue;

    // Tính khẩu phần hợp lý theo mục tiêu còn thiếu
    let desiredGrams = (perMealKcalBudget / kcal100) * 100;
    if (priorityMacro === 'protein' && p100 >= 12) {
      const targetPForPortion = Math.min(remP, 35);
      desiredGrams = Math.min(desiredGrams, (targetPForPortion / p100) * 100);
    } else if (priorityMacro === 'carb' && c100 >= 15) {
      const targetCForPortion = Math.min(remC, 55);
      desiredGrams = Math.min(desiredGrams, (targetCForPortion / c100) * 100);
    }

    const maxG = getMaxRealisticGrams(food);
    const weightG = Math.min(
      maxG,
      Math.max(RECOMMENDATION_CONFIG.portionBounds.minGrams, roundToTen(desiredGrams))
    );

    const nutrients = calculateNutrientsForWeight(food.nutrientsPer100g, weightG);
    // Không đề xuất món có calo vượt quá ngân sách còn lại quá nhiều
    if (nutrients.energyKcal > remKcal + 40) continue;

    const pGain = nutrients.proteinG ?? 0;
    const cGain = nutrients.carbohydrateG ?? 0;
    const fGain = nutrients.fatG ?? 0;

    let score = 0;
    const w = RECOMMENDATION_CONFIG.weights;

    if (remP > 0) {
      score += Math.min(1, pGain / remP) * 100 * w.proteinMatch;
    }
    if (remC > 0) {
      score += Math.min(1, cGain / remC) * 100 * w.carbMatch;
    }
    if (remF > 0) {
      score += Math.min(1, fGain / remF) * 100 * w.fatMatch;
    }

    // Calorie fit
    const kcalFit = 1 - Math.abs(nutrients.energyKcal - perMealKcalBudget) / Math.max(perMealKcalBudget, 200);
    score += Math.max(0, kcalFit) * 100 * w.calorieFit;

    if (favoriteFoodIds.includes(food.id)) {
      score += w.favoriteBonus;
    }
    if (isLipidOver && fGain > 5) {
      score -= w.overFatPenalty;
    }
    if (goal === 'gain_muscle' || goal === 'lose_fat') {
      if (p100 >= 15 && f100 <= 8) score += 10;
    }

    const coveragePct =
      remKcal > 0 ? Math.min(100, Math.round((nutrients.energyKcal / remKcal) * 100)) : 0;

    const approxNote = hasIncompleteMacros
      ? ' (chỉ tính trên phần Macro đã biết, chưa gồm món thiếu Macro)'
      : '';

    let reason = `Bổ sung ${nutrients.energyKcal} kcal cân đối cho phần năng lượng còn lại`;
    if (priorityMacro === 'protein' && pGain >= 12) {
      reason = isLipidOver
        ? `Giàu đạm (${pGain} g Protein), ít béo (${fGain} g Lipid) giúp bù đạm mà không tăng mỡ thừa${approxNote}`
        : hasIncompleteMacros
        ? `Bổ sung ${pGain} g Protein (đối chiếu theo phần dữ liệu Macro đã biết, còn tối đa ~${remaining.proteinG} g)`
        : `Bổ sung ${pGain} g Protein cho lượng đạm còn thiếu (${remaining.proteinG} g)`;
    } else if (priorityMacro === 'carb' && cGain >= 15) {
      reason = `Cung cấp ${cGain} g Carbohydrate giúp nạp đủ năng lượng còn thiếu${approxNote}`;
    }

    candidates.push({
      food,
      weightG,
      nutrients,
      score,
      reason,
      coveragePct,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates.slice(0, RECOMMENDATION_CONFIG.maxResults);

  if (top.length === 0) {
    return {
      recommendations: [],
      remaining,
      hasIncompleteMacros,
      incompleteMacroKcal,
      limitNotice:
        'Chưa tìm thấy món ăn phù hợp với ràng buộc năng lượng và Macro còn lại hôm nay. Bạn có thể linh hoạt điều chỉnh thực đơn vào ngày tiếp theo.',
    };
  }

  const recommendations: FoodRecommendation[] = top.map((c, idx) => {
    const matchedPortion = c.food.portions[0];
    const portionLabel = matchedPortion
      ? `~${Math.round((c.weightG / matchedPortion.weightG) * 10) / 10} × ${matchedPortion.label}`
      : null;

    const alternatives = candidates
      .filter((other, oIdx) => oIdx !== idx && other.food.category === c.food.category)
      .slice(0, 2)
      .map((alt) => ({
        foodId: alt.food.id,
        foodName: alt.food.name,
        suggestedWeightG: alt.weightG,
        nutrients: alt.nutrients,
      }));

    return {
      foodId: c.food.id,
      foodName: c.food.name,
      categoryLabel: getCategoryLabelV2(c.food.category),
      preparationState: c.food.preparationState,
      suggestedWeightG: c.weightG,
      suggestedPortionLabel: portionLabel,
      nutrients: c.nutrients,
      reason: c.reason,
      coveragePercent: c.coveragePct,
      score: Math.round(c.score * 10) / 10,
      alternatives,
    };
  });

  return {
    recommendations,
    remaining,
    hasIncompleteMacros,
    incompleteMacroKcal,
    limitNotice: null,
  };
}
