import { NutrientValues } from './food';
import { NutritionGoalId } from './user';

export type MealTypeId =
  | 'breakfast'
  | 'morning_snack'
  | 'lunch'
  | 'afternoon_snack'
  | 'dinner'
  | 'evening_snack';

export type EntryMethod = 'search' | 'manual' | 'recipe' | 'recommendation' | 'copied';

export interface MealItem {
  id: string;
  foodId: string;
  foodNameSnapshot: string;
  foodDataVersion: string;
  preparationStateSnapshot: 'raw' | 'cooked' | 'ready';
  quantity: number;
  portionId: string | null;
  portionLabelSnapshot?: string;
  weightG: number;
  nutrientsSnapshot: NutrientValues;
  incompleteMacros?: boolean;
  entryMethod: EntryMethod;
  createdAt: string;
  updatedAt: string;
}

export interface MealTargetSnapshot {
  targetEnergyKcal: number;
  proteinTargetG: number;
  carbohydrateTargetG: number;
  fatTargetG: number;
  percentageOfDay: number;
}

export interface Meal {
  id: string;
  mealType: MealTypeId;
  label: string;
  targetSnapshot: MealTargetSnapshot;
  items: MealItem[];
  notes?: string;
}

export interface NutritionTargetSnapshot {
  bmi: number;
  ree: number;
  tdee: number;
  targetEnergy: number;
  proteinTarget: number;
  carbohydrateTarget: number;
  fatTarget: number;
  goalType: NutritionGoalId;
  formulaVersion: string;
}

export interface DailyDiary {
  id: string;
  date: string; // YYYY-MM-DD in user timezone
  timezone: string;
  profileId: string;
  nutritionTargetSnapshot: NutritionTargetSnapshot;
  meals: Meal[];
  isComplete: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RecipeIngredient {
  id: string;
  foodId: string;
  foodName: string;
  weightG: number;
  nutrientsPer100g: NutrientValues;
}

export interface CustomRecipe {
  id: string;
  name: string;
  ingredients: RecipeIngredient[];
  totalNutrients: NutrientValues;
  totalCookedWeightG: number | null;
  servings: number;
  perServingNutrients: NutrientValues;
  isEstimated: boolean;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface UserFoodPreferences {
  favoriteFoodIds: string[];
  recentFoodIds: string[];
  excludedFoodIds: string[];
  dietaryPreferences: string[];
}

export type NutritionStatusId =
  | 'no_data'
  | 'tracking'
  | 'below_target'
  | 'on_target'
  | 'above_target'
  | 'insufficient_data';

export interface FoodRecommendation {
  foodId: string;
  foodName: string;
  categoryLabel: string;
  preparationState: 'raw' | 'cooked' | 'ready';
  suggestedWeightG: number;
  suggestedPortionLabel: string | null;
  nutrients: NutrientValues;
  reason: string;
  coveragePercent: number;
  score: number;
  alternatives: Array<{
    foodId: string;
    foodName: string;
    suggestedWeightG: number;
    nutrients: NutrientValues;
  }>;
}

export interface DailyInsightItem {
  id: string;
  tone: 'info' | 'positive' | 'caution';
  title: string;
  message: string;
}
