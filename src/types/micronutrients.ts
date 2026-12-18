export type MicronutrientId =
  | 'vitamin_a'
  | 'vitamin_c'
  | 'vitamin_d'
  | 'vitamin_e'
  | 'vitamin_k'
  | 'vitamin_b1'
  | 'vitamin_b2'
  | 'vitamin_b3'
  | 'vitamin_b5'
  | 'vitamin_b6'
  | 'vitamin_b7'
  | 'vitamin_b9'
  | 'vitamin_b12'
  | 'calcium'
  | 'iron'
  | 'magnesium'
  | 'zinc'
  | 'potassium'
  | 'sodium'
  | 'phosphorus'
  | 'iodine'
  | 'selenium'
  | 'copper'
  | 'manganese';

export type MicronutrientGroup = 'vitamin' | 'mineral';

export interface NutrientDefinition {
  id: MicronutrientId;
  labelVi: string;
  shortLabel: string;
  unit: string;
  form: string;
  group: MicronutrientGroup;
  priority: 'primary' | 'secondary';
  /** True only when a verified adult reference table exists and DB coverage supports comparison */
  analysisEnabled: boolean;
  /** True when the offline food DB has near-zero coverage (e.g., Biotin, Iodine in USDA SR Legacy) */
  lowDatabaseCoverage?: boolean;
  formNote?: string;
}

export type NutrientReferenceKind =
  | 'RDA'
  | 'AI'
  | 'NATIONAL_RNI'
  | 'GUIDELINE_LIMIT'
  | 'UL';

export type IntakeScope =
  | 'total_diet'
  | 'preformed_retinol_only'
  | 'supplements_only'
  | 'supplements_and_fortified_only'
  | 'total_water_beverages_and_food';

export interface NutrientReference {
  nutrientId: MicronutrientId | 'total_water';
  ageMin: number;
  ageMax: number;
  referenceSex: 'male' | 'female' | 'all';
  lifeStage: 'adult_healthy';
  value: number;
  unit: string;
  kind: NutrientReferenceKind;
  intakeScope: IntakeScope;
  sourceId: string;
  locator: string;
  assumptions: string;
  isBioavailabilityDependent?: boolean;
}

export type FoodNutrientStatus =
  | 'verified'
  | 'estimated'
  | 'missing'
  | 'below_loq'
  | 'user_entered';

export type FoodNutrientBasis = 'per_100g' | 'per_100ml';

export type FoodNutrientMethod =
  | 'analytical_direct'
  | 'equivalent_match'
  | 'recipe_calculated'
  | 'user_custom';

export interface FoodNutrientValue {
  foodId: string;
  nutrientId: MicronutrientId;
  amount: number | null;
  unit: string;
  basis: FoodNutrientBasis;
  status: FoodNutrientStatus;
  sourceId: string;
  recordId: string;
  method: FoodNutrientMethod;
  datasetVersion: string;
  note?: string;
}

export interface FoodNutrientSourceMeta {
  sourceId: string;
  recordId: string;
  status: 'verified' | 'estimated';
  method: FoodNutrientMethod;
  datasetVersion: string;
  basis?: FoodNutrientBasis;
  sourceDescription?: string;
  note?: string;
}

export interface FoodMicronutrientProfile {
  foodId: string;
  status: 'verified' | 'estimated';
  method: FoodNutrientMethod;
  sourceId: string;
  recordId: string;
  sourceDescription: string;
  basis: FoodNutrientBasis;
  datasetVersion: string;
  note?: string;
  waterG: number | null;
  nutrients: Partial<Record<MicronutrientId, number>>;
  /** Per-nutrient source override for merged foods where fallback nutrients come from another dataset */
  nutrientSources?: Partial<Record<MicronutrientId, FoodNutrientSourceMeta>>;
}

export interface MealItemMicronutrientEntry {
  amount: number | null;
  unit: string;
  status: FoodNutrientStatus;
  sourceId: string;
  recordId: string;
}

export type MealItemMicronutrientsSnapshot = Partial<
  Record<MicronutrientId, MealItemMicronutrientEntry>
>;

export interface MicronutrientTargetSnapshotEntry {
  nutrientId: MicronutrientId;
  target: NutrientReference | null;
  ul: NutrientReference | null;
  /** Only true when UL applies to total_diet (never true for supplements_only / preformed_retinol_only) */
  ulApplicableToTotalDiet: boolean;
}

