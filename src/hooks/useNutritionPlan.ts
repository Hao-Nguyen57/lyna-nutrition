import { useMemo } from 'react';
import {
  calculateDailyPortions,
  calculateMealDistribution,
  computeNutritionPlan,
} from '../lib/nutrition';
import { UserProfile } from '../types/user';

export function useNutritionPlan(profile: UserProfile) {
  const plan = useMemo(() => computeNutritionPlan(profile), [profile]);

  const portions = useMemo(
    () =>
      calculateDailyPortions({
        macros: plan.macros,
        targetKcal: plan.energy.targetKcal,
        waterRecommendedMl: plan.limits.waterRecommendedMl,
        selectedFoodIdsByGroup: profile.selectedFoodIdsByGroup,
      }),
    [plan.macros, plan.energy.targetKcal, plan.limits.waterRecommendedMl, profile.selectedFoodIdsByGroup]
  );

  const mealDistribution = useMemo(
    () =>
      calculateMealDistribution({
        mealsPerDay: profile.mealsPerDay,
        preferredSnackMealTypes: profile.preferredSnackMealTypes,
        customPercentages: profile.mealEnergyPercentages,
        macros: plan.macros,
        dailyTargetKcal: plan.energy.targetKcal,
        dailyPortions: portions,
      }),
    [
      profile.mealsPerDay,
      profile.preferredSnackMealTypes,
      profile.mealEnergyPercentages,
      plan.macros,
      plan.energy.targetKcal,
      portions,
    ]
  );

  return {
    plan,
    portions,
    mealDistribution,
  };
}
