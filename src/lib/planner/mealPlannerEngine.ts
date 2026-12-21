import { getCategoryLabelV2 } from '../../data/foodCategoriesV2';
import { getFoodMicronutrientProfile } from '../../data/foodMicronutrientsV3';
import { getLynaProductById, isLynaProductId } from '../../data/lynaProducts';
import {
  MICRONUTRIENT_DEFINITION_MAP,
  MICRONUTRIENT_DEFINITIONS,
  PRIMARY_MICRONUTRIENT_IDS,
} from '../../data/micronutrientDefinitions';
import { LynaProduct, LynaProductId } from '../../types/lynaProduct';
import {
  countCombinedDailyLynaServings,
  createPlannedItemFromLynaProduct,
  getAgeBasedLynaDoseRule,
  rescaleLynaPlannedItem,
  summarizeDailyFattyAcidsFromPlanDay,
  validateLynaServingLimit,
} from '../lyna/lynaProductEngine';
import { DATA_SOURCE_MAP_V3 } from '../../data/sourcesV3';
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
  IncompleteMacroFields,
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
import {
  DailyMicronutrientReferenceSnapshot,
  MicronutrientId,
} from '../../types/micronutrients';
import { NutritionPlanSummary } from '../../types/nutrition';
import { UserProfile } from '../../types/user';
import { shiftDateString } from '../diary/dateUtils';
import {
  buildMealTarget,
  MEAL_TYPE_LABELS,
  reconcileMealTargetsToDailyTotal,
} from '../diary/diaryEngine';
import { calculateNutrientsForWeight, sumNutrients } from '../diary/portionMath';
import { isFoodEligibleForAutoMenu, isFoodSuitableForMealType, isSnackMealType } from '../diary/recommendationEngine';
import {
  getMealMaxKcalCap,
  isMainMealType,
  normalizeCustomPercentages,
} from '../diary/redistributionEngine';
import { buildMealItemMicronutrientsSnapshot } from '../micronutrients/micronutrientEngine';
import { buildDailyMicronutrientReferenceSnapshot } from '../micronutrients/referenceResolver';
import {
  buildVdd2025ReferenceSnapshotForProfile,
  Vdd2025ResolutionOptions,
} from '../vdd2025/vdd2025Engine';
import {
  getDefaultMealPercentagesForTypes,
  resolveMealTypesForProfile,
} from '../nutrition';
import { DIETARY_PREFERENCE_OPTIONS } from '../diary/dietaryFilter';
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
  if (food.servingOnly) {
    const qty = Math.max(0.5, Math.round((weightG / 100) * 10) / 10);
    return {
      weightG: Math.max(10, Math.round(weightG * 10) / 10),
      quantity: qty,
      portionId: 'vdd-serving-1',
      portionLabel: `${qty} suất (VDD)`,
    };
  }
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
  incompleteMacroFields: IncompleteMacroFields;
} {
  const agg = sumNutrients(items.map((it) => it.nutritionSnapshot));
  const incompleteMacroFields: IncompleteMacroFields = {
    protein: items.some((it) => it.nutritionSnapshot.proteinG === null),
    carbohydrate: items.some((it) => it.nutritionSnapshot.carbohydrateG === null),
    fat: items.some((it) => it.nutritionSnapshot.fatG === null),
  };
  const hasIncompleteMacros =
    incompleteMacroFields.protein ||
    incompleteMacroFields.carbohydrate ||
    incompleteMacroFields.fat ||
    items.some((it) => Boolean(it.incompleteMacros));
  return { totals: agg.totals, hasIncompleteMacros, incompleteMacroFields };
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
  'ngo-ngot-luoc',
]);

const LEAN_MAIN_PROTEIN_IDS = new Set([
  'uc-ga-luoc-chin',
  'dui-ga-bo-da-chin',
  'thit-nac-heo-luoc',
  'thit-bo-xao-chin',
  'ca-ro-phi-chin',
  'ca-hoi-ap-chao',
  'ca-thu-chin',
  'ca-loc-hap',
  'tom-luoc-chin',
  'muc-ong-chin',
  'ngao-ngheu-luoc',
  'trung-ga-luoc',
  'dau-phu-trang',
  'ca-ngu-ngam-nuoc-dong-hop',
]);

const HEAVY_FRIED_OR_FATTY_IDS = new Set([
  'thit-kho-trung',
  'thit-ba-roi-heo-chin',
  'dau-hu-chien',
  'suon-cot-let-nuong',
  'com-tam-suon-bi-cha',
]);

const MAIN_PROTEIN_IDS = new Set([
  ...LEAN_MAIN_PROTEIN_IDS,
  'suon-cot-let-nuong',
  'thit-vit-bo-da-chin',
  'trung-op-la',
  'dau-hu-chien',
  'thit-kho-trung',
  'ca-kho-to',
]);

const SALAD_VEG_IDS = new Set(['xa-lach-song', 'dua-chuot-song', 'ca-chua-song']);

const MAIN_VEG_OR_SOUP_IDS = new Set([
  'canh-chua-ca',
  'canh-cai-thit-bam',
  'rau-muong-xao-toi',
  'rau-muong-luoc',
  'cai-ngot-luoc',
  'cai-thia-luoc',
  'bong-cai-xanh-luoc',
  'bap-cai-luoc',
  'bi-xanh-luoc',
  'bi-do-luoc',
  'ca-rot-luoc',
  'dua-chuot-song',
  'ca-chua-song',
  'xa-lach-song',
  'dau-bap-luoc',
]);

const CALCIUM_DAIRY_IDS = new Set([
  'sua-chua-hy-lap',
  'sua-chua-khong-duong',
  'sua-tuoi-khong-duong',
  'sua-tuoi-it-beo',
  'sua-dau-nanh-khong-duong',
]);

const HEALTHY_FAT_ACCENT_IDS = new Set(['dau-o-liu', 'qua-bo-tuoi']);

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
  if (food.id === 'dau-o-liu') return { minG: 5, maxG: 8, stepG: 1 };
  if (food.id === 'qua-bo-tuoi') return { minG: 30, maxG: 70, stepG: 5 };
  if (food.id === 'yen-mach') return { minG: 25, maxG: 60, stepG: 5 };
  if (food.id === 'pho-mai-tuoi') return { minG: 20, maxG: 35, stepG: 5 };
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
  if (food.category === 'fruits') return { minG: 80, maxG: snack ? 200 : 220, stepG: 10 };
  if (food.category === 'dairy') return { minG: 100, maxG: snack ? 220 : 260, stepG: 10 };
  if (food.category === 'eggs') return { minG: 50, maxG: snack ? 100 : 150, stepG: 10 };
  if (food.category === 'beverages') return { minG: 150, maxG: 300, stepG: 10 };
  if (food.category === 'vietnamese_dishes' && food.id.startsWith('vdd-')) {
    return { minG: 120, maxG: snack ? 220 : 400, stepG: 10 };
  }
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
    if (food.servingOnly) continue;
    if (food.category === 'seasonings') continue;
    // Only allow extra-virgin olive oil (5-8g finishing accent) from fats_oils, matching healthy Vietnamese meal templates
    if (food.category === 'fats_oils' && food.id !== 'dau-o-liu') continue;
    if (food.id !== 'dau-o-liu' && !isFoodEligibleForAutoMenu(food)) continue;
    if (
      food.preparationState === 'raw' &&
      food.category !== 'fruits' &&
      food.category !== 'vegetables' &&
      food.id !== 'yen-mach'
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
  goalType?: NutritionTargetSnapshot['goalType'];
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
    goalType,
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

  // Goal-aware Vietnamese preparation preference (PDF 1 & 2: prefer steamed/boiled/grilled lean options when cutting)
  const isCutting = goalType === 'lose_weight' || goalType === 'lose_fat';
  if (isCutting) {
    if (LEAN_MAIN_PROTEIN_IDS.has(food.id) || CALCIUM_DAIRY_IDS.has(food.id)) score += 10;
    if (HEAVY_FRIED_OR_FATTY_IDS.has(food.id)) score -= 18;
  }

  // Prefer Vietnamese dishes and user recipes when appropriate
  if (food.category === 'vietnamese_dishes') score += isCutting ? 6 : 12;
  if (favoriteFoodIds.includes(food.id)) score += 10;

  // Variety vs Allow Repeat controls
  const usedCount = usageCounts.get(food.id) ?? 0;
  if (sameDayFoodIds.has(food.id)) {
    score -= 48; // Avoid eating the exact same dish twice in the same day
  }
  if (repetitionMode === 'variety') {
    if (recentDayFoodIds.has(food.id)) score -= 42;
    score -= usedCount * 26;
    // Deterministic day-index rotation so consecutive days explore diverse ties
    const hash = Array.from(food.id).reduce((acc, ch) => acc + ch.charCodeAt(0), 0);
    score += ((hash + dayIndex * 19) % 13) * 0.75;
  } else {
    // Allow repeat: modest penalty only after 3+ repeats so meal prep stays practical yet not monotonous
    if (usedCount >= 3) score -= (usedCount - 2) * 14;
    if (usedCount === 1 || usedCount === 2) score += 4;
  }

  return { weightG, score };
}

function isPreservedPlannedItem(item: PlannedMealItem): boolean {
  return item.locked || Boolean(item.diaryEntryId);
}

export interface RemovedLockedItemNotice {
  date: string;
  mealType: MealTypeId;
  mealLabel: string;
  foodId: string;
  foodName: string;
  reason: string;
}

function resolveFilterViolationReason(
  food: Food,
  preferences: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'>
): string {
  if (preferences.excludedFoodIds.includes(food.id)) {
    return 'nằm trong danh sách món loại trừ';
  }
  const activePrefs = (preferences.dietaryPreferences ?? []).map((p) => p.toLowerCase().trim());
  const tags = getAllergenTagsForFood(food);
  const labelFor = (id: string) =>
    DIETARY_PREFERENCE_OPTIONS.find((o) => o.id === id)?.label ?? id;

  const matchedReasons: string[] = [];
  if (activePrefs.includes('dairy_free') && tags.includes('dairy')) {
    matchedReasons.push(labelFor('dairy_free'));
  }
  if (activePrefs.includes('seafood_free') && tags.includes('seafood')) {
    matchedReasons.push(labelFor('seafood_free'));
  }
  if (activePrefs.includes('egg_free') && tags.includes('egg')) {
    matchedReasons.push(labelFor('egg_free'));
  }
  if (activePrefs.includes('nut_free') && tags.includes('nut')) {
    matchedReasons.push(labelFor('nut_free'));
  }
  if (
    (activePrefs.includes('vegetarian') || activePrefs.includes('chay')) &&
    (tags.includes('meat') || tags.includes('seafood'))
  ) {
    matchedReasons.push(labelFor('vegetarian'));
  }

  if (matchedReasons.length > 0) {
    return `không phù hợp bộ lọc ${matchedReasons.join(', ')}`;
  }
  return 'không còn phù hợp với bộ lọc dị ứng / chế độ ăn hiện tại';
}

