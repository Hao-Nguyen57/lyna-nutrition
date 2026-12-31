import type { SupabaseClient } from '@supabase/supabase-js';
import { computeNutritionPlan } from '../lib/nutrition';
import { reconcileMealPlanWithDiaries } from '../lib/planner/mealPlannerEngine';
import { summarizeDailyDiary } from '../lib/diary/diaryEngine';
import { summarizeDailyHydration } from '../lib/hydration/hydrationEngine';
import {
  DEFAULT_APP_SETTINGS_V2,
  DEFAULT_FOOD_PREFERENCES,
  DEFAULT_HYDRATION_SETTINGS,
  normalizeTrackedFattyAcidIds,
  normalizeTrackedMicronutrientIds,
  sanitizeHydrationLinks,
  type AppSettingsV2,
} from './storageV2';
import { DEFAULT_USER_PROFILE, sanitizeProfileSexCondition } from './storage';
import { LEGAL_POLICY_VERSIONS } from '../types/account';
import {
  CustomerFormInput,
  CustomerListItem,
  CustomerNoteCategory,
  CustomerNoteRecord,
  CustomerTrackingStatus,
  CustomerWorkspaceBundle,
} from '../types/customer';
import { CustomRecipe, DailyDiary, MealTypeId, UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { DailyHydrationLog, HydrationGoalSettings } from '../types/hydration';
import { MealPlan, MealPlanDay, PlannedMeal, PlannedMealItem } from '../types/mealPlan';
import {
  ActivityLevelId,
  BiologicalSex,
  MacroRatioOverride,
  NutritionGoalId,
  SnackMealTypeId,
  SpecialConditionId,
  UserProfile,
  WeightChangeRateKgPerWeek,
} from '../types/user';
import { WeightLogEntry } from '../types/weightLog';

// ============================================================================
// Pure Domain Helpers
// ============================================================================

export function computeAgeFromBirthDate(
  birthDate: string,
  referenceDate: Date = new Date()
): { age: number; ageExtraMonths: number | null } | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)) return null;
  const [y, m, d] = birthDate.split('-').map(Number);
  const dob = new Date(y, m - 1, d);
  if (Number.isNaN(dob.getTime()) || dob.getFullYear() !== y || dob.getMonth() !== m - 1 || dob.getDate() !== d) {
    return null;
  }
  const refY = referenceDate.getFullYear();
  const refM = referenceDate.getMonth();
  const refD = referenceDate.getDate();

  let years = refY - y;
  let months = refM - (m - 1);
  if (refD < d) {
    months -= 1;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }
  if (years < 1 || years > 120) return null;
  return {
    age: years,
    ageExtraMonths: years < 19 ? months : null,
  };
}

export function buildDefaultWorkspaceBundleForCustomer(
  customerId: string,
  input: CustomerFormInput
): CustomerWorkspaceBundle {
  const now = new Date().toISOString();
  const profile: UserProfile = sanitizeProfileSexCondition({
    ...DEFAULT_USER_PROFILE,
    id: customerId,
    name: input.fullName.trim(),
    age: input.age,
    ageExtraMonths: input.age < 19 ? (input.ageExtraMonths ?? null) : null,
    birthDate: input.birthDate || null,
    biologicalSex: input.biologicalSex,
    heightCm: input.heightCm,
    weightKg: input.weightKg,
    targetWeightKg: input.targetWeightKg,
    activityLevel: input.activityLevel,
    workoutsPerWeek: input.workoutsPerWeek,
    goal: input.goal,
    specialCondition: input.specialCondition,
    pregnancyTrimester:
      input.specialCondition === 'pregnant' ? (input.pregnancyTrimester ?? 2) : undefined,
    fluidOrElectrolyteRestriction: Boolean(input.fluidOrElectrolyteRestriction),
    updatedAt: now,
  });

  const preferences: UserFoodPreferences = {
    ...DEFAULT_FOOD_PREFERENCES,
    dietaryPreferences: Array.from(new Set(input.dietaryPreferences ?? [])),
    excludedFoodIds: Array.from(new Set(input.excludedFoodIds ?? [])),
  };

  return {
    profile,
    diaries: {},
    customFoods: [],
    customRecipes: [],
    preferences,
    appSettings: { ...DEFAULT_APP_SETTINGS_V2 },
    hydrationLogs: {},
    hydrationSettings: { ...DEFAULT_HYDRATION_SETTINGS },
    mealPlan: null,
    weightLogs: [],
  };
}

export interface ProductLogRowInput {
  customer_id: string;
  client_item_id: string;
  source_kind: 'diary' | 'meal_plan';
  log_date: string;
  meal_type: string;
  product_id: string;
  product_name: string;
  servings: number;
  serving_unit: string;
  powder_grams: number | null;
  mixing_water_ml: number | null;
  dha_plus_epa_mg: number | null;
  snapshot: Record<string, unknown>;
}

/**
 * Pure helper extracting canonical `product_logs` rows from DailyDiary and MealPlan
 * so Lyna product usage (Ultra Colostrum, Nordic Seal Omega-3 S2/S3) is synced cleanly.
 */
export function extractLynaProductLogRows(
  customerId: string,
  diaries: Record<string, DailyDiary>,
  mealPlan: MealPlan | null
): ProductLogRowInput[] {
  const rows: ProductLogRowInput[] = [];
  const seen = new Set<string>();

  for (const [dateKey, diary] of Object.entries(diaries)) {
    for (const meal of diary.meals) {
      for (const item of meal.items) {
        const snap = item.lynaProductSnapshot;
        if (!snap) continue;
        const dedupKey = `diary:${item.id}`;
        if (seen.has(dedupKey)) continue;
        seen.add(dedupKey);
        rows.push({
          customer_id: customerId,
          client_item_id: item.id,
          source_kind: 'diary',
          log_date: diary.date || dateKey,
          meal_type: meal.mealType,
          product_id: snap.productId,
          product_name: snap.productName,
          servings: Math.max(0.01, snap.servings),
          serving_unit: snap.servingUnitShort,
          powder_grams: snap.powderWeightG ?? null,
          mixing_water_ml: snap.mixingWaterMl ?? null,
          dha_plus_epa_mg: item.fattyAcidsSnapshot?.dhaPlusEpaMg ?? null,
          snapshot: {
            servingDisplayLabel: snap.servingDisplayLabel,
            verificationStatus: snap.verificationStatus,
            mealId: meal.id,
            hydrationLinkId: item.hydrationLinkId ?? null,
          },
        });
      }
    }
  }

  if (mealPlan) {
    for (const day of mealPlan.days) {
      for (const meal of day.meals) {
        for (const item of meal.items) {
          const snap = item.lynaProductSnapshot;
          if (!snap) continue;
          const dedupKey = `meal_plan:${item.stableItemId}`;
          if (seen.has(dedupKey)) continue;
          seen.add(dedupKey);
          rows.push({
            customer_id: customerId,
            client_item_id: item.stableItemId,
            source_kind: 'meal_plan',
            log_date: day.date,
            meal_type: meal.mealType,
            product_id: snap.productId,
            product_name: snap.productName,
            servings: Math.max(0.01, snap.servings),
            serving_unit: snap.servingUnitShort,
            powder_grams: snap.powderWeightG ?? null,
            mixing_water_ml: snap.mixingWaterMl ?? null,
            dha_plus_epa_mg: item.fattyAcidsSnapshot?.dhaPlusEpaMg ?? null,
            snapshot: {
              servingDisplayLabel: snap.servingDisplayLabel,
              mealPlanId: mealPlan.id,
              diaryEntryId: item.diaryEntryId,
            },
          });
        }
      }
    }
  }

  return rows;
}

