import { getCategoryLabelV2 } from '../../data/foodCategoriesV2';
import {
  getFoodMicronutrientProfile,
  MICRONUTRIENT_DATASET_VERSION,
  resolveFoodNutrientSourceMeta,
} from '../../data/foodMicronutrientsV3';
import {
  MICRONUTRIENT_DEFINITION_MAP,
  MICRONUTRIENT_DEFINITIONS,
} from '../../data/micronutrientDefinitions';
import { DailyDiary, MealItem, RecipeIngredient } from '../../types/diary';
import { Food } from '../../types/food';
import {
  DailyMicronutrientItemSummary,
  DailyMicronutrientReferenceSnapshot,
  DailyMicronutrientSummary,
  FoodNutrientStatus,
  MealItemMicronutrientEntry,
  MealItemMicronutrientsSnapshot,
  MicronutrientContributor,
  MicronutrientDayStatus,
  MicronutrientId,
} from '../../types/micronutrients';

/**
 * Computes exact unrounded micronutrient & water snapshots for a logged food at `weightG`.
 * Uses denominator / 100 matching per_100g (or per_100ml with verified density).
 * Missing values are NEVER converted to 0; 0 is preserved ONLY when explicitly present in source.
 */
export function buildMealItemMicronutrientsSnapshot(
  food: Food,
  weightG: number
): {
  micronutrientsSnapshot: MealItemMicronutrientsSnapshot;
  waterContentG: number | null;
  waterContentStatus: FoodNutrientStatus;
  micronutrientDataVersion: string;
} {
  const safeWeight = Number.isFinite(weightG) && weightG > 0 ? weightG : 0;
  const factor = safeWeight / 100;

  // 1. User-created custom food or custom recipe with optional customMicronutrientsPer100g
  if (food.isCustom) {
    const snap: MealItemMicronutrientsSnapshot = {};
    const customMap = food.customMicronutrientsPer100g ?? {};
    for (const def of MICRONUTRIENT_DEFINITIONS) {
      const valPer100 = customMap[def.id];
      if (typeof valPer100 === 'number' && Number.isFinite(valPer100) && valPer100 >= 0) {
        snap[def.id] = {
          amount: valPer100 * factor,
          unit: def.unit,
          status: 'user_entered',
          sourceId: 'user_custom',
          recordId: `CUSTOM:${food.id}`,
        };
      }
    }
    // Preserve sodium from v0.2 nutrientsPer100g if user entered sodium there and not in customMap
    if (
      !snap.sodium &&
      food.nutrientsPer100g.sodiumMg !== null &&
      Number.isFinite(food.nutrientsPer100g.sodiumMg)
    ) {
      snap.sodium = {
        amount: food.nutrientsPer100g.sodiumMg * factor,
        unit: 'mg',
        status: 'user_entered',
        sourceId: 'user_custom',
        recordId: `CUSTOM:${food.id}`,
      };
    }

    const waterContentG =
      typeof food.customWaterGPer100g === 'number' &&
      Number.isFinite(food.customWaterGPer100g) &&
      food.customWaterGPer100g >= 0
        ? food.customWaterGPer100g * factor
        : null;

    return {
      micronutrientsSnapshot: snap,
      waterContentG,
      waterContentStatus: waterContentG !== null ? 'user_entered' : 'missing',
      micronutrientDataVersion: 'user_custom',
    };
  }

  // 2. Verified/Estimated offline USDA SR Legacy profile attached to food.id
  const profile = getFoodMicronutrientProfile(food.id);
  const snap: MealItemMicronutrientsSnapshot = {};

  if (profile) {
    for (const def of MICRONUTRIENT_DEFINITIONS) {
      const valPer100 = profile.nutrients[def.id];
      if (typeof valPer100 === 'number' && Number.isFinite(valPer100)) {
        const meta = resolveFoodNutrientSourceMeta(profile, def.id);
        snap[def.id] = {
          amount: valPer100 * factor,
          unit: def.unit,
          status: meta.status,
          sourceId: meta.sourceId,
          recordId: meta.recordId,
        };
      }
    }
  }

  // If sodium is missing in profile but present in v0.2 official/verified food record, use it
  if (
    !snap.sodium &&
    food.nutrientsPer100g.sodiumMg !== null &&
    Number.isFinite(food.nutrientsPer100g.sodiumMg)
  ) {
    snap.sodium = {
      amount: food.nutrientsPer100g.sodiumMg * factor,
      unit: 'mg',
      status: food.verificationStatus === 'official' ? 'verified' : 'estimated',
      sourceId: 'foods_v2_base',
      recordId: `FOODV2:${food.id}`,
    };
  }

  const waterContentG =
    profile && profile.waterG !== null && Number.isFinite(profile.waterG)
      ? profile.waterG * factor
      : null;

  return {
    micronutrientsSnapshot: snap,
    waterContentG,
    waterContentStatus: waterContentG !== null && profile ? profile.status : 'missing',
    micronutrientDataVersion: profile?.datasetVersion ?? MICRONUTRIENT_DATASET_VERSION,
  };
}