function buildFallbackFoodFromSnapshot(item: PlannedMealItem): Food {
  const s = item.foodSnapshot;
  return {
    id: item.foodId,
    name: s.name,
    aliases: [],
    category: s.category,
    preparationState: s.preparationState,
    nutrientsPer100g: { ...s.nutrientsPer100g },
    portions: [],
    source: s.source,
    dataVersion: s.dataVersion,
    verificationStatus: s.verificationStatus,
    isCustom: s.kind === 'custom_recipe' || s.verificationStatus === 'user_custom',
    incompleteMacros: item.incompleteMacros,
  };
}

function evaluatePlannedItemFilterSafety(params: {
  item: PlannedMealItem;
  allFoods: Food[];
  allFoodMap: Map<string, Food>;
  recipeById: Map<string, CustomRecipe>;
  preferences: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'>;
}): { safe: boolean; reason: string | null } {
  const { item, allFoods, allFoodMap, recipeById, preferences } = params;
  // v0.5 Lyna product safety validation using verified label allergens
  if (item.lynaProductSnapshot || isLynaProductId(item.foodId)) {
    if (preferences.excludedFoodIds.includes(item.foodId)) {
      return { safe: false, reason: 'nằm trong danh sách loại trừ' };
    }
    const lynaProd = getLynaProductById(item.foodId);
    const activePrefs = new Set(
      (preferences.dietaryPreferences ?? []).map((p) => p.toLowerCase().trim())
    );
    const allergens = lynaProd?.verifiedAllergens ?? (item.foodSnapshot.allergenTags ?? []);
    if (
      (activePrefs.has('dairy_free') || activePrefs.has('khong_sua')) &&
      allergens.includes('dairy')
    ) {
      return { safe: false, reason: 'không phù hợp bộ lọc Không dùng sữa / Lactose' };
    }
    if (
      (activePrefs.has('seafood_free') || activePrefs.has('di_ung_hai_san')) &&
      allergens.includes('seafood')
    ) {
      return { safe: false, reason: 'không phù hợp bộ lọc Dị ứng cá & hải sản' };
    }
    if (
      (activePrefs.has('vegetarian') || activePrefs.has('chay')) &&
      (allergens.includes('seafood') || allergens.includes('animal_gelatine'))
    ) {
      return { safe: false, reason: 'không phù hợp chế độ Ăn chay (chứa dầu cá/hải cầu/gelatine)' };
    }
    return { safe: true, reason: null };
  }
  if (item.recipeId) {
    const recipe = recipeById.get(item.recipeId);
    if (recipe) {
      const ok = passesStrictRecipeSafety(recipe, allFoods, preferences);
      if (ok) return { safe: true, reason: null };
      if (preferences.excludedFoodIds.includes(item.foodId)) {
        return { safe: false, reason: 'nằm trong danh sách món loại trừ' };
      }
      return {
        safe: false,
        reason: 'công thức chứa thành phần không còn phù hợp bộ lọc dị ứng / chế độ ăn hiện tại',
      };
    }
  }
  const food = allFoodMap.get(item.foodId) ?? buildFallbackFoodFromSnapshot(item);
  if (passesStrictPlannerSafety(food, preferences)) {
    return { safe: true, reason: null };
  }
  return {
    safe: false,
    reason: resolveFilterViolationReason(food, preferences),
  };
}

function partitionPreservedPlannedItems(params: {
  items: PlannedMealItem[];
  date: string;
  mealType: MealTypeId;
  mealLabel: string;
  allFoods: Food[];
  allFoodMap: Map<string, Food>;
  recipeById: Map<string, CustomRecipe>;
  preferences: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'>;
}): {
  preservedItems: PlannedMealItem[];
  removedLockedItems: RemovedLockedItemNotice[];
} {
  const preservedItems: PlannedMealItem[] = [];
  const removedLockedItems: RemovedLockedItemNotice[] = [];

  for (const item of params.items) {
    if (!isPreservedPlannedItem(item)) continue;
    // Already logged into DailyDiary -> ALWAYS keep the record & historical link!
    if (item.diaryEntryId) {
      preservedItems.push(item);
      continue;
    }
    // Locked but NOT yet eaten -> re-validate against active dietary/allergy/exclusion filters
    const check = evaluatePlannedItemFilterSafety({
      item,
      allFoods: params.allFoods,
      allFoodMap: params.allFoodMap,
      recipeById: params.recipeById,
      preferences: params.preferences,
    });
    if (check.safe) {
      preservedItems.push(item);
    } else {
      removedLockedItems.push({
        date: params.date,
        mealType: params.mealType,
        mealLabel: params.mealLabel,
        foodId: item.foodId,
        foodName: item.foodSnapshot.name,
        reason: check.reason ?? 'không còn phù hợp bộ lọc hiện tại',
      });
    }
  }

  return { preservedItems, removedLockedItems };
}

export function formatRemovedLockedItemsMessage(
  removed: RemovedLockedItemNotice[]
): string | null {
  if (removed.length === 0) return null;
  const uniqueMap = new Map<string, string>();
  for (const r of removed) {
    if (!uniqueMap.has(r.foodName)) {
      uniqueMap.set(r.foodName, r.reason);
    }
  }
  const details = Array.from(uniqueMap.entries())
    .slice(0, 4)
    .map(([name, reason]) => `${name} (${reason})`)
    .join('; ');
  const more = uniqueMap.size > 4 ? ` và ${uniqueMap.size - 4} món khác` : '';
  return `Đã loại ${removed.length} món đã khóa chưa ăn do không còn phù hợp bộ lọc: ${details}${more}.`;
}

/**
 * Sai số cho phép để đánh giá một bữa ăn sau khi cập nhật là "khớp mục tiêu".
 * - Năng lượng: ±6% mục tiêu bữa (tối thiểu ±40 kcal, tối đa ±80 kcal).
 * - Macro: Protein ±max(8 g, 15%), Carbohydrate ±max(12 g, 15%), Lipid ±max(6 g, 15%).
 */
export const MEAL_TARGET_MATCH_TOLERANCE = {
  kcalPctMax: 0.06,
  kcalAbsMin: 40,
  kcalAbsMax: 80,
  proteinAbsMin: 8,
  proteinPctMax: 0.15,
  carbAbsMin: 12,
  carbPctMax: 0.15,
  fatAbsMin: 6,
  fatPctMax: 0.15,
} as const;

export interface MealRegenerationFeedback {
  status: 'matched' | 'deviated' | 'no_suitable_foods';
  mealType: MealTypeId;
  mealLabel: string;
  actualKcal: number;
  targetKcal: number;
  actualProteinG: number;
  targetProteinG: number;
  actualCarbG: number;
  targetCarbG: number;
  actualFatG: number;
  targetFatG: number;
  diffKcal: number;
  diffProteinG: number;
  diffCarbG: number;
  diffFatG: number;
  preservedLockedCount: number;
  preservedLoggedCount: number;
  addedCount: number;
  removedLockedItems?: RemovedLockedItemNotice[];
  deviations: string[];
  message: string;
}

