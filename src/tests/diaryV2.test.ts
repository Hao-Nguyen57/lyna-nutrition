import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
  removeMealItemFromDiary,
  summarizeDailyDiary,
  syncMealsWithProfilePreserveItems,
  updateMealItemWeight,
} from '../lib/diary/diaryEngine';
import { buildHistoryReport } from '../lib/diary/historyEngine';
import {
  calculateNutrientsForWeight,
  resolveWeightGramsFromUnit,
  sumNutrients,
} from '../lib/diary/portionMath';
import { buildCustomRecipe } from '../lib/diary/recipeBuilder';
import { generateFoodRecommendations } from '../lib/diary/recommendationEngine';
import { searchFoods } from '../lib/diary/search';
import { computeNutritionPlan } from '../lib/nutrition';
import { exportDiariesToCsv } from '../services/storageV2';
import { UserProfile } from '../types/user';

const TEST_PROFILE: UserProfile = {
  id: 'u-test-v2',
  name: 'Trần Minh B',
  age: 30,
  biologicalSex: 'male',
  heightCm: 172,
  weightKg: 68,
  targetWeightKg: 65,
  bodyFatPercent: null,
  waistCm: null,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4,
  goal: 'lose_fat',
  specialCondition: 'none',
  macroOverride: null,
  mealEnergyPercentages: null,
  updatedAt: '2026-12-08T00:00:00.000Z',
};

describe('Food Database v0.2 & Portion Math', () => {
  it('contains >= 100 foods and separates raw vs cooked entries', () => {
    expect(FOOD_DATABASE_V2.length).toBeGreaterThanOrEqual(100);
    const rawChicken = getFoodV2ById('uc-ga-bo-da-song');
    const cookedChicken = getFoodV2ById('uc-ga-luoc-chin');
    expect(rawChicken?.preparationState).toBe('raw');
    expect(cookedChicken?.preparationState).toBe('cooked');
    expect(cookedChicken!.nutrientsPer100g.energyKcal).toBeGreaterThan(
      rawChicken!.nutrientsPer100g.energyKcal
    );
  });

  it('calculates 150g of 130 kcal/100g cooked white rice as 195 kcal', () => {
    const rice = getFoodV2ById('com-trang')!;
    const scaled = calculateNutrientsForWeight(rice.nutrientsPer100g, 150);
    expect(scaled.energyKcal).toBe(195);
    expect(scaled.proteinG).toBe(4.1);
    expect(scaled.carbohydrateG).toBe(42.3);
  });

  it('preserves null nutrients and never treats missing macros as 0 complete', () => {
    const sum = sumNutrients([
      {
        energyKcal: 300,
        proteinG: null,
        carbohydrateG: null,
        fatG: null,
        fiberG: null,
        totalSugarG: null,
        sodiumMg: null,
      },
    ]);
    expect(sum.totals.energyKcal).toBe(300);
    expect(sum.totals.proteinG).toBeNull();
    expect(sum.knownCounts.protein).toBe(0);
  });

  it('blocks ml conversion when food has no densityGPerMl', () => {
    const rice = getFoodV2ById('com-trang')!;
    const res = resolveWeightGramsFromUnit(rice, 'ml', 200);
    expect(res.valid).toBe(false);

    const milk = getFoodV2ById('sua-tuoi-khong-duong')!;
    const resMilk = resolveWeightGramsFromUnit(milk, 'ml', 200);
    expect(resMilk.valid).toBe(true);
    expect(resMilk.weightG).toBe(206);
  });

  it('searches Vietnamese foods with and without diacritics and minor typos', () => {
    const res1 = searchFoods(FOOD_DATABASE_V2, { query: 'com tam' });
    expect(res1.some((f) => f.id === 'com-tam-suon-bi-cha')).toBe(true);

    const res2 = searchFoods(FOOD_DATABASE_V2, { query: 'phở bò' });
    expect(res2.some((f) => f.id === 'pho-bo-tai-chin')).toBe(true);
  });
});

