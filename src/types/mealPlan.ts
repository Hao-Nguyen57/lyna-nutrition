import {
  MealTargetSnapshot,
  MealTypeId,
  NutritionTargetSnapshot,
  RedistributionMode,
  UnallocatedNutrientSummary,
} from './diary';
import { FoodCategoryV2, NutrientValues, VerificationStatus } from './food';
import {
  DailyFattyAcidsSummary,
  FattyAcidsSnapshot,
  LynaProductItemSnapshot,
} from './lynaProduct';
import {
  DailyMicronutrientReferenceSnapshot,
  FoodNutrientStatus,
  MealItemMicronutrientsSnapshot,
  MicronutrientId,
} from './micronutrients';
import { ActivityLevelId, BiologicalSex, NutritionGoalId } from './user';

export type MealPlanDurationDays = 7 | 14 | 30;
export type MealPlanRepetitionMode = 'variety' | 'allow_repeat';
export type PlannedItemKind =
  | 'single_food'
  | 'vietnamese_dish'
  | 'custom_recipe'
  | 'lyna_product';
export type PlannedMealStatus = 'active' | 'skipped';

export interface PlannedItemPortion {
  weightG: number;
  quantity: number;
  portionId: string | null;
  portionLabel: string | null;
}

export interface PlannedFoodSnapshot {
  id: string;
  name: string;
  category: FoodCategoryV2;
  categoryLabel: string;
  preparationState: 'raw' | 'cooked' | 'ready';
  kind: PlannedItemKind;
  nutrientsPer100g: NutrientValues;
  source: string;
  dataVersion: string;
  verificationStatus: VerificationStatus;
  ingredients?: Array<{ foodId: string; foodName: string; weightG: number }>;
  allergenTags?: string[];
  micronutrientSourceRecordId?: string | null;
}

export interface PlannedMealItem {
  stableItemId: string;
  foodId: string;
  recipeId?: string | null;
  foodSnapshot: PlannedFoodSnapshot;
  portion: PlannedItemPortion;
  nutritionSnapshot: NutrientValues;
  incompleteMacros?: boolean;
  /** True when the item's label does not declare energy (e.g., Omega-3 S2/S3 capsules) */
  incompleteEnergy?: boolean;
  micronutrientsSnapshot?: MealItemMicronutrientsSnapshot;
  /** Frozen v0.5 essential fatty acids snapshot */
  fattyAcidsSnapshot?: FattyAcidsSnapshot;
  /** Frozen v0.5 Lyna product metadata snapshot */
  lynaProductSnapshot?: LynaProductItemSnapshot;
  waterContentG?: number | null;
  waterContentStatus?: FoodNutrientStatus;
  micronutrientDataVersion?: string;
  locked: boolean;
  /** Linked MealItem.id inside DailyDiary[date] once confirmed as eaten (or linked to existing manual entry) */
  diaryEntryId: string | null;
  linkedDiaryDate?: string | null;
  linkedDiaryMealType?: MealTypeId | null;
  linkedConfirmedAt?: string | null;
}

export interface PlannedMeal {
  mealId: string;
  mealType: MealTypeId;
  label: string;
  status: PlannedMealStatus;
  originalTarget: MealTargetSnapshot;
  adjustedTarget: MealTargetSnapshot | null;
  /** Active target used for planning (adjustedTarget ?? originalTarget) */
  targetSnapshot: MealTargetSnapshot;
  items: PlannedMealItem[];
  skippedAt: string | null;
  needsMoreFoods: boolean;
  emptyReason: string | null;
}

export interface MealPlanDay {
  date: string; // YYYY-MM-DD in local timezone
  dayIndex: number; // 0..6 (extensible to 0..29)
  targetSnapshot: NutritionTargetSnapshot;
  micronutrientReferenceSnapshot?: DailyMicronutrientReferenceSnapshot;
  redistributionMode: RedistributionMode;
  customRedistributionPercentages: Record<string, number> | null;
  unallocatedNutrients: UnallocatedNutrientSummary;
  redistributionWarnings: string[];
  meals: PlannedMeal[];
}

