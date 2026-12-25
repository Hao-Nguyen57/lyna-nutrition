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
import {
  getDefaultMealPercentagesForTypes,
  resolveMealTypesForProfile,
} from '../nutrition/mealDistribution';
import { DEFAULT_TIMEZONE } from './dateUtils';
import { calculateNutrientsForWeight, sumNutrients } from './portionMath';
import {
  buildMealItemMicronutrientsSnapshot,
  scaleMealItemMicronutrients,
} from '../micronutrients/micronutrientEngine';
import { rescaleLynaDiaryItem } from '../lyna/lynaProductEngine';
import { buildDailyMicronutrientReferenceSnapshot } from '../micronutrients/referenceResolver';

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

export const MEAL_ORDER_BY_COUNT: Record<number, MealTypeId[]> = {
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
    formulaVersion:
      plan.energy.energyBasisSource === 'vdd_2025'
        ? 'vdd-2025-bang5+lyna-v0.4'
        : 'lyna-engine-v0.1',
    bmiEvaluationMode: plan.bmi.evaluationMode,
    bmiClassificationLabel: plan.bmi.displaySummaryLabel,
    bmiAgeMonths: plan.bmi.pediatric?.ageMonths ?? null,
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
    curr.bmi === latest.bmi &&
    curr.bmiEvaluationMode === latest.bmiEvaluationMode &&
    curr.bmiClassificationLabel === latest.bmiClassificationLabel &&
    curr.ree === latest.ree &&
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

export function buildMealTarget(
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

export function reconcileMealTargetsToDailyTotal(
  targets: MealTargetSnapshot[],
  daily: NutritionTargetSnapshot
): MealTargetSnapshot[] {
  if (targets.length === 0) return targets;
  const copy = targets.map((t) => ({ ...t }));
  const sumPct = copy.reduce((s, t) => s + t.percentageOfDay, 0);
  if (Math.abs(sumPct - 100) > 0.5) return copy;

  let maxIdx = 0;
  for (let i = 1; i < copy.length; i++) {
    if (copy[i].targetEnergyKcal > copy[maxIdx].targetEnergyKcal) maxIdx = i;
  }

  const diffKcal =
    daily.targetEnergy - copy.reduce((s, t) => s + t.targetEnergyKcal, 0);
  if (Math.abs(diffKcal) <= copy.length) {
    copy[maxIdx].targetEnergyKcal = Math.max(0, copy[maxIdx].targetEnergyKcal + diffKcal);
  }

  const diffP =
    Math.round((daily.proteinTarget - copy.reduce((s, t) => s + t.proteinTargetG, 0)) * 10) / 10;
  if (Math.abs(diffP) <= 1) {
    copy[maxIdx].proteinTargetG =
      Math.round(Math.max(0, copy[maxIdx].proteinTargetG + diffP) * 10) / 10;
  }

  const diffC =
    Math.round(
      (daily.carbohydrateTarget - copy.reduce((s, t) => s + t.carbohydrateTargetG, 0)) * 10
    ) / 10;
  if (Math.abs(diffC) <= 1) {
    copy[maxIdx].carbohydrateTargetG =
      Math.round(Math.max(0, copy[maxIdx].carbohydrateTargetG + diffC) * 10) / 10;
  }

  const diffF =
    Math.round((daily.fatTarget - copy.reduce((s, t) => s + t.fatTargetG, 0)) * 10) / 10;
  if (Math.abs(diffF) <= 1) {
    copy[maxIdx].fatTargetG =
      Math.round(Math.max(0, copy[maxIdx].fatTargetG + diffF) * 10) / 10;
  }

  return copy;
}

export function createEmptyMealsForProfile(
  profile: UserProfile,
  targetSnapshot: NutritionTargetSnapshot
): Meal[] {
  const mealTypes = resolveMealTypesForProfile(
    profile.mealsPerDay,
    profile.preferredSnackMealTypes
  );
  const pcts =
    profile.mealEnergyPercentages &&
    profile.mealEnergyPercentages.length === mealTypes.length
      ? profile.mealEnergyPercentages
      : getDefaultMealPercentagesForTypes(mealTypes);

  const reconciledTargets = reconcileMealTargetsToDailyTotal(
    mealTypes.map((_, idx) => buildMealTarget(targetSnapshot, pcts[idx] ?? 25)),
    targetSnapshot
  );

  return mealTypes.map((mealType, idx) => {
    const baseTarget = reconciledTargets[idx];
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
    micronutrientReferenceSnapshot: buildDailyMicronutrientReferenceSnapshot(profile),
    isComplete: false,
    createdAt: now,
    updatedAt: now,
  };
}

/**
 * Khi người dùng thay đổi số bữa ăn hoặc tỷ lệ bữa trong hồ sơ:
 * - Nếu là ngày quá khứ (date !== todayStr) hoặc ngày đã hoàn thành (isComplete === true):
 *   GIỮ NGUYÊN hoàn toàn snapshot mục tiêu và cấu trúc bữa ăn lịch sử.
 * - Nếu là ngày hôm nay chưa hoàn thành: giữ nguyên các bữa đã có dữ liệu/trạng thái
 *   và chỉ cập nhật lại tỷ lệ bữa chưa hoàn thành.
 */
export function syncMealsWithProfilePreserveItems(
  diary: DailyDiary,
  profile: UserProfile,
  todayStr?: string
): DailyDiary {
  if (diary.isComplete || (todayStr && diary.date !== todayStr)) {
    return diary;
  }

  const desiredTypes = resolveMealTypesForProfile(
    profile.mealsPerDay,
    profile.preferredSnackMealTypes
  );
  const pcts =
    profile.mealEnergyPercentages &&
    profile.mealEnergyPercentages.length === desiredTypes.length
      ? profile.mealEnergyPercentages
      : getDefaultMealPercentagesForTypes(desiredTypes);

  const reconciledTargets = reconcileMealTargetsToDailyTotal(
    desiredTypes.map((_, idx) =>
      buildMealTarget(diary.nutritionTargetSnapshot, pcts[idx] ?? 25)
    ),
    diary.nutritionTargetSnapshot
  );

  const existingByType = new Map<MealTypeId, Meal>();
  diary.meals.forEach((m) => existingByType.set(m.mealType, m));

  const nextMeals: Meal[] = [];
  desiredTypes.forEach((mealType, idx) => {
    const baseTarget = reconciledTargets[idx];
    const existing = existingByType.get(mealType);
    if (existing) {
      const actualItems = existing.items ?? existing.actualItems ?? [];
      nextMeals.push({
        ...existing,
        archivedFromSchedule: false,
        status:
          existing.archivedFromSchedule
            ? actualItems.length > 0
              ? 'IN_PROGRESS'
              : 'PENDING'
            : existing.status ?? (actualItems.length > 0 ? 'IN_PROGRESS' : 'PENDING'),
        targetSnapshot: existing.status === 'COMPLETED' && !existing.archivedFromSchedule
          ? existing.targetSnapshot
          : baseTarget,
        originalTarget: existing.status === 'COMPLETED' && !existing.archivedFromSchedule
          ? existing.originalTarget
          : { ...baseTarget },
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

  // Giữ lại các bữa cũ có món đã ghi / kế hoạch (khóa phân bổ & gợi ý để không cộng trùng vào tổng ngày)
  existingByType.forEach((leftoverMeal) => {
    const actualItems = leftoverMeal.items ?? leftoverMeal.actualItems ?? [];
    const plannedItems = leftoverMeal.plannedItems ?? [];
    if (actualItems.length > 0 || plannedItems.length > 0) {
      const mTotals = sumNutrients(actualItems.map((it) => it.nutrientsSnapshot)).totals;
      const dailyKcal = diary.nutritionTargetSnapshot.targetEnergy;
      const pctOfDay =
        dailyKcal > 0 ? Math.round((mTotals.energyKcal / dailyKcal) * 1000) / 10 : 0;
      const actualSnapshot: MealTargetSnapshot = {
        targetEnergyKcal: mTotals.energyKcal,
        proteinTargetG: mTotals.proteinG ?? 0,
        carbohydrateTargetG: mTotals.carbohydrateG ?? 0,
        fatTargetG: mTotals.fatG ?? 0,
        percentageOfDay: pctOfDay,
      };
      nextMeals.push({
        ...leftoverMeal,
        status: leftoverMeal.status === 'SKIPPED' ? 'SKIPPED' : 'COMPLETED',
        archivedFromSchedule: true,
        originalTarget: {
          targetEnergyKcal: 0,
          proteinTargetG: 0,
          carbohydrateTargetG: 0,
          fatTargetG: 0,
          percentageOfDay: 0,
        },
        targetSnapshot: actualSnapshot,
        adjustedTarget: null,
        items: actualItems,
        actualItems,
        plannedItems,
      });
    }
  });

  nextMeals.sort(
    (a, b) => ALL_MEAL_ORDER.indexOf(a.mealType) - ALL_MEAL_ORDER.indexOf(b.mealType)
  );

  return {
    ...diary,
    meals: nextMeals,
    micronutrientReferenceSnapshot: buildDailyMicronutrientReferenceSnapshot(profile),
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

let mealItemSeq = 0;

export function createMealItemFromFood(params: {
  food: Food;
  weightG: number;
  quantity: number;
  portionId: string | null;
  portionLabel?: string;
  entryMethod: EntryMethod;
  hydrationLinkId?: string | null;
  plannedItemId?: string | null;
  mealPlanId?: string | null;
}): MealItem {
  const {
    food,
    weightG,
    quantity,
    portionId,
    portionLabel,
    entryMethod,
    hydrationLinkId,
    plannedItemId,
    mealPlanId,
  } = params;
  const nowMs = Date.now();
  const now = new Date(nowMs).toISOString();
  const micro = buildMealItemMicronutrientsSnapshot(food, weightG);
  mealItemSeq += 1;
  return {
    id: `item_${nowMs}_${mealItemSeq}_${Math.random().toString(36).slice(2, 7)}`,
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
    micronutrientsSnapshot: micro.micronutrientsSnapshot,
    waterContentG: micro.waterContentG,
    waterContentStatus: micro.waterContentStatus,
    micronutrientDataVersion: micro.micronutrientDataVersion,
    hydrationLinkId: hydrationLinkId ?? null,
    plannedItemId: plannedItemId ?? null,
    mealPlanId: mealPlanId ?? null,
    entryMethod,
    createdAt: now,
    updatedAt: now,
  };
}

export function canAddFoodToMeal(
  diary: DailyDiary,
  mealType: MealTypeId
): { ok: boolean; error?: string } {
  if (diary.isComplete) {
    return {
      ok: false,
      error: 'Nhật ký ngày này đã hoàn thành. Hãy mở lại ngày trước khi thêm món.',
    };
  }
  const existing = diary.meals.find((m) => m.mealType === mealType);
  if (existing?.status === 'COMPLETED') {
    return {
      ok: false,
      error: `${existing.label} đã hoàn thành. Hãy bấm "Mở lại bữa" trước khi ghi thêm món.`,
    };
  }
  if (existing?.status === 'SKIPPED') {
    return {
      ok: false,
      error: `${existing.label} đang ở trạng thái bỏ bữa. Hãy khôi phục bữa ăn trước khi ghi thêm món.`,
    };
  }
  return { ok: true };
}

/**
 * Thêm món vào bữa (thực tế đã tiêu thụ), có chống trùng lặp do bấm đúp trong vòng 2 giây
 * (trừ khi allowRapidDuplicate=true hoặc có hydrationLinkId riêng biệt)
 * và chặn ghi vào bữa đã hoàn thành (COMPLETED) hoặc đã bỏ (SKIPPED).
 */
export function addMealItemToDiary(
  diary: DailyDiary,
  mealType: MealTypeId,
  newItem: MealItem,
  options?: { allowRapidDuplicate?: boolean }
): DailyDiary {
  const eligibility = canAddFoodToMeal(diary, mealType);
  if (!eligibility.ok) {
    return diary;
  }

  // If adding directly to an on-demand snack meal not yet in diary.meals, create it atomically
  const workingDiary = diary.meals.some((m) => m.mealType === mealType)
    ? diary
    : addSnackMealToDiary(diary, mealType);

  const nowMs = Date.now();
  const nextMeals = workingDiary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;

    // Idempotency guard for v0.4 MealPlan confirmations (never duplicate same plannedItemId!)
    if (
      newItem.plannedItemId &&
      meal.items.some((existing) => existing.plannedItemId === newItem.plannedItemId)
    ) {
      return meal;
    }

    if (!options?.allowRapidDuplicate) {
      const isRapidDuplicate = meal.items.some((existing) => {
        if (
          newItem.hydrationLinkId &&
          existing.hydrationLinkId &&
          newItem.hydrationLinkId !== existing.hydrationLinkId
        ) {
          return false;
        }
        const diffMs = nowMs - new Date(existing.createdAt).getTime();
        return (
          diffMs >= 0 &&
          diffMs < 2000 &&
          existing.foodId === newItem.foodId &&
          existing.weightG === newItem.weightG
        );
      });
      if (isRapidDuplicate) return meal;
    }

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
    ...workingDiary,
    meals: nextMeals,
    updatedAt: new Date().toISOString(),
  };
}

export function attachPlannedItemLinkToMealItem(
  diary: DailyDiary,
  mealType: MealTypeId,
  itemId: string,
  plannedItemId: string | null,
  mealPlanId?: string | null
): DailyDiary {
  const now = new Date().toISOString();
  return {
    ...diary,
    meals: diary.meals.map((meal) => {
      if (meal.mealType !== mealType) return meal;
      const nextItems = meal.items.map((it) =>
        it.id === itemId
          ? {
              ...it,
              plannedItemId,
              mealPlanId: mealPlanId ?? it.mealPlanId ?? null,
              updatedAt: now,
            }
          : it
      );
      return { ...meal, items: nextItems, actualItems: nextItems };
    }),
    updatedAt: now,
  };
}

export function updateMealItemWeight(
  diary: DailyDiary,
  mealType: MealTypeId,
  itemId: string,
  newWeightG: number,
  nutrientsPer100g?: NutrientValues,
  food?: Food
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

      const scaledMicro = scaleMealItemMicronutrients(it, safeWeight, food);

      return {
        ...it,
        weightG: safeWeight,
        quantity: safeWeight,
        portionId: null,
        portionLabelSnapshot: undefined,
        nutrientsSnapshot: nextNutrients,
        ...scaledMicro,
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

/**
 * Updates servings of a logged Lyna product item in DailyDiary.
 * Recalculates macros, verified micronutrients, and fatty acids proportionally from the product spec
 * without mutating other items or breaking 1:1 links.
 */
export function updateLynaMealItemServings(
  diary: DailyDiary,
  mealType: MealTypeId,
  itemId: string,
  newServings: number
): DailyDiary {
  if (!Number.isFinite(newServings) || newServings <= 0) return diary;
  const now = new Date().toISOString();
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    const nextItems = meal.items.map((it) => {
      if (it.id !== itemId || !it.lynaProductSnapshot) return it;
      return rescaleLynaDiaryItem(it, newServings);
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
  const nextMeals = diary.meals
    .map((meal) => {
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
    })
    .filter(
      (meal) =>
        !(
          meal.archivedFromSchedule &&
          meal.items.length === 0 &&
          (!meal.plannedItems || meal.plannedItems.length === 0)
        )
    );

  return {
    ...diary,
    meals: nextMeals,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Nhân bản một món ăn cụ thể trong cùng bữa (thao tác sao chép chủ động của người dùng).
 */
export function duplicateMealItemInDiary(
  diary: DailyDiary,
  mealType: MealTypeId,
  itemId: string
): DailyDiary {
  const now = new Date().toISOString();
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    const source = meal.items.find((it) => it.id === itemId);
    if (!source) return meal;
    const cloned: MealItem = {
      ...source,
      id: `item_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      hydrationLinkId: null,
      entryMethod: 'copied',
      createdAt: now,
      updatedAt: now,
    };
    const nextItems = [...meal.items, cloned];
    return {
      ...meal,
      status: meal.status === 'PENDING' ? ('IN_PROGRESS' as MealStatus) : meal.status,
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
  activeScheduleMealsCount: number;
  mealsLoggedCount: number;
  skippedMealsCount: number;
  completedMealsCount: number;
  hasIncompleteMacros: boolean;
  incompleteMacroFields: {
    protein: boolean;
    carbohydrate: boolean;
    fat: boolean;
  };
  incompleteMacroKcal: number;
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

  const activeScheduleMeals = diary.meals.filter((m) => !m.archivedFromSchedule);
  const activeScheduleMealsCount = activeScheduleMeals.length;
  const mealsLoggedCount = activeScheduleMeals.filter((m) => m.items.length > 0).length;
  const skippedMealsCount = activeScheduleMeals.filter((m) => m.status === 'SKIPPED').length;
  const completedMealsCount = activeScheduleMeals.filter((m) => m.status === 'COMPLETED').length;

  const incompleteMacroFields = {
    protein: allItems.some((it) => it.nutrientsSnapshot.proteinG === null),
    carbohydrate: allItems.some((it) => it.nutrientsSnapshot.carbohydrateG === null),
    fat: allItems.some((it) => it.nutrientsSnapshot.fatG === null),
  };
  const incompleteMacroItems = allItems.filter(
    (it) =>
      it.incompleteMacros ||
      it.nutrientsSnapshot.proteinG === null ||
      it.nutrientsSnapshot.carbohydrateG === null ||
      it.nutrientsSnapshot.fatG === null
  );
  const hasIncompleteMacros = incompleteMacroItems.length > 0;
  const incompleteMacroKcal = incompleteMacroItems.reduce(
    (s, it) => s + (it.nutrientsSnapshot.energyKcal || 0),
    0
  );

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
    activeScheduleMealsCount,
    mealsLoggedCount,
    skippedMealsCount,
    completedMealsCount,
    hasIncompleteMacros,
    incompleteMacroFields,
    incompleteMacroKcal,
    status,
    statusLabel,
  };
}

export function replaceMealItemInDiary(
  diary: DailyDiary,
  mealType: MealTypeId,
  oldItemId: string,
  newItem: MealItem
): DailyDiary {
  const now = new Date().toISOString();
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    if (meal.status === 'SKIPPED') return meal;
    const nextItems = meal.items.map((it) => (it.id === oldItemId ? newItem : it));
    return {
      ...meal,
      status: meal.status === 'PENDING' ? ('IN_PROGRESS' as MealStatus) : meal.status,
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

export function attachHydrationLinkToMealItem(
  diary: DailyDiary,
  mealType: MealTypeId,
  itemId: string,
  hydrationLinkId: string | null
): DailyDiary {
  const now = new Date().toISOString();
  const nextMeals = diary.meals.map((meal) => {
    if (meal.mealType !== mealType) return meal;
    const nextItems = meal.items.map((it) =>
      it.id === itemId ? { ...it, hydrationLinkId, updatedAt: now } : it
    );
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
