import { CustomRecipe, RecipeIngredient } from '../../types/diary';
import { Food, NutrientValues } from '../../types/food';
import { computeRecipeMicronutrients } from '../micronutrients/micronutrientEngine';
import { calculateNutrientsForWeight, sumNutrients } from './portionMath';

export function buildCustomRecipe(params: {
  id?: string;
  name: string;
  ingredients: RecipeIngredient[];
  totalCookedWeightG: number | null;
  servings: number;
  notes?: string;
  createdAt?: string;
  allFoods?: Food[];
}): CustomRecipe {
  const safeServings = Math.max(1, Math.round(params.servings || 1));
  const ingredientNutrients = params.ingredients.map((ing) =>
    calculateNutrientsForWeight(ing.nutrientsPer100g, ing.weightG)
  );
  const aggregated = sumNutrients(ingredientNutrients);
  const total = aggregated.totals;

  const div = (val: number | null): number | null =>
    val === null ? null : Math.round((val / safeServings) * 10) / 10;

  const perServing: NutrientValues = {
    energyKcal: Math.round(total.energyKcal / safeServings),
    proteinG: div(total.proteinG),
    carbohydrateG: div(total.carbohydrateG),
    fatG: div(total.fatG),
    fiberG: div(total.fiberG),
    totalSugarG: div(total.totalSugarG),
    sodiumMg: total.sodiumMg !== null ? Math.round(total.sodiumMg / safeServings) : null,
  };

  const micro = params.allFoods
    ? computeRecipeMicronutrients(params.ingredients, safeServings, params.allFoods)
    : null;

  const now = new Date().toISOString();
  return {
    id: params.id ?? `recipe_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
    name: params.name.trim() || 'Món ăn tự tạo',
    ingredients: params.ingredients,
    totalNutrients: total,
    totalCookedWeightG: params.totalCookedWeightG,
    servings: safeServings,
    perServingNutrients: perServing,
    perServingMicronutrients: micro?.perServingMicronutrients,
    perServingWaterG: micro?.perServingWaterG ?? null,
    hasPartialMicronutrientData: micro?.hasPartialMicronutrientData ?? false,
    isEstimated: !params.totalCookedWeightG,
    notes: params.notes,
    createdAt: params.createdAt ?? now,
    updatedAt: now,
  };
}
