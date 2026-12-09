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
import { matchesDietaryAndAllergyConstraints } from './dietaryFilter';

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

// Dietary/allergy constraints are unified in ./dietaryFilter.ts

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

export function getMealMaxKcalCap(
  meal: Meal,
  dailyTarget: DailyDiary['nutritionTargetSnapshot'],
  eligibleMealCount?: number
): number {
  const isGain =
    dailyTarget.goalType === 'gain_weight' || dailyTarget.goalType === 'gain_muscle';
  const main = isMainMealType(meal.mealType);

  if (main) {
    // When only 1 meal remains in the day, enforce stricter 50% cap so user isn't pushed to overeat in 1 sitting.
    // When 2+ meals remain (e.g., 3-meal plan skipping breakfast -> Lunch + Dinner), allow up to 58% so flexible splits like 55/45 work smoothly.
    const isSingleRemainingMeal = eligibleMealCount === 1;
    const pctCap = isSingleRemainingMeal ? 0.5 : 0.58;
    const absCap = isSingleRemainingMeal
      ? isGain
        ? 1400
        : 1250
      : isGain
      ? 1550
      : 1400;
    return Math.min(Math.max(Math.ceil(dailyTarget.targetEnergy * pctCap), 950), absCap);
  }

  return Math.min(
    Math.max(Math.ceil(dailyTarget.targetEnergy * 0.24), 380),
    isGain ? 600 : 520
  );
}

/**
 * Water-filling capped allocator: distributes non-negative `totalAmount` across
 * `slots` weighted by `weights`, respecting each slot's realistic `headroom`.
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

/**
 * Derive 4-4-9-consistent (P, C, F) grams for a meal's allocated energy budget `kcalBudget`,
 * proportional to the available remaining macro mix (`remP`, `remC`, `remF`),
 * never exceeding remaining macro bounds and staying within ±4 kcal of `kcalBudget`.
 */
function deriveMacrosForKcalBudget(
  kcalBudget: number,
  remP: number,
  remC: number,
  remF: number
): { p: number; c: number; f: number } {
  if (kcalBudget <= 0) return { p: 0, c: 0, f: 0 };

  const remMacroKcal = remP * 4 + remC * 4 + remF * 9;
  if (remMacroKcal <= 0.1) {
    return { p: 0, c: 0, f: 0 };
  }

  // Scale macros proportionally so 4*P + 4*C + 9*F === kcalBudget (clamped to <= remaining macros)
  const scale = Math.min(1, kcalBudget / remMacroKcal);
  let p = r1(remP * scale);
  let f = r1(remF * scale);
  let c = r1(remC * scale);

  // Reconcile minor 4-4-9 rounding diff into carb (or protein if carb is 0) within remaining bounds
  const macroKcal = p * 4 + c * 4 + f * 9;
  const diffKcal = kcalBudget - macroKcal;
  if (Math.abs(diffKcal) >= 2 && scale < 0.999) {
    if (remC > 0) {
      c = r1(Math.min(remC, Math.max(0, c + diffKcal / 4)));
    } else if (remP > 0) {
      p = r1(Math.min(remP, Math.max(0, p + diffKcal / 4)));
    }
  }

  return { p, c, f };
}