export interface MealPlanProfileSnapshot {
  profileId: string;
  name: string;
  age: number;
  biologicalSex: BiologicalSex;
  heightCm: number;
  weightKg: number;
  activityLevel: ActivityLevelId;
  goal: NutritionGoalId;
  mealsPerDay: 3 | 4 | 5 | 6;
  mealEnergyPercentages: number[];
}

export interface MealPlanPreferencesSnapshot {
  dietaryPreferences: string[];
  excludedFoodIds: string[];
  favoriteFoodIds: string[];
  repetitionMode: MealPlanRepetitionMode;
}

export interface MealPlan {
  id: string;
  version: string;
  /** Phase 1 = 7 days; model designed to scale cleanly to 14–30 days */
  durationDays: number;
  startDate: string;
  endDate: string;
  timezone: string;
  createdAt: string;
  updatedAt: string;
  profileSnapshot: MealPlanProfileSnapshot;
  targetSnapshot: NutritionTargetSnapshot;
  micronutrientReferenceSnapshot?: DailyMicronutrientReferenceSnapshot;
  preferencesSnapshot: MealPlanPreferencesSnapshot;
  days: MealPlanDay[];
}

export interface SwapCandidatePreview {
  foodId: string;
  recipeId?: string | null;
  foodName: string;
  categoryLabel: string;
  kind: PlannedItemKind;
  preparationState: 'raw' | 'cooked' | 'ready';
  suggestedPortion: PlannedItemPortion;
  newNutrients: NutrientValues;
  oldNutrients: NutrientValues;
  mealDelta: {
    energyKcal: number;
    proteinG: number;
    carbohydrateG: number;
    fatG: number;
  };
  newMealTotals: {
    energyKcal: number;
    proteinG: number;
    carbohydrateG: number;
    fatG: number;
  };
  dayDelta: {
    energyKcal: number;
    proteinG: number;
    carbohydrateG: number;
    fatG: number;
  };
  newDayTotals: {
    energyKcal: number;
    proteinG: number;
    carbohydrateG: number;
    fatG: number;
  };
  micronutrientHighlights: Array<{
    nutrientId: MicronutrientId;
    labelVi: string;
    shortLabel: string;
    unit: string;
    newAmount: number | null;
    oldAmount: number | null;
  }>;
  reason: string;
  score: number;
}

export interface IncompleteMacroFields {
  protein: boolean;
  carbohydrate: boolean;
  fat: boolean;
}

export interface MealPlanDaySummary {
  date: string;
  activeMealCount: number;
  skippedMealCount: number;
  totalItems: number;
  lockedItemsCount: number;
  loggedItemsCount: number;
  plannedTotals: NutrientValues;
  hasIncompleteMacros: boolean;
  incompleteMacroFields?: IncompleteMacroFields;
  hasIncompleteEnergy?: boolean;
  fattyAcids?: DailyFattyAcidsSummary;
  variance: {
    energyKcal: number;
    proteinG: number | null;
    carbohydrateG: number | null;
    fatG: number | null;
  };
  mealsNeedingFoods: MealTypeId[];
  micronutrients: {
    coveredNutrientsCount: number;
    totalNutrientsCount: number;
    hasIncompleteMicronutrientData: boolean;
    referenceSetVersion?: string | null;
    referenceSourceLabel?: string | null;
    highlights: Array<{
      nutrientId: MicronutrientId;
      labelVi: string;
      shortLabel: string;
      unit: string;
      totalKnown: number | null;
      coveredItemCount: number;
      totalItemCount: number;
      refValue: number | null;
      refKind: string | null;
      refSourceId?: string | null;
      refSourceLabel?: string | null;
      refLocator?: string | null;
      isFallbackSource?: boolean;
      percentOfRef: number | null;
    }>;
  };
}
