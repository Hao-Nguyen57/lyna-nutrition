import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import { PRIMARY_MICRONUTRIENT_IDS } from '../data/micronutrientDefinitions';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
  summarizeDailyDiary,
} from '../lib/diary/diaryEngine';
import {
  evaluateLowCalorieSnackPrompt,
  generateFoodRecommendations,
  generateRecommendationsForMeal,
  isFoodSuitableForMealType,
} from '../lib/diary/recommendationEngine';
import { summarizeDailyMicronutrients } from '../lib/micronutrients/micronutrientEngine';
import { generateMultiMicronutrientFoodSuggestions } from '../lib/micronutrients/micronutrientRecommendationEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import { DEFAULT_USER_PROFILE } from '../services/storage';
import {
  DEFAULT_FOOD_PREFERENCES,
  normalizeTrackedMicronutrientIds,
} from '../services/storageV2';
import { UserProfile } from '../types/user';

const BASE_PROFILE: UserProfile = {
  ...DEFAULT_USER_PROFILE,
  id: 'u-feature-test',
  age: 28,
  biologicalSex: 'male',
  heightCm: 172,
  weightKg: 68,
  activityLevel: 'moderate',
  goal: 'maintain',
  mealsPerDay: 4,
  mealEnergyPercentages: [25, 35, 15, 25],
};

