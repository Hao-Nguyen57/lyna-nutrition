import { getCategoryLabelV2 } from '../../data/foodCategoriesV2';
import { getFoodMicronutrientProfile } from '../../data/foodMicronutrientsV3';
import {
  MICRONUTRIENT_DEFINITION_MAP,
  MICRONUTRIENT_DEFINITIONS,
  PRIMARY_MICRONUTRIENT_IDS,
} from '../../data/micronutrientDefinitions';
import {
  CustomRecipe,
  DailyDiary,
  Meal,
  MealItem,
  MealTargetSnapshot,
  MealTypeId,
  NutritionTargetSnapshot,
  RedistributionMode,
  UnallocatedNutrientSummary,
  UserFoodPreferences,
} from '../../types/diary';
import { Food, NutrientValues } from '../../types/food';
import {
  MealPlan,
  MealPlanDay,
  MealPlanDaySummary,
  MealPlanRepetitionMode,
  PlannedFoodSnapshot,
  PlannedItemPortion,
  PlannedMeal,
  PlannedMealItem,
  SwapCandidatePreview,
} from '../../types/mealPlan';
import { MicronutrientId } from '../../types/micronutrients';
import { NutritionPlanSummary } from '../../types/nutrition';
import { UserProfile } from '../../types/user';
import { shiftDateString } from '../diary/dateUtils';
import {
  buildMealTarget,
  MEAL_ORDER_BY_COUNT,
  MEAL_TYPE_LABELS,
  reconcileMealTargetsToDailyTotal,
} from '../diary/diaryEngine';
import { calculateNutrientsForWeight, sumNutrients } from '../diary/portionMath';
import { isFoodSuitableForMealType, isSnackMealType } from '../diary/recommendationEngine';
import {
  getMealMaxKcalCap,
  isMainMealType,
  normalizeCustomPercentages,
} from '../diary/redistributionEngine';
import { buildMealItemMicronutrientsSnapshot } from '../micronutrients/micronutrientEngine';
import { buildDailyMicronutrientReferenceSnapshot } from '../micronutrients/referenceResolver';
import { getDefaultMealPercentages } from '../nutrition';
import {
  classifyFoodKind,
  customRecipeToPlannerFood,
  getAllergenTagsForFood,
  passesStrictPlannerSafety,
  passesStrictRecipeSafety,
} from './allergySafety';

export const MEAL_PLAN_VERSION = '1.0.0';

let plannerItemSeq = 0;

function nextStableItemId(prefix = 'planitem'): string {
  plannerItemSeq += 1;
  return `${prefix}_${Date.now()}_${plannerItemSeq}_${Math.random().toString(36).slice(2, 7)}`;
}

function r1(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val * 10) / 10;
}

function r0(val: number): number {
  if (!Number.isFinite(val)) return 0;
  return Math.round(val);
}

function roundToStep(val: number, step: number): number {
  return Math.max(step, Math.round(val / step) * step);
}

function formatPortionLabel(food: Food, weightG: number): PlannedItemPortion {
  const safeWeight = Math.max(10, Math.round(weightG * 10) / 10);
  const basePortion = food.portions[0];
  if (basePortion && basePortion.weightG > 0) {
    const qty = Math.round((safeWeight / basePortion.weightG) * 10) / 10;
    return {
      weightG: safeWeight,
      quantity: qty > 0 ? qty : 1,
      portionId: basePortion.id,
      portionLabel: qty > 0 ? `~${qty} × ${basePortion.label}` : `${safeWeight} g`,
    };
  }
  return {
    weightG: safeWeight,
    quantity: safeWeight,
    portionId: null,
    portionLabel: `${safeWeight} g`,
  };
}

export function buildPlannedFoodSnapshot(
  food: Food,
  recipe?: CustomRecipe | null
): PlannedFoodSnapshot {
  const microProfile = food.isCustom ? null : getFoodMicronutrientProfile(food.id);
  return {
    id: food.id,
    name: food.name,
    category: food.category,
    categoryLabel: getCategoryLabelV2(food.category),
    preparationState: food.preparationState,
    kind: classifyFoodKind(food, Boolean(recipe)),
    nutrientsPer100g: { ...food.nutrientsPer100g },
    source: food.source,
    dataVersion: food.dataVersion,
    verificationStatus: food.verificationStatus,
    ingredients: recipe
      ? recipe.ingredients.map((i) => ({
          foodId: i.foodId,
          foodName: i.foodName,
          weightG: i.weightG,
        }))
      : undefined,
    allergenTags: getAllergenTagsForFood(food),
    micronutrientSourceRecordId: microProfile?.recordId ?? null,
  };
}

export function createPlannedItemFromFood(params: {
  food: Food;
  weightG: number;
  portionLabel?: string | null;
  portionId?: string | null;
  quantity?: number;
  recipe?: CustomRecipe | null;
  locked?: boolean;
  stableItemId?: string;
}): PlannedMealItem {
  const { food, weightG, recipe, locked = false, stableItemId } = params;
  const safeWeight = Math.max(1, Math.round(weightG * 10) / 10);
  const defaultPortion = formatPortionLabel(food, safeWeight);
  const portion: PlannedItemPortion = {
    weightG: safeWeight,
    quantity: params.quantity ?? defaultPortion.quantity,
    portionId: params.portionId !== undefined ? params.portionId : defaultPortion.portionId,
    portionLabel:
      params.portionLabel !== undefined ? params.portionLabel : defaultPortion.portionLabel,
  };
  const nutritionSnapshot = calculateNutrientsForWeight(food.nutrientsPer100g, safeWeight);
  const micro = buildMealItemMicronutrientsSnapshot(food, safeWeight);

  return {
    stableItemId: stableItemId ?? nextStableItemId(),
    foodId: food.id,
    recipeId: recipe?.id ?? null,
    foodSnapshot: buildPlannedFoodSnapshot(food, recipe),
    portion,
    nutritionSnapshot,
    incompleteMacros:
      nutritionSnapshot.proteinG === null ||
      nutritionSnapshot.carbohydrateG === null ||
      nutritionSnapshot.fatG === null,
    micronutrientsSnapshot: micro.micronutrientsSnapshot,
    waterContentG: micro.waterContentG,
    waterContentStatus: micro.waterContentStatus,
    micronutrientDataVersion: micro.micronutrientDataVersion,
    locked,
    diaryEntryId: null,
    linkedDiaryDate: null,
    linkedDiaryMealType: null,
    linkedConfirmedAt: null,
  };
}

/**
 * Computes meal-level planned totals from a PlannedMeal's items.
 */
export function sumPlannedMealNutrients(items: PlannedMealItem[]): {
  totals: NutrientValues;
  hasIncompleteMacros: boolean;
} {
  const agg = sumNutrients(items.map((it) => it.nutritionSnapshot));
  const hasIncompleteMacros = items.some((it) => Boolean(it.incompleteMacros));
  return { totals: agg.totals, hasIncompleteMacros };
}

/**
 * Water-filling capped allocator matching v0.2 redistributionEngine.ts rules.
 */
function allocatePlanKcalWithCaps(
  totalKcal: number,
  slots: Array<{ key: MealTypeId; weight: number; headroom: number }>
): { allocated: Record<string, number>; unallocated: number } {
  const allocated: Record<string, number> = {};
  slots.forEach((s) => {
    allocated[s.key] = 0;
  });

  let remaining = Math.max(0, totalKcal);
  let active = slots.filter((s) => s.headroom > 0.01 && s.weight > 0);

  for (let iter = 0; iter < slots.length + 2 && remaining > 0.05 && active.length > 0; iter++) {
    const weightSum = active.reduce((s, a) => s + a.weight, 0);
    if (weightSum <= 0) break;

    let distributed = 0;
    const nextActive: typeof active = [];

    for (const slot of active) {
      const desired = (slot.weight / weightSum) * remaining;
      const room = Math.max(0, slot.headroom - allocated[slot.key]);
      const grant = Math.min(desired, room);
      allocated[slot.key] += grant;
      distributed += grant;
      if (room - grant > 0.05) {
        nextActive.push(slot);
      }
    }

    remaining = Math.max(0, remaining - distributed);
    active = nextActive;
    if (distributed < 0.01) break;
  }

  return { allocated, unallocated: Math.max(0, remaining) };
}

function derivePlanMacrosForKcal(
  kcalBudget: number,
  targetP: number,
  targetC: number,
  targetF: number
): { p: number; c: number; f: number } {
  if (kcalBudget <= 0) return { p: 0, c: 0, f: 0 };
  const totalMacroKcal = targetP * 4 + targetC * 4 + targetF * 9;
  if (totalMacroKcal <= 0.1) return { p: 0, c: 0, f: 0 };
  const scale = Math.min(1, kcalBudget / totalMacroKcal);
  let p = r1(targetP * scale);
  let c = r1(targetC * scale);
  let f = r1(targetF * scale);
  const diffKcal = kcalBudget - (p * 4 + c * 4 + f * 9);
  if (Math.abs(diffKcal) >= 2 && scale < 0.999) {
    if (targetC > 0) {
      c = r1(Math.min(targetC, Math.max(0, c + diffKcal / 4)));
    } else if (targetP > 0) {
      p = r1(Math.min(targetP, Math.max(0, p + diffKcal / 4)));
    }
  }
  return { p, c, f };
}

/**
 * Recomputes meal targets for a MealPlanDay using the exact v0.2 Smart Redistribution rules:
 * - Skipped meals keep their `originalTarget` & `items` untouched (for restore), but are excluded from active allocation.
 * - Active meals receive capped redistribution based on `redistributionMode` (`SMART_BALANCE`, `MAIN_MEAL_PRIORITY`, `CUSTOM_DISTRIBUTION`).
 * - Respects locked items' energy floor and v0.2 meal safety caps (`getMealMaxKcalCap`).
 * - Surfaces `unallocatedNutrients` and `redistributionWarnings` whenever caps prevent full allocation.
 */
