import { CustomRecipe, UserFoodPreferences } from '../../types/diary';
import { Food } from '../../types/food';
import { PlannedItemKind } from '../../types/mealPlan';
import { inferFoodAllergenTags, matchesDietaryAndAllergyConstraints } from '../diary/dietaryFilter';

/**
 * Verified allergen/ingredient tags for composite Vietnamese dishes & packaged foods.
 * Mirrors the strict safety model in v0.3 micronutrientRecommendationEngine.ts:
 * If a composite/custom food cannot be verified safe for an active allergy, NEVER assume it is safe!
 */
export const VERIFIED_COMPOSITE_ALLERGEN_TAGS: Record<string, string[]> = {
  'banh-mi-viet-nam': ['wheat'],
  'banh-mi-nguyen-cam': ['wheat'],
  'banh-mi-thit': ['wheat', 'meat', 'egg'],
  'com-tam-suon-bi-cha': ['meat', 'egg', 'seafood'],
  'bun-thit-nuong': ['meat', 'nut', 'seafood'],
  'pho-bo-tai-chin': ['meat', 'seafood'],
  'bun-bo-hue': ['meat', 'seafood'],
  'hu-tieu-thit': ['meat', 'seafood'],
  'banh-cuon-nhan-thit': ['meat', 'seafood'],
  'xoi-ga-xe': ['meat'],
  'chao-thit-bam': ['meat', 'seafood'],
  'thit-kho-trung': ['meat', 'egg', 'seafood'],
  'ca-kho-to': ['seafood'],
  'canh-chua-ca': ['seafood'],
  'canh-cai-thit-bam': ['meat', 'seafood'],
  'banh-quy-yen-mach': ['wheat', 'dairy', 'egg'],
  'mi-an-lien-goi': ['wheat', 'unverified_seasoning'],
  'xuc-xich-tiet-trung': ['meat', 'unverified_additive'],
  'ca-phe-sua-da': ['dairy'],
  'whey-protein-powder': ['dairy'],
};

const COMPOSITE_CATEGORIES = new Set(['vietnamese_dishes', 'packaged_foods']);

export function classifyFoodKind(food: Food, isCustomRecipe = false): PlannedItemKind {
  if (isCustomRecipe || food.id.startsWith('recipe_')) return 'custom_recipe';
  if (food.category === 'vietnamese_dishes') return 'vietnamese_dish';
  return 'single_food';
}

export function getAllergenTagsForFood(food: Food): string[] {
  const tags = new Set<string>([
    ...(VERIFIED_COMPOSITE_ALLERGEN_TAGS[food.id] ?? []),
    ...inferFoodAllergenTags(food),
  ]);
  if (food.category === 'dairy') tags.add('dairy');
  if (food.category === 'fish_seafood') tags.add('seafood');
  if (food.category === 'eggs') tags.add('egg');
  if (food.category === 'meat_poultry') tags.add('meat');
  if (['lac-rang', 'hat-dieu-rang', 'hanh-nhan-rang', 'hat-chia-kho'].includes(food.id)) {
    tags.add('nut');
  }
  return Array.from(tags);
}

/**
 * Strict allergy & dietary suitability check for the Smart Meal Planner.
 * - Enforces all v0.2 dietaryFilter constraints (excludedFoodIds, vegetarian, dairy_free, seafood_free, egg_free, nut_free).
 * - Enforces strict composite-dish ingredient tags (e.g., fish sauce in Vietnamese noodle soups for seafood_free, peanuts in bún thịt nướng for nut_free).
 * - Conservative guard: if user has ANY active allergy flag, excludes unverified composite/packaged/custom foods whose full allergen profile is unknown.
 */
