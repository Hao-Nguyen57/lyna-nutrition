import {
  getLynaProductById,
  LYNA_PRODUCTS,
} from '../../data/lynaProducts';
import {
  MICRONUTRIENT_DEFINITION_MAP,
  MICRONUTRIENT_DEFINITIONS,
} from '../../data/micronutrientDefinitions';
import { DailyDiary, EntryMethod, MealItem, UserFoodPreferences } from '../../types/diary';
import { NutrientValues } from '../../types/food';
import {
  DailyFattyAcidsSummary,
  FattyAcidsSnapshot,
  LynaAgeDoseRule,
  LynaDailyAllowance,
  LynaMicronutrientRecommendation,
  LynaProduct,
  LynaProductId,
  LynaProductItemSnapshot,
  LynaProductSuitability,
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
 * Resolves exact powder weight (g) from scoop count for Ultra Colostrum:
 * - 1 muỗng = 10 g bột
 * - 1,5 muỗng = 16 g bột (exact 1 label serving)
 * - 3 muỗng = 32 g bột (exact 2 label servings)
 */
export function resolveLynaPowderGrams(product: LynaProduct, servings: number): number | null {
  if (product.gramsPerServingUnit === null) return null;
  const safe = Math.max(product.minServings, r2(servings));
  if (product.id === 'lyna-ultra-colostrum') {
    if (Math.abs(safe - 1.5) < 0.01) return 16;
    if (Math.abs(safe - 3) < 0.01) return 32;
    if (Math.abs(safe - 2.5) < 0.01) return 26;
    return r1(safe * 10);
  }
  return r1(safe * product.gramsPerServingUnit);
}

/**
 * Age-based standard dose & daily maximum rules:
 * - Ultra Colostrum:
 *   - 3–12 tuổi: 1 muỗng (10 g)/lần, tối đa 2 muỗng/ngày
 *   - > 12 tuổi: 1,5 muỗng (16 g)/lần, tối đa 3 muỗng/ngày
 *   - < 3 tuổi: không đề xuất
 * - Omega-3 S2 & S3:
 *   - ≥ 18 tuổi: chuẩn 2 viên/ngày, tách 1 viên/lần × tối đa 2 lần/ngày
 *   - < 18 tuổi: không đề xuất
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
        doseDescription: 'Trẻ 3–12 tuổi: 1 muỗng (10 g)/lần · tối đa 2 muỗng/ngày',
      };
    }
    return {
      eligibleByAge: true,
      perDoseServings: 1.5,
      maxDailyServings: 3,
      maxSuggestCount: 2,
      doseDescription: 'Trên 12 tuổi: 1,5 muỗng (16 g)/lần · tối đa 3 muỗng/ngày',
    };
  }

  // Omega-3 S2 & S3
  if (safeAge < 18) {
    return {
      eligibleByAge: false,
      perDoseServings: 0,
      maxDailyServings: 0,
      maxSuggestCount: 0,
      doseDescription: 'Dưới 18 tuổi — nhãn dành cho người trưởng thành từ 18 tuổi trở lên.',
    };
  }
  return {
    eligibleByAge: true,
    perDoseServings: 1,
    maxDailyServings: 2,
    maxSuggestCount: 2,
    doseDescription: 'Chuẩn 2 viên/ngày · tách 1 viên/lần × tối đa 2 bữa/ngày',
  };
}

/**
 * Computes remaining daily allowance and next-meal suggested dose for a product on a given day.
 * When `usedTodayServings >= maxDailyServings`, `isDailyMaxReached = true` so subsequent meals
 * in that day will NOT keep suggesting the product.
 */
export function resolveDailyLynaAllowance(
  product: LynaProduct,
  age: number,
  usedTodayServings: number
): LynaDailyAllowance {
  const rule = getAgeBasedLynaDoseRule(product, age);
  const safeUsed = Number.isFinite(usedTodayServings) && usedTodayServings > 0 ? r2(usedTodayServings) : 0;
  if (!rule.eligibleByAge) {
    return {
      ...rule,
      usedTodayServings: safeUsed,
      remainingServings: 0,
      suggestedServingsForNextMeal: 0,
      isDailyMaxReached: true,
    };
  }
  const remaining = Math.max(0, r2(rule.maxDailyServings - safeUsed));
  const isDailyMaxReached = remaining < product.minServings - 0.001;
  const suggested = isDailyMaxReached
    ? 0
    : r2(Math.min(rule.perDoseServings, remaining));

  return {
    ...rule,
    usedTodayServings: safeUsed,
    remainingServings: remaining,
    suggestedServingsForNextMeal: suggested,
    isDailyMaxReached,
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
  const lynaSnapshot = buildLynaProductItemSnapshot(
    product,
    calc,
    item.lynaProductSnapshot?.mixingWaterMl ?? null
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
    if (meal.status === 'SKIPPED') continue;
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

  for (const entry of entries) {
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
      hasAny = true;
    }
    if (fa.totalOmega3Mg !== null && Number.isFinite(fa.totalOmega3Mg)) {
      omega3Sum += fa.totalOmega3Mg;
      omega3Covered++;
      hasAny = true;
    }
    if (fa.alaMg !== null && Number.isFinite(fa.alaMg)) {
      alaSum += fa.alaMg;
      alaCovered++;
      hasAny = true;
    }
    if (fa.omega6Mg !== null && Number.isFinite(fa.omega6Mg)) {
      omega6Sum += fa.omega6Mg;
      omega6Covered++;
      hasAny = true;
    }

    if (hasAny) {
      contributors.push({
        itemId: entry.id,
        name: entry.name,
        mealLabel: entry.mealLabel,
        servingLabel: entry.servingLabel,
        dhaMg: fa.dhaMg,
        epaMg: fa.epaMg,
        dhaPlusEpaMg: fa.dhaPlusEpaMg,
        totalOmega3Mg: fa.totalOmega3Mg,
      });
    }
  }

  const totalItemsCount = entries.length;
  const hasMissingRegularFoodData =
    totalItemsCount > 0 &&
    (dhaPlusEpaCovered < totalItemsCount ||
      omega3Covered < totalItemsCount ||
      omega6Covered < totalItemsCount);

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
    mealLabel: string;
    servingLabel: string;
    fattyAcids?: FattyAcidsSnapshot | null;
  }> = [];
  for (const meal of diary.meals) {
    for (const item of meal.items) {
      entries.push({
        id: item.id,
        name: item.foodNameSnapshot,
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
  unit: string;
}

/**
 * Recommends matching Lyna products and optimal serving sizes for deficient / selected micronutrients.
 * Example: if daily diet is still short by 600 mg Calcium, recommends Ultra Colostrum at 1 muỗng (10 g bột = 625 mg Ca),
 * strictly bounded by age-based remaining daily allowance and verified allergy filters!
 */
export function generateLynaMicronutrientRecommendations(params: {
  selectedSelection: 'ALL_TRACKED' | MicronutrientId | null;
  trackedNutrientIds: MicronutrientId[];
  deficits: Partial<Record<MicronutrientId, MicronutrientDeficitInput>>;
  profile: UserProfile;
  preferences: UserFoodPreferences;
  usedTodayByProductId: Partial<Record<LynaProductId, number>>;
}): LynaMicronutrientRecommendation[] {
  const {
    selectedSelection,
    trackedNutrientIds,
    deficits,
    profile,
    preferences,
    usedTodayByProductId,
  } = params;

  if (!selectedSelection) return [];

  const targetIds: MicronutrientId[] =
    selectedSelection === 'ALL_TRACKED'
      ? trackedNutrientIds.filter((id) => id !== 'sodium')
      : selectedSelection === 'sodium'
      ? []
      : [selectedSelection];

  if (targetIds.length === 0) return [];

  const visibleProducts = getVisibleLynaProducts(preferences);
  const results: LynaMicronutrientRecommendation[] = [];

  for (const product of visibleProducts) {
    const suitability = evaluateLynaProductSuitability(product, profile, preferences);
    if (suitability.blockedByVerifiedAllergy || suitability.isExcluded) continue;

    const usedToday = usedTodayByProductId[product.id] ?? 0;
    const allowance = resolveDailyLynaAllowance(product, profile.age, usedToday);
    if (allowance.isDailyMaxReached || allowance.remainingServings <= 0) continue;

    // Collect target nutrients that this product actually contains verified amounts of
    const matchedIds = targetIds.filter((nid) => {
      const f = product.perServingMicronutrients[nid];
      return Boolean(f && Number.isFinite(f.amountPerServing) && f.amountPerServing > 0);
    });
    if (matchedIds.length === 0) continue;

    // Determine primary nutrient to size the serving against
    let primaryId = matchedIds[0];
    let primaryDeficit: number | null = null;
    if (selectedSelection !== 'ALL_TRACKED') {
      primaryId = selectedSelection;
      const d = deficits[primaryId];
      if (d && d.targetValue !== null && d.targetValue > 0) {
        const gap = d.targetValue - (d.totalKnown ?? 0);
        primaryDeficit = gap > 0 ? r2(gap) : 0;
      }
    } else {
      // Rank by highest remaining deficit ratio (prioritizing genuinely deficient nutrients!)
      let bestScore = -1;
      for (const nid of matchedIds) {
        const d = deficits[nid];
        if (!d || d.targetValue === null || d.targetValue <= 0) continue;
        const gap = d.targetValue - (d.totalKnown ?? 0);
        if (gap <= 0) continue;
        const gapRatio = gap / d.targetValue;
        // Slight boost for primary minerals/vitamins like Calcium, Vit D, Iron, Magnesium
        const priorityBoost = MICRONUTRIENT_DEFINITION_MAP[nid].priority === 'primary' ? 0.15 : 0;
        const score = gapRatio + priorityBoost;
        if (score > bestScore) {
          bestScore = score;
          primaryId = nid;
          primaryDeficit = r2(gap);
        }
      }
      // If in ALL_TRACKED mode and NONE of the matched nutrients have a deficit (all met), skip suggesting
      if (bestScore < 0) continue;
    }

    // Choose optimal serving size within remaining daily allowance
    const candidateSteps: number[] = [];
    for (
      let s = product.minServings;
      s <= allowance.remainingServings + 0.001;
      s = r2(s + product.servingStep)
    ) {
      candidateSteps.push(s);
    }
    if (candidateSteps.length === 0) continue;

    let bestServing = allowance.suggestedServingsForNextMeal;
    if (primaryDeficit !== null && primaryDeficit > 0) {
      let bestErr = Number.POSITIVE_INFINITY;
      for (const cand of candidateSteps) {
        // Keep single recommendation practical (prefer <= perDoseServings unless deficit strongly requires more and remaining allows)
        if (cand > Math.max(allowance.perDoseServings, allowance.remainingServings)) continue;
        const calcCand = calculateLynaProductForServings(product, cand);
        const amt = calcCand.micronutrientsSnapshot[primaryId]?.amount ?? 0;
        if (amt <= 0) continue;
        const diff = amt - primaryDeficit;
        // Slight penalty for big overshoot (> 25%) and slight penalty for exceeding single-dose guidance
        const overshootPenalty = diff > primaryDeficit * 0.25 ? diff * 0.6 : 0;
        const multiDosePenalty = cand > allowance.perDoseServings ? primaryDeficit * 0.25 : 0;
        const err = Math.abs(diff) + overshootPenalty + multiDosePenalty;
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

    const reason =
      primaryDeficit !== null && primaryDeficit > 0
        ? `Còn thiếu ${fmtNum(primaryDeficit)} ${primaryDef.unit} ${primaryDef.labelVi} · Đề xuất ${finalCalc.servingDisplayLabel} bổ sung ${fmtNum(providedAmount)} ${primaryDef.unit} ${primaryDef.shortLabel}`
        : `Bổ sung ${fmtNum(providedAmount)} ${primaryDef.unit} ${primaryDef.labelVi} (${allowance.doseDescription})`;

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
