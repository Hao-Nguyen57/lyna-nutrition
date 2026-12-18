import { MicronutrientId } from './micronutrients';

export type FoodGroupId =
  | 'grains'
  | 'protein_meat'
  | 'dairy'
  | 'legumes_nuts'
  | 'vegetables'
  | 'fruits'
  | 'fats_oils'
  | 'beverages';

export type FoodCategoryV2 =
  | 'grains_starch'
  | 'meat_poultry'
  | 'fish_seafood'
  | 'eggs'
  | 'dairy'
  | 'vegetables'
  | 'fruits'
  | 'legumes_nuts'
  | 'fats_oils'
  | 'seasonings'
  | 'beverages'
  | 'vietnamese_dishes'
  | 'packaged_foods';

export type FoodState = 'raw' | 'cooked' | 'ready';

export type VerificationStatus =
  | 'official'
  | 'recipe_calculated'
  | 'estimated'
  | 'user_custom'
  | 'needs_confirmation';

export interface NutrientValues {
  energyKcal: number;
  proteinG: number | null;
  carbohydrateG: number | null;
  fatG: number | null;
  fiberG: number | null;
  totalSugarG: number | null;
  sodiumMg: number | null;
}

export interface FoodPortion {
  id: string;
  label: string;
  quantity: number;
  weightG: number;
  source: string;
  isEstimated: boolean;
}

export interface Food {
  id: string;
  name: string;
  englishName?: string;
  aliases: string[];
  category: FoodCategoryV2;
  preparationState: FoodState;
  cookingMethod?: string;
  nutrientsPer100g: NutrientValues;
  portions: FoodPortion[];
  source: string;
  dataVersion: string;
  verificationStatus: VerificationStatus;
  limitNote?: string;
  isCustom: boolean;
  incompleteMacros?: boolean;
  densityGPerMl?: number | null;
  /** Optional user-entered micronutrients per 100g for custom foods/recipes (v0.3) */
  customMicronutrientsPer100g?: Partial<Record<MicronutrientId, number | null>>;
  /** Optional moisture (g/100g) for custom foods/recipes (v0.3) */
  customWaterGPer100g?: number | null;
  /** True for dishes reported per serving without gram weight (e.g. VDD VPF dishes) */
  servingOnly?: boolean;
  /** Display unit label when servingOnly is true (e.g. '1 suất (VDD)') */
  servingUnitLabel?: string;
}

// v0.1 compatibility interface (preserved for Portion Calculator & v0.1 tests)
export interface FoodItem {
  id: string;
  name: string;
  group: FoodGroupId;
  state: FoodState;
  kcalPer100g: number;
  proteinPer100g: number;
  carbPer100g: number;
  lipidPer100g: number;
  fiberPer100g: number | null;
  unitName?: string;
  unitGrams?: number;
  source: string;
  sourceNote?: string;
}

export interface FoodGroupMeta {
  id: FoodGroupId;
  label: string;
  shortLabel: string;
  description: string;
}

export interface FoodCategoryMetaV2 {
  id: FoodCategoryV2;
  label: string;
  shortLabel: string;
}

export interface FoodPortionItem {
  food: FoodItem;
  grams: number;
  householdUnitText: string | null;
  kcal: number;
  proteinGrams: number;
  carbGrams: number;
  lipidGrams: number;
  fiberGrams: number | null;
}

export interface DailyPortionPlan {
  items: FoodPortionItem[];
  totals: {
    kcal: number;
    proteinGrams: number;
    carbGrams: number;
    lipidGrams: number;
    fiberGrams: number;
  };
  waterRecommendedMl: number;
  targetKcal: number;
  varianceKcal: number;
  variancePercent: number;
  targetMacros?: {
    proteinGrams: number;
    carbGrams: number;
    lipidGrams: number;
  };
  macroVariance?: {
    proteinGrams: number;
    carbGrams: number;
    lipidGrams: number;
  };
  deviationNotices?: string[];
}