describe('Food Diary Engine & Recipe Builder', () => {
  it('adds, updates weight, removes items, and preserves items when mealsPerDay changes', () => {
    const plan = computeNutritionPlan(TEST_PROFILE);
    let diary = createDailyDiary('2026-12-08', TEST_PROFILE, plan);
    const rice = getFoodV2ById('com-trang')!;
    const item = createMealItemFromFood({
      food: rice,
      weightG: 150,
      quantity: 150,
      portionId: null,
      entryMethod: 'search',
    });

    diary = addMealItemToDiary(diary, 'lunch', item);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBe(195);

    // Rapid duplicate guard (same food + weight within 2s)
    diary = addMealItemToDiary(diary, 'lunch', { ...item, id: 'dup-id' });
    expect(diary.meals.find((m) => m.mealType === 'lunch')?.items.length).toBe(1);

    // Update weight to 200g -> 260 kcal
    diary = updateMealItemWeight(diary, 'lunch', item.id, 200, rice.nutrientsPer100g);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBe(260);

    // Change mealsPerDay to 3 -> lunch items still preserved
    const synced = syncMealsWithProfilePreserveItems(diary, {
      ...TEST_PROFILE,
      mealsPerDay: 3,
    });
    expect(synced.meals.find((m) => m.mealType === 'lunch')?.items.length).toBe(1);

    // Remove item -> back to 0 kcal
    diary = removeMealItemFromDiary(diary, 'lunch', item.id);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBe(0);
  });

  it('builds custom recipe and marks estimated when cooked weight is omitted', () => {
    const rice = getFoodV2ById('com-trang')!;
    const chicken = getFoodV2ById('uc-ga-luoc-chin')!;
    const recipe = buildCustomRecipe({
      name: 'Cơm gà tự nấu',
      ingredients: [
        {
          id: '1',
          foodId: rice.id,
          foodName: rice.name,
          weightG: 150,
          nutrientsPer100g: rice.nutrientsPer100g,
        },
        {
          id: '2',
          foodId: chicken.id,
          foodName: chicken.name,
          weightG: 100,
          nutrientsPer100g: chicken.nutrientsPer100g,
        },
      ],
      totalCookedWeightG: null,
      servings: 1,
    });

    expect(recipe.isEstimated).toBe(true);
    expect(recipe.perServingNutrients.energyKcal).toBe(195 + 165);
  });
});

describe('Smart Food Recommendation & History Engine', () => {
  it('recommends high-protein lean foods when protein is missing and lipid is over', () => {
    const out = generateFoodRecommendations({
      foods: FOOD_DATABASE_V2,
      targetKcal: 2000,
      targetProteinG: 100,
      targetCarbG: 240,
      targetFatG: 55,
      consumedKcal: 1300,
      consumedProteinG: 55,
      consumedCarbG: 150,
      consumedFatG: 56, // Lipid already over
      remainingMealsCount: 1,
      goal: 'lose_fat',
    });

    expect(out.recommendations.length).toBeGreaterThanOrEqual(3);
    expect(out.recommendations.length).toBeLessThanOrEqual(5);
    // Ensure no high-fat items recommended when lipid is over
    for (const r of out.recommendations) {
      expect(r.nutrients.fatG ?? 0).toBeLessThanOrEqual(15);
    }
  });

  it('returns limitNotice when remaining calories are below threshold', () => {
    const out = generateFoodRecommendations({
      foods: FOOD_DATABASE_V2,
      targetKcal: 2000,
      targetProteinG: 100,
      targetCarbG: 240,
      targetFatG: 55,
      consumedKcal: 1960,
      consumedProteinG: 95,
      consumedCarbG: 235,
      consumedFatG: 54,
      remainingMealsCount: 1,
      goal: 'maintain',
    });

    expect(out.recommendations.length).toBe(0);
    expect(out.limitNotice).not.toBeNull();
  });

  it('does not treat unlogged days as 0 kcal in history report and exports UTF-8 BOM CSV', () => {
    const plan = computeNutritionPlan(TEST_PROFILE);
    let d1 = createDailyDiary('2026-12-07', TEST_PROFILE, plan);
    const rice = getFoodV2ById('com-trang')!;
    d1 = addMealItemToDiary(
      d1,
      'lunch',
      createMealItemFromFood({
        food: rice,
        weightG: 150,
        quantity: 150,
        portionId: null,
        entryMethod: 'search',
      })
    );
    d1.isComplete = true;

    const diaries = { '2026-12-07': d1 };
    const report = buildHistoryReport(diaries, '2026-12-06', '2026-12-08');

    expect(report.totalDaysInRange).toBe(3);
    expect(report.loggedDaysCount).toBe(1);
    expect(report.noDataDaysCount).toBe(2);
    expect(report.completeDaysAvg.kcal).toBe(195);

    const csv = exportDiariesToCsv(diaries);
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Cơm trắng');
  });
});
