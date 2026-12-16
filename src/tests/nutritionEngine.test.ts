import { describe, expect, it } from 'vitest';
import {
  calculateBmi,
  calculateDailyPortions,
  calculateEnergyGoal,
  calculateMealDistribution,
  calculateRee,
  calculateTdee,
  computeNutritionPlan,
  evaluateSafetyRules,
  rebalanceMacroPercentages,
  rebalanceMealPercentages,
} from '../lib/nutrition';
import { UserProfile } from '../types/user';

const BASE_PROFILE: UserProfile = {
  id: 'test-user',
  name: 'Nguyễn Văn A',
  age: 28,
  biologicalSex: 'male',
  heightCm: 170,
  weightKg: 65,
  targetWeightKg: 65,
  bodyFatPercent: null,
  waistCm: null,
  activityLevel: 'moderate',
  workoutsPerWeek: 4,
  mealsPerDay: 4,
  goal: 'maintain',
  specialCondition: 'none',
  macroOverride: null,
  mealEnergyPercentages: null,
  updatedAt: '2026-12-04T00:00:00.000Z',
};

describe('Nutrition Engine - Core Calculators', () => {
  it('calculates BMI and WHO Global + Asian classifications accurately', () => {
    const bmi = calculateBmi(65, 170);
    expect(bmi.value).toBe(22.5);
    expect(bmi.globalCategory).toBe('normal');
    expect(bmi.asianCategory).toBe('normal');

    const asianRisk = calculateBmi(68, 170); // 23.5
    expect(asianRisk.globalCategory).toBe('normal');
    expect(asianRisk.asianCategory).toBe('increased_risk');

    const asianHighRisk = calculateBmi(82, 170); // 28.4
    expect(asianHighRisk.globalCategory).toBe('overweight');
    expect(asianHighRisk.asianCategory).toBe('high_risk');
  });

  it('throws on zero or negative height/weight in BMI & REE', () => {
    expect(() => calculateBmi(0, 170)).toThrow();
    expect(() => calculateBmi(65, -170)).toThrow();
    expect(() => calculateRee(0, 170, 28, 'male')).toThrow();
  });

  it('calculates Mifflin-St Jeor REE accurately for male and female', () => {
    const maleRee = calculateRee(65, 170, 28, 'male');
    // 10*65 + 6.25*170 - 5*28 + 5 = 650 + 1062.5 - 140 + 5 = 1577.5 -> 1578
    expect(maleRee.kcal).toBe(1578);

    const femaleRee = calculateRee(55, 160, 28, 'female');
    // 10*55 + 6.25*160 - 5*28 - 161 = 550 + 1000 - 140 - 161 = 1249
    expect(femaleRee.kcal).toBe(1249);
  });

  it('calculates TDEE across activity levels', () => {
    const tdeeSedentary = calculateTdee(1578, 'sedentary');
    expect(tdeeSedentary.kcal).toBe(Math.round(1578 * 1.2));

    const tdeeModerate = calculateTdee(1578, 'moderate');
    expect(tdeeModerate.kcal).toBe(Math.round(1578 * 1.55));
  });

  it('calculates energy goals for all 5 goals and respects safe floor', () => {
    const maintain = calculateEnergyGoal(2446, 1578, 'maintain', 'male', false);
    expect(maintain.targetKcal).toBe(2446);
    expect(maintain.deltaKcal).toBe(0);

    const gainWeight = calculateEnergyGoal(2446, 1578, 'gain_weight', 'male', false);
    expect(gainWeight.deltaKcal).toBeGreaterThan(250);

    const gainMuscle = calculateEnergyGoal(2446, 1578, 'gain_muscle', 'male', false);
    expect(gainMuscle.deltaKcal).toBeLessThan(gainWeight.deltaKcal);

    const loseWeight = calculateEnergyGoal(2446, 1578, 'lose_weight', 'male', false);
    expect(loseWeight.deltaKcal).toBeLessThan(0);

    const loseFat = calculateEnergyGoal(2446, 1578, 'lose_fat', 'male', false);
    expect(loseFat.deltaKcal).toBeLessThan(0);
    expect(Math.abs(loseFat.deltaKcal)).toBeLessThanOrEqual(Math.abs(loseWeight.deltaKcal));

    // Low-TDEE female deficit: blocks unsafe requested kcal from becoming applied target, adjusts to safe floor/TDEE, and warns clearly
    const safeLow = calculateEnergyGoal(1350, 1220, 'lose_weight', 'female', false);
    expect(safeLow.requestedTargetKcal).toBe(Math.round(1350 * 0.83));
    expect(safeLow.targetKcal).toBeGreaterThanOrEqual(1200);
    expect(safeLow.isBelowSafetyFloor).toBe(true);
    expect(safeLow.isClampedBySafetyFloor).toBe(true);
    expect(safeLow.isBlockedBySafetyFloor).toBe(true);
    expect(safeLow.safetyAdjustmentReason).toContain('1.200');
  });
});