export interface DailyMicronutrientReferenceSnapshot {
  eligible: boolean;
  ineligibleReason: string | null;
  ageSnapshot: number;
  sexSnapshot: 'male' | 'female';
  referenceSetVersion: string;
  references: Record<MicronutrientId, MicronutrientTargetSnapshotEntry>;
  waterReference: NutrientReference | null;
}

export type MicronutrientDayStatus =
  | 'no_entries'
  | 'insufficient_data'
  | 'partial_data'
  | 'tracking_today'
  | 'below_rda_logged'
  | 'below_ai_logged'
  | 'meets_reference_logged'
  | 'at_guideline_limit'
  | 'above_guideline_limit'
  | 'above_ul_logged'
  | 'reference_disabled';

export interface MicronutrientContributor {
  foodId: string;
  foodName: string;
  categoryLabel: string;
  mealLabel: string;
  amount: number;
  sharePct: number;
  status: FoodNutrientStatus;
  sourceId?: string;
  recordId?: string;
  isRetrospective?: boolean;
}

export interface DailyMicronutrientItemSummary {
  nutrient: NutrientDefinition;
  /** Unrounded sum across items that have data; null when 0 items have data */
  totalKnown: number | null;
  coveredItemCount: number;
  totalItemCount: number;
  missingItemCount: number;
  coverageRatio: number;
  hasEstimatedData: boolean;
  hasUserEnteredData: boolean;
  hasBelowLoqData: boolean;
  targetRef: NutrientReference | null;
  ulRef: NutrientReference | null;
  ulApplicableToTotalDiet: boolean;
  /** Percentage vs target/limit only when eligible & sufficient coverage */
  percentOfRef: number | null;
  status: MicronutrientDayStatus;
  statusLabel: string;
  statusDetail: string;
  contributors: MicronutrientContributor[];
}

export interface DailyMicronutrientSummary {
  date: string;
  isComplete: boolean;
  totalFoodItems: number;
  eligibleForReferences: boolean;
  ineligibleReason: string | null;
  hasRetrospectiveEstimate: boolean;
  items: DailyMicronutrientItemSummary[];
}

export interface MicronutrientPeriodRow {
  nutrient: NutrientDefinition;
  windowDays: 7 | 30;
  /** Number of completed days with full/eligible coverage for THIS nutrient */
  eligibleDaysCount: number;
  incompleteDataDaysCount: number;
  noDataDaysCount: number;
  /** Average computed ONLY across eligibleDaysCount completed days */
  averageEligible: number | null;
  /** Provisional average across all days that had at least 1 item with data for this nutrient */
  averageProvisional: number | null;
  /** Unique reference values encountered across eligible days (handles reference changes cleanly) */
  referenceGroups: Array<{
    value: number;
    kind: NutrientReferenceKind;
    unit: string;
    sourceId: string;
    sourceLabel?: string;
    locator?: string;
    isFallbackSource?: boolean;
    daysCount: number;
    avgAmount: number;
  }>;
  referenceChangedInPeriod: boolean;
  trendEligible: boolean;
  trendMinDaysRule: number;
  trendLabel: string;
}

export interface MicronutrientPeriodReport {
  endDate: string;
  startDate: string;
  windowDays: 7 | 30;
  minDaysRule: number;
  referenceMode?: 'vdd2025' | 'saved_snapshot';
  referenceSummaryLabel?: string;
  rows: MicronutrientPeriodRow[];
  dayDetails: Array<{
    date: string;
    shortDate: string;
    isComplete: boolean;
    totalItems: number;
    summary: DailyMicronutrientSummary;
  }>;
}

export interface MicronutrientFoodSuggestion {
  foodId: string;
  foodName: string;
  categoryLabel: string;
  preparationState: 'raw' | 'cooked' | 'ready';
  suggestedWeightG: number;
  suggestedVolumeMl: number | null;
  portionLabel: string | null;
  nutrientId: MicronutrientId;
  nutrientAmount: number;
  nutrientUnit: string;
  nutrientStatus: FoodNutrientStatus;
  sourceId: string;
  recordId: string;
  energyKcal: number;
  proteinG: number | null;
  carbohydrateG: number | null;
  fatG: number | null;
  sodiumMg: number | null;
  fitsMealBudget: boolean | null;
  reason: string;
  score: number;
}
