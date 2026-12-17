import { MealTypeId } from '../../types/diary';
import { DailyPortionPlan } from '../../types/food';
import {
  MealDistributionResult,
  MealFoodAllocation,
  MealPlanItem,
} from '../../types/meal';
import { MacroTargets } from '../../types/nutrition';
import { SnackMealTypeId } from '../../types/user';
import { formatHouseholdUnit } from './portion';

const CHRONOLOGICAL_MEAL_ORDER: MealTypeId[] = [
  'breakfast',
  'morning_snack',
  'lunch',
  'afternoon_snack',
  'dinner',
  'evening_snack',
];

const ALL_SNACK_OPTIONS: Array<{ id: SnackMealTypeId; label: string }> = [
  { id: 'morning_snack', label: 'Bữa phụ sáng' },
  { id: 'afternoon_snack', label: 'Bữa phụ chiều' },
  { id: 'evening_snack', label: 'Bữa phụ tối' },
];

export const SNACK_MEAL_SLOT_OPTIONS = ALL_SNACK_OPTIONS;

const DEFAULT_SNACK_ORDER_BY_COUNT: Record<number, SnackMealTypeId[]> = {
  3: [],
  4: ['afternoon_snack'],
  5: ['morning_snack', 'afternoon_snack'],
  6: ['morning_snack', 'afternoon_snack', 'evening_snack'],
};

const MEAL_LABEL_BY_ID: Record<MealTypeId, string> = {
  breakfast: 'Bữa sáng',
  morning_snack: 'Bữa phụ sáng',
  lunch: 'Bữa trưa',
  afternoon_snack: 'Bữa phụ chiều',
  dinner: 'Bữa tối',
  evening_snack: 'Bữa phụ tối',
};

/**
 * Resolves the exact list of snack MealTypeIds for a given `mealsPerDay` (3/4/5/6)
 * and optional user preference `preferredSnackMealTypes`.
 */
export function resolvePreferredSnacksForCount(
  mealsPerDay: 3 | 4 | 5 | 6,
  preferredSnackMealTypes?: SnackMealTypeId[] | null
): SnackMealTypeId[] {
  const needed = Math.max(0, Math.min(3, mealsPerDay - 3));
  if (needed === 0) return [];
  const validSet = new Set<SnackMealTypeId>(['morning_snack', 'afternoon_snack', 'evening_snack']);
  const defaults = DEFAULT_SNACK_ORDER_BY_COUNT[mealsPerDay] ?? DEFAULT_SNACK_ORDER_BY_COUNT[4];
  const chosen: SnackMealTypeId[] = [];
  for (const s of preferredSnackMealTypes ?? []) {
    if (validSet.has(s) && !chosen.includes(s)) {
      chosen.push(s);
    }
    if (chosen.length >= needed) break;
  }
  for (const fallback of [...defaults, 'afternoon_snack', 'morning_snack', 'evening_snack'] as SnackMealTypeId[]) {
    if (chosen.length >= needed) break;
    if (!chosen.includes(fallback)) {
      chosen.push(fallback);
    }
  }
  return chosen;
}

/**
 * Resolves chronologically ordered MealTypeIds (`breakfast`, snacks..., `lunch`, ..., `dinner`, ...)
 * respecting user's selected snack time slots.
 */
export function resolveMealTypesForProfile(
  mealsPerDay: 3 | 4 | 5 | 6,
  preferredSnackMealTypes?: SnackMealTypeId[] | null
): MealTypeId[] {
  const chosenSnacks = resolvePreferredSnacksForCount(mealsPerDay, preferredSnackMealTypes);
  const activeSet = new Set<MealTypeId>(['breakfast', 'lunch', 'dinner', ...chosenSnacks]);
  return CHRONOLOGICAL_MEAL_ORDER.filter((mt) => activeSet.has(mt));
}

export function getDefaultMealPercentagesForTypes(mealTypes: MealTypeId[]): number[] {
  const count = mealTypes.length;
  if (count <= 3) {
    return mealTypes.map((mt) => (mt === 'lunch' ? 40 : 30));
  }
  if (count === 4) {
    return mealTypes.map((mt) => {
      if (mt === 'breakfast') return 25;
      if (mt === 'lunch') return 35;
      if (mt === 'dinner') return 25;
      return 15;
    });
  }
  if (count === 5) {
    return mealTypes.map((mt) => {
      if (mt === 'breakfast') return 25;
      if (mt === 'lunch') return 35;
      if (mt === 'dinner') return 20;
      return 10;
    });
  }
  return mealTypes.map((mt) => {
    if (mt === 'breakfast') return 25;
    if (mt === 'morning_snack') return 10;
    if (mt === 'lunch') return 30;
    if (mt === 'afternoon_snack') return 10;
    if (mt === 'dinner') return 20;
    return 5;
  });
}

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
  const clamped = Math.max(5, Math.min(60, Math.round(newValue)));
  const otherIndices = percentages.map((_, idx) => idx).filter((idx) => idx !== changedIndex);
  const next = percentages.map((value) => Math.max(5, Math.min(60, Math.round(value))));
  next[changedIndex] = clamped;
  let difference = 100 - next.reduce((sum, value) => sum + value, 0);
  while (difference !== 0) {
    const direction = Math.sign(difference);
    const candidates = otherIndices.filter((index) => direction > 0 ? next[index] < 60 : next[index] > 5);
    if (candidates.length === 0) break;
    for (const index of candidates) {
      if (difference === 0) break;
      next[index] += direction;
      difference -= direction;
    }
  }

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

