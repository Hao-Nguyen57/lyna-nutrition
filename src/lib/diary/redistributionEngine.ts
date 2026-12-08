import { getCategoryLabelV2 } from '../../data/foodCategoriesV2';
import {
  DailyDiary,
  ExcessNutrientSummary,
  Meal,
  MealRedistribution,
  MealRedistributionRecommendation,
  MealTargetSnapshot,
  MealTypeId,
  RedistributionMode,
  RemainingNutrientSummary,
  UnallocatedNutrientSummary,
} from '../../types/diary';
import { Food } from '../../types/food';
import { NutritionGoalId } from '../../types/user';
import { calculateNutrientsForWeight, sumNutrients } from './portionMath';

export const MAIN_MEAL_TYPES: MealTypeId[] = ['breakfast', 'lunch', 'dinner'];
export const SNACK_MEAL_TYPES: MealTypeId[] = [
  'morning_snack',
  'afternoon_snack',
  'evening_snack',
];

export function isMainMealType(mealType: MealTypeId): boolean {
  return MAIN_MEAL_TYPES.includes(mealType);
}

const SNACK_FRIENDLY_CATEGORIES = new Set([
  'dairy',
  'fruits',
  'eggs',
  'legumes_nuts',
  'beverages',
]);

const SNACK_FRIENDLY_FOOD_IDS = new Set([
  'sua-chua-khong-duong',
  'sua-chua-hy-lap',
  'sua-tuoi-khong-duong',
  'sua-tuoi-it-beo',
  'trung-ga-luoc',
  'long-trang-trung-chin',
  'chuoi-tieu',
  'tao-tay',
  'oi-xanh',
  'cam-sanh',
  'thanh-long',
  'du-du-chin',
  'buoi-ngot',
  'khoai-lang-luoc',
  'yen-mach',
  'hat-dieu-rang',
  'hanh-nhan-rang',
  'lac-rang',
  'sua-dau-nanh-khong-duong',
  'banh-mi-nguyen-cam',
  'qua-bo-tuoi',
  'whey-protein-powder',
]);

const MEAT_CATEGORIES = new Set(['meat_poultry', 'fish_seafood']);

export interface RedistributionOptions {
  foods: Food[];
  mode?: RedistributionMode;
  customPercentages?: Record<string, number> | null;
  favoriteFoodIds?: string[];
  excludedFoodIds?: string[];
  dietaryPreferences?: string[];
}

function r1(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(Math.max(0, val) * 10) / 10;
}

function r0(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(Math.max(0, val));
}

function roundToTen(val: number): number {
  return Math.max(10, Math.round(val / 10) * 10);
}

export function normalizeCustomPercentages(
  eligibleMealTypes: MealTypeId[],
  rawMap?: Record<string, number> | null
): Record<string, number> {
  const result: Record<string, number> = {};
  if (eligibleMealTypes.length === 0) return result;

  if (!rawMap) {
    const base = Math.floor(100 / eligibleMealTypes.length);
    let rem = 100 - base * eligibleMealTypes.length;
    for (const mt of eligibleMealTypes) {
      result[mt] = base + (rem > 0 ? 1 : 0);
      if (rem > 0) rem--;
    }
    return result;
  }

  const positiveSum = eligibleMealTypes.reduce(
    (s, mt) => s + Math.max(0, Number(rawMap[mt] ?? 0)),
    0
  );

  if (positiveSum <= 0) {
    return normalizeCustomPercentages(eligibleMealTypes, null);
  }

  let allocated = 0;
  eligibleMealTypes.forEach((mt, idx) => {
    if (idx === eligibleMealTypes.length - 1) {
      result[mt] = Math.max(0, 100 - allocated);
    } else {
      const share = Math.round((Math.max(0, Number(rawMap[mt] ?? 0)) / positiveSum) * 100);
      result[mt] = Math.max(0, Math.min(100 - allocated, share));
      allocated += result[mt];
    }
  });
  return result;
}

