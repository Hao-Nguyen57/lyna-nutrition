import { NutrientValues } from './food';
import { FattyAcidsSnapshot, LynaProductItemSnapshot } from './lynaProduct';
import {
  DailyMicronutrientReferenceSnapshot,
  FoodNutrientStatus,
  MealItemMicronutrientsSnapshot,
} from './micronutrients';
import { NutritionGoalId } from './user';

export type MealTypeId =
  | 'breakfast'
  | 'morning_snack'
  | 'lunch'
  | 'afternoon_snack'
  | 'dinner'
  | 'evening_snack';

export type MealStatus = 'PENDING' | 'IN_PROGRESS' | 'COMPLETED' | 'SKIPPED';

export type RedistributionMode =
  | 'SMART_BALANCE'
  | 'MAIN_MEAL_PRIORITY'
  | 'CUSTOM_DISTRIBUTION';

export type EntryMethod =
  | 'search'
  | 'manual'
  | 'recipe'
  | 'recommendation'
  | 'copied'
  | 'planned_confirmed';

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
  /** True when the item's label does not declare energy (kcal) — NEVER display 0 kcal as verified! */
  incompleteEnergy?: boolean;
  /** Frozen v0.3 micronutrient snapshot captured at log time (never auto-backfilled on old v0.2 records) */
  micronutrientsSnapshot?: MealItemMicronutrientsSnapshot;
  /** Frozen v0.5 essential fatty acids snapshot (DHA, EPA, DHA+EPA, Total Omega-3; never inferred) */
  fattyAcidsSnapshot?: FattyAcidsSnapshot;
  /** Frozen v0.5 Lyna product metadata snapshot captured at log time */
  lynaProductSnapshot?: LynaProductItemSnapshot;
  /** Frozen v0.3 estimated water content (g ≈ mL) from food moisture at log time */
  waterContentG?: number | null;
  waterContentStatus?: FoodNutrientStatus;
  micronutrientDataVersion?: string;
  /** Stable 1:1 link ID with a HydrationEntry so caloric beverages never double-count */
  hydrationLinkId?: string | null;
  /** Optional v0.4 stable link back to a PlannedMealItem.stableItemId for idempotent confirmation & 2-way sync */
  plannedItemId?: string | null;
  mealPlanId?: string | null;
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
  status: MealStatus;
  /** True when this meal was replaced by another snack slot in today's schedule but preserved read-only for already-logged items */
  archivedFromSchedule?: boolean;
  /** v0.2 backward-compatible active target (mirrors originalTarget unless redistributed) */
  targetSnapshot: MealTargetSnapshot;
  originalTarget: MealTargetSnapshot;
  adjustedTarget: MealTargetSnapshot | null;
  skippedAt: string | null;
  skipReason?: string;
  /** Actual consumed items (canonical field kept for v0.2 compatibility) */
  items: MealItem[];
  /** Mirror of actual consumed items per v0.2 redistribution schema */
  actualItems: MealItem[];
  /** Planned items not yet eaten - never counted in actual consumed totals */
  plannedItems: MealItem[];
  lastRedistributedAt: string | null;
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
  /** Frozen BMI evaluation method, label & age-in-months at the time this day was recorded */
  bmiEvaluationMode?: string;
  bmiClassificationLabel?: string;
  bmiAgeMonths?: number | null;
}

export interface RemainingNutrientSummary {
  energyKcal: number;
  proteinG: number;
  carbohydrateG: number;
  fatG: number;
  fiberG: number | null;
}

export interface ExcessNutrientSummary {
  energyKcal: number;
  proteinG: number;
  carbohydrateG: number;
  fatG: number;
}

export interface UnallocatedNutrientSummary {
  energyKcal: number;
  proteinG: number;
  carbohydrateG: number;
  fatG: number;
}

export interface MealRedistributionRecommendation {
  mealType: MealTypeId;
  foodId: string;
  foodName: string;
  categoryLabel: string;
  preparationState: 'raw' | 'cooked' | 'ready';
  suggestedWeightG: number;
  suggestedPortionLabel: string | null;
  nutrients: NutrientValues;
  reason: string;
  actionHint: string;
  coveragePercent: number;
  score: number;
  alternatives: Array<{
    foodId: string;
    foodName: string;
    suggestedWeightG: number;
    nutrients: NutrientValues;
  }>;
}

export interface MealRedistribution {
  id: string;
  date: string;
  skippedMealIds: string[];
  eligibleMealIds: string[];
  redistributionMode: RedistributionMode;
  customPercentages: Record<string, number> | null;
  dailyNutritionTargetSnapshot: NutritionTargetSnapshot;
  actualConsumedSnapshot: NutrientValues;
  remainingNutrients: RemainingNutrientSummary;
  excessNutrients: ExcessNutrientSummary;
  originalDistribution: Record<string, MealTargetSnapshot>;
  adjustedDistribution: Record<string, MealTargetSnapshot>;
  unallocatedNutrients: UnallocatedNutrientSummary;
  recommendedFoods: Record<string, MealRedistributionRecommendation[]>;
  warnings: string[];
  isDayEndedNoMealsLeft: boolean;
  hasIncompleteData: boolean;
  incompleteMacroKcal: number;
  createdAt: string;
  updatedAt: string;
}

export interface DailyDiary {
  id: string;
  date: string; // YYYY-MM-DD in user timezone
  timezone: string;
  profileId: string;
  nutritionTargetSnapshot: NutritionTargetSnapshot;
  meals: Meal[];
  redistributionMode: RedistributionMode;
  customRedistributionPercentages: Record<string, number> | null;
  redistribution: MealRedistribution | null;
  /** Frozen v0.3 micronutrient & water reference snapshot for this day's profile */
  micronutrientReferenceSnapshot?: DailyMicronutrientReferenceSnapshot;
  /** Opt-in retrospective micronutrient estimates stored separately without mutating original MealItems */
  retrospectiveMicronutrientEstimates?: Record<string, MealItemMicronutrientsSnapshot>;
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
  perServingMicronutrients?: MealItemMicronutrientsSnapshot;
  perServingWaterG?: number | null;
  hasPartialMicronutrientData?: boolean;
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
  /** Optional v0.5 list of Lyna product IDs the user chose to hide from suggestions */
  hiddenLynaProductIds?: string[];
  /** Optional v0.5 preference to collapse/hide the Lyna suggestions block */
  hideLynaSuggestions?: boolean;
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
