import {
  getLynaProductById,
  LYNA_PRODUCTS,
} from '../../data/lynaProducts';
import {
  MICRONUTRIENT_DEFINITION_MAP,
  MICRONUTRIENT_DEFINITIONS,
} from '../../data/micronutrientDefinitions';
import { DailyDiary, EntryMethod, MealItem, MealTypeId, UserFoodPreferences } from '../../types/diary';
import { Food, NutrientValues } from '../../types/food';
import { searchFoods } from '../diary/search';
import {
  CombinedDailyLynaUsage,
  DailyFattyAcidsSummary,
  FattyAcidsSnapshot,
  LynaAgeDoseRule,
  LynaDailyAllowance,
  LynaMicronutrientRecommendation,
  LynaProduct,
  LynaProductId,
  LynaProductItemSnapshot,
  LynaProductSuitability,
  LynaServingLimitValidation,
  MicronutrientDeficitEvaluation,
} from '../../types/lynaProduct';
import { MealPlanDay, PlannedMeal, PlannedMealItem } from '../../types/mealPlan';
import { MealItemMicronutrientsSnapshot, MicronutrientId } from '../../types/micronutrients';
import { UserProfile } from '../../types/user';

function r1(val: number): number {
  return Math.round(val * 10) / 10;
}

function r2(val: number): number {
  return Math.round(val * 100) / 100;
}

function scaleNullable(val: number | null, factor: number, decimals = 2): number | null {
  if (val === null || !Number.isFinite(val)) return null;
  const pow = Math.pow(10, decimals);
  return Math.round(val * factor * pow) / pow;
}

/**
 * Resolves exact powder weight (g) from scoop count using the strict linear convention:
 * Ultra Colostrum: 1 muỗng = 10 g bột (0,5 muỗng = 5 g, 1,5 muỗng = 15 g, 2 muỗng = 20 g, 3 muỗng = 30 g).
 */
export function resolveLynaPowderGrams(product: LynaProduct, servings: number): number | null {
  if (product.gramsPerServingUnit === null) return null;
  const safe = Math.max(0, r2(servings));
  return r1(safe * product.gramsPerServingUnit);
}

/**
 * Calculates cold mixing water volume (mL) for Ultra Colostrum using exact ratio: 1 muỗng = 100 mL.
 * Returns null for non-powder products (e.g. Omega-3 capsules).
 */
export function calculateLynaMixingWaterMl(product: LynaProduct, servings: number): number | null {
  if (!product.hydrationSpec?.isPowderMixDrink) return null;
  const safe = Math.max(product.minServings, r2(servings));
  return Math.max(10, Math.round(safe * 100));
}

/**
 * Resolves confirmed mixing water volume (mL) synchronously at render/confirm time
 * from current servings + optional user override so rapid UI/keyboard confirms never
 * read stale effect-synced state.
 */
export function resolveLynaModalMixingWaterMl(params: {
  product: LynaProduct;
  servings: number;
  logMixingWater: boolean;
  customMixingWaterMl: number | null;
}): number | null {
  const { product, servings, logMixingWater, customMixingWaterMl } = params;
  if (!product.hydrationSpec?.isPowderMixDrink || !logMixingWater) return null;
  const resolved =
    customMixingWaterMl !== null && Number.isFinite(customMixingWaterMl) && customMixingWaterMl > 0
      ? customMixingWaterMl
      : calculateLynaMixingWaterMl(product, servings) ?? 100;
  return Math.max(10, Math.round(resolved));
}

/**
 * Age-based per-meal and daily maximum rules:
 * - Ultra Colostrum (1 muỗng = 10 g):
 *   - 3–12 tuổi: tối đa 1 muỗng (10 g)/lần · tối đa 2 muỗng (20 g)/ngày
 *   - > 12 tuổi: tối đa 1,5 muỗng (15 g)/lần · tối đa 3 muỗng (30 g)/ngày
 *   - < 3 tuổi: không đề xuất
 * - Omega-3 S2 & S3:
 *   - 12–17 tuổi: 1 viên/lần · tối đa 1 viên/ngày
 *   - ≥ 18 tuổi: mặc định 2 viên/lần/ngày theo nhãn (người dùng có thể tự chọn chia 2 bữa × 1 viên), tối đa 2 viên/ngày
 *   - < 12 tuổi: không đề xuất
 */
export function getAgeBasedLynaDoseRule(product: LynaProduct, age: number): LynaAgeDoseRule {
  const safeAge = Number.isFinite(age) ? age : 28;
  if (product.id === 'lyna-ultra-colostrum') {
    if (safeAge < 3) {
      return {
        eligibleByAge: false,
        perDoseServings: 0,
        maxDailyServings: 0,
        maxSuggestCount: 0,
        doseDescription: 'Dưới 3 tuổi — chưa thuộc độ tuổi hướng dẫn trên nhãn (≥ 3 tuổi).',
      };
    }
    if (safeAge <= 12) {
      return {
        eligibleByAge: true,
        perDoseServings: 1,
        maxDailyServings: 2,
        maxSuggestCount: 2,
        doseDescription: 'Trẻ 3–12 tuổi: tối đa 1 muỗng (10 g)/lần · tối đa 2 muỗng/ngày',
      };
    }
    return {
      eligibleByAge: true,
      perDoseServings: 1.5,
      maxDailyServings: 3,
      maxSuggestCount: 2,
      doseDescription: 'Trên 12 tuổi: tối đa 1,5 muỗng (15 g)/lần · tối đa 3 muỗng/ngày',
    };
  }

  // Omega-3 S2 & S3 — < 12 blocked; 12–17 project rule max 1 capsule/day (needs clinical verification); >= 18 official label 2 capsules/day
  if (safeAge < 12) {
    return {
      eligibleByAge: false,
      perDoseServings: 0,
      maxDailyServings: 0,
      maxSuggestCount: 0,
      doseDescription:
        'Dưới 12 tuổi — chưa thuộc độ tuổi sử dụng (chặn đề xuất và chặn thêm sản phẩm).',
    };
  }
  if (safeAge < 18) {
    return {
      eligibleByAge: true,
      perDoseServings: 1,
      maxDailyServings: 1,
      maxSuggestCount: 1,
      doseDescription:
        'Nhóm 12–17 tuổi (quy tắc dự án, cần xác minh chuyên môn): mặc định 1 viên/lần · tối đa 1 viên/ngày',
    };
  }
  return {
    eligibleByAge: true,
    perDoseServings: 2,
    maxDailyServings: 2,
    maxSuggestCount: 2,
    doseDescription:
      'Từ 18 tuổi (theo nhãn gốc): mặc định 2 viên/lần/ngày (có thể tự chọn chia 1 viên/bữa × 2 bữa, tối đa 2 viên/ngày)',
  };
}

/**
 * Validates a requested serving count against BOTH cumulative per-meal limit and daily maximum cap.
 * - Counts total servings of the product in the SAME meal (even across multiple confirmations).
 * - When editing an existing item, pass `existingItemContributionInCombined` (and optionally
 *   `existingItemContributionInMeal`) so ONLY the delta is added to meal and daily totals.
 */
