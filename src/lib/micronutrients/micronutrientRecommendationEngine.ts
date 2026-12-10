import { getCategoryLabelV2 } from '../../data/foodCategoriesV2';
import { getFoodMicronutrientProfile } from '../../data/foodMicronutrientsV3';
import { MICRONUTRIENT_DEFINITION_MAP } from '../../data/micronutrientDefinitions';
import { DailyDiary, Meal, MealItem, MealTypeId, UserFoodPreferences } from '../../types/diary';
import { Food } from '../../types/food';
import {
  MicronutrientFoodSuggestion,
  MicronutrientId,
} from '../../types/micronutrients';
import { matchesDietaryAndAllergyConstraints } from '../diary/dietaryFilter';
import { calculateNutrientsForWeight, sumNutrients } from '../diary/portionMath';
import { buildMealItemMicronutrientsSnapshot } from './micronutrientEngine';

const ALLERGY_SENSITIVE_COMPOSITE_CATEGORIES = new Set([
  'vietnamese_dishes',
  'packaged_foods',
]);

// Known ingredients for packaged/mixed items so allergen checks verify all known ingredients
const KNOWN_ALLERGEN_TAGS_BY_FOOD: Record<string, string[]> = {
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
};

function passesStrictAllergyCheck(food: Food, preferences: UserFoodPreferences): boolean {
  if (!matchesDietaryAndAllergyConstraints(food, preferences)) return false;

  const activePrefs = new Set(
    (preferences.dietaryPreferences ?? []).map((p) => p.toLowerCase().trim())
  );
  if (activePrefs.size === 0) return true;

  const tags = KNOWN_ALLERGEN_TAGS_BY_FOOD[food.id] ?? [];
  if (activePrefs.has('egg_free') && tags.includes('egg')) return false;
  if (activePrefs.has('seafood_free') && tags.includes('seafood')) return false;
  if (activePrefs.has('nut_free') && tags.includes('nut')) return false;
  if (activePrefs.has('dairy_free') && tags.includes('dairy')) return false;
  if (activePrefs.has('vegetarian') && (tags.includes('meat') || tags.includes('seafood'))) {
    return false;
  }

  // Per Section 6: If a multi-ingredient/packaged food cannot be verified safe for active allergies, exclude it!
  const hasAllergyFlag =
    activePrefs.has('dairy_free') ||
    activePrefs.has('seafood_free') ||
    activePrefs.has('egg_free') ||
    activePrefs.has('nut_free');

  if (
    hasAllergyFlag &&
    (ALLERGY_SENSITIVE_COMPOSITE_CATEGORIES.has(food.category) || food.isCustom) &&
    (tags.includes('unverified_seasoning') || tags.includes('unverified_additive') || food.isCustom)
  ) {
    return false;
  }

  return true;
}

export interface MicronutrientSuggestionParams {
  nutrientId: MicronutrientId;
  allFoods: Food[];
  preferences: UserFoodPreferences;
  targetMeal: Meal | null;
  dailySodiumConsumedMg: number | null;
  limit?: number;
}

/**
 * Generates realistic Vietnamese food suggestions rich in `nutrientId`.
 * Never suggests supplements, never suggests into SKIPPED meals, strictly filters allergens,
 * penalizes meal kcal budget overflow and excess sodium.
 */