function allocateGramsAcrossMeals(totalGrams: number, percentages: number[]): number[] {
  const safeTotal = Math.max(0, Math.round(totalGrams));
  if (percentages.length === 0 || safeTotal === 0) {
    return percentages.map(() => 0);
  }
  const exact = percentages.map((pct) => (safeTotal * pct) / 100);
  const floors = exact.map((v) => Math.floor(v));
  let remainder = safeTotal - floors.reduce((s, v) => s + v, 0);

  const ranked = exact
    .map((v, idx) => ({ idx, frac: v - floors[idx], pct: percentages[idx] }))
    .sort((a, b) => b.frac - a.frac || b.pct - a.pct);

  let cursor = 0;
  while (remainder > 0 && ranked.length > 0) {
    floors[ranked[cursor % ranked.length].idx] += 1;
    remainder -= 1;
    cursor += 1;
  }
  return floors;
}

export function calculateMealDistribution(params: {
  mealsPerDay: 3 | 4 | 5 | 6;
  preferredSnackMealTypes?: SnackMealTypeId[] | null;
  customPercentages?: number[] | null;
  macros: MacroTargets;
  dailyTargetKcal: number;
  dailyPortions: DailyPortionPlan;
}): MealDistributionResult {
  const {
    mealsPerDay,
    preferredSnackMealTypes,
    customPercentages,
    macros,
    dailyTargetKcal,
    dailyPortions,
  } = params;
  const resolvedTypes = resolveMealTypesForProfile(mealsPerDay, preferredSnackMealTypes);
  const defaultPctsForTypes = getDefaultMealPercentagesForTypes(resolvedTypes);
  const slots =
    resolvedTypes.length > 0
      ? resolvedTypes.map((id, idx) => ({
          id,
          label: MEAL_LABEL_BY_ID[id],
          defaultPct: defaultPctsForTypes[idx] ?? 25,
        }))
      : MEAL_SLOTS_BY_COUNT[mealsPerDay] ?? MEAL_SLOTS_BY_COUNT[4];

  let percentages =
    customPercentages &&
    customPercentages.length === slots.length &&
    customPercentages.every((value) => Number.isInteger(value) && value >= 5 && value <= 60) &&
    Math.abs(customPercentages.reduce((a, b) => a + b, 0) - 100) <= 0.5
      ? [...customPercentages]
      : slots.map((s) => s.defaultPct);

  // Normalize to exact 100
  const pctSum = percentages.reduce((a, b) => a + b, 0);
  if (pctSum !== 100 && percentages.length > 0) {
    percentages[percentages.length - 1] += 100 - pctSum;
  }

  // Filter edible portions with > 0g (exclude pure water and 0g unused items from calorie meal splits)
  const ediblePortions = dailyPortions.items.filter(
    (it) => it.food.group !== 'beverages' && it.grams > 0
  );

  // Pre-allocate each edible food across meals via largest-remainder so sum(meal grams) === daily portion grams EXACTLY
  const gramsMatrix: number[][] = ediblePortions.map((portion) =>
    allocateGramsAcrossMeals(portion.grams, percentages)
  );

  const meals: MealPlanItem[] = slots.map((slot, index) => {
    const pct = percentages[index];
    const ratio = pct / 100;
    const foods: MealFoodAllocation[] = [];
    ediblePortions.forEach((portion, pIdx) => {
      const grams = gramsMatrix[pIdx][index];
      if (grams > 0) {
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

  const totalKcalBeforeReconcile = meals.reduce((s, m) => s + m.targetKcal, 0);
  if (meals.length > 0) {
    let maxIdx = 0;
    for (let i = 1; i < meals.length; i++) {
      if (meals[i].targetKcal > meals[maxIdx].targetKcal) maxIdx = i;
    }

    const diffKcal = dailyTargetKcal - totalKcalBeforeReconcile;
    if (Math.abs(diffKcal) <= meals.length) {
      meals[maxIdx].targetKcal = Math.max(0, meals[maxIdx].targetKcal + diffKcal);
    }

    const diffP =
      Math.round((macros.proteinGrams - meals.reduce((s, m) => s + m.targetProteinGrams, 0)) * 10) /
      10;
    if (Math.abs(diffP) <= 1) {
      meals[maxIdx].targetProteinGrams =
        Math.round(Math.max(0, meals[maxIdx].targetProteinGrams + diffP) * 10) / 10;
    }

    const diffC =
      Math.round((macros.carbGrams - meals.reduce((s, m) => s + m.targetCarbGrams, 0)) * 10) / 10;
    if (Math.abs(diffC) <= 1) {
      meals[maxIdx].targetCarbGrams =
        Math.round(Math.max(0, meals[maxIdx].targetCarbGrams + diffC) * 10) / 10;
    }

    const diffF =
      Math.round((macros.lipidGrams - meals.reduce((s, m) => s + m.targetLipidGrams, 0)) * 10) / 10;
    if (Math.abs(diffF) <= 1) {
      meals[maxIdx].targetLipidGrams =
        Math.round(Math.max(0, meals[maxIdx].targetLipidGrams + diffF) * 10) / 10;
    }
  }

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
