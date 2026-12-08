import {
  DailyDiary,
  EntryMethod,
  Meal,
  MealItem,
  MealStatus,
  MealTargetSnapshot,
  MealTypeId,
  NutritionStatusId,
  NutritionTargetSnapshot,
} from '../../types/diary';
import { Food, NutrientValues } from '../../types/food';
import { NutritionPlanSummary } from '../../types/nutrition';
import { UserProfile } from '../../types/user';
import { getDefaultMealPercentages } from '../nutrition/mealDistribution';
import { DEFAULT_TIMEZONE } from './dateUtils';
import { calculateNutrientsForWeight, sumNutrients } from './portionMath';

export const MEAL_TYPE_LABELS: Record<MealTypeId, string> = {
  breakfast: 'Bữa sáng',
  morning_snack: 'Bữa phụ sáng',
  lunch: 'Bữa trưa',
  afternoon_snack: 'Bữa phụ chiều',
  dinner: 'Bữa tối',
  evening_snack: 'Bữa phụ tối',
};

export const MEAL_STATUS_LABELS: Record<MealStatus, string> = {
  PENDING: 'Chưa ăn',
  IN_PROGRESS: 'Đang ghi nhận',
  COMPLETED: 'Đã hoàn thành',
  SKIPPED: 'Đã bỏ bữa',
};

const MEAL_ORDER_BY_COUNT: Record<number, MealTypeId[]> = {
  3: ['breakfast', 'lunch', 'dinner'],
  4: ['breakfast', 'lunch', 'afternoon_snack', 'dinner'],
  5: ['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner'],
  6: ['breakfast', 'morning_snack', 'lunch', 'afternoon_snack', 'dinner', 'evening_snack'],
};

const ALL_MEAL_ORDER: MealTypeId[] = [
  'breakfast',
  'morning_snack',
  'lunch',
  'afternoon_snack',
  'dinner',
  'evening_snack',
];

export function buildTargetSnapshot(plan: NutritionPlanSummary): NutritionTargetSnapshot {
  return {
    bmi: plan.bmi.value,
    ree: plan.ree.kcal,
    tdee: plan.tdee.kcal,
    targetEnergy: plan.energy.targetKcal,
    proteinTarget: plan.macros.proteinGrams,
    carbohydrateTarget: plan.macros.carbGrams,
    fatTarget: plan.macros.lipidGrams,
    goalType: plan.energy.effectiveGoal,
    formulaVersion: 'lyna-engine-v0.1',
  };
}

/**
 * Đồng bộ mục tiêu năng lượng và Macro mới nhất cho nhật ký ngày hôm nay (khi chưa hoàn thành).
 * Không bao giờ ghi đè snapshot của ngày quá khứ hoặc ngày đã đánh dấu hoàn thành.
 */
export function syncActiveTodayTargetSnapshot(
  diary: DailyDiary,
  plan: NutritionPlanSummary,
  todayStr: string
): DailyDiary {
  if (diary.date !== todayStr || diary.isComplete) {
    return diary;
  }

  const latest = buildTargetSnapshot(plan);
  const curr = diary.nutritionTargetSnapshot;
  const unchanged =
    curr.targetEnergy === latest.targetEnergy &&
    curr.proteinTarget === latest.proteinTarget &&
    curr.carbohydrateTarget === latest.carbohydrateTarget &&
    curr.fatTarget === latest.fatTarget &&
    curr.tdee === latest.tdee &&
    curr.goalType === latest.goalType;

  if (unchanged) return diary;

  return {
    ...diary,
    nutritionTargetSnapshot: latest,
  };
}

function buildMealTarget(
  targetSnapshot: NutritionTargetSnapshot,
  pct: number
): MealTargetSnapshot {
  const ratio = pct / 100;
  return {
    targetEnergyKcal: Math.round(targetSnapshot.targetEnergy * ratio),
    proteinTargetG: Math.round(targetSnapshot.proteinTarget * ratio * 10) / 10,
    carbohydrateTargetG: Math.round(targetSnapshot.carbohydrateTarget * ratio * 10) / 10,
    fatTargetG: Math.round(targetSnapshot.fatTarget * ratio * 10) / 10,
    percentageOfDay: pct,
  };
}