export function validateLynaServingLimit(params: {
  product: LynaProduct;
  age: number;
  requestedServings: number;
  combinedUsedToday: number;
  existingItemContributionInCombined?: number;
  combinedUsedInMeal?: number;
  existingItemContributionInMeal?: number;
  mealLabel?: string;
}): LynaServingLimitValidation {
  const {
    product,
    age,
    requestedServings,
    combinedUsedToday,
    existingItemContributionInCombined = 0,
    combinedUsedInMeal = 0,
    existingItemContributionInMeal,
    mealLabel,
  } = params;
  const rule = getAgeBasedLynaDoseRule(product, age);
  const safeReq = Number.isFinite(requestedServings) ? r2(requestedServings) : 0;
  const otherItemsUsed = Math.max(0, r2(combinedUsedToday - existingItemContributionInCombined));
  const remainingForThisAction = rule.eligibleByAge
    ? Math.max(0, r2(rule.maxDailyServings - otherItemsUsed))
    : 0;
  const mealExistingContrib =
    existingItemContributionInMeal !== undefined
      ? existingItemContributionInMeal
      : combinedUsedInMeal > 0
      ? Math.min(combinedUsedInMeal, existingItemContributionInCombined)
      : 0;
  const otherItemsUsedInMeal = Math.max(0, r2(combinedUsedInMeal - mealExistingContrib));
  const remainingInMealForThisAction = rule.eligibleByAge
    ? Math.max(0, r2(rule.perDoseServings - otherItemsUsedInMeal))
    : 0;
  const maxAllowedForThisAction = rule.eligibleByAge
    ? Math.max(0, r2(Math.min(remainingInMealForThisAction, remainingForThisAction)))
    : 0;
  const projectedDailyTotal = r2(otherItemsUsed + Math.max(0, safeReq));
  const projectedMealTotal = r2(otherItemsUsedInMeal + Math.max(0, safeReq));

  if (!rule.eligibleByAge) {
    return {
      ok: false,
      error: rule.doseDescription,
      eligibleByAge: false,
      maxPerMeal: 0,
      maxDaily: 0,
      otherItemsUsed,
      remainingForThisAction: 0,
      otherItemsUsedInMeal,
      remainingInMealForThisAction: 0,
      maxAllowedForThisAction: 0,
      projectedDailyTotal,
      projectedMealTotal,
    };
  }

  if (!Number.isFinite(requestedServings) || safeReq < product.minServings - 0.001) {
    return {
      ok: false,
      error: `Khẩu phần tối thiểu là ${product.minServings.toLocaleString('vi-VN')} ${product.servingUnitShort}.`,
      eligibleByAge: true,
      maxPerMeal: rule.perDoseServings,
      maxDaily: rule.maxDailyServings,
      otherItemsUsed,
      remainingForThisAction,
      otherItemsUsedInMeal,
      remainingInMealForThisAction,
      maxAllowedForThisAction,
      projectedDailyTotal,
      projectedMealTotal,
    };
  }

  if (projectedMealTotal > rule.perDoseServings + 0.001) {
    const mealName = mealLabel ?? 'Bữa này';
    let mealErr: string;
    if (otherItemsUsedInMeal > 0 && remainingInMealForThisAction < product.minServings - 0.001) {
      mealErr = `${mealName} đã đủ giới hạn tối đa ${rule.perDoseServings.toLocaleString('vi-VN')} ${product.servingUnitShort}/bữa cho độ tuổi ${age} tuổi (hiện có ${otherItemsUsedInMeal.toLocaleString('vi-VN')}/${rule.perDoseServings.toLocaleString('vi-VN')} ${product.servingUnitShort}). Hãy chọn bữa khác nếu còn hạn mức ngày.`;
    } else if (otherItemsUsedInMeal > 0) {
      mealErr = `Vượt giới hạn tối đa ${rule.perDoseServings.toLocaleString('vi-VN')} ${product.servingUnitShort}/bữa cho độ tuổi ${age} tuổi (${mealName} đã có ${otherItemsUsedInMeal.toLocaleString('vi-VN')} ${product.servingUnitShort}, chỉ có thể thêm tối đa ${remainingInMealForThisAction.toLocaleString('vi-VN')} ${product.servingUnitShort}).`;
    } else {
      mealErr = `Vượt giới hạn mỗi lần cho độ tuổi ${age} tuổi (tối đa ${rule.perDoseServings.toLocaleString('vi-VN')} ${product.servingUnitShort}/lần).`;
    }
    return {
      ok: false,
      error: mealErr,
      eligibleByAge: true,
      maxPerMeal: rule.perDoseServings,
      maxDaily: rule.maxDailyServings,
      otherItemsUsed,
      remainingForThisAction,
      otherItemsUsedInMeal,
      remainingInMealForThisAction,
      maxAllowedForThisAction,
      projectedDailyTotal,
      projectedMealTotal,
    };
  }

  if (projectedDailyTotal > rule.maxDailyServings + 0.001) {
    return {
      ok: false,
      error:
        remainingForThisAction <= 0
          ? `Đã đủ giới hạn tối đa ${rule.maxDailyServings.toLocaleString('vi-VN')} ${product.servingUnitShort}/ngày cho ngày này.`
          : `Vượt giới hạn tối đa ${rule.maxDailyServings.toLocaleString('vi-VN')} ${product.servingUnitShort}/ngày (chỉ còn tối đa ${remainingForThisAction.toLocaleString('vi-VN')} ${product.servingUnitShort} trong ngày).`,
      eligibleByAge: true,
      maxPerMeal: rule.perDoseServings,
      maxDaily: rule.maxDailyServings,
      otherItemsUsed,
      remainingForThisAction,
      otherItemsUsedInMeal,
      remainingInMealForThisAction,
      maxAllowedForThisAction,
      projectedDailyTotal,
      projectedMealTotal,
    };
  }

  return {
    ok: true,
    error: null,
    eligibleByAge: true,
    maxPerMeal: rule.perDoseServings,
    maxDaily: rule.maxDailyServings,
    otherItemsUsed,
    remainingForThisAction,
    otherItemsUsedInMeal,
    remainingInMealForThisAction,
    maxAllowedForThisAction,
    projectedDailyTotal,
    projectedMealTotal,
  };
}

/**
 * Computes remaining daily & per-meal allowance and next-meal suggested dose for a product.
 * - When `usedTodayServings >= maxDailyServings`, `isDailyMaxReached = true`.
 * - When `usedInMealServings >= perDoseServings`, `isMealMaxReached = true` so this meal stops suggesting it
 *   while other meals on the same day can still suggest within remaining daily cap.
 */
export function resolveDailyLynaAllowance(
  product: LynaProduct,
  age: number,
  usedTodayServings: number,
  usedInMealServings = 0
): LynaDailyAllowance {
  const rule = getAgeBasedLynaDoseRule(product, age);
  const safeUsed = Number.isFinite(usedTodayServings) && usedTodayServings > 0 ? r2(usedTodayServings) : 0;
  const safeUsedInMeal =
    Number.isFinite(usedInMealServings) && usedInMealServings > 0 ? r2(usedInMealServings) : 0;
  if (!rule.eligibleByAge) {
    return {
      ...rule,
      usedTodayServings: safeUsed,
      remainingServings: 0,
      usedInMealServings: safeUsedInMeal,
      remainingInMealServings: 0,
      suggestedServingsForNextMeal: 0,
      isDailyMaxReached: true,
      isMealMaxReached: true,
    };
  }
  const remaining = Math.max(0, r2(rule.maxDailyServings - safeUsed));
  const remainingInMeal = Math.max(0, r2(rule.perDoseServings - safeUsedInMeal));
  const isDailyMaxReached = remaining < product.minServings - 0.001;
  const isMealMaxReached = remainingInMeal < product.minServings - 0.001;
  const effectiveRemaining = Math.min(remaining, remainingInMeal);
  const suggested =
    isDailyMaxReached || isMealMaxReached
      ? 0
      : r2(Math.min(rule.perDoseServings, effectiveRemaining));

  return {
    ...rule,
    usedTodayServings: safeUsed,
    remainingServings: remaining,
    usedInMealServings: safeUsedInMeal,
    remainingInMealServings: remainingInMeal,
    suggestedServingsForNextMeal: suggested,
    isDailyMaxReached,
    isMealMaxReached,
  };
}

export function formatLynaServingLabel(product: LynaProduct, servings: number): string {
  const safeServings = Math.max(product.minServings, r2(servings));
  const formattedQty = safeServings.toLocaleString('vi-VN', {
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  });
  const powderG = resolveLynaPowderGrams(product, safeServings);
  if (powderG !== null) {
    return `${formattedQty} ${product.servingUnitShort} (${powderG.toLocaleString('vi-VN')} g bột)`;
  }
  return `${formattedQty} ${product.servingUnitShort}`;
}

export interface CalculatedLynaServing {
  servings: number;
  servingDisplayLabel: string;
  powderWeightG: number | null;
  internalWeightG: number;
  energyDeclared: boolean;
  energyKj: number | null;
  /** Additive NutrientValues snapshot (missing macros stay strictly null; undeclared energy uses 0 additive + energyDeclared=false) */
  nutrients: NutrientValues;
  incompleteEnergy: boolean;
  incompleteMacros: boolean;
  micronutrientsSnapshot: MealItemMicronutrientsSnapshot;
  fattyAcids: FattyAcidsSnapshot;
  bioactiveHighlights: Array<{ name: string; amount: number; unit: string }>;
}

/**
 * Computes exact nutrition, verified micronutrients, and fatty acids for `servings` of a Lyna product.
 * Strictly preserves `null` for undeclared fields — NEVER turns missing values into 0.
 * Computes `dhaPlusEpaMg` ONLY when both DHA and EPA are verified on the same serving basis.
 */