export function recomputePlanDayRedistribution(day: MealPlanDay): MealPlanDay {
  const activeMeals = day.meals.filter((m) => m.status === 'active');
  const skippedMeals = day.meals.filter((m) => m.status === 'skipped');
  const dailyTarget = day.targetSnapshot;
  const warnings: string[] = [];

  if (activeMeals.length === 0) {
    warnings.push(
      'Tất cả bữa ăn trong ngày này đang ở trạng thái bỏ bữa. Hãy khôi phục ít nhất một bữa để phân bổ kế hoạch.'
    );
    return {
      ...day,
      meals: day.meals.map((m) => ({
        ...m,
        adjustedTarget: null,
        targetSnapshot: m.originalTarget,
      })),
      unallocatedNutrients: {
        energyKcal: dailyTarget.targetEnergy,
        proteinG: dailyTarget.proteinTarget,
        carbohydrateG: dailyTarget.carbohydrateTarget,
        fatG: dailyTarget.fatTarget,
      },
      redistributionWarnings: warnings,
    };
  }

  // If no meal is skipped and mode is SMART_BALANCE without custom percentages, keep exact original targets!
  const hasSkipped = skippedMeals.length > 0;
  if (!hasSkipped && day.redistributionMode === 'SMART_BALANCE') {
    return {
      ...day,
      meals: day.meals.map((m) => ({
        ...m,
        adjustedTarget: null,
        targetSnapshot: m.originalTarget,
      })),
      unallocatedNutrients: {
        energyKcal: 0,
        proteinG: 0,
        carbohydrateG: 0,
        fatG: 0,
      },
      redistributionWarnings: [],
    };
  }

  const eligibleTypes = activeMeals.map((m) => m.mealType);
  const customPcts =
    day.redistributionMode === 'CUSTOM_DISTRIBUTION'
      ? normalizeCustomPercentages(eligibleTypes, day.customRedistributionPercentages)
      : null;

  // Build weights according to v0.2 redistribution mode
  const weightMap: Record<string, number> = {};
  for (const m of activeMeals) {
    if (day.redistributionMode === 'CUSTOM_DISTRIBUTION' && customPcts) {
      weightMap[m.mealType] = customPcts[m.mealType] ?? 0;
    } else if (day.redistributionMode === 'MAIN_MEAL_PRIORITY') {
      const main = isMainMealType(m.mealType);
      weightMap[m.mealType] = main
        ? Math.max(20, m.originalTarget.percentageOfDay) * 1.5
        : Math.max(5, m.originalTarget.percentageOfDay) * 0.55;
    } else {
      weightMap[m.mealType] = Math.max(5, m.originalTarget.percentageOfDay);
    }
  }

  // Respect locked items floor inside each active meal + v0.2 meal cap
  const lockedByMeal: Record<string, { kcal: number; p: number; c: number; f: number }> = {};
  let totalLockedKcal = 0;
  for (const m of activeMeals) {
    const lockedItems = m.items.filter((it) => it.locked);
    const agg = sumPlannedMealNutrients(lockedItems).totals;
    lockedByMeal[m.mealType] = {
      kcal: agg.energyKcal,
      p: agg.proteinG ?? 0,
      c: agg.carbohydrateG ?? 0,
      f: agg.fatG ?? 0,
    };
    totalLockedKcal += agg.energyKcal;
  }

  const remainingToAllocateKcal = Math.max(0, dailyTarget.targetEnergy - totalLockedKcal);
  if (totalLockedKcal > dailyTarget.targetEnergy + 25) {
    warnings.push(
      `Tổng các món đã khóa (${Math.round(totalLockedKcal)} kcal) đang vượt mục tiêu ngày (${dailyTarget.targetEnergy} kcal). Hãy mở khóa hoặc giảm khẩu phần nếu muốn khớp mục tiêu.`
    );
  }

  const slots = activeMeals.map((m) => {
    // Reuse v0.2 getMealMaxKcalCap via lightweight Meal-shaped adapter
    const capKcal = getMealMaxKcalCap(
      { mealType: m.mealType } as Meal,
      dailyTarget,
      activeMeals.length
    );
    const lockedKcal = lockedByMeal[m.mealType].kcal;
    const headroom = Math.max(0, capKcal - lockedKcal);
    return {
      key: m.mealType,
      weight: weightMap[m.mealType] ?? 0,
      headroom,
    };
  });

  const { allocated, unallocated } = allocatePlanKcalWithCaps(remainingToAllocateKcal, slots);

  let allocatedTotalKcal = 0;
  let allocatedTotalP = 0;
  let allocatedTotalC = 0;
  let allocatedTotalF = 0;

  const updatedMeals: PlannedMeal[] = day.meals.map((m) => {
    if (m.status === 'skipped') {
      return {
        ...m,
        adjustedTarget: null,
        targetSnapshot: m.originalTarget,
      };
    }

    const mealTotalKcal = r0(lockedByMeal[m.mealType].kcal + (allocated[m.mealType] ?? 0));
    const derived = derivePlanMacrosForKcal(
      mealTotalKcal,
      dailyTarget.proteinTarget,
      dailyTarget.carbohydrateTarget,
      dailyTarget.fatTarget
    );

    const pct =
      dailyTarget.targetEnergy > 0
        ? r1((mealTotalKcal / dailyTarget.targetEnergy) * 100)
        : 0;

    const adj: MealTargetSnapshot = {
      targetEnergyKcal: mealTotalKcal,
      proteinTargetG: derived.p,
      carbohydrateTargetG: derived.c,
      fatTargetG: derived.f,
      percentageOfDay: pct,
    };

    allocatedTotalKcal += adj.targetEnergyKcal;
    allocatedTotalP += adj.proteinTargetG;
    allocatedTotalC += adj.carbohydrateTargetG;
    allocatedTotalF += adj.fatTargetG;

    return {
      ...m,
      adjustedTarget: adj,
      targetSnapshot: adj,
    };
  });

  const unallocatedKcal = Math.max(0, r0(unallocated));
  const unallocatedNutrients: UnallocatedNutrientSummary = {
    energyKcal: unallocatedKcal,
    proteinG: Math.max(0, r1(dailyTarget.proteinTarget - allocatedTotalP)),
    carbohydrateG: Math.max(0, r1(dailyTarget.carbohydrateTarget - allocatedTotalC)),
    fatG: Math.max(0, r1(dailyTarget.fatTarget - allocatedTotalF)),
  };

  if (unallocatedKcal > 0) {
    warnings.push(
      activeMeals.length === 1
        ? `Chỉ còn 1 bữa hoạt động nên hệ thống giới hạn khẩu phần an toàn (${allocatedTotalKcal} kcal) và giữ ${unallocatedKcal} kcal ở mục chưa phân bổ thay vì dồn quá nhiều vào một bữa.`
        : `Không thể phân bổ hết ${unallocatedKcal} kcal vào các bữa còn lại do chạm trần an toàn từng bữa. Bạn có thể khôi phục bữa đã bỏ hoặc điều chỉnh kế hoạch.`
    );
  }

  return {
    ...day,
    customRedistributionPercentages: customPcts,
    meals: updatedMeals,
    unallocatedNutrients,
    redistributionWarnings: warnings,
  };
}

// --- Dish & Combo Selection Helpers (Vietnamese-first, real catalog foods only) ---

const BOWL_OR_PLATE_DISH_IDS = new Set([
  'pho-bo-tai-chin',
  'bun-bo-hue',
  'hu-tieu-thit',
  'banh-mi-thit',
  'banh-cuon-nhan-thit',
  'xoi-ga-xe',
  'chao-thit-bam',
  'com-tam-suon-bi-cha',
  'bun-thit-nuong',
]);

const MAIN_STARCH_IDS = new Set([
  'com-trang',
  'com-gao-lut',
  'bun-tuoi',
  'banh-pho-tuoi',
  'khoai-lang-luoc',
  'khoai-tay-luoc',
  'banh-mi-nguyen-cam',
]);

const MAIN_PROTEIN_IDS = new Set([
  'uc-ga-luoc-chin',
  'dui-ga-bo-da-chin',
  'thit-nac-heo-luoc',
  'thit-bo-xao-chin',
  'suon-cot-let-nuong',
  'thit-vit-bo-da-chin',
  'ca-ro-phi-chin',
  'ca-hoi-ap-chao',
  'ca-thu-chin',
  'ca-loc-hap',
  'tom-luoc-chin',
  'muc-ong-chin',
  'ngao-ngheu-luoc',
  'trung-ga-luoc',
  'trung-op-la',
  'dau-phu-trang',
  'dau-hu-chien',
  'thit-kho-trung',
  'ca-kho-to',
  'ca-ngu-ngam-nuoc-dong-hop',
]);

const MAIN_VEG_OR_SOUP_IDS = new Set([
  'canh-chua-ca',
  'canh-cai-thit-bam',
  'rau-muong-xao-toi',
  'rau-muong-luoc',
  'bong-cai-xanh-luoc',
  'cai-bo-xoi-luoc',
  'ca-rot-luoc',
  'dua-chuot-tuoi',
  'ca-chua-tuoi',
]);