export function generateMicronutrientFoodSuggestions(
  params: MicronutrientSuggestionParams
): MicronutrientFoodSuggestion[] {
  const {
    nutrientId,
    allFoods,
    preferences,
    targetMeal,
    dailySodiumConsumedMg,
    limit = 6,
  } = params;

  // Never suggest foods to chase sodium (WHO limit) or supplements
  if (nutrientId === 'sodium') return [];
  if (targetMeal && targetMeal.status === 'SKIPPED') return [];

  const def = MICRONUTRIENT_DEFINITION_MAP[nutrientId];

  // Meal remaining kcal budget (if meal active)
  let mealRemainingKcal: number | null = null;
  if (targetMeal) {
    const activeTarget = targetMeal.adjustedTarget ?? targetMeal.originalTarget;
    const consumedMeal = sumNutrients(targetMeal.items.map((it) => it.nutrientsSnapshot)).totals;
    mealRemainingKcal = Math.max(0, activeTarget.targetEnergyKcal - consumedMeal.energyKcal);
  }

  const sodiumTight = (dailySodiumConsumedMg ?? 0) >= 1400;
  const candidates: MicronutrientFoodSuggestion[] = [];

  for (const food of allFoods) {
    // Only everyday foods — exclude raw meats/grains/seasonings/supplements (whey powder)
    if (food.preparationState === 'raw' && food.category !== 'vegetables' && food.category !== 'fruits') {
      continue;
    }
    if (food.category === 'seasonings' || food.category === 'fats_oils') continue;
    if (food.id === 'whey-protein-powder' || food.id === 'nuoc-loc') continue;
    if (!passesStrictAllergyCheck(food, preferences)) continue;

    const profile = getFoodMicronutrientProfile(food.id);
    if (!profile) continue;
    const per100 = profile.nutrients[nutrientId];
    if (typeof per100 !== 'number' || !Number.isFinite(per100) || per100 <= 0) continue;

    // Pick a realistic standard portion from the food's verified household portions
    const preferredPortion = food.portions[0];
    const suggestedWeightG = preferredPortion
      ? Math.min(250, Math.max(25, preferredPortion.weightG))
      : 100;
    const portionLabel = preferredPortion ? preferredPortion.label : `${suggestedWeightG} g`;
    const suggestedVolumeMl =
      food.densityGPerMl && food.densityGPerMl > 0
        ? Math.round(suggestedWeightG / food.densityGPerMl)
        : null;

    const nutrientAmount = (per100 * suggestedWeightG) / 100;
    const macros = calculateNutrientsForWeight(food.nutrientsPer100g, suggestedWeightG);
    const sodiumPer100 = profile.nutrients.sodium ?? food.nutrientsPer100g.sodiumMg;
    const sodiumMg =
      sodiumPer100 !== null && sodiumPer100 !== undefined
        ? (sodiumPer100 * suggestedWeightG) / 100
        : null;

    // Hard guard: never recommend high-sodium foods (> 450 mg/portion, or > 250 mg if sodium is tight)
    if (sodiumMg !== null && sodiumMg > (sodiumTight ? 250 : 450)) {
      continue;
    }

    const fitsMealBudget =
      mealRemainingKcal !== null ? macros.energyKcal <= mealRemainingKcal + 40 : null;

    // Ranking score: nutrient contribution, reliability, meal kcal fit, low sodium
    let score = nutrientAmount * 10;
    if (profile.status === 'verified') score *= 1.25;
    if (preferences.favoriteFoodIds.includes(food.id)) score *= 1.1;
    if (fitsMealBudget === false) {
      score *= 0.55; // Penalize meal budget overflow
    }
    if (sodiumMg !== null && sodiumMg > 180) {
      score *= 0.8;
    }

    const reasonParts: string[] = [
      `Giàu ${def.shortLabel} (${profile.status === 'verified' ? 'dữ liệu USDA trực tiếp' : 'ước tính từ thực phẩm tương đương'})`,
    ];
    if (sodiumMg !== null && sodiumMg <= 80) {
      reasonParts.push('ít natri');
    }
    if (fitsMealBudget === true) {
      reasonParts.push('phù hợp ngân sách calo bữa');
    } else if (fitsMealBudget === false) {
      reasonParts.push('sẽ vượt nhẹ ngân sách calo bữa hiện tại');
    }

    candidates.push({
      foodId: food.id,
      foodName: food.name,
      categoryLabel: getCategoryLabelV2(food.category),
      preparationState: food.preparationState,
      suggestedWeightG,
      suggestedVolumeMl,
      portionLabel,
      nutrientId,
      nutrientAmount,
      nutrientUnit: def.unit,
      nutrientStatus: profile.status,
      sourceId: profile.sourceId,
      recordId: profile.recordId,
      energyKcal: macros.energyKcal,
      proteinG: macros.proteinG,
      carbohydrateG: macros.carbohydrateG,
      fatG: macros.fatG,
      sodiumMg,
      fitsMealBudget,
      reason: reasonParts.join(' · '),
      score,
    });
  }

  return candidates.sort((a, b) => b.score - a.score).slice(0, limit);
}

