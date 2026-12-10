import { describe, expect, it } from 'vitest';
import { DEFAULT_FOOD_IDS_BY_GROUP } from '../data/foods';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import {
  addMealItemToDiary,
  canAddFoodToMeal,
  completeMealInDiary,
  createDailyDiary,
  createMealItemFromFood,
  removeMealItemFromDiary,
  restoreMealInDiary,
  skipMealInDiary,
  summarizeDailyDiary,
  updateMealItemWeight,
} from '../lib/diary/diaryEngine';
import {
  evaluateLowCalorieSnackPrompt,
  generateRecommendationsForMeal,
} from '../lib/diary/recommendationEngine';
import {
  applyRedistributionToDiary,
  computeMealRedistribution,
} from '../lib/diary/redistributionEngine';
import {
  addHydrationEntryToLog,
  createEmptyHydrationLog,
  removeHydrationEntryFromLog,
  summarizeDailyHydration,
  updateHydrationEntryInLog,
} from '../lib/hydration/hydrationEngine';
import { summarizeDailyMicronutrients } from '../lib/micronutrients/micronutrientEngine';
import {
  calculateDailyPortions,
  calculateMealDistribution,
  computeNutritionPlan,
} from '../lib/nutrition';
import { DEFAULT_USER_PROFILE } from '../services/storage';
import {
  DEFAULT_FOOD_PREFERENCES,
  DEFAULT_HYDRATION_SETTINGS,
} from '../services/storageV2';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';