describe('Nutrition Engine - Macros, Portions & Meal Distribution', () => {
  it('computes personalized macros matching 4-4-9 energy within rounding tolerance', () => {
    const plan = computeNutritionPlan({ ...BASE_PROFILE, goal: 'gain_muscle' });
    const recomputed =
      plan.macros.proteinGrams * 4 +
      plan.macros.carbGrams * 4 +
      plan.macros.lipidGrams * 9;

    expect(plan.macros.totalMacroKcal).toBe(recomputed);
    expect(Math.abs(plan.macros.roundingDiffKcal)).toBeLessThanOrEqual(4);
    expect(plan.macros.proteinGramsPerKg).toBeGreaterThanOrEqual(1.4);
  });

  it('rebalances macro percentages to exact 100% within safe bounds', () => {
    const next = rebalanceMacroPercentages('proteinPercent', 28, {
      proteinPercent: 20,
      carbPercent: 55,
      lipidPercent: 25,
    });
    expect(next.proteinPercent + next.carbPercent + next.lipidPercent).toBe(100);
    expect(next.proteinPercent).toBe(28);
    expect(next.lipidPercent).toBeGreaterThanOrEqual(20);
    expect(next.carbPercent).toBeGreaterThanOrEqual(40);
  });

  it('generates daily food portions across groups without filling missing fiber with 0', () => {
    const plan = computeNutritionPlan(BASE_PROFILE);
    const portions = calculateDailyPortions({
      macros: plan.macros,
      targetKcal: plan.energy.targetKcal,
      waterRecommendedMl: plan.limits.waterRecommendedMl,
    });

    expect(portions.items.length).toBeGreaterThanOrEqual(8);
    const meatItem = portions.items.find((i) => i.food.group === 'protein_meat');
    expect(meatItem?.fiberGrams).toBeNull();
    expect(Math.abs(portions.variancePercent)).toBeLessThan(20);
  });

  it('distributes meals summing to 100% and matching daily target kcal', () => {
    const plan = computeNutritionPlan(BASE_PROFILE);
    const portions = calculateDailyPortions({
      macros: plan.macros,
      targetKcal: plan.energy.targetKcal,
      waterRecommendedMl: plan.limits.waterRecommendedMl,
    });
    const dist = calculateMealDistribution({
      mealsPerDay: 5,
      macros: plan.macros,
      dailyTargetKcal: plan.energy.targetKcal,
      dailyPortions: portions,
    });

    expect(dist.meals.length).toBe(5);
    expect(dist.totalPercentage).toBe(100);
    expect(Math.abs(dist.kcalToleranceDiff)).toBeLessThanOrEqual(5);
    for (const meal of dist.meals) {
      expect(Math.abs(meal.actualKcal - portions.totals.kcal * meal.percentage / 100)).toBeLessThan(20);
    }
  });

  it('keeps meal sliders within bounds after repeated adjustments', () => {
    let percentages = [30, 40, 30];
    percentages = rebalanceMealPercentages(percentages, 0, 5);
    percentages = rebalanceMealPercentages(percentages, 1, 5);
    expect(percentages.reduce((sum, value) => sum + value, 0)).toBe(100);
    expect(percentages.every((value) => value >= 5 && value <= 60)).toBe(true);
  });
});

describe('Nutrition Engine - Safety Rules & Invalid Inputs', () => {
  it('flags invalid zero/negative/out-of-range inputs', () => {
    const safety = evaluateSafetyRules(
      { ...BASE_PROFILE, heightCm: 0, weightKg: -5, age: 150 },
      0
    );
    expect(safety.isValidInput).toBe(false);
    expect(safety.errors.length).toBeGreaterThanOrEqual(3);
  });

  it('blocks automatic weight change goals for special populations and outside 19-59 age', () => {
    const pregnantPlan = computeNutritionPlan({
      ...BASE_PROFILE,
      biologicalSex: 'female',
      specialCondition: 'pregnant',
      goal: 'lose_weight',
    });
    expect(pregnantPlan.safety.blockWeightChangeGoal).toBe(true);
    expect(pregnantPlan.energy.effectiveGoal).toBe('maintain');
    expect(pregnantPlan.energy.isRestrictedBySafety).toBe(true);

    const seniorPlan = computeNutritionPlan({
      ...BASE_PROFILE,
      age: 65,
      goal: 'lose_fat',
    });
    expect(seniorPlan.safety.isAdultTargetAge).toBe(false);
    expect(seniorPlan.energy.effectiveGoal).toBe('maintain');
  });

  it('blocks weight loss when BMI < 18.5 and weight gain when BMI >= 27.5', () => {
    const underweightPlan = computeNutritionPlan({
      ...BASE_PROFILE,
      heightCm: 175,
      weightKg: 50, // BMI 16.3
      goal: 'lose_weight',
    });
    expect(underweightPlan.safety.blockWeightChangeGoal).toBe(true);
    expect(underweightPlan.energy.effectiveGoal).toBe('maintain');

    const highRiskPlan = computeNutritionPlan({
      ...BASE_PROFILE,
      heightCm: 165,
      weightKg: 80, // BMI 29.4
      goal: 'gain_weight',
    });
    expect(highRiskPlan.safety.blockWeightChangeGoal).toBe(true);
    expect(highRiskPlan.energy.effectiveGoal).toBe('maintain');
  });
});