function getRealisticPortionBounds(food: Food, mealType: MealTypeId): { minG: number; maxG: number; stepG: number } {
  const snack = isSnackMealType(mealType);
  if (food.id.startsWith('recipe_')) {
    const base = food.portions[0]?.weightG ?? 250;
    return {
      minG: Math.max(60, Math.round(base * 0.5)),
      maxG: Math.min(650, Math.round(base * 1.6)),
      stepG: 10,
    };
  }
  if (food.category === 'legumes_nuts' && food.nutrientsPer100g.energyKcal > 400) {
    return { minG: 15, maxG: snack ? 35 : 40, stepG: 5 };
  }
  if (food.id === 'whey-protein-powder') return { minG: 25, maxG: 40, stepG: 5 };
  if (food.id === 'banh-quy-yen-mach') return { minG: 20, maxG: 50, stepG: 10 };
  if (food.id === 'banh-mi-thit') return { minG: 120, maxG: 240, stepG: 10 };
  if (food.id === 'xoi-ga-xe' || food.id === 'xoi-nep-trang') return { minG: 140, maxG: 280, stepG: 10 };
  if (
    ['pho-bo-tai-chin', 'bun-bo-hue', 'hu-tieu-thit', 'chao-thit-bam', 'canh-chua-ca', 'canh-cai-thit-bam'].includes(
      food.id
    )
  ) {
    return { minG: 250, maxG: 600, stepG: 10 };
  }
  if (['com-tam-suon-bi-cha', 'bun-thit-nuong', 'banh-cuon-nhan-thit'].includes(food.id)) {
    return { minG: 200, maxG: 460, stepG: 10 };
  }
  if (food.category === 'vegetables') return { minG: 80, maxG: 200, stepG: 10 };
  if (food.category === 'fruits') return { minG: 80, maxG: snack ? 220 : 250, stepG: 10 };
  if (food.category === 'dairy') return { minG: 100, maxG: snack ? 250 : 300, stepG: 10 };
  if (food.category === 'eggs') return { minG: 50, maxG: snack ? 120 : 180, stepG: 10 };
  if (food.category === 'beverages') return { minG: 150, maxG: 300, stepG: 10 };
  if (food.category === 'grains_starch') return { minG: 60, maxG: snack ? 180 : 380, stepG: 10 };
  return { minG: 50, maxG: snack ? 180 : 280, stepG: 10 };
}

function sizeFoodToKcalBudget(food: Food, targetKcal: number, mealType: MealTypeId): number {
  const kcal100 = Math.max(10, food.nutrientsPer100g.energyKcal);
  const { minG, maxG, stepG } = getRealisticPortionBounds(food, mealType);
  const rawG = (Math.max(40, targetKcal) / kcal100) * 100;
  return Math.max(minG, Math.min(maxG, roundToStep(rawG, stepG)));
}

function collectSafePlannerCatalog(
  allFoods: Food[],
  customRecipes: CustomRecipe[],
  preferences: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'>
): {
  foods: Food[];
  recipeByFoodId: Map<string, CustomRecipe>;
} {
  const recipeByFoodId = new Map<string, CustomRecipe>();
  const safeFoods: Food[] = [];

  for (const food of allFoods) {
    if (food.category === 'seasonings' || food.category === 'fats_oils') continue;
    if (food.nutrientsPer100g.energyKcal <= 10) continue;
    if (
      food.preparationState === 'raw' &&
      food.category !== 'fruits' &&
      food.category !== 'vegetables'
    ) {
      continue;
    }
    if (!passesStrictPlannerSafety(food, preferences)) continue;
    safeFoods.push(food);
  }

  for (const recipe of customRecipes) {
    if (recipe.perServingNutrients.energyKcal <= 10) continue;
    if (!passesStrictRecipeSafety(recipe, allFoods, preferences)) continue;
    const adapted = customRecipeToPlannerFood(recipe);
    recipeByFoodId.set(adapted.id, recipe);
    safeFoods.push(adapted);
  }

  return { foods: safeFoods, recipeByFoodId };
}

function scoreCandidateForSlot(params: {
  food: Food;
  targetKcal: number;
  targetP: number;
  targetC: number;
  targetF: number;
  mealType: MealTypeId;
  usageCounts: Map<string, number>;
  recentDayFoodIds: Set<string>;
  sameDayFoodIds: Set<string>;
  favoriteFoodIds: string[];
  repetitionMode: MealPlanRepetitionMode;
  dayIndex: number;
}): { weightG: number; score: number } {
  const {
    food,
    targetKcal,
    targetP,
    targetC,
    targetF,
    mealType,
    usageCounts,
    recentDayFoodIds,
    sameDayFoodIds,
    favoriteFoodIds,
    repetitionMode,
    dayIndex,
  } = params;

  const weightG = sizeFoodToKcalBudget(food, targetKcal, mealType);
  const nut = calculateNutrientsForWeight(food.nutrientsPer100g, weightG);
  const p = nut.proteinG ?? 0;
  const c = nut.carbohydrateG ?? 0;
  const f = nut.fatG ?? 0;

  let score = 100;

  // Calorie fit
  const kcalErr = Math.abs(nut.energyKcal - targetKcal) / Math.max(120, targetKcal);
  score -= kcalErr * 48;

  // Macro alignment
  if (targetP > 0) {
    const pErr = Math.abs(p - targetP) / Math.max(12, targetP);
    score -= Math.min(1.5, pErr) * 22;
  }
  if (targetC > 0) {
    const cErr = Math.abs(c - targetC) / Math.max(20, targetC);
    score -= Math.min(1.5, cErr) * 16;
  }
  if (targetF > 0) {
    const fErr = Math.abs(f - targetF) / Math.max(10, targetF);
    score -= Math.min(1.5, fErr) * 16;
  }

  // Prefer Vietnamese dishes and user recipes when appropriate
  if (food.category === 'vietnamese_dishes') score += 12;
  if (favoriteFoodIds.includes(food.id)) score += 10;

  // Variety vs Allow Repeat controls
  const usedCount = usageCounts.get(food.id) ?? 0;
  if (sameDayFoodIds.has(food.id)) {
    score -= 45; // Avoid eating the exact same dish twice in the same day
  }
  if (repetitionMode === 'variety') {
    if (recentDayFoodIds.has(food.id)) score -= 35;
    score -= usedCount * 22;
    // Deterministic slight day-index rotation so consecutive days explore diverse ties
    const hash = Array.from(food.id).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    score += ((hash + dayIndex * 17) % 11) * 0.6;
  } else {
    // Allow repeat: modest penalty only after 3+ repeats so meal prep stays practical yet not monotonous
    if (usedCount >= 3) score -= (usedCount - 2) * 14;
    if (usedCount === 1 || usedCount === 2) score += 4;
  }

  return { weightG, score };
}

