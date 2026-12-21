import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import { calculateNutrientsForWeight, resolveWeightGramsFromUnit } from '../lib/diary/portionMath';
import { generateFoodRecommendations } from '../lib/diary/recommendationEngine';
import { generateMicronutrientFoodSuggestions } from '../lib/micronutrients/micronutrientRecommendationEngine';
import { Meal, UserFoodPreferences } from '../types/diary';

const EMPTY_PREFS: UserFoodPreferences = {
  favoriteFoodIds: [],
  recentFoodIds: [],
  excludedFoodIds: [],
  dietaryPreferences: [],
};

describe('VDD VPF serving-only dishes integration', () => {
  const servingDishes = FOOD_DATABASE_V2.filter((f) => f.servingOnly);

  it('loads cleaned nationwide VPF serving-only dishes with safe bounds and no duplicates', () => {
    expect(servingDishes.length).toBeGreaterThan(350);
    const ids = new Set<string>();
    for (const d of servingDishes) {
      expect(ids.has(d.id)).toBe(false);
      ids.add(d.id);
      expect(d.nutrientsPer100g.energyKcal).toBeGreaterThan(0);
      expect(d.nutrientsPer100g.energyKcal).toBeLessThanOrEqual(950);
      expect(d.portions[0]?.id).toBe('vdd-serving-1');
    }
  });

  it('rejects raw gram/kg/ml units and scales accurately by number of servings', () => {
    const sample = servingDishes[0];
    expect(resolveWeightGramsFromUnit(sample, 'g', 100).valid).toBe(false);
    expect(resolveWeightGramsFromUnit(sample, 'kg', 1).valid).toBe(false);
    expect(resolveWeightGramsFromUnit(sample, 'ml', 100).valid).toBe(false);

    const oneServing = resolveWeightGramsFromUnit(sample, 'vdd-serving-1', 1);
    expect(oneServing.valid).toBe(true);
    expect(oneServing.weightG).toBe(100);
    expect(calculateNutrientsForWeight(sample.nutrientsPer100g, oneServing.weightG).energyKcal).toBe(
      sample.nutrientsPer100g.energyKcal
    );

    const halfServing = resolveWeightGramsFromUnit(sample, 'vdd-serving-1', 0.5);
    expect(halfServing.valid).toBe(true);
    expect(halfServing.weightG).toBe(50);
    expect(calculateNutrientsForWeight(sample.nutrientsPer100g, halfServing.weightG).energyKcal).toBe(
      Math.round(sample.nutrientsPer100g.energyKcal * 0.5)
    );
  });

  it('excludes serving-only dishes from automatic food and micronutrient recommendations', () => {
    const output = generateFoodRecommendations({
      foods: FOOD_DATABASE_V2,
      targetKcal: 2000,
      targetProteinG: 120,
      targetCarbG: 240,
      targetFatG: 60,
      consumedKcal: 600,
      consumedProteinG: 30,
      consumedCarbG: 80,
      consumedFatG: 15,
      remainingMealsCount: 2,
      goal: 'maintain',
      favoriteFoodIds: [],
      excludedFoodIds: [],
      dietaryPreferences: [],
      batchIndex: 0,
      batchSize: 20,
    });
    const foodMap = new Map(FOOD_DATABASE_V2.map((f) => [f.id, f]));
    for (const r of output.recommendations) {
      expect(foodMap.get(r.foodId)?.servingOnly).not.toBe(true);
    }

    const target = {
      targetEnergyKcal: 700,
      proteinTargetG: 40,
      carbohydrateTargetG: 85,
      fatTargetG: 20,
      percentageOfDay: 35,
    };
    const dummyMeal: Meal = {
      id: 'meal-lunch-test',
      mealType: 'lunch',
      label: 'Bữa trưa',
      status: 'PENDING',
      items: [],
      actualItems: [],
      plannedItems: [],
      skippedAt: null,
      lastRedistributedAt: null,
      targetSnapshot: target,
      originalTarget: target,
      adjustedTarget: null,
    };
    const microRecs = generateMicronutrientFoodSuggestions({
      nutrientId: 'calcium',
      allFoods: FOOD_DATABASE_V2,
      preferences: EMPTY_PREFS,
      targetMeal: dummyMeal,
      dailySodiumConsumedMg: 500,
    });
    for (const m of microRecs) {
      expect(foodMap.get(m.foodId)?.servingOnly).not.toBe(true);
    }
  });
});