// ============================================================================
// DB Row Interfaces & Mappers
// ============================================================================

interface CustomerDbRow {
  id: string;
  owner_id: string;
  customer_code: string;
  full_name: string;
  is_self: boolean;
  phone: string | null;
  tracking_status: CustomerTrackingStatus;
  archived_at: string | null;
  notes_summary: string | null;
  consent_confirmed: boolean;
  consent_recorded_at: string | null;
  last_activity_at: string;
  created_at: string;
  updated_at: string;
}

interface CustomerProfileDbRow {
  id: string;
  customer_id: string;
  age: number;
  age_extra_months: number | null;
  birth_date: string | null;
  biological_sex: BiologicalSex;
  height_cm: number;
  weight_kg: number;
  target_weight_kg: number;
  body_fat_percent: number | null;
  waist_cm: number | null;
  activity_level: ActivityLevelId;
  workouts_per_week: number;
  special_condition: SpecialConditionId;
  pregnancy_trimester: 1 | 2 | 3 | null;
  fluid_or_electrolyte_restriction: boolean;
  dietary_preferences: string[];
  excluded_food_ids: string[];
  favorite_food_ids: string[];
  recent_food_ids: string[];
  hidden_lyna_product_ids: string[];
  hide_all_lyna_suggestions: boolean;
  selected_food_ids_by_group: Record<string, string[]>;
  custom_foods: Food[];
  custom_recipes: CustomRecipe[];
  app_settings: Partial<AppSettingsV2>;
  updated_at: string;
}

interface NutritionGoalDbRow {
  id: string;
  customer_id: string;
  is_active: boolean;
  goal: NutritionGoalId;
  weight_change_rate_kg_per_week: number | null;
  meals_per_day: 3 | 4 | 5 | 6;
  preferred_snack_meal_types: SnackMealTypeId[] | null;
  meal_energy_percentages: number[] | null;
  macro_override: MacroRatioOverride | null;
  hydration_goal_enabled: boolean;
  custom_beverage_goal_ml: number | null;
  target_energy_kcal: number | null;
  protein_target_g: number | null;
  carb_target_g: number | null;
  fat_target_g: number | null;
  updated_at: string;
}

interface BodyMeasurementDbRow {
  client_entry_id: string;
  recorded_date: string;
  recorded_time: string;
  weight_kg: number;
  synced_to_profile: boolean;
  previous_profile_weight_kg: number | null;
  note: string | null;
  created_at: string;
}

interface FoodDiaryDbRow {
  diary_date: string;
  diary_payload: DailyDiary;
}

interface HydrationLogDbRow {
  log_date: string;
  custom_goal_snapshot_ml: number | null;
  scientific_total_water_ref_ml: number | null;
  scientific_ref_source_id: string | null;
  entries: DailyHydrationLog['entries'];
  updated_at: string;
}

interface MealPlanDayMeta {
  date: string;
  dayIndex: number;
  targetSnapshot: MealPlanDay['targetSnapshot'];
  micronutrientReferenceSnapshot?: MealPlanDay['micronutrientReferenceSnapshot'];
  redistributionMode: MealPlanDay['redistributionMode'];
  customRedistributionPercentages: MealPlanDay['customRedistributionPercentages'];
  unallocatedNutrients: MealPlanDay['unallocatedNutrients'];
  redistributionWarnings: MealPlanDay['redistributionWarnings'];
  meals: Array<Omit<PlannedMeal, 'items'>>;
}

interface MealPlanDbRow {
  id: string;
  customer_id: string;
  client_plan_id: string;
  version: string;
  duration_days: number;
  start_date: string;
  end_date: string;
  timezone: string;
  is_active: boolean;
  profile_snapshot: MealPlan['profileSnapshot'];
  target_snapshot: MealPlan['targetSnapshot'];
  micronutrient_reference_snapshot: MealPlan['micronutrientReferenceSnapshot'] | null;
  preferences_snapshot: MealPlan['preferencesSnapshot'];
  days_metadata: MealPlanDayMeta[];
  created_at: string;
  updated_at: string;
}

interface MealPlanItemDbRow {
  meal_plan_id: string;
  day_index: number;
  meal_type: MealTypeId;
  sort_order: number;
  item_payload: PlannedMealItem;
}

interface CustomerNoteDbRow {
  id: string;
  customer_id: string;
  author_id: string;
  category: CustomerNoteCategory;
  content: string;
  pinned: boolean;
  created_at: string;
  updated_at: string;
}

function toNum(v: unknown, fallback: number): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : fallback;
}