describe('Feature changes: Micronutrient filter, Overview sync, Low-calorie snack, Batch swap & Meal filter', () => {
  it('1. Normalizes tracked micronutrient filter with safe defaults and keeps recording hidden nutrients in background', () => {
    // Undefined falls back to 11 priority micronutrients
    expect(normalizeTrackedMicronutrientIds(undefined)).toEqual(PRIMARY_MICRONUTRIENT_IDS);

    // Custom subset strips unknown IDs and deduplicates
    const customFilter = normalizeTrackedMicronutrientIds([
      'calcium',
      'iron',
      'calcium',
      'invalid_id',
    ]);
    expect(customFilter).toEqual(['calcium', 'iron']);

    // Even when vitamin_c is NOT in customFilter, logging guava still records vitamin_c in full!
    const plan = computeNutritionPlan(BASE_PROFILE);
    let diary = createDailyDiary('2026-12-10', BASE_PROFILE, plan);
    const oi = FOOD_DATABASE_V2.find((f) => f.id === 'oi-xanh')!;
    const item = createMealItemFromFood({
      food: oi,
      weightG: 150,
      quantity: 1,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'afternoon_snack', item);

    const summary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
    const vitC = summary.items.find((x) => x.nutrient.id === 'vitamin_c')!;
    expect(customFilter.includes('vitamin_c')).toBe(false);
    expect(vitC.totalKnown).not.toBeNull();
    expect(vitC.totalKnown!).toBeGreaterThan(200); // Guava is very high in Vitamin C
  });

  it('2. Micronutrient food suggestions adapt to the selected micronutrient filter group and honor allergies', () => {
    const plan = computeNutritionPlan(BASE_PROFILE);
    const diary = createDailyDiary('2026-12-10', BASE_PROFILE, plan);
    const summary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
    const lunch = diary.meals.find((m) => m.mealType === 'lunch')!;

    const vitCOnly = generateMultiMicronutrientFoodSuggestions({
      nutrientIds: ['vitamin_c'],
      dailySummary: summary,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
      targetMeal: lunch,
      dailySodiumConsumedMg: 0,
      limit: 5,
    });
    expect(vitCOnly.length).toBeGreaterThan(0);
    expect(vitCOnly.every((s) => s.matchedNutrients.some((m) => m.nutrientId === 'vitamin_c'))).toBe(
      true
    );

    const calciumIron = generateMultiMicronutrientFoodSuggestions({
      nutrientIds: ['calcium', 'iron'],
      dailySummary: summary,
      allFoods: FOOD_DATABASE_V2,
      preferences: {
        ...DEFAULT_FOOD_PREFERENCES,
        dietaryPreferences: ['dairy_free'],
      },
      targetMeal: lunch,
      dailySodiumConsumedMg: 0,
      limit: 5,
    });
    expect(calciumIron.length).toBeGreaterThan(0);
    // Dairy-free allergy filter must still be enforced!
    expect(
      calciumIron.every((s) => {
        const f = FOOD_DATABASE_V2.find((x) => x.id === s.foodId);
        return f?.category !== 'dairy';
      })
    ).toBe(true);
    // Top suggestions for Vitamin C vs Calcium+Iron should differ
    expect(vitCOnly[0].foodId).not.toBe(calciumIron[0].foodId);
  });

  it('5a. Single batch "Đổi món" rotates all displayed recommendations at once without overlap', () => {
    const plan = computeNutritionPlan(BASE_PROFILE);
    const diary = createDailyDiary('2026-12-10', BASE_PROFILE, plan);
    const summary = summarizeDailyDiary(diary);
    const breakfast = diary.meals.find((m) => m.mealType === 'breakfast')!;

    const batch0 = generateRecommendationsForMeal({
      diary,
      summary,
      selectedMeal: breakfast,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
      batchIndex: 0,
      batchSize: 4,
    });
    const batch1 = generateRecommendationsForMeal({
      diary,
      summary,
      selectedMeal: breakfast,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
      batchIndex: 1,
      batchSize: 4,
    });

    expect(batch0.totalBatches).toBeGreaterThan(1);
    expect(batch0.recommendations.length).toBe(4);
    expect(batch1.recommendations.length).toBeGreaterThan(0);

    const ids0 = new Set(batch0.recommendations.map((r) => r.foodId));
    const overlap = batch1.recommendations.filter((r) => ids0.has(r.foodId));
    expect(overlap.length).toBe(0);
  });

  it('5b. Meal filter adapts both food suitability and calorie budget per meal (Breakfast vs Lunch vs Snack)', () => {
    const plan = computeNutritionPlan(BASE_PROFILE);
    const diary = createDailyDiary('2026-12-10', BASE_PROFILE, plan);
    const summary = summarizeDailyDiary(diary);

    const breakfast = diary.meals.find((m) => m.mealType === 'breakfast')!;
    const lunch = diary.meals.find((m) => m.mealType === 'lunch')!;
    const snack = diary.meals.find((m) => m.mealType === 'afternoon_snack')!;

    const breakfastRecs = generateRecommendationsForMeal({
      diary,
      summary,
      selectedMeal: breakfast,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
      batchIndex: 0,
      batchSize: 4,
    });
    const lunchRecs = generateRecommendationsForMeal({
      diary,
      summary,
      selectedMeal: lunch,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
      batchIndex: 0,
      batchSize: 4,
    });
    const snackRecs = generateRecommendationsForMeal({
      diary,
      summary,
      selectedMeal: snack,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
      batchIndex: 0,
      batchSize: 4,
    });

    expect(breakfastRecs.recommendations.length).toBeGreaterThan(0);
    expect(lunchRecs.recommendations.length).toBeGreaterThan(0);
    expect(snackRecs.recommendations.length).toBeGreaterThan(0);

    // Breakfast must NOT suggest dinner-only heavy items like thịt kho trứng, xúc xích, phô mai Cheddar
    for (const r of breakfastRecs.recommendations) {
      expect(['thit-kho-trung', 'xuc-xich-tiet-trung', 'pho-mai-cheddar', 'suon-cot-let-nuong']).not.toContain(
        r.foodId
      );
      expect(r.nutrients.energyKcal).toBeLessThanOrEqual(
        breakfast.originalTarget.targetEnergyKcal + 40
      );
    }

    // Snack recommendations must fit snack calorie budget and be snack-suitable
    for (const r of snackRecs.recommendations) {
      const food = FOOD_DATABASE_V2.find((f) => f.id === r.foodId)!;
      expect(isFoodSuitableForMealType(food, 'afternoon_snack')).toBe(true);
      expect(r.nutrients.energyKcal).toBeLessThanOrEqual(
        snack.originalTarget.targetEnergyKcal + 40
      );
    }

    // Lunch recommendations must fit lunch calorie budget and differ from snack set
    for (const r of lunchRecs.recommendations) {
      expect(r.nutrients.energyKcal).toBeLessThanOrEqual(
        lunch.originalTarget.targetEnergyKcal + 40
      );
    }
    const snackIds = new Set(snackRecs.recommendations.map((r) => r.foodId));
    const lunchIds = new Set(lunchRecs.recommendations.map((r) => r.foodId));
    expect([...lunchIds].some((id) => !snackIds.has(id))).toBe(true);
  });

  it('5. Triggers low-calorie snack prompt when daily calories are 20–30% below target and atomically logs into snack meal', () => {
    // Use a 3-meal profile (no snack meal yet!) to verify atomic snack creation too
    const threeMealProfile: UserProfile = {
      ...BASE_PROFILE,
      mealsPerDay: 3,
      mealEnergyPercentages: [30, 40, 30],
    };
    const plan = computeNutritionPlan(threeMealProfile);
    let diary = createDailyDiary('2026-12-10', threeMealProfile, plan);
    const targetKcal = diary.nutritionTargetSnapshot.targetEnergy;

    // 0 kcal logged -> should NOT suggest snack yet (100% deficit)
    const emptyPrompt = evaluateLowCalorieSnackPrompt({
      diary,
      summary: summarizeDailyDiary(diary),
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(emptyPrompt.shouldSuggest).toBe(false);

    // Log ~75% of daily target -> 25% deficit (right in 20–30% window!)
    const comTam = FOOD_DATABASE_V2.find((f) => f.id === 'com-tam-suon-bi-cha')!; // 165 kcal/100g
    const gramsFor75Pct = Math.round(((targetKcal * 0.75) / comTam.nutrientsPer100g.energyKcal) * 100);
    const mealItem = createMealItemFromFood({
      food: comTam,
      weightG: gramsFor75Pct,
      quantity: 1,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'lunch', mealItem);
    const summary75 = summarizeDailyDiary(diary);

    const prompt25 = evaluateLowCalorieSnackPrompt({
      diary,
      summary: summary75,
      allFoods: FOOD_DATABASE_V2,
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(prompt25.shouldSuggest).toBe(true);
    expect(prompt25.deficitPct).toBeGreaterThanOrEqual(20);
    expect(prompt25.deficitPct).toBeLessThanOrEqual(30);
    expect(prompt25.hasExistingSnackMeal).toBe(false);
    expect(prompt25.snackOutput?.recommendations.length).toBeGreaterThan(0);

    // Picking a snack recommendation atomically creates the snack meal on a 3-meal diary!
    const picked = prompt25.snackOutput!.recommendations[0];
    const pickedFood = FOOD_DATABASE_V2.find((f) => f.id === picked.foodId)!;
    const snackItem = createMealItemFromFood({
      food: pickedFood,
      weightG: picked.suggestedWeightG,
      quantity: picked.suggestedWeightG,
      portionId: null,
      entryMethod: 'recommendation',
    });
    expect(prompt25.recommendedSnackMealType).not.toBeNull();
    diary = addMealItemToDiary(diary, prompt25.recommendedSnackMealType!, snackItem);
    const createdSnackMeal = diary.meals.find(
      (m) => m.mealType === prompt25.recommendedSnackMealType
    );
    expect(createdSnackMeal).toBeDefined();
    expect(createdSnackMeal!.items.length).toBe(1);

    // Also verify meal-over-budget guard returns clear limitNotice when selected meal is already full
    const fullMealRec = generateFoodRecommendations({
      foods: FOOD_DATABASE_V2,
      targetKcal: 2000,
      targetProteinG: 110,
      targetCarbG: 240,
      targetFatG: 65,
      consumedKcal: 600,
      consumedProteinG: 30,
      consumedCarbG: 70,
      consumedFatG: 20,
      remainingMealsCount: 2,
      goal: 'maintain',
      selectedMealType: 'breakfast',
      selectedMealLabel: 'Bữa sáng',
      mealTargetKcal: 500,
      mealConsumedKcal: 480,
    });
    expect(fullMealRec.recommendations.length).toBe(0);
    expect(fullMealRec.limitNotice).toContain('Bữa sáng');
  });
});