export function calculateLynaProductForServings(
  product: LynaProduct,
  servings: number
): CalculatedLynaServing {
  const safeServings =
    Number.isFinite(servings) && servings > 0 ? Math.max(0.25, r2(servings)) : product.defaultServings;

  const powderWeightG = resolveLynaPowderGrams(product, safeServings);
  // For Ultra Colostrum, perServingUnit & perServingMicronutrients are anchored to the official 16 g label serving.
  // Scaling by `powderWeightG / 16` gives exact label values at 1,5 muỗng (16 g) and exact 10 g values at 1 muỗng!
  const scaleFactor =
    product.referenceBaseGrams && product.referenceBaseGrams > 0 && powderWeightG !== null
      ? powderWeightG / product.referenceBaseGrams
      : safeServings;

  const base = product.perServingUnit;
  const energyDeclared = base.energyKcal !== null && Number.isFinite(base.energyKcal);
  const energyKj = scaleNullable(base.energyKj, scaleFactor, 1);
  const energyKcalExact = scaleNullable(base.energyKcal, scaleFactor, 1);

  const nutrients: NutrientValues = {
    energyKcal: energyDeclared && energyKcalExact !== null ? Math.round(energyKcalExact) : 0,
    proteinG: scaleNullable(base.proteinG, scaleFactor, 1),
    carbohydrateG: scaleNullable(base.carbohydrateG, scaleFactor, 1),
    fatG: scaleNullable(base.fatG, scaleFactor, 2),
    fiberG: scaleNullable(base.fiberG, scaleFactor, 1),
    totalSugarG: scaleNullable(base.sugarG, scaleFactor, 1),
    sodiumMg:
      base.sodiumMg !== null ? Math.round(base.sodiumMg * scaleFactor) : null,
  };

  const incompleteMacros =
    nutrients.proteinG === null ||
    nutrients.carbohydrateG === null ||
    nutrients.fatG === null;

  const micronutrientsSnapshot: MealItemMicronutrientsSnapshot = {};
  for (const def of MICRONUTRIENT_DEFINITIONS) {
    const field = product.perServingMicronutrients[def.id];
    if (field && Number.isFinite(field.amountPerServing)) {
      micronutrientsSnapshot[def.id] = {
        amount: r2(field.amountPerServing * scaleFactor),
        unit: def.unit,
        status: 'verified',
        sourceId: `lyna_label:${product.id}`,
        recordId: `LYNA:${product.id}@${product.dataVersion}`,
      };
    }
  }

  const fa = product.perServingFattyAcids;
  const dhaMg = scaleNullable(fa.dhaMg, scaleFactor, 1);
  const epaMg = scaleNullable(fa.epaMg, scaleFactor, 1);
  // Rule 6.3: Compute DHA+EPA ONLY when both DHA and EPA are verified on the same serving basis
  const dhaPlusEpaMg =
    dhaMg !== null && epaMg !== null && fa.verificationStatus === 'verified'
      ? r1(dhaMg + epaMg)
      : null;
  // Rule 6.5: Total Omega-3 is read strictly from declared Total Omega-3 (NEVER defaulted to DHA+EPA)
  const totalOmega3Mg = scaleNullable(fa.totalOmega3Mg, scaleFactor, 1);
  // Rule 6.4 & 6.6: ALA and Omega-6 are NEVER inferred from DHA/EPA
  const alaMg = scaleNullable(fa.alaMg, scaleFactor, 1);
  const omega6Mg = scaleNullable(fa.omega6Mg, scaleFactor, 1);

  const fattyAcids: FattyAcidsSnapshot = {
    dhaMg,
    epaMg,
    dhaPlusEpaMg,
    totalOmega3Mg,
    alaMg,
    omega6Mg,
    basisDescription: `${formatLynaServingLabel(product, safeServings)} · ${fa.basisDescription}`,
    sourceId: fa.sourceId,
    verificationStatus: fa.verificationStatus,
  };

  const bioactiveHighlights = product.bioactiveComponents.map((b) => ({
    name: b.name,
    amount: r1(b.amountPerServing * scaleFactor),
    unit: b.unit,
  }));

  return {
    servings: safeServings,
    servingDisplayLabel: formatLynaServingLabel(product, safeServings),
    powderWeightG,
    internalWeightG:
      powderWeightG !== null ? powderWeightG : r1(safeServings * product.internalWeightGPerUnit),
    energyDeclared,
    energyKj,
    nutrients,
    incompleteEnergy: !energyDeclared,
    incompleteMacros,
    micronutrientsSnapshot,
    fattyAcids,
    bioactiveHighlights,
  };
}

/**
 * Evaluates allergy, dietary preference, exclusion, and age/profile suitability for a Lyna product.
 * Strictly based on verified label ingredients:
 * - Blocks or warns clearly when a verified allergen conflicts with user filters.
 * - Returns `check_required` ("Cần kiểm tra thông tin") when user has active allergies
 *   that cannot be verified due to missing cross-contamination data — NEVER assumes safe!
 */
export function evaluateLynaProductSuitability(
  product: LynaProduct,
  profile: UserProfile,
  preferences?: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'> | null
): LynaProductSuitability {
  const excluded = Boolean(preferences?.excludedFoodIds?.includes(product.id));
  const activePrefs = new Set(
    (preferences?.dietaryPreferences ?? []).map((p) => p.toLowerCase().trim())
  );

  const reasons: string[] = [];
  let blockedByVerifiedAllergy = false;
  let needsCheck = false;

  if (excluded) {
    reasons.push('Sản phẩm đang nằm trong danh sách thực phẩm loại trừ của bạn.');
  }

  // Verified allergen checks
  if (
    (activePrefs.has('dairy_free') || activePrefs.has('khong_sua')) &&
    product.verifiedAllergens.includes('dairy')
  ) {
    blockedByVerifiedAllergy = true;
    reasons.push('Không phù hợp bộ lọc Không dùng sữa / Lactose (nhãn xác minh chứa sữa non bò & sữa tách béo).');
  }

  if (
    (activePrefs.has('seafood_free') || activePrefs.has('di_ung_hai_san')) &&
    product.verifiedAllergens.includes('seafood')
  ) {
    blockedByVerifiedAllergy = true;
    reasons.push('Không phù hợp bộ lọc Dị ứng cá & hải sản (nhãn xác minh chứa dầu cá & dầu hải cầu).');
  }

  if (activePrefs.has('vegetarian') || activePrefs.has('chay')) {
    if (
      product.verifiedAllergens.includes('seafood') ||
      product.verifiedAllergens.includes('animal_gelatine')
    ) {
      blockedByVerifiedAllergy = true;
      reasons.push('Không phù hợp chế độ Ăn chay (nhãn xác minh chứa dầu cá, dầu hải cầu và gelatine động vật).');
    } else if (product.verifiedAllergens.includes('dairy')) {
      needsCheck = true;
      reasons.push('Cần kiểm tra thông tin: sản phẩm chứa sữa bò (không phù hợp ăn thuần chay; chỉ phù hợp ăn chay có dùng sữa).');
    }
  }

  // Cross-contamination transparency check when other allergy flags are active
  const otherAllergyFlags: Array<{ key: string; label: string }> = [
    { key: 'egg_free', label: 'Dị ứng trứng' },
    { key: 'nut_free', label: 'Dị ứng đậu phộng & các loại hạt' },
    { key: 'dairy_free', label: 'Không dùng sữa / Lactose' },
    { key: 'seafood_free', label: 'Dị ứng cá & hải sản' },
  ];

  const unverifiedForFlags: string[] = [];
  for (const flag of otherAllergyFlags) {
    if (!activePrefs.has(flag.key)) continue;
    if (flag.key === 'dairy_free' && product.verifiedAllergens.includes('dairy')) continue;
    if (flag.key === 'seafood_free' && product.verifiedAllergens.includes('seafood')) continue;
    if (!product.crossContaminationVerified) {
      unverifiedForFlags.push(flag.label);
    }
  }

  if (unverifiedForFlags.length > 0 && !blockedByVerifiedAllergy) {
    needsCheck = true;
    reasons.push(
      `Cần kiểm tra thông tin cho bộ lọc ${unverifiedForFlags.join(', ')}: tài liệu cung cấp chưa có tuyên bố đầy đủ về nguy cơ lây nhiễm chéo nhà máy, không tự kết luận an toàn.`
    );
  }

  // Age check based on verified label target audience
  let ageWarning: string | null = null;
  if (Number.isFinite(profile.age) && profile.age < product.minRecommendedAge) {
    needsCheck = true;
    ageWarning = `Hồ sơ hiện tại ${profile.age} tuổi — nhãn sản phẩm ghi đối tượng sử dụng từ ${product.minRecommendedAge} tuổi trở lên. Cần kiểm tra thông tin và hỏi ý kiến chuyên gia y tế.`;
    reasons.push(ageWarning);
  }

  // Profile physiological / medical caution
  let profileCaution: string | null = null;
  if (profile.specialCondition === 'medical_condition') {
    needsCheck = true;
    profileCaution =
      'Hồ sơ có ghi nhận bệnh lý cần giám sát y khoa — tham khảo ý kiến bác sĩ trước khi dùng sản phẩm.';
  } else if (profile.fluidOrElectrolyteRestriction) {
    needsCheck = true;
    profileCaution =
      'Hồ sơ có chỉ định hạn chế dịch/điện giải — kiểm tra lượng nước pha, natri/khoáng chất và hỏi ý kiến bác sĩ trước khi dùng.';
  } else if (
    (profile.specialCondition === 'pregnant' || profile.specialCondition === 'breastfeeding') &&
    product.productRole === 'omega3_supplement'
  ) {
    needsCheck = true;
    profileCaution =
      'Nhãn Omega-3 ghi chung cho người trưởng thành ≥ 18 tuổi và chưa có hướng dẫn riêng cho thai kỳ/cho con bú — cần kiểm tra thông tin cùng bác sĩ.';
  }

  if (profileCaution) {
    reasons.push(profileCaution);
  }

  if (excluded) {
    return {
      status: 'excluded',
      badgeLabel: 'Đã loại trừ trong Hồ sơ',
      blockedByVerifiedAllergy,
      isExcluded: true,
      reasons,
      ageWarning,
      profileCaution,
    };
  }

  if (blockedByVerifiedAllergy) {
    return {
      status: 'incompatible',
      badgeLabel: 'Không phù hợp bộ lọc dị ứng / chế độ ăn',
      blockedByVerifiedAllergy: true,
      isExcluded: false,
      reasons,
      ageWarning,
      profileCaution,
    };
  }

  if (needsCheck || product.verificationStatus === 'needs_confirmation') {
    return {
      status: 'check_required',
      badgeLabel: 'Cần kiểm tra thông tin',
      blockedByVerifiedAllergy: false,
      isExcluded: false,
      reasons:
        reasons.length > 0
          ? reasons
          : ['Một số trường dinh dưỡng hoặc quy đổi khẩu phần đang đánh dấu Cần xác nhận theo tài liệu nhãn.'],
      ageWarning,
      profileCaution,
    };
  }

  return {
    status: 'available',
    badgeLabel: 'Đã xác minh nhãn',
    blockedByVerifiedAllergy: false,
    isExcluded: false,
    reasons: [],
    ageWarning: null,
    profileCaution: null,
  };
}

