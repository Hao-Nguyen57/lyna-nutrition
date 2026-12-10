import { MealTypeId } from './diary';

export type BeverageTypeId =
  | 'plain_water'
  | 'tea_unsweetened'
  | 'coffee_black'
  | 'milk_dairy'
  | 'soy_milk'
  | 'juice'
  | 'coconut_water'
  | 'sweetened_beverage'
  | 'other_beverage';

export interface BeverageTypeMeta {
  id: BeverageTypeId;
  labelVi: string;
  /** Optional default foodId from foodsV2 when user chooses to also log calories/macros */
  defaultFoodId: string | null;
  /** Default density g/mL when verified in food DB; null if unknown */
  densityGPerMl: number | null;
  /** Verified moisture fraction (mL water per 100 mL drink) if known from USDA SR Legacy; null if unknown */
  waterMlPer100Ml: number | null;
  waterSourceId?: string;
  waterRecordId?: string;
  waterEstimateStatus: 'verified' | 'estimated' | 'missing';
  hasCalories: boolean;
}

export interface HydrationEntry {
  id: string;
  /** YYYY-MM-DD in user's local timezone (Asia/Ho_Chi_Minh) */
  date: string;
  /** HH:mm in user's local timezone */
  time: string;
  beverageType: BeverageTypeId;
  label: string;
  volumeMl: number;
  /** Estimated water content (mL) strictly separate from beverage volume; null when composition unknown */
  estimatedWaterMl: number | null;
  waterEstimateStatus: 'verified' | 'estimated' | 'missing';
  sourceId?: string;
  recordId?: string;
  /** Stable link ID tying a caloric beverage 1:1 with a MealItem in DailyDiary so nothing double-counts */
  hydrationLinkId: string | null;
  linkedFoodId?: string | null;
  linkedMealType?: MealTypeId | null;
  linkedMealItemId?: string | null;
  notes?: string;
  createdAt: string;
  updatedAt: string;
}

export interface HydrationGoalSettings {
  enabled: boolean;
  /** User-defined personal goal for recorded beverage volume (mL); null means tracking mL without % target */
  customBeverageGoalMl: number | null;
}

export interface DailyHydrationLog {
  date: string;
  entries: HydrationEntry[];
  /** Snapshot of user's custom beverage goal on this date */
  customGoalSnapshotMl: number | null;
  /** Snapshot of EFSA total water AI (beverages + food) on this date, or null if outside scope/restricted */
  scientificTotalWaterRefMl: number | null;
  scientificRefSourceId: string | null;
  updatedAt: string;
}

export interface DailyHydrationSummary {
  date: string;
  entriesCount: number;
  /** 1. Plain water strictly */
  plainWaterMl: number;
  /** 2. All recorded beverage volume (mL) — denominator for user's customBeverageGoalMl */
  totalBeverageVolumeMl: number;
  /** 3a. Estimated water from recorded beverages (only entries with water data) */
  estimatedWaterFromBeveragesMl: number | null;
  beverageEntriesWithWaterData: number;
  /** 3b. Estimated water from non-linked food items in DailyDiary (never double-counting linked drinks!) */
  estimatedWaterFromFoodsMl: number | null;
  foodItemsWithWaterData: number;
  totalNonLinkedFoodItems: number;
  /** 3. Combined estimated total water from beverages + foods (null if neither has data) */
  estimatedTotalWaterMl: number | null;
  /** True when at least one beverage or food item lacks moisture composition data */
  isPartialWaterEstimate: boolean;
  /** User's custom goal for recorded beverage volume (null if disabled/unset) */
  customBeverageGoalMl: number | null;
  customGoalCompletionPct: number | null;
  /** Scientific EFSA total-water AI (beverages + food), strictly separated from beverage goal */
  scientificTotalWaterRefMl: number | null;
  scientificTotalWaterPct: number | null;
  scientificRefSourceId: string | null;
  scientificRefIneligibleReason: string | null;
}
