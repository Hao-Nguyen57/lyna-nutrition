import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import {
  addMealItemToDiary,
  completeMealInDiary,
  createDailyDiary,
  createMealItemFromFood,
  restoreMealInDiary,
  skipMealInDiary,
  summarizeDailyDiary,
  syncActiveTodayTargetSnapshot,
  syncMealsWithProfilePreserveItems,
} from '../lib/diary/diaryEngine';
import { generateFoodRecommendations } from '../lib/diary/recommendationEngine';
import {
  applyRedistributionToDiary,
  computeMealRedistribution,
} from '../lib/diary/redistributionEngine';
import {
  calculateDailyPortions,
  calculateMealDistribution,
  computeNutritionPlan,
} from '../lib/nutrition';
import { DEFAULT_USER_PROFILE } from '../services/storage';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';

function makeProfile(patch: Partial<UserProfile> = {}): UserProfile {
  return {
    ...DEFAULT_USER_PROFILE,
    ...patch,
  };
}

describe('v0.2 Consistency Regression Suite (Issues #1 - #7)', () => {
  it('#1. Card targets and Redistribution table match identically on clean day and across 3-6 meals, skip/restore, and modes', () => {
    for (const mealsPerDay of [3, 4, 5, 6] as const) {
      const profile = makeProfile({ mealsPerDay });
      const plan = computeNutritionPlan(profile);
      let diary = createDailyDiary('2026-12-08', profile, plan);
      diary = applyRedistributionToDiary(diary, { foods: FOOD_DATABASE_V2 });

      const redist = diary.redistribution!;
      // On clean day (0 items, 0 skipped, SMART_BALANCE), adjustedDistribution === originalDistribution
      for (const meal of diary.meals) {
        const cardTarget = meal.adjustedTarget ?? meal.originalTarget;
        const tableTarget = redist.adjustedDistribution[meal.mealType];
        expect(cardTarget.targetEnergyKcal).toBe(tableTarget.targetEnergyKcal);
        expect(cardTarget.proteinTargetG).toBe(tableTarget.proteinTargetG);
        expect(cardTarget.carbohydrateTargetG).toBe(tableTarget.carbohydrateTargetG);
        expect(cardTarget.fatTargetG).toBe(tableTarget.fatTargetG);
      }

      // Skip first meal -> card target and table target still match identically
      diary = skipMealInDiary(diary, 'breakfast');
      diary = applyRedistributionToDiary(diary, { foods: FOOD_DATABASE_V2 });
      for (const meal of diary.meals) {
        if (meal.status !== 'SKIPPED') {
          const cardTarget = meal.adjustedTarget ?? meal.originalTarget;
          const tableTarget = diary.redistribution!.adjustedDistribution[meal.mealType];
          expect(cardTarget.targetEnergyKcal).toBe(tableTarget.targetEnergyKcal);
          expect(cardTarget.proteinTargetG).toBe(tableTarget.proteinTargetG);
        }
      }

      // Switch to MAIN_MEAL_PRIORITY -> card and table stay synchronized
      diary = applyRedistributionToDiary(diary, {
        foods: FOOD_DATABASE_V2,
        mode: 'MAIN_MEAL_PRIORITY',
      });
      for (const meal of diary.meals) {
        if (meal.status !== 'SKIPPED') {
          const cardTarget = meal.adjustedTarget ?? meal.originalTarget;
          const tableTarget = diary.redistribution!.adjustedDistribution[meal.mealType];
          expect(cardTarget.targetEnergyKcal).toBe(tableTarget.targetEnergyKcal);
        }
      }

      // Restore breakfast & switch back to SMART_BALANCE -> back to exact original
      diary = restoreMealInDiary(diary, 'breakfast');
      diary = applyRedistributionToDiary(diary, {
        foods: FOOD_DATABASE_V2,
        mode: 'SMART_BALANCE',
      });
      for (const meal of diary.meals) {
        expect(meal.adjustedTarget).toBeNull();
        expect(diary.redistribution!.adjustedDistribution[meal.mealType].targetEnergyKcal).toBe(
          meal.originalTarget.targetEnergyKcal
        );
      }
    }
  });

  it('#2. Custom slider edge (100% into afternoon snack) keeps 4-4-9 kcal/macro consistency and transparent unallocated nutrients', () => {
    const profile = makeProfile({ mealsPerDay: 4 });
    const plan = computeNutritionPlan(profile);
    const diary = createDailyDiary('2026-12-08', profile, plan);

    const redist = computeMealRedistribution(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: {
        breakfast: 0,
        lunch: 0,
        afternoon_snack: 100,
        dinner: 0,
      },
    });

    const snack = redist.adjustedDistribution.afternoon_snack;
    expect(snack.targetEnergyKcal).toBe(520);

    // 4-4-9 check for snack macros MUST match 520 kcal within ±4 kcal (NOT 714 kcal!)
    const snackMacroKcal =
      snack.proteinTargetG * 4 + snack.carbohydrateTargetG * 4 + snack.fatTargetG * 9;
    expect(Math.abs(snackMacroKcal - snack.targetEnergyKcal)).toBeLessThanOrEqual(4);

    // Unallocated nutrients must account for exact remainder of kcal, P, C, F
    expect(snack.targetEnergyKcal + redist.unallocatedNutrients.energyKcal).toBe(
      plan.energy.targetKcal
    );
    expect(
      Math.abs(
        snack.proteinTargetG +
          redist.unallocatedNutrients.proteinG -
          plan.macros.proteinGrams
      )
    ).toBeLessThanOrEqual(0.2);
    expect(
      Math.abs(
        snack.carbohydrateTargetG +
          redist.unallocatedNutrients.carbohydrateG -
          plan.macros.carbGrams
      )
    ).toBeLessThanOrEqual(0.2);
    expect(
      Math.abs(
        snack.fatTargetG + redist.unallocatedNutrients.fatG - plan.macros.lipidGrams
      )
    ).toBeLessThanOrEqual(0.2);
  });

  it('#3. Completing breakfast with 200g rice (260 kcal) keeps table total = 2446 kcal (260 actual + 2186 remaining), never 2798 kcal', () => {
    const profile = makeProfile({ mealsPerDay: 4 }); // target 2446 kcal
    const plan = computeNutritionPlan(profile);
    let diary = createDailyDiary('2026-12-08', profile, plan);

    const rice = getFoodV2ById('com-trang')!;
    diary = addMealItemToDiary(
      diary,
      'breakfast',
      createMealItemFromFood({
        food: rice,
        weightG: 200, // 260 kcal
        quantity: 200,
        portionId: null,
        entryMethod: 'search',
      })
    );
    diary = completeMealInDiary(diary, 'breakfast');
    diary = applyRedistributionToDiary(diary, { foods: FOOD_DATABASE_V2 });

    const redist = diary.redistribution!;
    expect(redist.remainingNutrients.energyKcal).toBe(plan.energy.targetKcal - 260);

    // Original breakfast target preserved (612 kcal)
    expect(redist.originalDistribution.breakfast.targetEnergyKcal).toBeGreaterThanOrEqual(610);
    // Adjusted table row for completed breakfast reflects actual eaten (260 kcal)
    expect(redist.adjustedDistribution.breakfast.targetEnergyKcal).toBe(260);

    // Table sum across ALL meals + unallocated === daily target (2446 kcal), NOT 2798 kcal!
    const tableTotalKcal = diary.meals.reduce(
      (s, m) => s + redist.adjustedDistribution[m.mealType].targetEnergyKcal,
      0
    );
    expect(tableTotalKcal + redist.unallocatedNutrients.energyKcal).toBe(
      plan.energy.targetKcal
    );
  });

  it('#4. Changing current meal split (25% -> 60% breakfast) and mealsPerDay never alters past day or completed day history', () => {
    const todayStr = '2026-12-08';
    const pastDate = '2026-12-07';

    const originalProfile = makeProfile({ mealsPerDay: 4, mealEnergyPercentages: [25, 35, 15, 25] });
    const originalPlan = computeNutritionPlan(originalProfile);
    let pastDiary = createDailyDiary(pastDate, originalProfile, originalPlan);

    const rice = getFoodV2ById('com-trang')!;
    pastDiary = addMealItemToDiary(
      pastDiary,
      'breakfast',
      createMealItemFromFood({
        food: rice,
        weightG: 150,
        quantity: 150,
        portionId: null,
        entryMethod: 'search',
      })
    );
    pastDiary = skipMealInDiary(pastDiary, 'afternoon_snack');
    pastDiary = completeMealInDiary(pastDiary, 'breakfast');

    const origBreakfastTarget = pastDiary.meals.find((m) => m.mealType === 'breakfast')!.originalTarget.targetEnergyKcal;

    // User changes current profile config dramatically (breakfast 60%, 3 meals/day, macro 30% protein)
    const changedProfile = makeProfile({
      mealsPerDay: 3,
      mealEnergyPercentages: [60, 20, 20],
      macroOverride: { proteinPercent: 30, carbPercent: 45, lipidPercent: 25 },
    });
    const changedPlan = computeNutritionPlan(changedProfile);

    const afterSyncPast = syncMealsWithProfilePreserveItems(
      syncActiveTodayTargetSnapshot(pastDiary, changedPlan, todayStr),
      changedProfile,
      todayStr
    );

    // Past day breakfast target MUST remain 612 kcal (NOT 1468 kcal!), 4 meals preserved, skipped snack preserved
    expect(afterSyncPast.meals.length).toBe(4);
    expect(
      afterSyncPast.meals.find((m) => m.mealType === 'breakfast')!.originalTarget.targetEnergyKcal
    ).toBe(origBreakfastTarget);
    expect(afterSyncPast.meals.find((m) => m.mealType === 'afternoon_snack')!.status).toBe(
      'SKIPPED'
    );
    expect(afterSyncPast.nutritionTargetSnapshot.proteinTarget).toBe(
      originalPlan.macros.proteinGrams
    );
  });

  it('#5. Today macro snapshot updates persistently before next day, and locks once date becomes past', () => {
    const day1 = '2026-12-08';
    const day2 = '2026-12-09';

    const baseProfile = makeProfile();
    const basePlan = computeNutritionPlan(baseProfile);
    const day1Diary = createDailyDiary(day1, baseProfile, basePlan);

    // User changes macro on day1 without adding food
    const macroProfile = makeProfile({
      macroOverride: { proteinPercent: 30, carbPercent: 45, lipidPercent: 25 },
    });
    const macroPlan = computeNutritionPlan(macroProfile);

    const persistedDay1 = syncMealsWithProfilePreserveItems(
      syncActiveTodayTargetSnapshot(day1Diary, macroPlan, day1),
      macroProfile,
      day1
    );
    expect(persistedDay1.nutritionTargetSnapshot.proteinTarget).toBe(
      macroPlan.macros.proteinGrams
    );

    // On day2, user changes macro again to 20% protein; day1 snapshot MUST stay at 30% protein!
    const day2Profile = makeProfile({
      macroOverride: { proteinPercent: 20, carbPercent: 55, lipidPercent: 25 },
    });
    const day2Plan = computeNutritionPlan(day2Profile);

    const day1ViewedOnDay2 = syncMealsWithProfilePreserveItems(
      syncActiveTodayTargetSnapshot(persistedDay1, day2Plan, day2),
      day2Profile,
      day2
    );
    expect(day1ViewedOnDay2.nutritionTargetSnapshot.proteinTarget).toBe(
      macroPlan.macros.proteinGrams
    );
  });

  it('#6. Invalid height (0), pregnancy, and out-of-range age trigger strict safety block flag', () => {
    const invalidHeight = computeNutritionPlan(makeProfile({ heightCm: 0 }));
    expect(!invalidHeight.safety.isValidInput || invalidHeight.safety.requiresMedicalSupervision).toBe(true);

    const pregnant = computeNutritionPlan(
      makeProfile({ biologicalSex: 'female', specialCondition: 'pregnant' })
    );
    expect(pregnant.safety.requiresMedicalSupervision).toBe(true);

    const underage = computeNutritionPlan(makeProfile({ age: 16 }));
    expect(underage.safety.requiresMedicalSupervision).toBe(true);

    const healthyAdult = computeNutritionPlan(makeProfile());
    expect(!healthyAdult.safety.isValidInput || healthyAdult.safety.requiresMedicalSupervision).toBe(false);
  });

  it('#7. Calorie-only food without macros flags incompleteMacroKcal and qualifies recommendation text', () => {
    const profile = makeProfile();
    const plan = computeNutritionPlan(profile);
    let diary = createDailyDiary('2026-12-08', profile, plan);

    const kcalOnlyFood: Food = {
      id: 'manual-kcal-only',
      name: 'Bánh ngọt không rõ nhãn',
      aliases: [],
      category: 'packaged_foods',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: 400,
        proteinG: null,
        carbohydrateG: null,
        fatG: null,
        fiberG: null,
        totalSugarG: null,
        sodiumMg: null,
      },
      portions: [],
      source: 'Người dùng tự nhập',
      dataVersion: 'user-custom',
      verificationStatus: 'user_custom',
      isCustom: true,
      incompleteMacros: true,
    };

    diary = addMealItemToDiary(
      diary,
      'breakfast',
      createMealItemFromFood({
        food: kcalOnlyFood,
        weightG: 100, // 400 kcal, null macros
        quantity: 1,
        portionId: null,
        entryMethod: 'manual',
      })
    );

    const summary = summarizeDailyDiary(diary);
    expect(summary.hasIncompleteMacros).toBe(true);
    expect(summary.incompleteMacroKcal).toBe(400);
    expect(summary.remainingKcal).toBe(plan.energy.targetKcal - 400);

    const recOut = generateFoodRecommendations({
      foods: FOOD_DATABASE_V2,
      targetKcal: plan.energy.targetKcal,
      targetProteinG: plan.macros.proteinGrams,
      targetCarbG: plan.macros.carbGrams,
      targetFatG: plan.macros.lipidGrams,
      consumedKcal: summary.consumed.energyKcal,
      consumedProteinG: summary.consumed.proteinG ?? 0,
      consumedCarbG: summary.consumed.carbohydrateG ?? 0,
      consumedFatG: summary.consumed.fatG ?? 0,
      remainingMealsCount: 3,
      goal: profile.goal,
      hasIncompleteMacros: summary.hasIncompleteMacros,
      incompleteMacroKcal: summary.incompleteMacroKcal,
    });

    expect(recOut.hasIncompleteMacros).toBe(true);
    expect(recOut.incompleteMacroKcal).toBe(400);
    expect(recOut.recommendations.length).toBeGreaterThan(0);
    // Recommendation reasons must qualify that macro gap is based only on known data
    const hasQualification = recOut.recommendations.some(
      (r) => r.reason.includes('đã biết') || r.reason.includes('thiếu Macro')
    );
    expect(hasQualification).toBe(true);

    const redist = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });
    expect(redist.hasIncompleteData).toBe(true);
    expect(redist.incompleteMacroKcal).toBe(400);
    expect(redist.warnings.some((w) => w.includes('400 kcal'))).toBe(true);
  });

  it('Cross-tab sync: MealDistributionPage (v0.1) and FoodDiaryPage (v0.2) produce identical per-meal kcal & macro targets across 3-6 meals', () => {
    for (const mealsPerDay of [3, 4, 5, 6] as const) {
      const profile = makeProfile({ mealsPerDay });
      const plan = computeNutritionPlan(profile);
      const portions = calculateDailyPortions({
        macros: plan.macros,
        targetKcal: plan.energy.targetKcal,
        waterRecommendedMl: plan.limits.waterRecommendedMl,
      });
      const v1MealDist = calculateMealDistribution({
        mealsPerDay,
        customPercentages: profile.mealEnergyPercentages,
        macros: plan.macros,
        dailyTargetKcal: plan.energy.targetKcal,
        dailyPortions: portions,
      });
      const v2Diary = createDailyDiary('2026-12-08', profile, plan);

      expect(v1MealDist.kcalToleranceDiff).toBe(0);
      expect(v1MealDist.meals.length).toBe(v2Diary.meals.length);
      v1MealDist.meals.forEach((m1, idx) => {
        const m2 = v2Diary.meals[idx];
        expect(m1.id).toBe(m2.mealType);
        expect(m1.targetKcal).toBe(m2.originalTarget.targetEnergyKcal);
        expect(m1.targetProteinGrams).toBe(m2.originalTarget.proteinTargetG);
        expect(m1.targetCarbGrams).toBe(m2.originalTarget.carbohydrateTargetG);
        expect(m1.targetLipidGrams).toBe(m2.originalTarget.fatTargetG);
      });
    }
  });
});
