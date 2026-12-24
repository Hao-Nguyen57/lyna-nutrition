import { MealTypeId } from './diary';
import { MicronutrientId } from './micronutrients';

export type LynaProductId =
  | 'lyna-ultra-colostrum'
  | 'lyna-nordic-seal-omega3-s2'
  | 'lyna-nordic-seal-omega3-s3';

export type LynaVerificationStatus = 'verified' | 'needs_confirmation';

export type LynaProductRole = 'nutrition_drink_powder' | 'omega3_supplement';

export type LynaAllergenTag = 'dairy' | 'seafood' | 'egg' | 'nut' | 'animal_gelatine';

export interface FattyAcidsSnapshot {
  /** Verified DHA in mg for the serving/item; null if not declared */
  dhaMg: number | null;
  /** Verified EPA in mg for the serving/item; null if not declared */
  epaMg: number | null;
  /**
   * Verified DHA + EPA in mg ONLY when both DHA and EPA are verified on the same serving basis.
   * Null if either DHA or EPA is missing or unverified.
   */
  dhaPlusEpaMg: number | null;
  /**
   * Verified Total Omega-3 in mg as declared on label.
   * NEVER defaulted to dhaPlusEpaMg!
   */
  totalOmega3Mg: number | null;
  /**
   * Verified ALA (alpha-linolenic acid) in mg.
   * NEVER populated from DHA/EPA!
   */
  alaMg: number | null;
  /** Verified Omega-6 (linoleic acid) in mg; NEVER inferred or guessed */
  omega6Mg: number | null;
  basisDescription: string;
  sourceId: string;
  verificationStatus: LynaVerificationStatus;
}

export interface LynaMicronutrientField {
  amountPerServing: number;
  amountPer100g?: number | null;
  unit: string;
  status: 'verified';
  labelRawValue?: string;
  note?: string;
}

export interface LynaUnconfirmedNutrientField {
  label: string;
  labelValue: string;
  documentValue?: string;
  status: 'needs_confirmation';
  reason: string;
}

export interface LynaBioactiveComponent {
  name: string;
  amountPerServing: number;
  amountPer100g?: number | null;
  unit: string;
  note?: string;
}

export interface LynaMixingPreset {
  id: string;
  groupLabel: string;
  powderInstruction: string;
  waterMl: number;
  frequency: string;
}

export interface LynaHydrationSpec {
  isPowderMixDrink: boolean;
  waterTemperatureWarning: string;
  scoopGramConfirmationNote: string;
  beverageVolumeSeparationNote: string;
  mixingPresets: LynaMixingPreset[];
}

export interface LynaProduct {
  id: LynaProductId;
  name: string;
  shortName: string;
  brand: string;
  productLine: string;
  categoryGroup: string;
  productRole: LynaProductRole;
  /** Main product cover image displayed on suggestion cards & headers */
  imageUrl: string | null;
  imageCaption: string;
  /** Official nutrition label image displayed inside Product Detail modal */
  labelImageUrl?: string | null;
  labelImageCaption?: string;
  accentColor: string;
  visible: boolean;
  /** Serving unit & label basis */
  servingUnit: string;
  servingUnitShort: string;
  /** Verified label basis description (e.g. "1 khẩu phần = 16 g bột" or "1 viên nang") */
  servingBasisLabel: string;
  /** Default number of serving units when opening preview (1 serving 16g for Colostrum, 2 capsules for S2/S3) */
  defaultServings: number;
  minServings: number;
  maxServings: number;
  servingStep: number;
  /**
   * Reference base weight (g) corresponding to `perServingUnit` & `perServingMicronutrients`
   * when product nutrition is scaled by powder weight (e.g. 16 g for Ultra Colostrum).
   */
  referenceBaseGrams?: number | null;
  /**
   * Weight in grams per 1 serving unit when known on label (10 g per 1 scoop for Ultra Colostrum;
   * 1.5 scoops = 16 g exact label serving).
   * Null when serving unit is capsules without declared net weight per capsule.
   */
  gramsPerServingUnit: number | null;
  /** Approximate internal weight (g) strictly for backward-compatible numeric weightG field */
  internalWeightGPerUnit: number;
  servingsPerPackage?: number | null;
  dailyRecommendedText: string;
  maxDailyRecommendedServings: number;
  /** Per 1 serving unit declared nutrition (null = Chưa có dữ liệu, NEVER 0 unless label declares 0) */
  perServingUnit: {
    energyKj: number | null;
    energyKcal: number | null;
    energyConversionNote?: string;
    proteinG: number | null;
    carbohydrateG: number | null;
    sugarG: number | null;
    fatG: number | null;
    saturatedFatG: number | null;
    fiberG: number | null;
    sodiumMg: number | null;
  };
  /** Verified micronutrients in exact system units per 1 serving unit */
  perServingMicronutrients: Partial<Record<MicronutrientId, LynaMicronutrientField>>;
  /** Nutrients present on label/doc with unit discrepancy or conversion pending Lyna confirmation */
  unconfirmedNutrients: LynaUnconfirmedNutrientField[];
  /** Verified fatty acids per 1 serving unit */
  perServingFattyAcids: FattyAcidsSnapshot;
  /** Other verified bioactive / ingredient components per 1 serving unit */
  bioactiveComponents: LynaBioactiveComponent[];
  /** Explicit list of nutrition fields not declared in provided documents */
  missingDataFields: string[];
  /** Guidance & safety */
  targetAudience: string;
  minRecommendedAge: number;
  usageInstructions: string[];
  dosageByGroup?: Array<{ group: string; instruction: string }>;
  ingredients: string[];
  verifiedAllergens: LynaAllergenTag[];
  allergenSummary: string;
  /** False when label does not provide factory cross-contamination allergen-free statement */
  crossContaminationVerified: boolean;
  warnings: string[];
  storageInstructions: string[];
  disclaimer: string;
  /** Provenance & governance */
  sourceDocuments: string[];
  updatedAt: string;
  dataVersion: string;
  verificationStatus: LynaVerificationStatus;
  verificationSummary: string;
  pendingConfirmations: string[];
  hydrationSpec?: LynaHydrationSpec;
}

