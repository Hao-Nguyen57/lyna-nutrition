import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import pkg from '../../package.json';
import pkgLock from '../../package-lock.json';
import { APP_VERSION, APP_VERSION_TAG } from '../config/appVersion';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { FoodNutritionDetailPanel } from '../components/explorer/FoodNutritionDetailPanel';
import { LynaProductDetailModal } from '../components/lyna/LynaProductDetailModal';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
} from '../lib/diary/diaryEngine';
import { searchFoods } from '../lib/diary/search';
import {
  buildFoodNutritionDetail,
  filterAndSortExplorerFoods,
  getMissingCoreNutrientLabels,
  hasIncompleteMacros,
  hasMissingCoreNutrients,
  mergeExplorerFoods,
} from '../lib/explorer/foodNutritionExplorer';
import {
  calculateLynaProductForServings,
  countCombinedDailyLynaServings,
  createMealItemFromLynaProduct,
  detectLynaAgeLimitExceedances,
  getAgeBasedLynaDoseRule,
  getEligibleLynaProductsForRecommendation,
  resolveDailyLynaAllowance,
  validateLynaServingLimit,
} from '../lib/lyna/lynaProductEngine';
import { calculateRee, computeNutritionPlan } from '../lib/nutrition';
import { calculateMealDistribution } from '../lib/nutrition/mealDistribution';
import { calculateDailyPortions } from '../lib/nutrition/portion';
import { generateSevenDayMealPlan } from '../lib/planner/mealPlannerEngine';
import { PortionsPage } from '../pages/PortionsPage';
import { buildNutritionSummaryText } from '../services/exportService';
import { buildMealPlanPrintHtml } from '../services/mealPlanPdfExport';
import { buildOverviewPdfModel } from '../services/overviewPdfExport';
import { CustomRecipe, UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';

const BASE_PROFILE: UserProfile = {
  id: 'qa-test-profile',
  name: 'QA Test Profile',
  age: 28,
  biologicalSex: 'male',
  heightCm: 170,
  weightKg: 65,
  targetWeightKg: 65,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  goal: 'maintain',
  weightChangeRateKgPerWeek: null,
  mealsPerDay: 4,
  specialCondition: 'none',
  macroOverride: null,
  mealEnergyPercentages: null,
  updatedAt: '2026-12-24T00:00:00Z',
};

const EMPTY_PREFS: UserFoodPreferences = {
  favoriteFoodIds: [],
  recentFoodIds: [],
  excludedFoodIds: [],
  dietaryPreferences: [],
  hiddenLynaProductIds: [],
  hideLynaSuggestions: false,
};

describe('v0.5.3 – Regression suite for all 8 QA fixes', () => {
  // =========================================================================
  // LỖI 1 — Pediatric REE (< 18y) uses Schofield / FAO/WHO/UNU (2004), never Mifflin–St Jeor or VDD label
  // =========================================================================
  it('Bug #1: calculates pediatric REE with Schofield / FAO/WHO/UNU (2004) across ages 3, 7, 12, 15, 17 (M/F), keeps Mifflin-St Jeor for 18+, and keeps VDD daily energy separate', () => {
    const childCases: Array<{
      age: number;
      sex: 'male' | 'female';
      weightKg: number;
      heightCm: number;
      expectedRee: number;
    }> = [
      { age: 3, sex: 'male', weightKg: 14.5, heightCm: 96, expectedRee: Math.round(22.706 * 14.5 + 504.3) },
      { age: 3, sex: 'female', weightKg: 14.5, heightCm: 96, expectedRee: Math.round(20.315 * 14.5 + 485.9) },
      { age: 7, sex: 'male', weightKg: 22.8, heightCm: 121.5, expectedRee: Math.round(22.706 * 22.8 + 504.3) },
      { age: 7, sex: 'female', weightKg: 22.3, heightCm: 120.6, expectedRee: Math.round(20.315 * 22.3 + 485.9) },
      { age: 12, sex: 'male', weightKg: 40, heightCm: 150, expectedRee: Math.round(17.686 * 40 + 658.2) },
      { age: 12, sex: 'female', weightKg: 40, heightCm: 150, expectedRee: Math.round(13.384 * 40 + 692.6) },
      { age: 15, sex: 'male', weightKg: 52, heightCm: 164, expectedRee: Math.round(17.686 * 52 + 658.2) },
      { age: 15, sex: 'female', weightKg: 48, heightCm: 158, expectedRee: Math.round(13.384 * 48 + 692.6) },
      { age: 17, sex: 'male', weightKg: 55, heightCm: 165, expectedRee: Math.round(17.686 * 55 + 658.2) },
      { age: 17, sex: 'female', weightKg: 50, heightCm: 160, expectedRee: Math.round(13.384 * 50 + 692.6) },
    ];

    for (const c of childCases) {
      const profile: UserProfile = {
        ...BASE_PROFILE,
        age: c.age,
        biologicalSex: c.sex,
        weightKg: c.weightKg,
        heightCm: c.heightCm,
      };
      const plan = computeNutritionPlan(profile);
      expect(plan.ree.kcal).toBe(c.expectedRee);
      expect(plan.ree.referenceId).toBe('fao-who-unu-schofield-2004');
      expect(plan.ree.formulaName).toContain('FAO/WHO/UNU (2004)');
      expect(plan.ree.formulaName).not.toContain('Mifflin');
      expect(plan.ree.formulaName).not.toContain('VDD');
      expect(Number.isFinite(plan.ree.kcal) && plan.ree.kcal > 0).toBe(true);
      // Daily energy target still follows VDD 2025 Bảng 5 and is strictly > REE
      expect(plan.energy.energyBasisSource).toBe('vdd_2025');
      expect(plan.tdee.kcal).toBe(plan.energy.targetKcal);
      expect(plan.tdee.kcal).toBeGreaterThan(plan.ree.kcal);
    }

    // Specific QA case: male 12y, 40 kg, 150 cm -> REE 1366 kcal (Schofield/FAO), VDD daily energy 2500 kcal
    const boy12: UserProfile = {
      ...BASE_PROFILE,
      age: 12,
      biologicalSex: 'male',
      weightKg: 40,
      heightCm: 150,
      activityLevel: 'moderate',
    };
    const plan12 = computeNutritionPlan(boy12);
    expect(plan12.ree.kcal).toBe(1366);
    expect(plan12.tdee.kcal).toBe(2500);
    expect(plan12.energy.targetKcal).toBe(2500);

    // Overview PDF and Copy Summary must attribute REE to Schofield / FAO/WHO/UNU (2004), not VDD 2025
    const pdf12 = buildOverviewPdfModel({ profile: boy12, plan: plan12 });
    expect(pdf12.energyAndBmiBlock.restingEnergyCard.value).toBe('1.366');
    expect(pdf12.energyAndBmiBlock.restingEnergyCard.subtitle).toContain('FAO/WHO/UNU (2004)');
    expect(pdf12.energyAndBmiBlock.restingEnergyCard.subtitle).not.toContain('Viện Dinh dưỡng');
    expect(pdf12.energyAndBmiBlock.dailyExpenditureCard.value).toBe('2.500');
    expect(pdf12.energyAndBmiBlock.dailyExpenditureCard.subtitle).toContain('Viện Dinh dưỡng');

    const portions12 = calculateDailyPortions({
      macros: plan12.macros,
      targetKcal: plan12.energy.targetKcal,
      waterRecommendedMl: plan12.limits.waterRecommendedMl,
    });
    const meals12 = calculateMealDistribution({
      mealsPerDay: 4,
      macros: plan12.macros,
      dailyTargetKcal: plan12.energy.targetKcal,
      dailyPortions: portions12,
    });
    const summary12 = buildNutritionSummaryText(boy12, plan12, portions12, meals12);
    expect(summary12).toContain('Năng lượng lúc nghỉ (Schofield / FAO/WHO/UNU (2004)): 1.366 kcal/ngày');
    expect(summary12).toContain('Mốc năng lượng tham khảo (VDD 2025, Bảng 5): 2.500 kcal/ngày');

    // Age 18 continues using Mifflin–St Jeor (1990)
    const adult18M = calculateRee(65, 170, 18, 'male');
    expect(adult18M.referenceId).toBe('mifflin-st-jeor-1990');
    expect(adult18M.kcal).toBe(Math.round(10 * 65 + 6.25 * 170 - 5 * 18 + 5));
    const adult18F = calculateRee(55, 160, 18, 'female');
    expect(adult18F.referenceId).toBe('mifflin-st-jeor-1990');
    expect(adult18F.kcal).toBe(Math.round(10 * 55 + 6.25 * 160 - 5 * 18 - 161));
  });

  // =========================================================================
  // LỖI 2 — Omega-3 S2 & S3 age rules (11, 12, 17, 18), fatty acid table, and 18 -> 17 exceedance detection
  // =========================================================================
  it('Bug #2: synchronizes Omega-3 S2/S3 rules at ages 11, 12, 17, 18, matches exact DHA/EPA/Omega-3 table, and warns non-destructively when switching 18 -> 17', () => {
    const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
    const s3 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'];

    // Exact fatty acid table for 1 & 2 capsules
    const s2x1 = calculateLynaProductForServings(s2, 1).fattyAcids;
    const s2x2 = calculateLynaProductForServings(s2, 2).fattyAcids;
    const s3x1 = calculateLynaProductForServings(s3, 1).fattyAcids;
    const s3x2 = calculateLynaProductForServings(s3, 2).fattyAcids;
    expect([s2x1.dhaMg, s2x1.epaMg, s2x1.dhaPlusEpaMg, s2x1.totalOmega3Mg]).toEqual([500, 150, 650, 750]);
    expect([s2x2.dhaMg, s2x2.epaMg, s2x2.dhaPlusEpaMg, s2x2.totalOmega3Mg]).toEqual([1000, 300, 1300, 1500]);
    expect([s3x1.dhaMg, s3x1.epaMg, s3x1.dhaPlusEpaMg, s3x1.totalOmega3Mg]).toEqual([200, 300, 500, 600]);
    expect([s3x2.dhaMg, s3x2.epaMg, s3x2.dhaPlusEpaMg, s3x2.totalOmega3Mg]).toEqual([400, 600, 1000, 1200]);

    // Age 11: blocked
    const elig11 = getEligibleLynaProductsForRecommendation({
      profile: { ...BASE_PROFILE, age: 11 },
      preferences: EMPTY_PREFS,
      productRole: 'omega3_supplement',
    });
    expect(elig11.eligible).toEqual([]);
    expect(elig11.blockedByAge).toHaveLength(2);
    expect(validateLynaServingLimit({ product: s2, age: 11, requestedServings: 1, combinedUsedToday: 0 }).ok).toBe(false);

    // Ages 12 and 17: identical 1 capsule/dose, max 1 capsule/day, blocks 2nd capsule
    for (const teenAge of [12, 17]) {
      for (const prod of [s2, s3]) {
        const rule = getAgeBasedLynaDoseRule(prod, teenAge);
        expect(rule.eligibleByAge).toBe(true);
        expect(rule.perDoseServings).toBe(1);
        expect(rule.maxDailyServings).toBe(1);
        expect(rule.doseDescription).toContain('cần xác minh chuyên môn');
        const allow0 = resolveDailyLynaAllowance(prod, teenAge, 0, 0);
        expect(allow0.suggestedServingsForNextMeal).toBe(1);
        const allow1 = resolveDailyLynaAllowance(prod, teenAge, 1, 0);
        expect(allow1.isDailyMaxReached).toBe(true);
        expect(validateLynaServingLimit({ product: prod, age: teenAge, requestedServings: 1, combinedUsedToday: 1 }).ok).toBe(false);
        expect(validateLynaServingLimit({ product: prod, age: teenAge, requestedServings: 2, combinedUsedToday: 0 }).ok).toBe(false);
      }
    }

    // Age 18: default 2 capsules/dose, supports 1+1 split across 2 meals, blocks 3rd capsule
    const allow18Empty = resolveDailyLynaAllowance(s2, 18, 0, 0);
    expect(allow18Empty.suggestedServingsForNextMeal).toBe(2);
    expect(validateLynaServingLimit({ product: s2, age: 18, requestedServings: 1, combinedUsedToday: 0 }).ok).toBe(true);
    expect(validateLynaServingLimit({ product: s2, age: 18, requestedServings: 1, combinedUsedToday: 1 }).ok).toBe(true);
    expect(validateLynaServingLimit({ product: s2, age: 18, requestedServings: 1, combinedUsedToday: 2 }).ok).toBe(false);

    // Combining S2 and S3 on same day: separate product limits (no fabricated shared cap)
    const adultProfile = { ...BASE_PROFILE, age: 18 };
    const adultPlan = computeNutritionPlan(adultProfile);
    let diary = createDailyDiary('2026-12-24', adultProfile, adultPlan, 'Asia/Ho_Chi_Minh');
    const s2Item = createMealItemFromLynaProduct({
      product: s2,
      servings: 2,
      entryMethod: 'manual',
    });
    diary = addMealItemToDiary(diary, 'breakfast', s2Item);

    // S3 still has full allowance (no fabricated shared cap with S2)
    const s3Usage = countCombinedDailyLynaServings({ date: '2026-12-24', productId: s3.id, diary });
    expect(s3Usage.totalServings).toBe(0);
    expect(validateLynaServingLimit({ product: s3, age: 18, requestedServings: 1, combinedUsedToday: s3Usage.totalServings }).ok).toBe(true);

    // Switching profile age 18 -> 17 detects 2/1 exceedance WITHOUT deleting stored diary history
    const exceedances17 = detectLynaAgeLimitExceedances({ age: 17, diary });
    expect(exceedances17).toHaveLength(1);
    expect(exceedances17[0].product.id).toBe(s2.id);
    expect(exceedances17[0].combinedServings).toBe(2);
    expect(exceedances17[0].maxDailyServings).toBe(1);
    expect(diary.meals.find((m) => m.mealType === 'breakfast')?.items).toHaveLength(1);

    // Detail modal for 12y explicitly marks 12-17y rule as needing clinical verification while preserving >= 18 official label
    const detailHtml12 = renderToStaticMarkup(
      React.createElement(LynaProductDetailModal, {
        product: s2,
        profile: { ...BASE_PROFILE, age: 12 },
        preferences: EMPTY_PREFS,
        onClose: () => {},
      })
    );
    expect(detailHtml12).toContain('Cần xác minh chuyên môn');
    expect(detailHtml12).toContain('1 viên/lần');
    expect(detailHtml12).toContain('tối đa 1 viên/ngày');
    expect(detailHtml12).toContain('18 tuổi');
  });

  // =========================================================================
  // LỖI 3 & LỖI 4 — Explorer selection sync & unified Vietnamese multi-token search
  // =========================================================================
  it('Bug #3 & #4: matches all 6 Vietnamese keywords identically in Explorer & Diary search and clears invalid selections when filtered out', () => {
    const keywordChecks: Array<{ query: string; expectedFragment: string }> = [
      { query: 'gạo sống', expectedFragment: 'gạo tẻ trắng (sống)' },
      { query: 'gao song', expectedFragment: 'gạo tẻ trắng (sống)' },
      { query: 'cơm tẻ', expectedFragment: 'cơm trắng (gạo tẻ nấu chín)' },
      { query: 'com te', expectedFragment: 'cơm trắng (gạo tẻ nấu chín)' },
      { query: 'uc ga luoc', expectedFragment: 'ức gà bỏ da (luộc/hấp chín)' },
      { query: 'sua chua', expectedFragment: 'sữa chua' },
    ];

    for (const { query, expectedFragment } of keywordChecks) {
      const explorerHits = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
        searchQuery: query,
        selectedCategory: 'all',
        basisFilter: 'all',
        sortKey: null,
        sortDir: 'asc',
      });
      const diaryHits = searchFoods(FOOD_DATABASE_V2, { query });

      expect(explorerHits.some((f) => f.name.toLowerCase().includes(expectedFragment))).toBe(true);
      expect(diaryHits.some((f) => f.name.toLowerCase().includes(expectedFragment))).toBe(true);
      expect(explorerHits.map((f) => f.id).sort()).toEqual(diaryHits.map((f) => f.id).sort());
    }

    // Bug #3: non-matching search returns 0 items so previously selected yogurt is excluded
    const noHits = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
      searchQuery: 'xyz123456',
      selectedCategory: 'all',
      basisFilter: 'all',
      sortKey: null,
      sortDir: 'asc',
    });
    expect(noHits).toHaveLength(0);
    expect(noHits.some((f) => f.id === 'sua-chua-khong-duong')).toBe(false);

    // Changing basis to serving_only excludes 100g yogurt; sorting keeps it if still present
    const servingOnly = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
      searchQuery: '',
      selectedCategory: 'all',
      basisFilter: 'serving_only',
      sortKey: null,
      sortDir: 'asc',
    });
    expect(servingOnly.some((f) => f.id === 'sua-chua-khong-duong')).toBe(false);

    const sortedPer100g = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
      searchQuery: '',
      selectedCategory: 'all',
      basisFilter: 'per_100g',
      sortKey: 'energyKcal',
      sortDir: 'desc',
    });
    expect(sortedPer100g.some((f) => f.id === 'sua-chua-khong-duong')).toBe(true);
  });

  // =========================================================================
  // LỖI 5 — Per-nutrient estimated badges on 11 foods & official USDA supplement distinction on yogurt
  // =========================================================================
  it('Bug #5: marks estimated micronutrients clearly on all 11 official-macro foods while keeping verified USDA B12 on yogurt unestimated', () => {
    const elevenFoodNames = [
      'Bún tươi',
      'Bánh phở tươi',
      'Miến dong (khô)',
      'Bánh mì trắng Việt Nam (vỏ giòn)',
      'Thịt nạc heo luộc chín',
      'Thịt bò nạc áp chảo / xào chín',
      'Thịt vịt bỏ da (luộc chín)',
      'Chả lụa / Giò lụa',
      'Patê gan heo',
      'Sữa tươi tách béo / ít béo không đường',
      'Cải ngọt luộc (chín)',
    ];

    for (const name of elevenFoodNames) {
      const food = FOOD_DATABASE_V2.find((f) => f.name === name);
      expect(food, `Expected food "${name}" to exist`).toBeDefined();
      const detail = buildFoodNutritionDetail(food!);
      expect(detail.hasEstimatedMicronutrients).toBe(true);
      expect(detail.estimatedMicronutrientCount).toBeGreaterThanOrEqual(14);
      expect(detail.verificationBadge?.label).toBe('Đa lượng chính thức · Có vi chất ước tính');

      const html = renderToStaticMarkup(React.createElement(FoodNutritionDetailPanel, { detail }));
      expect(html).toContain('Ước tính');
      expect(html).toContain('Đa lượng chính thức · Có vi chất ước tính');
    }

    // Yogurt: Calcium is VDD 2026 official (not estimated), Vitamin B12 is USDA SR Legacy 2018 official supplement (NOT estimated!)
    const yogurt = getFoodV2ById('sua-chua-khong-duong')!;
    const yogurtDetail = buildFoodNutritionDetail(yogurt);
    expect(yogurtDetail.hasEstimatedMicronutrients).toBe(false);
    const minerals = yogurtDetail.optionalGroups.find((g) => g.id === 'minerals')?.items ?? [];
    const vitamins = yogurtDetail.optionalGroups.find((g) => g.id === 'vitamins')?.items ?? [];
    const ca = minerals.find((r) => r.id === 'calcium');
    const b12 = vitamins.find((r) => r.id === 'vitamin_b12');
    expect(ca?.value).toBe(120);
    expect(ca?.sourceLabel).toBe('Viện Dinh dưỡng Quốc gia VN (2026)');
    expect(ca?.isEstimated).toBe(false);
    expect(b12?.value).toBe(0.37);
    expect(b12?.sourceLabel).toBe('USDA SR Legacy (2018)');
    expect(b12?.isEstimated).toBe(false);
  });

  // =========================================================================
  // LỖI 6 — Missing data filter covers Fiber (331+ foods) without breaking meal planner
  // =========================================================================
  it('Bug #6: includes fiber-missing foods (e.g. Bánh phở tươi & >=331 foods) in incomplete filter while treating 0 as recorded and keeping meal planner unaffected', () => {
    const banhPho = FOOD_DATABASE_V2.find((f) => f.name === 'Bánh phở tươi')!;
    expect(banhPho).toBeDefined();
    expect(banhPho.nutrientsPer100g.fiberG).toBeNull();
    expect(hasIncompleteMacros(banhPho)).toBe(false); // P/C/L are complete for meal planner!
    expect(hasMissingCoreNutrients(banhPho)).toBe(true);
    expect(getMissingCoreNutrientLabels(banhPho)).toContain('Chất xơ');

    const incompleteFiltered = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
      searchQuery: '',
      selectedCategory: 'all',
      basisFilter: 'incomplete_or_unconfirmed',
      sortKey: null,
      sortDir: 'asc',
    });
    expect(incompleteFiltered.some((f) => f.id === banhPho.id)).toBe(true);

    // At least 331 foods missing only fiber (with complete P/C/L and official status) are now captured
    const fiberMissingCount = FOOD_DATABASE_V2.filter(
      (f) => f.nutrientsPer100g.fiberG === null && !hasIncompleteMacros(f)
    ).length;
    expect(fiberMissingCount).toBeGreaterThanOrEqual(331);
    for (const f of FOOD_DATABASE_V2) {
      if (f.nutrientsPer100g.fiberG === null) {
        expect(hasMissingCoreNutrients(f)).toBe(true);
      }
    }

    // Numeric 0 fiber is recorded (NOT missing); null/undefined/NaN are missing
    const zeroFiberFood: Food = {
      ...banhPho,
      id: 'test-zero-fiber',
      nutrientsPer100g: { ...banhPho.nutrientsPer100g, fiberG: 0 },
    };
    expect(hasMissingCoreNutrients(zeroFiberFood)).toBe(false);
    const nanFiberFood: Food = {
      ...banhPho,
      id: 'test-nan-fiber',
      nutrientsPer100g: { ...banhPho.nutrientsPer100g, fiberG: Number.NaN },
    };
    expect(hasMissingCoreNutrients(nanFiberFood)).toBe(true);

    // 7-day meal plan generation continues succeeding without excluding fiber-only-missing foods
    const adultPlan = computeNutritionPlan(BASE_PROFILE);
    const mealPlanRes = generateSevenDayMealPlan({
      profile: BASE_PROFILE,
      planSummary: adultPlan,
      startDate: '2026-12-24',
      durationDays: 7,
      repetitionMode: 'variety',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: EMPTY_PREFS,
      timezone: 'Asia/Ho_Chi_Minh',
    });
    expect(mealPlanRes.ok).toBe(true);
    expect(mealPlanRes.mealPlan?.days).toHaveLength(7);
  });

  // =========================================================================
  // LỖI 7 — Custom foods & custom recipes sync into Food Nutrition Explorer
  // =========================================================================
  it('Bug #7: syncs custom foods and custom recipes into Food Nutrition Explorer with "Tự nhập" source, zero VDD/USDA leakage, and preserved diary snapshots', () => {
    const customMilk: Food = {
      id: 'custom_qa_milk_001',
      name: 'Sữa thử nghiệm Lyna QA',
      aliases: [],
      category: 'dairy',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: 85,
        proteinG: 4.2,
        carbohydrateG: 10.5,
        fatG: 2.8,
        fiberG: 1.0,
        totalSugarG: null,
        sodiumMg: 55,
      },
      portions: [
        {
          id: 'custom-serving',
          label: '1 phần (200g)',
          quantity: 1,
          weightG: 200,
          source: 'Người dùng tự nhập',
          isEstimated: true,
        },
      ],
      source: 'Người dùng tự nhập',
      dataVersion: 'user-custom',
      verificationStatus: 'user_custom',
      isCustom: true,
      customMicronutrientsPer100g: {
        calcium: 180,
        vitamin_d: 2.5,
        sodium: 55,
      },
      customWaterGPer100g: 82,
    };

    const customRecipe: CustomRecipe = {
      id: 'rec_qa_001',
      name: 'Sinh tố thử nghiệm Lyna QA',
      ingredients: [
        {
          id: 'ing-1',
          foodId: customMilk.id,
          foodName: customMilk.name,
          weightG: 200,
          nutrientsPer100g: customMilk.nutrientsPer100g,
        },
      ],
      totalNutrients: {
        energyKcal: 170,
        proteinG: 8.4,
        carbohydrateG: 21,
        fatG: 5.6,
        fiberG: 2,
        totalSugarG: null,
        sodiumMg: 110,
      },
      totalCookedWeightG: 200,
      servings: 1,
      perServingNutrients: {
        energyKcal: 170,
        proteinG: 8.4,
        carbohydrateG: 21,
        fatG: 5.6,
        fiberG: 2,
        totalSugarG: null,
        sodiumMg: 110,
      },
      perServingWaterG: 164,
      isEstimated: false,
      createdAt: '2026-12-24T00:00:00Z',
      updatedAt: '2026-12-24T00:00:00Z',
    };

    const originalCatalogLen = FOOD_DATABASE_V2.length;
    const allFoods = [customMilk, ...FOOD_DATABASE_V2];
    const merged = mergeExplorerFoods(allFoods, [customRecipe]);

    // Standard catalog is untouched and no duplicate IDs
    expect(FOOD_DATABASE_V2.length).toBe(originalCatalogLen);
    expect(new Set(merged.map((f) => f.id)).size).toBe(merged.length);

    // Custom food is searchable in Explorer and renders "Tự nhập" without VDD/USDA
    const customHits = filterAndSortExplorerFoods(merged, {
      searchQuery: 'Sữa thử nghiệm Lyna QA',
      selectedCategory: 'all',
      basisFilter: 'all',
      sortKey: null,
      sortDir: 'asc',
    });
    expect(customHits.map((f) => f.id)).toContain(customMilk.id);

    const customDetail = buildFoodNutritionDetail(customMilk);
    expect(customDetail.foodSourceCitation).toBe('Tự nhập');
    expect(customDetail.verificationBadge?.label).toBe('Tự nhập');
    expect(customDetail.micronutrientSourceCitations).toEqual(['Tự nhập']);
    expect(customDetail.foodSourceCitation).not.toContain('VDD');
    expect(customDetail.foodSourceCitation).not.toContain('USDA');

    // Custom recipe is also viewable in Explorer with "Công thức tự tạo"
    const recipeHits = filterAndSortExplorerFoods(merged, {
      searchQuery: 'Sinh tố thử nghiệm Lyna QA',
      selectedCategory: 'all',
      basisFilter: 'all',
      sortKey: null,
      sortDir: 'asc',
    });
    expect(recipeHits).toHaveLength(1);
    const recipeDetail = buildFoodNutritionDetail(recipeHits[0]);
    expect(recipeDetail.foodSourceCitation).toBe('Công thức tự tạo');
    expect(recipeDetail.basisFullLabel).toBe('1 phần công thức');

    // PortionsPage accepts shared foods & customRecipes and displays custom item
    const pageHtml = renderToStaticMarkup(
      React.createElement(PortionsPage, { foods: allFoods, customRecipes: [customRecipe] })
    );
    expect(pageHtml).toContain('Sữa thử nghiệm Lyna QA');
    expect(pageHtml).toContain('Sinh tố thử nghiệm Lyna QA');

    // Editing custom food later does not mutate already-logged diary snapshots
    const plan = computeNutritionPlan(BASE_PROFILE);
    let diary = createDailyDiary('2026-12-24', BASE_PROFILE, plan, 'Asia/Ho_Chi_Minh');
    const loggedItem = createMealItemFromFood({
      food: customMilk,
      weightG: 200,
      quantity: 1,
      portionId: 'custom-serving',
      portionLabel: '1 phần (200g)',
      entryMethod: 'manual',
    });
    diary = addMealItemToDiary(diary, 'breakfast', loggedItem);
    expect(diary.meals[0].items[0].nutrientsSnapshot.energyKcal).toBe(170);
  });

  // =========================================================================
  // LỖI 8 — Unified single-source app version v0.5.3
  // =========================================================================
  it('Bug #8: synchronizes single-source version v0.5.3 across package.json, package-lock.json, Sidebar, Copy Summary, and PDF exports', () => {
    expect(pkg.version).toBe('0.6.0');
    expect(pkgLock.version).toBe(pkg.version);
    expect((pkgLock.packages as Record<string, { version?: string }>)[''].version).toBe(pkg.version);
    expect(APP_VERSION).toBe(pkg.version);
    expect(APP_VERSION_TAG).toBe(`v${pkg.version}`);

    // Sidebar displays v0.5.3
    const layoutHtml = renderToStaticMarkup(
      React.createElement(DashboardLayout, {
        activeTab: 'overview',
        onSelectTab: () => {},
        onCopySummary: async () => true,
        onPrint: () => {},
        exportDisabled: false,
        onReset: () => {},
        children: React.createElement('div', null, 'content'),
      })
    );
    expect(layoutHtml).toContain(`${APP_VERSION_TAG} · Lyna Pharmtech`);

    // Copy summary starts with === LYNA NUTRITION v0.5.3 ===
    const plan = computeNutritionPlan(BASE_PROFILE);
    const portions = calculateDailyPortions({
      macros: plan.macros,
      targetKcal: plan.energy.targetKcal,
      waterRecommendedMl: plan.limits.waterRecommendedMl,
    });
    const meals = calculateMealDistribution({
      mealsPerDay: 4,
      macros: plan.macros,
      dailyTargetKcal: plan.energy.targetKcal,
      dailyPortions: portions,
    });
    const summaryText = buildNutritionSummaryText(BASE_PROFILE, plan, portions, meals);
    expect(summaryText.split('\n')[0]).toBe(`=== LYNA NUTRITION ${APP_VERSION_TAG} ===`);

    // Overview PDF and Meal Plan PDF carry v0.5.3
    const overviewPdf = buildOverviewPdfModel({ profile: BASE_PROFILE, plan });
    expect(overviewPdf.header.subtitle).toContain(APP_VERSION_TAG);

    const mealPlanRes = generateSevenDayMealPlan({
      profile: BASE_PROFILE,
      planSummary: plan,
      startDate: '2026-12-24',
      durationDays: 7,
      repetitionMode: 'variety',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: EMPTY_PREFS,
      timezone: 'Asia/Ho_Chi_Minh',
    });
    expect(mealPlanRes.ok).toBe(true);
    const mealPlanHtml = buildMealPlanPrintHtml(mealPlanRes.mealPlan!, {
      name: BASE_PROFILE.name,
    });
    expect(mealPlanHtml).toContain(`LYNA NUTRITION ${APP_VERSION_TAG}`);
  });
});