export function createEmptyMealsForProfile(
  profile: UserProfile,
  targetSnapshot: NutritionTargetSnapshot
): Meal[] {
  const mealTypes = MEAL_ORDER_BY_COUNT[profile.mealsPerDay] ?? MEAL_ORDER_BY_COUNT[4];
  const pcts =
    profile.mealEnergyPercentages &&
    profile.mealEnergyPercentages.length === mealTypes.length
      ? profile.mealEnergyPercentages
      : getDefaultMealPercentages(profile.mealsPerDay);

  return mealTypes.map((mealType, idx) => {
    const pct = pcts[idx] ?? 25;
    const baseTarget = buildMealTarget(targetSnapshot, pct);
    return {
      id: `meal_${mealType}`,
      mealType,
      label: MEAL_TYPE_LABELS[mealType],
      status: 'PENDING',
      targetSnapshot: baseTarget,
      originalTarget: { ...baseTarget },
      adjustedTarget: null,
      skippedAt: null,
      items: [],
      actualItems: [],
      plannedItems: [],
      lastRedistributedAt: null,
    };
  });
}

export function createDailyDiary(
  date: string,
  profile: UserProfile,
  plan: NutritionPlanSummary,
  timezone = DEFAULT_TIMEZONE
): DailyDiary {
  const targetSnapshot = buildTargetSnapshot(plan);
  const now = new Date().toISOString();
  return {
    id: `diary_${date}`,
    date,
    timezone,
    profileId: profile.id,
    nutritionTargetSnapshot: targetSnapshot,
    meals: createEmptyMealsForProfile(profile, targetSnapshot),
    redistributionMode: 'SMART_BALANCE',
    customRedistributionPercentages: null,
    redistribution: null,
    isComplete: false,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Khi người dùng thay đổi số bữa ăn trong hồ sơ, giữ nguyên các bữa đã có dữ liệu/trạng thái
 * và chỉ bổ sung hoặc sắp xếp lại mà không xóa món đã nhập.
 */
export function syncMealsWithProfilePreserveItems(
  diary: DailyDiary,
  profile: UserProfile
): DailyDiary {
  const desiredTypes = MEAL_ORDER_BY_COUNT[profile.mealsPerDay] ?? MEAL_ORDER_BY_COUNT[4];
  const pcts =
    profile.mealEnergyPercentages &&
    profile.mealEnergyPercentages.length === desiredTypes.length
      ? profile.mealEnergyPercentages
      : getDefaultMealPercentages(profile.mealsPerDay);

  const existingByType = new Map<MealTypeId, Meal>();
  diary.meals.forEach((m) => existingByType.set(m.mealType, m));

  const nextMeals: Meal[] = [];
  desiredTypes.forEach((mealType, idx) => {
    const pct = pcts[idx] ?? 25;
    const baseTarget = buildMealTarget(diary.nutritionTargetSnapshot, pct);
    const existing = existingByType.get(mealType);
    if (existing) {
      const actualItems = existing.items ?? existing.actualItems ?? [];
      nextMeals.push({
        ...existing,
        status: existing.status ?? (actualItems.length > 0 ? 'IN_PROGRESS' : 'PENDING'),
        targetSnapshot: existing.status === 'COMPLETED' ? existing.targetSnapshot : baseTarget,
        originalTarget: existing.status === 'COMPLETED' ? existing.originalTarget : { ...baseTarget },
        items: actualItems,
        actualItems,
        plannedItems: existing.plannedItems ?? [],
      });
      existingByType.delete(mealType);
    } else {
      nextMeals.push({
        id: `meal_${mealType}`,
        mealType,
        label: MEAL_TYPE_LABELS[mealType],
        status: 'PENDING',
        targetSnapshot: baseTarget,
        originalTarget: { ...baseTarget },
        adjustedTarget: null,
        skippedAt: null,
        items: [],
        actualItems: [],
        plannedItems: [],
        lastRedistributedAt: null,
      });
    }
  });

  // Giữ lại các bữa cũ có món ăn, có kế hoạch hoặc đã có trạng thái đặc biệt nếu số bữa giảm xuống
  existingByType.forEach((leftoverMeal) => {
    if (
      leftoverMeal.items.length > 0 ||
      (leftoverMeal.plannedItems && leftoverMeal.plannedItems.length > 0) ||
      leftoverMeal.status === 'SKIPPED' ||
      leftoverMeal.status === 'COMPLETED'
    ) {
      nextMeals.push(leftoverMeal);
    }
  });

  nextMeals.sort(
    (a, b) => ALL_MEAL_ORDER.indexOf(a.mealType) - ALL_MEAL_ORDER.indexOf(b.mealType)
  );

  return {
    ...diary,
    meals: nextMeals,
  };
}

export function addSnackMealToDiary(diary: DailyDiary, snackType: MealTypeId): DailyDiary {
  if (diary.meals.some((m) => m.mealType === snackType)) return diary;
  const baseTarget = buildMealTarget(diary.nutritionTargetSnapshot, 10);
  const newMeal: Meal = {
    id: `meal_${snackType}`,
    mealType: snackType,
    label: MEAL_TYPE_LABELS[snackType],
    status: 'PENDING',
    targetSnapshot: baseTarget,
    originalTarget: { ...baseTarget },
    adjustedTarget: null,
    skippedAt: null,
    items: [],
    actualItems: [],
    plannedItems: [],
    lastRedistributedAt: null,
  };

  const nextMeals = [...diary.meals, newMeal].sort(
    (a, b) => ALL_MEAL_ORDER.indexOf(a.mealType) - ALL_MEAL_ORDER.indexOf(b.mealType)
  );

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: new Date().toISOString(),
  };
}

export function createMealItemFromFood(params: {
  food: Food;
  weightG: number;
  quantity: number;
  portionId: string | null;
  portionLabel?: string;
  entryMethod: EntryMethod;
}): MealItem {
  const { food, weightG, quantity, portionId, portionLabel, entryMethod } = params;
  const now = new Date().toISOString();
  return {
    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    foodId: food.id,
    foodNameSnapshot: food.name,
    foodDataVersion: food.dataVersion,
    preparationStateSnapshot: food.preparationState,
    quantity,
    portionId,
    portionLabelSnapshot: portionLabel,
    weightG: Math.round(weightG * 10) / 10,
    nutrientsSnapshot: calculateNutrientsForWeight(food.nutrientsPer100g, weightG),
    incompleteMacros: food.incompleteMacros,
    entryMethod,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Thêm món vào bữa (thực tế đã tiêu thụ), có chống trùng lặp do bấm đúp trong vòng 2 giây.
 */
export function addMealItemToDiary(
  diary: DailyDiary,
  mealType: MealTypeId,
  newItem: MealItem
): DailyDiary {
  const nowMs = Date.now();
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;

    const isRapidDuplicate = meal.items.some((existing) => {
      const diffMs = nowMs - new Date(existing.createdAt).getTime();
      return (
        diffMs >= 0 &&
        diffMs < 2000 &&
        existing.foodId === newItem.foodId &&
        existing.weightG === newItem.weightG
      );
    });
    if (isRapidDuplicate) return meal;

    const nextItems = [...meal.items, newItem];
    const nextStatus: MealStatus =
      meal.status === 'PENDING' ? 'IN_PROGRESS' : meal.status;

    return {
      ...meal,
      status: nextStatus,
      items: nextItems,
      actualItems: nextItems,
    };
  });

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: new Date().toISOString(),
  };
}