export function passesStrictPlannerSafety(
  food: Food,
  preferences?: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'> | null
): boolean {
  if (!matchesDietaryAndAllergyConstraints(food, preferences)) {
    return false;
  }

  const activePrefs = new Set(
    (preferences?.dietaryPreferences ?? []).map((p) => p.toLowerCase().trim())
  );
  if (activePrefs.size === 0) return true;

  const tags = getAllergenTagsForFood(food);
  if (activePrefs.has('egg_free') && tags.includes('egg')) return false;
  if (activePrefs.has('seafood_free') && tags.includes('seafood')) return false;
  if (activePrefs.has('nut_free') && tags.includes('nut')) return false;
  if (activePrefs.has('dairy_free') && tags.includes('dairy')) return false;
  if (
    (activePrefs.has('vegetarian') || activePrefs.has('chay')) &&
    (tags.includes('meat') || tags.includes('seafood'))
  ) {
    return false;
  }

  const hasAllergyFlag =
    activePrefs.has('dairy_free') ||
    activePrefs.has('seafood_free') ||
    activePrefs.has('egg_free') ||
    activePrefs.has('nut_free');

  if (hasAllergyFlag) {
    // Unverified custom foods (not custom recipes with checked ingredients) cannot be assumed allergy-safe
    if (food.isCustom) return false;
    if (
      COMPOSITE_CATEGORIES.has(food.category) &&
      !(food.id in VERIFIED_COMPOSITE_ALLERGEN_TAGS)
    ) {
      return false;
    }
    if (
      COMPOSITE_CATEGORIES.has(food.category) &&
      (tags.includes('unverified_seasoning') || tags.includes('unverified_additive'))
    ) {
      return false;
    }
  }

  return true;
}

/**
 * Checks whether a user CustomRecipe is safe under active allergy/dietary constraints
 * by verifying EVERY ingredient against `passesStrictPlannerSafety`.
 * If any ingredient cannot be resolved or fails safety, the recipe is NOT assumed safe!
 */
export function passesStrictRecipeSafety(
  recipe: CustomRecipe,
  allFoods: Food[],
  preferences?: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'> | null
): boolean {
  if (!preferences) return true;
  if (preferences.excludedFoodIds?.includes(`recipe_${recipe.id}`)) return false;

  const activePrefs = preferences.dietaryPreferences ?? [];
  if (activePrefs.length === 0) return true;
  if (!recipe.ingredients || recipe.ingredients.length === 0) return false;

  const foodMap = new Map(allFoods.map((f) => [f.id, f]));
  for (const ing of recipe.ingredients) {
    const ingFood = foodMap.get(ing.foodId);
    if (!ingFood) {
      // Unknown ingredient -> cannot verify allergen safety!
      return false;
    }
    if (!passesStrictPlannerSafety(ingFood, preferences)) {
      return false;
    }
  }
  return true;
}

/**
 * Converts a CustomRecipe into a Food-shaped adapter so the planner can evaluate/schedule it
 * using the exact per-serving calculation already established in v0.2/v0.3.
 */
export function customRecipeToPlannerFood(recipe: CustomRecipe): Food {
  const perServingWeightG =
    recipe.totalCookedWeightG && recipe.totalCookedWeightG > 0 && recipe.servings > 0
      ? Math.round((recipe.totalCookedWeightG / recipe.servings) * 10) / 10
      : Math.max(
          50,
          Math.round(
            (recipe.ingredients.reduce((s, i) => s + i.weightG, 0) /
              Math.max(1, recipe.servings)) *
              10
          ) / 10
        );

  const scaleTo100 = perServingWeightG > 0 ? 100 / perServingWeightG : 1;
  const ps = recipe.perServingNutrients;

  return {
    id: `recipe_${recipe.id}`,
    name: recipe.name,
    aliases: [],
    category: 'vietnamese_dishes',
    preparationState: 'cooked',
    nutrientsPer100g: {
      energyKcal: Math.round(ps.energyKcal * scaleTo100),
      proteinG: ps.proteinG !== null ? Math.round(ps.proteinG * scaleTo100 * 10) / 10 : null,
      carbohydrateG:
        ps.carbohydrateG !== null ? Math.round(ps.carbohydrateG * scaleTo100 * 10) / 10 : null,
      fatG: ps.fatG !== null ? Math.round(ps.fatG * scaleTo100 * 10) / 10 : null,
      fiberG: ps.fiberG !== null ? Math.round(ps.fiberG * scaleTo100 * 10) / 10 : null,
      totalSugarG:
        ps.totalSugarG !== null ? Math.round(ps.totalSugarG * scaleTo100 * 10) / 10 : null,
      sodiumMg: ps.sodiumMg !== null ? Math.round(ps.sodiumMg * scaleTo100) : null,
    },
    portions: [
      {
        id: `serving_${recipe.id}`,
        label: '1 khẩu phần công thức',
        quantity: 1,
        weightG: perServingWeightG,
        source: 'Công thức cá nhân',
        isEstimated: recipe.isEstimated,
      },
    ],
    source: 'Công thức cá nhân',
    dataVersion: 'custom-recipe-v0.2',
    verificationStatus: 'recipe_calculated',
    isCustom: true,
    incompleteMacros:
      ps.proteinG === null || ps.carbohydrateG === null || ps.fatG === null,
  };
}