/**
 * Computes exact before-vs-after preview diff when adding a suggestion OR swapping an existing meal item.
 */
export function previewSuggestionMealDelta(params: {
  suggestion: MicronutrientFoodSuggestion;
  replaceItem?: MealItem | null;
  allFoods: Food[];
}): {
  deltaKcal: number;
  deltaProteinG: number | null;
  deltaCarbG: number | null;
  deltaFatG: number | null;
  deltaSodiumMg: number | null;
  deltaTargetNutrient: number;
  targetNutrientUnit: string;
} {
  const { suggestion, replaceItem, allFoods } = params;
  if (!replaceItem) {
    return {
      deltaKcal: suggestion.energyKcal,
      deltaProteinG: suggestion.proteinG,
      deltaCarbG: suggestion.carbohydrateG,
      deltaFatG: suggestion.fatG,
      deltaSodiumMg: suggestion.sodiumMg,
      deltaTargetNutrient: suggestion.nutrientAmount,
      targetNutrientUnit: suggestion.nutrientUnit,
    };
  }

  let oldTargetVal = replaceItem.micronutrientsSnapshot?.[suggestion.nutrientId]?.amount ?? null;
  if (oldTargetVal === null) {
    const oldFood = allFoods.find((f) => f.id === replaceItem.foodId);
    if (oldFood) {
      oldTargetVal =
        buildMealItemMicronutrientsSnapshot(oldFood, replaceItem.weightG).micronutrientsSnapshot[
          suggestion.nutrientId
        ]?.amount ?? 0;
    } else {
      oldTargetVal = 0;
    }
  }

  const oldNut = replaceItem.nutrientsSnapshot;
  return {
    deltaKcal: suggestion.energyKcal - oldNut.energyKcal,
    deltaProteinG:
      suggestion.proteinG !== null && oldNut.proteinG !== null
        ? Math.round((suggestion.proteinG - oldNut.proteinG) * 10) / 10
        : null,
    deltaCarbG:
      suggestion.carbohydrateG !== null && oldNut.carbohydrateG !== null
        ? Math.round((suggestion.carbohydrateG - oldNut.carbohydrateG) * 10) / 10
        : null,
    deltaFatG:
      suggestion.fatG !== null && oldNut.fatG !== null
        ? Math.round((suggestion.fatG - oldNut.fatG) * 10) / 10
        : null,
    deltaSodiumMg:
      suggestion.sodiumMg !== null && oldNut.sodiumMg !== null
        ? Math.round((suggestion.sodiumMg - oldNut.sodiumMg) * 10) / 10
        : null,
    deltaTargetNutrient: suggestion.nutrientAmount - oldTargetVal,
    targetNutrientUnit: suggestion.nutrientUnit,
  };
}

export function getActiveMealsForSuggestion(diary: DailyDiary): Meal[] {
  return diary.meals.filter((m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS');
}

export function pickFallbackActiveMealType(
  diary: DailyDiary,
  preferred?: MealTypeId | null
): MealTypeId | null {
  const active = getActiveMealsForSuggestion(diary);
  if (active.length === 0) return null;
  if (preferred && active.some((m) => m.mealType === preferred)) return preferred;
  return active[0].mealType;
}