export function updateMealItemWeight(
  diary: DailyDiary,
  mealType: MealTypeId,
  itemId: string,
  newWeightG: number,
  nutrientsPer100g?: NutrientValues
): DailyDiary {
  const safeWeight = Math.max(1, Math.round(newWeightG * 10) / 10);
  const now = new Date().toISOString();

  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    const nextItems = meal.items.map((it) => {
      if (it.id !== itemId) return it;
      const scale = it.weightG > 0 ? safeWeight / it.weightG : 1;
      const nextNutrients = nutrientsPer100g
        ? calculateNutrientsForWeight(nutrientsPer100g, safeWeight)
        : {
            energyKcal: Math.round(it.nutrientsSnapshot.energyKcal * scale),
            proteinG:
              it.nutrientsSnapshot.proteinG !== null
                ? Math.round(it.nutrientsSnapshot.proteinG * scale * 10) / 10
                : null,
            carbohydrateG:
              it.nutrientsSnapshot.carbohydrateG !== null
                ? Math.round(it.nutrientsSnapshot.carbohydrateG * scale * 10) / 10
                : null,
            fatG:
              it.nutrientsSnapshot.fatG !== null
                ? Math.round(it.nutrientsSnapshot.fatG * scale * 10) / 10
                : null,
            fiberG:
              it.nutrientsSnapshot.fiberG !== null
                ? Math.round(it.nutrientsSnapshot.fiberG * scale * 10) / 10
                : null,
            totalSugarG:
              it.nutrientsSnapshot.totalSugarG !== null
                ? Math.round(it.nutrientsSnapshot.totalSugarG * scale * 10) / 10
                : null,
            sodiumMg:
              it.nutrientsSnapshot.sodiumMg !== null
                ? Math.round(it.nutrientsSnapshot.sodiumMg * scale)
                : null,
          };

      return {
        ...it,
        weightG: safeWeight,
        quantity: safeWeight,
        portionId: null,
        portionLabelSnapshot: undefined,
        nutrientsSnapshot: nextNutrients,
        updatedAt: now,
      };
    });

    return {
      ...meal,
      items: nextItems,
      actualItems: nextItems,
    };
  });

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: now,
  };
}

