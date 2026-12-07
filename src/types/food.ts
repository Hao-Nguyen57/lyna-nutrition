export type FoodGroupId =
  | 'grains'
  | 'protein_meat'
  | 'dairy'
  | 'legumes_nuts'
  | 'vegetables'
  | 'fruits'
  | 'fats_oils'
  | 'beverages';

export type FoodState = 'raw' | 'cooked' | 'ready';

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
}