function recommendFoodsForMeal(params: {
  meal: Meal;
  neededKcal: number;
  neededP: number;
  neededC: number;
  neededF: number;
  dailyLipidExceeded: boolean;
  hasIncompleteData: boolean;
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
    hasIncompleteData,
    goal,
    foods,
    favoriteFoodIds,
    excludedFoodIds,
    dietaryPreferences,
  } = params;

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
    if (
      !matchesDietaryAndAllergyConstraints(food, {
        excludedFoodIds,
        dietaryPreferences,
      })
    ) {
      continue;
    }
    if (food.category === 'seasonings' || food.category === 'fats_oils') continue;
    if (food.nutrientsPer100g.energyKcal <= 10) continue;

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

    if (dailyLipidExceeded && f100 > (isSnack ? 5 : 6)) {
      continue;
    }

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

    const approxSuffix = hasIncompleteData
      ? ' (ước tính theo phần Macro đã biết, chưa gồm món thiếu Macro)'
      : '';

    let actionHint = isSnack
      ? 'Bữa phụ gọn nhẹ, dễ chuẩn bị'
      : 'Điều chỉnh khẩu phần bữa chính cân đối';
    let reason = `Bổ sung ${nutrients.energyKcal} kcal phù hợp cho ${meal.label.toLowerCase()}${approxSuffix}`;

    const alreadyInMealItem = !isSnack
      ? meal.items.find((it) => it.foodId === food.id)
      : undefined;

    if (alreadyInMealItem) {
      score += 12;
      actionHint = `Tăng thêm +${weightG}g món đang có trong ${meal.label.toLowerCase()}`;
      reason = `Điều chỉnh tăng khẩu phần ${food.name} thêm ${weightG}g (+${nutrients.energyKcal} kcal, +${pGain}g P, +${cGain}g C) thay vì thêm món mới${approxSuffix}`;
    } else if (dailyLipidExceeded) {
      actionHint = 'Ưu tiên ít chất béo (Lipid ngày đã vượt)';
      reason = `Cung cấp ${pGain}g đạm / ${cGain}g tinh bột với hàm lượng béo thấp (${fGain}g Lipid)${approxSuffix}`;
    } else if (dominantNeed === 'protein' && pGain >= 10) {
      actionHint = isSnack ? 'Bổ sung đạm nhanh cho bữa phụ' : 'Tăng nguồn đạm (thịt, cá, trứng, đậu)';
      reason = `Bổ sung ${pGain}g Protein giúp tiệm cận mục tiêu đạm${approxSuffix}`;
    } else if (dominantNeed === 'carb' && cGain >= 15) {
      actionHint = isSnack
        ? 'Nạp tinh bột lành mạnh & chất xơ'
        : 'Điều chỉnh lượng cơm / tinh bột phức hợp';
      reason = `Cung cấp ${cGain}g Carbohydrate${fiberGain >= 1.5 ? ` kèm ${fiberGain}g chất xơ` : ''}${approxSuffix}`;
    } else if (dominantNeed === 'fat' && fGain >= 6) {
      actionHint = 'Bổ sung chất béo chất lượng tốt';
      reason = `Bổ sung ${fGain}g Lipid hỗ trợ cân bằng năng lượng${approxSuffix}`;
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
 * - Keeps original meal targets untouched when no meal is skipped/completed/over-target in SMART_BALANCE.
 * - Enforces 4-4-9 kcal/macro consistency per meal (even under per-meal caps & custom sliders).
 * - Reports completed meals' actual intake cleanly so table totals match daily target accurately.
 */
export function computeMealRedistribution(
  diary: DailyDiary,
  options: RedistributionOptions
): MealRedistribution {
  const mode: RedistributionMode = options.mode ?? diary.redistributionMode ?? 'SMART_BALANCE';
  const target = diary.nutritionTargetSnapshot;
  const now = new Date().toISOString();

  // 1. Actual consumed nutrients across ALL meals (including items logged in skipped meals!)
  const allActualItems = diary.meals.flatMap((m) => m.items);
  const aggAll = sumNutrients(allActualItems.map((it) => it.nutrientsSnapshot));
  const actualConsumed = aggAll.totals;

  const incompleteMacroItems = allActualItems.filter(
    (it) =>
      it.incompleteMacros ||
      it.nutrientsSnapshot.proteinG === null ||
      it.nutrientsSnapshot.carbohydrateG === null ||
      it.nutrientsSnapshot.fatG === null
  );
  const hasIncompleteData = incompleteMacroItems.length > 0;
  const incompleteMacroKcal = incompleteMacroItems.reduce(
    (s, it) => s + (it.nutrientsSnapshot.energyKcal || 0),
    0
  );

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
  const completedMeals = diary.meals.filter((m) => m.status === 'COMPLETED');
  const eligibleMeals = diary.meals.filter(
    (m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS'
  );

  const originalDistribution: Record<string, MealTargetSnapshot> = {};
  const adjustedDistribution: Record<string, MealTargetSnapshot> = {};
  const mealConsumedMap: Record<string, { kcal: number; p: number; c: number; f: number }> = {};

  for (const meal of diary.meals) {
    originalDistribution[meal.mealType] = { ...(meal.originalTarget ?? meal.targetSnapshot) };
    const mAgg = sumNutrients(meal.items.map((it) => it.nutrientsSnapshot)).totals;
    mealConsumedMap[meal.mealType] = {
      kcal: mAgg.energyKcal,
      p: mAgg.proteinG ?? 0,
      c: mAgg.carbohydrateG ?? 0,
      f: mAgg.fatG ?? 0,
    };
  }

  const warnings: string[] = [];
  if (hasIncompleteData) {
    warnings.push(
      `Có món ăn thiếu thông tin Macro (${incompleteMacroKcal} kcal chưa rõ đạm/tinh bột/béo). Các con số Macro còn lại dưới đây chỉ tính trên phần dữ liệu đã biết, không phải lượng thiếu chính xác.`
    );
  }

  // Case 7: No eligible meals left
  if (eligibleMeals.length === 0) {
    for (const meal of diary.meals) {
      const mConsumed = mealConsumedMap[meal.mealType];
      adjustedDistribution[meal.mealType] = {
        targetEnergyKcal: mConsumed.kcal,
        proteinTargetG: mConsumed.p,
        carbohydrateTargetG: mConsumed.c,
        fatTargetG: mConsumed.f,
        percentageOfDay:
          target.targetEnergy > 0
            ? Math.round((mConsumed.kcal / target.targetEnergy) * 1000) / 10
            : 0,
      };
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
      incompleteMacroKcal,
      createdAt: diary.redistribution?.createdAt ?? now,
      updatedAt: now,
    };
  }

  // Check if we are in clean default SMART_BALANCE state with all meals still open
  // and no in-progress meal exceeding its own original target
  const anyMealOverOwnOriginal = eligibleMeals.some(
    (m) => mealConsumedMap[m.mealType].kcal > originalDistribution[m.mealType].targetEnergyKcal
  );
  const shouldKeepOriginalPlan =
    mode === 'SMART_BALANCE' &&
    skippedMeals.length === 0 &&
    completedMeals.length === 0 &&
    !anyMealOverOwnOriginal;

  const eligibleTypes = eligibleMeals.map((m) => m.mealType);
  const customPcts =
    mode === 'CUSTOM_DISTRIBUTION'
      ? normalizeCustomPercentages(
          eligibleTypes,
          options.customPercentages ?? diary.customRedistributionPercentages
        )
      : null;

  const allocKcalByMeal: Record<string, number> = {};
  const allocMacroByMeal: Record<string, { p: number; c: number; f: number }> = {};
  let unallocatedNutrients: UnallocatedNutrientSummary = {
    energyKcal: 0,
    proteinG: 0,
    carbohydrateG: 0,
    fatG: 0,
  };

  if (shouldKeepOriginalPlan) {
    // Keep exact user-configured originalDistribution so MealCard & Table match 100%!
    for (const meal of eligibleMeals) {
      const orig = originalDistribution[meal.mealType];
      const mConsumed = mealConsumedMap[meal.mealType];
      adjustedDistribution[meal.mealType] = { ...orig };
      allocKcalByMeal[meal.mealType] = r0(Math.max(0, orig.targetEnergyKcal - mConsumed.kcal));
      allocMacroByMeal[meal.mealType] = {
        p: r1(Math.max(0, orig.proteinTargetG - mConsumed.p)),
        c: r1(Math.max(0, orig.carbohydrateTargetG - mConsumed.c)),
        f: r1(Math.max(0, orig.fatTargetG - mConsumed.f)),
      };
    }
  } else {
    // 3. Determine weights across eligible meals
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
        // SMART_BALANCE: preserve natural main-vs-snack proportion from user's meal split
        weightByMeal[meal.mealType] = baseWeight;
      }
    }

    // 4. Allocate remaining ENERGY first with realistic per-meal caps
    const kcalSlots = eligibleMeals.map((meal) => {
      const capKcal = getMealMaxKcalCap(meal, target, eligibleMeals.length);
      const mKcal = mealConsumedMap[meal.mealType].kcal;
      return {
        key: meal.mealType,
        weight: weightByMeal[meal.mealType],
        headroom: Math.max(0, capKcal - mKcal),
      };
    });

    let kcalAlloc: { allocated: Record<string, number>; unallocated: number };
    if (mode === 'CUSTOM_DISTRIBUTION' && customPcts) {
      // Strictly honor user's explicit custom percentages per meal without silently dumping
      // a capped meal's excess into another meal whose slider the user explicitly set lower.
      const allocated: Record<string, number> = {};
      let distributed = 0;
      for (const slot of kcalSlots) {
        const pct = Math.max(0, customPcts[slot.key] ?? 0);
        const desired = (remainingNutrients.energyKcal * pct) / 100;
        const grant = Math.min(desired, slot.headroom);
        allocated[slot.key] = grant;
        distributed += grant;
      }
      kcalAlloc = {
        allocated,
        unallocated: Math.max(0, remainingNutrients.energyKcal - distributed),
      };
    } else {
      kcalAlloc = allocateWithCaps(remainingNutrients.energyKcal, kcalSlots);
    }
    const unallocKcal = r0(kcalAlloc.unallocated);

    // Round per-meal kcal allocations and reconcile ±1..N kcal when fully allocated
    for (const meal of eligibleMeals) {
      allocKcalByMeal[meal.mealType] = r0(kcalAlloc.allocated[meal.mealType] ?? 0);
    }

    if (unallocKcal === 0 && eligibleMeals.length > 0) {
      const sumAllocKcal = eligibleMeals.reduce((s, m) => s + allocKcalByMeal[m.mealType], 0);
      const diffKcal = remainingNutrients.energyKcal - sumAllocKcal;
      if (diffKcal !== 0 && Math.abs(diffKcal) <= eligibleMeals.length) {
        const largest = eligibleMeals.reduce((best, cur) =>
          allocKcalByMeal[cur.mealType] > allocKcalByMeal[best.mealType] ? cur : best
        );
        allocKcalByMeal[largest.mealType] = Math.max(
          0,
          allocKcalByMeal[largest.mealType] + diffKcal
        );
      }
    }

    // 5. Derive 4-4-9-consistent macros for each meal directly from its `allocKcalByMeal`!
    let remPoolP = remainingNutrients.proteinG;
    let remPoolC = remainingNutrients.carbohydrateG;
    let remPoolF = remainingNutrients.fatG;

    let totalAllocP = 0;
    let totalAllocC = 0;
    let totalAllocF = 0;

    // Sort descending by allocKcal so largest meal gets primary share before minor rounding
    const sortedEligible = [...eligibleMeals].sort(
      (a, b) => allocKcalByMeal[b.mealType] - allocKcalByMeal[a.mealType]
    );

    let remainingAllocKcalPool = sortedEligible.reduce(
      (s, m) => s + allocKcalByMeal[m.mealType],
      0
    );

    for (const meal of sortedEligible) {
      const mealKcalBudget = allocKcalByMeal[meal.mealType];
      if (mealKcalBudget <= 0) {
        allocMacroByMeal[meal.mealType] = { p: 0, c: 0, f: 0 };
        continue;
      }

      // Compute 4-4-9 consistent macros proportional to remaining macro pool
      const derived = deriveMacrosForKcalBudget(
        mealKcalBudget,
        remPoolP,
        remPoolC,
        remPoolF
      );

      // Clamp to available pool so total allocated never exceeds remainingNutrients
      const p = r1(Math.min(remPoolP, derived.p));
      const c = r1(Math.min(remPoolC, derived.c));
      const f = r1(Math.min(remPoolF, derived.f));

      allocMacroByMeal[meal.mealType] = { p, c, f };
      remPoolP = r1(Math.max(0, remPoolP - p));
      remPoolC = r1(Math.max(0, remPoolC - c));
      remPoolF = r1(Math.max(0, remPoolF - f));

      totalAllocP = r1(totalAllocP + p);
      totalAllocC = r1(totalAllocC + c);
      totalAllocF = r1(totalAllocF + f);
      remainingAllocKcalPool = Math.max(0, remainingAllocKcalPool - mealKcalBudget);
    }

    // If 100% of remaining kcal was allocated and total remMacroKcal ≈ remainingKcal, absorb tiny ±0.5g rounding residuals into largest meal
    if (unallocKcal === 0 && sortedEligible.length > 0) {
      const topMeal = sortedEligible[0];
      const remMacroCheck =
        remainingNutrients.proteinG * 4 +
        remainingNutrients.carbohydrateG * 4 +
        remainingNutrients.fatG * 9;
      if (Math.abs(remMacroCheck - remainingNutrients.energyKcal) <= 12) {
        if (remPoolP > 0 && remPoolP <= 1) {
          allocMacroByMeal[topMeal.mealType].p = r1(
            allocMacroByMeal[topMeal.mealType].p + remPoolP
          );
          totalAllocP = r1(totalAllocP + remPoolP);
          remPoolP = 0;
        }
        if (remPoolC > 0 && remPoolC <= 1) {
          allocMacroByMeal[topMeal.mealType].c = r1(
            allocMacroByMeal[topMeal.mealType].c + remPoolC
          );
          totalAllocC = r1(totalAllocC + remPoolC);
          remPoolC = 0;
        }
        if (remPoolF > 0 && remPoolF <= 0.5) {
          allocMacroByMeal[topMeal.mealType].f = r1(
            allocMacroByMeal[topMeal.mealType].f + remPoolF
          );
          totalAllocF = r1(totalAllocF + remPoolF);
          remPoolF = 0;
        }
      }
    }

    unallocatedNutrients = {
      energyKcal: unallocKcal,
      proteinG: r1(Math.max(0, remainingNutrients.proteinG - totalAllocP)),
      carbohydrateG: r1(Math.max(0, remainingNutrients.carbohydrateG - totalAllocC)),
      fatG: r1(Math.max(0, remainingNutrients.fatG - totalAllocF)),
    };

    // Build adjustedDistribution for every meal
    for (const meal of diary.meals) {
      const mConsumed = mealConsumedMap[meal.mealType];
      if (meal.status === 'SKIPPED' || meal.status === 'COMPLETED') {
        // Store actual consumed intake in adjustedDistribution so table sum = actual(completed/skipped) + planned(eligible) === daily target - unallocated!
        adjustedDistribution[meal.mealType] = {
          targetEnergyKcal: mConsumed.kcal,
          proteinTargetG: mConsumed.p,
          carbohydrateTargetG: mConsumed.c,
          fatTargetG: mConsumed.f,
          percentageOfDay:
            target.targetEnergy > 0
              ? Math.round((mConsumed.kcal / target.targetEnergy) * 1000) / 10
              : 0,
        };
      } else {
        const aKcal = allocKcalByMeal[meal.mealType] ?? 0;
        const aMacro = allocMacroByMeal[meal.mealType] ?? { p: 0, c: 0, f: 0 };
        const newKcal = r0(mConsumed.kcal + aKcal);
        const newP = r1(mConsumed.p + aMacro.p);
        const newC = r1(mConsumed.c + aMacro.c);
        const newF = r1(mConsumed.f + aMacro.f);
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
  }

  // Warnings
  if (unallocatedNutrients.energyKcal >= 20) {
    warnings.push(
      `Còn ${unallocatedNutrients.energyKcal} kcal (P ${unallocatedNutrients.proteinG}g · C ${unallocatedNutrients.carbohydrateG}g · L ${unallocatedNutrients.fatG}g) chưa thể phân bổ vì vượt ngưỡng khẩu phần hợp lý cho ${eligibleMeals.length} bữa còn lại. Không nên cố ăn quá no để bù bữa hay chuyển calo sang ngày hôm sau.`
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

  // 6. Smart food recommendations per eligible meal
  const recommendedFoods: Record<string, MealRedistributionRecommendation[]> = {};
  const dailyLipidExceeded = excessNutrients.fatG > 2 || remainingNutrients.fatG <= 2;

  for (const meal of eligibleMeals) {
    const neededKcal = allocKcalByMeal[meal.mealType] ?? 0;
    const neededM = allocMacroByMeal[meal.mealType] ?? { p: 0, c: 0, f: 0 };

    recommendedFoods[meal.mealType] = recommendFoodsForMeal({
      meal,
      neededKcal,
      neededP: neededM.p,
      neededC: neededM.c,
      neededF: neededM.f,
      dailyLipidExceeded,
      hasIncompleteData,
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
    incompleteMacroKcal,
    createdAt: diary.redistribution?.createdAt ?? now,
    updatedAt: now,
  };
}

/**
 * Applies recomputed redistribution onto a DailyDiary so MealDiaryCard and
 * MealRedistributionSummary ALWAYS share the exact same active targets.
 */
export function applyRedistributionToDiary(
  diary: DailyDiary,
  options: RedistributionOptions
): DailyDiary {
  const result = computeMealRedistribution(diary, options);

  const nextMeals: Meal[] = diary.meals.map((meal) => {
    const orig = meal.originalTarget ?? meal.targetSnapshot;
    if (meal.status === 'SKIPPED' || meal.status === 'COMPLETED') {
      return {
        ...meal,
        originalTarget: orig,
        adjustedTarget: null,
        lastRedistributedAt:
          meal.status === 'SKIPPED' ? result.updatedAt : meal.lastRedistributedAt,
      };
    }

    const adj = result.adjustedDistribution[meal.mealType];
    const isDifferentFromOriginal =
      adj &&
      (adj.targetEnergyKcal !== orig.targetEnergyKcal ||
        Math.abs(adj.proteinTargetG - orig.proteinTargetG) >= 0.5 ||
        Math.abs(adj.carbohydrateTargetG - orig.carbohydrateTargetG) >= 0.5 ||
        Math.abs(adj.fatTargetG - orig.fatTargetG) >= 0.5);

    return {
      ...meal,
      originalTarget: orig,
      adjustedTarget: isDifferentFromOriginal ? adj : null,
      lastRedistributedAt: isDifferentFromOriginal ? result.updatedAt : meal.lastRedistributedAt,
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