export function removeMealItemFromDiary(
  diary: DailyDiary,
  mealType: MealTypeId,
  itemId: string
): DailyDiary {
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    const nextItems = meal.items.filter((it) => it.id !== itemId);
    const nextStatus: MealStatus =
      meal.status === 'IN_PROGRESS' && nextItems.length === 0 ? 'PENDING' : meal.status;
    return {
      ...meal,
      status: nextStatus,
      items: nextItems,
      actualItems: nextItems,
    };
  });

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: new Date().toISOString(),
  };
}

export function skipMealInDiary(
  diary: DailyDiary,
  mealType: MealTypeId,
  skipReason?: string
): DailyDiary {
  const now = new Date().toISOString();
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    // Never delete already-logged food items!
    return {
      ...meal,
      status: 'SKIPPED' as MealStatus,
      skippedAt: now,
      skipReason: skipReason?.trim() || undefined,
      adjustedTarget: null,
    };
  });

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: now,
  };
}

export function restoreMealInDiary(diary: DailyDiary, mealType: MealTypeId): DailyDiary {
  const now = new Date().toISOString();
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    const nextStatus: MealStatus = meal.items.length > 0 ? 'IN_PROGRESS' : 'PENDING';
    return {
      ...meal,
      status: nextStatus,
      skippedAt: null,
      skipReason: undefined,
    };
  });

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: now,
  };
}

export function completeMealInDiary(diary: DailyDiary, mealType: MealTypeId): DailyDiary {
  const now = new Date().toISOString();
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    return {
      ...meal,
      status: 'COMPLETED' as MealStatus,
      skippedAt: null,
    };
  });

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: now,
  };
}

export function addPlannedItemToMeal(
  diary: DailyDiary,
  mealType: MealTypeId,
  plannedItem: MealItem
): DailyDiary {
  const now = new Date().toISOString();
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    const isDuplicate = meal.plannedItems.some(
      (p) => p.foodId === plannedItem.foodId && p.weightG === plannedItem.weightG
    );
    if (isDuplicate) return meal;
    return {
      ...meal,
      plannedItems: [...meal.plannedItems, plannedItem],
    };
  });

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: now,
  };
}

export function removePlannedItemFromMeal(
  diary: DailyDiary,
  mealType: MealTypeId,
  itemId: string
): DailyDiary {
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    return {
      ...meal,
      plannedItems: meal.plannedItems.filter((p) => p.id !== itemId),
    };
  });

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: new Date().toISOString(),
  };
}

export function confirmPlannedItemAsEaten(
  diary: DailyDiary,
  mealType: MealTypeId,
  plannedItemId: string
): DailyDiary {
  const meal = diary.meals.find((m) => m.mealType === mealType);
  const targetPlanned = meal?.plannedItems.find((p) => p.id === plannedItemId);
  if (!targetPlanned) return diary;

  const now = new Date().toISOString();
  const actualItem: MealItem = {
    ...targetPlanned,
    id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    entryMethod: 'planned_confirmed',
    createdAt: now,
    updatedAt: now,
  };

  const withoutPlanned = removePlannedItemFromMeal(diary, mealType, plannedItemId);
  return addMealItemToDiary(withoutPlanned, mealType, actualItem);
}

export function copyMealFromSourceDiary(
  targetDiary: DailyDiary,
  sourceDiary: DailyDiary,
  mealType: MealTypeId
): DailyDiary {
  const sourceMeal = sourceDiary.meals.find((m) => m.mealType === mealType);
  if (!sourceMeal || sourceMeal.items.length === 0) return targetDiary;

  const now = new Date().toISOString();
  const clonedItems: MealItem[] = sourceMeal.items.map((it, idx) => ({
    ...it,
    id: `item_${Date.now()}_${idx}_${Math.random().toString(36).slice(2, 6)}`,
    entryMethod: 'copied',
    createdAt: now,
    updatedAt: now,
  }));

  const nextMeals = targetDiary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    const nextItems = [...meal.items, ...clonedItems];
    return {
      ...meal,
      status: meal.status === 'PENDING' ? ('IN_PROGRESS' as MealStatus) : meal.status,
      items: nextItems,
      actualItems: nextItems,
    };
  });

  return {
    ...targetDiary,
    meals: nextMeals,
    updatedAt: now,
  };
}