function buildItemsForActiveMeal(params: {
  meal: PlannedMeal;
  safeFoods: Food[];
  recipeByFoodId: Map<string, CustomRecipe>;
  preferences: Pick<UserFoodPreferences, 'favoriteFoodIds' | 'dietaryPreferences' | 'excludedFoodIds'>;
  repetitionMode: MealPlanRepetitionMode;
  usageCounts: Map<string, number>;
  recentDayFoodIds: Set<string>;
  sameDayFoodIds: Set<string>;
  dayIndex: number;
}): {
  items: PlannedMealItem[];
  needsMoreFoods: boolean;
  emptyReason: string | null;
} {
  const {
    meal,
    safeFoods,
    recipeByFoodId,
    preferences,
    repetitionMode,
    usageCounts,
    recentDayFoodIds,
    sameDayFoodIds,
    dayIndex,
  } = params;

  const lockedItems = meal.items.filter((it) => it.locked);
  const lockedTotals = sumPlannedMealNutrients(lockedItems).totals;
  const target = meal.targetSnapshot;

  const remKcal = target.targetEnergyKcal - lockedTotals.energyKcal;
  const remP = Math.max(0, target.proteinTargetG - (lockedTotals.proteinG ?? 0));
  const remC = Math.max(0, target.carbohydrateTargetG - (lockedTotals.carbohydrateG ?? 0));
  const remF = Math.max(0, target.fatTargetG - (lockedTotals.fatG ?? 0));

  // If locked items already fill or exceed the meal target, keep locked items only!
  if (lockedItems.length > 0 && remKcal < 70) {
    return {
      items: lockedItems,
      needsMoreFoods: false,
      emptyReason: null,
    };
  }

  const suitable = safeFoods.filter((f) => isFoodSuitableForMealType(f, meal.mealType));
  if (suitable.length === 0) {
    const hasPrefs = (preferences.dietaryPreferences?.length ?? 0) > 0;
    return {
      items: lockedItems,
      needsMoreFoods: true,
      emptyReason: hasPrefs
        ? `Không tìm thấy thực phẩm phù hợp cho ${meal.label} sau khi áp dụng bộ lọc dị ứng/chế độ ăn hiện tại. Bạn có thể chủ động thêm món từ thư viện hoặc điều chỉnh bộ lọc.`
        : `Thư viện hiện chưa có món phù hợp cho ${meal.label}. Bạn có thể chủ động thêm món từ thư viện.`,
    };
  }

  const addedItems: PlannedMealItem[] = [];
  const usedInThisMeal = new Set<string>(lockedItems.map((it) => it.foodId));

  const pickBest = (
    pool: Food[],
    slotKcal: number,
    slotP: number,
    slotC: number,
    slotF: number
  ): { food: Food; weightG: number } | null => {
    const filtered = pool.filter((f) => !usedInThisMeal.has(f.id));
    if (filtered.length === 0) return null;
    let best: { food: Food; weightG: number; score: number } | null = null;
    for (const food of filtered) {
      const res = scoreCandidateForSlot({
        food,
        targetKcal: slotKcal,
        targetP: slotP,
        targetC: slotC,
        targetF: slotF,
        mealType: meal.mealType,
        usageCounts,
        recentDayFoodIds,
        sameDayFoodIds,
        favoriteFoodIds: preferences.favoriteFoodIds,
        repetitionMode,
        dayIndex,
      });
      if (!best || res.score > best.score) {
        best = { food, weightG: res.weightG, score: res.score };
      }
    }
    return best ? { food: best.food, weightG: best.weightG } : null;
  };

  const commitPick = (pick: { food: Food; weightG: number }) => {
    const recipe = recipeByFoodId.get(pick.food.id) ?? null;
    const item = createPlannedItemFromFood({
      food: pick.food,
      weightG: pick.weightG,
      recipe,
      locked: false,
    });
    addedItems.push(item);
    usedInThisMeal.add(pick.food.id);
    sameDayFoodIds.add(pick.food.id);
    usageCounts.set(pick.food.id, (usageCounts.get(pick.food.id) ?? 0) + 1);
    return item;
  };

  if (isSnackMealType(meal.mealType)) {
    // Snack meal: 1 main snack item (+ optional light fruit/dairy side if budget > 220 kcal)
    const firstBudget = remKcal > 240 ? remKcal * 0.65 : remKcal;
    const first = pickBest(suitable, firstBudget, remP, remC, remF);
    if (first) {
      const it1 = commitPick(first);
      const after1Kcal = remKcal - it1.nutritionSnapshot.energyKcal;
      if (after1Kcal >= 75) {
        const secondPool = suitable.filter(
          (f) => f.category !== first.food.category && !usedInThisMeal.has(f.id)
        );
        const second = pickBest(
          secondPool.length > 0 ? secondPool : suitable,
          after1Kcal,
          Math.max(0, remP - (it1.nutritionSnapshot.proteinG ?? 0)),
          Math.max(0, remC - (it1.nutritionSnapshot.carbohydrateG ?? 0)),
          Math.max(0, remF - (it1.nutritionSnapshot.fatG ?? 0))
        );
        if (second) commitPick(second);
      }
    }
  } else if (meal.mealType === 'breakfast') {
    // Breakfast: prefer 1 authentic Vietnamese breakfast dish (or starch + protein/dairy combo)
    const completeDishes = suitable.filter(
      (f) => BOWL_OR_PLATE_DISH_IDS.has(f.id) || f.id.startsWith('recipe_')
    );
    const useCompleteDish =
      completeDishes.length > 0 &&
      (repetitionMode === 'allow_repeat' ? dayIndex % 3 !== 2 : dayIndex % 2 === 0);

    if (useCompleteDish) {
      const dish = pickBest(completeDishes, remKcal * 0.88, remP * 0.85, remC * 0.85, remF * 0.85);
      if (dish) {
        const it1 = commitPick(dish);
        const leftKcal = remKcal - it1.nutritionSnapshot.energyKcal;
        if (leftKcal >= 75) {
          const sidePool = suitable.filter(
            (f) =>
              f.category === 'fruits' ||
              f.category === 'dairy' ||
              f.category === 'eggs' ||
              f.id === 'sua-dau-nanh-khong-duong'
          );
          const side = pickBest(
            sidePool.length > 0 ? sidePool : suitable,
            leftKcal,
            Math.max(0, remP - (it1.nutritionSnapshot.proteinG ?? 0)),
            Math.max(0, remC - (it1.nutritionSnapshot.carbohydrateG ?? 0)),
            Math.max(0, remF - (it1.nutritionSnapshot.fatG ?? 0))
          );
          if (side) commitPick(side);
        }
      }
    } else {
      // Combo breakfast: starch + protein/egg/dairy + optional fruit
      const starchPool = suitable.filter(
        (f) => f.category === 'grains_starch' || BOWL_OR_PLATE_DISH_IDS.has(f.id)
      );
      const proteinPool = suitable.filter(
        (f) =>
          f.category === 'eggs' ||
          f.category === 'dairy' ||
          f.category === 'meat_poultry' ||
          f.id === 'dau-phu-trang' ||
          f.id === 'sua-dau-nanh-khong-duong'
      );
      const pick1 = pickBest(
        starchPool.length > 0 ? starchPool : suitable,
        remKcal * 0.55,
        remP * 0.3,
        remC * 0.75,
        remF * 0.35
      );
      let leftKcal = remKcal;
      let leftP = remP;
      let leftC = remC;
      let leftF = remF;
      if (pick1) {
        const it1 = commitPick(pick1);
        leftKcal -= it1.nutritionSnapshot.energyKcal;
        leftP = Math.max(0, leftP - (it1.nutritionSnapshot.proteinG ?? 0));
        leftC = Math.max(0, leftC - (it1.nutritionSnapshot.carbohydrateG ?? 0));
        leftF = Math.max(0, leftF - (it1.nutritionSnapshot.fatG ?? 0));
      }
      if (leftKcal >= 65) {
        const pick2 = pickBest(
          proteinPool.length > 0 ? proteinPool : suitable,
          leftKcal,
          leftP,
          leftC,
          leftF
        );
        if (pick2) commitPick(pick2);
      }
    }
  } else {
    // Lunch / Dinner: alternate between classic Vietnamese 3-part meal (Starch + Protein + Veg/Soup) & complete Vietnamese dish
    const completeDishes = suitable.filter(
      (f) => BOWL_OR_PLATE_DISH_IDS.has(f.id) || f.id.startsWith('recipe_')
    );
    const starchPool = suitable.filter(
      (f) => MAIN_STARCH_IDS.has(f.id) || f.category === 'grains_starch'
    );
    const proteinPool = suitable.filter(
      (f) =>
        MAIN_PROTEIN_IDS.has(f.id) ||
        f.category === 'meat_poultry' ||
        f.category === 'fish_seafood' ||
        f.category === 'eggs' ||
        f.id === 'dau-phu-trang'
    );
    const vegPool = suitable.filter(
      (f) => MAIN_VEG_OR_SOUP_IDS.has(f.id) || f.category === 'vegetables'
    );

    const preferCompleteDish =
      completeDishes.length > 0 &&
      meal.mealType === 'lunch' &&
      dayIndex % 3 === 1;

    if (preferCompleteDish) {
      const dish = pickBest(completeDishes, remKcal * 0.88, remP * 0.85, remC * 0.88, remF * 0.85);
      if (dish) {
        const it1 = commitPick(dish);
        const leftKcal = remKcal - it1.nutritionSnapshot.energyKcal;
        if (leftKcal >= 45 && vegPool.length > 0) {
          const veg = pickBest(vegPool, Math.min(leftKcal, 90), 3, 8, 2);
          if (veg) commitPick(veg);
        }
      }
    } else if (starchPool.length > 0 && proteinPool.length > 0) {
      // Classic balanced Vietnamese meal: Veg/Soup + Protein + Starch sized to remaining kcal/macros
      let leftKcal = remKcal;
      let leftP = remP;
      let leftC = remC;
      let leftF = remF;

      // 1) Veg/soup (~60–90 kcal)
      if (vegPool.length > 0 && leftKcal >= 260) {
        const veg = pickBest(vegPool, Math.min(75, leftKcal * 0.14), 3, 8, 2);
        if (veg) {
          const itV = commitPick(veg);
          leftKcal -= itV.nutritionSnapshot.energyKcal;
          leftP = Math.max(0, leftP - (itV.nutritionSnapshot.proteinG ?? 0));
          leftC = Math.max(0, leftC - (itV.nutritionSnapshot.carbohydrateG ?? 0));
          leftF = Math.max(0, leftF - (itV.nutritionSnapshot.fatG ?? 0));
        }
      }

      // 2) Main protein (~42% of remaining kcal, focused on protein target)
      const protBudget = Math.max(120, leftKcal * 0.44);
      const prot = pickBest(proteinPool, protBudget, leftP * 0.82, leftC * 0.1, leftF * 0.75);
      if (prot) {
        const itP = commitPick(prot);
        leftKcal -= itP.nutritionSnapshot.energyKcal;
        leftP = Math.max(0, leftP - (itP.nutritionSnapshot.proteinG ?? 0));
        leftC = Math.max(0, leftC - (itP.nutritionSnapshot.carbohydrateG ?? 0));
        leftF = Math.max(0, leftF - (itP.nutritionSnapshot.fatG ?? 0));
      }

      // 3) Starch filling remaining carb/energy
      if (leftKcal >= 70) {
        const starch = pickBest(starchPool, leftKcal, leftP, leftC, leftF);
        if (starch) commitPick(starch);
      }
    } else {
      // Fallback if strict dietary filter left only a narrow subset (e.g., strict vegan/allergy combo)
      const first = pickBest(suitable, remKcal * 0.6, remP * 0.6, remC * 0.6, remF * 0.6);
      if (first) {
        const it1 = commitPick(first);
        const leftKcal = remKcal - it1.nutritionSnapshot.energyKcal;
        if (leftKcal >= 70) {
          const second = pickBest(
            suitable,
            leftKcal,
            Math.max(0, remP - (it1.nutritionSnapshot.proteinG ?? 0)),
            Math.max(0, remC - (it1.nutritionSnapshot.carbohydrateG ?? 0)),
            Math.max(0, remF - (it1.nutritionSnapshot.fatG ?? 0))
          );
          if (second) commitPick(second);
        }
      }
    }
  }

  const finalItems = [...lockedItems, ...addedItems];
  const finalTotals = sumPlannedMealNutrients(finalItems).totals;
  const deficitRatio =
    target.targetEnergyKcal > 0
      ? (target.targetEnergyKcal - finalTotals.energyKcal) / target.targetEnergyKcal
      : 0;
  const needsMoreFoods = finalItems.length === 0 || deficitRatio > 0.35;

  return {
    items: finalItems,
    needsMoreFoods,
    emptyReason:
      finalItems.length === 0
        ? `Chưa chọn được món phù hợp cho ${meal.label} với bộ lọc hiện tại.`
        : needsMoreFoods
        ? `Danh mục thực phẩm phù hợp với bộ lọc hiện tại mới đáp ứng ${finalTotals.energyKcal}/${target.targetEnergyKcal} kcal cho ${meal.label}. Bạn có thể bấm "Thêm món" để bổ sung thêm.`
        : null,
  };
}