/**
 * Scales an existing MealItem's micronutrient & water snapshots proportionally when weight changes.
 */
export function scaleMealItemMicronutrients(
  item: MealItem,
  newWeightG: number,
  food?: Food
): {
  micronutrientsSnapshot?: MealItemMicronutrientsSnapshot;
  waterContentG?: number | null;
  waterContentStatus?: FoodNutrientStatus;
  micronutrientDataVersion?: string;
} {
  if (food) {
    return buildMealItemMicronutrientsSnapshot(food, newWeightG);
  }
  if (!item.micronutrientsSnapshot) {
    return {};
  }
  const scale = item.weightG > 0 ? newWeightG / item.weightG : 1;
  const next: MealItemMicronutrientsSnapshot = {};
  for (const [k, entry] of Object.entries(item.micronutrientsSnapshot)) {
    if (!entry) continue;
    next[k as MicronutrientId] = {
      ...entry,
      amount: entry.amount !== null ? entry.amount * scale : null,
    };
  }
  return {
    micronutrientsSnapshot: next,
    waterContentG:
      item.waterContentG !== null && item.waterContentG !== undefined
        ? item.waterContentG * scale
        : null,
    waterContentStatus: item.waterContentStatus,
    micronutrientDataVersion: item.micronutrientDataVersion,
  };
}

/**
 * Computes per-serving micronutrients for a CustomRecipe from its ingredients.
 * Sums only ingredients that have data in the same unit; flags partial data if any ingredient lacks data.
 */
export function computeRecipeMicronutrients(
  ingredients: RecipeIngredient[],
  servings: number,
  allFoods: Food[]
): {
  perServingMicronutrients: MealItemMicronutrientsSnapshot;
  perServingWaterG: number | null;
  hasPartialMicronutrientData: boolean;
} {
  const safeServings = Math.max(1, servings);
  const foodMap = new Map(allFoods.map((f) => [f.id, f]));
  const perServing: MealItemMicronutrientsSnapshot = {};
  let hasPartial = false;

  for (const def of MICRONUTRIENT_DEFINITIONS) {
    let total = 0;
    let covered = 0;
    let anyUser = false;
    let anyEstimated = false;
    for (const ing of ingredients) {
      const f = foodMap.get(ing.foodId);
      if (!f) continue;
      const snap = buildMealItemMicronutrientsSnapshot(f, ing.weightG).micronutrientsSnapshot[
        def.id
      ];
      if (snap && snap.amount !== null) {
        total += snap.amount;
        covered++;
        if (snap.status === 'user_entered') anyUser = true;
        if (snap.status === 'estimated') anyEstimated = true;
      }
    }
    if (covered > 0) {
      if (covered < ingredients.length) hasPartial = true;
      perServing[def.id] = {
        amount: total / safeServings,
        unit: def.unit,
        status: anyUser ? 'user_entered' : anyEstimated || covered < ingredients.length ? 'estimated' : 'verified',
        sourceId: 'recipe_ingredients',
        recordId: `RECIPE(${covered}/${ingredients.length})`,
      };
    } else if (ingredients.length > 0 && !def.lowDatabaseCoverage) {
      hasPartial = true;
    }
  }

  let waterTotal = 0;
  let waterCovered = 0;
  for (const ing of ingredients) {
    const f = foodMap.get(ing.foodId);
    if (!f) continue;
    const w = buildMealItemMicronutrientsSnapshot(f, ing.weightG).waterContentG;
    if (w !== null) {
      waterTotal += w;
      waterCovered++;
    }
  }

  return {
    perServingMicronutrients: perServing,
    perServingWaterG: waterCovered > 0 ? waterTotal / safeServings : null,
    hasPartialMicronutrientData: hasPartial,
  };
}

