import { DailyPortionPlan } from '../../types/food';
import {
  MealDistributionResult,
  MealFoodAllocation,
  MealPlanItem,
} from '../../types/meal';
import { MacroTargets } from '../../types/nutrition';
import { formatHouseholdUnit } from './portion';

const MEAL_SLOTS_BY_COUNT: Record<number, Array<{ id: string; label: string; defaultPct: number }>> = {
  3: [
    { id: 'breakfast', label: 'Bữa sáng', defaultPct: 30 },
    { id: 'lunch', label: 'Bữa trưa', defaultPct: 40 },
    { id: 'dinner', label: 'Bữa tối', defaultPct: 30 },
  ],
  4: [
    { id: 'breakfast', label: 'Bữa sáng', defaultPct: 25 },
    { id: 'lunch', label: 'Bữa trưa', defaultPct: 35 },
    { id: 'afternoon_snack', label: 'Bữa phụ chiều', defaultPct: 15 },
    { id: 'dinner', label: 'Bữa tối', defaultPct: 25 },
  ],
  5: [
    { id: 'breakfast', label: 'Bữa sáng', defaultPct: 25 },
    { id: 'morning_snack', label: 'Bữa phụ sáng', defaultPct: 10 },
    { id: 'lunch', label: 'Bữa trưa', defaultPct: 35 },
    { id: 'afternoon_snack', label: 'Bữa phụ chiều', defaultPct: 10 },
    { id: 'dinner', label: 'Bữa tối', defaultPct: 20 },
  ],
  6: [
    { id: 'breakfast', label: 'Bữa sáng', defaultPct: 25 },
    { id: 'morning_snack', label: 'Bữa phụ sáng', defaultPct: 10 },
    { id: 'lunch', label: 'Bữa trưa', defaultPct: 30 },
    { id: 'afternoon_snack', label: 'Bữa phụ chiều', defaultPct: 10 },
    { id: 'dinner', label: 'Bữa tối', defaultPct: 20 },
    { id: 'evening_snack', label: 'Bữa phụ tối', defaultPct: 5 },
  ],
};

export function getDefaultMealPercentages(mealsPerDay: number): number[] {
  const slots = MEAL_SLOTS_BY_COUNT[mealsPerDay] ?? MEAL_SLOTS_BY_COUNT[4];
  return slots.map((s) => s.defaultPct);
}

export function rebalanceMealPercentages(
  percentages: number[],
  changedIndex: number,
  newValue: number
): number[] {
  const clamped = Math.max(5, Math.min(70, Math.round(newValue)));
  const remaining = 100 - clamped;
  const otherIndices = percentages.map((_, idx) => idx).filter((idx) => idx !== changedIndex);
  const prevOtherSum = otherIndices.reduce((s, idx) => s + percentages[idx], 0);

  const next = [...percentages];
  next[changedIndex] = clamped;

  let allocated = 0;
  otherIndices.forEach((idx, pos) => {
    if (pos === otherIndices.length - 1) {
      next[idx] = Math.max(0, remaining - allocated);
    } else {
      const share =
        prevOtherSum > 0
          ? Math.round((percentages[idx] / prevOtherSum) * remaining)
          : Math.round(remaining / otherIndices.length);
      next[idx] = Math.max(0, share);
      allocated += next[idx];
    }
  });

  return next;
}

function buildSuggestedDishes(mealId: string, foodNames: string[]): string[] {
  const hasEgg = foodNames.some((n) => n.toLowerCase().includes('trứng'));
  const hasChicken = foodNames.some((n) => n.toLowerCase().includes('ức gà'));
  const hasRice = foodNames.some((n) => n.toLowerCase().includes('cơm'));
  const hasYogurt = foodNames.some((n) => n.toLowerCase().includes('sữa'));
  const hasFruit = foodNames.some(
    (n) =>
      n.toLowerCase().includes('chuối') ||
      n.toLowerCase().includes('ổi') ||
      n.toLowerCase().includes('táo') ||
      n.toLowerCase().includes('cam')
  );

  if (mealId === 'breakfast') {
    return [
      hasEgg ? 'Trứng ốp la / luộc ăn kèm tinh bột & rau củ' : 'Bữa sáng cân đối tinh bột – đạm',
      hasFruit ? 'Tráng miệng trái cây tươi' : 'Bổ sung 1 ly nước lọc sau thức dậy',
    ];
  }
  if (mealId === 'lunch') {
    return [
      hasRice && hasChicken
        ? 'Cơm cùng ức gà áp chảo / luộc, rau xanh luộc'
        : 'Bữa trưa đủ 4 nhóm: tinh bột, đạm, rau xanh, chất béo tốt',
      'Canh rau hoặc rau luộc thanh đạm',
    ];
  }
  if (mealId === 'dinner') {
    return [
      'Bữa tối nhẹ nhàng, ưu tiên đạm nạc và nhiều rau xanh',
      'Hạn chế dầu mỡ chiên rán sát giờ ngủ',
    ];
  }
  return [
    hasYogurt ? 'Sữa chua kết hợp trái cây hoặc hạt' : 'Bữa phụ nhẹ giàu đạm và chất xơ',
  ];
}