export interface DailyDiarySummary {
  consumed: NutrientValues;
  remainingKcal: number;
  remainingProteinG: number;
  remainingCarbG: number;
  remainingFatG: number;
  energyCompletionPct: number;
  proteinCompletionPct: number;
  carbCompletionPct: number;
  fatCompletionPct: number;
  totalItemsCount: number;
  mealsLoggedCount: number;
  skippedMealsCount: number;
  completedMealsCount: number;
  hasIncompleteMacros: boolean;
  status: NutritionStatusId;
  statusLabel: string;
}

export function summarizeDailyDiary(diary: DailyDiary): DailyDiarySummary {
  // ONLY sum actual consumed items (never plannedItems!)
  const allItems = diary.meals.flatMap((m) => m.items);
  const aggregated = sumNutrients(allItems.map((it) => it.nutrientsSnapshot));
  const consumed = aggregated.totals;
  const target = diary.nutritionTargetSnapshot;

  const consumedProtein = consumed.proteinG ?? 0;
  const consumedCarb = consumed.carbohydrateG ?? 0;
  const consumedFat = consumed.fatG ?? 0;

  const remainingKcal = target.targetEnergy - consumed.energyKcal;
  const remainingProteinG = Math.round((target.proteinTarget - consumedProtein) * 10) / 10;
  const remainingCarbG = Math.round((target.carbohydrateTarget - consumedCarb) * 10) / 10;
  const remainingFatG = Math.round((target.fatTarget - consumedFat) * 10) / 10;

  const pct = (val: number, tgt: number) =>
    tgt > 0 ? Math.round((val / tgt) * 1000) / 10 : 0;

  const energyCompletionPct = pct(consumed.energyKcal, target.targetEnergy);
  const proteinCompletionPct = pct(consumedProtein, target.proteinTarget);
  const carbCompletionPct = pct(consumedCarb, target.carbohydrateTarget);
  const fatCompletionPct = pct(consumedFat, target.fatTarget);

  const mealsLoggedCount = diary.meals.filter((m) => m.items.length > 0).length;
  const skippedMealsCount = diary.meals.filter((m) => m.status === 'SKIPPED').length;
  const completedMealsCount = diary.meals.filter((m) => m.status === 'COMPLETED').length;

  const hasIncompleteMacros =
    allItems.some((it) => it.incompleteMacros) ||
    (allItems.length > 0 &&
      (aggregated.knownCounts.protein < allItems.length ||
        aggregated.knownCounts.carbohydrate < allItems.length ||
        aggregated.knownCounts.fat < allItems.length));

  let status: NutritionStatusId = 'tracking';
  let statusLabel = 'Đang theo dõi';

  if (allItems.length === 0) {
    status = 'no_data';
    statusLabel = 'Chưa có dữ liệu';
  } else if (hasIncompleteMacros && diary.isComplete) {
    status = 'insufficient_data';
    statusLabel = 'Chưa đủ dữ liệu đánh giá';
  } else if (!diary.isComplete) {
    if (energyCompletionPct > 110) {
      status = 'above_target';
      statusLabel = 'Vượt mục tiêu';
    } else {
      status = 'tracking';
      statusLabel = 'Đang theo dõi';
    }
  } else {
    if (energyCompletionPct < 85) {
      status = 'below_target';
      statusLabel = 'Chưa đạt mục tiêu';
    } else if (energyCompletionPct <= 110) {
      status = 'on_target';
      statusLabel = 'Đạt khoảng mục tiêu';
    } else {
      status = 'above_target';
      statusLabel = 'Vượt mục tiêu';
    }
  }

  return {
    consumed,
    remainingKcal,
    remainingProteinG,
    remainingCarbG,
    remainingFatG,
    energyCompletionPct,
    proteinCompletionPct,
    carbCompletionPct,
    fatCompletionPct,
    totalItemsCount: allItems.length,
    mealsLoggedCount,
    skippedMealsCount,
    completedMealsCount,
    hasIncompleteMacros,
    status,
    statusLabel,
  };
}