/**
 * Generates opt-in retrospective micronutrient estimates for a historical v0.2 diary
 * WITHOUT mutating original MealItems (stored separately in `retrospectiveMicronutrientEstimates`).
 */
export function buildRetrospectiveMicronutrientEstimates(
  diary: DailyDiary,
  allFoods: Food[]
): Record<string, MealItemMicronutrientsSnapshot> {
  const foodMap = new Map(allFoods.map((f) => [f.id, f]));
  const result: Record<string, MealItemMicronutrientsSnapshot> = {};
  for (const meal of diary.meals) {
    for (const item of meal.items) {
      if (item.micronutrientsSnapshot && Object.keys(item.micronutrientsSnapshot).length > 0) {
        continue;
      }
      const food = foodMap.get(item.foodId);
      if (!food) continue;
      const computed = buildMealItemMicronutrientsSnapshot(food, item.weightG);
      const marked: MealItemMicronutrientsSnapshot = {};
      for (const [nid, entry] of Object.entries(computed.micronutrientsSnapshot)) {
        if (!entry) continue;
        marked[nid as MicronutrientId] = {
          ...entry,
          status: 'estimated',
          recordId: `${entry.recordId} [Ước tính hồi cứu]`,
        };
      }
      if (Object.keys(marked).length > 0) {
        result[item.id] = marked;
      }
    }
  }
  return result;
}

/**
 * Formats a micronutrient value at UI display time only (calculations remain unrounded).
 */
export function formatMicronutrientAmount(val: number | null, unit: string): string {
  if (val === null || !Number.isFinite(val)) return '—';
  if (val === 0) return `0 ${unit}`;
  if (val >= 100) return `${Math.round(val).toLocaleString('vi-VN')} ${unit}`;
  if (val >= 10) return `${(Math.round(val * 10) / 10).toLocaleString('vi-VN')} ${unit}`;
  return `${(Math.round(val * 100) / 100).toLocaleString('vi-VN')} ${unit}`;
}

/**
 * Canonical single-source resolver for a logged MealItem's micronutrient entry.
 * Used identically by daily totals, per-meal contributions, period reports, and CSV exports.
 * NEVER fabricates live catalog numbers when retrospective estimation has not been enabled.
 */
export function resolveLoggedItemMicronutrientEntry(
  item: MealItem,
  nutrientId: MicronutrientId,
  retrospective?: Record<string, MealItemMicronutrientsSnapshot>
): { entry: MealItemMicronutrientEntry; isRetrospective: boolean } | null {
  const original = item.micronutrientsSnapshot?.[nutrientId];
  if (original) {
    return { entry: original, isRetrospective: false };
  }

  const retro = retrospective?.[item.id]?.[nutrientId];
  if (retro) {
    return { entry: retro, isRetrospective: true };
  }

  // Preserve sodium from v0.2 MealItem.nutrientsSnapshot.sodiumMg (already frozen on item!)
  if (nutrientId === 'sodium' && item.nutrientsSnapshot.sodiumMg !== null) {
    return {
      entry: {
        amount: item.nutrientsSnapshot.sodiumMg,
        unit: 'mg',
        status: 'verified',
        sourceId: 'foods_v2_base',
        recordId: `SNAPSHOT:${item.foodId}`,
      },
      isRetrospective: false,
    };
  }

  return null;
}