let lynaPlanSeq = 0;

export function buildLynaProductItemSnapshot(
  product: LynaProduct,
  calc: CalculatedLynaServing,
  mixingWaterMl?: number | null
): LynaProductItemSnapshot {
  return {
    productId: product.id,
    productName: product.name,
    shortName: product.shortName,
    brand: product.brand,
    productRole: product.productRole,
    servings: calc.servings,
    servingUnitShort: product.servingUnitShort,
    servingDisplayLabel: calc.servingDisplayLabel,
    powderWeightG: calc.powderWeightG,
    mixingWaterMl: mixingWaterMl ?? null,
    energyDeclared: calc.energyDeclared,
    energyKj: calc.energyKj,
    fattyAcids: calc.fattyAcids,
    bioactiveHighlights: calc.bioactiveHighlights,
    sourceDocuments: [...product.sourceDocuments],
    dataVersion: product.dataVersion,
    verificationStatus: product.verificationStatus,
    capturedAt: new Date().toISOString(),
  };
}

/**
 * Creates a frozen PlannedMealItem for a Lyna product to add to an active MealPlan meal.
 */
export function createPlannedItemFromLynaProduct(params: {
  product: LynaProduct;
  servings: number;
  locked?: boolean;
  stableItemId?: string;
}): PlannedMealItem {
  const { product, servings, locked = false, stableItemId } = params;
  const calc = calculateLynaProductForServings(product, servings);
  const lynaSnapshot = buildLynaProductItemSnapshot(product, calc);
  lynaPlanSeq += 1;

  // Approximate per-100g equivalent only for backward-compatibility fields on foodSnapshot
  const factorTo100 = calc.internalWeightG > 0 ? 100 / calc.internalWeightG : 1;
  const per100Compat: NutrientValues = {
    energyKcal: calc.energyDeclared ? Math.round(calc.nutrients.energyKcal * factorTo100) : 0,
    proteinG: scaleNullable(calc.nutrients.proteinG, factorTo100, 1),
    carbohydrateG: scaleNullable(calc.nutrients.carbohydrateG, factorTo100, 1),
    fatG: scaleNullable(calc.nutrients.fatG, factorTo100, 2),
    fiberG: scaleNullable(calc.nutrients.fiberG, factorTo100, 1),
    totalSugarG: scaleNullable(calc.nutrients.totalSugarG, factorTo100, 1),
    sodiumMg:
      calc.nutrients.sodiumMg !== null
        ? Math.round(calc.nutrients.sodiumMg * factorTo100)
        : null,
  };

  return {
    stableItemId:
      stableItemId ??
      `lynaplan_${Date.now()}_${lynaPlanSeq}_${Math.random().toString(36).slice(2, 7)}`,
    foodId: product.id,
    recipeId: null,
    foodSnapshot: {
      id: product.id,
      name: product.name,
      category: 'packaged_foods',
      categoryLabel: 'Sản phẩm Lyna',
      preparationState: 'ready',
      kind: 'lyna_product',
      nutrientsPer100g: per100Compat,
      source: product.sourceDocuments[0] ?? 'Tài liệu Lyna',
      dataVersion: product.dataVersion,
      verificationStatus: product.verificationStatus === 'verified' ? 'official' : 'estimated',
      allergenTags: product.verifiedAllergens.filter((t) => t !== 'animal_gelatine'),
      micronutrientSourceRecordId: `LYNA:${product.id}@${product.dataVersion}`,
    },
    portion: {
      weightG: calc.internalWeightG,
      quantity: calc.servings,
      portionId: `lyna_serving_${product.id}`,
      portionLabel: calc.servingDisplayLabel,
    },
    nutritionSnapshot: calc.nutrients,
    incompleteMacros: calc.incompleteMacros,
    incompleteEnergy: calc.incompleteEnergy,
    micronutrientsSnapshot: calc.micronutrientsSnapshot,
    fattyAcidsSnapshot: calc.fattyAcids,
    lynaProductSnapshot: lynaSnapshot,
    waterContentG: null, // Mixing water is strictly separate & opt-in on diary confirmation
    waterContentStatus: 'missing',
    micronutrientDataVersion: product.dataVersion,
    locked,
    diaryEntryId: null,
    linkedDiaryDate: null,
    linkedDiaryMealType: null,
    linkedConfirmedAt: null,
  };
}

let lynaMealItemSeq = 0;

/**
 * Creates a frozen DailyDiary MealItem for a Lyna product when confirmed as consumed.
 * Water content on the food item is strictly null (powder/capsules); any user-confirmed
 * mixing water for Ultra Colostrum is stored as a separate 1:1 linked HydrationEntry.
 */
