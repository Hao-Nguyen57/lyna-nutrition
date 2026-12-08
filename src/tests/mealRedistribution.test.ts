import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import {
  addMealItemToDiary,
  addPlannedItemToMeal,
  completeMealInDiary,
  confirmPlannedItemAsEaten,
  createDailyDiary,
  createMealItemFromFood,
  restoreMealInDiary,
  skipMealInDiary,
  summarizeDailyDiary,
  syncActiveTodayTargetSnapshot,
  syncMealsWithProfilePreserveItems,
  updateMealItemWeight,
} from '../lib/diary/diaryEngine';
import {
  applyRedistributionToDiary,
  computeMealRedistribution,
  rebalanceCustomRedistributionPercentages,
} from '../lib/diary/redistributionEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import { normalizeDiaryRecord } from '../services/storageV2';
import { DailyDiary } from '../types/diary';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';

const PROFILE: UserProfile = {
  id: 'u-redist-test',
  name: 'Lê Minh C',
  age: 29,
  biologicalSex: 'male',
  heightCm: 172,
  weightKg: 68,
  targetWeightKg: 68,
  bodyFatPercent: null,
  waistCm: null,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4, // breakfast, lunch, afternoon_snack, dinner
  goal: 'maintain',
  specialCondition: 'none',
  macroOverride: null,
  mealEnergyPercentages: null,
  updatedAt: '2026-12-08T00:00:00.000Z',
};

function makeFreshDiary(date = '2026-12-08'): DailyDiary {
  const plan = computeNutritionPlan(PROFILE);
  return createDailyDiary(date, PROFILE, plan);
}