export function summarizeDailyMicronutrients(
  diary: DailyDiary,
  allFoods: Food[],
  fallbackRefSnapshot?: DailyMicronutrientReferenceSnapshot,
  overrideRefSnapshot?: DailyMicronutrientReferenceSnapshot
): DailyMicronutrientSummary {
  const foodMap = new Map(allFoods.map((f) => [f.id, f]));
  const refSnap = overrideRefSnapshot ?? diary.micronutrientReferenceSnapshot ?? fallbackRefSnapshot;
  const retrospective = diary.retrospectiveMicronutrientEstimates ?? {};

  const flatItems: Array<{ item: MealItem; mealLabel: string }> = [];
  for (const meal of diary.meals) {
    for (const item of meal.items) {
      flatItems.push({ item, mealLabel: meal.label });
    }
  }

  const totalFoodItems = flatItems.length;
  const eligibleForReferences = refSnap ? refSnap.eligible : false;
  const ineligibleReason = refSnap ? refSnap.ineligibleReason : 'Chưa có mốc tham chiếu cho ngày này.';
  const hasRetrospectiveEstimate = Object.keys(retrospective).length > 0;

  const items: DailyMicronutrientItemSummary[] = MICRONUTRIENT_DEFINITIONS.map((def) => {
    const refEntry = refSnap?.references[def.id];
    const targetRef = eligibleForReferences ? refEntry?.target ?? null : null;
    const ulRef = eligibleForReferences ? refEntry?.ul ?? null : null;
    const ulApplicableToTotalDiet = Boolean(
      eligibleForReferences && refEntry?.ulApplicableToTotalDiet
    );

    if (totalFoodItems === 0) {
      return {
        nutrient: def,
        totalKnown: null,
        coveredItemCount: 0,
        totalItemCount: 0,
        missingItemCount: 0,
        coverageRatio: 0,
        hasEstimatedData: false,
        hasUserEnteredData: false,
        hasBelowLoqData: false,
        targetRef,
        ulRef,
        ulApplicableToTotalDiet,
        percentOfRef: null,
        status: 'no_entries',
        statusLabel: 'Chưa có ghi chép',
        statusDetail: 'Chưa ghi món ăn nào trong ngày này.',
        contributors: [],
      };
    }

    let sumKnown = 0;
    let coveredCount = 0;
    let hasEstimatedData = false;
    let hasUserEnteredData = false;
    let hasBelowLoqData = false;
    const rawContributors: Array<{
      foodId: string;
      foodName: string;
      categoryLabel: string;
      mealLabel: string;
      amount: number;
      status: FoodNutrientStatus;
      sourceId?: string;
      recordId?: string;
      isRetrospective: boolean;
    }> = [];

    for (const { item, mealLabel } of flatItems) {
      const resolved = resolveLoggedItemMicronutrientEntry(item, def.id, retrospective);
      if (!resolved) continue;
      const { entry, isRetrospective } = resolved;

      if (!entry || entry.status === 'missing') continue;

      if (entry.status === 'below_loq') {
        coveredCount++;
        hasBelowLoqData = true;
        continue;
      }

      if (entry.amount !== null && Number.isFinite(entry.amount)) {
        sumKnown += entry.amount;
        coveredCount++;
        if (entry.status === 'estimated') hasEstimatedData = true;
        if (entry.status === 'user_entered') hasUserEnteredData = true;

        if (entry.amount > 0) {
          const f = foodMap.get(item.foodId);
          rawContributors.push({
            foodId: item.foodId,
            foodName: item.foodNameSnapshot,
            categoryLabel: f ? getCategoryLabelV2(f.category) : 'Món tự nhập',
            mealLabel,
            amount: entry.amount,
            status: entry.status,
            sourceId: entry.sourceId,
            recordId: entry.recordId,
            isRetrospective,
          });
        }
      }
    }

    const missingCount = totalFoodItems - coveredCount;
    const coverageRatio = totalFoodItems > 0 ? coveredCount / totalFoodItems : 0;
    const totalKnown = coveredCount > 0 ? sumKnown : null;

    const contributors: MicronutrientContributor[] = rawContributors
      .sort((a, b) => b.amount - a.amount)
      .slice(0, 5)
      .map((c) => ({
        ...c,
        sharePct: sumKnown > 0 ? Math.round((c.amount / sumKnown) * 1000) / 10 : 0,
      }));

    // All items lack data for this nutrient
    if (coveredCount === 0 || totalKnown === null) {
      return {
        nutrient: def,
        totalKnown: null,
        coveredItemCount: 0,
        totalItemCount: totalFoodItems,
        missingItemCount: totalFoodItems,
        coverageRatio: 0,
        hasEstimatedData,
        hasUserEnteredData,
        hasBelowLoqData,
        targetRef,
        ulRef,
        ulApplicableToTotalDiet,
        percentOfRef: null,
        status: 'insufficient_data',
        statusLabel: 'Chưa đủ dữ liệu',
        statusDetail: def.lowDatabaseCoverage
          ? `0/${totalFoodItems} món có dữ liệu (${def.labelVi} chưa có trong USDA SR Legacy).`
          : `0/${totalFoodItems} món đã ghi có số liệu ${def.labelVi}.`,
        contributors: [],
      };
    }

    // If profile is outside healthy adult reference scope, show recorded total only
    if (!eligibleForReferences || !targetRef) {
      return {
        nutrient: def,
        totalKnown,
        coveredItemCount: coveredCount,
        totalItemCount: totalFoodItems,
        missingItemCount: missingCount,
        coverageRatio,
        hasEstimatedData,
        hasUserEnteredData,
        hasBelowLoqData,
        targetRef: null,
        ulRef: null,
        ulApplicableToTotalDiet: false,
        percentOfRef: null,
        status: 'reference_disabled',
        statusLabel:
          missingCount > 0
            ? `Tổng đã biết · ${coveredCount}/${totalFoodItems} món có dữ liệu`
            : 'Đã ghi nhận (tắt mốc tự động)',
        statusDetail: ineligibleReason ?? 'Chưa có mốc tham chiếu đã xác minh.',
        contributors,
      };
    }

    const isFullCoverage = missingCount === 0;
    const isSodiumLimit = targetRef.kind === 'GUIDELINE_LIMIT';
    const rawPct =
      targetRef.value > 0 ? Math.round((totalKnown / targetRef.value) * 1000) / 10 : null;

    // Sodium WHO < 2,000 mg guideline limit — NEVER a target to reach
    if (isSodiumLimit) {
      const atLimit = Math.abs(totalKnown - targetRef.value) < 0.05;
      const aboveLimit = totalKnown > targetRef.value + 0.05;

      if (aboveLimit) {
        return {
          nutrient: def,
          totalKnown,
          coveredItemCount: coveredCount,
          totalItemCount: totalFoodItems,
          missingItemCount: missingCount,
          coverageRatio,
          hasEstimatedData,
          hasUserEnteredData,
          hasBelowLoqData,
          targetRef,
          ulRef,
          ulApplicableToTotalDiet,
          percentOfRef: rawPct,
          status: 'above_guideline_limit',
          statusLabel: isFullCoverage
            ? `Vượt mốc giới hạn (${formatMicronutrientAmount(totalKnown, def.unit)} / < 2.000 mg)`
            : `Tổng đã biết đã vượt mốc giới hạn · ${coveredCount}/${totalFoodItems} món có dữ liệu`,
          statusDetail: isFullCoverage
            ? `Lượng natri đã ghi cao hơn giới hạn khuyến nghị WHO (< 2.000 mg/ngày) khoảng ${Math.round(totalKnown - targetRef.value)} mg.`
            : `Ngay cả khi mới có số liệu ở ${coveredCount}/${totalFoodItems} món, tổng natri đã biết đã cao hơn mốc < 2.000 mg/ngày (còn ${missingCount} món thiếu dữ liệu).`,
          contributors,
        };
      }

      if (atLimit) {
        return {
          nutrient: def,
          totalKnown,
          coveredItemCount: coveredCount,
          totalItemCount: totalFoodItems,
          missingItemCount: missingCount,
          coverageRatio,
          hasEstimatedData,
          hasUserEnteredData,
          hasBelowLoqData,
          targetRef,
          ulRef,
          ulApplicableToTotalDiet,
          percentOfRef: 100,
          status: 'at_guideline_limit',
          statusLabel: isFullCoverage
            ? 'Đã chạm mốc giới hạn'
            : `Tổng đã biết đã chạm mốc giới hạn · ${coveredCount}/${totalFoodItems} món có dữ liệu`,
          statusDetail:
            'WHO khuyến nghị người trưởng thành dùng dưới 2.000 mg natri/ngày (< 5 g muối).',
          contributors,
        };
      }

      // Below 2,000 mg
      if (!isFullCoverage) {
        return {
          nutrient: def,
          totalKnown,
          coveredItemCount: coveredCount,
          totalItemCount: totalFoodItems,
          missingItemCount: missingCount,
          coverageRatio,
          hasEstimatedData,
          hasUserEnteredData,
          hasBelowLoqData,
          targetRef,
          ulRef,
          ulApplicableToTotalDiet,
          percentOfRef: null,
          status: 'partial_data',
          statusLabel: `Tổng đã biết · ${coveredCount}/${totalFoodItems} món có dữ liệu`,
          statusDetail: `Còn ${missingCount} món chưa có dữ liệu natri nên chưa kết luận mức tổng cả ngày.`,
          contributors,
        };
      }

      return {
        nutrient: def,
        totalKnown,
        coveredItemCount: coveredCount,
        totalItemCount: totalFoodItems,
        missingItemCount: 0,
        coverageRatio: 1,
        hasEstimatedData,
        hasUserEnteredData,
        hasBelowLoqData,
        targetRef,
        ulRef,
        ulApplicableToTotalDiet,
        percentOfRef: rawPct,
        status: diary.isComplete ? 'meets_reference_logged' : 'tracking_today',
        statusLabel: diary.isComplete
          ? 'Trong giới hạn hướng dẫn (< 2.000 mg)'
          : 'Tiến độ hôm nay (dưới giới hạn < 2.000 mg)',
        statusDetail:
          'Mốc natri WHO là giới hạn trên cần kiểm soát, không phải mục tiêu cần ăn cho đủ.',
        contributors,
      };
    }

    // Check applicable total-diet UL first (even if partial data: factual observation with coverage warning!)
    if (ulApplicableToTotalDiet && ulRef && totalKnown > ulRef.value) {
      return {
        nutrient: def,
        totalKnown,
        coveredItemCount: coveredCount,
        totalItemCount: totalFoodItems,
        missingItemCount: missingCount,
        coverageRatio,
        hasEstimatedData,
        hasUserEnteredData,
        hasBelowLoqData,
        targetRef,
        ulRef,
        ulApplicableToTotalDiet,
        percentOfRef: isFullCoverage ? rawPct : null,
        status: 'above_ul_logged',
        statusLabel: isFullCoverage
          ? `Vượt ngưỡng UL tham chiếu (${ulRef.value} ${ulRef.unit})`
          : `Tổng đã biết vượt ngưỡng UL · ${coveredCount}/${totalFoodItems} món có dữ liệu`,
        statusDetail: isFullCoverage
          ? `Tổng đã ghi cao hơn ngưỡng UL (${ulRef.value} ${ulRef.unit}, phạm vi toàn khẩu phần). Nên rà soát lại khẩu phần hoặc nguồn nạp.`
          : `Tổng đã biết từ ${coveredCount}/${totalFoodItems} món đã vượt ngưỡng UL (${ulRef.value} ${ulRef.unit}); còn ${missingCount} món thiếu dữ liệu. Đây là quan sát ghi chép, không phải kết luận quá liều.`,
        contributors,
      };
    }

    // Partial coverage: NEVER conclude below target!
    if (!isFullCoverage) {
      return {
        nutrient: def,
        totalKnown,
        coveredItemCount: coveredCount,
        totalItemCount: totalFoodItems,
        missingItemCount: missingCount,
        coverageRatio,
        hasEstimatedData,
        hasUserEnteredData,
        hasBelowLoqData,
        targetRef,
        ulRef,
        ulApplicableToTotalDiet,
        percentOfRef: null,
        status: 'partial_data',
        statusLabel: `Tổng đã biết · ${coveredCount}/${totalFoodItems} món có dữ liệu`,
        statusDetail: `Còn ${missingCount}/${totalFoodItems} món thiếu dữ liệu ${def.labelVi}; không kết luận dưới mốc từ tổng chưa đầy đủ.`,
        contributors,
      };
    }

    // Full coverage, day still in progress
    if (!diary.isComplete) {
      return {
        nutrient: def,
        totalKnown,
        coveredItemCount: coveredCount,
        totalItemCount: totalFoodItems,
        missingItemCount: 0,
        coverageRatio: 1,
        hasEstimatedData,
        hasUserEnteredData,
        hasBelowLoqData,
        targetRef,
        ulRef,
        ulApplicableToTotalDiet,
        percentOfRef: rawPct,
        status: 'tracking_today',
        statusLabel: 'Tiến độ hôm nay',
        statusDetail: `Đã ghi ${formatMicronutrientAmount(totalKnown, def.unit)} / mốc ${targetRef.kind} ${targetRef.value} ${targetRef.unit} (nhật ký chưa chốt hoàn thành).`,
        contributors,
      };
    }

    // Full coverage AND completed day
    let status: MicronutrientDayStatus;
    let statusLabel: string;
    let statusDetail: string;

    if (totalKnown >= targetRef.value) {
      status = 'meets_reference_logged';
      statusLabel = 'Đạt mốc tham chiếu trong nhật ký';
      statusDetail = `Tổng đã ghi đạt ${rawPct ?? 100}% mốc ${targetRef.kind} (${targetRef.value} ${targetRef.unit}).`;
    } else if (targetRef.kind === 'AI') {
      // Strictly never infer inadequacy from intake below AI
      status = 'below_ai_logged';
      statusLabel = 'Dưới mức AI tham chiếu trong nhật ký';
      statusDetail = `Tổng đã ghi thấp hơn mức tiêu thụ đủ AI (${targetRef.value} ${targetRef.unit}); theo chuẩn DRI, lượng dưới AI không cho phép suy ra khẩu phần không đủ.`;
    } else {
      status = 'below_rda_logged';
      statusLabel = 'Thấp hơn mốc tham chiếu trong nhật ký';
      statusDetail = `Tổng đã ghi đạt ${rawPct ?? 0}% mốc ${targetRef.kind} (${targetRef.value} ${targetRef.unit}) trong nhật ký ngày hoàn thành.`;
    }

    return {
      nutrient: def,
      totalKnown,
      coveredItemCount: coveredCount,
      totalItemCount: totalFoodItems,
      missingItemCount: 0,
      coverageRatio: 1,
      hasEstimatedData,
      hasUserEnteredData,
      hasBelowLoqData,
      targetRef,
      ulRef,
      ulApplicableToTotalDiet,
      percentOfRef: rawPct,
      status,
      statusLabel,
      statusDetail,
      contributors,
    };
  });

  return {
    date: diary.date,
    isComplete: diary.isComplete,
    totalFoodItems,
    eligibleForReferences,
    ineligibleReason,
    hasRetrospectiveEstimate,
    items,
  };
}

export function getFoodMicronutrientCoverageTable(allFoods: Food[]) {
  const catalogFoods = allFoods.filter((f) => !f.isCustom);
  const total = catalogFoods.length;
  return MICRONUTRIENT_DEFINITIONS.map((def) => {
    let verified = 0;
    let estimated = 0;
    let missing = 0;
    for (const f of catalogFoods) {
      const p = getFoodMicronutrientProfile(f.id);
      if (p && p.nutrients[def.id] !== undefined) {
        if (p.status === 'verified') verified++;
        else estimated++;
      } else if (def.id === 'sodium' && f.nutrientsPer100g.sodiumMg !== null) {
        if (f.verificationStatus === 'official') verified++;
        else estimated++;
      } else {
        missing++;
      }
    }
    const covered = verified + estimated;
    return {
      nutrient: def,
      verified,
      estimated,
      missing,
      total,
      coveragePct: total > 0 ? Math.round((covered / total) * 1000) / 10 : 0,
    };
  });
}

export { MICRONUTRIENT_DEFINITION_MAP };