export function evaluateMealRegenerationOutcome(
  meal: PlannedMeal,
  addedCount: number,
  removedLockedItems: RemovedLockedItemNotice[] = []
): MealRegenerationFeedback {
  const actual = sumPlannedMealNutrients(meal.items).totals;
  const target = meal.targetSnapshot;

  const actualKcal = r0(actual.energyKcal);
  const targetKcal = r0(target.targetEnergyKcal);
  const actualProteinG = r1(actual.proteinG ?? 0);
  const targetProteinG = r1(target.proteinTargetG);
  const actualCarbG = r1(actual.carbohydrateG ?? 0);
  const targetCarbG = r1(target.carbohydrateTargetG);
  const actualFatG = r1(actual.fatG ?? 0);
  const targetFatG = r1(target.fatTargetG);

  const diffKcal = r0(actualKcal - targetKcal);
  const diffProteinG = r1(actualProteinG - targetProteinG);
  const diffCarbG = r1(actualCarbG - targetCarbG);
  const diffFatG = r1(actualFatG - targetFatG);

  const preservedLockedCount = meal.items.filter((it) => it.locked).length;
  const preservedLoggedCount = meal.items.filter((it) => Boolean(it.diaryEntryId)).length;

  const preservedParts: string[] = [];
  if (preservedLoggedCount > 0) preservedParts.push(`${preservedLoggedCount} món đã ghi Nhật ký`);
  if (preservedLockedCount > 0) preservedParts.push(`${preservedLockedCount} món đã khóa`);
  const preservedNote =
    preservedParts.length > 0 ? ` · đã giữ nguyên ${preservedParts.join(' & ')}` : '';
  const removedMsg = formatRemovedLockedItemsMessage(removedLockedItems);
  const removedSuffix = removedMsg ? ` ${removedMsg}` : '';

  if (meal.items.length === 0) {
    return {
      status: 'no_suitable_foods',
      mealType: meal.mealType,
      mealLabel: meal.label,
      actualKcal,
      targetKcal,
      actualProteinG,
      targetProteinG,
      actualCarbG,
      targetCarbG,
      actualFatG,
      targetFatG,
      diffKcal,
      diffProteinG,
      diffCarbG,
      diffFatG,
      preservedLockedCount,
      preservedLoggedCount,
      addedCount,
      removedLockedItems,
      deviations: [`thiếu ${targetKcal} kcal`],
      message: `Không tìm thấy món phù hợp cho ${meal.label} với bộ lọc hiện tại (0/${targetKcal} kcal).${removedSuffix} Bạn có thể bấm "Thêm món" để tự chọn.`,
    };
  }

  const kcalTol = Math.min(
    MEAL_TARGET_MATCH_TOLERANCE.kcalAbsMax,
    Math.max(
      MEAL_TARGET_MATCH_TOLERANCE.kcalAbsMin,
      Math.round(targetKcal * MEAL_TARGET_MATCH_TOLERANCE.kcalPctMax)
    )
  );
  const proteinTol = Math.max(
    MEAL_TARGET_MATCH_TOLERANCE.proteinAbsMin,
    r1(targetProteinG * MEAL_TARGET_MATCH_TOLERANCE.proteinPctMax)
  );
  const carbTol = Math.max(
    MEAL_TARGET_MATCH_TOLERANCE.carbAbsMin,
    r1(targetCarbG * MEAL_TARGET_MATCH_TOLERANCE.carbPctMax)
  );
  const fatTol = Math.max(
    MEAL_TARGET_MATCH_TOLERANCE.fatAbsMin,
    r1(targetFatG * MEAL_TARGET_MATCH_TOLERANCE.fatPctMax)
  );

  const deviations: string[] = [];
  if (Math.abs(diffKcal) > kcalTol) {
    deviations.push(
      diffKcal < 0 ? `thiếu ${Math.abs(diffKcal)} kcal` : `vượt ${diffKcal} kcal`
    );
  }
  if (Math.abs(diffProteinG) > proteinTol) {
    deviations.push(
      diffProteinG < 0 ? `thiếu ${Math.abs(diffProteinG)}g Protein` : `vượt ${diffProteinG}g Protein`
    );
  }
  if (Math.abs(diffCarbG) > carbTol) {
    deviations.push(
      diffCarbG < 0 ? `thiếu ${Math.abs(diffCarbG)}g Carb` : `vượt ${diffCarbG}g Carb`
    );
  }
  if (Math.abs(diffFatG) > fatTol) {
    deviations.push(
      diffFatG < 0 ? `thiếu ${Math.abs(diffFatG)}g Lipid` : `vượt ${diffFatG}g Lipid`
    );
  }

  if (deviations.length === 0) {
    return {
      status: 'matched',
      mealType: meal.mealType,
      mealLabel: meal.label,
      actualKcal,
      targetKcal,
      actualProteinG,
      targetProteinG,
      actualCarbG,
      targetCarbG,
      actualFatG,
      targetFatG,
      diffKcal,
      diffProteinG,
      diffCarbG,
      diffFatG,
      preservedLockedCount,
      preservedLoggedCount,
      addedCount,
      removedLockedItems,
      deviations,
      message: `Đã cập nhật ${meal.label}: ${actualKcal}/${targetKcal} kcal — khớp mục tiêu trong sai số cho phép${preservedNote}.${removedSuffix}`,
    };
  }

  return {
    status: 'deviated',
    mealType: meal.mealType,
    mealLabel: meal.label,
    actualKcal,
    targetKcal,
    actualProteinG,
    targetProteinG,
    actualCarbG,
    targetCarbG,
    actualFatG,
    targetFatG,
    diffKcal,
    diffProteinG,
    diffCarbG,
    diffFatG,
    preservedLockedCount,
    preservedLoggedCount,
    addedCount,
    removedLockedItems,
    deviations,
    message: `Đã cập nhật ${meal.label} (${actualKcal}/${targetKcal} kcal${preservedNote}), nhưng còn lệch: ${deviations.join(', ')}.${removedSuffix} Bạn có thể đổi món hoặc thêm/bớt món để tinh chỉnh.`,
  };
}