describe('QA Regression Suite — 6 Sync & Consistency Fixes (v0.3)', () => {
  it('Bug 1: Balances daily portions simultaneously across Kcal, Protein, Carb, and Lipid (default, 35% protein, and food substitution)', () => {
    // 1a. Default profile (2.446 kcal)
    const defaultPlan = computeNutritionPlan(DEFAULT_USER_PROFILE);
    expect(defaultPlan.energy.targetKcal).toBe(2446);
    const defaultPortions = calculateDailyPortions({
      macros: defaultPlan.macros,
      targetKcal: defaultPlan.energy.targetKcal,
      waterRecommendedMl: defaultPlan.limits.waterRecommendedMl,
    });
    expect(Math.abs(defaultPortions.varianceKcal)).toBeLessThanOrEqual(40);
    expect(Math.abs(defaultPortions.macroVariance!.proteinGrams)).toBeLessThanOrEqual(6);
    expect(Math.abs(defaultPortions.macroVariance!.carbGrams)).toBeLessThanOrEqual(8);
    expect(Math.abs(defaultPortions.macroVariance!.lipidGrams)).toBeLessThanOrEqual(5);

    // 1b. Protein raised to 35% (2.446 kcal, 214 g P, 276 g C, 54 g L)
    const highProteinProfile: UserProfile = {
      ...DEFAULT_USER_PROFILE,
      macroOverride: { proteinPercent: 35, carbPercent: 45, lipidPercent: 20 },
    };
    const hpPlan = computeNutritionPlan(highProteinProfile);
    expect(hpPlan.energy.targetKcal).toBe(2446);
    expect(hpPlan.macros.proteinGrams).toBe(214);
    expect(hpPlan.macros.carbGrams).toBe(276);
    expect(hpPlan.macros.lipidGrams).toBe(54);

    const hpPortions = calculateDailyPortions({
      macros: hpPlan.macros,
      targetKcal: hpPlan.energy.targetKcal,
      waterRecommendedMl: hpPlan.limits.waterRecommendedMl,
    });
    // Previously drifted to 2.822 kcal (+376) and 93.5 g lipid (+39.5 g); now tightly balanced!
    expect(Math.abs(hpPortions.varianceKcal)).toBeLessThanOrEqual(45);
    expect(Math.abs(hpPortions.macroVariance!.proteinGrams)).toBeLessThanOrEqual(6);
    expect(Math.abs(hpPortions.macroVariance!.carbGrams)).toBeLessThanOrEqual(8);
    expect(Math.abs(hpPortions.macroVariance!.lipidGrams)).toBeLessThanOrEqual(5);

    // Verify meal food distribution sums match daily portions with 0 g drift per food
    const hpMealDist = calculateMealDistribution({
      mealsPerDay: highProteinProfile.mealsPerDay,
      customPercentages: highProteinProfile.mealEnergyPercentages,
      macros: hpPlan.macros,
      dailyTargetKcal: hpPlan.energy.targetKcal,
      dailyPortions: hpPortions,
    });
    const sumMealActualKcal = hpMealDist.meals.reduce((s, m) => s + m.actualKcal, 0);
    expect(Math.abs(sumMealActualKcal - hpPortions.totals.kcal)).toBeLessThanOrEqual(10);
    for (const portion of hpPortions.items.filter((i) => i.food.group !== 'beverages' && i.grams > 0)) {
      const distributedGrams = hpMealDist.meals.reduce(
        (sum, m) => sum + (m.foods.find((f) => f.foodId === portion.food.id)?.grams ?? 0),
        0
      );
      expect(distributedGrams).toBe(portion.grams);
    }

    // 1c. Food substitution with higher-fat protein (salmon + eggs on low-fat 20% lipid target)
    // Either stays close OR explicitly reports deviationNotices naming the deviating metric!
    const fattySubPortions = calculateDailyPortions({
      macros: hpPlan.macros,
      targetKcal: hpPlan.energy.targetKcal,
      waterRecommendedMl: hpPlan.limits.waterRecommendedMl,
      selectedFoodIdsByGroup: {
        ...DEFAULT_FOOD_IDS_BY_GROUP,
        protein_meat: ['ca-hoi-phi-le', 'trung-ga-ta'],
      },
    });
    const hasSignificantDrift =
      Math.abs(fattySubPortions.varianceKcal) > 50 ||
      Math.abs(fattySubPortions.macroVariance!.proteinGrams) > 6 ||
      Math.abs(fattySubPortions.macroVariance!.lipidGrams) > 5;
    if (hasSignificantDrift) {
      expect(fattySubPortions.deviationNotices!.length).toBeGreaterThan(0);
    }
  });

  it('Bug 2: Links two consecutive 250 mL glasses of milk 1:1 in hydration & lunch, handles edit/delete, and blocks rapid double-tap symmetrically', () => {
    const plan = computeNutritionPlan(DEFAULT_USER_PROFILE);
    let diary = createDailyDiary('2026-12-10', DEFAULT_USER_PROFILE, plan);
    let hydLog = createEmptyHydrationLog(
      '2026-12-10',
      DEFAULT_USER_PROFILE,
      DEFAULT_HYDRATION_SETTINGS
    );
    const milk = FOOD_DATABASE_V2.find((f) => f.id === 'sua-tuoi-khong-duong')!;
    const density = milk.densityGPerMl ?? 1.03;
    const weightG = Math.round(250 * density * 10) / 10; // 257.5 g -> 157 kcal

    // Glass #1 (intentional submission: allowRapidDuplicate = true)
    const link1 = 'hlink_test_1';
    const item1 = createMealItemFromFood({
      food: milk,
      weightG,
      quantity: 250,
      portionId: null,
      portionLabel: '250 mL',
      entryMethod: 'search',
      hydrationLinkId: link1,
    });
    const h1 = addHydrationEntryToLog(hydLog, {
      volumeMl: 250,
      time: '12:00',
      beverageType: 'milk_dairy',
      linkedFood: milk,
      linkedMealType: 'lunch',
      linkedMealItemId: item1.id,
      hydrationLinkId: link1,
      allowRapidDuplicate: true,
      nowMs: 1700000000000,
    });
    expect(h1.ok).toBe(true);
    hydLog = h1.log;
    diary = addMealItemToDiary(diary, 'lunch', item1, { allowRapidDuplicate: true });

    // Rapid accidental double-tap (allowRapidDuplicate = false) within 200ms MUST be rejected symmetrically!
    const blockedTap = addHydrationEntryToLog(hydLog, {
      volumeMl: 250,
      time: '12:00',
      beverageType: 'milk_dairy',
      linkedFood: milk,
      linkedMealType: 'lunch',
      linkedMealItemId: 'item_blocked',
      hydrationLinkId: 'hlink_blocked',
      allowRapidDuplicate: false,
      nowMs: 1700000000200,
    });
    expect(blockedTap.ok).toBe(false);

    // Glass #2 (intentional confirmation: allowRapidDuplicate = true) immediately after Glass #1
    const link2 = 'hlink_test_2';
    const item2 = createMealItemFromFood({
      food: milk,
      weightG,
      quantity: 250,
      portionId: null,
      portionLabel: '250 mL',
      entryMethod: 'search',
      hydrationLinkId: link2,
    });
    const h2 = addHydrationEntryToLog(hydLog, {
      volumeMl: 250,
      time: '12:00',
      beverageType: 'milk_dairy',
      linkedFood: milk,
      linkedMealType: 'lunch',
      linkedMealItemId: item2.id,
      hydrationLinkId: link2,
      allowRapidDuplicate: true,
      nowMs: 1700000000300,
    });
    expect(h2.ok).toBe(true);
    hydLog = h2.log;
    diary = addMealItemToDiary(diary, 'lunch', item2, { allowRapidDuplicate: true });

    const lunchItems = diary.meals.find((m) => m.mealType === 'lunch')!.items;
    expect(hydLog.entries.length).toBe(2);
    expect(lunchItems.length).toBe(2);
    expect(item1.id).not.toBe(item2.id);

    const hydSum2 = summarizeDailyHydration(
      hydLog,
      diary,
      DEFAULT_USER_PROFILE,
      DEFAULT_HYDRATION_SETTINGS,
      true
    );
    const diarySum2 = summarizeDailyDiary(diary);
    const microSum2 = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
    const ca2 = microSum2.items.find((x) => x.nutrient.id === 'calcium')!.totalKnown!;

    expect(hydSum2.totalBeverageVolumeMl).toBe(500);
    expect(diarySum2.consumed.energyKcal).toBe(item1.nutrientsSnapshot.energyKcal * 2); // 314 kcal (2 × 157)
    expect(ca2).toBeGreaterThan(500); // ~2 glasses milk calcium (~582 mg)

    // Edit Glass #1 volume from 250 mL -> 350 mL
    const newWeight1 = Math.round(350 * density * 10) / 10;
    const updHyd = updateHydrationEntryInLog(hydLog, h1.entry!.id, { volumeMl: 350 }, milk);
    expect(updHyd.ok).toBe(true);
    hydLog = updHyd.log;
    diary = updateMealItemWeight(diary, 'lunch', item1.id, newWeight1, milk.nutrientsPer100g, milk);

    const hydSumEdited = summarizeDailyHydration(
      hydLog,
      diary,
      DEFAULT_USER_PROFILE,
      DEFAULT_HYDRATION_SETTINGS,
      true
    );
    expect(hydSumEdited.totalBeverageVolumeMl).toBe(600);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBeGreaterThan(diarySum2.consumed.energyKcal);

    // Delete Glass #1 -> Glass #2 remains intact (250 mL, 157 kcal)
    hydLog = removeHydrationEntryFromLog(hydLog, h1.entry!.id);
    diary = removeMealItemFromDiary(diary, 'lunch', item1.id);

    expect(hydLog.entries.length).toBe(1);
    expect(diary.meals.find((m) => m.mealType === 'lunch')!.items.length).toBe(1);
    expect(
      summarizeDailyHydration(
        hydLog,
        diary,
        DEFAULT_USER_PROFILE,
        DEFAULT_HYDRATION_SETTINGS,
        true
      ).totalBeverageVolumeMl
    ).toBe(250);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBe(item2.nutrientsSnapshot.energyKcal);
  });

  it('Bug 3: Rejects adding food into COMPLETED or SKIPPED meals and allows adding again after reopening', () => {
    const plan = computeNutritionPlan(DEFAULT_USER_PROFILE);
    let diary = createDailyDiary('2026-12-10', DEFAULT_USER_PROFILE, plan);
    const pho = FOOD_DATABASE_V2.find((f) => f.id === 'pho-bo-tai-chin')!;
    const item = createMealItemFromFood({
      food: pho,
      weightG: 450,
      quantity: 1,
      portionId: null,
      entryMethod: 'recommendation',
    });

    // Complete empty breakfast
    diary = completeMealInDiary(diary, 'breakfast');
    expect(canAddFoodToMeal(diary, 'breakfast').ok).toBe(false);

    const afterBlockedCompleted = addMealItemToDiary(diary, 'breakfast', item);
    expect(afterBlockedCompleted.meals.find((m) => m.mealType === 'breakfast')!.items.length).toBe(0);
    expect(summarizeDailyDiary(afterBlockedCompleted).consumed.energyKcal).toBe(0);

    // Skip lunch -> also blocked
    diary = skipMealInDiary(diary, 'lunch');
    expect(canAddFoodToMeal(diary, 'lunch').ok).toBe(false);
    const afterBlockedSkipped = addMealItemToDiary(diary, 'lunch', item);
    expect(afterBlockedSkipped.meals.find((m) => m.mealType === 'lunch')!.items.length).toBe(0);

    // Reopen breakfast -> adding succeeds cleanly and daily total updates
    diary = restoreMealInDiary(diary, 'breakfast');
    expect(canAddFoodToMeal(diary, 'breakfast').ok).toBe(true);
    diary = addMealItemToDiary(diary, 'breakfast', item);
    expect(diary.meals.find((m) => m.mealType === 'breakfast')!.items.length).toBe(1);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBe(item.nutrientsSnapshot.energyKcal);
  });

  it('Bug 5: Low-calorie snack prompt handles open snack, creatable snack, and all-snacks-closed (never targets skipped/completed snacks)', () => {
    const sixMealProfile: UserProfile = {
      ...DEFAULT_USER_PROFILE,
      mealsPerDay: 6,
      mealEnergyPercentages: [25, 10, 30, 10, 20, 5],
    };
    const plan = computeNutritionPlan(sixMealProfile);
    let diary = createDailyDiary('2026-12-10', sixMealProfile, plan);
    const comTrang = FOOD_DATABASE_V2.find((f) => f.id === 'com-trang')!;
    const rice1400 = createMealItemFromFood({
      food: comTrang,
      weightG: 1400, // 1820 kcal -> 626 kcal remaining (~26% deficit!)
      quantity: 1400,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'lunch', rice1400);

    // Case A: Open snack meals exist -> picks an open snack
    const openPrompt = evaluateLowCalorieSnackPrompt({
      diary,
      summary: summarizeDailyDiary(diary),
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(openPrompt.shouldSuggest).toBe(true);
    expect(openPrompt.deficitKcal).toBe(626);
    expect(openPrompt.snackAvailability).toBe('open_snack');
    expect(openPrompt.recommendedSnackMealType).toBe('morning_snack');

    // Case C: Skip all 3 snack meals -> NEVER targets a skipped snack!
    let allClosedDiary = skipMealInDiary(diary, 'morning_snack');
    allClosedDiary = skipMealInDiary(allClosedDiary, 'afternoon_snack');
    allClosedDiary = skipMealInDiary(allClosedDiary, 'evening_snack');

    const closedPrompt = evaluateLowCalorieSnackPrompt({
      diary: allClosedDiary,
      summary: summarizeDailyDiary(allClosedDiary),
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(closedPrompt.shouldSuggest).toBe(true);
    expect(closedPrompt.snackAvailability).toBe('all_snacks_closed');
    expect(closedPrompt.recommendedSnackMealType).toBeNull();
    expect(closedPrompt.snackOutput).toBeNull();
    expect(closedPrompt.closedSnackMeals.length).toBe(3);

    // Case B: 3-meal plan (no snacks exist yet) -> targets creatable snack
    const threeMealProfile: UserProfile = {
      ...DEFAULT_USER_PROFILE,
      mealsPerDay: 3,
      mealEnergyPercentages: [30, 40, 30],
    };
    const plan3 = computeNutritionPlan(threeMealProfile);
    let diary3 = createDailyDiary('2026-12-10', threeMealProfile, plan3);
    diary3 = addMealItemToDiary(diary3, 'lunch', rice1400);
    const creatablePrompt = evaluateLowCalorieSnackPrompt({
      diary: diary3,
      summary: summarizeDailyDiary(diary3),
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(creatablePrompt.shouldSuggest).toBe(true);
    expect(creatablePrompt.snackAvailability).toBe('creatable_snack');
    expect(creatablePrompt.recommendedSnackMealType).toBe('evening_snack');
  });

  it('Bug 6: Surfaces unallocated macros even when unallocated energyKcal === 0 (manual 500 kcal item missing macros)', () => {
    const plan = computeNutritionPlan(DEFAULT_USER_PROFILE);
    let diary = createDailyDiary('2026-12-10', DEFAULT_USER_PROFILE, plan);

    const manual500: Food = {
      id: 'custom_500_kcal_only',
      name: 'Món tự nhập chỉ có calo',
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'cooked',
      nutrientsPer100g: {
        energyKcal: 500,
        proteinG: null,
        carbohydrateG: null,
        fatG: null,
        fiberG: null,
        totalSugarG: null,
        sodiumMg: null,
      },
      portions: [],
      source: 'Người dùng tự nhập',
      dataVersion: 'custom',
      verificationStatus: 'user_custom',
      isCustom: true,
      incompleteMacros: true,
    };

    const item = createMealItemFromFood({
      food: manual500,
      weightG: 100,
      quantity: 1,
      portionId: null,
      entryMethod: 'manual',
    });
    diary = addMealItemToDiary(diary, 'breakfast', item);
    diary = completeMealInDiary(diary, 'breakfast');

    const redist = computeMealRedistribution(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'SMART_BALANCE',
    });

    expect(redist.hasIncompleteData).toBe(true);
    expect(redist.unallocatedNutrients.energyKcal).toBe(0);
    expect(redist.unallocatedNutrients.proteinG).toBeGreaterThanOrEqual(0.5);
    expect(redist.unallocatedNutrients.carbohydrateG).toBeGreaterThanOrEqual(0.5);
    expect(redist.unallocatedNutrients.fatG).toBeGreaterThanOrEqual(0.5);

    const u = redist.unallocatedNutrients;
    const shouldShowUnallocatedBlock =
      u.energyKcal >= 1 || u.proteinG >= 0.5 || u.carbohydrateG >= 0.5 || u.fatG >= 0.5;
    expect(shouldShowUnallocatedBlock).toBe(true);
  });

  it('Bug 7: Synchronizes quick snack recommendation budget with open meal target (626 kcal/day vs 114 kcal/afternoon_snack), updates on logging & redistribution changes', () => {
    const sixMealProfile: UserProfile = {
      ...DEFAULT_USER_PROFILE,
      mealsPerDay: 6,
      mealEnergyPercentages: [25, 10, 30, 10, 20, 5],
    };
    const plan = computeNutritionPlan(sixMealProfile);
    expect(plan.energy.targetKcal).toBe(2446);

    let diary = createDailyDiary('2026-12-10', sixMealProfile, plan);
    // Skip all 3 snack meals and log 1,400 g white rice (1,820 kcal) into lunch
    diary = skipMealInDiary(diary, 'morning_snack');
    diary = skipMealInDiary(diary, 'afternoon_snack');
    diary = skipMealInDiary(diary, 'evening_snack');

    const comTrang = FOOD_DATABASE_V2.find((f) => f.id === 'com-trang')!;
    diary = addMealItemToDiary(
      diary,
      'lunch',
      createMealItemFromFood({
        food: comTrang,
        weightG: 1400,
        quantity: 1400,
        portionId: null,
        entryMethod: 'search',
      })
    );

    // Reopen afternoon_snack and apply Smart Redistribution (exact Chrome repro!)
    diary = restoreMealInDiary(diary, 'afternoon_snack');
    diary = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'SMART_BALANCE',
    });

    const summary = summarizeDailyDiary(diary);
    const afternoonSnack = diary.meals.find((m) => m.mealType === 'afternoon_snack')!;
    const snackAdjustedKcal =
      (afternoonSnack.adjustedTarget ?? afternoonSnack.originalTarget).targetEnergyKcal;

    expect(summary.remainingKcal).toBe(626);
    expect(snackAdjustedKcal).toBe(114);

    // Both quick snack prompt AND meal filter MUST share the exact 114 kcal budget!
    const quickPrompt = evaluateLowCalorieSnackPrompt({
      diary,
      summary,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    const mealFilterOut = generateRecommendationsForMeal({
      diary,
      summary,
      selectedMeal: afternoonSnack,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });

    expect(quickPrompt.shouldSuggest).toBe(true);
    expect(quickPrompt.deficitKcal).toBe(626);
    expect(quickPrompt.snackBudgetKcal).toBe(114);
    expect(mealFilterOut.mealRemaining?.kcal).toBe(114);
    expect(quickPrompt.snackOutput?.recommendations.length).toBeGreaterThan(0);

    // Every single recommended item MUST be <= 114 kcal!
    for (const rec of quickPrompt.snackOutput!.recommendations) {
      expect(rec.nutrients.energyKcal).toBeLessThanOrEqual(114);
    }
    for (const rec of mealFilterOut.recommendations) {
      expect(rec.nutrients.energyKcal).toBeLessThanOrEqual(114);
    }

    // 2. Log a food filling the snack meal to >= its 114 kcal target -> budget drops to 0, no recommendations!
    const chuoi = FOOD_DATABASE_V2.find((f) => f.id === 'chuoi-tieu')!; // 89 kcal/100g -> 140g = 125 kcal
    const diaryWithFullSnack = applyRedistributionToDiary(
      addMealItemToDiary(
        diary,
        'afternoon_snack',
        createMealItemFromFood({
          food: chuoi,
          weightG: 140,
          quantity: 140,
          portionId: null,
          entryMethod: 'search',
        })
      ),
      { foods: FOOD_DATABASE_V2, mode: 'SMART_BALANCE' }
    );
    const sumFullSnack = summarizeDailyDiary(diaryWithFullSnack);
    const fullSnackMeal = diaryWithFullSnack.meals.find((m) => m.mealType === 'afternoon_snack')!;
    const fullSnackTarget =
      (fullSnackMeal.adjustedTarget ?? fullSnackMeal.originalTarget).targetEnergyKcal;
    const expectedRemAfterSnack = Math.max(0, fullSnackTarget - 125);

    const promptAfterSnack = evaluateLowCalorieSnackPrompt({
      diary: diaryWithFullSnack,
      summary: sumFullSnack,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(promptAfterSnack.snackBudgetKcal).toBe(
      Math.min(expectedRemAfterSnack, sumFullSnack.remainingKcal)
    );
    if (promptAfterSnack.snackBudgetKcal === 0) {
      expect(promptAfterSnack.snackOutput?.recommendations.length ?? 0).toBe(0);
    }

    // 3. Change redistribution percentages (CUSTOM_DISTRIBUTION) -> all 3 views stay synchronized!
    const customDiary = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: {
        breakfast: 30,
        lunch: 0,
        afternoon_snack: 35,
        dinner: 35,
      },
    });
    const customSummary = summarizeDailyDiary(customDiary);
    const customSnack = customDiary.meals.find((m) => m.mealType === 'afternoon_snack')!;
    const customTargetKcal =
      (customSnack.adjustedTarget ?? customSnack.originalTarget).targetEnergyKcal;
    expect(customTargetKcal).toBeGreaterThan(114);

    const customQuickPrompt = evaluateLowCalorieSnackPrompt({
      diary: customDiary,
      summary: customSummary,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    const customMealFilter = generateRecommendationsForMeal({
      diary: customDiary,
      summary: customSummary,
      selectedMeal: customSnack,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });

    expect(customQuickPrompt.snackBudgetKcal).toBe(customTargetKcal);
    expect(customMealFilter.mealRemaining?.kcal).toBe(customTargetKcal);
    for (const rec of customQuickPrompt.snackOutput!.recommendations) {
      expect(rec.nutrients.energyKcal).toBeLessThanOrEqual(customTargetKcal);
    }

    // 4. Setting afternoon_snack to 0% (0 kcal target) MUST return 0 budget and 0 recommendations (never fall back to daily 626 kcal!)
    const zeroSnackDiary = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: {
        breakfast: 50,
        lunch: 0,
        afternoon_snack: 0,
        dinner: 50,
      },
    });
    const zeroSnackSum = summarizeDailyDiary(zeroSnackDiary);
    const zeroSnackMeal = zeroSnackDiary.meals.find((m) => m.mealType === 'afternoon_snack')!;
    const zeroPrompt = evaluateLowCalorieSnackPrompt({
      diary: zeroSnackDiary,
      summary: zeroSnackSum,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    const zeroMealFilter = generateRecommendationsForMeal({
      diary: zeroSnackDiary,
      summary: zeroSnackSum,
      selectedMeal: zeroSnackMeal,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(zeroPrompt.snackBudgetKcal).toBe(0);
    expect(zeroPrompt.snackOutput?.recommendations.length).toBe(0);
    expect(zeroMealFilter.recommendations.length).toBe(0);
  });
});
