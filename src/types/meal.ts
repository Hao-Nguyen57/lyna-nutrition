import { FoodPortionItem } from './food';

export interface MealSlotConfig {
  index: number;
  id: string;
  label: string;
  percentage: number;
}

export interface MealFoodAllocation {
  foodName: string;
  foodId: string;
  grams: number;
  householdUnitText: string | null;
  kcal: number;
  proteinGrams: number;
  carbGrams: number;
  lipidGrams: number;
}

export interface MealPlanItem {
  id: string;
  label: string;
  percentage: number;
  targetKcal: number;
  targetProteinGrams: number;
  targetCarbGrams: number;
  targetLipidGrams: number;
  actualKcal: number;
  actualProteinGrams: number;
  actualCarbGrams: number;
  actualLipidGrams: number;
  suggestedDishes: string[];
  foods: MealFoodAllocation[];
}

export interface MealDistributionResult {
  meals: MealPlanItem[];
  totalPercentage: number;
  totalKcal: number;
  totalProteinGrams: number;
  totalCarbGrams: number;
  totalLipidGrams: number;
  dailyTargetKcal: number;
  kcalToleranceDiff: number;
  portionSourceItems: FoodPortionItem[];
}