export function calculateMealDistribution(params: {
  mealsPerDay: 3 | 4 | 5 | 6;
  customPercentages?: number[] | null;
  macros: MacroTargets;
  dailyTargetKcal: number;
  dailyPortions: DailyPortionPlan;
}): MealDistributionResult {
  const { mealsPerDay, customPercentages, macros, dailyTargetKcal, dailyPortions } = params;
  const slots = MEAL_SLOTS_BY_COUNT[mealsPerDay] ?? MEAL_SLOTS_BY_COUNT[4];

  let percentages =
    customPercentages &&
    customPercentages.length === slots.length &&
    Math.abs(customPercentages.reduce((a, b) => a + b, 0) - 100) <= 0.5
      ? [...customPercentages]
      : slots.map((s) => s.defaultPct);

  // Normalize to exact 100
  const pctSum = percentages.reduce((a, b) => a + b, 0);
  if (pctSum !== 100 && percentages.length > 0) {
    percentages[percentages.length - 1] += 100 - pctSum;
  }

  // Filter edible portions (exclude pure water from calorie meal splits, keep for beverages)
  const ediblePortions = dailyPortions.items.filter((it) => it.food.group !== 'beverages');

  const meals: MealPlanItem[] = slots.map((slot, index) => {
    const pct = percentages[index];
    const ratio = pct / 100;
    const isSnack = slot.id.includes('snack');

    // Allocate foods proportionally; snacks prioritize dairy, fruits, legumes_nuts
    const foods: MealFoodAllocation[] = [];
    ediblePortions.forEach((portion) => {
      let mealWeightRatio = ratio;
      if (slots.length >= 4) {
        const isMainGroup =
          portion.food.group === 'grains' ||
          portion.food.group === 'protein_meat' ||
          portion.food.group === 'vegetables' ||
          portion.food.group === 'fats_oils';

        const mainMealsPctSum = slots
          .map((s, i) => (!s.id.includes('snack') ? percentages[i] : 0))
          .reduce((a, b) => a + b, 0);
        const snackMealsPctSum = 100 - mainMealsPctSum;

        if (isMainGroup && mainMealsPctSum > 0) {
          mealWeightRatio = isSnack ? 0 : pct / mainMealsPctSum;
        } else if (!isMainGroup && snackMealsPctSum > 0 && (portion.food.group === 'dairy' || portion.food.group === 'fruits')) {
          mealWeightRatio = isSnack ? pct / snackMealsPctSum : 0;
        }
      }

      const grams = Math.round(portion.grams * mealWeightRatio);
      if (grams >= 5) {
        const factor = grams / 100;
        foods.push({
          foodName: portion.food.name,
          foodId: portion.food.id,
          grams,
          householdUnitText: formatHouseholdUnit(portion.food, grams),
          kcal: Math.round(portion.food.kcalPer100g * factor),
          proteinGrams: Math.round(portion.food.proteinPer100g * factor * 10) / 10,
          carbGrams: Math.round(portion.food.carbPer100g * factor * 10) / 10,
          lipidGrams: Math.round(portion.food.lipidPer100g * factor * 10) / 10,
        });
      }
    });

    const actualKcal = foods.reduce((s, f) => s + f.kcal, 0);
    const actualProteinGrams = Math.round(foods.reduce((s, f) => s + f.proteinGrams, 0) * 10) / 10;
    const actualCarbGrams = Math.round(foods.reduce((s, f) => s + f.carbGrams, 0) * 10) / 10;
    const actualLipidGrams = Math.round(foods.reduce((s, f) => s + f.lipidGrams, 0) * 10) / 10;

    return {
      id: slot.id,
      label: slot.label,
      percentage: pct,
      targetKcal: Math.round(dailyTargetKcal * ratio),
      targetProteinGrams: Math.round(macros.proteinGrams * ratio * 10) / 10,
      targetCarbGrams: Math.round(macros.carbGrams * ratio * 10) / 10,
      targetLipidGrams: Math.round(macros.lipidGrams * ratio * 10) / 10,
      actualKcal,
      actualProteinGrams,
      actualCarbGrams,
      actualLipidGrams,
      suggestedDishes: buildSuggestedDishes(
        slot.id,
        foods.map((f) => f.foodName)
      ),
      foods,
    };
  });

  const totalKcal = meals.reduce((s, m) => s + m.targetKcal, 0);
  const totalProteinGrams = Math.round(meals.reduce((s, m) => s + m.targetProteinGrams, 0) * 10) / 10;
  const totalCarbGrams = Math.round(meals.reduce((s, m) => s + m.targetCarbGrams, 0) * 10) / 10;
  const totalLipidGrams = Math.round(meals.reduce((s, m) => s + m.targetLipidGrams, 0) * 10) / 10;

  return {
    meals,
    totalPercentage: percentages.reduce((a, b) => a + b, 0),
    totalKcal,
    totalProteinGrams,
    totalCarbGrams,
    totalLipidGrams,
    dailyTargetKcal,
    kcalToleranceDiff: totalKcal - dailyTargetKcal,
    portionSourceItems: dailyPortions.items,
  };
}