function toNullableNum(v: unknown): number | null {
  if (v === null || v === undefined) return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function mapCustomerListItem(
  c: CustomerDbRow,
  cp?: CustomerProfileDbRow | null,
  ng?: NutritionGoalDbRow | null
): CustomerListItem {
  return {
    id: c.id,
    ownerId: c.owner_id,
    customerCode: c.customer_code,
    fullName: c.full_name,
    isSelf: Boolean(c.is_self),
    phone: c.phone,
    trackingStatus: c.tracking_status,
    archivedAt: c.archived_at,
    notesSummary: c.notes_summary,
    consentConfirmed: Boolean(c.consent_confirmed),
    consentRecordedAt: c.consent_recorded_at,
    lastActivityAt: c.last_activity_at,
    createdAt: c.created_at,
    updatedAt: c.updated_at,
    age: cp ? toNum(cp.age, 30) : null,
    ageExtraMonths: cp ? toNullableNum(cp.age_extra_months) : null,
    birthDate: cp?.birth_date ?? null,
    biologicalSex: cp?.biological_sex ?? null,
    heightCm: cp ? toNum(cp.height_cm, 165) : null,
    weightKg: cp ? toNum(cp.weight_kg, 60) : null,
    targetWeightKg: cp ? toNum(cp.target_weight_kg, 60) : null,
    activityLevel: cp?.activity_level ?? null,
    goal: ng?.goal ?? null,
    specialCondition: cp?.special_condition ?? null,
    dietaryPreferences: Array.isArray(cp?.dietary_preferences) ? cp.dietary_preferences : [],
    excludedFoodIds: Array.isArray(cp?.excluded_food_ids) ? cp.excluded_food_ids : [],
  };
}

function buildProfilePayload(customerId: string, bundle: CustomerWorkspaceBundle) {
  const { profile, preferences, customFoods, customRecipes, appSettings } = bundle;
  return {
    customer_id: customerId,
    age: Math.max(1, Math.min(120, Math.round(profile.age))),
    age_extra_months:
      profile.age < 19 && typeof profile.ageExtraMonths === 'number'
        ? Math.max(0, Math.min(11, Math.round(profile.ageExtraMonths)))
        : null,
    birth_date: profile.birthDate || null,
    biological_sex: profile.biologicalSex,
    height_cm: profile.heightCm,
    weight_kg: profile.weightKg,
    target_weight_kg: profile.targetWeightKg,
    body_fat_percent: profile.bodyFatPercent ?? null,
    waist_cm: profile.waistCm ?? null,
    activity_level: profile.activityLevel,
    workouts_per_week: Math.max(0, Math.min(21, Math.round(profile.workoutsPerWeek ?? 0))),
    special_condition: profile.specialCondition,
    pregnancy_trimester:
      profile.specialCondition === 'pregnant' ? (profile.pregnancyTrimester ?? 2) : null,
    fluid_or_electrolyte_restriction: Boolean(profile.fluidOrElectrolyteRestriction),
    dietary_preferences: preferences.dietaryPreferences ?? [],
    excluded_food_ids: preferences.excludedFoodIds ?? [],
    favorite_food_ids: preferences.favoriteFoodIds ?? [],
    recent_food_ids: preferences.recentFoodIds ?? [],
    hidden_lyna_product_ids: preferences.hiddenLynaProductIds ?? [],
    hide_all_lyna_suggestions: Boolean(preferences.hideLynaSuggestions),
    selected_food_ids_by_group: profile.selectedFoodIdsByGroup ?? {},
    custom_foods: customFoods ?? [],
    custom_recipes: customRecipes ?? [],
    app_settings: appSettings ?? DEFAULT_APP_SETTINGS_V2,
  };
}

function buildGoalPayload(customerId: string, bundle: CustomerWorkspaceBundle) {
  const { profile, hydrationSettings } = bundle;
  const computed = computeNutritionPlan(profile);
  return {
    customer_id: customerId,
    is_active: true,
    goal: profile.goal,
    weight_change_rate_kg_per_week: profile.weightChangeRateKgPerWeek ?? null,
    meals_per_day: profile.mealsPerDay,
    preferred_snack_meal_types: profile.preferredSnackMealTypes ?? null,
    meal_energy_percentages: profile.mealEnergyPercentages ?? null,
    macro_override: profile.macroOverride ?? null,
    hydration_goal_enabled: Boolean(hydrationSettings.enabled),
    custom_beverage_goal_ml: hydrationSettings.customBeverageGoalMl ?? null,
    target_energy_kcal: computed.safety.isValidInput ? computed.energy.targetKcal : null,
    protein_target_g: computed.safety.isValidInput ? computed.macros.proteinGrams : null,
    carb_target_g: computed.safety.isValidInput ? computed.macros.carbGrams : null,
    fat_target_g: computed.safety.isValidInput ? computed.macros.lipidGrams : null,
  };
}

function buildDiaryRow(customerId: string, dateKey: string, diary: DailyDiary) {
  const summary = summarizeDailyDiary(diary);
  const itemCount = diary.meals.reduce((acc, m) => acc + m.items.length, 0);
  return {
    customer_id: customerId,
    diary_date: diary.date || dateKey,
    is_complete: Boolean(diary.isComplete),
    redistribution_mode: diary.redistributionMode ?? 'SMART_BALANCE',
    target_energy_kcal: diary.nutritionTargetSnapshot?.targetEnergy ?? null,
    actual_energy_kcal: summary.consumed.energyKcal,
    actual_protein_g: summary.consumed.proteinG,
    actual_carb_g: summary.consumed.carbohydrateG,
    actual_fat_g: summary.consumed.fatG,
    item_count: itemCount,
    diary_payload: diary,
  };
}

function buildHydrationRow(
  customerId: string,
  dateKey: string,
  log: DailyHydrationLog,
  profile: UserProfile,
  hydrationSettings: HydrationGoalSettings
) {
  const summary = summarizeDailyHydration(log, null, profile, hydrationSettings, false);
  return {
    customer_id: customerId,
    log_date: log.date || dateKey,
    plain_water_ml: summary.plainWaterMl,
    total_beverage_ml: summary.totalBeverageVolumeMl,
    estimated_water_from_beverages_ml: summary.estimatedWaterFromBeveragesMl,
    custom_goal_snapshot_ml: log.customGoalSnapshotMl ?? null,
    scientific_total_water_ref_ml: log.scientificTotalWaterRefMl ?? null,
    scientific_ref_source_id: log.scientificRefSourceId ?? null,
    entries: log.entries ?? [],
  };
}

// ============================================================================
// Repository CRUD Operations
// ============================================================================

export async function listCustomers(
  client: SupabaseClient,
  ownerId: string
): Promise<CustomerListItem[]> {
  const { data: customersData, error: customersErr } = await client
    .from('customers')
    .select('*')
    .eq('owner_id', ownerId)
    .order('is_self', { ascending: false })
    .order('last_activity_at', { ascending: false });

  if (customersErr) throw customersErr;
  const customers = (customersData ?? []) as CustomerDbRow[];
  if (customers.length === 0) return [];

  const customerIds = customers.map((c) => c.id);
  const [profilesRes, goalsRes] = await Promise.all([
    client.from('customer_profiles').select('*').in('customer_id', customerIds),
    client
      .from('nutrition_goals')
      .select('*')
      .in('customer_id', customerIds)
      .eq('is_active', true),
  ]);

  if (profilesRes.error) throw profilesRes.error;
  if (goalsRes.error) throw goalsRes.error;

  const profileMap = new Map<string, CustomerProfileDbRow>();
  for (const row of (profilesRes.data ?? []) as CustomerProfileDbRow[]) {
    profileMap.set(row.customer_id, row);
  }
  const goalMap = new Map<string, NutritionGoalDbRow>();
  for (const row of (goalsRes.data ?? []) as NutritionGoalDbRow[]) {
    goalMap.set(row.customer_id, row);
  }

  return customers.map((c) =>
    mapCustomerListItem(c, profileMap.get(c.id) ?? null, goalMap.get(c.id) ?? null)
  );
}

export async function createCustomer(
  client: SupabaseClient,
  ownerId: string,
  input: CustomerFormInput,
  initialBundleOverride?: CustomerWorkspaceBundle
): Promise<CustomerListItem> {
  const now = new Date().toISOString();
  const { data: createdCustomer, error: createErr } = await client
    .from('customers')
    .insert({
      owner_id: ownerId,
      customer_code: '',
      full_name: input.fullName.trim(),
      is_self: input.isSelf,
      phone: input.phone?.trim() || null,
      tracking_status: input.trackingStatus,
      notes_summary: input.notesSummary?.trim() || null,
      consent_confirmed: input.consentConfirmed,
      consent_recorded_at: input.consentConfirmed ? now : null,
      last_activity_at: now,
    })
    .select('*')
    .single();

  if (createErr || !createdCustomer) throw createErr ?? new Error('Không thể tạo hồ sơ khách hàng.');
  const customerRow = createdCustomer as CustomerDbRow;

  const baseBundle = initialBundleOverride
    ? {
        ...initialBundleOverride,
        profile: sanitizeProfileSexCondition({
          ...initialBundleOverride.profile,
          id: customerRow.id,
          name: input.fullName.trim(),
        }),
      }
    : buildDefaultWorkspaceBundleForCustomer(customerRow.id, input);

  const { data: profileRow, error: profErr } = await client
    .from('customer_profiles')
    .insert(buildProfilePayload(customerRow.id, baseBundle))
    .select('*')
    .single();

  if (profErr) {
    await client.from('customers').delete().eq('id', customerRow.id);
    throw profErr;
  }

  const { data: goalRow, error: goalErr } = await client
    .from('nutrition_goals')
    .insert(buildGoalPayload(customerRow.id, baseBundle))
    .select('*')
    .single();

  if (goalErr) {
    await client.from('customers').delete().eq('id', customerRow.id);
    throw goalErr;
  }

  if (input.consentConfirmed) {
    await client.from('consent_records').insert({
      user_id: ownerId,
      customer_id: customerRow.id,
      consent_type: 'customer_data_processing',
      policy_version: LEGAL_POLICY_VERSIONS.CUSTOMER_DATA_PROCESSING,
      granted: true,
      granted_at: now,
      metadata: { source: initialBundleOverride ? 'local_migration' : 'customer_form' },
    });
  }

  // If migrating an existing bundle with diaries/hydration/mealPlan/weightLogs, persist them immediately
  if (initialBundleOverride) {
    await syncCustomerWorkspaceDiff(client, customerRow.id, null, baseBundle, {
      skipProfileAndGoal: true,
    });
  }

  return mapCustomerListItem(
    customerRow,
    profileRow as CustomerProfileDbRow,
    goalRow as NutritionGoalDbRow
  );
}

export async function updateCustomerMetadata(
  client: SupabaseClient,
  ownerId: string,
  customerId: string,
  input: CustomerFormInput
): Promise<CustomerListItem> {
  const now = new Date().toISOString();

  const { data: existingCust, error: fetchErr } = await client
    .from('customers')
    .select('*')
    .eq('id', customerId)
    .single();
  if (fetchErr || !existingCust) throw fetchErr ?? new Error('Không tìm thấy khách hàng.');

  const prevCust = existingCust as CustomerDbRow;
  const consentChanged = Boolean(prevCust.consent_confirmed) !== Boolean(input.consentConfirmed);

  const { data: updatedCust, error: custErr } = await client
    .from('customers')
    .update({
      full_name: input.fullName.trim(),
      is_self: input.isSelf,
      phone: input.phone?.trim() || null,
      tracking_status: input.trackingStatus,
      archived_at: null,
      notes_summary: input.notesSummary?.trim() || null,
      consent_confirmed: input.consentConfirmed,
      consent_recorded_at: input.consentConfirmed
        ? (prevCust.consent_recorded_at ?? now)
        : null,
      last_activity_at: now,
    })
    .eq('id', customerId)
    .select('*')
    .single();

  if (custErr || !updatedCust) throw custErr ?? new Error('Không thể cập nhật khách hàng.');

  const { data: updatedProfile, error: profErr } = await client
    .from('customer_profiles')
    .update({
      age: Math.max(1, Math.min(120, Math.round(input.age))),
      age_extra_months:
        input.age < 19 && typeof input.ageExtraMonths === 'number'
          ? Math.max(0, Math.min(11, Math.round(input.ageExtraMonths)))
          : null,
      birth_date: input.birthDate || null,
      biological_sex: input.biologicalSex,
      height_cm: input.heightCm,
      weight_kg: input.weightKg,
      target_weight_kg: input.targetWeightKg,
      activity_level: input.activityLevel,
      workouts_per_week: Math.max(0, Math.min(21, Math.round(input.workoutsPerWeek))),
      special_condition: input.specialCondition,
      pregnancy_trimester:
        input.specialCondition === 'pregnant' ? (input.pregnancyTrimester ?? 2) : null,
      fluid_or_electrolyte_restriction: Boolean(input.fluidOrElectrolyteRestriction),
      dietary_preferences: Array.from(new Set(input.dietaryPreferences ?? [])),
      excluded_food_ids: Array.from(new Set(input.excludedFoodIds ?? [])),
    })
    .eq('customer_id', customerId)
    .select('*')
    .single();

  if (profErr) throw profErr;

  const { data: updatedGoal, error: goalErr } = await client
    .from('nutrition_goals')
    .update({
      goal: input.goal,
    })
    .eq('customer_id', customerId)
    .eq('is_active', true)
    .select('*')
    .single();

  if (goalErr) throw goalErr;

  if (consentChanged) {
    await client.from('consent_records').insert({
      user_id: ownerId,
      customer_id: customerId,
      consent_type: 'customer_data_processing',
      policy_version: LEGAL_POLICY_VERSIONS.CUSTOMER_DATA_PROCESSING,
      granted: input.consentConfirmed,
      granted_at: now,
      revoked_at: input.consentConfirmed ? null : now,
      metadata: { source: 'customer_edit_form' },
    });
  }

  return mapCustomerListItem(
    updatedCust as CustomerDbRow,
    updatedProfile as CustomerProfileDbRow,
    updatedGoal as NutritionGoalDbRow
  );
}

export async function archiveCustomer(
  client: SupabaseClient,
  customerId: string
): Promise<void> {
  const { error } = await client
    .from('customers')
    .update({
      tracking_status: 'archived',
      archived_at: new Date().toISOString(),
    })
    .eq('id', customerId);
  if (error) throw error;
}

export async function restoreCustomer(
  client: SupabaseClient,
  customerId: string
): Promise<void> {
  const { error } = await client
    .from('customers')
    .update({
      tracking_status: 'active',
      archived_at: null,
    })
    .eq('id', customerId);
  if (error) throw error;
}

export async function deleteCustomerPermanently(
  client: SupabaseClient,
  customerId: string
): Promise<void> {
  const { error } = await client.from('customers').delete().eq('id', customerId);
  if (error) throw error;
}

export async function setDefaultCustomerId(
  client: SupabaseClient,
  userId: string,
  customerId: string | null
): Promise<void> {
  const { error } = await client
    .from('profiles')
    .update({ default_customer_id: customerId })
    .eq('id', userId);
  if (error) throw error;
}

// ============================================================================
// Load & Sync Complete Customer Workspace Bundle
// ============================================================================

export async function loadCustomerWorkspaceBundle(
  client: SupabaseClient,
  customerId: string
): Promise<CustomerWorkspaceBundle> {
  const [custRes, profRes, goalRes, weightRes, diaryRes, hydRes, planRes] = await Promise.all([
    client.from('customers').select('*').eq('id', customerId).single(),
    client.from('customer_profiles').select('*').eq('customer_id', customerId).maybeSingle(),
    client
      .from('nutrition_goals')
      .select('*')
      .eq('customer_id', customerId)
      .eq('is_active', true)
      .maybeSingle(),
    client
      .from('body_measurements')
      .select('*')
      .eq('customer_id', customerId)
      .order('recorded_date', { ascending: true })
      .order('recorded_time', { ascending: true }),
    client
      .from('food_diary_entries')
      .select('diary_date, diary_payload')
      .eq('customer_id', customerId)
      .order('diary_date', { ascending: true }),
    client
      .from('hydration_logs')
      .select('*')
      .eq('customer_id', customerId)
      .order('log_date', { ascending: true }),
    client
      .from('meal_plans')
      .select('*')
      .eq('customer_id', customerId)
      .eq('is_active', true)
      .order('updated_at', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);

  if (custRes.error) throw custRes.error;
  if (profRes.error) throw profRes.error;
  if (goalRes.error) throw goalRes.error;
  if (weightRes.error) throw weightRes.error;
  if (diaryRes.error) throw diaryRes.error;
  if (hydRes.error) throw hydRes.error;
  if (planRes.error) throw planRes.error;

  const cust = custRes.data as CustomerDbRow;
  const cp = profRes.data as CustomerProfileDbRow | null;
  const ng = goalRes.data as NutritionGoalDbRow | null;

  const rawRate = ng?.weight_change_rate_kg_per_week;
  const validRate: WeightChangeRateKgPerWeek | null =
    rawRate === 0.25 || rawRate === 0.5 || rawRate === 0.75 ? rawRate : null;

  const profile: UserProfile = sanitizeProfileSexCondition({
    ...DEFAULT_USER_PROFILE,
    id: cust.id,
    name: cust.full_name,
    age: cp ? toNum(cp.age, DEFAULT_USER_PROFILE.age) : DEFAULT_USER_PROFILE.age,
    ageExtraMonths: cp ? toNullableNum(cp.age_extra_months) : null,
    birthDate: cp?.birth_date ?? null,
    biologicalSex: cp?.biological_sex ?? DEFAULT_USER_PROFILE.biologicalSex,
    heightCm: cp ? toNum(cp.height_cm, DEFAULT_USER_PROFILE.heightCm) : DEFAULT_USER_PROFILE.heightCm,
    weightKg: cp ? toNum(cp.weight_kg, DEFAULT_USER_PROFILE.weightKg) : DEFAULT_USER_PROFILE.weightKg,
    targetWeightKg: cp
      ? toNum(cp.target_weight_kg, DEFAULT_USER_PROFILE.targetWeightKg)
      : DEFAULT_USER_PROFILE.targetWeightKg,
    bodyFatPercent: cp ? toNullableNum(cp.body_fat_percent) : null,
    waistCm: cp ? toNullableNum(cp.waist_cm) : null,
    activityLevel: cp?.activity_level ?? DEFAULT_USER_PROFILE.activityLevel,
    workoutsPerWeek: cp
      ? toNum(cp.workouts_per_week, DEFAULT_USER_PROFILE.workoutsPerWeek)
      : DEFAULT_USER_PROFILE.workoutsPerWeek,
    mealsPerDay: ng?.meals_per_day ?? DEFAULT_USER_PROFILE.mealsPerDay,
    preferredSnackMealTypes: ng?.preferred_snack_meal_types ?? null,
    goal: ng?.goal ?? DEFAULT_USER_PROFILE.goal,
    weightChangeRateKgPerWeek: validRate,
    specialCondition: cp?.special_condition ?? 'none',
    pregnancyTrimester: cp?.pregnancy_trimester ?? undefined,
    fluidOrElectrolyteRestriction: Boolean(cp?.fluid_or_electrolyte_restriction),
    macroOverride: ng?.macro_override ?? null,
    mealEnergyPercentages: ng?.meal_energy_percentages ?? null,
    selectedFoodIdsByGroup: cp?.selected_food_ids_by_group ?? {},
    updatedAt: cp?.updated_at ?? cust.updated_at,
  });

  const preferences: UserFoodPreferences = {
    dietaryPreferences: Array.isArray(cp?.dietary_preferences) ? cp.dietary_preferences : [],
    excludedFoodIds: Array.isArray(cp?.excluded_food_ids) ? cp.excluded_food_ids : [],
    favoriteFoodIds: Array.isArray(cp?.favorite_food_ids) ? cp.favorite_food_ids : [],
    recentFoodIds: Array.isArray(cp?.recent_food_ids) ? cp.recent_food_ids : [],
    hiddenLynaProductIds: Array.isArray(cp?.hidden_lyna_product_ids)
      ? cp.hidden_lyna_product_ids
      : [],
    hideLynaSuggestions: Boolean(cp?.hide_all_lyna_suggestions),
  };

  const rawSettings = (cp?.app_settings ?? {}) as Partial<AppSettingsV2>;
  const appSettings: AppSettingsV2 = {
    timezone:
      typeof rawSettings.timezone === 'string' && rawSettings.timezone.trim()
        ? rawSettings.timezone
        : DEFAULT_APP_SETTINGS_V2.timezone,
    macroDisplayMode:
      rawSettings.macroDisplayMode === 'grams' ||
      rawSettings.macroDisplayMode === 'kcal' ||
      rawSettings.macroDisplayMode === 'percent'
        ? rawSettings.macroDisplayMode
        : DEFAULT_APP_SETTINGS_V2.macroDisplayMode,
    trackedMicronutrientIds: normalizeTrackedMicronutrientIds(rawSettings.trackedMicronutrientIds),
    trackedFattyAcidIds: normalizeTrackedFattyAcidIds(rawSettings.trackedFattyAcidIds),
    micronutrientReferenceStandard:
      rawSettings.micronutrientReferenceStandard === 'nasem_v3' ? 'nasem_v3' : 'vdd2025',
    vddIronBioavailability: rawSettings.vddIronBioavailability === '15' ? '15' : '10',
    vddZincAbsorption:
      rawSettings.vddZincAbsorption === 'high' || rawSettings.vddZincAbsorption === 'low'
        ? rawSettings.vddZincAbsorption
        : 'medium',
    showInternationalBmi: Boolean(rawSettings.showInternationalBmi),
  };

  const hydrationSettings: HydrationGoalSettings = {
    enabled: Boolean(ng?.hydration_goal_enabled),
    customBeverageGoalMl: toNullableNum(ng?.custom_beverage_goal_ml),
  };

  const rawDiaries: Record<string, DailyDiary> = {};
  for (const row of (diaryRes.data ?? []) as FoodDiaryDbRow[]) {
    if (row.diary_payload && typeof row.diary_payload === 'object') {
      rawDiaries[row.diary_date] = row.diary_payload;
    }
  }

  const rawHydration: Record<string, DailyHydrationLog> = {};
  for (const row of (hydRes.data ?? []) as HydrationLogDbRow[]) {
    rawHydration[row.log_date] = {
      date: row.log_date,
      entries: Array.isArray(row.entries) ? row.entries : [],
      customGoalSnapshotMl: toNullableNum(row.custom_goal_snapshot_ml),
      scientificTotalWaterRefMl: toNullableNum(row.scientific_total_water_ref_ml),
      scientificRefSourceId: row.scientific_ref_source_id ?? null,
      updatedAt: row.updated_at,
    };
  }

  const sanitized = sanitizeHydrationLinks(rawDiaries, rawHydration);

  const weightLogs: WeightLogEntry[] = ((weightRes.data ?? []) as BodyMeasurementDbRow[]).map(
    (w) => ({
      id: w.client_entry_id,
      date: w.recorded_date,
      time: w.recorded_time,
      weightKg: toNum(w.weight_kg, profile.weightKg),
      note: w.note ?? undefined,
      syncedToProfile: Boolean(w.synced_to_profile),
      previousProfileWeightKg:
        w.previous_profile_weight_kg !== null ? toNum(w.previous_profile_weight_kg, 0) : undefined,
      createdAt: w.created_at,
    })
  );

  let mealPlan: MealPlan | null = null;
  if (planRes.data) {
    const mp = planRes.data as MealPlanDbRow;
    const { data: itemsData, error: itemsErr } = await client
      .from('meal_plan_items')
      .select('meal_plan_id, day_index, meal_type, sort_order, item_payload')
      .eq('meal_plan_id', mp.id)
      .order('day_index', { ascending: true })
      .order('sort_order', { ascending: true });

    if (itemsErr) throw itemsErr;

    const itemsBySlot = new Map<string, PlannedMealItem[]>();
    for (const itemRow of (itemsData ?? []) as MealPlanItemDbRow[]) {
      const slotKey = `${itemRow.day_index}:${itemRow.meal_type}`;
      const list = itemsBySlot.get(slotKey) ?? [];
      list.push(itemRow.item_payload);
      itemsBySlot.set(slotKey, list);
    }

    const daysMeta = Array.isArray(mp.days_metadata) ? mp.days_metadata : [];
    const days: MealPlanDay[] = daysMeta.map((d) => ({
      date: d.date,
      dayIndex: d.dayIndex,
      targetSnapshot: d.targetSnapshot,
      micronutrientReferenceSnapshot: d.micronutrientReferenceSnapshot,
      redistributionMode: d.redistributionMode,
      customRedistributionPercentages: d.customRedistributionPercentages,
      unallocatedNutrients: d.unallocatedNutrients,
      redistributionWarnings: d.redistributionWarnings ?? [],
      meals: (d.meals ?? []).map((m) => ({
        ...m,
        items: itemsBySlot.get(`${d.dayIndex}:${m.mealType}`) ?? [],
      })),
    }));

    if (days.length > 0) {
      mealPlan = reconcileMealPlanWithDiaries(
        {
          id: mp.client_plan_id,
          version: mp.version,
          durationDays: mp.duration_days,
          startDate: mp.start_date,
          endDate: mp.end_date,
          timezone: mp.timezone,
          createdAt: mp.created_at,
          updatedAt: mp.updated_at,
          profileSnapshot: mp.profile_snapshot,
          targetSnapshot: mp.target_snapshot,
          micronutrientReferenceSnapshot: mp.micronutrient_reference_snapshot ?? undefined,
          preferencesSnapshot: mp.preferences_snapshot,
          days,
        },
        sanitized.diaries
      );
    }
  }

  return {
    profile,
    diaries: sanitized.diaries,
    customFoods: Array.isArray(cp?.custom_foods) ? cp.custom_foods : [],
    customRecipes: Array.isArray(cp?.custom_recipes) ? cp.custom_recipes : [],
    preferences,
    appSettings,
    hydrationLogs: sanitized.hydrationLogs,
    hydrationSettings,
    mealPlan,
    weightLogs,
  };
}

export async function syncCustomerWorkspaceDiff(
  client: SupabaseClient,
  customerId: string,
  prev: CustomerWorkspaceBundle | null,
  next: CustomerWorkspaceBundle,
  options?: { skipProfileAndGoal?: boolean }
): Promise<void> {
  const now = new Date().toISOString();

  // 1. Profile, preferences, custom foods/recipes, app settings & active nutrition goal
  const profileSectionChanged =
    !options?.skipProfileAndGoal &&
    (!prev ||
      JSON.stringify(prev.profile) !== JSON.stringify(next.profile) ||
      JSON.stringify(prev.preferences) !== JSON.stringify(next.preferences) ||
      JSON.stringify(prev.customFoods) !== JSON.stringify(next.customFoods) ||
      JSON.stringify(prev.customRecipes) !== JSON.stringify(next.customRecipes) ||
      JSON.stringify(prev.appSettings) !== JSON.stringify(next.appSettings) ||
      JSON.stringify(prev.hydrationSettings) !== JSON.stringify(next.hydrationSettings));

  if (profileSectionChanged) {
    const trimmedName = next.profile.name.trim();
    if (trimmedName) {
      const { error: custErr } = await client
        .from('customers')
        .update({ full_name: trimmedName, last_activity_at: now })
        .eq('id', customerId);
      if (custErr) throw custErr;
    }

    const { error: profErr } = await client
      .from('customer_profiles')
      .upsert(buildProfilePayload(customerId, next), { onConflict: 'customer_id' });
    if (profErr) throw profErr;

    const goalPayload = buildGoalPayload(customerId, next);
    const { data: existingGoal } = await client
      .from('nutrition_goals')
      .select('id')
      .eq('customer_id', customerId)
      .eq('is_active', true)
      .maybeSingle();

    if (existingGoal?.id) {
      const { error: goalUpdErr } = await client
        .from('nutrition_goals')
        .update(goalPayload)
        .eq('id', existingGoal.id);
      if (goalUpdErr) throw goalUpdErr;
    } else {
      const { error: goalInsErr } = await client.from('nutrition_goals').insert(goalPayload);
      if (goalInsErr) throw goalInsErr;
    }
  }

  // 2. Food Diary entries (per-date diff)
  const diariesChanged =
    !prev || JSON.stringify(prev.diaries) !== JSON.stringify(next.diaries);
  if (diariesChanged) {
    const prevDiaries = prev?.diaries ?? {};
    const toUpsert = [];
    for (const [dateKey, diary] of Object.entries(next.diaries)) {
      if (!prevDiaries[dateKey] || JSON.stringify(prevDiaries[dateKey]) !== JSON.stringify(diary)) {
        toUpsert.push(buildDiaryRow(customerId, dateKey, diary));
      }
    }
    if (toUpsert.length > 0) {
      const { error } = await client
        .from('food_diary_entries')
        .upsert(toUpsert, { onConflict: 'customer_id,diary_date' });
      if (error) throw error;
    }
    const removedDates = Object.keys(prevDiaries).filter((d) => !(d in next.diaries));
    if (removedDates.length > 0) {
      const { error } = await client
        .from('food_diary_entries')
        .delete()
        .eq('customer_id', customerId)
        .in('diary_date', removedDates);
      if (error) throw error;
    }
  }

  // 3. Hydration logs (per-date diff)
  const hydrationChanged =
    !prev || JSON.stringify(prev.hydrationLogs) !== JSON.stringify(next.hydrationLogs);
  if (hydrationChanged) {
    const prevHyd = prev?.hydrationLogs ?? {};
    const toUpsert = [];
    for (const [dateKey, log] of Object.entries(next.hydrationLogs)) {
      if (!prevHyd[dateKey] || JSON.stringify(prevHyd[dateKey]) !== JSON.stringify(log)) {
        toUpsert.push(buildHydrationRow(customerId, dateKey, log, next.profile, next.hydrationSettings));
      }
    }
    if (toUpsert.length > 0) {
      const { error } = await client
        .from('hydration_logs')
        .upsert(toUpsert, { onConflict: 'customer_id,log_date' });
      if (error) throw error;
    }
    const removedDates = Object.keys(prevHyd).filter((d) => !(d in next.hydrationLogs));
    if (removedDates.length > 0) {
      const { error } = await client
        .from('hydration_logs')
        .delete()
        .eq('customer_id', customerId)
        .in('log_date', removedDates);
      if (error) throw error;
    }
  }

  // 4. Weight logs (body_measurements)
  const weightChanged =
    !prev || JSON.stringify(prev.weightLogs) !== JSON.stringify(next.weightLogs);
  if (weightChanged) {
    const prevById = new Map((prev?.weightLogs ?? []).map((w) => [w.id, w]));
    const nextIds = new Set(next.weightLogs.map((w) => w.id));
    const toUpsert = next.weightLogs
      .filter((w) => {
        const old = prevById.get(w.id);
        return !old || JSON.stringify(old) !== JSON.stringify(w);
      })
      .map((w) => ({
        customer_id: customerId,
        client_entry_id: w.id,
        recorded_date: w.date,
        recorded_time: w.time,
        weight_kg: w.weightKg,
        synced_to_profile: Boolean(w.syncedToProfile),
        previous_profile_weight_kg: w.previousProfileWeightKg ?? null,
        note: w.note ?? null,
        recorded_at: w.createdAt || now,
      }));

    if (toUpsert.length > 0) {
      const { error } = await client
        .from('body_measurements')
        .upsert(toUpsert, { onConflict: 'customer_id,client_entry_id' });
      if (error) throw error;
    }

    const removedIds = (prev?.weightLogs ?? [])
      .map((w) => w.id)
      .filter((id) => !nextIds.has(id));
    if (removedIds.length > 0) {
      const { error } = await client
        .from('body_measurements')
        .delete()
        .eq('customer_id', customerId)
        .in('client_entry_id', removedIds);
      if (error) throw error;
    }
  }

  // 5. Meal plan + normalized meal_plan_items
  const mealPlanChanged =
    !prev || JSON.stringify(prev.mealPlan) !== JSON.stringify(next.mealPlan);
  if (mealPlanChanged) {
    if (!next.mealPlan) {
      const { error } = await client
        .from('meal_plans')
        .delete()
        .eq('customer_id', customerId)
        .eq('is_active', true);
      if (error) throw error;
    } else {
      const mp = next.mealPlan;
      const daysMetadata: MealPlanDayMeta[] = mp.days.map((d) => ({
        date: d.date,
        dayIndex: d.dayIndex,
        targetSnapshot: d.targetSnapshot,
        micronutrientReferenceSnapshot: d.micronutrientReferenceSnapshot,
        redistributionMode: d.redistributionMode,
        customRedistributionPercentages: d.customRedistributionPercentages,
        unallocatedNutrients: d.unallocatedNutrients,
        redistributionWarnings: d.redistributionWarnings,
        meals: d.meals.map(({ items: _omitItems, ...mealMeta }) => mealMeta),
      }));

      // Deactivate any older plan with a different client_plan_id
      await client
        .from('meal_plans')
        .delete()
        .eq('customer_id', customerId)
        .neq('client_plan_id', mp.id);

      const { data: savedPlan, error: planErr } = await client
        .from('meal_plans')
        .upsert(
          {
            customer_id: customerId,
            client_plan_id: mp.id,
            version: mp.version || '4.0.0',
            duration_days: mp.durationDays,
            start_date: mp.startDate,
            end_date: mp.endDate,
            timezone: mp.timezone || 'Asia/Ho_Chi_Minh',
            is_active: true,
            profile_snapshot: mp.profileSnapshot,
            target_snapshot: mp.targetSnapshot,
            micronutrient_reference_snapshot: mp.micronutrientReferenceSnapshot ?? null,
            preferences_snapshot: mp.preferencesSnapshot,
            days_metadata: daysMetadata,
          },
          { onConflict: 'customer_id,client_plan_id' }
        )
        .select('id')
        .single();

      if (planErr || !savedPlan) throw planErr ?? new Error('Không thể lưu thực đơn.');
      const dbPlanId = (savedPlan as { id: string }).id;

      const itemRows: Array<Record<string, unknown>> = [];
      const activeStableIds = new Set<string>();
      for (const day of mp.days) {
        for (const meal of day.meals) {
          meal.items.forEach((item, idx) => {
            activeStableIds.add(item.stableItemId);
            itemRows.push({
              meal_plan_id: dbPlanId,
              customer_id: customerId,
              day_index: day.dayIndex,
              plan_date: day.date,
              meal_type: meal.mealType,
              sort_order: idx,
              stable_item_id: item.stableItemId,
              food_id: item.foodId,
              recipe_id: item.recipeId ?? null,
              item_kind: item.foodSnapshot.kind,
              locked: Boolean(item.locked),
              diary_entry_id: item.diaryEntryId ?? null,
              linked_diary_date: item.linkedDiaryDate ?? null,
              linked_diary_meal_type: item.linkedDiaryMealType ?? null,
              linked_confirmed_at: item.linkedConfirmedAt ?? null,
              item_payload: item,
            });
          });
        }
      }

      // Fetch current stable_item_ids to remove deleted planned items
      const { data: existingItemRows } = await client
        .from('meal_plan_items')
        .select('stable_item_id')
        .eq('meal_plan_id', dbPlanId);

      const staleStableIds = ((existingItemRows ?? []) as Array<{ stable_item_id: string }>)
        .map((r) => r.stable_item_id)
        .filter((sid) => !activeStableIds.has(sid));

      if (staleStableIds.length > 0) {
        const { error: delItemsErr } = await client
          .from('meal_plan_items')
          .delete()
          .eq('meal_plan_id', dbPlanId)
          .in('stable_item_id', staleStableIds);
        if (delItemsErr) throw delItemsErr;
      }

      // Upsert in chunks of 150 rows (30-day plans can have ~300–450 items)
      for (let i = 0; i < itemRows.length; i += 150) {
        const chunk = itemRows.slice(i, i + 150);
        const { error: upsertItemsErr } = await client
          .from('meal_plan_items')
          .upsert(chunk, { onConflict: 'meal_plan_id,stable_item_id' });
        if (upsertItemsErr) throw upsertItemsErr;
      }
    }
  }

  // 6. Lyna product_logs (synced whenever diary or meal plan changed)
  if (diariesChanged || mealPlanChanged) {
    const productRows = extractLynaProductLogRows(customerId, next.diaries, next.mealPlan);
    const activeKeys = new Set(productRows.map((r) => `${r.source_kind}:${r.client_item_id}`));

    if (productRows.length > 0) {
      const { error: prodUpsertErr } = await client
        .from('product_logs')
        .upsert(productRows, { onConflict: 'customer_id,source_kind,client_item_id' });
      if (prodUpsertErr) throw prodUpsertErr;
    }

    const { data: existingProdRows } = await client
      .from('product_logs')
      .select('id, source_kind, client_item_id')
      .eq('customer_id', customerId);

    const staleProdIds = (
      (existingProdRows ?? []) as Array<{ id: string; source_kind: string; client_item_id: string }>
    )
      .filter((r) => !activeKeys.has(`${r.source_kind}:${r.client_item_id}`))
      .map((r) => r.id);

    if (staleProdIds.length > 0) {
      const { error: delProdErr } = await client
        .from('product_logs')
        .delete()
        .in('id', staleProdIds);
      if (delProdErr) throw delProdErr;
    }
  }

  // Touch last_activity_at when diary/hydration/weight/mealPlan changed
  if (!profileSectionChanged && (diariesChanged || hydrationChanged || weightChanged || mealPlanChanged)) {
    await client.from('customers').update({ last_activity_at: now }).eq('id', customerId);
  }
}

// ============================================================================
// Customer Notes CRUD
// ============================================================================

function mapCustomerNoteRow(row: CustomerNoteDbRow): CustomerNoteRecord {
  return {
    id: row.id,
    customerId: row.customer_id,
    authorId: row.author_id,
    category: row.category,
    content: row.content,
    pinned: Boolean(row.pinned),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function listCustomerNotes(
  client: SupabaseClient,
  customerId: string
): Promise<CustomerNoteRecord[]> {
  const { data, error } = await client
    .from('customer_notes')
    .select('*')
    .eq('customer_id', customerId)
    .order('pinned', { ascending: false })
    .order('created_at', { ascending: false });
  if (error) throw error;
  return ((data ?? []) as CustomerNoteDbRow[]).map(mapCustomerNoteRow);
}

export async function addCustomerNote(
  client: SupabaseClient,
  customerId: string,
  authorId: string,
  category: CustomerNoteCategory,
  content: string,
  pinned = false
): Promise<CustomerNoteRecord> {
  const { data, error } = await client
    .from('customer_notes')
    .insert({
      customer_id: customerId,
      author_id: authorId,
      category,
      content: content.trim(),
      pinned,
    })
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Không thể thêm ghi chú.');
  return mapCustomerNoteRow(data as CustomerNoteDbRow);
}

export async function updateCustomerNote(
  client: SupabaseClient,
  noteId: string,
  patch: { content?: string; category?: CustomerNoteCategory; pinned?: boolean }
): Promise<CustomerNoteRecord> {
  const payload: Record<string, unknown> = {};
  if (patch.content !== undefined) payload.content = patch.content.trim();
  if (patch.category !== undefined) payload.category = patch.category;
  if (patch.pinned !== undefined) payload.pinned = patch.pinned;

  const { data, error } = await client
    .from('customer_notes')
    .update(payload)
    .eq('id', noteId)
    .select('*')
    .single();
  if (error || !data) throw error ?? new Error('Không thể cập nhật ghi chú.');
  return mapCustomerNoteRow(data as CustomerNoteDbRow);
}

export async function deleteCustomerNote(
  client: SupabaseClient,
  noteId: string
): Promise<void> {
  const { error } = await client.from('customer_notes').delete().eq('id', noteId);
  if (error) throw error;
}
