import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
  syncActiveTodayTargetSnapshot,
  syncMealsWithProfilePreserveItems,
} from '../lib/diary/diaryEngine';
import {
  buildRetrospectiveMicronutrientEstimates,
  summarizeDailyMicronutrients,
} from '../lib/micronutrients/micronutrientEngine';
import { buildMicronutrientPeriodReport } from '../lib/micronutrients/micronutrientHistoryEngine';
import {
  calculateDailyPortions,
  calculateMealDistribution,
  computeNutritionPlan,
} from '../lib/nutrition';
import {
  addFoodToPlannedMeal,
  generateSevenDayMealPlan,
  isMealPlanOutdatedVsProfile,
  markPlannedItemLinkedToDiary,
  regenerateMealPlanDayWithFeedback,
  regenerateSinglePlannedMealWithFeedback,
  resolveMealPlanMicronutrientReferenceSnapshot,
  restorePlannedMealWithFeedback,
  skipPlannedMeal,
  summarizeMealPlanDay,
  toggleLockPlannedItem,
} from '../lib/planner/mealPlannerEngine';
import {
  buildVdd2025ProfileRecommendations,
  compareDailyIntakeWithVdd2025,
} from '../lib/vdd2025/vdd2025Engine';
import { buildNutritionSummaryText } from '../services/exportService';
import { DEFAULT_USER_PROFILE } from '../services/storage';
import {
  DEFAULT_FOOD_PREFERENCES,
  exportMicronutrientsToCsv,
} from '../services/storageV2';
import { DailyDiary } from '../types/diary';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';

function makeProfile(patch: Partial<UserProfile> = {}): UserProfile {
  return {
    ...DEFAULT_USER_PROFILE,
    age: 28,
    biologicalSex: 'male',
    heightCm: 170,
    weightKg: 65,
    targetWeightKg: 65,
    activityLevel: 'moderate',
    goal: 'maintain',
    specialCondition: 'none',
    fluidOrElectrolyteRestriction: false,
    macroOverride: null,
    ...patch,
  };
}