function buildItemsForActiveMeal(params: {
  meal: PlannedMeal;
  goalType?: NutritionTargetSnapshot['goalType'];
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
    goalType,
    safeFoods,
    recipeByFoodId,
    preferences,
    repetitionMode,
    usageCounts,
    recentDayFoodIds,
    sameDayFoodIds,
    dayIndex,
  } = params;

  const preservedItems = meal.items.filter(isPreservedPlannedItem);
  const preservedTotals = sumPlannedMealNutrients(preservedItems).totals;
  const target = meal.targetSnapshot;

  const remKcal = target.targetEnergyKcal - preservedTotals.energyKcal;
  const remP = Math.max(0, target.proteinTargetG - (preservedTotals.proteinG ?? 0));
  const remC = Math.max(0, target.carbohydrateTargetG - (preservedTotals.carbohydrateG ?? 0));
  const remF = Math.max(0, target.fatTargetG - (preservedTotals.fatG ?? 0));

  // If preserved (locked or already diary-logged) items already fill or exceed the meal target, keep them intact!
  if (preservedItems.length > 0 && remKcal < 70) {
    return {
      items: preservedItems,
      needsMoreFoods: false,
      emptyReason: null,
    };
  }

  // Keep olive oil out of generic meal pools (only added explicitly as a 5-8g finishing accent)
  const oliveOilFood = safeFoods.find((f) => f.id === 'dau-o-liu') ?? null;
  const suitable = safeFoods.filter(
    (f) => f.id !== 'dau-o-liu' && isFoodSuitableForMealType(f, meal.mealType)
  );
  if (suitable.length === 0) {
    const hasPrefs = (preferences.dietaryPreferences?.length ?? 0) > 0;
    return {
      items: preservedItems,
      needsMoreFoods: true,
      emptyReason: hasPrefs
        ? `Không tìm thấy thực phẩm phù hợp cho ${meal.label} sau khi áp dụng bộ lọc dị ứng/chế độ ăn hiện tại. Bạn có thể chủ động thêm món từ thư viện hoặc điều chỉnh bộ lọc.`
        : `Thư viện hiện chưa có món phù hợp cho ${meal.label}. Bạn có thể chủ động thêm món từ thư viện.`,
    };
  }

  const addedItems: PlannedMealItem[] = [];
  const usedInThisMeal = new Set<string>(preservedItems.map((it) => it.foodId));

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
        goalType,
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

  const maybeAddOliveOilAccent = (
    leftKcal: number,
    leftF: number
  ): { kcalUsed: number; fatUsed: number } => {
    if (!oliveOilFood || usedInThisMeal.has(oliveOilFood.id)) {
      return { kcalUsed: 0, fatUsed: 0 };
    }
    if (leftKcal >= 50 && leftF >= 4.5) {
      const oilG = Math.max(5, Math.min(8, Math.round(Math.min(leftF, leftKcal / 9))));
      const itOil = commitPick({ food: oliveOilFood, weightG: oilG });
      return {
        kcalUsed: itOil.nutritionSnapshot.energyKcal,
        fatUsed: itOil.nutritionSnapshot.fatG ?? 0,
      };
    }
    return { kcalUsed: 0, fatUsed: 0 };
  };

  if (isSnackMealType(meal.mealType)) {
    // PDF 1 & 2 Snack archetypes: alternate Calcium-rich dairy/soy + Fresh Vietnamese fruit or light protein
    const calciumDairyPool = suitable.filter(
      (f) => CALCIUM_DAIRY_IDS.has(f.id) || (f.id.startsWith('vdd-') && f.category === 'dairy')
    );
    const fruitPool = suitable.filter(
      (f) => f.category === 'fruits' && f.id !== 'qua-bo-tuoi'
    );
    const preferDairyFirst = dayIndex % 2 === 0 && calciumDairyPool.length > 0;
    const primaryPool = preferDairyFirst
      ? calciumDairyPool
      : fruitPool.length > 0
      ? fruitPool
      : suitable;

    const firstBudget = remKcal > 200 ? remKcal * 0.58 : remKcal;
    const first = pickBest(primaryPool, firstBudget, remP, remC, remF) ?? pickBest(suitable, firstBudget, remP, remC, remF);
    if (first) {
      const it1 = commitPick(first);
      const after1Kcal = remKcal - it1.nutritionSnapshot.energyKcal;
      if (after1Kcal >= 70) {
        const secondPool =
          first.food.category === 'dairy' && fruitPool.length > 0
            ? fruitPool
            : first.food.category === 'fruits' && calciumDairyPool.length > 0
            ? calciumDairyPool
            : suitable.filter((f) => f.category !== first.food.category);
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
    // 4 Rotating Vietnamese + PDF-inspired Breakfast Archetypes
    const completeDishes = suitable.filter(
      (f) =>
        BOWL_OR_PLATE_DISH_IDS.has(f.id) ||
        (f.id.startsWith('vdd-') && f.category === 'vietnamese_dishes') ||
        f.id.startsWith('recipe_')
    );
    const dairyPool = suitable.filter(
      (f) => CALCIUM_DAIRY_IDS.has(f.id) || (f.id.startsWith('vdd-') && f.category === 'dairy')
    );
    const eggPool = suitable.filter((f) => f.category === 'eggs');
    const fruitPool = suitable.filter(
      (f) => f.category === 'fruits' && f.id !== 'qua-bo-tuoi'
    );
    const avocadoFood = suitable.find((f) => f.id === 'qua-bo-tuoi') ?? null;
    const oatsFood = suitable.find((f) => f.id === 'yen-mach') ?? null;
    const breadOrSweetPotatoPool = suitable.filter(
      (f) =>
        ['banh-mi-nguyen-cam', 'banh-mi-viet-nam', 'khoai-lang-luoc', 'ngo-ngot-luoc'].includes(f.id) ||
        (f.id.startsWith('vdd-') &&
          f.category === 'grains_starch' &&
          f.preparationState === 'cooked' &&
          /(khoai|ngô|bánh đúc)/i.test(f.name))
    );

    const archetype = dayIndex % 4;
    let leftKcal = remKcal;
    let leftP = remP;
    let leftC = remC;
    let leftF = remF;

    const subtractItem = (it: PlannedMealItem) => {
      leftKcal -= it.nutritionSnapshot.energyKcal;
      leftP = Math.max(0, leftP - (it.nutritionSnapshot.proteinG ?? 0));
      leftC = Math.max(0, leftC - (it.nutritionSnapshot.carbohydrateG ?? 0));
      leftF = Math.max(0, leftF - (it.nutritionSnapshot.fatG ?? 0));
    };

    if (archetype === 0 && (dairyPool.length > 0 || eggPool.length > 0)) {
      // PDF 1 style: Sữa chua / Sữa chua Hy Lạp / Sữa tươi + Trứng luộc/ốp la + Trái cây + Bơ tươi / Bánh mì nguyên cám
      const dPick = pickBest(dairyPool, leftKcal * 0.34, leftP * 0.4, leftC * 0.3, leftF * 0.3);
      if (dPick) subtractItem(commitPick(dPick));

      if (leftKcal >= 75 && eggPool.length > 0) {
        const ePick = pickBest(eggPool, Math.min(leftKcal * 0.35, 160), leftP * 0.5, 4, leftF * 0.45);
        if (ePick) subtractItem(commitPick(ePick));
      }

      if (leftKcal >= 65 && fruitPool.length > 0) {
        const fPick = pickBest(fruitPool, Math.min(leftKcal * 0.45, 140), 2, leftC * 0.5, 1);
        if (fPick) subtractItem(commitPick(fPick));
      }

      if (leftKcal >= 80) {
        if (avocadoFood && leftF >= 5 && !usedInThisMeal.has(avocadoFood.id) && leftC < 25) {
          subtractItem(
            commitPick({
              food: avocadoFood,
              weightG: sizeFoodToKcalBudget(avocadoFood, Math.min(leftKcal, 95), meal.mealType),
            })
          );
        } else if (breadOrSweetPotatoPool.length > 0) {
          const bPick = pickBest(breadOrSweetPotatoPool, leftKcal, leftP, leftC, leftF);
          if (bPick) subtractItem(commitPick(bPick));
        } else if (avocadoFood && !usedInThisMeal.has(avocadoFood.id)) {
          subtractItem(
            commitPick({
              food: avocadoFood,
              weightG: sizeFoodToKcalBudget(avocadoFood, Math.min(leftKcal, 95), meal.mealType),
            })
          );
        }
      }
    } else if (archetype === 2 && oatsFood && dairyPool.length > 0) {
      // PDF 2 style: Cháo yến mạch / Yến mạch + Sữa tươi/Sữa chua không đường + Chuối/Táo + (Trứng luộc nếu còn ngân sách)
      const oatsW = sizeFoodToKcalBudget(oatsFood, Math.min(leftKcal * 0.36, 200), meal.mealType);
      subtractItem(commitPick({ food: oatsFood, weightG: oatsW }));

      const dPick = pickBest(dairyPool, Math.min(leftKcal * 0.45, 170), leftP * 0.5, leftC * 0.4, leftF * 0.45);
      if (dPick) subtractItem(commitPick(dPick));

      if (leftKcal >= 60 && fruitPool.length > 0) {
        const fPick = pickBest(fruitPool, Math.min(leftKcal * 0.65, 130), 2, leftC * 0.7, 1);
        if (fPick) subtractItem(commitPick(fPick));
      }
      if (leftKcal >= 75 && eggPool.length > 0) {
        const ePick = pickBest(eggPool, Math.min(leftKcal, 155), leftP, leftC, leftF);
        if (ePick) subtractItem(commitPick(ePick));
      }
    } else if (archetype === 3 && breadOrSweetPotatoPool.length > 0 && (eggPool.length > 0 || dairyPool.length > 0)) {
      // PDF 2 style: Bánh mì nguyên cám / Khoai lang + Trứng luộc/ốp la + Sữa tươi/Sữa chua + Trái cây
      const bPick = pickBest(breadOrSweetPotatoPool, leftKcal * 0.42, leftP * 0.25, leftC * 0.55, leftF * 0.2);
      if (bPick) subtractItem(commitPick(bPick));

      if (leftKcal >= 75 && eggPool.length > 0) {
        const ePick = pickBest(eggPool, Math.min(leftKcal * 0.42, 165), leftP * 0.6, 3, leftF * 0.55);
        if (ePick) subtractItem(commitPick(ePick));
      }
      if (leftKcal >= 70 && dairyPool.length > 0) {
        const dPick = pickBest(dairyPool, Math.min(leftKcal * 0.65, 160), leftP, leftC * 0.5, leftF);
        if (dPick) subtractItem(commitPick(dPick));
      }
      if (leftKcal >= 60 && fruitPool.length > 0) {
        const fPick = pickBest(fruitPool, leftKcal, 2, leftC, 1);
        if (fPick) subtractItem(commitPick(fPick));
      }
    } else if (completeDishes.length > 0) {
      // Authentic Vietnamese breakfast dish (Phở bò, Bún bò, Bánh cuốn, Cháo thịt bằm, Hủ tiếu, Bánh mì thịt, Xôi gà)
      const dish = pickBest(completeDishes, leftKcal * 0.86, leftP * 0.85, leftC * 0.85, leftF * 0.85);
      if (dish) {
        subtractItem(commitPick(dish));
        if (leftKcal >= 75) {
          const sidePool = suitable.filter(
            (f) =>
              f.category === 'fruits' ||
              CALCIUM_DAIRY_IDS.has(f.id) ||
              f.category === 'eggs'
          );
          const side = pickBest(
            sidePool.length > 0 ? sidePool : suitable,
            leftKcal,
            leftP,
            leftC,
            leftF
          );
          if (side) subtractItem(commitPick(side));
        }
      }
    }

    // Fallback if strict allergies emptied the chosen archetype pools
    if (addedItems.length === 0) {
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
        leftKcal * 0.55,
        leftP * 0.3,
        leftC * 0.75,
        leftF * 0.35
      );
      if (pick1) subtractItem(commitPick(pick1));
      if (leftKcal >= 65) {
        const pick2 = pickBest(
          proteinPool.length > 0 ? proteinPool : suitable,
          leftKcal,
          leftP,
          leftC,
          leftF
        );
        if (pick2) subtractItem(commitPick(pick2));
      }
    }
  } else {
    // Lunch / Dinner: 5 PDF-inspired Vietnamese meal archetypes rotating Starch + Lean Protein + Veg/Salad + Calcium/Healthy Fat
    const completeDishes = suitable.filter(
      (f) =>
        BOWL_OR_PLATE_DISH_IDS.has(f.id) ||
        (f.id.startsWith('vdd-') && f.category === 'vietnamese_dishes') ||
        f.id.startsWith('recipe_')
    );
    const riceStarchPool = suitable.filter((f) => ['com-gao-lut', 'com-trang'].includes(f.id));
    const noodleStarchPool = suitable.filter((f) => ['bun-tuoi', 'banh-pho-tuoi'].includes(f.id));
    const tuberStarchPool = suitable.filter(
      (f) =>
        ['khoai-lang-luoc', 'khoai-tay-luoc', 'ngo-ngot-luoc'].includes(f.id) ||
        (f.id.startsWith('vdd-') &&
          f.category === 'grains_starch' &&
          f.preparationState === 'cooked' &&
          /(khoai|ngô|sắn)/i.test(f.name))
    );
    const starchPool = suitable.filter(
      (f) => MAIN_STARCH_IDS.has(f.id) || f.category === 'grains_starch'
    );
    const leanProteinPool = suitable.filter((f) => LEAN_MAIN_PROTEIN_IDS.has(f.id));
    const seafoodPool = suitable.filter(
      (f) => f.category === 'fish_seafood' || f.id === 'ca-ngu-ngam-nuoc-dong-hop'
    );
    const saladProteinPool = suitable.filter((f) =>
      ['uc-ga-luoc-chin', 'tom-luoc-chin', 'ca-ngu-ngam-nuoc-dong-hop', 'ca-hoi-ap-chao', 'trung-ga-luoc', 'dau-phu-trang'].includes(f.id)
    );
    const proteinPool = suitable.filter(
      (f) =>
        MAIN_PROTEIN_IDS.has(f.id) ||
        f.category === 'meat_poultry' ||
        f.category === 'fish_seafood' ||
        f.category === 'eggs' ||
        f.id === 'dau-phu-trang'
    );
    const saladVegPool = suitable.filter((f) => SALAD_VEG_IDS.has(f.id));
    const cookedVegPool = suitable.filter(
      (f) =>
        (MAIN_VEG_OR_SOUP_IDS.has(f.id) ||
          (f.id.startsWith('vdd-') &&
            f.category === 'vegetables' &&
            f.preparationState === 'cooked')) &&
        !SALAD_VEG_IDS.has(f.id)
    );
    const vegPool = suitable.filter(
      (f) => MAIN_VEG_OR_SOUP_IDS.has(f.id) || f.category === 'vegetables'
    );
    const tofuFood = suitable.find((f) => f.id === 'dau-phu-trang') ?? null;

    const isLunch = meal.mealType === 'lunch';
    const isCutting = goalType === 'lose_weight' || goalType === 'lose_fat';
    const preferCompleteDish =
      completeDishes.length > 0 &&
      isLunch &&
      (isCutting ? dayIndex === 2 : dayIndex % 3 === 1);

    let leftKcal = remKcal;
    let leftP = remP;
    let leftC = remC;
    let leftF = remF;

    const subtractItem = (it: PlannedMealItem) => {
      leftKcal -= it.nutritionSnapshot.energyKcal;
      leftP = Math.max(0, leftP - (it.nutritionSnapshot.proteinG ?? 0));
      leftC = Math.max(0, leftC - (it.nutritionSnapshot.carbohydrateG ?? 0));
      leftF = Math.max(0, leftF - (it.nutritionSnapshot.fatG ?? 0));
    };

    if (preferCompleteDish) {
      const dishPool = isCutting
        ? completeDishes.filter((f) => !HEAVY_FRIED_OR_FATTY_IDS.has(f.id))
        : completeDishes;
      const dish = pickBest(
        dishPool.length > 0 ? dishPool : completeDishes,
        leftKcal * 0.88,
        leftP * 0.85,
        leftC * 0.88,
        leftF * 0.85
      );
      if (dish) {
        subtractItem(commitPick(dish));
        if (leftKcal >= 45 && vegPool.length > 0) {
          const veg = pickBest(vegPool, Math.min(leftKcal, 90), 3, 8, 2);
          if (veg) subtractItem(commitPick(veg));
        }
      }
    } else if (starchPool.length > 0 && proteinPool.length > 0) {
      // Rotate starch & veg archetypes cleanly between Lunch and Dinner across the 7 days (PDF 1 & 2)
      let preferredStarchPool = starchPool;
      let preferredProteinPool = isCutting && leanProteinPool.length > 0 ? leanProteinPool : proteinPool;
      let preferredVegPool = cookedVegPool.length > 0 ? cookedVegPool : vegPool;
      let useTofuCalciumSide = false;

      if (isLunch) {
        const lunchStyle = dayIndex % 4;
        if (lunchStyle === 0 || lunchStyle === 3) {
          // Cơm gạo lứt / cơm trắng + Đạm nạc + Rau luộc/hấp + Dầu ô liu nhẹ
          preferredStarchPool = riceStarchPool.length > 0 ? riceStarchPool : starchPool;
        } else if (lunchStyle === 1) {
          // Cơm + Hải sản (Tôm/Cá thu/Cá hồi/Cá lóc) + Rau xanh + Đậu phụ trắng (giàu canxi)
          preferredStarchPool = riceStarchPool.length > 0 ? riceStarchPool : starchPool;
          if (seafoodPool.length > 0) preferredProteinPool = seafoodPool;
          useTofuCalciumSide = true;
        } else {
          // Salad Đạm (Cá ngừ / Ức gà / Tôm + Xà lách/Dưa chuột/Cà chua + Dầu ô liu) + Cơm gạo lứt/Khoai lang
          if (saladProteinPool.length > 0) preferredProteinPool = saladProteinPool;
          if (saladVegPool.length > 0) preferredVegPool = saladVegPool;
        }
      } else {
        // Dinner rotates Bún tươi -> Khoai lang/Khoai tây -> Salad đạm nhẹ -> Cơm gạo lứt + Đậu phụ
        const dinnerStyle = dayIndex % 4;
        if (dinnerStyle === 0) {
          preferredStarchPool = noodleStarchPool.length > 0 ? noodleStarchPool : starchPool;
          if (seafoodPool.length > 0) preferredProteinPool = seafoodPool;
          useTofuCalciumSide = true;
        } else if (dinnerStyle === 1) {
          preferredStarchPool = tuberStarchPool.length > 0 ? tuberStarchPool : starchPool;
        } else if (dinnerStyle === 2) {
          if (saladProteinPool.length > 0) preferredProteinPool = saladProteinPool;
          if (saladVegPool.length > 0) preferredVegPool = saladVegPool;
          preferredStarchPool =
            noodleStarchPool.length > 0
              ? noodleStarchPool
              : tuberStarchPool.length > 0
              ? tuberStarchPool
              : starchPool;
        } else {
          preferredStarchPool = riceStarchPool.length > 0 ? riceStarchPool : starchPool;
          useTofuCalciumSide = true;
        }
      }

      // 1) Veg/Salad (~50–80 kcal)
      if (preferredVegPool.length > 0 && leftKcal >= 240) {
        const veg = pickBest(preferredVegPool, Math.min(70, leftKcal * 0.14), 3, 8, 2);
        if (veg) subtractItem(commitPick(veg));
      }

      // 2) Main lean protein (~42% of remaining kcal)
      const protBudget = Math.max(120, leftKcal * 0.43);
      const prot =
        pickBest(preferredProteinPool, protBudget, leftP * 0.78, leftC * 0.1, leftF * 0.65) ??
        pickBest(proteinPool, protBudget, leftP * 0.78, leftC * 0.1, leftF * 0.65);
      if (prot) subtractItem(commitPick(prot));

      // 3) Optional Calcium-rich Tofu side (50–80g, PDF 1 & 2) if meal still has room & protein/kcal budget
      if (
        useTofuCalciumSide &&
        tofuFood &&
        !usedInThisMeal.has(tofuFood.id) &&
        leftKcal >= 180 &&
        leftP >= 6
      ) {
        const tofuW = Math.min(80, Math.max(50, roundToStep((Math.min(75, leftKcal * 0.25) / 95) * 100, 10)));
        subtractItem(commitPick({ food: tofuFood, weightG: tofuW }));
      }

      // 4) Reserve small healthy olive oil accent (5–8g) when boiled/steamed meal needs healthy fat
      const oliveUsed = maybeAddOliveOilAccent(leftKcal, leftF);
      leftKcal -= oliveUsed.kcalUsed;
      leftF = Math.max(0, leftF - oliveUsed.fatUsed);

      // 5) Starch filling remaining carb & energy
      if (leftKcal >= 70) {
        const starch =
          pickBest(preferredStarchPool, leftKcal, leftP, leftC, leftF) ??
          pickBest(starchPool, leftKcal, leftP, leftC, leftF);
        if (starch) subtractItem(commitPick(starch));
      }

      // 6) If a large redistributed meal target still has significant leftover energy (>= 140 kcal),
      // add one clean complementary carb/protein side so the meal approaches the target more closely
      if (leftKcal >= 140) {
        const extraPool = leftC >= leftP * 1.4 && starchPool.length > 0
          ? starchPool
          : proteinPool.length > 0
          ? [...starchPool, ...proteinPool]
          : suitable;
        const extra = pickBest(extraPool, leftKcal, leftP, leftC, leftF);
        if (extra) subtractItem(commitPick(extra));
      }
    } else {
      // Fallback if strict dietary filter left only a narrow subset (e.g., strict vegan/allergy combo)
      const first = pickBest(suitable, remKcal * 0.6, remP * 0.6, remC * 0.6, remF * 0.6);
      if (first) {
        const it1 = commitPick(first);
        const remAfter1 = remKcal - it1.nutritionSnapshot.energyKcal;
        if (remAfter1 >= 70) {
          const second = pickBest(
            suitable,
            remAfter1,
            Math.max(0, remP - (it1.nutritionSnapshot.proteinG ?? 0)),
            Math.max(0, remC - (it1.nutritionSnapshot.carbohydrateG ?? 0)),
            Math.max(0, remF - (it1.nutritionSnapshot.fatG ?? 0))
          );
          if (second) commitPick(second);
        }
      }
    }
  }

  const finalItems = [...preservedItems, ...addedItems];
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

export interface MealPlanMicronutrientReferenceOptions {
  standard?: 'vdd2025' | 'nasem_v3';
  vddOptions?: Vdd2025ResolutionOptions;
}

export function resolveMealPlanMicronutrientReferenceSnapshot(
  profile: UserProfile,
  options?: MealPlanMicronutrientReferenceOptions
): DailyMicronutrientReferenceSnapshot {
  if (options?.standard === 'nasem_v3') {
    return buildDailyMicronutrientReferenceSnapshot(profile);
  }
  return buildVdd2025ReferenceSnapshotForProfile(profile, options?.vddOptions);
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
  micronutrientReferenceOptions?: MealPlanMicronutrientReferenceOptions;
}

export interface GenerateMealPlanResult {
  ok: boolean;
  error?: string;
  mealPlan?: MealPlan;
  removedLockedItems?: RemovedLockedItemNotice[];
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
  if (
    profile.specialCondition === 'medical_condition' ||
    profile.specialCondition === 'eating_disorder_risk'
  ) {
    return {
      ok: false,
      error:
        'Hồ sơ thuộc nhóm có bệnh lý đặc biệt hoặc nguy cơ rối loạn ăn uống cần giám sát y khoa, nên hệ thống không tự tạo thực đơn tự động.',
    };
  }
  if (planSummary.energy.isBlockedBySafetyFloor) {
    return {
      ok: false,
      error:
        planSummary.energy.safetyAdjustmentReason ??
        'Mức năng lượng theo tốc độ giảm cân đã chọn thấp hơn ngưỡng an toàn nên hệ thống chặn tạo hoặc cập nhật thực đơn tự động. Vui lòng chọn tốc độ giảm nhẹ hơn hoặc chuyển về duy trì.',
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

  const mealTypes = resolveMealTypesForProfile(
    profile.mealsPerDay,
    profile.preferredSnackMealTypes
  );
  const rawPcts =
    profile.mealEnergyPercentages && profile.mealEnergyPercentages.length === mealTypes.length
      ? [...profile.mealEnergyPercentages]
      : getDefaultMealPercentagesForTypes(mealTypes);

  const targetSnapshot: NutritionTargetSnapshot = {
    bmi: planSummary.bmi.value,
    ree: planSummary.ree.kcal,
    tdee: planSummary.tdee.kcal,
    targetEnergy: planSummary.energy.targetKcal,
    proteinTarget: planSummary.macros.proteinGrams,
    carbohydrateTarget: planSummary.macros.carbGrams,
    fatTarget: planSummary.macros.lipidGrams,
    goalType: planSummary.energy.effectiveGoal,
    formulaVersion:
      planSummary.energy.energyBasisSource === 'vdd_2025'
        ? 'vdd-2025-bang5+lyna-v0.4'
        : 'mifflin-st-jeor-1990+lyna-v0.4',
  };

  const microRefSnapshot = resolveMealPlanMicronutrientReferenceSnapshot(
    profile,
    params.micronutrientReferenceOptions
  );
  const reconciledTargets = reconcileMealTargetsToDailyTotal(
    mealTypes.map((_, idx) => buildMealTarget(targetSnapshot, rawPcts[idx] ?? 25)),
    targetSnapshot
  );

  const { foods: safeFoods, recipeByFoodId } = collectSafePlannerCatalog(
    allFoods,
    customRecipes,
    preferences
  );
  const allFoodMap = new Map(allFoods.map((f) => [f.id, f]));
  const recipeById = new Map(customRecipes.map((r) => [r.id, r]));
  const removedLockedItems: RemovedLockedItemNotice[] = [];

  const usageCounts = new Map<string, number>();
  let prevDayFoodIds = new Set<string>();
  const days: MealPlanDay[] = [];

  for (let dayIndex = 0; dayIndex < durationDays; dayIndex++) {
    const date = shiftDateString(startDate, dayIndex);
    const existingDay = existingPlan?.days.find((d) => d.date === date) ?? null;
    const sameDayFoodIds = new Set<string>();

    // Prepare meal slots preserving skipped status, diary-logged items, and filter-safe locked items
    const initialMeals: PlannedMeal[] = mealTypes.map((mealType, idx) => {
      const existingMeal = existingDay?.meals.find((m) => m.mealType === mealType) ?? null;
      const origTarget = reconciledTargets[idx];
      let preservedItems: PlannedMealItem[] = [];
      if (existingMeal && existingMeal.status !== 'skipped') {
        const partitioned = partitionPreservedPlannedItems({
          items: existingMeal.items,
          date,
          mealType,
          mealLabel: MEAL_TYPE_LABELS[mealType],
          allFoods,
          allFoodMap,
          recipeById,
          preferences,
        });
        preservedItems = partitioned.preservedItems;
        removedLockedItems.push(...partitioned.removedLockedItems);
      }
      for (const pi of preservedItems) {
        sameDayFoodIds.add(pi.foodId);
        usageCounts.set(pi.foodId, (usageCounts.get(pi.foodId) ?? 0) + 1);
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
            : preservedItems,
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
        goalType: targetSnapshot.goalType,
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

  return { ok: true, mealPlan, removedLockedItems };
}

export function regenerateMealPlanDayWithFeedback(params: {
  mealPlan: MealPlan;
  date: string;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences?: UserFoodPreferences;
  micronutrientReferenceSnapshot?: DailyMicronutrientReferenceSnapshot;
}): {
  mealPlan: MealPlan;
  removedLockedItems: RemovedLockedItemNotice[];
} {
  const { mealPlan, date, allFoods, customRecipes, micronutrientReferenceSnapshot } = params;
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
  const allFoodMap = new Map(allFoods.map((f) => [f.id, f]));
  const recipeById = new Map(customRecipes.map((r) => [r.id, r]));
  const removedLockedItems: RemovedLockedItemNotice[] = [];

  // Count usage from other days to keep variety coherent
  const usageCounts = new Map<string, number>();
  const targetIdx = mealPlan.days.findIndex((d) => d.date === date);
  if (targetIdx < 0) return { mealPlan, removedLockedItems };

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
      const partitioned = partitionPreservedPlannedItems({
        items: m.items,
        date,
        mealType: m.mealType,
        mealLabel: m.label,
        allFoods,
        allFoodMap,
        recipeById,
        preferences: prefs,
      });
      removedLockedItems.push(...partitioned.removedLockedItems);
      partitioned.preservedItems.forEach((pi) => sameDayFoodIds.add(pi.foodId));
      return { ...m, items: partitioned.preservedItems };
    }),
  });

  const nextMeals = preparedDay.meals.map((m) => {
    if (m.status === 'skipped') return m;
    const built = buildItemsForActiveMeal({
      meal: m,
      goalType: mealPlan.targetSnapshot.goalType,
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
    idx === targetIdx
      ? {
          ...preparedDay,
          ...(micronutrientReferenceSnapshot ? { micronutrientReferenceSnapshot } : {}),
          meals: nextMeals,
        }
      : d
  );

  return {
    mealPlan: {
      ...mealPlan,
      ...(micronutrientReferenceSnapshot ? { micronutrientReferenceSnapshot } : {}),
      preferencesSnapshot: {
        ...mealPlan.preferencesSnapshot,
        dietaryPreferences: [...prefs.dietaryPreferences],
        excludedFoodIds: [...prefs.excludedFoodIds],
        favoriteFoodIds: [...prefs.favoriteFoodIds],
      },
      days: nextDays,
      updatedAt: new Date().toISOString(),
    },
    removedLockedItems,
  };
}

/**
 * Regenerates a single day inside an existing MealPlan, keeping filter-safe locked items & diary-logged items untouched
 * and respecting skipped meals, without touching any other day or diary records.
 */
export function regenerateMealPlanDay(params: {
  mealPlan: MealPlan;
  date: string;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences?: UserFoodPreferences;
}): MealPlan {
  return regenerateMealPlanDayWithFeedback(params).mealPlan;
}

/**
 * Regenerates dishes & portions for a SINGLE active meal to match its current `targetSnapshot`
 * (for example after skipping another meal or changing the redistribution mode/ratios),
 * returning both the updated MealPlan and honest outcome feedback evaluated on actual resulting totals.
 * - Preserves all locked items AND all items already logged to DailyDiary (`diaryEntryId`).
 * - Leaves all other meals in the day, other days, and DailyDiary completely untouched.
 */
export function regenerateSinglePlannedMealWithFeedback(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences?: UserFoodPreferences;
  micronutrientReferenceSnapshot?: DailyMicronutrientReferenceSnapshot;
}): {
  mealPlan: MealPlan;
  feedback: MealRegenerationFeedback | null;
} {
  const { mealPlan, date, mealType, allFoods, customRecipes, micronutrientReferenceSnapshot } = params;
  const targetIdx = mealPlan.days.findIndex((d) => d.date === date);
  if (targetIdx < 0) return { mealPlan, feedback: null };

  const targetDay = mealPlan.days[targetIdx];
  const targetMeal = targetDay.meals.find((m) => m.mealType === mealType);
  if (!targetMeal || targetMeal.status === 'skipped') return { mealPlan, feedback: null };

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
  const allFoodMap = new Map(allFoods.map((f) => [f.id, f]));
  const recipeById = new Map(customRecipes.map((r) => [r.id, r]));

  const usageCounts = new Map<string, number>();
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

  // Preserve diary-logged items & filter-safe locked items; drop locked unlogged items that violate active filters
  const partitionedTarget = partitionPreservedPlannedItems({
    items: targetMeal.items,
    date,
    mealType,
    mealLabel: targetMeal.label,
    allFoods,
    allFoodMap,
    recipeById,
    preferences: prefs,
  });
  const preservedItems = partitionedTarget.preservedItems;
  const removedLockedItems = partitionedTarget.removedLockedItems;
  const preservedIds = new Set(preservedItems.map((it) => it.stableItemId));

  const sameDayFoodIds = new Set<string>();
  for (const m of targetDay.meals) {
    if (m.status === 'skipped') continue;
    if (m.mealType === mealType) {
      for (const it of m.items) {
        if (preservedIds.has(it.stableItemId)) {
          sameDayFoodIds.add(it.foodId);
        } else {
          recentDayFoodIds.add(it.foodId);
        }
      }
    } else {
      for (const it of m.items) {
        sameDayFoodIds.add(it.foodId);
      }
    }
  }

  const preservedOnlyMeal: PlannedMeal = {
    ...targetMeal,
    items: preservedItems,
  };

  const built = buildItemsForActiveMeal({
    meal: preservedOnlyMeal,
    goalType: mealPlan.targetSnapshot.goalType,
    safeFoods,
    recipeByFoodId,
    preferences: prefs,
    repetitionMode: mealPlan.preferencesSnapshot.repetitionMode,
    usageCounts,
    recentDayFoodIds,
    sameDayFoodIds,
    dayIndex: targetDay.dayIndex,
  });

  const updatedMeal: PlannedMeal = {
    ...targetMeal,
    items: built.items,
    needsMoreFoods: built.needsMoreFoods,
    emptyReason: built.emptyReason,
  };

  const addedCount = Math.max(0, built.items.length - preservedItems.length);
  const feedback = evaluateMealRegenerationOutcome(
    updatedMeal,
    addedCount,
    removedLockedItems
  );

  const nextDays = mealPlan.days.map((d, idx) => {
    if (idx !== targetIdx) return d;
    return {
      ...d,
      ...(micronutrientReferenceSnapshot ? { micronutrientReferenceSnapshot } : {}),
      meals: d.meals.map((m) => (m.mealType === mealType ? updatedMeal : m)),
    };
  });

  return {
    mealPlan: {
      ...mealPlan,
      ...(micronutrientReferenceSnapshot ? { micronutrientReferenceSnapshot } : {}),
      preferencesSnapshot: {
        ...mealPlan.preferencesSnapshot,
        dietaryPreferences: [...prefs.dietaryPreferences],
        excludedFoodIds: [...prefs.excludedFoodIds],
        favoriteFoodIds: [...prefs.favoriteFoodIds],
      },
      days: nextDays,
      updatedAt: new Date().toISOString(),
    },
    feedback,
  };
}

export function regenerateSinglePlannedMeal(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences?: UserFoodPreferences;
}): MealPlan {
  return regenerateSinglePlannedMealWithFeedback(params).mealPlan;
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
  const allowOliveOilSwap = HEALTHY_FAT_ACCENT_IDS.has(oldItem.foodId);
  const suitable = safeFoods.filter(
    (f) =>
      f.id !== oldItem.foodId &&
      !otherMealFoodIds.has(f.id) &&
      (allowOliveOilSwap || f.id !== 'dau-o-liu') &&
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

/**
 * Adds a user-selected Lyna product to an ACTIVE meal inside a MealPlan.
 * - Strictly rejects skipped meals (advises user to choose an active meal or restore first).
 * - Never replaces regular meals; appends as a separate planned item with frozen snapshot.
 */
export function addLynaProductToPlannedMeal(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  product: LynaProduct;
  servings: number;
  profileAge?: number;
  diaryForDate?: DailyDiary | null;
}): { ok: boolean; error?: string; mealPlan: MealPlan; addedItem?: PlannedMealItem } {
  const { mealPlan, date, mealType, product, servings, profileAge, diaryForDate } = params;
  if (!Number.isFinite(servings) || servings <= 0) {
    return { ok: false, error: 'Khẩu phần sản phẩm phải lớn hơn 0.', mealPlan };
  }
  const day = mealPlan.days.find((d) => d.date === date);
  const meal = day?.meals.find((m) => m.mealType === mealType);
  if (!day || !meal) {
    return { ok: false, error: 'Không tìm thấy bữa ăn trong thực đơn.', mealPlan };
  }
  if (meal.status === 'skipped') {
    return {
      ok: false,
      error: `${meal.label} đang ở trạng thái bỏ bữa. Vui lòng chọn một bữa đang hoạt động hoặc khôi phục bữa trước khi thêm sản phẩm Lyna.`,
      mealPlan,
    };
  }

  const effectiveAge = profileAge ?? mealPlan.profileSnapshot.age;
  const combined = countCombinedDailyLynaServings({
    date,
    productId: product.id,
    diary: diaryForDate,
    mealPlanDay: day,
  });
  const limitCheck = validateLynaServingLimit({
    product,
    age: effectiveAge,
    requestedServings: servings,
    combinedUsedToday: combined.totalServings,
    combinedUsedInMeal: combined.byMealType[mealType] ?? 0,
    mealLabel: meal.label,
  });
  if (!limitCheck.ok) {
    return {
      ok: false,
      error: limitCheck.error ?? 'Vượt giới hạn khẩu phần sản phẩm Lyna trong ngày.',
      mealPlan,
    };
  }

  const newItem = createPlannedItemFromLynaProduct({
    product,
    servings,
    locked: false,
  });

  return {
    ok: true,
    addedItem: newItem,
    mealPlan: {
      ...mealPlan,
      days: mealPlan.days.map((d) => {
        if (d.date !== date) return d;
        const updated: MealPlanDay = {
          ...d,
          meals: d.meals.map((m) => {
            if (m.mealType !== mealType) return m;
            return {
              ...m,
              items: [...m.items, newItem],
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
 * Updates the planned serving count of a Lyna product item inside a MealPlan.
 * Never mutates any already-logged DailyDiary record!
 */
export function updateLynaProductServingsInMealPlan(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  stableItemId: string;
  newServings: number;
  profileAge?: number;
  diaryForDate?: DailyDiary | null;
}): { ok: boolean; error?: string; mealPlan: MealPlan } {
  const { mealPlan, date, mealType, stableItemId, newServings, profileAge, diaryForDate } = params;
  if (!Number.isFinite(newServings) || newServings <= 0) {
    return { ok: false, error: 'Khẩu phần sản phẩm phải lớn hơn 0.', mealPlan };
  }
  const day = mealPlan.days.find((d) => d.date === date);
  const meal = day?.meals.find((m) => m.mealType === mealType);
  const item = meal?.items.find((it) => it.stableItemId === stableItemId);
  if (!day || !meal || !item || !item.lynaProductSnapshot) {
    return { ok: false, error: 'Không tìm thấy sản phẩm Lyna cần chỉnh khẩu phần.', mealPlan };
  }

  const product = getLynaProductById(item.foodId);
  if (product) {
    const effectiveAge = profileAge ?? mealPlan.profileSnapshot.age;
    const combined = countCombinedDailyLynaServings({
      date,
      productId: product.id,
      diary: diaryForDate,
      mealPlanDay: day,
    });
    // Check whether this planned item currently contributes to combinedUsedToday
    // (unlinked items in active meals contribute their current servings; linked items already count via Diary)
    const isLinkedInDiary =
      Boolean(item.diaryEntryId) &&
      Boolean(
        diaryForDate?.meals.some((m) =>
          m.items.some((di) => di.id === item.diaryEntryId || di.plannedItemId === item.stableItemId)
        )
      );
    const existingContribution =
      meal.status !== 'skipped' && !isLinkedInDiary
        ? item.lynaProductSnapshot.servings
        : 0;
    const mealUsed = combined.byMealType[mealType] ?? 0;
    const limitCheck = validateLynaServingLimit({
      product,
      age: effectiveAge,
      requestedServings: newServings,
      combinedUsedToday: isLinkedInDiary ? item.lynaProductSnapshot.servings : combined.totalServings,
      existingItemContributionInCombined: isLinkedInDiary
        ? item.lynaProductSnapshot.servings
        : existingContribution,
      combinedUsedInMeal: isLinkedInDiary ? item.lynaProductSnapshot.servings : mealUsed,
      existingItemContributionInMeal: isLinkedInDiary
        ? item.lynaProductSnapshot.servings
        : existingContribution,
      mealLabel: meal.label,
    });
    if (!limitCheck.ok) {
      return {
        ok: false,
        error: limitCheck.error ?? 'Vượt giới hạn khẩu phần sản phẩm Lyna.',
        mealPlan,
      };
    }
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
            return {
              ...m,
              items: m.items.map((it) =>
                it.stableItemId === stableItemId ? rescaleLynaPlannedItem(it, newServings) : it
              ),
            };
          }),
        };
        return recomputePlanDayRedistribution(updated);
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

export interface RemovedRestoredItemNotice {
  date: string;
  mealType: MealTypeId;
  mealLabel: string;
  foodId: string;
  foodName: string;
  wasLocked: boolean;
  reason: string;
}

export function formatRemovedRestoredItemsMessage(
  removed: RemovedRestoredItemNotice[]
): string | null {
  if (removed.length === 0) return null;
  const uniqueMap = new Map<string, string>();
  for (const r of removed) {
    if (!uniqueMap.has(r.foodName)) {
      uniqueMap.set(r.foodName, r.reason);
    }
  }
  const details = Array.from(uniqueMap.entries())
    .slice(0, 4)
    .map(([name, reason]) => `${name} (${reason})`)
    .join('; ');
  const more = uniqueMap.size > 4 ? ` và ${uniqueMap.size - 4} món khác` : '';
  return `Đã loại ${removed.length} món chưa ăn khi khôi phục bữa do không còn phù hợp bộ lọc hiện tại: ${details}${more}.`;
}

/**
 * Restores a previously skipped meal in the MealPlan while re-validating ALL unlogged items
 * (both locked and regular, plus individually excluded foods) against active dietary/allergy preferences.
 * - Unlogged violating items are removed and reported clearly with reasons.
 * - Safe items remain restored and keep their locked state.
 * - Items already logged to DailyDiary (`diaryEntryId`) keep their historical link intact.
 * - Recalculates active meal targets and `unallocatedNutrients` accurately even if 0 items remain.
 */
export function restorePlannedMealWithFeedback(params: {
  mealPlan: MealPlan;
  date: string;
  mealType: MealTypeId;
  allFoods?: Food[];
  customRecipes?: CustomRecipe[];
  preferences?: UserFoodPreferences;
  profileAge?: number;
  diaryForDate?: DailyDiary | null;
}): {
  ok: boolean;
  error?: string;
  blockedByLynaLimit?: boolean;
  mealPlan: MealPlan;
  removedItems: RemovedRestoredItemNotice[];
  restoredMeal: PlannedMeal | null;
} {
  const { mealPlan, date, mealType, profileAge, diaryForDate } = params;
  const now = new Date().toISOString();
  const prefs = params.preferences ?? {
    dietaryPreferences: mealPlan.preferencesSnapshot.dietaryPreferences,
    excludedFoodIds: mealPlan.preferencesSnapshot.excludedFoodIds,
    favoriteFoodIds: mealPlan.preferencesSnapshot.favoriteFoodIds,
    recentFoodIds: [],
  };
  const allFoods = params.allFoods ?? [];
  const customRecipes = params.customRecipes ?? [];
  const allFoodMap = new Map(allFoods.map((f) => [f.id, f]));
  const recipeById = new Map(customRecipes.map((r) => [r.id, r]));

  const targetDay = mealPlan.days.find((d) => d.date === date);
  const targetMeal = targetDay?.meals.find((m) => m.mealType === mealType);
  if (!targetDay || !targetMeal) {
    return {
      ok: false,
      error: 'Không tìm thấy bữa ăn cần khôi phục trong thực đơn.',
      mealPlan,
      removedItems: [],
      restoredMeal: null,
    };
  }

  // Step 1: Pre-compute filter-safe items for the meal to be restored (without mutating mealPlan yet)
  const keptItems: PlannedMealItem[] = [];
  const removedItems: RemovedRestoredItemNotice[] = [];
  for (const item of targetMeal.items) {
    // Already logged into DailyDiary -> preserve record & historical link (never treat as a new unconfirmed item)
    if (item.diaryEntryId) {
      keptItems.push(item);
      continue;
    }
    const check = evaluatePlannedItemFilterSafety({
      item,
      allFoods,
      allFoodMap,
      recipeById,
      preferences: prefs,
    });
    if (check.safe) {
      keptItems.push(item);
    } else {
      removedItems.push({
        date,
        mealType,
        mealLabel: targetMeal.label,
        foodId: item.foodId,
        foodName: item.foodSnapshot.name,
        wasLocked: item.locked,
        reason: check.reason ?? 'không còn phù hợp bộ lọc hiện tại',
      });
    }
  }

  // Step 2: Validate combined Lyna daily & per-meal caps BEFORE restoring the skipped meal
  // Linked items are already counted ONCE via actual Diary quantity, so only unlinked kept Lyna items add new servings.
  if (targetMeal.status === 'skipped') {
    const loggedEntryIds = new Set<string>();
    const loggedPlannedItemIds = new Set<string>();
    if (diaryForDate && diaryForDate.date === date) {
      for (const dm of diaryForDate.meals) {
        for (const di of dm.items) {
          loggedEntryIds.add(di.id);
          if (di.plannedItemId) loggedPlannedItemIds.add(di.plannedItemId);
        }
      }
    }

    const unlinkedRestoringByProduct = new Map<LynaProductId, number>();
    for (const item of keptItems) {
      if (!item.lynaProductSnapshot) continue;
      const isLinkedToDiary =
        (Boolean(item.diaryEntryId) && loggedEntryIds.has(item.diaryEntryId!)) ||
        loggedPlannedItemIds.has(item.stableItemId);
      if (isLinkedToDiary) continue;
      const pid = item.lynaProductSnapshot.productId;
      const cur = unlinkedRestoringByProduct.get(pid) ?? 0;
      unlinkedRestoringByProduct.set(
        pid,
        Math.round((cur + item.lynaProductSnapshot.servings) * 100) / 100
      );
    }

    const effectiveAge = profileAge ?? mealPlan.profileSnapshot.age;
    const fmtQty = (n: number) =>
      (Math.round(n * 100) / 100).toLocaleString('vi-VN', {
        minimumFractionDigits: 0,
        maximumFractionDigits: 2,
      });

    for (const [productId, restoringServings] of unlinkedRestoringByProduct.entries()) {
      if (restoringServings <= 0) continue;
      const prod = getLynaProductById(productId);
      if (!prod) continue;
      const rule = getAgeBasedLynaDoseRule(prod, effectiveAge);
      const currentCombined = countCombinedDailyLynaServings({
        date,
        productId,
        diary: diaryForDate,
        mealPlanDay: targetDay,
      });

      const projectedDaily =
        Math.round((currentCombined.totalServings + restoringServings) * 100) / 100;
      if (!rule.eligibleByAge || projectedDaily > rule.maxDailyServings + 0.001) {
        const excess = Math.max(
          0,
          Math.round((projectedDaily - rule.maxDailyServings) * 100) / 100
        );
        return {
          ok: false,
          blockedByLynaLimit: true,
          error: !rule.eligibleByAge
            ? `Không thể khôi phục ${targetMeal.label}: ${prod.shortName} chưa phù hợp với độ tuổi ${effectiveAge} tuổi (${rule.doseDescription}).`
            : `Không thể khôi phục ${targetMeal.label}: tổng ${prod.shortName} ngày ${date} sẽ là ${fmtQty(projectedDaily)}/${fmtQty(rule.maxDailyServings)} ${prod.servingUnitShort} (vượt giới hạn tối đa ${fmtQty(rule.maxDailyServings)} ${prod.servingUnitShort}/ngày). Cần giảm ít nhất ${fmtQty(excess)} ${prod.servingUnitShort} trong kế hoạch trước khi thử lại.`,
          mealPlan,
          removedItems: [],
          restoredMeal: null,
        };
      }

      const currentInMeal = currentCombined.byMealType[mealType] ?? 0;
      const projectedMeal = Math.round((currentInMeal + restoringServings) * 100) / 100;
      if (projectedMeal > rule.perDoseServings + 0.001) {
        const excessMeal = Math.max(
          0,
          Math.round((projectedMeal - rule.perDoseServings) * 100) / 100
        );
        return {
          ok: false,
          blockedByLynaLimit: true,
          error: `Không thể khôi phục ${targetMeal.label}: tổng ${prod.shortName} trong ${targetMeal.label} sẽ là ${fmtQty(projectedMeal)}/${fmtQty(rule.perDoseServings)} ${prod.servingUnitShort}/bữa (vượt giới hạn mỗi lần cho độ tuổi ${effectiveAge} tuổi). Cần giảm ít nhất ${fmtQty(excessMeal)} ${prod.servingUnitShort} trước khi thử lại.`,
          mealPlan,
          removedItems: [],
          restoredMeal: null,
        };
      }
    }
  }

  let restoredMeal: PlannedMeal | null = null;

  const nextDays = mealPlan.days.map((d) => {
    if (d.date !== date) return d;
    const updated: MealPlanDay = {
      ...d,
      meals: d.meals.map((m) => {
        if (m.mealType !== mealType) return m;
        const noItemsLeft = keptItems.length === 0;
        const nextMeal: PlannedMeal = {
          ...m,
          status: 'active',
          skippedAt: null,
          items: keptItems,
          needsMoreFoods: noItemsLeft,
          emptyReason: noItemsLeft
            ? `${m.label} sau khi khôi phục không còn món phù hợp với bộ lọc hiện tại. Bạn có thể bấm "Tạo lại bữa" hoặc "Thêm món" để bổ sung.`
            : null,
        };
        restoredMeal = nextMeal;
        return nextMeal;
      }),
    };
    const redistributed = recomputePlanDayRedistribution(updated);
    const updatedRestored = redistributed.meals.find((m) => m.mealType === mealType);
    if (updatedRestored) restoredMeal = updatedRestored;
    return redistributed;
  });

  return {
    ok: true,
    mealPlan: {
      ...mealPlan,
      ...(params.preferences
        ? {
            preferencesSnapshot: {
              ...mealPlan.preferencesSnapshot,
              dietaryPreferences: [...prefs.dietaryPreferences],
              excludedFoodIds: [...prefs.excludedFoodIds],
              favoriteFoodIds: [...prefs.favoriteFoodIds],
            },
          }
        : {}),
      days: nextDays,
      updatedAt: now,
    },
    removedItems,
    restoredMeal,
  };
}

/**
 * Backward-compatible wrapper around `restorePlannedMealWithFeedback`.
 */
export function restorePlannedMeal(
  mealPlan: MealPlan,
  date: string,
  mealType: MealTypeId
): MealPlan {
  return restorePlannedMealWithFeedback({ mealPlan, date, mealType }).mealPlan;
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
  trackedMicronutrientIds: MicronutrientId[] = PRIMARY_MICRONUTRIENT_IDS,
  overrideRefSnapshot?: DailyMicronutrientReferenceSnapshot
): MealPlanDaySummary {
  const activeMeals = day.meals.filter((m) => m.status === 'active');
  const skippedMeals = day.meals.filter((m) => m.status === 'skipped');
  const activeItems = activeMeals.flatMap((m) => m.items);

  const { totals, hasIncompleteMacros, incompleteMacroFields } =
    sumPlannedMealNutrients(activeItems);
  const t = day.targetSnapshot;

  const variance = {
    energyKcal: r0(totals.energyKcal - t.targetEnergy),
    proteinG: totals.proteinG !== null ? r1(totals.proteinG - t.proteinTarget) : null,
    carbohydrateG:
      totals.carbohydrateG !== null ? r1(totals.carbohydrateG - t.carbohydrateTarget) : null,
    fatG: totals.fatG !== null ? r1(totals.fatG - t.fatTarget) : null,
  };

  // Micronutrient roll-up across active planned items (strictly null when no item has data)
  const microSnap = overrideRefSnapshot ?? day.micronutrientReferenceSnapshot;
  const referencesEnabled = Boolean(microSnap?.eligible);
  const refMap = referencesEnabled ? microSnap?.references : undefined;
  const isVddPlanSnapshot = Boolean(microSnap?.referenceSetVersion?.startsWith('vdd-2025'));
  const referenceSetVersion = microSnap?.referenceSetVersion ?? null;
  const referenceSourceLabel =
    microSnap && !microSnap.eligible
      ? microSnap.ineligibleReason ?? 'Tắt mốc tự động theo chỉ định hạn chế dịch/điện giải'
      : isVddPlanSnapshot
      ? `Viện Dinh dưỡng VN 2025 (${microSnap?.referenceSetVersion ?? 'vdd-2025'})`
      : microSnap
      ? 'NASEM DRI / WHO (v0.3)'
      : null;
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

    let refSourceLabel: string | null = null;
    let isFallbackSource = false;
    if (refTarget) {
      if (refTarget.sourceId === 'vdd_2025_book') {
        refSourceLabel = 'VDD 2025';
      } else if (isVddPlanSnapshot) {
        const srcRec = DATA_SOURCE_MAP_V3[refTarget.sourceId];
        refSourceLabel = `${srcRec?.organization ?? 'NASEM/WHO'} (nguồn thay thế)`;
        isFallbackSource = true;
      } else {
        refSourceLabel = 'NASEM DRI / WHO v0.3';
      }
    }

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
      refSourceId: refTarget?.sourceId ?? null,
      refSourceLabel,
      refLocator: refTarget?.locator ?? null,
      isFallbackSource,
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
    incompleteMacroFields,
    hasIncompleteEnergy: activeItems.some((it) => Boolean(it.incompleteEnergy)),
    fattyAcids: summarizeDailyFattyAcidsFromPlanDay(day),
    variance,
    mealsNeedingFoods: activeMeals
      .filter((m) => m.needsMoreFoods || m.items.length === 0)
      .map((m) => m.mealType),
    micronutrients: {
      coveredNutrientsCount,
      totalNutrientsCount: MICRONUTRIENT_DEFINITIONS.length,
      hasIncompleteMicronutrientData,
      referenceSetVersion,
      referenceSourceLabel,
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
  currentProfile: UserProfile,
  currentPreferences?: Pick<UserFoodPreferences, 'dietaryPreferences' | 'excludedFoodIds'> | null,
  currentMicronutrientRefOptions?: MealPlanMicronutrientReferenceOptions | null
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
  } else {
    const desiredMealTypes = resolveMealTypesForProfile(
      currentProfile.mealsPerDay,
      currentProfile.preferredSnackMealTypes
    );
    const planMealTypes = mealPlan.days[0]?.meals.map((m) => m.mealType) ?? [];
    const currentPcts =
      currentProfile.mealEnergyPercentages &&
      currentProfile.mealEnergyPercentages.length === desiredMealTypes.length
        ? currentProfile.mealEnergyPercentages
        : getDefaultMealPercentagesForTypes(desiredMealTypes);
    const planPcts = mealPlan.days[0]?.meals.map((m) => m.originalTarget.percentageOfDay) ?? [];
    if (
      planMealTypes.join(',') !== desiredMealTypes.join(',')
    ) {
      reasons.push('Cơ cấu buổi ăn phụ đã thay đổi');
    } else if (
      planPcts.length === currentPcts.length &&
      planPcts.some((pct, idx) => Math.abs(pct - currentPcts[idx]) >= 1)
    ) {
      reasons.push(
        `Tỷ lệ phân bổ bữa ăn đã đổi (${planPcts.join('/')}% → ${currentPcts.join('/')}%)`
      );
    }
  }
  if (snap.goalType !== currentPlanSummary.energy.effectiveGoal) {
    reasons.push('Mục tiêu dinh dưỡng cá nhân đã thay đổi');
  }
  if (currentPreferences) {
    const planDiet = [...(mealPlan.preferencesSnapshot.dietaryPreferences ?? [])].sort().join(',');
    const curDiet = [...(currentPreferences.dietaryPreferences ?? [])].sort().join(',');
    const planExcl = [...(mealPlan.preferencesSnapshot.excludedFoodIds ?? [])].sort().join(',');
    const curExcl = [...(currentPreferences.excludedFoodIds ?? [])].sort().join(',');
    if (planDiet !== curDiet || planExcl !== curExcl) {
      reasons.push('Bộ lọc dị ứng / chế độ ăn hoặc món loại trừ trong Hồ sơ đã thay đổi');
    }
  }
  if (currentMicronutrientRefOptions) {
    const expectedSnap = resolveMealPlanMicronutrientReferenceSnapshot(
      currentProfile,
      currentMicronutrientRefOptions
    );
    const planSnap = mealPlan.micronutrientReferenceSnapshot;
    const planEligible = Boolean(planSnap?.eligible);
    const planVer = planSnap?.referenceSetVersion ?? '';
    if (planEligible !== expectedSnap.eligible) {
      reasons.push(
        expectedSnap.eligible
          ? 'Hồ sơ đã tắt chỉ định hạn chế dịch/điện giải — cần cập nhật lại mốc vi chất theo chuẩn hiện tại'
          : 'Hồ sơ đã bật chỉ định hạn chế dịch/điện giải — mốc vi chất tự động của thực đơn cũ không còn phù hợp'
      );
    } else if (planVer !== expectedSnap.referenceSetVersion) {
      reasons.push(
        `Chuẩn đối chiếu vi chất đã đổi (${planVer || 'mốc cũ'} → ${expectedSnap.referenceSetVersion})`
      );
    }
  }

  return {
    isOutdated: reasons.length > 0,
    reasons,
  };
}