export function rebalanceCustomRedistributionPercentages(
  eligibleMealTypes: MealTypeId[],
  currentMap: Record<string, number>,
  changedMealType: MealTypeId,
  newValue: number
): Record<string, number> {
  if (eligibleMealTypes.length === 0) return {};
  if (eligibleMealTypes.length === 1) {
    return { [eligibleMealTypes[0]]: 100 };
  }

  const clamped = Math.max(0, Math.min(100, Math.round(newValue)));
  const remaining = 100 - clamped;
  const others = eligibleMealTypes.filter((mt) => mt !== changedMealType);
  const prevOtherSum = others.reduce((s, mt) => s + Math.max(0, currentMap[mt] ?? 0), 0);

  const next: Record<string, number> = { [changedMealType]: clamped };
  let allocated = 0;

  others.forEach((mt, idx) => {
    if (idx === others.length - 1) {
      next[mt] = Math.max(0, remaining - allocated);
    } else {
      const share =
        prevOtherSum > 0
          ? Math.round(((currentMap[mt] ?? 0) / prevOtherSum) * remaining)
          : Math.round(remaining / others.length);
      next[mt] = Math.max(0, Math.min(remaining - allocated, share));
      allocated += next[mt];
    }
  });

  return next;
}

function getMealRealisticCaps(
  meal: Meal,
  dailyTarget: DailyDiary['nutritionTargetSnapshot']
) {
  const isGain =
    dailyTarget.goalType === 'gain_weight' || dailyTarget.goalType === 'gain_muscle';
  const main = isMainMealType(meal.mealType);

  if (main) {
    const maxKcal = Math.min(
      Math.max(Math.ceil(dailyTarget.targetEnergy * 0.5), 950),
      isGain ? 1400 : 1250
    );
    const maxProteinG = Math.max(55, Math.ceil(dailyTarget.proteinTarget * 0.55));
    const maxCarbG = Math.max(130, Math.ceil(dailyTarget.carbohydrateTarget * 0.55));
    const maxFatG = Math.max(36, Math.ceil(dailyTarget.fatTarget * 0.55));
    return { maxKcal, maxProteinG, maxCarbG, maxFatG };
  }

  const maxKcal = Math.min(
    Math.max(Math.ceil(dailyTarget.targetEnergy * 0.24), 380),
    isGain ? 600 : 520
  );
  const maxProteinG = Math.max(28, Math.ceil(dailyTarget.proteinTarget * 0.28));
  const maxCarbG = Math.max(60, Math.ceil(dailyTarget.carbohydrateTarget * 0.28));
  const maxFatG = Math.max(18, Math.ceil(dailyTarget.fatTarget * 0.28));
  return { maxKcal, maxProteinG, maxCarbG, maxFatG };
}

/**
 * Water-filling capped allocator: distributes a non-negative `totalAmount` across
 * `slots` weighted by `weights`, respecting each slot's realistic `headroom`.
 * Returns exact per-slot allocations and any leftover `unallocated` amount.
 */
function allocateWithCaps(
  totalAmount: number,
  slots: Array<{ key: MealTypeId; weight: number; headroom: number }>
): { allocated: Record<string, number>; unallocated: number } {
  const allocated: Record<string, number> = {};
  slots.forEach((s) => {
    allocated[s.key] = 0;
  });

  let remaining = Math.max(0, totalAmount);
  let active = slots.filter((s) => s.headroom > 0.01 && s.weight > 0);

  for (let iter = 0; iter < slots.length + 2 && remaining > 0.05 && active.length > 0; iter++) {
    const weightSum = active.reduce((s, a) => s + a.weight, 0);
    if (weightSum <= 0) break;

    let distributedThisRound = 0;
    const nextActive: typeof active = [];

    for (const slot of active) {
      const desired = (slot.weight / weightSum) * remaining;
      const room = Math.max(0, slot.headroom - allocated[slot.key]);
      const grant = Math.min(desired, room);
      allocated[slot.key] += grant;
      distributedThisRound += grant;

      if (room - grant > 0.05) {
        nextActive.push(slot);
      }
    }

    remaining = Math.max(0, remaining - distributedThisRound);
    active = nextActive;
    if (distributedThisRound < 0.01) break;
  }

  return { allocated, unallocated: Math.max(0, remaining) };
}

function matchesDietaryPreferences(food: Food, dietaryPreferences: string[]): boolean {
  if (dietaryPreferences.length === 0) return true;
  const prefs = new Set(dietaryPreferences.map((p) => p.toLowerCase()));
  if (prefs.has('vegetarian') || prefs.has('chay')) {
    if (MEAT_CATEGORIES.has(food.category)) return false;
    if (
      food.category === 'vietnamese_dishes' &&
      !food.id.includes('rau-muong') &&
      !food.id.includes('dau')
    ) {
      return false;
    }
  }
  if (prefs.has('dairy_free') || prefs.has('khong_sua')) {
    if (food.category === 'dairy') return false;
  }
  return true;
}