describe('Smart Meal Redistribution Engine - 18 Mandatory Scenarios', () => {
  it('1. Skipping breakfast redistributes remaining nutrients across lunch, afternoon snack, and dinner', () => {
    let diary = makeFreshDiary();
    diary = skipMealInDiary(diary, 'breakfast', 'Dậy muộn');
    const redist = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });

    expect(redist.skippedMealIds).toEqual(['breakfast']);
    expect(redist.eligibleMealIds).toEqual(['lunch', 'afternoon_snack', 'dinner']);
    expect(redist.adjustedDistribution.breakfast.targetEnergyKcal).toBe(0);

    // Main meals should get higher adjusted targets than original
    expect(redist.adjustedDistribution.lunch.targetEnergyKcal).toBeGreaterThan(
      redist.originalDistribution.lunch.targetEnergyKcal
    );
    expect(redist.adjustedDistribution.dinner.targetEnergyKcal).toBeGreaterThan(
      redist.originalDistribution.dinner.targetEnergyKcal
    );

    // Conservation check: skipping 1 meal out of 4 leaves 3 meals -> 100% allocated with 0 shortfall
    expect(redist.unallocatedNutrients.energyKcal).toBe(0);
    const sumEligible = redist.eligibleMealIds.reduce(
      (s, mt) => s + redist.adjustedDistribution[mt].targetEnergyKcal,
      0
    );
    expect(sumEligible).toBe(diary.nutritionTargetSnapshot.targetEnergy);
  });

  it('2. Skipping lunch after completing breakfast does NOT alter completed breakfast target or actual items', () => {
    let diary = makeFreshDiary();
    const rice = getFoodV2ById('com-trang')!;
    const item = createMealItemFromFood({
      food: rice,
      weightG: 200,
      quantity: 200,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'breakfast', item);
    diary = completeMealInDiary(diary, 'breakfast');
    const origBreakfastTarget = { ...diary.meals[0].originalTarget };

    diary = skipMealInDiary(diary, 'lunch');
    diary = applyRedistributionToDiary(diary, { foods: FOOD_DATABASE_V2 });

    const breakfast = diary.meals.find((m) => m.mealType === 'breakfast')!;
    expect(breakfast.status).toBe('COMPLETED');
    expect(breakfast.adjustedTarget).toBeNull();
    expect(breakfast.originalTarget).toEqual(origBreakfastTarget);
    expect(breakfast.items.length).toBe(1);
    expect(diary.redistribution?.eligibleMealIds).toEqual(['afternoon_snack', 'dinner']);
  });

  it('3 & 4. Skipping dinner and skipping afternoon snack work cleanly', () => {
    let dDinner = skipMealInDiary(makeFreshDiary(), 'dinner');
    const rDinner = computeMealRedistribution(dDinner, { foods: FOOD_DATABASE_V2 });
    expect(rDinner.skippedMealIds).toEqual(['dinner']);
    expect(rDinner.eligibleMealIds).toEqual(['breakfast', 'lunch', 'afternoon_snack']);

    let dSnack = skipMealInDiary(makeFreshDiary(), 'afternoon_snack');
    const rSnack = computeMealRedistribution(dSnack, { foods: FOOD_DATABASE_V2 });
    expect(rSnack.skippedMealIds).toEqual(['afternoon_snack']);
    expect(rSnack.eligibleMealIds).toEqual(['breakfast', 'lunch', 'dinner']);
  });

  it('5 & 10. Skipping multiple meals leaving only 1 meal respects realistic meal cap and reports unallocated nutrients', () => {
    let diary = makeFreshDiary(); // ~2500 kcal daily target
    diary = skipMealInDiary(diary, 'breakfast');
    diary = skipMealInDiary(diary, 'lunch');
    diary = skipMealInDiary(diary, 'afternoon_snack');

    const redist = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });
    expect(redist.eligibleMealIds).toEqual(['dinner']);
    // Dinner must NOT be crammed with 2500 kcal
    expect(redist.adjustedDistribution.dinner.targetEnergyKcal).toBeLessThanOrEqual(1250);
    expect(redist.unallocatedNutrients.energyKcal).toBeGreaterThan(500);
    expect(
      Math.abs(
        redist.adjustedDistribution.dinner.targetEnergyKcal +
          redist.unallocatedNutrients.energyKcal -
          redist.remainingNutrients.energyKcal
      )
    ).toBeLessThanOrEqual(2);
  });

  it('6 & 18. Restoring skipped meals and skipping/restoring repeatedly produces zero cumulative drift', () => {
    let diary = makeFreshDiary();
    const initialSnap = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });

    for (let i = 0; i < 4; i++) {
      diary = skipMealInDiary(diary, 'breakfast');
      diary = applyRedistributionToDiary(diary, { foods: FOOD_DATABASE_V2 });
      diary = restoreMealInDiary(diary, 'breakfast');
      diary = applyRedistributionToDiary(diary, { foods: FOOD_DATABASE_V2 });
    }

    const finalSnap = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });
    expect(finalSnap.skippedMealIds).toEqual([]);
    expect(finalSnap.remainingNutrients.energyKcal).toBe(initialSnap.remainingNutrients.energyKcal);
    expect(finalSnap.originalDistribution).toEqual(initialSnap.originalDistribution);
  });

  it('7. Skipping a meal that already has consumed food preserves the food and counts it in actualConsumedSnapshot', () => {
    let diary = makeFreshDiary();
    const egg = getFoodV2ById('trung-ga-luoc')!;
    const item = createMealItemFromFood({
      food: egg,
      weightG: 100, // 155 kcal
      quantity: 2,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'breakfast', item);
    diary = skipMealInDiary(diary, 'breakfast');

    const breakfast = diary.meals.find((m) => m.mealType === 'breakfast')!;
    expect(breakfast.status).toBe('SKIPPED');
    expect(breakfast.items.length).toBe(1);

    const redist = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });
    expect(redist.actualConsumedSnapshot.energyKcal).toBe(155);
    expect(redist.remainingNutrients.energyKcal).toBe(
      diary.nutritionTargetSnapshot.targetEnergy - 155
    );
  });

  it('8. Updating food weight after redistribution dynamically recalculates remaining and adjusted targets', () => {
    let diary = makeFreshDiary();
    diary = skipMealInDiary(diary, 'breakfast');
    const chicken = getFoodV2ById('uc-ga-luoc-chin')!;
    const item = createMealItemFromFood({
      food: chicken,
      weightG: 100, // 165 kcal
      quantity: 100,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'lunch', item);
    const before = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });

    diary = updateMealItemWeight(diary, 'lunch', item.id, 200, chicken.nutrientsPer100g); // 330 kcal
    const after = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });

    expect(after.remainingNutrients.energyKcal).toBe(before.remainingNutrients.energyKcal - 165);
  });

  it('9. Switching across all 3 redistribution modes updates meal weights & custom percentages sum to 100%', () => {
    let diary = skipMealInDiary(makeFreshDiary(), 'breakfast');

    const smart = computeMealRedistribution(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'SMART_BALANCE',
    });
    const mainPri = computeMealRedistribution(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'MAIN_MEAL_PRIORITY',
    });

    // Main meal priority allocates less to snack than smart balance
    expect(mainPri.adjustedDistribution.afternoon_snack.targetEnergyKcal).toBeLessThanOrEqual(
      smart.adjustedDistribution.afternoon_snack.targetEnergyKcal
    );

    const customPcts = rebalanceCustomRedistributionPercentages(
      ['lunch', 'afternoon_snack', 'dinner'],
      { lunch: 40, afternoon_snack: 20, dinner: 40 },
      'lunch',
      50
    );
    expect(customPcts.lunch + customPcts.afternoon_snack + customPcts.dinner).toBe(100);

    const custom = computeMealRedistribution(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: customPcts,
    });
    expect(custom.redistributionMode).toBe('CUSTOM_DISTRIBUTION');
    expect(custom.customPercentages).toEqual(customPcts);
  });

  it('11. When no eligible meals remain, marks isDayEndedNoMealsLeft and does not create new meals', () => {
    let diary = makeFreshDiary();
    diary = skipMealInDiary(diary, 'breakfast');
    diary = skipMealInDiary(diary, 'lunch');
    diary = skipMealInDiary(diary, 'afternoon_snack');
    diary = skipMealInDiary(diary, 'dinner');

    const redist = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });
    expect(redist.isDayEndedNoMealsLeft).toBe(true);
    expect(redist.eligibleMealIds).toEqual([]);
    expect(redist.unallocatedNutrients.energyKcal).toBe(diary.nutritionTargetSnapshot.targetEnergy);
    expect(diary.meals.length).toBe(4);
  });

  it('12 & 13. Over-target energy and over-target lipid show excess separately, never distribute negative values, and filter high-fat recommendations', () => {
    let diary = makeFreshDiary();
    const belly = getFoodV2ById('thit-ba-roi-heo-chin')!; // high fat 36.2g/100g
    const bigFatItem = createMealItemFromFood({
      food: belly,
      weightG: 300, // 1161 kcal, 108.6g fat (well over daily fat target!)
      quantity: 300,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'breakfast', bigFatItem);
    diary = completeMealInDiary(diary, 'breakfast');

    const redist = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });
    expect(redist.excessNutrients.fatG).toBeGreaterThan(20);
    expect(redist.remainingNutrients.fatG).toBe(0);
    // No negative numbers anywhere
    expect(redist.remainingNutrients.energyKcal).toBeGreaterThanOrEqual(0);
    expect(redist.adjustedDistribution.lunch.fatTargetG).toBeGreaterThanOrEqual(0);

    // Recommendations for lunch & snack must be low-fat
    const lunchRecs = redist.recommendedFoods.lunch ?? [];
    for (const r of lunchRecs) {
      expect(r.nutrients.fatG ?? 0).toBeLessThanOrEqual(15);
    }

    // Now push total energy over daily target
    const hugeRice = createMealItemFromFood({
      food: getFoodV2ById('com-trang')!,
      weightG: 1400, // +1820 kcal -> total > target
      quantity: 1400,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'lunch', hugeRice);
    const overRedist = computeMealRedistribution(diary, { foods: FOOD_DATABASE_V2 });
    expect(overRedist.remainingNutrients.energyKcal).toBe(0);
    expect(overRedist.excessNutrients.energyKcal).toBeGreaterThan(0);
    expect(overRedist.recommendedFoods.dinner ?? []).toEqual([]);
  });

  it('14 & 15. Incomplete macro data is flagged (null not treated as 0) and empty food library handles gracefully', () => {
    let diary = makeFreshDiary();
    const customNoMacros: Food = {
      id: 'custom-only-kcal',
      name: 'Món ngoài quán chưa rõ Macro',
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: 250,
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
        food: customNoMacros,
        weightG: 200,
        quantity: 1,
        portionId: null,
        entryMethod: 'manual',
      })
    );

    const redist = computeMealRedistribution(diary, { foods: [] });
    expect(redist.hasIncompleteData).toBe(true);
    expect(redist.remainingNutrients.fiberG).toBeNull();
    expect(redist.recommendedFoods.lunch).toEqual([]);
  });

  it('16 & 17. Legacy v0.2 diary migrates safely and modifying today never alters yesterday', () => {
    const yesterday = makeFreshDiary('2026-12-07');
    const rice = getFoodV2ById('com-trang')!;
    const yWithFood = addMealItemToDiary(
      yesterday,
      'lunch',
      createMealItemFromFood({
        food: rice,
        weightG: 150,
        quantity: 150,
        portionId: null,
        entryMethod: 'search',
      })
    );

    // Simulate legacy v0.2 diary missing redistribution fields
    const legacyRaw = {
      ...yWithFood,
      meals: yWithFood.meals.map((m) => ({
        id: m.id,
        mealType: m.mealType,
        label: m.label,
        targetSnapshot: m.targetSnapshot,
        items: m.items,
      })),
    } as unknown as DailyDiary;

    const migrated = normalizeDiaryRecord(legacyRaw);
    expect(migrated.redistributionMode).toBe('SMART_BALANCE');
    expect(migrated.meals.find((m) => m.mealType === 'lunch')?.status).toBe('IN_PROGRESS');
    expect(migrated.meals.find((m) => m.mealType === 'lunch')?.items.length).toBe(1);

    // Modifying today does not touch migrated yesterday
    let today = makeFreshDiary('2026-12-08');
    today = skipMealInDiary(today, 'breakfast');
    expect(migrated.meals.find((m) => m.mealType === 'breakfast')?.status).toBe('PENDING');
  });

  it('Planned items are separated from actual consumed totals until confirmed as eaten', () => {
    let diary = makeFreshDiary();
    const yogurt = getFoodV2ById('sua-chua-hy-lap')!;
    const planned = createMealItemFromFood({
      food: yogurt,
      weightG: 150,
      quantity: 150,
      portionId: null,
      entryMethod: 'recommendation',
    });

    diary = addPlannedItemToMeal(diary, 'afternoon_snack', planned);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBe(0);
    expect(
      diary.meals.find((m) => m.mealType === 'afternoon_snack')?.plannedItems.length
    ).toBe(1);

    diary = confirmPlannedItemAsEaten(diary, 'afternoon_snack', planned.id);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBe(planned.nutrientsSnapshot.energyKcal);
    expect(
      diary.meals.find((m) => m.mealType === 'afternoon_snack')?.plannedItems.length
    ).toBe(0);
    expect(
      diary.meals.find((m) => m.mealType === 'afternoon_snack')?.items.length
    ).toBe(1);
  });

  it('Syncs Macro ratio adjustments from Nutrition Needs to incomplete today diary without altering past or completed days', () => {
    const todayStr = '2026-12-08';
    const yesterdayStr = '2026-12-07';

    const todayDiary = makeFreshDiary(todayStr);
    const yesterdayDiary = makeFreshDiary(yesterdayStr);
    const completedTodayDiary = { ...makeFreshDiary(todayStr), isComplete: true };

    // User adjusts macro sliders in Nutrition Needs (e.g. Protein 30%, Carb 45%, Lipid 25%)
    const adjustedProfile: UserProfile = {
      ...PROFILE,
      macroOverride: {
        proteinPercent: 30,
        carbPercent: 45,
        lipidPercent: 25,
      },
    };
    const updatedPlan = computeNutritionPlan(adjustedProfile);

    // Incomplete today diary syncs to new Macro targets immediately
    const syncedToday = syncMealsWithProfilePreserveItems(
      syncActiveTodayTargetSnapshot(todayDiary, updatedPlan, todayStr),
      adjustedProfile
    );
    expect(syncedToday.nutritionTargetSnapshot.proteinTarget).toBe(
      updatedPlan.macros.proteinGrams
    );
    expect(syncedToday.nutritionTargetSnapshot.carbohydrateTarget).toBe(
      updatedPlan.macros.carbGrams
    );
    expect(syncedToday.nutritionTargetSnapshot.fatTarget).toBe(
      updatedPlan.macros.lipidGrams
    );
    // Meal targets also reflect the new Protein target
    const sumMealProtein = syncedToday.meals.reduce(
      (s, m) => s + m.originalTarget.proteinTargetG,
      0
    );
    expect(Math.abs(sumMealProtein - updatedPlan.macros.proteinGrams)).toBeLessThanOrEqual(1);

    // Past day & completed today diary MUST remain frozen at historical targets
    const syncedYesterday = syncActiveTodayTargetSnapshot(
      yesterdayDiary,
      updatedPlan,
      todayStr
    );
    expect(syncedYesterday.nutritionTargetSnapshot.proteinTarget).toBe(
      yesterdayDiary.nutritionTargetSnapshot.proteinTarget
    );

    const syncedCompleted = syncActiveTodayTargetSnapshot(
      completedTodayDiary,
      updatedPlan,
      todayStr
    );
    expect(syncedCompleted.nutritionTargetSnapshot.proteinTarget).toBe(
      completedTodayDiary.nutritionTargetSnapshot.proteinTarget
    );
  });
});