describe('Regression suite — 5 fixes on feature/cap-nhat-data', () => {
  it('Fix #1: removes unlogged locked items that violate active filters on plan/day/meal regenerate while preserving safe locked items and logged history', () => {
    const profile = makeProfile();
    const planSummary = computeNutritionPlan(profile);
    const yogurt = getFoodV2ById('sua-chua-khong-duong')!;
    const rice = getFoodV2ById('com-trang')!;
    expect(yogurt).toBeDefined();
    expect(rice).toBeDefined();

    const baseGen = generateSevenDayMealPlan({
      profile,
      planSummary,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(baseGen.ok).toBe(true);
    let mp = baseGen.mealPlan!;

    // Add yogurt and white rice to Day 2 breakfast and lock BOTH (unlogged)
    const day2Date = mp.days[1].date;
    const addY = addFoodToPlannedMeal({
      mealPlan: mp,
      date: day2Date,
      mealType: 'breakfast',
      food: yogurt,
      weightG: 100,
    });
    expect(addY.ok).toBe(true);
    mp = addY.mealPlan!;
    const addedYogurtDay2 = mp.days[1].meals
      .find((m) => m.mealType === 'breakfast')!
      .items.find((it) => it.foodId === yogurt.id)!;

    const addR = addFoodToPlannedMeal({
      mealPlan: mp,
      date: day2Date,
      mealType: 'breakfast',
      food: rice,
      weightG: 120,
    });
    expect(addR.ok).toBe(true);
    mp = addR.mealPlan!;
    const addedRiceDay2 = mp.days[1].meals
      .find((m) => m.mealType === 'breakfast')!
      .items.find((it) => it.foodId === rice.id)!;

    mp = toggleLockPlannedItem(mp, day2Date, 'breakfast', addedYogurtDay2.stableItemId);
    mp = toggleLockPlannedItem(mp, day2Date, 'breakfast', addedRiceDay2.stableItemId);

    // Also add yogurt to Day 1 breakfast and mark it ALREADY LOGGED to diary
    const day1Date = mp.days[0].date;
    const addY1 = addFoodToPlannedMeal({
      mealPlan: mp,
      date: day1Date,
      mealType: 'breakfast',
      food: yogurt,
      weightG: 100,
    });
    mp = addY1.mealPlan!;
    const loggedYogurtDay1 = mp.days[0].meals
      .find((m) => m.mealType === 'breakfast')!
      .items.find((it) => it.foodId === yogurt.id)!;
    mp = markPlannedItemLinkedToDiary({
      mealPlan: mp,
      date: day1Date,
      mealType: 'breakfast',
      stableItemId: loggedYogurtDay1.stableItemId,
      diaryEntryId: 'diary_hist_yogurt_001',
    });

    // Enable dairy_free filter
    const dairyFreePrefs = {
      ...DEFAULT_FOOD_PREFERENCES,
      dietaryPreferences: ['dairy_free'],
    };

    // 1A. Regenerate single meal (Day 2 breakfast)
    const mealRegen = regenerateSinglePlannedMealWithFeedback({
      mealPlan: mp,
      date: day2Date,
      mealType: 'breakfast',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: dairyFreePrefs,
    });
    const day2BreakfastAfterMeal = mealRegen.mealPlan.days[1].meals.find(
      (m) => m.mealType === 'breakfast'
    )!;
    expect(day2BreakfastAfterMeal.items.some((it) => it.foodId === yogurt.id)).toBe(false);
    expect(
      day2BreakfastAfterMeal.items.some((it) => it.stableItemId === addedRiceDay2.stableItemId)
    ).toBe(true);
    expect(mealRegen.feedback?.removedLockedItems?.some((r) => r.foodId === yogurt.id)).toBe(true);
    expect(mealRegen.feedback?.message).toContain(yogurt.name);

    // 1B. Regenerate single day (Day 2)
    const dayRegen = regenerateMealPlanDayWithFeedback({
      mealPlan: mp,
      date: day2Date,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: dairyFreePrefs,
    });
    const day2ItemsAfterDay = dayRegen.mealPlan.days[1].meals.flatMap((m) => m.items);
    expect(day2ItemsAfterDay.some((it) => it.foodId === yogurt.id)).toBe(false);
    expect(day2ItemsAfterDay.some((it) => it.stableItemId === addedRiceDay2.stableItemId)).toBe(
      true
    );
    expect(dayRegen.removedLockedItems.some((r) => r.foodId === yogurt.id)).toBe(true);

    // 1C. Regenerate entire plan (preserving locked & logged items from mp)
    const fullRegen = generateSevenDayMealPlan({
      profile,
      planSummary,
      startDate: mp.startDate,
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: dairyFreePrefs,
      repetitionMode: 'variety',
      existingPlan: mp,
    });
    expect(fullRegen.ok).toBe(true);
    expect(fullRegen.removedLockedItems?.some((r) => r.foodId === yogurt.id)).toBe(true);

    // Day 1 logged yogurt MUST be preserved with its historical diary link
    const day1BreakfastAfterFull = fullRegen.mealPlan!.days[0].meals.find(
      (m) => m.mealType === 'breakfast'
    )!;
    const preservedLogged = day1BreakfastAfterFull.items.find(
      (it) => it.diaryEntryId === 'diary_hist_yogurt_001'
    );
    expect(preservedLogged).toBeDefined();

    // Unlogged meals across ALL 7 days must NEVER contain yogurt or any other dairy item
    for (const day of fullRegen.mealPlan!.days) {
      for (const meal of day.meals) {
        for (const it of meal.items) {
          if (it.diaryEntryId === 'diary_hist_yogurt_001') continue;
          expect(it.foodId).not.toBe(yogurt.id);
          expect(it.foodSnapshot.category).not.toBe('dairy');
        }
      }
    }

    // Safe locked white rice on Day 2 MUST remain preserved
    const day2BreakfastAfterFull = fullRegen.mealPlan!.days[1].meals.find(
      (m) => m.mealType === 'breakfast'
    )!;
    expect(
      day2BreakfastAfterFull.items.some((it) => it.stableItemId === addedRiceDay2.stableItemId)
    ).toBe(true);
  });

  it('Fix #2: uses VDD 2025 Bảng 5 energy consistently for child profiles (4y 103cm 17kg -> 1300 kcal) and transitions cleanly across 17/18/19 and 59/60 age boundaries', () => {
    // Repro child profile: 4 years old, 103 cm, 17 kg, male, moderate
    const child4 = makeProfile({
      age: 4,
      biologicalSex: 'male',
      heightCm: 103,
      weightKg: 17,
      targetWeightKg: 17,
      activityLevel: 'moderate',
      mealsPerDay: 4,
    });
    const childPlan = computeNutritionPlan(child4);
    const childVdd = buildVdd2025ProfileRecommendations(child4, childPlan.energy.targetKcal);

    expect(childPlan.safety.isValidInput).toBe(true);
    expect(childPlan.energy.energyBasisSource).toBe('vdd_2025');
    expect(childPlan.energy.targetKcal).toBe(1300);
    expect(childVdd.macros.vddReferenceEnergyKcal).toBe(1300);
    expect(childVdd.macros.energyBasisKcal).toBe(1300);

    // Diary and Meal Planner must use the exact same 1300 kcal and meal budgets must sum to 1300
    const childDiary = createDailyDiary('2026-12-15', child4, childPlan);
    expect(childDiary.nutritionTargetSnapshot.targetEnergy).toBe(1300);
    expect(childDiary.nutritionTargetSnapshot.formulaVersion).toContain('vdd-2025');

    const childMealPlanRes = generateSevenDayMealPlan({
      profile: child4,
      planSummary: childPlan,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(childMealPlanRes.ok).toBe(true);
    expect(childMealPlanRes.mealPlan!.targetSnapshot.targetEnergy).toBe(1300);
    const sumMealKcal = childMealPlanRes.mealPlan!.days[0].meals.reduce(
      (s, m) => s + m.originalTarget.targetEnergyKcal,
      0
    );
    expect(sumMealKcal).toBe(1300);

    // Boundary ages: 17 / 18 / 19 and 59 / 60
    const p17 = makeProfile({ age: 17, heightCm: 170, weightKg: 59, targetWeightKg: 59 });
    const plan17 = computeNutritionPlan(p17);
    expect(plan17.safety.isAdultTargetAge).toBe(false);
    expect(plan17.energy.energyBasisSource).toBe('vdd_2025');
    expect(plan17.energy.targetKcal).toBe(2820); // VDD 2025 Bảng 5: 15–17 Nam vừa = 2820

    const p18 = makeProfile({ age: 18 });
    const plan18 = computeNutritionPlan(p18);
    const vdd18 = buildVdd2025ProfileRecommendations(p18, plan18.energy.targetKcal);
    expect(plan18.safety.isAdultTargetAge).toBe(true);
    expect(plan18.energy.energyBasisSource).toBe('mifflin_st_jeor');
    expect(vdd18.classification.ageBracketId).toBe('18_29');
    expect(vdd18.macros.energyBasisKcal).toBe(plan18.energy.targetKcal);

    const p19 = makeProfile({ age: 19 });
    const plan19 = computeNutritionPlan(p19);
    expect(plan19.safety.isAdultTargetAge).toBe(true);
    expect(plan19.energy.energyBasisSource).toBe('mifflin_st_jeor');

    const p59 = makeProfile({ age: 59, goal: 'lose_weight' });
    const plan59 = computeNutritionPlan(p59);
    expect(plan59.safety.isAdultTargetAge).toBe(true);
    expect(plan59.safety.blockWeightChangeGoal).toBe(false);

    const p60 = makeProfile({ age: 60, goal: 'lose_weight' });
    const plan60 = computeNutritionPlan(p60);
    const vdd60 = buildVdd2025ProfileRecommendations(p60, plan60.energy.targetKcal);
    expect(plan60.safety.isAdultTargetAge).toBe(false);
    expect(plan60.energy.effectiveGoal).toBe('maintain');
    expect(vdd60.classification.ageBracketId).toBe('50_64');
    expect(vdd60.macros.energyBasisKcal).toBe(plan60.energy.targetKcal);
  });

  it('Fix #3: proposed VDD macro grams/pct/kcal match applied targets identically, discloses AMDR conflict before apply, and syncs across diary & meal planner', () => {
    // Repro scenario: target ~1727 kcal with 100 kg body weight -> weight min protein = 93g (21.5%) > VDD AMDR max 20% (86g)
    const profile = makeProfile({
      age: 35,
      biologicalSex: 'male',
      heightCm: 170,
      weightKg: 100,
      targetWeightKg: 80,
      activityLevel: 'sedentary',
      goal: 'lose_weight',
      weightChangeRateKgPerWeek: 0.25,
    });
    const targetKcal = 1727;
    const vddRec = buildVdd2025ProfileRecommendations(profile, targetKcal);

    // Conflict between 93g weight-based minimum and 20% AMDR max (86g) MUST be surfaced explicitly
    expect(vddRec.macros.amdrConflict?.hasConflict).toBe(true);
    expect(vddRec.macros.amdrConflict?.proteinMinGramsByWeight).toBe(93);
    expect(vddRec.macros.amdrConflict?.proteinGramsAtAmdrMax).toBe(86);

    // Proposed grams MUST already equal what calculateMacroTargets produces on Apply (86g P, 247g C, 44g L)
    expect(vddRec.macros.protein.suggestedGrams).toBe(86);
    expect(vddRec.macros.glucid.suggestedGrams).toBe(247);
    expect(vddRec.macros.lipid.suggestedGrams).toBe(44);
    expect(vddRec.macros.applicableMacroOverride).toEqual({
      proteinPercent: 20,
      carbPercent: 57,
      lipidPercent: 23,
    });

    // Apply override to real profile & verify exact parity across computeNutritionPlan -> Diary -> MealPlan
    const basePlan = computeNutritionPlan(profile);
    const appliedProfile: UserProfile = {
      ...profile,
      macroOverride: buildVdd2025ProfileRecommendations(profile, basePlan.energy.targetKcal).macros
        .applicableMacroOverride,
    };
    const vddForBase = buildVdd2025ProfileRecommendations(profile, basePlan.energy.targetKcal);
    const appliedPlan = computeNutritionPlan(appliedProfile);

    expect(appliedPlan.macros.proteinGrams).toBe(vddForBase.macros.protein.suggestedGrams);
    expect(appliedPlan.macros.carbGrams).toBe(vddForBase.macros.glucid.suggestedGrams);
    expect(appliedPlan.macros.lipidGrams).toBe(vddForBase.macros.lipid.suggestedGrams);
    expect(appliedPlan.macros.totalMacroKcal).toBe(vddForBase.macros.totalMacroKcal);

    // Today's diary synced with appliedPlan matches exact day target & sum of meals
    const initialDiary = createDailyDiary('2026-12-15', profile, basePlan);
    const syncedDiary = syncMealsWithProfilePreserveItems(
      syncActiveTodayTargetSnapshot(initialDiary, appliedPlan, '2026-12-15'),
      appliedProfile,
      '2026-12-15'
    );
    expect(syncedDiary.nutritionTargetSnapshot.proteinTarget).toBe(appliedPlan.macros.proteinGrams);
    expect(syncedDiary.nutritionTargetSnapshot.carbohydrateTarget).toBe(appliedPlan.macros.carbGrams);
    expect(syncedDiary.nutritionTargetSnapshot.fatTarget).toBe(appliedPlan.macros.lipidGrams);
    const diaryMealSumP = Math.round(
      syncedDiary.meals.reduce((s, m) => s + m.originalTarget.proteinTargetG, 0) * 10
    ) / 10;
    expect(diaryMealSumP).toBeCloseTo(appliedPlan.macros.proteinGrams, 1);

    // Meal plan updated with appliedPlan matches exact target and surfaces unallocated if all meals skipped
    const mpRes = generateSevenDayMealPlan({
      profile: appliedProfile,
      planSummary: appliedPlan,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(mpRes.ok).toBe(true);
    expect(mpRes.mealPlan!.targetSnapshot.proteinTarget).toBe(appliedPlan.macros.proteinGrams);
    const planMealSumKcal = mpRes.mealPlan!.days[0].meals.reduce(
      (s, m) => s + m.originalTarget.targetEnergyKcal,
      0
    );
    expect(planMealSumKcal).toBe(appliedPlan.energy.targetKcal);

    // Skipping all meals exposes full unallocated nutrients
    let skippedPlan = mpRes.mealPlan!;
    for (const m of skippedPlan.days[0].meals) {
      skippedPlan = skipPlannedMeal({
        mealPlan: skippedPlan,
        date: '2026-12-15',
        mealType: m.mealType,
        mode: 'SMART_BALANCE',
      });
    }
    expect(skippedPlan.days[0].unallocatedNutrients.energyKcal).toBe(appliedPlan.energy.targetKcal);
  });

  it('Fix #4: uses unified VDD 2025 references across Daily, 7/30-day Period Report, and CSV while preserving saved NASEM snapshots and labeling fallbacks & Iron/Zinc options', () => {
    const profile = makeProfile({ age: 28, biologicalSex: 'male', weightKg: 65 });
    const plan = computeNutritionPlan(profile);

    // Custom food with exact 900 mg Calcium, 10 mg Iron, 7 mg Zinc, 100 mg Vit C per 100g
    const ca900Food: Food = {
      id: 'test-ca-900',
      name: 'Bữa chuẩn 900mg Canxi',
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: 500,
        proteinG: 25,
        carbohydrateG: 50,
        fatG: 15,
        fiberG: 5,
        totalSugarG: 5,
        sodiumMg: 500,
      },
      portions: [],
      source: 'test',
      dataVersion: 'test',
      verificationStatus: 'user_custom',
      isCustom: true,
      customMicronutrientsPer100g: {
        calcium: 900,
        iron: 10,
        zinc: 7,
        vitamin_c: 100,
        vitamin_b9: 260,
        sodium: 500,
      },
    };
    const foods = [...FOOD_DATABASE_V2, ca900Food];

    const dates = ['2026-12-13', '2026-12-14', '2026-12-15'];
    const diaries: Record<string, DailyDiary> = {};
    for (const d of dates) {
      let diary = createDailyDiary(d, profile, plan);
      diary = addMealItemToDiary(
        diary,
        'lunch',
        createMealItemFromFood({
          food: ca900Food,
          weightG: 100,
          quantity: 100,
          portionId: null,
          entryMethod: 'manual',
        })
      );
      diary.isComplete = true;
      diaries[d] = diary;
    }

    // Frozen historical snapshot inside each diary is still NASEM 1000 mg
    expect(diaries['2026-12-15'].micronutrientReferenceSnapshot?.references.calcium.target?.value).toBe(
      1000
    );

    // 4A. VDD 2025 mode (default Iron 10%, Zinc medium 30%) -> Daily, 7-day Period, and CSV ALL compare 900 mg vs 800 mg!
    const daySummary = summarizeDailyMicronutrients(diaries['2026-12-15'], foods);
    const vddDaily = compareDailyIntakeWithVdd2025(diaries['2026-12-15'], daySummary, profile, foods, {
      ironBioavailability: '10',
      zincAbsorption: 'medium',
    });
    const dailyCa = vddDaily.items.find((i) => i.nutrientId === 'calcium')!;
    expect(dailyCa.vddTarget.targetValue).toBe(800);
    expect(dailyCa.status).toBe('meets_reference_logged');

    const periodVdd = buildMicronutrientPeriodReport(diaries, '2026-12-15', 7, foods, {
      referenceMode: 'vdd2025',
      profile,
      vddOptions: { ironBioavailability: '10', zincAbsorption: 'medium' },
    });
    expect(periodVdd.referenceMode).toBe('vdd2025');
    expect(periodVdd.referenceSummaryLabel).toContain('Viện Dinh dưỡng VN 2025');
    const periodCaVdd = periodVdd.rows.find((r) => r.nutrient.id === 'calcium')!;
    expect(periodCaVdd.averageEligible).toBe(900);
    expect(periodCaVdd.referenceGroups[0].value).toBe(800);
    expect(periodCaVdd.referenceGroups[0].sourceLabel).toBe('VDD 2025');
    expect(periodCaVdd.trendLabel).toContain('đạt mốc');

    const csvVdd = exportMicronutrientsToCsv(diaries, foods, {
      referenceMode: 'vdd2025',
      profile,
      vddOptions: { ironBioavailability: '10', zincAbsorption: 'medium' },
    });
    const caCsvLine = csvVdd
      .split('\r\n')
      .find((line) => line.startsWith('2026-12-15,') && line.includes(',Canxi,'))!;
    expect(caCsvLine).toContain(',900,1,1,800,RDA,Đạt mốc tham chiếu');
    expect(caCsvLine).toContain('Viện Dinh dưỡng Quốc gia VN (VDD 2025)');
    expect(caCsvLine).toContain('Đối chiếu mới theo VDD 2025');
    expect(caCsvLine).toContain('1000 mg'); // Preserves saved historical NASEM target in history column

    // Historical diary snapshot MUST NOT have been mutated
    expect(diaries['2026-12-15'].micronutrientReferenceSnapshot?.references.calcium.target?.value).toBe(
      1000
    );

    // 4B. Saved-snapshot historical mode -> Period & CSV compare 900 mg vs 1000 mg (NASEM)
    const periodSaved = buildMicronutrientPeriodReport(diaries, '2026-12-15', 7, foods, {
      referenceMode: 'saved_snapshot',
    });
    const periodCaSaved = periodSaved.rows.find((r) => r.nutrient.id === 'calcium')!;
    expect(periodCaSaved.referenceGroups[0].value).toBe(1000);
    expect(periodCaSaved.trendLabel).toContain('thấp hơn');

    const csvSaved = exportMicronutrientsToCsv(diaries, foods, {
      referenceMode: 'saved_snapshot',
    });
    const caCsvSavedLine = csvSaved
      .split('\r\n')
      .find((line) => line.startsWith('2026-12-15,') && line.includes(',Canxi,'))!;
    expect(caCsvSavedLine).toContain(',900,1,1,1000,RDA,');
    expect(caCsvSavedLine).toContain('Theo mốc lịch sử đã lưu (NASEM DRI / WHO v0.3)');

    // 4C. Iron bioavailability (15%) & Zinc absorption (high 50%) stay consistent across Daily, Period, and CSV!
    const highBioOpts = { ironBioavailability: '15' as const, zincAbsorption: 'high' as const };
    const dailyHigh = compareDailyIntakeWithVdd2025(
      diaries['2026-12-15'],
      daySummary,
      profile,
      foods,
      highBioOpts
    );
    expect(dailyHigh.items.find((i) => i.nutrientId === 'iron')?.vddTarget.targetValue).toBe(7.9);
    expect(dailyHigh.items.find((i) => i.nutrientId === 'zinc')?.vddTarget.targetValue).toBe(6.0);

    const periodHigh = buildMicronutrientPeriodReport(diaries, '2026-12-15', 7, foods, {
      referenceMode: 'vdd2025',
      profile,
      vddOptions: highBioOpts,
    });
    expect(periodHigh.rows.find((r) => r.nutrient.id === 'iron')?.referenceGroups[0].value).toBe(7.9);
    expect(periodHigh.rows.find((r) => r.nutrient.id === 'zinc')?.referenceGroups[0].value).toBe(6.0);

    const csvHigh = exportMicronutrientsToCsv(diaries, foods, {
      referenceMode: 'vdd2025',
      profile,
      vddOptions: highBioOpts,
    });
    const feCsvHigh = csvHigh
      .split('\r\n')
      .find((line) => line.startsWith('2026-12-15,') && line.includes(',Sắt,'))!;
    expect(feCsvHigh).toContain(',10,1,1,7.9,RDA,');
    expect(feCsvHigh).toContain('SHK sắt 15%');

    // 4D. Fallback source transparency: Vitamin C UL (NASEM DRI fallback when VDD 2025 sets no UL) & simulated missing VDD primary target
    const vitCLine = csvVdd
      .split('\r\n')
      .find((line) => line.startsWith('2026-12-15,') && line.includes(',Vitamin C,'))!;
    expect(vitCLine).toContain('2000 mg');
    expect(vitCLine).toContain('Nguồn thay thế');

    const fallbackCsv = exportMicronutrientsToCsv(diaries, foods, {
      referenceMode: 'vdd2025',
      profile,
      vddOptions: { missingVddTargetIds: ['calcium'] },
    });
    const fbCaLine = fallbackCsv
      .split('\r\n')
      .find((line) => line.startsWith('2026-12-15,') && line.includes(',Canxi,'))!;
    expect(fbCaLine).toContain(',1000,RDA,');
    expect(fbCaLine).toContain('Nguồn thay thế do thiếu dữ liệu VDD 2025');
  });

  it('Fix #5: keeps daily total, per-meal contributions, and contributors strictly synchronized before/after retrospective estimation and on mixed original+retrospective days', () => {
    const profile = makeProfile({ age: 28, biologicalSex: 'female', weightKg: 54 });
    const plan = computeNutritionPlan(profile);
    const guava = getFoodV2ById('oi-xanh')!; // ~228.3 mg Vitamin C per 100g
    const milk = getFoodV2ById('sua-tuoi-khong-duong')!; // original verified snapshot

    // Repro: historical v0.2 lunch item (100g guava) WITHOUT micronutrientsSnapshot and WITHOUT retrospective enabled
    let oldDiary = createDailyDiary('2026-12-01', profile, plan);
    const legacyGuavaItem = createMealItemFromFood({
      food: guava,
      weightG: 100,
      quantity: 100,
      portionId: null,
      entryMethod: 'search',
    });
    delete legacyGuavaItem.micronutrientsSnapshot;
    oldDiary = addMealItemToDiary(oldDiary, 'lunch', legacyGuavaItem);

    const summaryBefore = summarizeDailyMicronutrients(oldDiary, FOOD_DATABASE_V2);
    const vddBefore = compareDailyIntakeWithVdd2025(oldDiary, summaryBefore, profile, FOOD_DATABASE_V2);
    const vitCBefore = vddBefore.items.find((i) => i.nutrientId === 'vitamin_c')!;

    // BEFORE retrospective: daily total is null (Chưa đủ dữ liệu) AND per-meal contributions MUST be empty (NOT 228.3 mg!)
    expect(vitCBefore.totalKnown).toBeNull();
    expect(vitCBefore.status).toBe('insufficient_data');
    expect(vitCBefore.mealContributions).toHaveLength(0);
    expect(vitCBefore.baseSummary.contributors).toHaveLength(0);

    // Enable opt-in retrospective estimation
    const retroMap = buildRetrospectiveMicronutrientEstimates(oldDiary, FOOD_DATABASE_V2);
    const retroDiary: DailyDiary = {
      ...oldDiary,
      retrospectiveMicronutrientEstimates: retroMap,
    };

    const summaryAfter = summarizeDailyMicronutrients(retroDiary, FOOD_DATABASE_V2);
    const vddAfter = compareDailyIntakeWithVdd2025(retroDiary, summaryAfter, profile, FOOD_DATABASE_V2);
    const vitCAfter = vddAfter.items.find((i) => i.nutrientId === 'vitamin_c')!;

    expect(vitCAfter.totalKnown).toBeCloseTo(228.3, 1);
    expect(vitCAfter.mealContributions).toHaveLength(1);
    expect(vitCAfter.mealContributions[0].mealType).toBe('lunch');
    expect(vitCAfter.mealContributions[0].amount).toBeCloseTo(vitCAfter.totalKnown!, 2);
    expect(vitCAfter.mealContributions[0].hasRetrospectiveData).toBe(true);
    expect(vitCAfter.mealContributions[0].hasEstimatedData).toBe(true);
    expect(vitCAfter.baseSummary.contributors[0].isRetrospective).toBe(true);

    // Mixed day: Breakfast has ORIGINAL verified milk (with snapshot) + Lunch has legacy guava (without snapshot)
    const freshMilkItem = createMealItemFromFood({
      food: milk,
      weightG: 200,
      quantity: 200,
      portionId: null,
      entryMethod: 'search',
    });
    let mixedDiary = addMealItemToDiary(oldDiary, 'breakfast', freshMilkItem);

    // Before retrospective on mixed day: Calcium only reflects breakfast milk (1/2 items), NOT lunch guava!
    const mixedSumBefore = summarizeDailyMicronutrients(mixedDiary, FOOD_DATABASE_V2);
    const mixedVddBefore = compareDailyIntakeWithVdd2025(
      mixedDiary,
      mixedSumBefore,
      profile,
      FOOD_DATABASE_V2
    );
    const mixedCaBefore = mixedVddBefore.items.find((i) => i.nutrientId === 'calcium')!;
    expect(mixedCaBefore.coveredItemCount).toBe(1);
    expect(mixedCaBefore.totalItemCount).toBe(2);
    expect(mixedCaBefore.mealContributions).toHaveLength(1);
    expect(mixedCaBefore.mealContributions[0].mealType).toBe('breakfast');
    expect(mixedCaBefore.mealContributions[0].hasOriginalData).toBe(true);
    expect(mixedCaBefore.mealContributions[0].hasRetrospectiveData).toBe(false);

    // After retrospective on mixed day: BOTH meals appear, sum === totalKnown, original & retrospective flags stay distinct!
    mixedDiary = {
      ...mixedDiary,
      retrospectiveMicronutrientEstimates: buildRetrospectiveMicronutrientEstimates(
        mixedDiary,
        FOOD_DATABASE_V2
      ),
    };
    const mixedSumAfter = summarizeDailyMicronutrients(mixedDiary, FOOD_DATABASE_V2);
    const mixedVddAfter = compareDailyIntakeWithVdd2025(
      mixedDiary,
      mixedSumAfter,
      profile,
      FOOD_DATABASE_V2
    );
    const mixedCaAfter = mixedVddAfter.items.find((i) => i.nutrientId === 'calcium')!;
    expect(mixedCaAfter.coveredItemCount).toBe(2);
    expect(mixedCaAfter.mealContributions).toHaveLength(2);
    const sumMealsCa = mixedCaAfter.mealContributions.reduce((s, m) => s + m.amount, 0);
    expect(sumMealsCa).toBeCloseTo(mixedCaAfter.totalKnown!, 2);
    const bfContrib = mixedCaAfter.mealContributions.find((m) => m.mealType === 'breakfast')!;
    const lunchContrib = mixedCaAfter.mealContributions.find((m) => m.mealType === 'lunch')!;
    expect(bfContrib.hasOriginalData).toBe(true);
    expect(bfContrib.hasRetrospectiveData).toBe(false);
    expect(lunchContrib.hasRetrospectiveData).toBe(true);
    expect(lunchContrib.hasEstimatedData).toBe(true);
  });

  it('Maternal access & unclamped <1500 kcal deficit: allows full access (including meal planner) with warnings for pregnant/breastfeeding women, and displays real deficit kcal below 1500 kcal/day with warnings', () => {
    // 1. Pregnant female (3rd trimester): valid, full meal planner access, VDD +450 kcal added, safety warning kept
    const pregnantFemale = makeProfile({
      age: 29,
      biologicalSex: 'female',
      heightCm: 158,
      weightKg: 56,
      targetWeightKg: 56,
      activityLevel: 'moderate',
      goal: 'lose_weight',
      specialCondition: 'pregnant',
      pregnancyTrimester: 3,
    });
    const pregPlan = computeNutritionPlan(pregnantFemale);
    expect(pregPlan.safety.isValidInput).toBe(true);
    expect(pregPlan.safety.warnings.length).toBeGreaterThan(0);
    expect(pregPlan.energy.effectiveGoal).toBe('maintain');
    expect(pregPlan.energy.deltaKcal).toBe(450);
    expect(pregPlan.energy.targetKcal).toBe(pregPlan.tdee.kcal + 450);

    const pregMealPlan = generateSevenDayMealPlan({
      profile: pregnantFemale,
      planSummary: pregPlan,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(pregMealPlan.ok).toBe(true);
    expect(pregMealPlan.mealPlan!.targetSnapshot.targetEnergy).toBe(pregPlan.energy.targetKcal);

    // Breastfeeding female: valid, full meal planner access, VDD +500 kcal added, safety warning kept
    const lactFemale = makeProfile({
      age: 30,
      biologicalSex: 'female',
      heightCm: 158,
      weightKg: 55,
      targetWeightKg: 55,
      activityLevel: 'moderate',
      specialCondition: 'breastfeeding',
    });
    const lactPlan = computeNutritionPlan(lactFemale);
    expect(lactPlan.safety.isValidInput).toBe(true);
    expect(lactPlan.energy.deltaKcal).toBe(500);
    expect(
      generateSevenDayMealPlan({
        profile: lactFemale,
        planSummary: lactPlan,
        startDate: '2026-12-15',
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: DEFAULT_FOOD_PREFERENCES,
        repetitionMode: 'variety',
      }).ok
    ).toBe(true);

    // Clinical conditions (medical_condition / eating_disorder_risk) remain blocked in meal planner
    const medProfile = makeProfile({ specialCondition: 'medical_condition' });
    expect(
      generateSevenDayMealPlan({
        profile: medProfile,
        planSummary: computeNutritionPlan(medProfile),
        startDate: '2026-12-15',
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: DEFAULT_FOOD_PREFERENCES,
        repetitionMode: 'variety',
      }).ok
    ).toBe(false);

    // 2. Deficit below safety floor: exposes real requested kcal for explanation, adjusts applied target to safe floor, and blocks meal planner creation
    const lowDeficitMale = makeProfile({
      age: 30,
      biologicalSex: 'male',
      heightCm: 165,
      weightKg: 60,
      targetWeightKg: 55,
      activityLevel: 'sedentary', // REE = 1486, TDEE = 1783
      goal: 'lose_weight',
      weightChangeRateKgPerWeek: 0.5, // -500 -> requested 1283 kcal (< 1500!)
    });
    const lowDeficitPlan = computeNutritionPlan(lowDeficitMale);
    expect(lowDeficitPlan.energy.requestedTargetKcal).toBe(lowDeficitPlan.tdee.kcal - 500);
    expect(lowDeficitPlan.energy.targetKcal).toBe(1500); // adjusted to safe floor, NEVER 1283
    expect(lowDeficitPlan.energy.isBelowSafetyFloor).toBe(true);
    expect(lowDeficitPlan.energy.isClampedBySafetyFloor).toBe(true);
    expect(lowDeficitPlan.energy.isBlockedBySafetyFloor).toBe(true);
    expect(lowDeficitPlan.energy.safetyAdjustmentReason).toContain('1.500');
    expect(lowDeficitPlan.safety.warnings.some((w) => w.includes('1.500'))).toBe(true);

    // Meal planner MUST block creating a plan for an unsafe below-floor deficit rate
    const lowDeficitMp = generateSevenDayMealPlan({
      profile: lowDeficitMale,
      planSummary: lowDeficitPlan,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(lowDeficitMp.ok).toBe(false);
    expect(lowDeficitMp.error).toContain('1.500');
  });

  it('Meal Planner planned micronutrients use VDD 2025 (1836/800 mg Ca -> ~230% RDA), respect incomplete coverage, sync Iron 15% & Zinc 50%, and preserve old diary snapshots', () => {
    const profile = makeProfile({ age: 28, biologicalSex: 'male', weightKg: 65 });
    const planSummary = computeNutritionPlan(profile);

    // Keep an existing historical diary with frozen NASEM snapshot (Ca 1000 mg) to verify immutability
    const oldDiary = createDailyDiary('2026-12-10', profile, planSummary);
    expect(oldDiary.micronutrientReferenceSnapshot?.references.calcium.target?.value).toBe(1000);

    // 1. Default VDD 2025 (Iron 10%, Zinc 30%): Calcium target = 800 mg
    const genVdd = generateSevenDayMealPlan({
      profile,
      planSummary,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
      micronutrientReferenceOptions: {
        standard: 'vdd2025',
        vddOptions: { ironBioavailability: '10', zincAbsorption: 'medium' },
      },
    });
    expect(genVdd.ok).toBe(true);
    const mp = genVdd.mealPlan!;
    expect(mp.micronutrientReferenceSnapshot?.references.calcium.target?.value).toBe(800);
    expect(mp.micronutrientReferenceSnapshot?.references.iron.target?.value).toBe(11.9);
    expect(mp.micronutrientReferenceSnapshot?.references.zinc.target?.value).toBe(10);

    // Construct a fully-covered day with exact 1,836 mg Calcium -> must yield ~230% RDA (800 mg VDD 2025)
    const testCa1836Food: Food = {
      id: 'test-planner-ca-1836',
      name: 'Món test Canxi 1836mg',
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: 400,
        proteinG: 20,
        carbohydrateG: 40,
        fatG: 15,
        fiberG: 3,
        totalSugarG: 2,
        sodiumMg: 400,
      },
      portions: [],
      source: 'test',
      dataVersion: 'test',
      verificationStatus: 'user_custom',
      isCustom: true,
      customMicronutrientsPer100g: {
        calcium: 1836,
        iron: 11.9,
        zinc: 10,
      },
    };
    const singleItemDay = {
      ...mp.days[0],
      meals: mp.days[0].meals.map((m, idx) =>
        idx === 0
          ? {
              ...m,
              items: [
                {
                  ...m.items[0],
                  foodId: testCa1836Food.id,
                  micronutrientsSnapshot: {
                    calcium: {
                      amount: 1836,
                      unit: 'mg',
                      status: 'verified' as const,
                      sourceId: 'test',
                      recordId: 'TEST:CA',
                    },
                    iron: {
                      amount: 7.9,
                      unit: 'mg',
                      status: 'verified' as const,
                      sourceId: 'test',
                      recordId: 'TEST:FE',
                    },
                    zinc: {
                      amount: 6,
                      unit: 'mg',
                      status: 'verified' as const,
                      sourceId: 'test',
                      recordId: 'TEST:ZN',
                    },
                  },
                },
              ],
            }
          : { ...m, items: [] }
      ),
    };
    const sumFull = summarizeMealPlanDay(singleItemDay, ['calcium', 'iron', 'zinc']);
    const caFull = sumFull.micronutrients.highlights.find((h) => h.nutrientId === 'calcium')!;
    expect(caFull.totalKnown).toBe(1836);
    expect(caFull.refValue).toBe(800);
    expect(caFull.refKind).toBe('RDA');
    expect(caFull.refSourceLabel).toBe('VDD 2025');
    expect(caFull.percentOfRef).toBe(230); // Math.round(1836 / 800 * 100) = 230

    // Incomplete coverage: add 1 item missing Calcium -> totalKnown still 1836, covered 1/2, percentOfRef MUST be null!
    const partialDay = {
      ...singleItemDay,
      meals: singleItemDay.meals.map((m, idx) =>
        idx === 1
          ? {
              ...m,
              items: [
                {
                  ...singleItemDay.meals[0].items[0],
                  stableItemId: 'missing_ca_item',
                  micronutrientsSnapshot: {},
                },
              ],
            }
          : m
      ),
    };
    const sumPartial = summarizeMealPlanDay(partialDay, ['calcium']);
    const caPartial = sumPartial.micronutrients.highlights.find((h) => h.nutrientId === 'calcium')!;
    expect(caPartial.totalKnown).toBe(1836);
    expect(caPartial.coveredItemCount).toBe(1);
    expect(caPartial.totalItemCount).toBe(2);
    expect(caPartial.percentOfRef).toBeNull();

    // 2. Switch Iron bioavailability -> 15% (7.9 mg) & Zinc absorption -> 50% high (6.0 mg)
    const highBioRefOptions = {
      standard: 'vdd2025' as const,
      vddOptions: { ironBioavailability: '15' as const, zincAbsorption: 'high' as const },
    };
    const outdated = isMealPlanOutdatedVsProfile(
      mp,
      planSummary,
      profile,
      DEFAULT_FOOD_PREFERENCES,
      highBioRefOptions
    );
    expect(outdated.isOutdated).toBe(true);
    expect(outdated.reasons.some((r) => r.includes('Chuẩn đối chiếu vi chất'))).toBe(true);

    const genHighBio = generateSevenDayMealPlan({
      profile,
      planSummary,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
      micronutrientReferenceOptions: highBioRefOptions,
    });
    expect(genHighBio.ok).toBe(true);
    const vddRecHigh = buildVdd2025ProfileRecommendations(
      profile,
      planSummary.energy.targetKcal,
      highBioRefOptions.vddOptions
    );
    expect(genHighBio.mealPlan!.micronutrientReferenceSnapshot?.references.iron.target?.value).toBe(
      vddRecHigh.trackedMicronutrients.iron.targetValue // 7.9
    );
    expect(genHighBio.mealPlan!.micronutrientReferenceSnapshot?.references.zinc.target?.value).toBe(
      vddRecHigh.trackedMicronutrients.zinc.targetValue // 6.0
    );

    // Historical diary snapshot remains untouched
    expect(oldDiary.micronutrientReferenceSnapshot?.references.calcium.target?.value).toBe(1000);
  });

  it('Copy Summary (buildNutritionSummaryText) uses VDD 2025 Bảng 5 without REE Mifflin-St Jeor for 4y child, and preserves REE Mifflin-St Jeor for adults', () => {
    // Child 4y, male, 103 cm, 17 kg, moderate
    const child4 = makeProfile({
      name: 'Bé Bi',
      age: 4,
      biologicalSex: 'male',
      heightCm: 103,
      weightKg: 17,
      targetWeightKg: 17,
      activityLevel: 'moderate',
    });
    const childPlan = computeNutritionPlan(child4);
    const childPortions = calculateDailyPortions({
      macros: childPlan.macros,
      targetKcal: childPlan.energy.targetKcal,
      waterRecommendedMl: childPlan.limits.waterRecommendedMl,
    });
    const childMeals = calculateMealDistribution({
      mealsPerDay: child4.mealsPerDay,
      macros: childPlan.macros,
      dailyTargetKcal: childPlan.energy.targetKcal,
      dailyPortions: childPortions,
    });
    const childSummary = buildNutritionSummaryText(child4, childPlan, childPortions, childMeals);
    expect(childSummary).toContain('Mốc năng lượng tham khảo (VDD 2025, Bảng 5): 1.300 kcal/ngày');
    expect(childSummary).toContain('Năng lượng mục tiêu áp dụng: 1.300 kcal/ngày');
    expect(childSummary).not.toContain('Mifflin-St Jeor');
    expect(childSummary).not.toContain('REE');
    expect(childSummary).not.toContain('799');

    // Healthy adult 28y, male, 170 cm, 65 kg, moderate -> MUST retain REE Mifflin-St Jeor
    const adult28 = makeProfile({
      name: 'Anh Minh',
      age: 28,
      biologicalSex: 'male',
      heightCm: 170,
      weightKg: 65,
      targetWeightKg: 65,
      activityLevel: 'moderate',
    });
    const adultPlan = computeNutritionPlan(adult28);
    const adultPortions = calculateDailyPortions({
      macros: adultPlan.macros,
      targetKcal: adultPlan.energy.targetKcal,
      waterRecommendedMl: adultPlan.limits.waterRecommendedMl,
    });
    const adultMeals = calculateMealDistribution({
      mealsPerDay: adult28.mealsPerDay,
      macros: adultPlan.macros,
      dailyTargetKcal: adultPlan.energy.targetKcal,
      dailyPortions: adultPortions,
    });
    const adultSummary = buildNutritionSummaryText(adult28, adultPlan, adultPortions, adultMeals);
    expect(adultSummary).toContain('REE (Mifflin-St Jeor): 1.578 kcal/ngày');
    expect(adultSummary).toContain('TDEE (Duy trì): 2.446 kcal/ngày');
    expect(adultSummary).toContain('Năng lượng mục tiêu: 2.446 kcal/ngày');
  });

  it('QA Fix #1: blocks 368 kcal unsafe rate (59y F, 150cm, 45kg, sedentary, -0.75kg/wk) from applied target, Diary, Meal Planner & Copy Summary while keeping valid profiles working', () => {
    const f59 = makeProfile({
      name: 'Cô Lan',
      age: 59,
      biologicalSex: 'female',
      heightCm: 150,
      weightKg: 45,
      targetWeightKg: 42,
      activityLevel: 'sedentary',
      goal: 'lose_weight',
      weightChangeRateKgPerWeek: 0.75,
    });
    const plan59 = computeNutritionPlan(f59);

    expect(plan59.tdee.kcal).toBe(1118);
    expect(plan59.energy.requestedTargetKcal).toBe(368);
    expect(plan59.energy.targetKcal).toBe(1118); // Adjusted to safe maintenance TDEE, NEVER 368
    expect(plan59.energy.deltaKcal).toBe(0);
    expect(plan59.energy.effectiveGoal).toBe('maintain');
    expect(plan59.energy.selectedRateKgPerWeek).toBeNull();
    expect(plan59.energy.isBelowSafetyFloor).toBe(true);
    expect(plan59.energy.isClampedBySafetyFloor).toBe(true);
    expect(plan59.energy.isBlockedBySafetyFloor).toBe(true);
    expect(plan59.energy.safetyAdjustmentReason).toContain('368');
    expect(plan59.energy.safetyAdjustmentReason).toContain('1.118');

    // Diary uses safe applied target (1118 kcal), NOT 368, and still allows logging real food
    const diary59 = createDailyDiary('2026-12-15', f59, plan59);
    expect(diary59.nutritionTargetSnapshot.targetEnergy).toBe(1118);
    const diaryWithFood = addMealItemToDiary(
      diary59,
      'lunch',
      createMealItemFromFood({
        food: getFoodV2ById('com-trang')!,
        weightG: 150,
        quantity: 150,
        portionId: null,
        entryMethod: 'search',
      })
    );
    expect(diaryWithFood.meals.find((m) => m.mealType === 'lunch')?.items).toHaveLength(1);

    // Meal planner creation MUST be blocked under the unsafe rate
    const blockedMp = generateSevenDayMealPlan({
      profile: f59,
      planSummary: plan59,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(blockedMp.ok).toBe(false);
    expect(blockedMp.error).toContain('368');

    // Copy summary uses 1.118 kcal (0 kcal) and applied goal label "Duy trì", NOT "Giảm cân" or 368 kcal as target
    const portions59 = calculateDailyPortions({
      macros: plan59.macros,
      targetKcal: plan59.energy.targetKcal,
      waterRecommendedMl: plan59.limits.waterRecommendedMl,
    });
    const meals59 = calculateMealDistribution({
      mealsPerDay: f59.mealsPerDay,
      macros: plan59.macros,
      dailyTargetKcal: plan59.energy.targetKcal,
      dailyPortions: portions59,
    });
    const copied59 = buildNutritionSummaryText(f59, plan59, portions59, meals59);
    expect(copied59).toContain('Mục tiêu áp dụng: Duy trì');
    expect(copied59).not.toContain('Mục tiêu áp dụng: Giảm cân');
    expect(copied59).toContain('Năng lượng mục tiêu: 1.118 kcal/ngày (0 kcal)');
    expect(copied59).not.toContain('Năng lượng mục tiêu: 368 kcal/ngày');
    const [copied59MainBody, copied59WarningsSection = ''] = copied59.split(
      '--- LƯU Ý & CẢNH BÁO AN TOÀN ---'
    );
    expect(copied59MainBody).not.toContain('368');
    expect(copied59WarningsSection).toContain('368 kcal/ngày');

    // Safety-floor clamped profile that STILL stays below TDEE keeps effectiveGoal = 'lose_weight' and label "Giảm cân"
    const clampedDeficitMale = makeProfile({
      age: 30,
      biologicalSex: 'male',
      heightCm: 165,
      weightKg: 60,
      targetWeightKg: 55,
      activityLevel: 'sedentary', // REE = 1486, TDEE = 1783
      goal: 'lose_weight',
      weightChangeRateKgPerWeek: 0.5, // requested 1283 < 1500, clamped to 1500 (< 1783 TDEE -> still deficit -283)
    });
    const clampedDeficitPlan = computeNutritionPlan(clampedDeficitMale);
    expect(clampedDeficitPlan.energy.effectiveGoal).toBe('lose_weight');
    expect(clampedDeficitPlan.energy.targetKcal).toBe(1500);
    expect(clampedDeficitPlan.energy.deltaKcal).toBe(-283);
    const clampedPortions = calculateDailyPortions({
      macros: clampedDeficitPlan.macros,
      targetKcal: clampedDeficitPlan.energy.targetKcal,
      waterRecommendedMl: clampedDeficitPlan.limits.waterRecommendedMl,
    });
    const clampedMeals = calculateMealDistribution({
      mealsPerDay: clampedDeficitMale.mealsPerDay,
      macros: clampedDeficitPlan.macros,
      dailyTargetKcal: clampedDeficitPlan.energy.targetKcal,
      dailyPortions: clampedPortions,
    });
    const copiedClampedDeficit = buildNutritionSummaryText(
      clampedDeficitMale,
      clampedDeficitPlan,
      clampedPortions,
      clampedMeals
    );
    expect(copiedClampedDeficit).toContain('Mục tiêu áp dụng: Giảm cân');
    expect(copiedClampedDeficit).toContain('Năng lượng mục tiêu: 1.500 kcal/ngày (-283 kcal)');

    // Valid healthy weight-loss profile still creates a 7-day meal plan normally and exports "Mục tiêu áp dụng: Giảm cân"
    const validAdult = makeProfile({ goal: 'lose_weight', weightChangeRateKgPerWeek: 0.5 });
    const validPlan = computeNutritionPlan(validAdult);
    expect(validPlan.energy.effectiveGoal).toBe('lose_weight');
    expect(validPlan.energy.isBlockedBySafetyFloor).toBe(false);
    expect(validPlan.energy.isBelowSafetyFloor).toBe(false);
    expect(validPlan.energy.isClampedBySafetyFloor).toBe(false);
    const validPortions = calculateDailyPortions({
      macros: validPlan.macros,
      targetKcal: validPlan.energy.targetKcal,
      waterRecommendedMl: validPlan.limits.waterRecommendedMl,
    });
    const validMeals = calculateMealDistribution({
      mealsPerDay: validAdult.mealsPerDay,
      macros: validPlan.macros,
      dailyTargetKcal: validPlan.energy.targetKcal,
      dailyPortions: validPortions,
    });
    const copiedValid = buildNutritionSummaryText(validAdult, validPlan, validPortions, validMeals);
    expect(copiedValid).toContain('Mục tiêu áp dụng: Giảm cân');
    expect(copiedValid).toContain(
      `Năng lượng mục tiêu: ${validPlan.energy.targetKcal.toLocaleString('vi-VN')} kcal/ngày (-500 kcal)`
    );
    const validMp = generateSevenDayMealPlan({
      profile: validAdult,
      planSummary: validPlan,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(validMp.ok).toBe(true);
  });

  it('QA Fix #2: restoring a skipped meal filters out violating locked/regular/excluded items, preserves safe locked & logged items, and recalculates meal budgets accurately', () => {
    const profile = makeProfile();
    const planSummary = computeNutritionPlan(profile);
    const yogurt = getFoodV2ById('sua-chua-khong-duong')!;
    const milk = getFoodV2ById('sua-tuoi-khong-duong')!;
    const rice = getFoodV2ById('com-trang')!;
    const egg = getFoodV2ById('trung-ga-luoc')!;

    const baseGen = generateSevenDayMealPlan({
      profile,
      planSummary,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    let mp = baseGen.mealPlan!;
    const d1 = mp.days[0].date;

    // Clear Day 1 afternoon_snack items and add: locked yogurt, regular milk, locked rice, regular egg (excluded later), and logged yogurt
    const snackMeal = mp.days[0].meals.find((m) => m.mealType === 'afternoon_snack')!;
    mp = {
      ...mp,
      days: mp.days.map((d, idx) =>
        idx === 0
          ? {
              ...d,
              meals: d.meals.map((m) =>
                m.mealType === 'afternoon_snack' ? { ...m, items: [] } : m
              ),
            }
          : d
      ),
    };
    mp = addFoodToPlannedMeal({ mealPlan: mp, date: d1, mealType: 'afternoon_snack', food: yogurt, weightG: 100 }).mealPlan!;
    mp = addFoodToPlannedMeal({ mealPlan: mp, date: d1, mealType: 'afternoon_snack', food: milk, weightG: 150 }).mealPlan!;
    mp = addFoodToPlannedMeal({ mealPlan: mp, date: d1, mealType: 'afternoon_snack', food: rice, weightG: 100 }).mealPlan!;
    mp = addFoodToPlannedMeal({ mealPlan: mp, date: d1, mealType: 'afternoon_snack', food: egg, weightG: 50 }).mealPlan!;
    mp = addFoodToPlannedMeal({ mealPlan: mp, date: d1, mealType: 'afternoon_snack', food: yogurt, weightG: 100 }).mealPlan!;

    const snackItems = mp.days[0].meals.find((m) => m.mealType === 'afternoon_snack')!.items;
    const lockedYogurtId = snackItems[0].stableItemId;
    const lockedRiceId = snackItems[2].stableItemId;
    const loggedYogurtId = snackItems[4].stableItemId;
    expect(snackMeal).toBeDefined();

    mp = toggleLockPlannedItem(mp, d1, 'afternoon_snack', lockedYogurtId);
    mp = toggleLockPlannedItem(mp, d1, 'afternoon_snack', lockedRiceId);
    mp = markPlannedItemLinkedToDiary({
      mealPlan: mp,
      date: d1,
      mealType: 'afternoon_snack',
      stableItemId: loggedYogurtId,
      diaryEntryId: 'diary_logged_yogurt_restore_test',
    });

    // Skip afternoon_snack
    mp = skipPlannedMeal({ mealPlan: mp, date: d1, mealType: 'afternoon_snack', mode: 'SMART_BALANCE' });

    // Enable dairy_free + exclude egg
    const newPrefs = {
      ...DEFAULT_FOOD_PREFERENCES,
      dietaryPreferences: ['dairy_free'],
      excludedFoodIds: [egg.id],
    };

    // Case 2A: Restore IMMEDIATELY after changing filters (before plan regen)
    const immediateRestore = restorePlannedMealWithFeedback({
      mealPlan: mp,
      date: d1,
      mealType: 'afternoon_snack',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: newPrefs,
    });
    const restoredItemsA = immediateRestore.restoredMeal!.items;
    // Unlogged locked yogurt, regular milk, and excluded egg MUST be removed
    expect(immediateRestore.removedItems).toHaveLength(3);
    expect(restoredItemsA.some((i) => i.stableItemId === lockedYogurtId)).toBe(false);
    expect(restoredItemsA.some((i) => i.foodId === milk.id)).toBe(false);
    expect(restoredItemsA.some((i) => i.foodId === egg.id)).toBe(false);
    // Safe locked rice kept & still locked; logged yogurt kept with historical diaryEntryId
    const keptRice = restoredItemsA.find((i) => i.stableItemId === lockedRiceId)!;
    expect(keptRice).toBeDefined();
    expect(keptRice.locked).toBe(true);
    const keptLogged = restoredItemsA.find((i) => i.stableItemId === loggedYogurtId)!;
    expect(keptLogged).toBeDefined();
    expect(keptLogged.diaryEntryId).toBe('diary_logged_yogurt_restore_test');
    // Meal budgets sum cleanly to daily target with 0 unallocated
    const restoredDayA = immediateRestore.mealPlan.days[0];
    expect(restoredDayA.unallocatedNutrients.energyKcal).toBe(0);
    const sumMealTargetsA = restoredDayA.meals.reduce((s, m) => s + m.targetSnapshot.targetEnergyKcal, 0);
    expect(sumMealTargetsA).toBe(restoredDayA.targetSnapshot.targetEnergy);

    // Case 2B: Regenerate 7 days FIRST while snack is skipped, THEN restore -> yogurt STILL removed!
    const regenWhileSkipped = generateSevenDayMealPlan({
      profile,
      planSummary,
      startDate: mp.startDate,
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: newPrefs,
      repetitionMode: 'variety',
      existingPlan: mp,
    });
    expect(regenWhileSkipped.ok).toBe(true);
    const restoreAfterRegen = restorePlannedMealWithFeedback({
      mealPlan: regenWhileSkipped.mealPlan!,
      date: d1,
      mealType: 'afternoon_snack',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: newPrefs,
    });
    expect(
      restoreAfterRegen.restoredMeal!.items.some((i) => i.stableItemId === lockedYogurtId)
    ).toBe(false);
    expect(
      restoreAfterRegen.restoredMeal!.items.some((i) => i.stableItemId === lockedRiceId)
    ).toBe(true);

    // Case 2C: Restored meal with ONLY violating items -> 0 items left, needsMoreFoods = true, budgets recalculated cleanly
    let onlyYogurtMp = mp;
    onlyYogurtMp = {
      ...onlyYogurtMp,
      days: onlyYogurtMp.days.map((d, idx) =>
        idx === 0
          ? {
              ...d,
              meals: d.meals.map((m) =>
                m.mealType === 'afternoon_snack'
                  ? { ...m, items: m.items.filter((i) => i.stableItemId === lockedYogurtId) }
                  : m
              ),
            }
          : d
      ),
    };
    const emptyRestore = restorePlannedMealWithFeedback({
      mealPlan: onlyYogurtMp,
      date: d1,
      mealType: 'afternoon_snack',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: newPrefs,
    });
    expect(emptyRestore.restoredMeal!.items).toHaveLength(0);
    expect(emptyRestore.restoredMeal!.needsMoreFoods).toBe(true);
    expect(emptyRestore.mealPlan.days[0].unallocatedNutrients.energyKcal).toBe(0);
  });

  it('QA Fix #3: synchronizes fluidOrElectrolyteRestriction across Daily VDD, Period 7-day, CSV, and Meal Planner (detecting outdated plans, suppressing stale refs, and restoring cleanly when toggled off)', () => {
    const baseProfile = makeProfile({ age: 28, biologicalSex: 'male', weightKg: 65, fluidOrElectrolyteRestriction: false });
    const basePlan = computeNutritionPlan(baseProfile);

    // 1. Create a 7-day meal plan BEFORE restriction is turned on (VDD 2025 eligible: true)
    const planBefore = generateSevenDayMealPlan({
      profile: baseProfile,
      planSummary: basePlan,
      startDate: '2026-12-15',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
      micronutrientReferenceOptions: { standard: 'vdd2025' },
    }).mealPlan!;
    expect(planBefore.micronutrientReferenceSnapshot?.eligible).toBe(true);

    // Log a day with 2,200 mg Sodium BEFORE restriction (frozen historical snapshot has WHO 2000 mg)
    const saltyFood: Food = {
      id: 'test-na-2200',
      name: 'Bữa 2200mg Natri',
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: 450,
        proteinG: 20,
        carbohydrateG: 50,
        fatG: 15,
        fiberG: 3,
        totalSugarG: 2,
        sodiumMg: 2200,
      },
      portions: [],
      source: 'test',
      dataVersion: 'test',
      verificationStatus: 'user_custom',
      isCustom: true,
      customMicronutrientsPer100g: { sodium: 2200, calcium: 850 },
    };
    const foods = [...FOOD_DATABASE_V2, saltyFood];
    const dates = ['2026-12-13', '2026-12-14', '2026-12-15'];
    const diaries: Record<string, DailyDiary> = {};
    for (const dt of dates) {
      let d = createDailyDiary(dt, baseProfile, basePlan);
      d = addMealItemToDiary(
        d,
        'lunch',
        createMealItemFromFood({
          food: saltyFood,
          weightG: 100,
          quantity: 100,
          portionId: null,
          entryMethod: 'manual',
        })
      );
      d.isComplete = true;
      diaries[dt] = d;
    }

    // 2. Turn ON fluidOrElectrolyteRestriction
    const restrictedProfile: UserProfile = {
      ...baseProfile,
      fluidOrElectrolyteRestriction: true,
    };
    const restrictedPlan = computeNutritionPlan(restrictedProfile);

    // 2A. Daily VDD 2025 view: keeps 2,200 mg Sodium recorded, disables references (no percent, no delta, no above_guideline_limit!)
    const daySum = summarizeDailyMicronutrients(diaries['2026-12-15'], foods);
    const vddDailyRestricted = compareDailyIntakeWithVdd2025(
      diaries['2026-12-15'],
      daySum,
      restrictedProfile,
      foods
    );
    expect(vddDailyRestricted.eligibleForReferences).toBe(false);
    const naDaily = vddDailyRestricted.items.find((i) => i.nutrientId === 'sodium')!;
    expect(naDaily.totalKnown).toBe(2200);
    expect(naDaily.percentOfVdd).toBeNull();
    expect(naDaily.deltaToTarget).toBeNull();
    expect(naDaily.status).toBe('reference_disabled');

    // 2B. Period 7-day report & CSV under VDD 2025 match Daily (2,200 mg shown, automatic targets disabled, historical snapshot preserved)
    const periodRestricted = buildMicronutrientPeriodReport(diaries, '2026-12-15', 7, foods, {
      referenceMode: 'vdd2025',
      profile: restrictedProfile,
    });
    const naPeriod = periodRestricted.rows.find((r) => r.nutrient.id === 'sodium')!;
    expect(naPeriod.averageEligible).toBe(2200);
    expect(naPeriod.referenceGroups).toHaveLength(0);
    expect(naPeriod.trendLabel).toContain('tắt mốc tự động');

    const csvRestricted = exportMicronutrientsToCsv(diaries, foods, {
      referenceMode: 'vdd2025',
      profile: restrictedProfile,
    });
    const naCsvRestricted = csvRestricted
      .split('\r\n')
      .find((line) => line.startsWith('2026-12-15,') && line.includes(',Natri,'))!;
    expect(naCsvRestricted).toContain(',2200,1,1,,,Đã ghi nhận (tắt mốc tự động)');
    expect(naCsvRestricted).toContain('tắt mốc tự động theo chỉ định hạn chế dịch/điện giải');
    expect(naCsvRestricted).toContain('2000 mg'); // Preserves original saved historical snapshot!

    // 2C. Meal Planner MUST detect outdated reference snapshot immediately when restriction is toggled ON
    const outdatedOn = isMealPlanOutdatedVsProfile(
      planBefore,
      restrictedPlan,
      restrictedProfile,
      DEFAULT_FOOD_PREFERENCES,
      { standard: 'vdd2025' }
    );
    expect(outdatedOn.isOutdated).toBe(true);
    expect(outdatedOn.reasons.some((r) => r.includes('hạn chế dịch/điện giải'))).toBe(true);

    // Even BEFORE updating plan, passing restricted snapshot suppresses stale population % evaluations
    const restrictedRefSnap = resolveMealPlanMicronutrientReferenceSnapshot(restrictedProfile, {
      standard: 'vdd2025',
    });
    const daySumBeforeUpdate = summarizeMealPlanDay(
      planBefore.days[0],
      ['sodium', 'calcium'],
      restrictedRefSnap
    );
    for (const h of daySumBeforeUpdate.micronutrients.highlights) {
      expect(h.refValue).toBeNull();
      expect(h.percentOfRef).toBeNull();
    }

    // After updating plan (and single-day/single-meal regen), plan snapshot has eligible: false
    const planAfterOn = generateSevenDayMealPlan({
      profile: restrictedProfile,
      planSummary: restrictedPlan,
      startDate: planBefore.startDate,
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
      existingPlan: planBefore,
      micronutrientReferenceOptions: { standard: 'vdd2025' },
    }).mealPlan!;
    expect(planAfterOn.micronutrientReferenceSnapshot?.eligible).toBe(false);

    const dayRegenAfterOn = regenerateMealPlanDayWithFeedback({
      mealPlan: planBefore,
      date: planBefore.days[0].date,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      micronutrientReferenceSnapshot: restrictedRefSnap,
    });
    expect(dayRegenAfterOn.mealPlan.days[0].micronutrientReferenceSnapshot?.eligible).toBe(false);

    // 3. Turn OFF fluidOrElectrolyteRestriction -> outdated detected again & VDD 2025 targets restored cleanly!
    const outdatedOff = isMealPlanOutdatedVsProfile(
      planAfterOn,
      basePlan,
      baseProfile,
      DEFAULT_FOOD_PREFERENCES,
      { standard: 'vdd2025' }
    );
    expect(outdatedOff.isOutdated).toBe(true);

    const vddDailyRestored = compareDailyIntakeWithVdd2025(
      diaries['2026-12-15'],
      daySum,
      baseProfile,
      foods
    );
    expect(vddDailyRestored.eligibleForReferences).toBe(true);
    expect(vddDailyRestored.items.find((i) => i.nutrientId === 'sodium')?.status).toBe(
      'above_guideline_limit'
    );
    // Original historical diary snapshot was NEVER mutated
    expect(diaries['2026-12-15'].micronutrientReferenceSnapshot?.references.sodium.target?.value).toBe(
      2000
    );
  });
});