export function createMealItemFromLynaProduct(params: {
  product: LynaProduct;
  servings: number;
  entryMethod?: EntryMethod;
  mixingWaterMl?: number | null;
  hydrationLinkId?: string | null;
  plannedItemId?: string | null;
  mealPlanId?: string | null;
}): MealItem {
  const {
    product,
    servings,
    entryMethod = 'recommendation',
    mixingWaterMl = null,
    hydrationLinkId = null,
    plannedItemId = null,
    mealPlanId = null,
  } = params;
  const calc = calculateLynaProductForServings(product, servings);
  const lynaSnapshot = buildLynaProductItemSnapshot(product, calc, mixingWaterMl);
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  lynaMealItemSeq += 1;

  return {
    id: `item_lyna_${nowMs}_${lynaMealItemSeq}_${Math.random().toString(36).slice(2, 7)}`,
    foodId: product.id,
    foodNameSnapshot: product.name,
    foodDataVersion: product.dataVersion,
    preparationStateSnapshot: 'ready',
    quantity: calc.servings,
    portionId: `lyna_serving_${product.id}`,
    portionLabelSnapshot: calc.servingDisplayLabel,
    weightG: calc.internalWeightG,
    nutrientsSnapshot: calc.nutrients,
    incompleteMacros: calc.incompleteMacros,
    incompleteEnergy: calc.incompleteEnergy,
    micronutrientsSnapshot: calc.micronutrientsSnapshot,
    fattyAcidsSnapshot: calc.fattyAcids,
    lynaProductSnapshot: lynaSnapshot,
    waterContentG: null,
    waterContentStatus: 'missing',
    micronutrientDataVersion: product.dataVersion,
    hydrationLinkId,
    plannedItemId,
    mealPlanId,
    entryMethod,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}

/**
 * Rescales an existing Lyna PlannedMealItem when the user edits its servings in-place.
 * Uses the product catalog if available, or scales proportionally from the frozen snapshot.
 */
export function rescaleLynaPlannedItem(
  item: PlannedMealItem,
  newServings: number
): PlannedMealItem {
  const product = getLynaProductById(item.foodId);
  if (product) {
    const rebuilt = createPlannedItemFromLynaProduct({
      product,
      servings: newServings,
      locked: item.locked,
      stableItemId: item.stableItemId,
    });
    return {
      ...rebuilt,
      diaryEntryId: item.diaryEntryId,
      linkedDiaryDate: item.linkedDiaryDate,
      linkedDiaryMealType: item.linkedDiaryMealType,
      linkedConfirmedAt: item.linkedConfirmedAt,
    };
  }
  return item;
}

/**
 * Rescales an existing Lyna MealItem in DailyDiary when the user edits its servings.
 */
export function rescaleLynaDiaryItem(
  item: MealItem,
  newServings: number
): MealItem {
  const product = getLynaProductById(item.foodId);
  if (!product) return item;
  const calc = calculateLynaProductForServings(product, newServings);
  const syncedMixingWaterMl =
    item.hydrationLinkId && item.lynaProductSnapshot?.mixingWaterMl != null
      ? calculateLynaMixingWaterMl(product, newServings)
      : item.lynaProductSnapshot?.mixingWaterMl ?? null;
  const lynaSnapshot = buildLynaProductItemSnapshot(
    product,
    calc,
    syncedMixingWaterMl
  );
  return {
    ...item,
    quantity: calc.servings,
    portionLabelSnapshot: calc.servingDisplayLabel,
    weightG: calc.internalWeightG,
    nutrientsSnapshot: calc.nutrients,
    incompleteMacros: calc.incompleteMacros,
    incompleteEnergy: calc.incompleteEnergy,
    micronutrientsSnapshot: calc.micronutrientsSnapshot,
    fattyAcidsSnapshot: calc.fattyAcids,
    lynaProductSnapshot: lynaSnapshot,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Counts total servings of a specific Lyna product across active meals in a MealPlanDay.
 */
export function countDailyLynaServingsInPlanDay(
  day: MealPlanDay | null | undefined,
  productId: LynaProductId
): { totalServings: number; mealLabels: string[] } {
  if (!day) return { totalServings: 0, mealLabels: [] };
  let total = 0;
  const labels: string[] = [];
  for (const meal of day.meals) {
    if (meal.status === 'skipped') continue;
    let mealTotal = 0;
    for (const it of meal.items) {
      if (it.foodId === productId) {
        mealTotal += it.lynaProductSnapshot?.servings ?? it.portion.quantity ?? 0;
      }
    }
    if (mealTotal > 0) {
      total += mealTotal;
      labels.push(`${meal.label} (${r2(mealTotal)})`);
    }
  }
  return { totalServings: r2(total), mealLabels: labels };
}

/**
 * Counts total servings of a specific Lyna product logged across meals in a DailyDiary.
 */
export function countDailyLynaServingsInDiary(
  diary: DailyDiary | null | undefined,
  productId: LynaProductId
): { totalServings: number; mealLabels: string[] } {
  if (!diary) return { totalServings: 0, mealLabels: [] };
  let total = 0;
  const labels: string[] = [];
  for (const meal of diary.meals) {
    let mealTotal = 0;
    for (const it of meal.items) {
      if (it.foodId === productId) {
        mealTotal += it.lynaProductSnapshot?.servings ?? it.quantity ?? 0;
      }
    }
    if (mealTotal > 0) {
      total += mealTotal;
      labels.push(`${meal.label} (${r2(mealTotal)})`);
    }
  }
  return { totalServings: r2(total), mealLabels: labels };
}

/**
 * Single source of truth for daily Lyna usage across BOTH DailyDiary and active MealPlan meals
 * on the same `date`:
 * - Counts all actually logged items in `diary` (by actual logged servings).
 * - Adds ONLY unlinked items from active (non-skipped) meals in `mealPlanDay`.
 * - A planned item already linked to a Diary entry (`diaryEntryId` or `plannedItemId`) is counted
 *   STRICTLY ONCE using the actual Diary amount!
 */
export function countCombinedDailyLynaServings(params: {
  date: string;
  productId: LynaProductId;
  diary?: DailyDiary | null;
  mealPlanDay?: MealPlanDay | null;
}): CombinedDailyLynaUsage {
  const { date, productId, diary, mealPlanDay } = params;
  let diaryLoggedServings = 0;
  let unlinkedPlannedServings = 0;
  const mealLabels: string[] = [];
  const byMealType: Partial<Record<MealTypeId, number>> = {};
  const loggedEntryIds = new Set<string>();
  const loggedPlannedItemIds = new Set<string>();

  if (diary && diary.date === date) {
    for (const meal of diary.meals) {
      let mealTotal = 0;
      for (const it of meal.items) {
        if (it.foodId !== productId) continue;
        mealTotal += it.lynaProductSnapshot?.servings ?? it.quantity ?? 0;
        loggedEntryIds.add(it.id);
        if (it.plannedItemId) loggedPlannedItemIds.add(it.plannedItemId);
      }
      if (mealTotal > 0) {
        diaryLoggedServings += mealTotal;
        byMealType[meal.mealType] = r2((byMealType[meal.mealType] ?? 0) + mealTotal);
        mealLabels.push(`Nhật ký · ${meal.label} (${r2(mealTotal)})`);
      }
    }
  }

  if (mealPlanDay && mealPlanDay.date === date) {
    for (const meal of mealPlanDay.meals) {
      if (meal.status === 'skipped') continue;
      let mealUnlinkedTotal = 0;
      for (const pItem of meal.items) {
        if (pItem.foodId !== productId) continue;
        const isLinkedToDiary =
          (Boolean(pItem.diaryEntryId) && loggedEntryIds.has(pItem.diaryEntryId!)) ||
          loggedPlannedItemIds.has(pItem.stableItemId);
        if (isLinkedToDiary) {
          continue; // Already counted once using actual Diary quantity!
        }
        mealUnlinkedTotal += pItem.lynaProductSnapshot?.servings ?? pItem.portion.quantity ?? 0;
      }
      if (mealUnlinkedTotal > 0) {
        unlinkedPlannedServings += mealUnlinkedTotal;
        byMealType[meal.mealType] = r2((byMealType[meal.mealType] ?? 0) + mealUnlinkedTotal);
        mealLabels.push(`Thực đơn · ${meal.label} (${r2(mealUnlinkedTotal)})`);
      }
    }
  }

  return {
    totalServings: r2(diaryLoggedServings + unlinkedPlannedServings),
    diaryLoggedServings: r2(diaryLoggedServings),
    unlinkedPlannedServings: r2(unlinkedPlannedServings),
    mealLabels,
    byMealType,
  };
}

export function getCombinedUsedTodayByProductId(params: {
  date: string;
  diary?: DailyDiary | null;
  mealPlanDay?: MealPlanDay | null;
}): Record<LynaProductId, number> {
  const result = {} as Record<LynaProductId, number>;
  for (const prod of LYNA_PRODUCTS) {
    result[prod.id] = countCombinedDailyLynaServings({
      date: params.date,
      productId: prod.id,
      diary: params.diary,
      mealPlanDay: params.mealPlanDay,
    }).totalServings;
  }
  return result;
}

export function getCombinedUsedInMealByProductId(params: {
  date: string;
  mealType: MealTypeId;
  diary?: DailyDiary | null;
  mealPlanDay?: MealPlanDay | null;
}): Record<LynaProductId, number> {
  const result = {} as Record<LynaProductId, number>;
  for (const prod of LYNA_PRODUCTS) {
    const usage = countCombinedDailyLynaServings({
      date: params.date,
      productId: prod.id,
      diary: params.diary,
      mealPlanDay: params.mealPlanDay,
    });
    result[prod.id] = usage.byMealType[params.mealType] ?? 0;
  }
  return result;
}

/**
 * Aggregates verified fatty acid snapshots across a list of diary or meal-plan items.
 * Strictly follows Section 6 rules:
 * - Never sums DHA/EPA into ALA.
 * - Never defaults Total Omega-3 to DHA+EPA.
 * - Never guesses Omega-6 or converts missing food data into 0.
 */
export function summarizeFattyAcidsFromEntries(
  entries: Array<{
    id: string;
    name: string;
    mealType?: MealTypeId;
    mealLabel: string;
    servingLabel: string;
    fattyAcids?: FattyAcidsSnapshot | null;
  }>
): DailyFattyAcidsSummary {
  let dhaSum = 0;
  let dhaCovered = 0;
  let epaSum = 0;
  let epaCovered = 0;
  let dhaPlusEpaSum = 0;
  let dhaPlusEpaCovered = 0;
  let omega3Sum = 0;
  let omega3Covered = 0;
  let alaSum = 0;
  let alaCovered = 0;
  let omega6Sum = 0;
  let omega6Covered = 0;

  const contributors: DailyFattyAcidsSummary['contributors'] = [];
  const mealMap = new Map<
    MealTypeId,
    {
      mealType: MealTypeId;
      mealLabel: string;
      totalItemsCount: number;
      dhaPlusEpaSum: number;
      dhaPlusEpaCoveredCount: number;
      totalOmega3Sum: number;
      totalOmega3CoveredCount: number;
      alaSum: number;
      alaCoveredCount: number;
      omega6Sum: number;
      omega6CoveredCount: number;
    }
  >();

  for (const entry of entries) {
    let mealBucket = entry.mealType ? mealMap.get(entry.mealType) : undefined;
    if (entry.mealType) {
      if (!mealBucket) {
        mealBucket = {
          mealType: entry.mealType,
          mealLabel: entry.mealLabel,
          totalItemsCount: 0,
          dhaPlusEpaSum: 0,
          dhaPlusEpaCoveredCount: 0,
          totalOmega3Sum: 0,
          totalOmega3CoveredCount: 0,
          alaSum: 0,
          alaCoveredCount: 0,
          omega6Sum: 0,
          omega6CoveredCount: 0,
        };
        mealMap.set(entry.mealType, mealBucket);
      }
      mealBucket.totalItemsCount++;
    }

    const fa = entry.fattyAcids;
    if (!fa) continue;

    let hasAny = false;
    if (fa.dhaMg !== null && Number.isFinite(fa.dhaMg)) {
      dhaSum += fa.dhaMg;
      dhaCovered++;
      hasAny = true;
    }
    if (fa.epaMg !== null && Number.isFinite(fa.epaMg)) {
      epaSum += fa.epaMg;
      epaCovered++;
      hasAny = true;
    }
    if (fa.dhaPlusEpaMg !== null && Number.isFinite(fa.dhaPlusEpaMg)) {
      dhaPlusEpaSum += fa.dhaPlusEpaMg;
      dhaPlusEpaCovered++;
      if (mealBucket) {
        mealBucket.dhaPlusEpaSum += fa.dhaPlusEpaMg;
        mealBucket.dhaPlusEpaCoveredCount++;
      }
      hasAny = true;
    }
    if (fa.totalOmega3Mg !== null && Number.isFinite(fa.totalOmega3Mg)) {
      omega3Sum += fa.totalOmega3Mg;
      omega3Covered++;
      if (mealBucket) {
        mealBucket.totalOmega3Sum += fa.totalOmega3Mg;
        mealBucket.totalOmega3CoveredCount++;
      }
      hasAny = true;
    }
    if (fa.alaMg !== null && Number.isFinite(fa.alaMg)) {
      alaSum += fa.alaMg;
      alaCovered++;
      if (mealBucket) {
        mealBucket.alaSum += fa.alaMg;
        mealBucket.alaCoveredCount++;
      }
      hasAny = true;
    }
    if (fa.omega6Mg !== null && Number.isFinite(fa.omega6Mg)) {
      omega6Sum += fa.omega6Mg;
      omega6Covered++;
      if (mealBucket) {
        mealBucket.omega6Sum += fa.omega6Mg;
        mealBucket.omega6CoveredCount++;
      }
      hasAny = true;
    }

    if (hasAny) {
      contributors.push({
        itemId: entry.id,
        name: entry.name,
        mealType: entry.mealType,
        mealLabel: entry.mealLabel,
        servingLabel: entry.servingLabel,
        dhaMg: fa.dhaMg,
        epaMg: fa.epaMg,
        dhaPlusEpaMg: fa.dhaPlusEpaMg,
        totalOmega3Mg: fa.totalOmega3Mg,
        alaMg: fa.alaMg,
        omega6Mg: fa.omega6Mg,
      });
    }
  }

  const totalItemsCount = entries.length;
  const hasMissingRegularFoodData =
    totalItemsCount > 0 &&
    (dhaPlusEpaCovered < totalItemsCount ||
      omega3Covered < totalItemsCount ||
      omega6Covered < totalItemsCount);

  const byMeal = Array.from(mealMap.values()).map((b) => ({
    mealType: b.mealType,
    mealLabel: b.mealLabel,
    totalItemsCount: b.totalItemsCount,
    dhaPlusEpaMg: b.dhaPlusEpaCoveredCount > 0 ? r1(b.dhaPlusEpaSum) : null,
    dhaPlusEpaCoveredCount: b.dhaPlusEpaCoveredCount,
    totalOmega3Mg: b.totalOmega3CoveredCount > 0 ? r1(b.totalOmega3Sum) : null,
    totalOmega3CoveredCount: b.totalOmega3CoveredCount,
    alaMg: b.alaCoveredCount > 0 ? r1(b.alaSum) : null,
    alaCoveredCount: b.alaCoveredCount,
    omega6Mg: b.omega6CoveredCount > 0 ? r1(b.omega6Sum) : null,
    omega6CoveredCount: b.omega6CoveredCount,
  }));

  return {
    totalItemsCount,
    dhaMg: dhaCovered > 0 ? r1(dhaSum) : null,
    dhaCoveredCount: dhaCovered,
    epaMg: epaCovered > 0 ? r1(epaSum) : null,
    epaCoveredCount: epaCovered,
    dhaPlusEpaMg: dhaPlusEpaCovered > 0 ? r1(dhaPlusEpaSum) : null,
    dhaPlusEpaCoveredCount: dhaPlusEpaCovered,
    totalOmega3Mg: omega3Covered > 0 ? r1(omega3Sum) : null,
    totalOmega3CoveredCount: omega3Covered,
    alaMg: alaCovered > 0 ? r1(alaSum) : null,
    alaCoveredCount: alaCovered,
    omega6Mg: omega6Covered > 0 ? r1(omega6Sum) : null,
    omega6CoveredCount: omega6Covered,
    hasMissingRegularFoodData,
    byMeal,
    contributors,
  };
}

export function summarizeDailyFattyAcidsFromDiary(
  diary: DailyDiary | null | undefined
): DailyFattyAcidsSummary {
  if (!diary) return summarizeFattyAcidsFromEntries([]);
  const entries: Array<{
    id: string;
    name: string;
    mealType: MealTypeId;
    mealLabel: string;
    servingLabel: string;
    fattyAcids?: FattyAcidsSnapshot | null;
  }> = [];
  for (const meal of diary.meals) {
    for (const item of meal.items) {
      entries.push({
        id: item.id,
        name: item.foodNameSnapshot,
        mealType: meal.mealType,
        mealLabel: meal.label,
        servingLabel:
          item.lynaProductSnapshot?.servingDisplayLabel ??
          item.portionLabelSnapshot ??
          `${item.weightG} g`,
        fattyAcids: item.fattyAcidsSnapshot ?? item.lynaProductSnapshot?.fattyAcids ?? null,
      });
    }
  }
  return summarizeFattyAcidsFromEntries(entries);
}

export function summarizeDailyFattyAcidsFromPlanDay(
  day: MealPlanDay | null | undefined
): DailyFattyAcidsSummary {
  if (!day) return summarizeFattyAcidsFromEntries([]);
  const entries: Array<{
    id: string;
    name: string;
    mealType: MealTypeId;
    mealLabel: string;
    servingLabel: string;
    fattyAcids?: FattyAcidsSnapshot | null;
  }> = [];
  for (const meal of day.meals) {
    if (meal.status === 'skipped') continue;
    for (const item of meal.items) {
      entries.push({
        id: item.stableItemId,
        name: item.foodSnapshot.name,
        mealType: meal.mealType,
        mealLabel: meal.label,
        servingLabel:
          item.lynaProductSnapshot?.servingDisplayLabel ??
          item.portion.portionLabel ??
          `${item.portion.weightG} g`,
        fattyAcids: item.fattyAcidsSnapshot ?? item.lynaProductSnapshot?.fattyAcids ?? null,
      });
    }
  }
  return summarizeFattyAcidsFromEntries(entries);
}

export function getVisibleLynaProducts(
  preferences?: Pick<UserFoodPreferences, 'hiddenLynaProductIds'> | null
): LynaProduct[] {
  const hidden = new Set(preferences?.hiddenLynaProductIds ?? []);
  return LYNA_PRODUCTS.filter((p) => p.visible && !hidden.has(p.id));
}

export function getEligibleLynaProductsForRecommendation(params: {
  profile: UserProfile;
  preferences?: Pick<
    UserFoodPreferences,
    'hiddenLynaProductIds' | 'excludedFoodIds' | 'dietaryPreferences'
  > | null;
  productRole?: LynaProduct['productRole'];
}): {
  eligible: LynaProduct[];
  blockedByAllergy: Array<{ product: LynaProduct; reasons: string[] }>;
  blockedByAge: LynaProduct[];
} {
  const { profile, preferences, productRole } = params;
  const visible = getVisibleLynaProducts(preferences).filter(
    (p) => !productRole || p.productRole === productRole
  );
  const eligible: LynaProduct[] = [];
  const blockedByAllergy: Array<{ product: LynaProduct; reasons: string[] }> = [];
  const blockedByAge: LynaProduct[] = [];

  for (const product of visible) {
    const suitability = evaluateLynaProductSuitability(product, profile, preferences);
    if (suitability.blockedByVerifiedAllergy || suitability.isExcluded) {
      blockedByAllergy.push({ product, reasons: suitability.reasons });
      continue;
    }
    if (!getAgeBasedLynaDoseRule(product, profile.age).eligibleByAge) {
      blockedByAge.push(product);
      continue;
    }
    eligible.push(product);
  }

  return { eligible, blockedByAllergy, blockedByAge };
}

function hasVerifiedLynaMicronutrient(product: LynaProduct, id: MicronutrientId): boolean {
  const nutrient = product.perServingMicronutrients[id];
  return nutrient?.status === 'verified' &&
    Number.isFinite(nutrient.amountPerServing) && nutrient.amountPerServing > 0;
}

export function getLynaMicronutrientLabelMatches(params: {
  nutrientIds: MicronutrientId[];
  profile: UserProfile;
  preferences: UserFoodPreferences;
}) {
  const { nutrientIds, profile, preferences } = params;
  return getVisibleLynaProducts(preferences).flatMap((product) => {
    const suitability = evaluateLynaProductSuitability(product, profile, preferences);
    if (
      suitability.blockedByVerifiedAllergy ||
      suitability.isExcluded ||
      !getAgeBasedLynaDoseRule(product, profile.age).eligibleByAge
    ) return [];

    const matchedNutrientIds = nutrientIds.filter(
      (id) => id !== 'sodium' && hasVerifiedLynaMicronutrient(product, id)
    );
    return matchedNutrientIds.length > 0 ? [{ product, matchedNutrientIds }] : [];
  });
}

export function getLynaMicronutrientHighlights(
  product: LynaProduct,
  servings: number
): Array<{
  nutrientId: MicronutrientId;
  labelVi: string;
  shortLabel: string;
  amount: number;
  unit: string;
}> {
  const calc = calculateLynaProductForServings(product, servings);
  const result: Array<{
    nutrientId: MicronutrientId;
    labelVi: string;
    shortLabel: string;
    amount: number;
    unit: string;
  }> = [];
  for (const def of MICRONUTRIENT_DEFINITIONS) {
    const entry = calc.micronutrientsSnapshot[def.id];
    if (entry && entry.amount !== null && entry.amount > 0) {
      result.push({
        nutrientId: def.id,
        labelVi: MICRONUTRIENT_DEFINITION_MAP[def.id].labelVi,
        shortLabel: MICRONUTRIENT_DEFINITION_MAP[def.id].shortLabel,
        amount: entry.amount,
        unit: def.unit,
      });
    }
  }
  return result;
}

export function countMealLynaProducts(meal: PlannedMeal): number {
  return meal.items.filter((it) => Boolean(it.lynaProductSnapshot)).length;
}

export interface MicronutrientDeficitInput {
  nutrientId: MicronutrientId;
  targetValue: number | null;
  totalKnown: number | null;
  coveredItemCount: number;
  totalItemCount: number;
  eligibleForReferences: boolean;
  ineligibleReason?: string | null;
  unit: string;
}

/**
 * Evaluates a single micronutrient into strictly one of 4 honest states matching "Theo ngày":
 * 1. `reference_disabled`: Automatic references are turned off for this profile.
 * 2. `insufficient_data`: Empty day (0 items) OR any logged item lacks data (missing/partial) -> NEVER treat missing as 0!
 * 3. `met_or_exceeded`: Full coverage AND totalKnown >= targetValue -> NO supplement recommendation!
 * 4. `below_target`: Full coverage AND totalKnown < targetValue -> exact deficit = targetValue - totalKnown!
 */
export function evaluateMicronutrientDeficitStatus(
  input: MicronutrientDeficitInput
): MicronutrientDeficitEvaluation {
  const def = MICRONUTRIENT_DEFINITION_MAP[input.nutrientId];
  const unit = input.unit || def.unit;
  const fmt = (n: number) =>
    n >= 100
      ? Math.round(n).toLocaleString('vi-VN')
      : (Math.round(n * 10) / 10).toLocaleString('vi-VN');

  if (!input.eligibleForReferences || input.targetValue === null || input.targetValue <= 0) {
    return {
      nutrientId: input.nutrientId,
      labelVi: def.labelVi,
      shortLabel: def.shortLabel,
      unit,
      state: 'reference_disabled',
      targetValue: null,
      totalKnown: input.totalKnown,
      deficitAmount: null,
      coveredItemCount: input.coveredItemCount,
      totalItemCount: input.totalItemCount,
      reason:
        input.ineligibleReason ??
        'Mốc đối chiếu tự động đang tắt cho hồ sơ này nên hệ thống không tạo gợi ý bổ sung tự động.',
    };
  }

  const hasFullCoverage =
    input.totalItemCount > 0 &&
    input.coveredItemCount === input.totalItemCount &&
    input.totalKnown !== null &&
    Number.isFinite(input.totalKnown);

  if (!hasFullCoverage) {
    return {
      nutrientId: input.nutrientId,
      labelVi: def.labelVi,
      shortLabel: def.shortLabel,
      unit,
      state: 'insufficient_data',
      targetValue: input.targetValue,
      totalKnown: input.totalKnown,
      deficitAmount: null,
      coveredItemCount: input.coveredItemCount,
      totalItemCount: input.totalItemCount,
      reason:
        input.totalItemCount === 0
          ? `Chưa đủ dữ liệu: ngày này chưa ghi nhận món ăn nào (không quy đổi ngày trống thành 0 để suy ra lượng còn thiếu ${def.labelVi}).`
          : `Chưa đủ dữ liệu: mới có ${input.coveredItemCount}/${input.totalItemCount} món có số liệu ${def.labelVi} (không tính món thiếu dữ liệu thành 0 để suy ra thiếu hụt).`,
    };
  }

  const totalKnown = input.totalKnown!;
  const gap = r2(input.targetValue - totalKnown);
  if (gap <= 0.05) {
    return {
      nutrientId: input.nutrientId,
      labelVi: def.labelVi,
      shortLabel: def.shortLabel,
      unit,
      state: 'met_or_exceeded',
      targetValue: input.targetValue,
      totalKnown,
      deficitAmount: 0,
      coveredItemCount: input.coveredItemCount,
      totalItemCount: input.totalItemCount,
      reason: `Đã đạt mốc tham chiếu (${fmt(totalKnown)} / ${fmt(input.targetValue)} ${unit}) — không gợi ý bổ sung thêm ${def.labelVi}.`,
    };
  }

  return {
    nutrientId: input.nutrientId,
    labelVi: def.labelVi,
    shortLabel: def.shortLabel,
    unit,
    state: 'below_target',
    targetValue: input.targetValue,
    totalKnown,
    deficitAmount: gap,
    coveredItemCount: input.coveredItemCount,
    totalItemCount: input.totalItemCount,
    reason: `Còn thiếu ${fmt(gap)} ${unit} ${def.labelVi} (đã ghi ${fmt(totalKnown)} / mốc ${fmt(input.targetValue)} ${unit}).`,
  };
}

/**
 * Recommends matching Lyna products and optimal serving sizes STRICTLY for nutrients
 * verified to be in `below_target` state (full data coverage & below active reference target).
 * - Never treats empty days or missing food data as 0.
 * - Never suggests supplements for nutrients already `met_or_exceeded` or `reference_disabled`.
 * - Always caps suggested serving for ONE meal at `Math.min(perDoseServings, remainingServings)`!
 */
export function generateLynaMicronutrientRecommendations(params: {
  selectedSelection: 'ALL_TRACKED' | MicronutrientId | null;
  trackedNutrientIds: MicronutrientId[];
  deficits: Partial<Record<MicronutrientId, MicronutrientDeficitInput>>;
  profile: UserProfile;
  preferences: UserFoodPreferences;
  usedTodayByProductId: Partial<Record<LynaProductId, number>>;
  usedInMealByProductId?: Partial<Record<LynaProductId, number>>;
}): LynaMicronutrientRecommendation[] {
  const {
    selectedSelection,
    trackedNutrientIds,
    deficits,
    profile,
    preferences,
    usedTodayByProductId,
    usedInMealByProductId = {},
  } = params;

  if (!selectedSelection) return [];

  const candidateIds: MicronutrientId[] =
    selectedSelection === 'ALL_TRACKED'
      ? trackedNutrientIds.filter((id) => id !== 'sodium')
      : selectedSelection === 'sodium'
      ? []
      : [selectedSelection];

  if (candidateIds.length === 0) return [];

  // Strictly keep ONLY nutrients that are genuinely `below_target` with full data & enabled references
  const evaluatedMap = new Map<MicronutrientId, MicronutrientDeficitEvaluation>();
  const belowTargetIds: MicronutrientId[] = [];
  for (const nid of candidateIds) {
    const raw = deficits[nid];
    if (!raw) continue;
    const ev = evaluateMicronutrientDeficitStatus(raw);
    evaluatedMap.set(nid, ev);
    if (ev.state === 'below_target' && ev.deficitAmount !== null && ev.deficitAmount > 0) {
      belowTargetIds.push(nid);
    }
  }

  if (belowTargetIds.length === 0) return [];

  const visibleProducts = getVisibleLynaProducts(preferences);
  const results: LynaMicronutrientRecommendation[] = [];

  for (const product of visibleProducts) {
    const suitability = evaluateLynaProductSuitability(product, profile, preferences);
    if (suitability.blockedByVerifiedAllergy || suitability.isExcluded) continue;

    const usedToday = usedTodayByProductId[product.id] ?? 0;
    const allowance = resolveDailyLynaAllowance(
      product, profile.age, usedToday, usedInMealByProductId[product.id] ?? 0
    );
    if (allowance.isDailyMaxReached || allowance.isMealMaxReached) continue;

    // Collect genuinely deficient target nutrients that this product contains verified amounts of
    const matchedIds = belowTargetIds.filter((id) => hasVerifiedLynaMicronutrient(product, id));
    if (matchedIds.length === 0) continue;

    // Pick primary nutrient to size the single-meal serving against
    let primaryId = matchedIds[0];
    let primaryDeficit = evaluatedMap.get(primaryId)?.deficitAmount ?? 0;
    if (selectedSelection === 'ALL_TRACKED') {
      let bestScore = -1;
      for (const nid of matchedIds) {
        const ev = evaluatedMap.get(nid);
        if (!ev || ev.deficitAmount === null || !ev.targetValue || ev.targetValue <= 0) continue;
        const gapRatio = ev.deficitAmount / ev.targetValue;
        const priorityBoost = MICRONUTRIENT_DEFINITION_MAP[nid].priority === 'primary' ? 0.15 : 0;
        const score = gapRatio + priorityBoost;
        if (score > bestScore) {
          bestScore = score;
          primaryId = nid;
          primaryDeficit = ev.deficitAmount;
        }
      }
    }

    // Strict per-meal cap: NEVER exceed perDoseServings OR remainingServings in the day!
    const maxAllowedForSingleMeal = Math.min(
      allowance.remainingInMealServings,
      allowance.remainingServings
    );
    const candidateSteps: number[] = [];
    for (
      let s = product.minServings;
      s <= maxAllowedForSingleMeal + 0.001;
      s = r2(s + product.servingStep)
    ) {
      candidateSteps.push(s);
    }
    if (candidateSteps.length === 0) continue;

    let bestServing = candidateSteps[candidateSteps.length - 1];
    if (primaryDeficit > 0) {
      let bestErr = Number.POSITIVE_INFINITY;
      for (const cand of candidateSteps) {
        const calcCand = calculateLynaProductForServings(product, cand);
        const amt = calcCand.micronutrientsSnapshot[primaryId]?.amount ?? 0;
        if (amt <= 0) continue;
        const diff = amt - primaryDeficit;
        // Slight penalty for big overshoot (> 25%)
        const overshootPenalty = diff > primaryDeficit * 0.25 ? diff * 0.6 : 0;
        const err = Math.abs(diff) + overshootPenalty;
        if (err < bestErr) {
          bestErr = err;
          bestServing = cand;
        }
      }
    }

    const finalCalc = calculateLynaProductForServings(product, bestServing);
    const primaryDef = MICRONUTRIENT_DEFINITION_MAP[primaryId];
    const providedAmount = finalCalc.micronutrientsSnapshot[primaryId]?.amount ?? 0;

    const matchedNutrients = matchedIds
      .map((nid) => {
        const entry = finalCalc.micronutrientsSnapshot[nid];
        if (!entry || entry.amount === null || entry.amount <= 0) return null;
        return {
          nutrientId: nid,
          shortLabel: MICRONUTRIENT_DEFINITION_MAP[nid].shortLabel,
          amount: entry.amount,
          unit: entry.unit,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    const fmtNum = (n: number) =>
      n >= 100
        ? Math.round(n).toLocaleString('vi-VN')
        : (Math.round(n * 10) / 10).toLocaleString('vi-VN');

    const reason = `Còn thiếu ${fmtNum(primaryDeficit)} ${primaryDef.unit} ${primaryDef.labelVi} · Đề xuất ${finalCalc.servingDisplayLabel} bổ sung ${fmtNum(providedAmount)} ${primaryDef.unit} ${primaryDef.shortLabel}`;

    results.push({
      product,
      suggestedServings: bestServing,
      servingDisplayLabel: finalCalc.servingDisplayLabel,
      primaryNutrientId: primaryId,
      primaryNutrientLabel: primaryDef.labelVi,
      primaryNutrientUnit: primaryDef.unit,
      deficitAmount: primaryDeficit,
      providedAmount,
      matchedNutrients,
      reason,
      allowance,
    });
  }

  return results;
}

export interface LynaAgeLimitExceedance {
  product: LynaProduct;
  combinedServings: number;
  diaryServings: number;
  unlinkedPlannedServings: number;
  maxDailyServings: number;
  eligibleByAge: boolean;
  message: string;
}

/**
 * Non-destructively detects any Lyna products already logged in Diary or planned in MealPlan
 * that exceed the current profile's age-based daily limit (e.g. when user switches profile age
 * from 18 down to 17 or < 12). Never deletes or mutates stored history.
 */
export function detectLynaAgeLimitExceedances(params: {
  age: number;
  diary?: DailyDiary | null;
  mealPlanDay?: MealPlanDay | null;
}): LynaAgeLimitExceedance[] {
  const { age, diary, mealPlanDay } = params;
  const date = diary?.date ?? mealPlanDay?.date ?? '';
  if (!date) return [];
  const exceedances: LynaAgeLimitExceedance[] = [];

  for (const product of LYNA_PRODUCTS) {
    const usage = countCombinedDailyLynaServings({
      date,
      productId: product.id,
      diary,
      mealPlanDay,
    });
    if (usage.totalServings <= 0) continue;

    const rule = getAgeBasedLynaDoseRule(product, age);
    if (!rule.eligibleByAge) {
      exceedances.push({
        product,
        combinedServings: usage.totalServings,
        diaryServings: usage.diaryLoggedServings,
        unlinkedPlannedServings: usage.unlinkedPlannedServings,
        maxDailyServings: 0,
        eligibleByAge: false,
        message: `${product.name}: dữ liệu hiện có ${usage.totalServings.toLocaleString('vi-VN')} ${product.servingUnitShort}, không phù hợp độ tuổi hồ sơ hiện tại (${age} tuổi). Lịch sử vẫn được giữ nguyên — vui lòng rà soát hoặc điều chỉnh thủ công nếu cần.`,
      });
    } else if (usage.totalServings > rule.maxDailyServings + 0.001) {
      exceedances.push({
        product,
        combinedServings: usage.totalServings,
        diaryServings: usage.diaryLoggedServings,
        unlinkedPlannedServings: usage.unlinkedPlannedServings,
        maxDailyServings: rule.maxDailyServings,
        eligibleByAge: true,
        message: `${product.name}: dữ liệu hiện có ${usage.totalServings.toLocaleString('vi-VN')}/${rule.maxDailyServings.toLocaleString('vi-VN')} ${product.servingUnitShort}/ngày, vượt giới hạn cho hồ sơ ${age} tuổi (tối đa ${rule.maxDailyServings.toLocaleString('vi-VN')} ${product.servingUnitShort}/ngày). Lịch sử vẫn được bảo toàn — vui lòng rà soát hoặc điều chỉnh nếu cần.`,
      });
    }
  }

  return exceedances;
}

const LYNA_PRODUCT_SEARCH_ALIASES: Record<LynaProductId, readonly string[]> = {
  'lyna-ultra-colostrum': [
    'Ultra Colostrum',
    'Sữa non Ultra Colostrum',
    'Sua non',
    'Lyna Ultra Colostrum',
    'Dr. Nurtures',
    'Colostrum',
    'lyna-ultra-colostrum',
  ],
  'lyna-nordic-seal-omega3-s2': [
    'S2',
    'Omega 3 S2',
    'Omega-3 S2',
    'Norsel S2',
    'Norsel Omega 3 S2',
    'Nordic Seal S2',
    'Lyna S2',
    'Lyna Omega-3 S2',
    'lyna-nordic-seal-omega3-s2',
  ],
  'lyna-nordic-seal-omega3-s3': [
    'S3',
    'Omega 3 S3',
    'Omega-3 S3',
    'Norsel S3',
    'Norsel Omega 3 S3',
    'Nordic Seal S3',
    'Lyna S3',
    'Lyna Omega-3 S3',
    'lyna-nordic-seal-omega3-s3',
  ],
};

/**
 * Builds a read-only `Food` view model for a verified Lyna product so Tra cứu thực phẩm
 * and unified search share the exact same `searchFoods()` engine without mutating `FOOD_DATABASE_V2`.
 *
 * Basis displayed in Explorer:
 * - Ultra Colostrum: 1 muỗng (10 g bột), scaled linearly from official 16 g label basis.
 * - Nordic Seal Omega-3 S2 & S3: 2 viên (1 khẩu phần nhãn chính thức); undeclared energy/macros remain null.
 */
export function lynaProductToSearchFood(product: LynaProduct): Food {
  const displayServings = product.id === 'lyna-ultra-colostrum' ? 1 : product.defaultServings;
  const calc = calculateLynaProductForServings(product, displayServings);
  const perServingLabel =
    product.id === 'lyna-ultra-colostrum'
      ? `1 muỗng (${product.gramsPerServingUnit ?? 10} g bột)`
      : `${displayServings} ${product.servingUnitShort} (khẩu phần nhãn)`;

  const customMicros: Partial<Record<MicronutrientId, number | null>> = {};
  for (const [k, v] of Object.entries(calc.micronutrientsSnapshot)) {
    if (v && typeof v.amount === 'number' && Number.isFinite(v.amount)) {
      customMicros[k as MicronutrientId] = v.amount;
    }
  }

  return {
    id: product.id,
    name: product.name,
    englishName: product.shortName,
    aliases: [
      ...(LYNA_PRODUCT_SEARCH_ALIASES[product.id] ?? []),
      product.productLine,
      product.brand,
      product.id,
    ],
    category: 'packaged_foods',
    preparationState: 'ready',
    servingOnly: true,
    nutrientsPer100g: {
      energyKcal: calc.nutrients.energyKcal,
      proteinG: calc.nutrients.proteinG,
      carbohydrateG: calc.nutrients.carbohydrateG,
      fatG: calc.nutrients.fatG,
      fiberG: calc.nutrients.fiberG,
      totalSugarG: calc.nutrients.totalSugarG,
      sodiumMg: calc.nutrients.sodiumMg,
    },
    portions: [
      {
        id: `lyna-serving-${product.id}`,
        label: perServingLabel,
        quantity: displayServings,
        weightG: calc.internalWeightG,
        source: `Nhãn sản phẩm ${product.brand}`,
        isEstimated: false,
      },
    ],
    source: `Sản phẩm chính thức Lyna · ${product.brand}`,
    dataVersion: product.dataVersion,
    verificationStatus: 'official',
    limitNote: product.dailyRecommendedText,
    isCustom: false,
    customMicronutrientsPer100g:
      Object.keys(customMicros).length > 0 ? customMicros : undefined,
    customWaterGPer100g: null,
  };
}

/**
 * Searches Lyna products using the exact same word-boundary & Vietnamese diacritic
 * `searchFoods()` engine used by Food Nutrition Explorer and Food Diary.
 */
export function searchLynaProducts(
  products: readonly LynaProduct[],
  query: string
): LynaProduct[] {
  if (!query.trim() || products.length === 0) return [];
  const productById = new Map(products.map((p) => [p.id, p]));
  const searchableFoods = products.map(lynaProductToSearchFood);
  const hits = searchFoods(searchableFoods, { query });
  return hits
    .map((f) => productById.get(f.id as LynaProductId))
    .filter((p): p is LynaProduct => Boolean(p));
}