export interface GenerateMealPlanParams {
  profile: UserProfile;
  planSummary: NutritionPlanSummary;
  startDate: string;
  timezone?: string;
  durationDays?: number;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences: UserFoodPreferences;
  repetitionMode: MealPlanRepetitionMode;
  existingPlan?: MealPlan | null;
}

export interface GenerateMealPlanResult {
  ok: boolean;
  error?: string;
  mealPlan?: MealPlan;
}

/**
 * Generates a 7-day (or configurable N-day) meal plan from current profile, nutrition targets,
 * active meal split, dietary/allergy constraints, and repetition preference.
 * Preserves locked items when `existingPlan` is provided. Never writes to DailyDiary.
 */
export function generateSevenDayMealPlan(
  params: GenerateMealPlanParams
): GenerateMealPlanResult {
  const {
    profile,
    planSummary,
    startDate,
    timezone = 'Asia/Ho_Chi_Minh',
    durationDays = 7,
    allFoods,
    customRecipes,
    preferences,
    repetitionMode,
    existingPlan = null,
  } = params;

  if (!planSummary.safety.isValidInput) {
    return {
      ok: false,
      error:
        'Hồ sơ cá nhân chưa hợp lệ. Hãy hoàn thành thông tin hồ sơ (tuổi, chiều cao, cân nặng) trước khi tạo thực đơn 7 ngày.',
    };
  }
  if (planSummary.safety.requiresMedicalSupervision) {
    return {
      ok: false,
      error:
        'Hồ sơ thuộc nhóm cần giám sát y khoa hoặc nằm ngoài phạm vi độ tuổi trưởng thành hỗ trợ (19–59 tuổi), nên hệ thống không tự tạo thực đơn 7 ngày.',
    };
  }
  if (
    !Number.isFinite(planSummary.energy.targetKcal) ||
    planSummary.energy.targetKcal <= 0 ||
    planSummary.macros.proteinGrams <= 0
  ) {
    return {
      ok: false,
      error: 'Chưa có mục tiêu calo và Macro hợp lệ. Hãy tính nhu cầu dinh dưỡng trước khi tạo thực đơn.',
    };
  }

  const mealTypes = MEAL_ORDER_BY_COUNT[profile.mealsPerDay] ?? MEAL_ORDER_BY_COUNT[4];
  const rawPcts =
    profile.mealEnergyPercentages && profile.mealEnergyPercentages.length === mealTypes.length
      ? [...profile.mealEnergyPercentages]
      : getDefaultMealPercentages(profile.mealsPerDay);

  const targetSnapshot: NutritionTargetSnapshot = {
    bmi: planSummary.bmi.value,
    ree: planSummary.ree.kcal,
    tdee: planSummary.tdee.kcal,
    targetEnergy: planSummary.energy.targetKcal,
    proteinTarget: planSummary.macros.proteinGrams,
    carbohydrateTarget: planSummary.macros.carbGrams,
    fatTarget: planSummary.macros.lipidGrams,
    goalType: planSummary.energy.effectiveGoal,
    formulaVersion: 'mifflin-st-jeor-1990+lyna-v0.4',
  };

  const microRefSnapshot = buildDailyMicronutrientReferenceSnapshot(profile);
  const reconciledTargets = reconcileMealTargetsToDailyTotal(
    mealTypes.map((_, idx) => buildMealTarget(targetSnapshot, rawPcts[idx] ?? 25)),
    targetSnapshot
  );

  const { foods: safeFoods, recipeByFoodId } = collectSafePlannerCatalog(
    allFoods,
    customRecipes,
    preferences
  );

  const usageCounts = new Map<string, number>();
  let prevDayFoodIds = new Set<string>();
  const days: MealPlanDay[] = [];

  for (let dayIndex = 0; dayIndex < durationDays; dayIndex++) {
    const date = shiftDateString(startDate, dayIndex);
    const existingDay = existingPlan?.days.find((d) => d.date === date) ?? null;
    const sameDayFoodIds = new Set<string>();

    // Prepare meal slots preserving skipped status and locked items from existingDay (if regenerating)
    const initialMeals: PlannedMeal[] = mealTypes.map((mealType, idx) => {
      const existingMeal = existingDay?.meals.find((m) => m.mealType === mealType) ?? null;
      const origTarget = reconciledTargets[idx];
      const preservedLocked = existingMeal
        ? existingMeal.items.filter((it) => it.locked)
        : [];
      for (const li of preservedLocked) {
        sameDayFoodIds.add(li.foodId);
        usageCounts.set(li.foodId, (usageCounts.get(li.foodId) ?? 0) + 1);
      }

      return {
        mealId: existingMeal?.mealId ?? `plan_${date}_${mealType}`,
        mealType,
        label: MEAL_TYPE_LABELS[mealType],
        status: existingMeal?.status ?? 'active',
        originalTarget: origTarget,
        adjustedTarget: null,
        targetSnapshot: origTarget,
        items:
          existingMeal?.status === 'skipped'
            ? existingMeal.items
            : preservedLocked,
        skippedAt: existingMeal?.skippedAt ?? null,
        needsMoreFoods: false,
        emptyReason: null,
      };
    });

    // Apply v0.2 redistribution first if any meal in existingDay was skipped or had custom split
    const baseDay: MealPlanDay = recomputePlanDayRedistribution({
      date,
      dayIndex,
      targetSnapshot,
      micronutrientReferenceSnapshot: microRefSnapshot,
      redistributionMode: existingDay?.redistributionMode ?? 'SMART_BALANCE',
      customRedistributionPercentages: existingDay?.customRedistributionPercentages ?? null,
      unallocatedNutrients: { energyKcal: 0, proteinG: 0, carbohydrateG: 0, fatG: 0 },
      redistributionWarnings: [],
      meals: initialMeals,
    });

    // Populate active meals (never adding foods into skipped meals!)
    const populatedMeals = baseDay.meals.map((meal) => {
      if (meal.status === 'skipped') {
        return meal;
      }
      const built = buildItemsForActiveMeal({
        meal,
        safeFoods,
        recipeByFoodId,
        preferences,
        repetitionMode,
        usageCounts,
        recentDayFoodIds: prevDayFoodIds,
        sameDayFoodIds,
        dayIndex,
      });
      return {
        ...meal,
        items: built.items,
        needsMoreFoods: built.needsMoreFoods,
        emptyReason: built.emptyReason,
      };
    });

    days.push({
      ...baseDay,
      meals: populatedMeals,
    });
    prevDayFoodIds = sameDayFoodIds;
  }

  const now = new Date().toISOString();
  const mealPlan: MealPlan = {
    id: existingPlan?.id ?? `mealplan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    version: MEAL_PLAN_VERSION,
    durationDays,
    startDate,
    endDate: shiftDateString(startDate, durationDays - 1),
    timezone,
    createdAt: existingPlan?.createdAt ?? now,
    updatedAt: now,
    profileSnapshot: {
      profileId: profile.id,
      name: profile.name,
      age: profile.age,
      biologicalSex: profile.biologicalSex,
      heightCm: profile.heightCm,
      weightKg: profile.weightKg,
      activityLevel: profile.activityLevel,
      goal: profile.goal,
      mealsPerDay: profile.mealsPerDay,
      mealEnergyPercentages: rawPcts,
    },
    targetSnapshot,
    micronutrientReferenceSnapshot: microRefSnapshot,
    preferencesSnapshot: {
      dietaryPreferences: [...preferences.dietaryPreferences],
      excludedFoodIds: [...preferences.excludedFoodIds],
      favoriteFoodIds: [...preferences.favoriteFoodIds],
      repetitionMode,
    },
    days,
  };

  return { ok: true, mealPlan };
}

/**
 * Regenerates a single day inside an existing MealPlan, keeping all locked items untouched
 * and respecting skipped meals, without touching any other day or diary records.
 */
export function regenerateMealPlanDay(params: {
  mealPlan: MealPlan;
  date: string;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences?: UserFoodPreferences;
}): MealPlan {
  const { mealPlan, date, allFoods, customRecipes } = params;
  const prefs = params.preferences ?? {
    dietaryPreferences: mealPlan.preferencesSnapshot.dietaryPreferences,
    excludedFoodIds: mealPlan.preferencesSnapshot.excludedFoodIds,
    favoriteFoodIds: mealPlan.preferencesSnapshot.favoriteFoodIds,
    recentFoodIds: [],
  };

  const { foods: safeFoods, recipeByFoodId } = collectSafePlannerCatalog(
    allFoods,
    customRecipes,
    prefs
  );

  // Count usage from other days to keep variety coherent
  const usageCounts = new Map<string, number>();
  const targetIdx = mealPlan.days.findIndex((d) => d.date === date);
  if (targetIdx < 0) return mealPlan;

  const recentDayFoodIds = new Set<string>();
  mealPlan.days.forEach((d, idx) => {
    if (idx === targetIdx) return;
    for (const m of d.meals) {
      if (m.status === 'skipped') continue;
      for (const it of m.items) {
        usageCounts.set(it.foodId, (usageCounts.get(it.foodId) ?? 0) + 1);
        if (Math.abs(idx - targetIdx) === 1) recentDayFoodIds.add(it.foodId);
      }
    }
  });

  // Also penalize current unlocked items on this day so "Tạo lại ngày" gives fresh choices!
  const oldDay = mealPlan.days[targetIdx];
  for (const m of oldDay.meals) {
    for (const it of m.items) {
      if (!it.locked) {
        recentDayFoodIds.add(it.foodId);
      }
    }
  }

  const sameDayFoodIds = new Set<string>();
  const preparedDay = recomputePlanDayRedistribution({
    ...oldDay,
    meals: oldDay.meals.map((m) => {
      if (m.status === 'skipped') return m;
      const locked = m.items.filter((it) => it.locked);
      locked.forEach((li) => sameDayFoodIds.add(li.foodId));
      return { ...m, items: locked };
    }),
  });

  const nextMeals = preparedDay.meals.map((m) => {
    if (m.status === 'skipped') return m;
    const built = buildItemsForActiveMeal({
      meal: m,
      safeFoods,
      recipeByFoodId,
      preferences: prefs,
      repetitionMode: mealPlan.preferencesSnapshot.repetitionMode,
      usageCounts,
      recentDayFoodIds,
      sameDayFoodIds,
      dayIndex: preparedDay.dayIndex + 1,
    });
    return {
      ...m,
      items: built.items,
      needsMoreFoods: built.needsMoreFoods,
      emptyReason: built.emptyReason,
    };
  });

  const nextDays = mealPlan.days.map((d, idx) =>
    idx === targetIdx ? { ...preparedDay, meals: nextMeals } : d
  );

  return {
    ...mealPlan,
    days: nextDays,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Computes swap candidates with exact before/after meal & day diffs and micronutrient highlights.
 */
export function getSwapCandidatesForPlannedItem(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  stableItemId: string;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences?: UserFoodPreferences;
  trackedMicronutrientIds?: MicronutrientId[];
  limit?: number;
}): {
  candidates: SwapCandidatePreview[];
  emptyReason: string | null;
} {
  const {
    mealPlan,
    date,
    mealType,
    stableItemId,
    allFoods,
    customRecipes,
    trackedMicronutrientIds = PRIMARY_MICRONUTRIENT_IDS,
    limit = 8,
  } = params;

  const day = mealPlan.days.find((d) => d.date === date);
  const meal = day?.meals.find((m) => m.mealType === mealType);
  const oldItem = meal?.items.find((it) => it.stableItemId === stableItemId);
  if (!day || !meal || !oldItem) {
    return { candidates: [], emptyReason: 'Không tìm thấy món cần đổi trong thực đơn.' };
  }

  const prefs = params.preferences ?? {
    dietaryPreferences: mealPlan.preferencesSnapshot.dietaryPreferences,
    excludedFoodIds: mealPlan.preferencesSnapshot.excludedFoodIds,
    favoriteFoodIds: mealPlan.preferencesSnapshot.favoriteFoodIds,
    recentFoodIds: [],
  };

  const { foods: safeFoods, recipeByFoodId } = collectSafePlannerCatalog(
    allFoods,
    customRecipes,
    prefs
  );

  // Other items in the same meal (including locked items!) stay untouched
  const otherItemsInMeal = meal.items.filter((it) => it.stableItemId !== stableItemId);
  const otherMealTotals = sumPlannedMealNutrients(otherItemsInMeal).totals;
  const currentMealTotals = sumPlannedMealNutrients(meal.items).totals;
  const currentDayTotals = sumPlannedMealNutrients(
    day.meals.filter((m) => m.status === 'active').flatMap((m) => m.items)
  ).totals;

  const slotTargetKcal = Math.max(
    60,
    meal.targetSnapshot.targetEnergyKcal - otherMealTotals.energyKcal
  );
  const slotTargetP = Math.max(
    0,
    meal.targetSnapshot.proteinTargetG - (otherMealTotals.proteinG ?? 0)
  );
  const slotTargetC = Math.max(
    0,
    meal.targetSnapshot.carbohydrateTargetG - (otherMealTotals.carbohydrateG ?? 0)
  );
  const slotTargetF = Math.max(
    0,
    meal.targetSnapshot.fatTargetG - (otherMealTotals.fatG ?? 0)
  );

  const otherMealFoodIds = new Set(otherItemsInMeal.map((it) => it.foodId));
  const suitable = safeFoods.filter(
    (f) =>
      f.id !== oldItem.foodId &&
      !otherMealFoodIds.has(f.id) &&
      isFoodSuitableForMealType(f, mealType)
  );

  if (suitable.length === 0) {
    return {
      candidates: [],
      emptyReason:
        'Không còn món thay thế phù hợp với loại bữa và bộ lọc dị ứng/chế độ ăn hiện tại. Bạn có thể tự chọn món từ thư viện hoặc điều chỉnh bộ lọc.',
    };
  }

  const highlightIds = trackedMicronutrientIds
    .filter((id) => id !== 'sodium')
    .slice(0, 4);

  const previews: SwapCandidatePreview[] = suitable.map((food) => {
    const recipe = recipeByFoodId.get(food.id) ?? null;
    const weightG = sizeFoodToKcalBudget(food, slotTargetKcal, mealType);
    const portion = formatPortionLabel(food, weightG);
    const newNut = calculateNutrientsForWeight(food.nutrientsPer100g, weightG);
    const oldNut = oldItem.nutritionSnapshot;

    const dKcal = r0(newNut.energyKcal - oldNut.energyKcal);
    const dP = r1((newNut.proteinG ?? 0) - (oldNut.proteinG ?? 0));
    const dC = r1((newNut.carbohydrateG ?? 0) - (oldNut.carbohydrateG ?? 0));
    const dF = r1((newNut.fatG ?? 0) - (oldNut.fatG ?? 0));

    const newMealKcal = r0(currentMealTotals.energyKcal + dKcal);
    const newMealP = r1((currentMealTotals.proteinG ?? 0) + dP);
    const newMealC = r1((currentMealTotals.carbohydrateG ?? 0) + dC);
    const newMealF = r1((currentMealTotals.fatG ?? 0) + dF);

    const newDayKcal = r0(currentDayTotals.energyKcal + dKcal);
    const newDayP = r1((currentDayTotals.proteinG ?? 0) + dP);
    const newDayC = r1((currentDayTotals.carbohydrateG ?? 0) + dC);
    const newDayF = r1((currentDayTotals.fatG ?? 0) + dF);

    // Score closeness to remaining meal slot budget
    const kcalErr = Math.abs(newNut.energyKcal - slotTargetKcal) / Math.max(100, slotTargetKcal);
    const pErr = slotTargetP > 0 ? Math.abs((newNut.proteinG ?? 0) - slotTargetP) / Math.max(12, slotTargetP) : 0;
    const cErr = slotTargetC > 0 ? Math.abs((newNut.carbohydrateG ?? 0) - slotTargetC) / Math.max(20, slotTargetC) : 0;
    const fErr = slotTargetF > 0 ? Math.abs((newNut.fatG ?? 0) - slotTargetF) / Math.max(10, slotTargetF) : 0;
    let score = 100 - kcalErr * 45 - Math.min(1.5, pErr) * 24 - Math.min(1.5, cErr) * 16 - Math.min(1.5, fErr) * 15;
    if (food.category === oldItem.foodSnapshot.category) score += 8;
    if (food.category === 'vietnamese_dishes') score += 6;
    if (prefs.favoriteFoodIds.includes(food.id)) score += 8;

    const newMicro = buildMealItemMicronutrientsSnapshot(food, weightG).micronutrientsSnapshot;
    const micronutrientHighlights = highlightIds.map((nid) => {
      const def = MICRONUTRIENT_DEFINITION_MAP[nid];
      const newVal = newMicro[nid]?.amount ?? null;
      const oldVal = oldItem.micronutrientsSnapshot?.[nid]?.amount ?? null;
      return {
        nutrientId: nid,
        labelVi: def.labelVi,
        shortLabel: def.shortLabel,
        unit: def.unit,
        newAmount: newVal !== null ? Math.round(newVal * 100) / 100 : null,
        oldAmount: oldVal !== null ? Math.round(oldVal * 100) / 100 : null,
      };
    });

    const reason =
      Math.abs(newMealKcal - meal.targetSnapshot.targetEnergyKcal) <= 45
        ? `Khớp sát mục tiêu ${meal.label} (${newMealKcal}/${meal.targetSnapshot.targetEnergyKcal} kcal)`
        : `Phù hợp ${meal.label} (${dKcal >= 0 ? `+${dKcal}` : dKcal} kcal so với món cũ)`;

    return {
      foodId: food.id,
      recipeId: recipe?.id ?? null,
      foodName: food.name,
      categoryLabel: getCategoryLabelV2(food.category),
      kind: classifyFoodKind(food, Boolean(recipe)),
      preparationState: food.preparationState,
      suggestedPortion: portion,
      newNutrients: newNut,
      oldNutrients: oldNut,
      mealDelta: { energyKcal: dKcal, proteinG: dP, carbohydrateG: dC, fatG: dF },
      newMealTotals: {
        energyKcal: newMealKcal,
        proteinG: newMealP,
        carbohydrateG: newMealC,
        fatG: newMealF,
      },
      dayDelta: { energyKcal: dKcal, proteinG: dP, carbohydrateG: dC, fatG: dF },
      newDayTotals: {
        energyKcal: newDayKcal,
        proteinG: newDayP,
        carbohydrateG: newDayC,
        fatG: newDayF,
      },
      micronutrientHighlights,
      reason,
      score: r1(score),
    };
  });

  previews.sort((a, b) => b.score - a.score);
  return {
    candidates: previews.slice(0, limit),
    emptyReason: null,
  };
}

/**
 * Applies a confirmed swap for a single planned item.
 * - Refuses to swap a locked item unless `forceUnlock: true` (after user confirmation).
 * - Never modifies any other item or any DailyDiary record!
 * - Resets `diaryEntryId: null` on the replacement item (previous diary record remains untouched!).
 */
export function applySwapPlannedItem(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  stableItemId: string;
  newFood: Food;
  newWeightG: number;
  recipe?: CustomRecipe | null;
  forceUnlock?: boolean;
}): { ok: boolean; error?: string; mealPlan: MealPlan } {
  const {
    mealPlan,
    date,
    mealType,
    stableItemId,
    newFood,
    newWeightG,
    recipe = null,
    forceUnlock = false,
  } = params;

  const day = mealPlan.days.find((d) => d.date === date);
  const meal = day?.meals.find((m) => m.mealType === mealType);
  const oldItem = meal?.items.find((it) => it.stableItemId === stableItemId);
  if (!day || !meal || !oldItem) {
    return { ok: false, error: 'Không tìm thấy món cần đổi.', mealPlan };
  }
  if (oldItem.locked && !forceUnlock) {
    return {
      ok: false,
      error: 'Món này đang được khóa. Hãy mở khóa trước khi đổi món.',
      mealPlan,
    };
  }

  const replacement = createPlannedItemFromFood({
    food: newFood,
    weightG: newWeightG,
    recipe,
    locked: false,
  });

  const nextDays = mealPlan.days.map((d) => {
    if (d.date !== date) return d;
    return {
      ...d,
      meals: d.meals.map((m) => {
        if (m.mealType !== mealType) return m;
        const nextItems = m.items.map((it) =>
          it.stableItemId === stableItemId ? replacement : it
        );
        const mealSum = sumPlannedMealNutrients(nextItems).totals;
        const needsMore =
          nextItems.length === 0 ||
          (m.targetSnapshot.targetEnergyKcal > 0 &&
            (m.targetSnapshot.targetEnergyKcal - mealSum.energyKcal) /
              m.targetSnapshot.targetEnergyKcal >
              0.35);
        return {
          ...m,
          items: nextItems,
          needsMoreFoods: needsMore,
          emptyReason: needsMore ? m.emptyReason : null,
        };
      }),
    };
  });

  return {
    ok: true,
    mealPlan: {
      ...mealPlan,
      days: nextDays,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function toggleLockPlannedItem(
  mealPlan: MealPlan,
  date: string,
  mealType: MealTypeId,
  stableItemId: string
): MealPlan {
  return {
    ...mealPlan,
    days: mealPlan.days.map((d) => {
      if (d.date !== date) return d;
      const updated = {
        ...d,
        meals: d.meals.map((m) => {
          if (m.mealType !== mealType) return m;
          return {
            ...m,
            items: m.items.map((it) =>
              it.stableItemId === stableItemId ? { ...it, locked: !it.locked } : it
            ),
          };
        }),
      };
      return recomputePlanDayRedistribution(updated);
    }),
    updatedAt: new Date().toISOString(),
  };
}

export function addFoodToPlannedMeal(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  food: Food;
  weightG: number;
  portionLabel?: string | null;
  recipe?: CustomRecipe | null;
}): { ok: boolean; error?: string; mealPlan: MealPlan } {
  const { mealPlan, date, mealType, food, weightG, portionLabel, recipe } = params;
  const day = mealPlan.days.find((d) => d.date === date);
  const meal = day?.meals.find((m) => m.mealType === mealType);
  if (!day || !meal) {
    return { ok: false, error: 'Không tìm thấy bữa ăn trong thực đơn.', mealPlan };
  }
  if (meal.status === 'skipped') {
    return {
      ok: false,
      error: `${meal.label} đang ở trạng thái bỏ bữa. Hãy khôi phục bữa trước khi thêm món.`,
      mealPlan,
    };
  }

  const newItem = createPlannedItemFromFood({
    food,
    weightG,
    portionLabel,
    recipe,
    locked: false,
  });

  return {
    ok: true,
    mealPlan: {
      ...mealPlan,
      days: mealPlan.days.map((d) => {
        if (d.date !== date) return d;
        return {
          ...d,
          meals: d.meals.map((m) => {
            if (m.mealType !== mealType) return m;
            const nextItems = [...m.items, newItem];
            const totals = sumPlannedMealNutrients(nextItems).totals;
            const needsMore =
              m.targetSnapshot.targetEnergyKcal > 0 &&
              (m.targetSnapshot.targetEnergyKcal - totals.energyKcal) /
                m.targetSnapshot.targetEnergyKcal >
                0.35;
            return {
              ...m,
              items: nextItems,
              needsMoreFoods: needsMore,
              emptyReason: needsMore ? m.emptyReason : null,
            };
          }),
        };
      }),
      updatedAt: new Date().toISOString(),
    },
  };
}

export function removePlannedItemFromMealPlan(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  stableItemId: string;
  forceUnlock?: boolean;
}): { ok: boolean; error?: string; mealPlan: MealPlan } {
  const { mealPlan, date, mealType, stableItemId, forceUnlock = false } = params;
  const day = mealPlan.days.find((d) => d.date === date);
  const meal = day?.meals.find((m) => m.mealType === mealType);
  const item = meal?.items.find((it) => it.stableItemId === stableItemId);
  if (!day || !meal || !item) {
    return { ok: false, error: 'Không tìm thấy món cần xóa.', mealPlan };
  }
  if (item.locked && !forceUnlock) {
    return {
      ok: false,
      error: 'Món này đang được khóa. Hãy mở khóa trước khi xóa khỏi thực đơn.',
      mealPlan,
    };
  }

  return {
    ok: true,
    mealPlan: {
      ...mealPlan,
      days: mealPlan.days.map((d) => {
        if (d.date !== date) return d;
        const updated: MealPlanDay = {
          ...d,
          meals: d.meals.map((m) => {
            if (m.mealType !== mealType) return m;
            const nextItems = m.items.filter((it) => it.stableItemId !== stableItemId);
            return {
              ...m,
              items: nextItems,
              needsMoreFoods: nextItems.length === 0,
              emptyReason:
                nextItems.length === 0
                  ? `${m.label} hiện chưa có món ăn nào. Bạn có thể thêm món từ thư viện hoặc tạo lại ngày.`
                  : null,
            };
          }),
        };
        return recomputePlanDayRedistribution(updated);
      }),
      updatedAt: new Date().toISOString(),
    },
  };
}

/**
 * Skips a meal in a specific day of the MealPlan:
 * - Preserves `meal.items` intact for future restore.
 * - Excludes skipped meal from daily totals and redistributes active meals via v0.2 rules.
 * - Never alters DailyDiary records.
 */
export function skipPlannedMeal(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  mode?: RedistributionMode;
  customPercentages?: Record<string, number> | null;
}): MealPlan {
  const { mealPlan, date, mealType, mode, customPercentages } = params;
  const now = new Date().toISOString();

  return {
    ...mealPlan,
    days: mealPlan.days.map((d) => {
      if (d.date !== date) return d;
      const updated: MealPlanDay = {
        ...d,
        redistributionMode: mode ?? d.redistributionMode,
        customRedistributionPercentages:
          customPercentages !== undefined ? customPercentages : d.customRedistributionPercentages,
        meals: d.meals.map((m) =>
          m.mealType === mealType
            ? {
                ...m,
                status: 'skipped',
                skippedAt: now,
              }
            : m
        ),
      };
      return recomputePlanDayRedistribution(updated);
    }),
    updatedAt: now,
  };
}

/**
 * Restores a previously skipped meal in the MealPlan, recovering its exact preserved items
 * and recalculating meal targets via v0.2 rules.
 */
export function restorePlannedMeal(
  mealPlan: MealPlan,
  date: string,
  mealType: MealTypeId
): MealPlan {
  const now = new Date().toISOString();

  return {
    ...mealPlan,
    days: mealPlan.days.map((d) => {
      if (d.date !== date) return d;
      const updated: MealPlanDay = {
        ...d,
        meals: d.meals.map((m) =>
          m.mealType === mealType
            ? {
                ...m,
                status: 'active',
                skippedAt: null,
              }
            : m
        ),
      };
      return recomputePlanDayRedistribution(updated);
    }),
    updatedAt: now,
  };
}

export function changePlanDayRedistributionMode(
  mealPlan: MealPlan,
  date: string,
  mode: RedistributionMode,
  customPercentages?: Record<string, number> | null
): MealPlan {
  return {
    ...mealPlan,
    days: mealPlan.days.map((d) => {
      if (d.date !== date) return d;
      return recomputePlanDayRedistribution({
        ...d,
        redistributionMode: mode,
        customRedistributionPercentages:
          customPercentages !== undefined ? customPercentages : d.customRedistributionPercentages,
      });
    }),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Links a PlannedMealItem to a DailyDiary MealItem ID (after confirmation or manual link).
 */
export function markPlannedItemLinkedToDiary(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  stableItemId: string;
  diaryEntryId: string;
}): MealPlan {
  const { mealPlan, date, mealType, stableItemId, diaryEntryId } = params;
  const now = new Date().toISOString();
  return {
    ...mealPlan,
    days: mealPlan.days.map((d) => {
      if (d.date !== date) return d;
      return {
        ...d,
        meals: d.meals.map((m) => {
          if (m.mealType !== mealType) return m;
          return {
            ...m,
            items: m.items.map((it) =>
              it.stableItemId === stableItemId
                ? {
                    ...it,
                    diaryEntryId,
                    linkedDiaryDate: date,
                    linkedDiaryMealType: mealType,
                    linkedConfirmedAt: now,
                  }
                : it
            ),
          };
        }),
      };
    }),
    updatedAt: now,
  };
}

/**
 * Reconciles every `diaryEntryId` link in a MealPlan against the actual `diaries` store.
 * - If a linked `MealItem` was deleted from the diary -> clears `diaryEntryId: null` on the planned item
 *   WITHOUT deleting the planned item from the MealPlan!
 * - If a diary item carries `plannedItemId === item.stableItemId` -> ensures `diaryEntryId` stays synced!
 * - Safe to run after backup import or any diary mutation.
 */
export function reconcileMealPlanWithDiaries(
  mealPlan: MealPlan | null,
  diaries: Record<string, DailyDiary>
): MealPlan | null {
  if (!mealPlan) return null;
  let changed = false;

  const nextDays = mealPlan.days.map((day) => {
    const diary = diaries[day.date];
    const allItemsOnDate = new Map<string, { mealType: MealTypeId; item: MealItem }>();
    const byPlannedItemId = new Map<string, { mealType: MealTypeId; item: MealItem }>();

    if (diary) {
      for (const m of diary.meals) {
        for (const it of m.items) {
          allItemsOnDate.set(it.id, { mealType: m.mealType, item: it });
          if (it.plannedItemId) {
            byPlannedItemId.set(it.plannedItemId, { mealType: m.mealType, item: it });
          }
        }
      }
    }

    let dayChanged = false;
    const nextMeals = day.meals.map((meal) => {
      let mealChanged = false;
      const nextItems = meal.items.map((item) => {
        // 1. Check existing diaryEntryId still exists
        if (item.diaryEntryId) {
          if (allItemsOnDate.has(item.diaryEntryId)) {
            return item;
          }
          // Maybe re-matched via stable plannedItemId
          const matched = byPlannedItemId.get(item.stableItemId);
          if (matched) {
            mealChanged = true;
            return {
              ...item,
              diaryEntryId: matched.item.id,
              linkedDiaryDate: day.date,
              linkedDiaryMealType: matched.mealType,
            };
          }
          // Linked diary entry was deleted -> unlink cleanly without deleting planned item!
          mealChanged = true;
          return {
            ...item,
            diaryEntryId: null,
            linkedDiaryDate: null,
            linkedDiaryMealType: null,
            linkedConfirmedAt: null,
          };
        }

        // 2. If unlinked in plan, check if diary already recorded this exact stableItemId (crash/reload recovery)
        const matched = byPlannedItemId.get(item.stableItemId);
        if (matched) {
          mealChanged = true;
          return {
            ...item,
            diaryEntryId: matched.item.id,
            linkedDiaryDate: day.date,
            linkedDiaryMealType: matched.mealType,
            linkedConfirmedAt: matched.item.createdAt,
          };
        }

        return item;
      });

      if (mealChanged) {
        dayChanged = true;
        return { ...meal, items: nextItems };
      }
      return meal;
    });

    if (dayChanged) {
      changed = true;
      return { ...day, meals: nextMeals };
    }
    return day;
  });

  if (!changed) return mealPlan;
  return {
    ...mealPlan,
    days: nextDays,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Finds unlinked manual/search MealItems already present in `diary[date]` for the same meal
 * that match `plannedItem.foodId` (so the user can choose to link vs create a new record).
 */
export function findMatchingManualDiaryItems(
  diary: DailyDiary | undefined,
  mealType: MealTypeId,
  plannedItem: PlannedMealItem
): MealItem[] {
  if (!diary) return [];
  const meal = diary.meals.find((m) => m.mealType === mealType);
  if (!meal) return [];
  return meal.items.filter(
    (it) =>
      !it.plannedItemId &&
      (it.foodId === plannedItem.foodId ||
        it.foodNameSnapshot.toLowerCase() === plannedItem.foodSnapshot.name.toLowerCase())
  );
}

/**
 * Summarizes a single MealPlanDay (ONLY active meals counted in totals; skipped meals excluded!).
 * Preserves null for missing micronutrients — NEVER turns missing data into 0.
 */
export function summarizeMealPlanDay(
  day: MealPlanDay,
  trackedMicronutrientIds: MicronutrientId[] = PRIMARY_MICRONUTRIENT_IDS
): MealPlanDaySummary {
  const activeMeals = day.meals.filter((m) => m.status === 'active');
  const skippedMeals = day.meals.filter((m) => m.status === 'skipped');
  const activeItems = activeMeals.flatMap((m) => m.items);

  const { totals, hasIncompleteMacros } = sumPlannedMealNutrients(activeItems);
  const t = day.targetSnapshot;

  const variance = {
    energyKcal: r0(totals.energyKcal - t.targetEnergy),
    proteinG: totals.proteinG !== null ? r1(totals.proteinG - t.proteinTarget) : null,
    carbohydrateG:
      totals.carbohydrateG !== null ? r1(totals.carbohydrateG - t.carbohydrateTarget) : null,
    fatG: totals.fatG !== null ? r1(totals.fatG - t.fatTarget) : null,
  };

  // Micronutrient roll-up across active planned items (strictly null when no item has data)
  const refMap = day.micronutrientReferenceSnapshot?.references;
  const displayIds =
    trackedMicronutrientIds.length > 0 ? trackedMicronutrientIds : PRIMARY_MICRONUTRIENT_IDS;

  let coveredNutrientsCount = 0;
  let hasIncompleteMicronutrientData = false;

  for (const def of MICRONUTRIENT_DEFINITIONS) {
    let covered = 0;
    for (const it of activeItems) {
      const entry = it.micronutrientsSnapshot?.[def.id];
      if (entry && entry.amount !== null && Number.isFinite(entry.amount)) {
        covered += 1;
      }
    }
    if (covered > 0) coveredNutrientsCount += 1;
    if (activeItems.length > 0 && covered < activeItems.length) {
      hasIncompleteMicronutrientData = true;
    }
  }

  const highlights = displayIds.map((nid) => {
    const def = MICRONUTRIENT_DEFINITION_MAP[nid];
    let sum = 0;
    let covered = 0;
    for (const it of activeItems) {
      const entry = it.micronutrientsSnapshot?.[nid];
      if (entry && entry.amount !== null && Number.isFinite(entry.amount)) {
        sum += entry.amount;
        covered += 1;
      }
    }
    const refEntry = refMap?.[nid];
    const refTarget = refEntry?.target ?? null;
    const totalKnown = covered > 0 ? Math.round(sum * 100) / 100 : null;
    const percentOfRef =
      totalKnown !== null &&
      covered === activeItems.length &&
      activeItems.length > 0 &&
      refTarget &&
      refTarget.value > 0 &&
      nid !== 'sodium'
        ? Math.round((totalKnown / refTarget.value) * 100)
        : null;

    return {
      nutrientId: nid,
      labelVi: def.labelVi,
      shortLabel: def.shortLabel,
      unit: def.unit,
      totalKnown,
      coveredItemCount: covered,
      totalItemCount: activeItems.length,
      refValue: refTarget?.value ?? null,
      refKind: refTarget?.kind ?? null,
      percentOfRef,
    };
  });

  return {
    date: day.date,
    activeMealCount: activeMeals.length,
    skippedMealCount: skippedMeals.length,
    totalItems: activeItems.length,
    lockedItemsCount: activeItems.filter((it) => it.locked).length,
    loggedItemsCount: day.meals
      .flatMap((m) => m.items)
      .filter((it) => Boolean(it.diaryEntryId)).length,
    plannedTotals: totals,
    hasIncompleteMacros,
    variance,
    mealsNeedingFoods: activeMeals
      .filter((m) => m.needsMoreFoods || m.items.length === 0)
      .map((m) => m.mealType),
    micronutrients: {
      coveredNutrientsCount,
      totalNutrientsCount: MICRONUTRIENT_DEFINITIONS.length,
      hasIncompleteMicronutrientData,
      highlights,
    },
  };
}

/**
 * Checks whether the current profile / nutrition targets have changed since the saved MealPlan was created.
 */
export function isMealPlanOutdatedVsProfile(
  mealPlan: MealPlan | null,
  currentPlanSummary: NutritionPlanSummary,
  currentProfile: UserProfile
): {
  isOutdated: boolean;
  reasons: string[];
} {
  if (!mealPlan) return { isOutdated: false, reasons: [] };
  const reasons: string[] = [];
  const snap = mealPlan.targetSnapshot;
  const pSnap = mealPlan.profileSnapshot;

  if (snap.targetEnergy !== currentPlanSummary.energy.targetKcal) {
    reasons.push(
      `Mục tiêu calo đã đổi (${snap.targetEnergy} → ${currentPlanSummary.energy.targetKcal} kcal/ngày)`
    );
  }
  if (
    snap.proteinTarget !== currentPlanSummary.macros.proteinGrams ||
    snap.carbohydrateTarget !== currentPlanSummary.macros.carbGrams ||
    snap.fatTarget !== currentPlanSummary.macros.lipidGrams
  ) {
    reasons.push(
      `Mục tiêu Macro đã đổi (P ${snap.proteinTarget}/${currentPlanSummary.macros.proteinGrams}g · C ${snap.carbohydrateTarget}/${currentPlanSummary.macros.carbGrams}g · L ${snap.fatTarget}/${currentPlanSummary.macros.lipidGrams}g)`
    );
  }
  if (pSnap.mealsPerDay !== currentProfile.mealsPerDay) {
    reasons.push(`Số bữa ăn đã đổi (${pSnap.mealsPerDay} → ${currentProfile.mealsPerDay} bữa)`);
  }
  if (snap.goalType !== currentPlanSummary.energy.effectiveGoal) {
    reasons.push('Mục tiêu dinh dưỡng cá nhân đã thay đổi');
  }

  return {
    isOutdated: reasons.length > 0,
    reasons,
  };
}
