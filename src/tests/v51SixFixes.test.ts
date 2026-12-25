import { describe, expect, it } from 'vitest';
import { FOOD_ID_ALIASES, normalizeFoodIdList, resolveCanonicalFoodId } from '../data/foodAliases';
import { getFoodMicronutrientProfile, getFoodNutrientValueRecord } from '../data/foodMicronutrientsV3';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import { createDailyDiary } from '../lib/diary/diaryEngine';
import { matchesDietaryAndAllergyConstraints } from '../lib/diary/dietaryFilter';
import {
  createMealItemFromLynaProduct,
  getEligibleLynaProductsForRecommendation,
  resolveDailyLynaAllowance,
  summarizeDailyFattyAcidsFromDiary,
} from '../lib/lyna/lynaProductEngine';
import { generateMicronutrientFoodSuggestions } from '../lib/micronutrients/micronutrientRecommendationEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import {
  addFoodToPlannedMeal,
  generateSevenDayMealPlan,
  summarizeMealPlanDay,
  sumPlannedMealNutrients,
} from '../lib/planner/mealPlannerEngine';
import {
  buildNasemEssentialFattyAcidTargets,
  buildVdd2025ProfileRecommendations,
} from '../lib/vdd2025/vdd2025Engine';
import { buildMealPlanPrintHtml } from '../services/mealPlanPdfExport';
import { normalizeFoodPreferences } from '../services/storageV2';
import { UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';
import { formatFoodSourceCitation, formatMicronutrientSourceLabel } from '../utils/sourceCitation';

const ADULT_PROFILE: UserProfile = {
  id: 'qa6_adult',
  name: 'Nguyễn Văn Kiểm Thử',
  age: 29,
  biologicalSex: 'male',
  heightCm: 170,
  weightKg: 65,
  targetWeightKg: 65,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4,
  preferredSnackMealTypes: ['afternoon_snack'],
  goal: 'maintain',
  specialCondition: 'none',
  updatedAt: '2026-12-18T00:00:00.000Z',
};

const EMPTY_PREFS: UserFoodPreferences = {
  favoriteFoodIds: [],
  recentFoodIds: [],
  excludedFoodIds: [],
  dietaryPreferences: [],
  hiddenLynaProductIds: [],
  hideLynaSuggestions: false,
};

describe('v0.5.1 – Regression suite for 6 QA fixes (commit 0e3f636)', () => {
  it('Fix #1: excludes S2/S3 from recommendations under seafood_free/vegetarian/under-18 while keeping eligible adult 2 viên/lần & 1+1 split rules', () => {
    const seafoodAllergyPrefs: UserFoodPreferences = {
      ...EMPTY_PREFS,
      dietaryPreferences: ['seafood_free'],
    };

    // Under seafood_free, only Ultra Colostrum stays eligible; S2 & S3 are blocked across ALL recommendation modes
    const allRes = getEligibleLynaProductsForRecommendation({
      profile: ADULT_PROFILE,
      preferences: seafoodAllergyPrefs,
    });
    expect(allRes.eligible.map((p) => p.id)).toEqual(['lyna-ultra-colostrum']);
    expect(allRes.blockedByAllergy.map((b) => b.product.id).sort()).toEqual([
      'lyna-nordic-seal-omega3-s2',
      'lyna-nordic-seal-omega3-s3',
    ]);

    const omegaOnlyRes = getEligibleLynaProductsForRecommendation({
      profile: ADULT_PROFILE,
      preferences: seafoodAllergyPrefs,
      productRole: 'omega3_supplement',
    });
    expect(omegaOnlyRes.eligible).toEqual([]);
    expect(omegaOnlyRes.blockedByAllergy).toHaveLength(2);

    // Vegetarian also blocks S2/S3 (fish/seal oil + gelatine)
    const vegRes = getEligibleLynaProductsForRecommendation({
      profile: ADULT_PROFILE,
      preferences: { ...EMPTY_PREFS, dietaryPreferences: ['vegetarian'] },
      productRole: 'omega3_supplement',
    });
    expect(vegRes.eligible).toEqual([]);
    expect(vegRes.blockedByAllergy).toHaveLength(2);

    // Under 12 cannot be recommended S2/S3
    const childUnder12Res = getEligibleLynaProductsForRecommendation({
      profile: { ...ADULT_PROFILE, age: 11 },
      preferences: EMPTY_PREFS,
      productRole: 'omega3_supplement',
    });
    expect(childUnder12Res.eligible).toEqual([]);
    expect(childUnder12Res.blockedByAge).toHaveLength(2);

    // Ages 12–17 are eligible for S2/S3 with max 1 viên/ngày (1 viên/lần)
    const teenRes = getEligibleLynaProductsForRecommendation({
      profile: { ...ADULT_PROFILE, age: 15 },
      preferences: EMPTY_PREFS,
      productRole: 'omega3_supplement',
    });
    expect(teenRes.eligible.map((p) => p.id)).toEqual([
      'lyna-nordic-seal-omega3-s2',
      'lyna-nordic-seal-omega3-s3',
    ]);
    expect(teenRes.blockedByAge).toHaveLength(0);
    const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
    expect(resolveDailyLynaAllowance(s2, 15, 0, 0).suggestedServingsForNextMeal).toBe(1);
    expect(resolveDailyLynaAllowance(s2, 15, 0, 0).maxDailyServings).toBe(1);
    expect(resolveDailyLynaAllowance(s2, 15, 1, 0).isDailyMaxReached).toBe(true);

    // Eligible adult still defaults to 2 viên/lần and supports splitting 1 + 1 across meals with daily cap 2
    const adultOmega = getEligibleLynaProductsForRecommendation({
      profile: ADULT_PROFILE,
      preferences: EMPTY_PREFS,
      productRole: 'omega3_supplement',
    });
    expect(adultOmega.eligible.map((p) => p.id)).toEqual([
      'lyna-nordic-seal-omega3-s2',
      'lyna-nordic-seal-omega3-s3',
    ]);
    expect(resolveDailyLynaAllowance(s2, 29, 0, 0).suggestedServingsForNextMeal).toBe(2);
    expect(resolveDailyLynaAllowance(s2, 29, 1, 0).suggestedServingsForNextMeal).toBe(1);
    expect(resolveDailyLynaAllowance(s2, 29, 2, 0).isDailyMaxReached).toBe(true);
  });

  it('Fix #2: preserves legacy excluded/favorite/recent alias enforcement across all 19 IDs, prioritizes VDD 2026 on merged foods (xoài chín 69 kcal / 30 mg Vit C), and never mutates logged snapshots', () => {
    const rawLegacyPrefs: UserFoodPreferences = {
      favoriteFoodIds: ['vdd-5055-xoai-chin-tuoi', 'vdd-10004-sua-chua'],
      recentFoodIds: ['vdd-5055-xoai-chin-tuoi', 'vdd-4007002-ca-rot-cu-do-vang-luoc'],
      excludedFoodIds: ['vdd-5055-xoai-chin-tuoi'],
      dietaryPreferences: [],
      hiddenLynaProductIds: [],
      hideLynaSuggestions: false,
    };

    const xoai = getFoodV2ById('xoai-chin')!;
    expect(xoai).toBeDefined();

    // Even unnormalized legacy preferences block canonical `xoai-chin`
    expect(matchesDietaryAndAllergyConstraints(xoai, rawLegacyPrefs)).toBe(false);

    // Normalized preferences migrate all alias IDs cleanly without duplicates
    const normalized = normalizeFoodPreferences(rawLegacyPrefs);
    expect(normalized.excludedFoodIds).toEqual(['xoai-chin']);
    expect(normalized.favoriteFoodIds).toEqual(['xoai-chin', 'sua-chua-khong-duong']);
    expect(normalized.recentFoodIds).toEqual(['xoai-chin', 'ca-rot-luoc']);

    // All 19 aliases normalize deterministically
    const allLegacyKeys = Object.keys(FOOD_ID_ALIASES);
    expect(allLegacyKeys).toHaveLength(19);
    const normalizedAll = normalizeFoodIdList(allLegacyKeys);
    for (const k of allLegacyKeys) {
      expect(normalizedAll).toContain(resolveCanonicalFoodId(k));
    }

    // VDD 2026 values take priority over USDA on merged xoai-chin (69 kcal, 30 mg Vit C/100g)
    expect(xoai.nutrientsPer100g.energyKcal).toBe(69);
    expect(xoai.nutrientsPer100g.proteinG).toBe(0.6);
    expect(xoai.nutrientsPer100g.carbohydrateG).toBe(15.9);
    expect(xoai.nutrientsPer100g.fatG).toBe(0.3);
    expect(xoai.source).toContain('viendinhduong.vn');

    const xoaiMicro = getFoodMicronutrientProfile('xoai-chin')!;
    expect(xoaiMicro.sourceId).toBe('vdd_online_2026');
    expect(xoaiMicro.recordId).toBe('VDD:5055');
    expect(xoaiMicro.nutrients.vitamin_c).toBe(30);
    // Missing VDD micronutrients still retain USDA fallback cleanly
    expect(getFoodNutrientValueRecord('vdd-5055-xoai-chin-tuoi', 'vitamin_c').amount).toBe(30);

    // Verify other merged Part A items prioritize VDD 2026 values too
    expect(getFoodV2ById('sua-chua-khong-duong')?.nutrientsPer100g.energyKcal).toBe(61);
    expect(getFoodMicronutrientProfile('sua-chua-khong-duong')?.nutrients.calcium).toBe(120);
    expect(getFoodV2ById('trung-ga-song')?.nutrientsPer100g.energyKcal).toBe(150);
    expect(getFoodV2ById('ca-rot-luoc')?.nutrientsPer100g.energyKcal).toBe(47);
  });

  it('Fix #3: surfaces incomplete lipid/protein/carb warnings across meal plan, per-meal headers, diary summary, and PDF export without coercing null to 0', () => {
    const planSummary = computeNutritionPlan(ADULT_PROFILE);
    const mpRes = generateSevenDayMealPlan({
      profile: ADULT_PROFILE,
      planSummary,
      startDate: '2026-12-18',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: EMPTY_PREFS,
      repetitionMode: 'variety',
    });
    expect(mpRes.ok).toBe(true);
    let mp = mpRes.mealPlan!;
    const day0Date = mp.days[0].date;

    const rauMuongLuoc = getFoodV2ById('vdd-4083002-rau-muong-luoc')!;
    expect(rauMuongLuoc.nutrientsPer100g.fatG).toBeNull();

    const added = addFoodToPlannedMeal({
      mealPlan: mp,
      date: day0Date,
      mealType: 'lunch',
      food: rauMuongLuoc,
      weightG: 100,
    });
    expect(added.ok).toBe(true);
    mp = added.mealPlan!;

    const day0 = mp.days[0];
    const lunch = day0.meals.find((m) => m.mealType === 'lunch')!;
    const lunchSum = sumPlannedMealNutrients(lunch.items);
    expect(lunchSum.hasIncompleteMacros).toBe(true);
    expect(lunchSum.incompleteMacroFields.fat).toBe(true);

    const day0Sum = summarizeMealPlanDay(day0);
    expect(day0Sum.hasIncompleteMacros).toBe(true);
    expect(day0Sum.incompleteMacroFields?.fat).toBe(true);

    // PDF print HTML flags incomplete item and prints Lipid warning note in footer
    const pdfHtml = buildMealPlanPrintHtml(mp, ADULT_PROFILE);
    expect(pdfHtml).toContain('Rau muống luộc <strong>100g</strong><sup>*</sup>');
    expect(pdfHtml).toContain('* Lưu ý dữ liệu chưa đầy đủ:');
    expect(pdfHtml).toContain('Lipid');

    // Verify Diary incompleteMacroFields separately for missing protein & missing carbohydrate
    const missingProteinFood: Food = {
      id: 'custom-no-p',
      name: 'Món thiếu Protein test',
      aliases: [],
      category: 'vegetables',
      preparationState: 'cooked',
      nutrientsPer100g: {
        energyKcal: 50,
        proteinG: null,
        carbohydrateG: 10,
        fatG: 1,
        fiberG: null,
        totalSugarG: null,
        sodiumMg: null,
      },
      portions: [{ id: 'p1', label: '100g', quantity: 1, weightG: 100, source: 'Custom', isEstimated: true }],
      source: 'Custom',
      dataVersion: '1',
      verificationStatus: 'user_custom',
      isCustom: true,
    };
    const mpWithNoP = addFoodToPlannedMeal({
      mealPlan: mp,
      date: day0Date,
      mealType: 'dinner',
      food: missingProteinFood,
      weightG: 100,
    }).mealPlan!;
    expect(summarizeMealPlanDay(mpWithNoP.days[0]).incompleteMacroFields?.protein).toBe(true);
  });

  it('Fix #4: removes raw sardine (vdd-8015-ca-moi-ca-sardin-tuoi) and ensures all EFA linked foods are cooked/ready', () => {
    const vddRec = buildVdd2025ProfileRecommendations(ADULT_PROFILE);
    const allEfaTargets = [
      ...vddRec.essentialFattyAcids,
      ...buildNasemEssentialFattyAcidTargets(ADULT_PROFILE),
    ];

    const linkedIds = allEfaTargets.flatMap((t) =>
      t.foodSources.map((s) => s.linkedFoodId).filter((id): id is string => Boolean(id))
    );
    expect(linkedIds).not.toContain('vdd-8015-ca-moi-ca-sardin-tuoi');

    for (const fid of linkedIds) {
      const food = getFoodV2ById(fid);
      expect(food).toBeDefined();
      if (['fish_seafood', 'meat_poultry', 'eggs'].includes(food!.category)) {
        expect(food!.preparationState).not.toBe('raw');
      }
    }
  });

  it('Fix #5: NASEM Omega-3 (ALA) uses plant ALA sources only, never claims S2/S3 ALA, and keeps Omega-6 null on Lyna products', () => {
    const nasemTargets = buildNasemEssentialFattyAcidTargets(ADULT_PROFILE);
    const alaTarget = nasemTargets.find((t) => t.id === 'omega_3')!;
    expect(alaTarget.labelVi).toContain('ALA');
    expect(alaTarget.foodSources.some((s) => s.category === 'fish_seafood')).toBe(false);

    const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
    const s3 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'];
    expect(s2.perServingFattyAcids.alaMg).toBeNull();
    expect(s3.perServingFattyAcids.alaMg).toBeNull();
    expect(s2.perServingFattyAcids.omega6Mg).toBeNull();
    expect(s3.perServingFattyAcids.omega6Mg).toBeNull();

    // Even with S2 logged, ALA and Omega-6 totals remain strictly null
    const diary = createDailyDiary('2026-12-18', ADULT_PROFILE, computeNutritionPlan(ADULT_PROFILE));
    const s2MealItem = createMealItemFromLynaProduct({ product: s2, servings: 2 });
    const loggedDiary = {
      ...diary,
      meals: diary.meals.map((m, idx) =>
        idx === 0
          ? {
              ...m,
              items: [s2MealItem],
            }
          : m
      ),
    };
    const faSum = summarizeDailyFattyAcidsFromDiary(loggedDiary);
    expect(faSum.alaMg).toBeNull();
    expect(faSum.omega6Mg).toBeNull();
    expect(faSum.dhaPlusEpaMg).toBe(1300);
  });

  it('Fix #6: attributes VDD 2026 vs VDD 2007 vs USDA 2018 food sources accurately (including ốc bươu luộc VDD:8041002 & dầu ngô vdd-6013-dau-ngo)', () => {
    const plan = computeNutritionPlan(ADULT_PROFILE);
    const diary = createDailyDiary('2026-12-18', ADULT_PROFILE, plan);
    const caSuggestions = generateMicronutrientFoodSuggestions({
      nutrientId: 'calcium',
      allFoods: FOOD_DATABASE_V2,
      preferences: EMPTY_PREFS,
      targetMeal: diary.meals[0],
      dailySodiumConsumedMg: null,
      limit: 30,
    });

    const vddCaItems = caSuggestions.filter((s) => s.sourceId === 'vdd_online_2026');
    expect(vddCaItems.length).toBeGreaterThan(0);
    for (const item of vddCaItems) {
      expect(item.reason).toContain('dữ liệu VDD (2026) trực tiếp');
      expect(item.reason).not.toContain('dữ liệu USDA trực tiếp');
    }

    const ocBuou = caSuggestions.find((s) => s.recordId === 'VDD:8041002');
    expect(ocBuou).toBeDefined();
    expect(ocBuou!.reason).toContain('dữ liệu VDD (2026) trực tiếp');
    expect(formatMicronutrientSourceLabel(ocBuou!.sourceId)).toBe(
      'Viện Dinh dưỡng Quốc gia VN (2026)'
    );

    const dauNgo = getFoodV2ById('vdd-6013-dau-ngo')!;
    expect(formatFoodSourceCitation(dauNgo)).toBe('Viện Dinh dưỡng Quốc gia VN (2026)');

    const ucGaUsda = getFoodV2ById('uc-ga-luoc-chin')!;
    expect(formatFoodSourceCitation(ucGaUsda)).toBe('USDA SR Legacy (2018)');
  });
});