function recommendFoodsForMeal(params: {
  meal: Meal;
  neededKcal: number;
  neededP: number;
  neededC: number;
  neededF: number;
  dailyLipidExceeded: boolean;
  goal: NutritionGoalId;
  foods: Food[];
  favoriteFoodIds: string[];
  excludedFoodIds: string[];
  dietaryPreferences: string[];
}): MealRedistributionRecommendation[] {
  const {
    meal,
    neededKcal,
    neededP,
    neededC,
    neededF,
    dailyLipidExceeded,
    goal,
    foods,
    favoriteFoodIds,
    excludedFoodIds,
    dietaryPreferences,
  } = params;

  // Case 5: Energy nearly met (< 80 kcal needed) -> do not force extra eating
  if (neededKcal < 80) {
    return [];
  }

  const isSnack = !isMainMealType(meal.mealType);

  const pGap = neededP;
  const cGap = neededC;
  const fGap = neededF;

  const dominantNeed: 'protein' | 'carb' | 'fat' | 'balanced' =
    pGap >= 15 && pGap * 4 >= neededKcal * 0.25
      ? 'protein'
      : cGap >= 25 && cGap * 4 >= neededKcal * 0.45
      ? 'carb'
      : !dailyLipidExceeded && fGap >= 12 && fGap * 9 >= neededKcal * 0.3
      ? 'fat'
      : 'balanced';

  const candidates: Array<{
    food: Food;
    weightG: number;
    nutrients: ReturnType<typeof calculateNutrientsForWeight>;
    score: number;
    reason: string;
    actionHint: string;
    coveragePct: number;
  }> = [];

  for (const food of foods) {
    if (excludedFoodIds.includes(food.id)) continue;
    if (!matchesDietaryPreferences(food, dietaryPreferences)) continue;
    if (food.category === 'seasonings' || food.category === 'fats_oils') continue;
    if (food.nutrientsPer100g.energyKcal <= 10) continue;

    // Only cooked/ready (or raw fruits/veg/oats) for practical meal suggestions
    if (
      food.preparationState === 'raw' &&
      food.category !== 'fruits' &&
      food.category !== 'vegetables' &&
      food.id !== 'yen-mach'
    ) {
      continue;
    }

    if (isSnack) {
      const isSnackSuitable =
        SNACK_FRIENDLY_FOOD_IDS.has(food.id) || SNACK_FRIENDLY_CATEGORIES.has(food.category);
      if (!isSnackSuitable) continue;
    }

    const p100 = food.nutrientsPer100g.proteinG ?? 0;
    const c100 = food.nutrientsPer100g.carbohydrateG ?? 0;
    const f100 = food.nutrientsPer100g.fatG ?? 0;
    const kcal100 = food.nutrientsPer100g.energyKcal;

    // Case 4: Lipid already exceeded -> strictly prefer genuinely low-fat foods
    if (dailyLipidExceeded && f100 > (isSnack ? 5 : 6)) {
      continue;
    }

    // Determine realistic portion size for this meal
    const targetPortionKcal = Math.min(neededKcal, isSnack ? 240 : 420);
    let desiredG = (targetPortionKcal / kcal100) * 100;

    if (dominantNeed === 'protein' && p100 >= 10) {
      desiredG = Math.min(desiredG, (Math.min(neededP, isSnack ? 22 : 35) / p100) * 100);
    } else if (dominantNeed === 'carb' && c100 >= 15) {
      desiredG = Math.min(desiredG, (Math.min(neededC, isSnack ? 35 : 55) / c100) * 100);
    }

    const maxG =
      food.category === 'legumes_nuts' && kcal100 > 400
        ? 30
        : isSnack
        ? 220
        : 280;
    const minG = food.category === 'legumes_nuts' && kcal100 > 400 ? 15 : 40;
    const weightG = Math.min(maxG, Math.max(minG, roundToTen(desiredG)));

    const nutrients = calculateNutrientsForWeight(food.nutrientsPer100g, weightG);
    if (nutrients.energyKcal > neededKcal + 45) continue;
    if (dailyLipidExceeded && (nutrients.fatG ?? 0) > (isSnack ? 6 : 10)) continue;

    const pGain = nutrients.proteinG ?? 0;
    const cGain = nutrients.carbohydrateG ?? 0;
    const fGain = nutrients.fatG ?? 0;
    const fiberGain = nutrients.fiberG ?? 0;

    let score = 0;
    if (neededP > 0) score += Math.min(1, pGain / neededP) * 40;
    if (neededC > 0) score += Math.min(1, cGain / neededC) * 26;
    if (neededF > 0 && !dailyLipidExceeded) score += Math.min(1, fGain / neededF) * 14;

    const kcalFit =
      1 - Math.abs(nutrients.energyKcal - targetPortionKcal) / Math.max(targetPortionKcal, 200);
    score += Math.max(0, kcalFit) * 20;

    if (favoriteFoodIds.includes(food.id)) score += 8;
    if (fiberGain >= 2) score += 4;
    if (dailyLipidExceeded && fGain <= 3) score += 10;
    if ((goal === 'gain_muscle' || goal === 'lose_fat') && p100 >= 14 && f100 <= 8) {
      score += 10;
    }

    let actionHint = isSnack
      ? 'Bữa phụ gọn nhẹ, dễ chuẩn bị'
      : 'Điều chỉnh khẩu phần bữa chính cân đối';
    let reason = `Bổ sung ${nutrients.energyKcal} kcal phù hợp cho ${meal.label.toLowerCase()}`;

    if (dailyLipidExceeded) {
      actionHint = 'Ưu tiên ít chất béo (Lipid ngày đã vượt)';
      reason = `Cung cấp ${pGain}g đạm / ${cGain}g tinh bột với hàm lượng béo thấp (${fGain}g Lipid)`;
    } else if (dominantNeed === 'protein' && pGain >= 10) {
      actionHint = isSnack ? 'Bổ sung đạm nhanh cho bữa phụ' : 'Tăng nguồn đạm (thịt, cá, trứng, đậu)';
      reason = `Bổ sung ${pGain}g Protein giúp tiệm cận mục tiêu đạm còn lại`;
    } else if (dominantNeed === 'carb' && cGain >= 15) {
      actionHint = isSnack
        ? 'Nạp tinh bột lành mạnh & chất xơ'
        : 'Điều chỉnh lượng cơm / tinh bột phức hợp';
      reason = `Cung cấp ${cGain}g Carbohydrate${fiberGain >= 1.5 ? ` kèm ${fiberGain}g chất xơ` : ''}`;
    } else if (dominantNeed === 'fat' && fGain >= 6) {
      actionHint = 'Bổ sung chất béo chất lượng tốt';
      reason = `Bổ sung ${fGain}g Lipid hỗ trợ cân bằng năng lượng`;
    } else if (food.category === 'vegetables') {
      actionHint = 'Bổ sung rau xanh tăng chất xơ';
    } else if (food.category === 'fruits') {
      actionHint = 'Bổ sung trái cây tươi';
    }

    const coveragePct =
      neededKcal > 0 ? Math.min(100, Math.round((nutrients.energyKcal / neededKcal) * 100)) : 0;

    candidates.push({
      food,
      weightG,
      nutrients,
      score,
      reason,
      actionHint,
      coveragePct,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const top = candidates.slice(0, 3);

  return top.map((c, idx) => {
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
      mealType: meal.mealType,
      foodId: c.food.id,
      foodName: c.food.name,
      categoryLabel: getCategoryLabelV2(c.food.category),
      preparationState: c.food.preparationState,
      suggestedWeightG: c.weightG,
      suggestedPortionLabel: portionLabel,
      nutrients: c.nutrients,
      reason: c.reason,
      actionHint: c.actionHint,
      coveragePercent: c.coveragePct,
      score: Math.round(c.score * 10) / 10,
      alternatives,
    };
  });
}

/**
 * Pure, stateless Smart Meal Redistribution calculator.
 * Always recomputes from `dailyNutritionTargetSnapshot`, `meal.originalTarget`, and actual consumed items.
 */
export function computeMealRedistribution(
  diary: DailyDiary,
  options: RedistributionOptions
): MealRedistribution {
  const mode: RedistributionMode = options.mode ?? diary.redistributionMode ?? 'SMART_BALANCE';
  const target = diary.nutritionTargetSnapshot;
  const now = new Date().toISOString();

  // 1. Actual consumed nutrients across ALL meals (including any items inside skipped meals!)
  const allActualItems = diary.meals.flatMap((m) => m.items);
  const aggAll = sumNutrients(allActualItems.map((it) => it.nutrientsSnapshot));
  const actualConsumed = aggAll.totals;

  const hasIncompleteData =
    allActualItems.some((it) => it.incompleteMacros) ||
    (allActualItems.length > 0 &&
      (aggAll.knownCounts.protein < allActualItems.length ||
        aggAll.knownCounts.carbohydrate < allActualItems.length ||
        aggAll.knownCounts.fat < allActualItems.length));

  const consumedKcal = actualConsumed.energyKcal;
  const consumedP = actualConsumed.proteinG ?? 0;
  const consumedC = actualConsumed.carbohydrateG ?? 0;
  const consumedF = actualConsumed.fatG ?? 0;

  const remainingNutrients: RemainingNutrientSummary = {
    energyKcal: r0(Math.max(0, target.targetEnergy - consumedKcal)),
    proteinG: r1(Math.max(0, target.proteinTarget - consumedP)),
    carbohydrateG: r1(Math.max(0, target.carbohydrateTarget - consumedC)),
    fatG: r1(Math.max(0, target.fatTarget - consumedF)),
    fiberG: actualConsumed.fiberG !== null ? r1(Math.max(0, 25 - actualConsumed.fiberG)) : null,
  };

  const excessNutrients: ExcessNutrientSummary = {
    energyKcal: r0(Math.max(0, consumedKcal - target.targetEnergy)),
    proteinG: r1(Math.max(0, consumedP - target.proteinTarget)),
    carbohydrateG: r1(Math.max(0, consumedC - target.carbohydrateTarget)),
    fatG: r1(Math.max(0, consumedF - target.fatTarget)),
  };

  // 2. Partition meals
  const skippedMeals = diary.meals.filter((m) => m.status === 'SKIPPED');
  const eligibleMeals = diary.meals.filter(
    (m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS'
  );

  const originalDistribution: Record<string, MealTargetSnapshot> = {};
  const adjustedDistribution: Record<string, MealTargetSnapshot> = {};

  for (const meal of diary.meals) {
    originalDistribution[meal.mealType] = { ...(meal.originalTarget ?? meal.targetSnapshot) };
  }

  const warnings: string[] = [];
  if (hasIncompleteData) {
    warnings.push(
      'Một số thực phẩm đã ghi nhận thiếu thông tin Macro (null), nên lượng Macro còn lại chỉ phản ánh phần dữ liệu đã biết.'
    );
  }

  // Case 7: No eligible meals left
  if (eligibleMeals.length === 0) {
    for (const meal of diary.meals) {
      if (meal.status === 'SKIPPED') {
        adjustedDistribution[meal.mealType] = {
          targetEnergyKcal: 0,
          proteinTargetG: 0,
          carbohydrateTargetG: 0,
          fatTargetG: 0,
          percentageOfDay: 0,
        };
      } else {
        adjustedDistribution[meal.mealType] = { ...originalDistribution[meal.mealType] };
      }
    }

    if (remainingNutrients.energyKcal > 0) {
      warnings.push(
        'Không còn bữa ăn nào trong ngày để phân bổ tiếp. Hệ thống hiển thị tổng kết ngày, không tự tạo thêm bữa ăn và không cộng dồn calo thiếu sang ngày hôm sau.'
      );
    }

    return {
      id: `redist_${diary.date}`,
      date: diary.date,
      skippedMealIds: skippedMeals.map((m) => m.mealType),
      eligibleMealIds: [],
      redistributionMode: mode,
      customPercentages: null,
      dailyNutritionTargetSnapshot: target,
      actualConsumedSnapshot: actualConsumed,
      remainingNutrients,
      excessNutrients,
      originalDistribution,
      adjustedDistribution,
      unallocatedNutrients: {
        energyKcal: remainingNutrients.energyKcal,
        proteinG: remainingNutrients.proteinG,
        carbohydrateG: remainingNutrients.carbohydrateG,
        fatG: remainingNutrients.fatG,
      },
      recommendedFoods: {},
      warnings,
      isDayEndedNoMealsLeft: true,
      hasIncompleteData,
      createdAt: diary.redistribution?.createdAt ?? now,
      updatedAt: now,
    };
  }

  // 3. Determine weights across eligible meals
  const eligibleTypes = eligibleMeals.map((m) => m.mealType);
  const customPcts =
    mode === 'CUSTOM_DISTRIBUTION'
      ? normalizeCustomPercentages(
          eligibleTypes,
          options.customPercentages ?? diary.customRedistributionPercentages
        )
      : null;

  const weightByMeal: Record<string, number> = {};
  for (const meal of eligibleMeals) {
    const orig = originalDistribution[meal.mealType];
    const baseWeight = Math.max(5, orig.percentageOfDay || 20);

    if (mode === 'CUSTOM_DISTRIBUTION' && customPcts) {
      weightByMeal[meal.mealType] = Math.max(0, customPcts[meal.mealType] ?? 0);
    } else if (mode === 'MAIN_MEAL_PRIORITY') {
      const mainBoost =
        meal.mealType === 'lunch' || meal.mealType === 'dinner'
          ? 2.15
          : meal.mealType === 'breakfast'
          ? 1.85
          : 0.45;
      weightByMeal[meal.mealType] = baseWeight * mainBoost;
    } else {
      // SMART_BALANCE: main meals prioritized gently, snacks balanced naturally
      const mult = isMainMealType(meal.mealType) ? 1.25 : 0.85;
      weightByMeal[meal.mealType] = baseWeight * mult;
    }
  }

  // 4. Compute already-consumed inside each eligible meal & headroom up to realistic caps
  const mealConsumedMap: Record<
    string,
    { kcal: number; p: number; c: number; f: number }
  > = {};

  const kcalSlots: Array<{ key: MealTypeId; weight: number; headroom: number }> = [];
  const pSlots: Array<{ key: MealTypeId; weight: number; headroom: number }> = [];
  const cSlots: Array<{ key: MealTypeId; weight: number; headroom: number }> = [];
  const fSlots: Array<{ key: MealTypeId; weight: number; headroom: number }> = [];

  for (const meal of eligibleMeals) {
    const mAgg = sumNutrients(meal.items.map((it) => it.nutrientsSnapshot)).totals;
    const mKcal = mAgg.energyKcal;
    const mP = mAgg.proteinG ?? 0;
    const mC = mAgg.carbohydrateG ?? 0;
    const mF = mAgg.fatG ?? 0;
    mealConsumedMap[meal.mealType] = { kcal: mKcal, p: mP, c: mC, f: mF };

    const caps = getMealRealisticCaps(meal, target);
    const w = weightByMeal[meal.mealType];

    kcalSlots.push({ key: meal.mealType, weight: w, headroom: Math.max(0, caps.maxKcal - mKcal) });
    pSlots.push({ key: meal.mealType, weight: w, headroom: Math.max(0, caps.maxProteinG - mP) });
    cSlots.push({ key: meal.mealType, weight: w, headroom: Math.max(0, caps.maxCarbG - mC) });
    fSlots.push({ key: meal.mealType, weight: w, headroom: Math.max(0, caps.maxFatG - mF) });
  }

  const kcalAlloc = allocateWithCaps(remainingNutrients.energyKcal, kcalSlots);
  const pAlloc = allocateWithCaps(remainingNutrients.proteinG, pSlots);
  const cAlloc = allocateWithCaps(remainingNutrients.carbohydrateG, cSlots);
  const fAlloc = allocateWithCaps(remainingNutrients.fatG, fSlots);

  const unallocatedNutrients: UnallocatedNutrientSummary = {
    energyKcal: r0(kcalAlloc.unallocated),
    proteinG: r1(pAlloc.unallocated),
    carbohydrateG: r1(cAlloc.unallocated),
    fatG: r1(fAlloc.unallocated),
  };

  // 5. Build adjustedDistribution for every meal
  for (const meal of diary.meals) {
    if (meal.status === 'SKIPPED') {
      adjustedDistribution[meal.mealType] = {
        targetEnergyKcal: 0,
        proteinTargetG: 0,
        carbohydrateTargetG: 0,
        fatTargetG: 0,
        percentageOfDay: 0,
      };
    } else if (meal.status === 'COMPLETED') {
      // Never modify completed meal target!
      adjustedDistribution[meal.mealType] = { ...originalDistribution[meal.mealType] };
    } else {
      const mConsumed = mealConsumedMap[meal.mealType];
      const newKcal = r0(mConsumed.kcal + (kcalAlloc.allocated[meal.mealType] ?? 0));
      const newP = r1(mConsumed.p + (pAlloc.allocated[meal.mealType] ?? 0));
      const newC = r1(mConsumed.c + (cAlloc.allocated[meal.mealType] ?? 0));
      const newF = r1(mConsumed.f + (fAlloc.allocated[meal.mealType] ?? 0));
      const pct =
        target.targetEnergy > 0
          ? Math.round((newKcal / target.targetEnergy) * 1000) / 10
          : 0;

      adjustedDistribution[meal.mealType] = {
        targetEnergyKcal: newKcal,
        proteinTargetG: newP,
        carbohydrateTargetG: newC,
        fatTargetG: newF,
        percentageOfDay: pct,
      };
    }
  }

  // Reconcile minor integer/decimal rounding diffs across eligible meals when fully allocated
  if (eligibleMeals.length > 0) {
    const largestEligible = eligibleMeals.reduce((best, cur) =>
      (adjustedDistribution[cur.mealType]?.targetEnergyKcal ?? 0) >
      (adjustedDistribution[best.mealType]?.targetEnergyKcal ?? 0)
        ? cur
        : best
    );

    if (unallocatedNutrients.energyKcal === 0) {
      const allocatedSumKcal = eligibleMeals.reduce(
        (s, m) =>
          s +
          (adjustedDistribution[m.mealType].targetEnergyKcal - mealConsumedMap[m.mealType].kcal),
        0
      );
      const diffKcal = remainingNutrients.energyKcal - allocatedSumKcal;
      if (diffKcal !== 0 && Math.abs(diffKcal) <= eligibleMeals.length) {
        const adj = adjustedDistribution[largestEligible.mealType];
        adj.targetEnergyKcal = Math.max(0, adj.targetEnergyKcal + diffKcal);
        adj.percentageOfDay =
          target.targetEnergy > 0
            ? Math.round((adj.targetEnergyKcal / target.targetEnergy) * 1000) / 10
            : 0;
      }
    }

    if (unallocatedNutrients.proteinG === 0) {
      const sumP = eligibleMeals.reduce(
        (s, m) => s + (adjustedDistribution[m.mealType].proteinTargetG - mealConsumedMap[m.mealType].p),
        0
      );
      const diffP = Math.round((remainingNutrients.proteinG - sumP) * 10) / 10;
      if (diffP !== 0 && Math.abs(diffP) <= 1) {
        adjustedDistribution[largestEligible.mealType].proteinTargetG = r1(
          adjustedDistribution[largestEligible.mealType].proteinTargetG + diffP
        );
      }
    }

    if (unallocatedNutrients.carbohydrateG === 0) {
      const sumC = eligibleMeals.reduce(
        (s, m) =>
          s + (adjustedDistribution[m.mealType].carbohydrateTargetG - mealConsumedMap[m.mealType].c),
        0
      );
      const diffC = Math.round((remainingNutrients.carbohydrateG - sumC) * 10) / 10;
      if (diffC !== 0 && Math.abs(diffC) <= 1) {
        adjustedDistribution[largestEligible.mealType].carbohydrateTargetG = r1(
          adjustedDistribution[largestEligible.mealType].carbohydrateTargetG + diffC
        );
      }
    }

    if (unallocatedNutrients.fatG === 0) {
      const sumF = eligibleMeals.reduce(
        (s, m) => s + (adjustedDistribution[m.mealType].fatTargetG - mealConsumedMap[m.mealType].f),
        0
      );
      const diffF = Math.round((remainingNutrients.fatG - sumF) * 10) / 10;
      if (diffF !== 0 && Math.abs(diffF) <= 1) {
        adjustedDistribution[largestEligible.mealType].fatTargetG = r1(
          adjustedDistribution[largestEligible.mealType].fatTargetG + diffF
        );
      }
    }
  }

  // Warnings for unallocated / excess / tight calories
  if (unallocatedNutrients.energyKcal >= 30) {
    warnings.push(
      `Còn ${unallocatedNutrients.energyKcal} kcal chưa thể phân bổ vì vượt ngưỡng khẩu phần hợp lý cho ${eligibleMeals.length} bữa còn lại. Không nên cố ăn quá no để bù bữa hay chuyển calo sang ngày hôm sau.`
    );
  }
  if (excessNutrients.energyKcal > 0) {
    warnings.push(
      `Năng lượng thực tế hôm nay đã vượt mục tiêu ${excessNutrients.energyKcal} kcal. Không cần nhịn ăn bù calo; hãy duy trì nhịp ăn bình thường ở ngày tiếp theo.`
    );
  }
  if (excessNutrients.fatG > 2) {
    warnings.push(
      `Lipid đã vượt mục tiêu ${excessNutrients.fatG} g. Các gợi ý thực phẩm tiếp theo sẽ tự động ưu tiên nguồn ít béo hơn.`
    );
  }
  if (
    remainingNutrients.energyKcal > 0 &&
    remainingNutrients.energyKcal < 80 &&
    (remainingNutrients.proteinG >= 15 || remainingNutrients.carbohydrateG >= 20)
  ) {
    warnings.push(
      `Năng lượng gần đạt mục tiêu (chỉ còn ${remainingNutrients.energyKcal} kcal) dù Macro chưa cân đối hoàn toàn. Không cần ép ăn thêm chỉ để lấp một chỉ số Macro.`
    );
  }

  // 6. Generate smart food recommendations per eligible meal
  const recommendedFoods: Record<string, MealRedistributionRecommendation[]> = {};
  const dailyLipidExceeded = excessNutrients.fatG > 2 || remainingNutrients.fatG <= 2;

  for (const meal of eligibleMeals) {
    const neededKcal = r0(kcalAlloc.allocated[meal.mealType] ?? 0);
    const neededP = r1(pAlloc.allocated[meal.mealType] ?? 0);
    const neededC = r1(cAlloc.allocated[meal.mealType] ?? 0);
    const neededF = r1(fAlloc.allocated[meal.mealType] ?? 0);

    recommendedFoods[meal.mealType] = recommendFoodsForMeal({
      meal,
      neededKcal,
      neededP,
      neededC,
      neededF,
      dailyLipidExceeded,
      goal: target.goalType,
      foods: options.foods,
      favoriteFoodIds: options.favoriteFoodIds ?? [],
      excludedFoodIds: options.excludedFoodIds ?? [],
      dietaryPreferences: options.dietaryPreferences ?? [],
    });
  }

  return {
    id: `redist_${diary.date}`,
    date: diary.date,
    skippedMealIds: skippedMeals.map((m) => m.mealType),
    eligibleMealIds: eligibleMeals.map((m) => m.mealType),
    redistributionMode: mode,
    customPercentages: customPcts,
    dailyNutritionTargetSnapshot: target,
    actualConsumedSnapshot: actualConsumed,
    remainingNutrients,
    excessNutrients,
    originalDistribution,
    adjustedDistribution,
    unallocatedNutrients,
    recommendedFoods,
    warnings,
    isDayEndedNoMealsLeft: false,
    hasIncompleteData,
    createdAt: diary.redistribution?.createdAt ?? now,
    updatedAt: now,
  };
}

/**
 * Applies recomputed redistribution onto a DailyDiary without mutating historical snapshots,
 * completed meals, or actual consumed items.
 */
export function applyRedistributionToDiary(
  diary: DailyDiary,
  options: RedistributionOptions
): DailyDiary {
  const result = computeMealRedistribution(diary, options);
  const hasSkippedOrCustomized =
    result.skippedMealIds.length > 0 ||
    result.redistributionMode !== 'SMART_BALANCE' ||
    diary.meals.some((m) => m.status === 'COMPLETED' || m.items.length > 0);

  const nextMeals: Meal[] = diary.meals.map((meal) => {
    const orig = meal.originalTarget ?? meal.targetSnapshot;
    if (meal.status === 'SKIPPED') {
      return {
        ...meal,
        originalTarget: orig,
        adjustedTarget: null,
        lastRedistributedAt: result.updatedAt,
      };
    }
    if (meal.status === 'COMPLETED') {
      return {
        ...meal,
        originalTarget: orig,
        adjustedTarget: null,
      };
    }
    const adj = result.adjustedDistribution[meal.mealType];
    const isDifferentFromOriginal =
      adj &&
      (Math.abs(adj.targetEnergyKcal - orig.targetEnergyKcal) >= 5 ||
        Math.abs(adj.proteinTargetG - orig.proteinTargetG) >= 1);

    return {
      ...meal,
      originalTarget: orig,
      adjustedTarget: hasSkippedOrCustomized && isDifferentFromOriginal ? adj : null,
      lastRedistributedAt: hasSkippedOrCustomized ? result.updatedAt : meal.lastRedistributedAt,
    };
  });

  return {
    ...diary,
    meals: nextMeals,
    redistributionMode: result.redistributionMode,
    customRedistributionPercentages: result.customPercentages,
    redistribution: result,
    updatedAt: result.updatedAt,
  };
}