/**
 * Frozen snapshot stored directly on PlannedMealItem & MealItem at add/confirm time.
 * Updating catalog definitions in the future NEVER alters historical records.
 */
export interface LynaProductItemSnapshot {
  productId: LynaProductId;
  productName: string;
  shortName: string;
  brand: string;
  productRole: LynaProductRole;
  servings: number;
  servingUnitShort: string;
  servingDisplayLabel: string;
  powderWeightG: number | null;
  /** Optional mixing water (mL) explicitly confirmed by user for Ultra Colostrum */
  mixingWaterMl?: number | null;
  energyDeclared: boolean;
  energyKj: number | null;
  fattyAcids: FattyAcidsSnapshot;
  bioactiveHighlights: Array<{ name: string; amount: number; unit: string }>;
  sourceDocuments: string[];
  dataVersion: string;
  verificationStatus: LynaVerificationStatus;
  capturedAt: string;
}

export type LynaSuitabilityStatus =
  | 'available'
  | 'check_required'
  | 'incompatible'
  | 'excluded';

export interface LynaProductSuitability {
  status: LynaSuitabilityStatus;
  badgeLabel: string;
  blockedByVerifiedAllergy: boolean;
  isExcluded: boolean;
  reasons: string[];
  ageWarning: string | null;
  profileCaution: string | null;
}

export interface LynaAgeDoseRule {
  eligibleByAge: boolean;
  perDoseServings: number;
  maxDailyServings: number;
  maxSuggestCount: number;
  doseDescription: string;
}

export interface LynaDailyAllowance {
  eligibleByAge: boolean;
  perDoseServings: number;
  maxDailyServings: number;
  usedTodayServings: number;
  remainingServings: number;
  usedInMealServings: number;
  remainingInMealServings: number;
  suggestedServingsForNextMeal: number;
  isDailyMaxReached: boolean;
  isMealMaxReached: boolean;
  doseDescription: string;
}

export interface CombinedDailyLynaUsage {
  totalServings: number;
  diaryLoggedServings: number;
  unlinkedPlannedServings: number;
  mealLabels: string[];
  /** Combined servings per mealType (Diary actuals + unlinked active MealPlan items; linked items counted ONCE) */
  byMealType: Partial<Record<MealTypeId, number>>;
}

export interface LynaServingLimitValidation {
  ok: boolean;
  error: string | null;
  eligibleByAge: boolean;
  maxPerMeal: number;
  maxDaily: number;
  otherItemsUsed: number;
  remainingForThisAction: number;
  otherItemsUsedInMeal: number;
  remainingInMealForThisAction: number;
  maxAllowedForThisAction: number;
  projectedDailyTotal: number;
  projectedMealTotal: number;
}

export type MicronutrientDeficitStateId =
  | 'reference_disabled'
  | 'insufficient_data'
  | 'below_target'
  | 'met_or_exceeded';

export interface MicronutrientDeficitEvaluation {
  nutrientId: MicronutrientId;
  labelVi: string;
  shortLabel: string;
  unit: string;
  state: MicronutrientDeficitStateId;
  targetValue: number | null;
  totalKnown: number | null;
  deficitAmount: number | null;
  coveredItemCount: number;
  totalItemCount: number;
  reason: string;
}

export interface LynaMicronutrientRecommendation {
  product: LynaProduct;
  suggestedServings: number;
  servingDisplayLabel: string;
  primaryNutrientId: MicronutrientId;
  primaryNutrientLabel: string;
  primaryNutrientUnit: string;
  deficitAmount: number | null;
  providedAmount: number;
  matchedNutrients: Array<{
    nutrientId: MicronutrientId;
    shortLabel: string;
    amount: number;
    unit: string;
  }>;
  reason: string;
  allowance: LynaDailyAllowance;
}

export interface DailyFattyAcidsSummary {
  totalItemsCount: number;
  dhaMg: number | null;
  dhaCoveredCount: number;
  epaMg: number | null;
  epaCoveredCount: number;
  dhaPlusEpaMg: number | null;
  dhaPlusEpaCoveredCount: number;
  totalOmega3Mg: number | null;
  totalOmega3CoveredCount: number;
  alaMg: number | null;
  alaCoveredCount: number;
  omega6Mg: number | null;
  omega6CoveredCount: number;
  hasMissingRegularFoodData: boolean;
  byMeal?: Array<{
    mealType: MealTypeId;
    mealLabel: string;
    totalItemsCount: number;
    dhaPlusEpaMg: number | null;
    dhaPlusEpaCoveredCount: number;
    totalOmega3Mg: number | null;
    totalOmega3CoveredCount: number;
    alaMg: number | null;
    alaCoveredCount: number;
    omega6Mg: number | null;
    omega6CoveredCount: number;
  }>;
  contributors: Array<{
    itemId: string;
    name: string;
    mealType?: MealTypeId;
    mealLabel: string;
    servingLabel: string;
    dhaMg: number | null;
    epaMg: number | null;
    dhaPlusEpaMg: number | null;
    totalOmega3Mg: number | null;
    alaMg?: number | null;
    omega6Mg?: number | null;
  }>;
}
