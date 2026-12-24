import { CustomRecipe, DailyDiary, Meal, UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { DailyHydrationLog, HydrationEntry, HydrationGoalSettings } from '../types/hydration';
import { MealPlan } from '../types/mealPlan';
import { MicronutrientId } from '../types/micronutrients';
import { UserProfile } from '../types/user';
import { WeightLogEntry } from '../types/weightLog';
import { getTodayDateString } from '../lib/diary/dateUtils';
import {
  normalizeWeightLogs,
  validateWeightLogsForImport,
} from '../lib/diary/weightHistoryEngine';
import {
  normalizeFoodIdList,
  resolveCanonicalFoodId,
} from '../data/foodAliases';
import {
  MICRONUTRIENT_DEFINITION_MAP,
  PRIMARY_MICRONUTRIENT_IDS,
} from '../data/micronutrientDefinitions';
import { DATA_SOURCE_MAP_V3 } from '../data/sourcesV3';
import { summarizeDailyMicronutrients } from '../lib/micronutrients/micronutrientEngine';
import { BEVERAGE_TYPE_MAP_V3 } from '../lib/hydration/hydrationEngine';
import { reconcileMealPlanWithDiaries } from '../lib/planner/mealPlannerEngine';
import {
  buildVdd2025ProfileRecommendations,
  buildVdd2025ReferenceSnapshotForProfile,
  Vdd2025EssentialFattyAcidId,
  Vdd2025IronBioavailability,
  Vdd2025ResolutionOptions,
  Vdd2025ZincAbsorption,
} from '../lib/vdd2025/vdd2025Engine';
import { loadUserProfile, saveUserProfile } from './storage';

export const SCHEMA_VERSION = '5.0.0';

export const STORAGE_KEYS_V2 = {
  SCHEMA_VERSION: 'lyna_nutrition_schema_version',
  DIARIES: 'lyna_nutrition_diaries_v2',
  CUSTOM_FOODS: 'lyna_nutrition_custom_foods_v2',
  CUSTOM_RECIPES: 'lyna_nutrition_custom_recipes_v2',
  PREFERENCES: 'lyna_nutrition_food_prefs_v2',
  APP_SETTINGS: 'lyna_nutrition_app_settings_v2',
  HYDRATION_LOGS: 'lyna_nutrition_hydration_v3',
  HYDRATION_SETTINGS: 'lyna_nutrition_hydration_settings_v3',
  MEAL_PLAN: 'lyna_nutrition_meal_plan_v4',
  WEIGHT_LOGS: 'lyna_nutrition_weight_logs_v5',
};

export const DEFAULT_HYDRATION_SETTINGS: HydrationGoalSettings = {
  enabled: false,
  customBeverageGoalMl: null,
};

export const ALL_ESSENTIAL_FATTY_ACID_IDS: Vdd2025EssentialFattyAcidId[] = [
  'dha_epa',
  'omega_3',
  'omega_6',
];

export interface AppSettingsV2 {
  timezone: string;
  macroDisplayMode: 'grams' | 'kcal' | 'percent';
  /** User-selected micronutrients to display in UI (all 24 are ALWAYS recorded in background) */
  trackedMicronutrientIds?: MicronutrientId[];
  /** User-selected essential fatty acids to display in UI (defaults to all 3; [] hides section) */
  trackedFattyAcidIds?: Vdd2025EssentialFattyAcidId[];
  /** Shared reference standard across Daily, Period 7/30d, Overview, Needs, Profile & CSV (defaults to VDD 2025) */
  micronutrientReferenceStandard?: 'vdd2025' | 'nasem_v3';
  /** Shared VDD 2025 iron bioavailability assumption (10% medium / 15% high) */
  vddIronBioavailability?: Vdd2025IronBioavailability;
  /** Shared VDD 2025 zinc absorption assumption (medium 30% / high 50% / low 15%) */
  vddZincAbsorption?: Vdd2025ZincAbsorption;
  /** Optional toggle to additionally display International WHO BMI reference (defaults to false — Asian WHO 2004 only) */
  showInternationalBmi?: boolean;
}

export const DEFAULT_APP_SETTINGS_V2: AppSettingsV2 = {
  timezone: 'Asia/Ho_Chi_Minh',
  macroDisplayMode: 'grams',
  trackedMicronutrientIds: [...PRIMARY_MICRONUTRIENT_IDS],
  trackedFattyAcidIds: [...ALL_ESSENTIAL_FATTY_ACID_IDS],
  micronutrientReferenceStandard: 'vdd2025',
  vddIronBioavailability: '10',
  vddZincAbsorption: 'medium',
  showInternationalBmi: false,
};

export function normalizeTrackedMicronutrientIds(
  raw?: unknown
): MicronutrientId[] {
  if (!Array.isArray(raw)) {
    return [...PRIMARY_MICRONUTRIENT_IDS];
  }
  const seen = new Set<MicronutrientId>();
  const valid: MicronutrientId[] = [];
  for (const item of raw) {
    if (
      typeof item === 'string' &&
      Object.prototype.hasOwnProperty.call(MICRONUTRIENT_DEFINITION_MAP, item)
    ) {
      const id = item as MicronutrientId;
      if (!seen.has(id)) {
        seen.add(id);
        valid.push(id);
      }
    }
  }
  return valid;
}

export function normalizeTrackedFattyAcidIds(
  raw?: unknown
): Vdd2025EssentialFattyAcidId[] {
  if (!Array.isArray(raw)) {
    return [...ALL_ESSENTIAL_FATTY_ACID_IDS];
  }
  const allowed = new Set<string>(ALL_ESSENTIAL_FATTY_ACID_IDS);
  const seen = new Set<Vdd2025EssentialFattyAcidId>();
  const valid: Vdd2025EssentialFattyAcidId[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && allowed.has(item)) {
      const id = item as Vdd2025EssentialFattyAcidId;
      if (!seen.has(id)) {
        seen.add(id);
        valid.push(id);
      }
    }
  }
  return valid;
}

export const DEFAULT_FOOD_PREFERENCES: UserFoodPreferences = {
  favoriteFoodIds: [],
  recentFoodIds: [],
  excludedFoodIds: [],
  dietaryPreferences: [],
  hiddenLynaProductIds: [],
  hideLynaSuggestions: false,
};

export function normalizeFoodPreferences(
  raw?: Partial<UserFoodPreferences> | null
): UserFoodPreferences {
  return {
    favoriteFoodIds: normalizeFoodIdList(raw?.favoriteFoodIds),
    recentFoodIds: normalizeFoodIdList(raw?.recentFoodIds),
    excludedFoodIds: normalizeFoodIdList(raw?.excludedFoodIds),
    dietaryPreferences: Array.isArray(raw?.dietaryPreferences) ? raw.dietaryPreferences : [],
    hiddenLynaProductIds: Array.isArray(raw?.hiddenLynaProductIds)
      ? raw.hiddenLynaProductIds.filter((id): id is string => typeof id === 'string')
      : [],
    hideLynaSuggestions: Boolean(raw?.hideLynaSuggestions),
  };
}

function safeGetJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeSetJson<T>(key: string, value: T): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'QuotaExceededError'
        ? 'Bộ nhớ trình duyệt (LocalStorage) đã đầy. Hãy xuất sao lưu JSON và xóa bớt nhật ký cũ.'
        : 'Không thể lưu dữ liệu vào LocalStorage.';
    return { ok: false, error: msg };
  }
}

export function normalizeMealRecord(rawMeal: Partial<Meal> & Pick<Meal, 'id' | 'mealType' | 'label' | 'targetSnapshot' | 'items'>): Meal {
  const actualItems = Array.isArray(rawMeal.items)
    ? rawMeal.items
    : Array.isArray(rawMeal.actualItems)
    ? rawMeal.actualItems
    : [];
  const originalTarget = rawMeal.originalTarget ?? { ...rawMeal.targetSnapshot };
  const status =
    rawMeal.status ?? (actualItems.length > 0 ? 'IN_PROGRESS' : 'PENDING');

  return {
    id: rawMeal.id,
    mealType: rawMeal.mealType,
    label: rawMeal.label,
    status,
    targetSnapshot: rawMeal.targetSnapshot ?? originalTarget,
    originalTarget,
    adjustedTarget: rawMeal.adjustedTarget ?? null,
    skippedAt: rawMeal.skippedAt ?? null,
    skipReason: rawMeal.skipReason,
    items: actualItems,
    actualItems,
    plannedItems: Array.isArray(rawMeal.plannedItems) ? rawMeal.plannedItems : [],
    lastRedistributedAt: rawMeal.lastRedistributedAt ?? null,
    notes: rawMeal.notes,
  };
}

export function normalizeDiaryRecord(rawDiary: DailyDiary): DailyDiary {
  return {
    ...rawDiary,
    meals: Array.isArray(rawDiary.meals)
      ? rawDiary.meals.map((m) => normalizeMealRecord(m))
      : [],
    redistributionMode: rawDiary.redistributionMode ?? 'SMART_BALANCE',
    customRedistributionPercentages:
      rawDiary.customRedistributionPercentages ?? null,
    redistribution: rawDiary.redistribution ?? null,
  };
}

export function normalizeHydrationLogRecord(
  dateKey: string,
  rawLog: Partial<DailyHydrationLog>
): DailyHydrationLog {
  const seenIds = new Set<string>();
  const seenLinkIds = new Set<string>();
  const entries: HydrationEntry[] = Array.isArray(rawLog.entries)
    ? rawLog.entries
        .filter((e): e is HydrationEntry => {
          if (!e || typeof e !== 'object') return false;
          if (!Number.isFinite(e.volumeMl) || e.volumeMl <= 0) return false;
          if (seenIds.has(e.id)) return false;
          seenIds.add(e.id);
          return true;
        })
        .map((e) => {
          let linkId = e.hydrationLinkId ?? null;
          if (linkId) {
            if (seenLinkIds.has(linkId)) {
              linkId = null; // Deduplicate duplicate link IDs safely
            } else {
              seenLinkIds.add(linkId);
            }
          }
          return {
            ...e,
            date: e.date || dateKey,
            hydrationLinkId: linkId,
            estimatedWaterMl:
              typeof e.estimatedWaterMl === 'number' && Number.isFinite(e.estimatedWaterMl)
                ? e.estimatedWaterMl
                : null,
          };
        })
    : [];

  return {
    date: rawLog.date || dateKey,
    entries,
    customGoalSnapshotMl:
      typeof rawLog.customGoalSnapshotMl === 'number' && rawLog.customGoalSnapshotMl > 0
        ? rawLog.customGoalSnapshotMl
        : null,
    scientificTotalWaterRefMl:
      typeof rawLog.scientificTotalWaterRefMl === 'number' && rawLog.scientificTotalWaterRefMl > 0
        ? rawLog.scientificTotalWaterRefMl
        : null,
    scientificRefSourceId: rawLog.scientificRefSourceId ?? null,
    updatedAt: rawLog.updatedAt ?? new Date().toISOString(),
  };
}

/**
 * Verifies 1:1 `hydrationLinkId` integrity between diaries and hydrationLogs.
 * Removes dangling link IDs on either side without deleting any logged items/entries.
 */
export function sanitizeHydrationLinks(
  diaries: Record<string, DailyDiary>,
  hydrationLogs: Record<string, DailyHydrationLog>
): {
  diaries: Record<string, DailyDiary>;
  hydrationLogs: Record<string, DailyHydrationLog>;
} {
  const nextDiaries: Record<string, DailyDiary> = { ...diaries };
  const nextHydration: Record<string, DailyHydrationLog> = { ...hydrationLogs };

  const allDates = new Set([...Object.keys(nextDiaries), ...Object.keys(nextHydration)]);
  for (const dateKey of allDates) {
    const d = nextDiaries[dateKey];
    const h = nextHydration[dateKey];

    const diaryLinkIds = new Set<string>();
    if (d) {
      for (const meal of d.meals) {
        for (const item of meal.items) {
          if (item.hydrationLinkId) diaryLinkIds.add(item.hydrationLinkId);
        }
      }
    }

    const hydLinkIds = new Set<string>();
    if (h) {
      for (const entry of h.entries) {
        if (entry.hydrationLinkId) hydLinkIds.add(entry.hydrationLinkId);
      }
    }

    if (d) {
      const seenItemLinks = new Set<string>();
      nextDiaries[dateKey] = {
        ...d,
        meals: d.meals.map((meal) => {
          const nextItems = meal.items.map((item) => {
            if (!item.hydrationLinkId) return item;
            if (!hydLinkIds.has(item.hydrationLinkId) || seenItemLinks.has(item.hydrationLinkId)) {
              return { ...item, hydrationLinkId: null };
            }
            seenItemLinks.add(item.hydrationLinkId);
            return item;
          });
          return { ...meal, items: nextItems, actualItems: nextItems };
        }),
      };
    }

    if (h) {
      nextHydration[dateKey] = {
        ...h,
        entries: h.entries.map((entry) => {
          if (!entry.hydrationLinkId) return entry;
          if (!diaryLinkIds.has(entry.hydrationLinkId)) {
            return {
              ...entry,
              hydrationLinkId: null,
              linkedMealItemId: null,
              linkedMealType: null,
            };
          }
          return entry;
        }),
      };
    }
  }

  return { diaries: nextDiaries, hydrationLogs: nextHydration };
}

export function ensureV2StorageMigration(): void {
  try {
    const currentVer = window.localStorage.getItem(STORAGE_KEYS_V2.SCHEMA_VERSION);
    if (currentVer !== SCHEMA_VERSION) {
      // 1. Validate everything in memory BEFORE writing anything
      loadUserProfile();
      const rawDiaries = safeGetJson<Record<string, DailyDiary>>(STORAGE_KEYS_V2.DIARIES, {});
      const migratedDiaries: Record<string, DailyDiary> = {};
      for (const [dateKey, diary] of Object.entries(rawDiaries)) {
        if (diary && typeof diary === 'object') {
          // NEVER backfill micronutrients into historical v0.2 snapshots!
          migratedDiaries[dateKey] = normalizeDiaryRecord(diary);
        }
      }

      const rawHydration = safeGetJson<Record<string, DailyHydrationLog>>(
        STORAGE_KEYS_V2.HYDRATION_LOGS,
        {}
      );
      const migratedHydration: Record<string, DailyHydrationLog> = {};
      for (const [dateKey, log] of Object.entries(rawHydration)) {
        if (log && typeof log === 'object') {
          migratedHydration[dateKey] = normalizeHydrationLogRecord(dateKey, log);
        }
      }

      const sanitized = sanitizeHydrationLinks(migratedDiaries, migratedHydration);

      // 2. Write only after full validation succeeds (idempotent)
      if (Object.keys(sanitized.diaries).length > 0) {
        saveDiaries(sanitized.diaries);
      }
      if (!window.localStorage.getItem(STORAGE_KEYS_V2.HYDRATION_LOGS)) {
        saveHydrationLogs(sanitized.hydrationLogs);
      } else if (Object.keys(sanitized.hydrationLogs).length > 0) {
        saveHydrationLogs(sanitized.hydrationLogs);
      }
      if (!window.localStorage.getItem(STORAGE_KEYS_V2.HYDRATION_SETTINGS)) {
        saveHydrationSettings(DEFAULT_HYDRATION_SETTINGS);
      }
      window.localStorage.setItem(STORAGE_KEYS_V2.SCHEMA_VERSION, SCHEMA_VERSION);
    }
  } catch {
    // Keep existing storage completely untouched if migration fails
  }
}

export function loadHydrationLogs(): Record<string, DailyHydrationLog> {
  const raw = safeGetJson<Record<string, DailyHydrationLog>>(STORAGE_KEYS_V2.HYDRATION_LOGS, {});
  const normalized: Record<string, DailyHydrationLog> = {};
  for (const [dateKey, log] of Object.entries(raw)) {
    if (log && typeof log === 'object') {
      normalized[dateKey] = normalizeHydrationLogRecord(dateKey, log);
    }
  }
  return normalized;
}

export function saveHydrationLogs(logs: Record<string, DailyHydrationLog>) {
  return safeSetJson(STORAGE_KEYS_V2.HYDRATION_LOGS, logs);
}

export function loadHydrationSettings(): HydrationGoalSettings {
  const raw = safeGetJson<Partial<HydrationGoalSettings>>(
    STORAGE_KEYS_V2.HYDRATION_SETTINGS,
    DEFAULT_HYDRATION_SETTINGS
  );
  return {
    enabled: Boolean(raw.enabled),
    customBeverageGoalMl:
      typeof raw.customBeverageGoalMl === 'number' &&
      Number.isFinite(raw.customBeverageGoalMl) &&
      raw.customBeverageGoalMl > 0
        ? raw.customBeverageGoalMl
        : null,
  };
}

export function saveHydrationSettings(settings: HydrationGoalSettings) {
  return safeSetJson(STORAGE_KEYS_V2.HYDRATION_SETTINGS, settings);
}

export function loadDiaries(): Record<string, DailyDiary> {
  const raw = safeGetJson<Record<string, DailyDiary>>(STORAGE_KEYS_V2.DIARIES, {});
  const normalized: Record<string, DailyDiary> = {};
  for (const [dateKey, diary] of Object.entries(raw)) {
    if (diary && typeof diary === 'object') {
      normalized[dateKey] = normalizeDiaryRecord(diary);
    }
  }
  return normalized;
}

export function saveDiaries(diaries: Record<string, DailyDiary>) {
  return safeSetJson(STORAGE_KEYS_V2.DIARIES, diaries);
}

export function loadCustomFoods(): Food[] {
  return safeGetJson<Food[]>(STORAGE_KEYS_V2.CUSTOM_FOODS, []);
}

export function saveCustomFoods(foods: Food[]) {
  return safeSetJson(STORAGE_KEYS_V2.CUSTOM_FOODS, foods);
}

function normalizeCustomRecipesList(recipes: unknown): CustomRecipe[] {
  if (!Array.isArray(recipes)) return [];
  return recipes.map((r) => {
    if (!r || typeof r !== 'object') return r as CustomRecipe;
    const recipe = r as CustomRecipe;
    return {
      ...recipe,
      ingredients: Array.isArray(recipe.ingredients)
        ? recipe.ingredients.map((ing) => ({
            ...ing,
            foodId: resolveCanonicalFoodId(ing.foodId),
          }))
        : [],
    };
  });
}

export function loadCustomRecipes(): CustomRecipe[] {
  return normalizeCustomRecipesList(safeGetJson<CustomRecipe[]>(STORAGE_KEYS_V2.CUSTOM_RECIPES, []));
}

export function saveCustomRecipes(recipes: CustomRecipe[]) {
  return safeSetJson(STORAGE_KEYS_V2.CUSTOM_RECIPES, recipes);
}

export function loadFoodPreferences(): UserFoodPreferences {
  const raw = safeGetJson<Partial<UserFoodPreferences>>(
    STORAGE_KEYS_V2.PREFERENCES,
    DEFAULT_FOOD_PREFERENCES
  );
  return normalizeFoodPreferences(raw);
}

export function saveFoodPreferences(prefs: UserFoodPreferences) {
  return safeSetJson(STORAGE_KEYS_V2.PREFERENCES, prefs);
}

export function validateMealPlanStructure(raw: unknown): raw is MealPlan {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return false;
  const p = raw as Partial<MealPlan>;
  if (
    typeof p.id !== 'string' ||
    typeof p.startDate !== 'string' ||
    typeof p.endDate !== 'string' ||
    !Array.isArray(p.days) ||
    p.days.length === 0 ||
    !p.targetSnapshot ||
    typeof p.targetSnapshot.targetEnergy !== 'number' ||
    !p.profileSnapshot ||
    typeof p.profileSnapshot.mealsPerDay !== 'number'
  ) {
    return false;
  }
  for (const d of p.days) {
    if (!d || typeof d !== 'object' || typeof d.date !== 'string' || !Array.isArray(d.meals)) {
      return false;
    }
    for (const m of d.meals) {
      if (
        !m ||
        typeof m !== 'object' ||
        typeof m.mealType !== 'string' ||
        !Array.isArray(m.items)
      ) {
        return false;
      }
      for (const it of m.items) {
        if (
          !it ||
          typeof it !== 'object' ||
          typeof it.stableItemId !== 'string' ||
          typeof it.foodId !== 'string' ||
          !it.foodSnapshot ||
          !it.nutritionSnapshot
        ) {
          return false;
        }
      }
    }
  }
  return true;
}

export function loadMealPlan(): MealPlan | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEYS_V2.MEAL_PLAN);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!validateMealPlanStructure(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveMealPlan(plan: MealPlan | null): { ok: boolean; error?: string } {
  try {
    if (!plan) {
      window.localStorage.removeItem(STORAGE_KEYS_V2.MEAL_PLAN);
      return { ok: true };
    }
    window.localStorage.setItem(STORAGE_KEYS_V2.MEAL_PLAN, JSON.stringify(plan));
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'QuotaExceededError'
        ? 'Bộ nhớ trình duyệt (LocalStorage) đã đầy. Không thể lưu thực đơn 7 ngày.'
        : 'Không thể lưu thực đơn vào LocalStorage.';
    return { ok: false, error: msg };
  }
}

export function loadAppSettingsV2(): AppSettingsV2 {
  const raw = safeGetJson<Partial<AppSettingsV2>>(
    STORAGE_KEYS_V2.APP_SETTINGS,
    DEFAULT_APP_SETTINGS_V2
  );
  return {
    timezone:
      typeof raw.timezone === 'string' && raw.timezone.trim()
        ? raw.timezone
        : DEFAULT_APP_SETTINGS_V2.timezone,
    macroDisplayMode:
      raw.macroDisplayMode === 'grams' ||
      raw.macroDisplayMode === 'kcal' ||
      raw.macroDisplayMode === 'percent'
        ? raw.macroDisplayMode
        : DEFAULT_APP_SETTINGS_V2.macroDisplayMode,
    trackedMicronutrientIds: normalizeTrackedMicronutrientIds(raw.trackedMicronutrientIds),
    trackedFattyAcidIds: normalizeTrackedFattyAcidIds(raw.trackedFattyAcidIds),
    micronutrientReferenceStandard:
      raw.micronutrientReferenceStandard === 'nasem_v3' ? 'nasem_v3' : 'vdd2025',
    vddIronBioavailability: raw.vddIronBioavailability === '15' ? '15' : '10',
    vddZincAbsorption:
      raw.vddZincAbsorption === 'high' || raw.vddZincAbsorption === 'low'
        ? raw.vddZincAbsorption
        : 'medium',
    showInternationalBmi: Boolean(raw.showInternationalBmi),
  };
}

export function saveAppSettingsV2(settings: AppSettingsV2) {
  return safeSetJson(STORAGE_KEYS_V2.APP_SETTINGS, settings);
}

export function loadWeightLogs(timezone = DEFAULT_APP_SETTINGS_V2.timezone): WeightLogEntry[] {
  const raw = safeGetJson<unknown>(STORAGE_KEYS_V2.WEIGHT_LOGS, []);
  return normalizeWeightLogs(raw, getTodayDateString(timezone));
}

export function saveWeightLogs(entries: WeightLogEntry[], timezone = DEFAULT_APP_SETTINGS_V2.timezone) {
  return safeSetJson(
    STORAGE_KEYS_V2.WEIGHT_LOGS,
    normalizeWeightLogs(entries, getTodayDateString(timezone))
  );
}

export interface FullExportPayloadV2 {
  schemaVersion: string;
  exportedAt: string;
  profile: UserProfile;
  diaries: Record<string, DailyDiary>;
  customFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences: UserFoodPreferences;
  appSettings: AppSettingsV2;
  /** v0.3 hydration logs (optional when importing v0.1/v0.2 backups) */
  hydrationLogs?: Record<string, DailyHydrationLog>;
  /** v0.3 hydration goal settings (optional when importing v0.1/v0.2 backups) */
  hydrationSettings?: HydrationGoalSettings;
  /** v0.4 7-day smart meal plan (optional when importing v0.1–v0.3 backups) */
  mealPlan?: MealPlan | null;
  /** v0.5.2 timestamped weight history entries (optional for older backups) */
  weightLogs?: WeightLogEntry[];
}

export function exportAllDataJson(): string {
  const payload: FullExportPayloadV2 = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profile: loadUserProfile(),
    diaries: loadDiaries(),
    customFoods: loadCustomFoods(),
    customRecipes: loadCustomRecipes(),
    preferences: loadFoodPreferences(),
    appSettings: loadAppSettingsV2(),
    hydrationLogs: loadHydrationLogs(),
    hydrationSettings: loadHydrationSettings(),
    mealPlan: loadMealPlan(),
    weightLogs: loadWeightLogs(),
  };
  return JSON.stringify(payload, null, 2);
}

export function validateAndImportDataJson(rawJson: string): {
  ok: boolean;
  error?: string;
  imported?: FullExportPayloadV2;
} {
  try {
    const parsed = JSON.parse(rawJson) as Partial<FullExportPayloadV2>;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: 'Tệp JSON không đúng định dạng đối tượng.' };
    }
    if (
      !parsed.profile ||
      typeof parsed.profile !== 'object' ||
      typeof parsed.profile.heightCm !== 'number' ||
      typeof parsed.profile.weightKg !== 'number'
    ) {
      return { ok: false, error: 'Thiếu dữ liệu hồ sơ hợp lệ trong tệp sao lưu.' };
    }
    // Support v0.1 profile-only backup if diaries is missing ONLY when schemaVersion starts with '1.'
    const isV1ProfileOnly =
      typeof parsed.schemaVersion === 'string' &&
      parsed.schemaVersion.startsWith('1.') &&
      parsed.diaries === undefined;

    if (!isV1ProfileOnly && (!parsed.diaries || typeof parsed.diaries !== 'object' || Array.isArray(parsed.diaries))) {
      return { ok: false, error: 'Thiếu cấu trúc nhật ký ăn uống trong tệp sao lưu.' };
    }

    if (
      parsed.hydrationLogs !== undefined &&
      (typeof parsed.hydrationLogs !== 'object' || parsed.hydrationLogs === null || Array.isArray(parsed.hydrationLogs))
    ) {
      return { ok: false, error: 'Cấu trúc dữ liệu nước uống (hydrationLogs) không hợp lệ.' };
    }

    if (
      parsed.mealPlan !== undefined &&
      parsed.mealPlan !== null &&
      !validateMealPlanStructure(parsed.mealPlan)
    ) {
      return {
        ok: false,
        error: 'Cấu trúc dữ liệu thực đơn 7 ngày (mealPlan) không hợp lệ. Dữ liệu hiện tại được giữ nguyên.',
      };
    }

    const effectiveTimezone =
      typeof parsed.appSettings?.timezone === 'string' && parsed.appSettings.timezone.trim()
        ? parsed.appSettings.timezone
        : DEFAULT_APP_SETTINGS_V2.timezone;
    const weightCheck = validateWeightLogsForImport(parsed.weightLogs, effectiveTimezone);
    if (!weightCheck.ok) {
      return {
        ok: false,
        error: weightCheck.error,
      };
    }

    const normalizedDiaries: Record<string, DailyDiary> = {};
    for (const [dateKey, diary] of Object.entries(parsed.diaries ?? {})) {
      if (diary && typeof diary === 'object') {
        normalizedDiaries[dateKey] = normalizeDiaryRecord(diary);
      }
    }

    const normalizedHydration: Record<string, DailyHydrationLog> = {};
    for (const [dateKey, log] of Object.entries(parsed.hydrationLogs ?? {})) {
      if (log && typeof log === 'object') {
        normalizedHydration[dateKey] = normalizeHydrationLogRecord(dateKey, log);
      }
    }

    const sanitized = sanitizeHydrationLinks(normalizedDiaries, normalizedHydration);
    const reconciledMealPlan = parsed.mealPlan
      ? reconcileMealPlanWithDiaries(parsed.mealPlan, sanitized.diaries)
      : null;

    const normalizedHydrationSettings: HydrationGoalSettings = parsed.hydrationSettings
      ? {
          enabled: Boolean(parsed.hydrationSettings.enabled),
          customBeverageGoalMl:
            typeof parsed.hydrationSettings.customBeverageGoalMl === 'number' &&
            Number.isFinite(parsed.hydrationSettings.customBeverageGoalMl) &&
            parsed.hydrationSettings.customBeverageGoalMl > 0
              ? parsed.hydrationSettings.customBeverageGoalMl
              : null,
        }
      : DEFAULT_HYDRATION_SETTINGS;

    const normalized: FullExportPayloadV2 = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: parsed.exportedAt ?? new Date().toISOString(),
      profile: parsed.profile,
      diaries: sanitized.diaries,
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
      customRecipes: normalizeCustomRecipesList(parsed.customRecipes),
      preferences: normalizeFoodPreferences(parsed.preferences),
      appSettings: {
        timezone: parsed.appSettings?.timezone ?? DEFAULT_APP_SETTINGS_V2.timezone,
        macroDisplayMode:
          parsed.appSettings?.macroDisplayMode ?? DEFAULT_APP_SETTINGS_V2.macroDisplayMode,
        trackedMicronutrientIds: normalizeTrackedMicronutrientIds(
          parsed.appSettings?.trackedMicronutrientIds
        ),
        trackedFattyAcidIds: normalizeTrackedFattyAcidIds(
          parsed.appSettings?.trackedFattyAcidIds
        ),
        micronutrientReferenceStandard:
          parsed.appSettings?.micronutrientReferenceStandard === 'nasem_v3'
            ? 'nasem_v3'
            : 'vdd2025',
        vddIronBioavailability:
          parsed.appSettings?.vddIronBioavailability === '15' ? '15' : '10',
        vddZincAbsorption:
          parsed.appSettings?.vddZincAbsorption === 'high' ||
          parsed.appSettings?.vddZincAbsorption === 'low'
            ? parsed.appSettings.vddZincAbsorption
            : 'medium',
        showInternationalBmi: Boolean(parsed.appSettings?.showInternationalBmi),
      },
      hydrationLogs: sanitized.hydrationLogs,
      hydrationSettings: normalizedHydrationSettings,
      mealPlan: reconciledMealPlan,
      weightLogs: weightCheck.entries ?? [],
    };

    // Write only after all validations passed!
    saveUserProfile(normalized.profile);
    saveDiaries(normalized.diaries);
    saveCustomFoods(normalized.customFoods);
    saveCustomRecipes(normalized.customRecipes);
    saveFoodPreferences(normalized.preferences);
    saveAppSettingsV2(normalized.appSettings);
    saveHydrationLogs(normalized.hydrationLogs ?? {});
    saveHydrationSettings(normalized.hydrationSettings ?? DEFAULT_HYDRATION_SETTINGS);
    saveMealPlan(normalized.mealPlan ?? null);
    saveWeightLogs(normalized.weightLogs ?? []);
    window.localStorage.setItem(STORAGE_KEYS_V2.SCHEMA_VERSION, SCHEMA_VERSION);

    return { ok: true, imported: normalized };
  } catch {
    return { ok: false, error: 'Không thể đọc tệp JSON. Vui lòng kiểm tra lại định dạng tệp.' };
  }
}

export function exportDiariesToCsv(diaries: Record<string, DailyDiary>): string {
  const header = [
    'Ngày',
    'Trạng thái',
    'Bữa ăn',
    'Tên món ăn',
    'Trạng thái chế biến',
    'Khối lượng (g)',
    'Calo (kcal)',
    'Protein (g)',
    'Carbohydrate (g)',
    'Lipid (g)',
    'Chất xơ (g)',
    'Mục tiêu Calo ngày (kcal)',
  ];

  const rows: string[][] = [];
  const sortedDates = Object.keys(diaries).sort();

  for (const date of sortedDates) {
    const diary = diaries[date];
    const statusLabel = diary.isComplete ? 'Hoàn thành' : 'Đang theo dõi';
    for (const meal of diary.meals) {
      for (const item of meal.items) {
        rows.push([
          date,
          statusLabel,
          meal.label,
          item.foodNameSnapshot,
          item.preparationStateSnapshot === 'raw'
            ? 'Sống'
            : item.preparationStateSnapshot === 'cooked'
            ? 'Chín'
            : 'Ăn liền',
          item.lynaProductSnapshot
            ? item.lynaProductSnapshot.servingDisplayLabel
            : String(item.weightG),
          item.incompleteEnergy ? '' : String(item.nutrientsSnapshot.energyKcal),
          item.nutrientsSnapshot.proteinG !== null ? String(item.nutrientsSnapshot.proteinG) : '',
          item.nutrientsSnapshot.carbohydrateG !== null
            ? String(item.nutrientsSnapshot.carbohydrateG)
            : '',
          item.nutrientsSnapshot.fatG !== null ? String(item.nutrientsSnapshot.fatG) : '',
          item.nutrientsSnapshot.fiberG !== null ? String(item.nutrientsSnapshot.fiberG) : '',
          String(diary.nutritionTargetSnapshot.targetEnergy),
        ]);
      }
    }
  }

  const escapeCsv = (cell: string) => {
    const needsQuotes = cell.includes(',') || cell.includes('"') || cell.includes('\n');
    const escaped = cell.replace(/"/g, '""');
    return needsQuotes ? `"${escaped}"` : escaped;
  };

  const csvBody = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\r\n');
  // Add UTF-8 BOM so Vietnamese characters render properly in Excel
  return `\uFEFF${csvBody}`;
}

export interface ExportMicronutrientsCsvOptions {
  referenceMode?: 'saved_snapshot' | 'vdd2025';
  profile?: UserProfile;
  vddOptions?: Vdd2025ResolutionOptions;
}

/**
 * v0.3/v0.4 dedicated CSV export for Micronutrients (keeps v0.2 diary CSV columns 100% untouched).
 * Supports both saved per-day snapshot mode (NASEM DRI / WHO v0.3) and unified VDD 2025 re-comparison mode
 * with explicit source, version, scope, fallback labeling, and original saved snapshot preservation.
 */
export function exportMicronutrientsToCsv(
  diaries: Record<string, DailyDiary>,
  allFoods: Food[],
  options?: ExportMicronutrientsCsvOptions
): string {
  const useVdd2025 = options?.referenceMode === 'vdd2025' && Boolean(options?.profile);
  const vddOverrideSnapshot =
    useVdd2025 && options?.profile
      ? buildVdd2025ReferenceSnapshotForProfile(options.profile, options.vddOptions)
      : undefined;
  const vddRec =
    useVdd2025 && options?.profile
      ? buildVdd2025ProfileRecommendations(options.profile, null, options.vddOptions)
      : null;

  const header = [
    'Ngày',
    'Trạng thái nhật ký',
    'Vi chất',
    'Nhóm',
    'Đơn vị',
    'Tổng đã biết',
    'Số món có dữ liệu',
    'Tổng số món',
    'Mốc tham chiếu',
    'Loại mốc',
    'Trạng thái đánh giá',
    'Ghi chú nguồn/ước tính',
    'Nguồn mốc tham chiếu',
    'Phạm vi áp dụng & tuỳ chọn',
    'Ngưỡng UL & nguồn UL',
    'Chế độ đối chiếu',
    'Mốc lịch sử đã lưu',
  ];

  const rows: string[][] = [];
  const sortedDates = Object.keys(diaries).sort();
  for (const date of sortedDates) {
    const diary = diaries[date];
    const summary = summarizeDailyMicronutrients(diary, allFoods, undefined, vddOverrideSnapshot);
    if (summary.totalFoodItems === 0) continue;
    const dayStatus = diary.isComplete ? 'Hoàn thành' : 'Đang theo dõi';

    for (const item of summary.items) {
      const notes: string[] = [];
      if (item.hasEstimatedData) notes.push('Có ước tính');
      if (item.hasUserEnteredData) notes.push('Có dữ liệu người dùng nhập');
      if (summary.hasRetrospectiveEstimate) notes.push('Có ước tính hồi cứu');

      const vddTarget = vddRec?.trackedMicronutrients[item.nutrient.id] ?? null;
      const savedEntry = diary.micronutrientReferenceSnapshot?.references?.[item.nutrient.id];
      const savedTargetStr = savedEntry?.target
        ? `${savedEntry.target.value} ${savedEntry.target.unit} (${savedEntry.target.kind} · ${
            DATA_SOURCE_MAP_V3[savedEntry.target.sourceId]?.organization ?? savedEntry.target.sourceId
          })`
        : diary.micronutrientReferenceSnapshot && !diary.micronutrientReferenceSnapshot.eligible
        ? 'Tắt mốc tự động trong bản ghi gốc'
        : '';

      let sourceCell = '';
      let scopeCell = '';
      let ulCell = '';
      let modeCell = '';

      if (useVdd2025 && vddTarget && item.targetRef) {
        sourceCell = vddTarget.isFallbackSource
          ? `${vddTarget.sourceLabel} (${vddTarget.sourceVersion}) — ${vddTarget.tableRef} [Nguồn thay thế do thiếu dữ liệu VDD 2025]`
          : `${vddTarget.sourceLabel} (${vddTarget.sourceVersion}) — ${vddTarget.tableRef}`;
        scopeCell = vddTarget.sourceScope ?? vddRec?.classification.summaryLabel ?? '';
        ulCell =
          vddTarget.ulValue !== null
            ? `${vddTarget.ulValue} ${vddTarget.unit} — ${
                vddTarget.isUlFallbackSource
                  ? `Nguồn thay thế: ${vddTarget.ulSourceLabel} (${vddTarget.ulSourceVersion}; ${vddTarget.ulSourceScope})`
                  : `${vddTarget.ulSourceLabel} (${vddTarget.ulSourceScope})`
              }`
            : 'Chưa thiết lập UL';
        modeCell = 'Đối chiếu mới theo VDD 2025 (giữ nguyên bản ghi & mốc gốc đã lưu)';
      } else if (item.targetRef) {
        const srcRec = DATA_SOURCE_MAP_V3[item.targetRef.sourceId];
        sourceCell = `${srcRec?.title ?? item.targetRef.sourceId} (${srcRec?.version ?? 'v0.3'}) — ${item.targetRef.locator}`;
        scopeCell = item.targetRef.assumptions;
        ulCell = item.ulRef
          ? `${item.ulRef.value} ${item.ulRef.unit} (${
              DATA_SOURCE_MAP_V3[item.ulRef.sourceId]?.organization ?? item.ulRef.sourceId
            }; ${item.ulApplicableToTotalDiet ? 'tổng khẩu phần' : 'chỉ nguồn bổ sung/tiền chất'})`
          : 'Chưa thiết lập UL';
        modeCell = 'Theo mốc lịch sử đã lưu (NASEM DRI / WHO v0.3)';
      } else {
        modeCell = useVdd2025
          ? 'Đối chiếu mới theo VDD 2025 (tắt mốc tự động theo chỉ định hạn chế dịch/điện giải)'
          : 'Theo mốc lịch sử đã lưu (tắt mốc tự động)';
      }

      rows.push([
        date,
        dayStatus,
        item.nutrient.labelVi,
        item.nutrient.group === 'vitamin' ? 'Vitamin' : 'Khoáng chất',
        item.nutrient.unit,
        item.totalKnown !== null ? String(Math.round(item.totalKnown * 100) / 100) : '',
        String(item.coveredItemCount),
        String(item.totalItemCount),
        item.targetRef ? String(item.targetRef.value) : '',
        item.targetRef ? item.targetRef.kind : '',
        item.statusLabel,
        notes.join('; '),
        sourceCell,
        scopeCell,
        ulCell,
        modeCell,
        savedTargetStr,
      ]);
    }
  }

  const escapeCsv = (cell: string) => {
    const needsQuotes = cell.includes(',') || cell.includes('"') || cell.includes('\n');
    const escaped = cell.replace(/"/g, '""');
    return needsQuotes ? `"${escaped}"` : escaped;
  };
  const csvBody = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\r\n');
  return `\uFEFF${csvBody}`;
}

/**
 * v0.3 dedicated CSV export for Hydration entries.
 */
export function exportHydrationToCsv(
  hydrationLogs: Record<string, DailyHydrationLog>
): string {
  const header = [
    'Ngày',
    'Giờ',
    'Loại đồ uống',
    'Tên đồ uống',
    'Thể tích ghi nhận (mL)',
    'Nước ước tính (mL)',
    'Trạng thái ước tính nước',
    'Liên kết nhật ký bữa ăn',
    'Ghi chú',
  ];

  const rows: string[][] = [];
  const sortedDates = Object.keys(hydrationLogs).sort();
  for (const date of sortedDates) {
    const log = hydrationLogs[date];
    for (const e of log.entries) {
      rows.push([
        e.date,
        e.time,
        BEVERAGE_TYPE_MAP_V3[e.beverageType]?.labelVi ?? e.beverageType,
        e.label,
        String(e.volumeMl),
        e.estimatedWaterMl !== null ? String(Math.round(e.estimatedWaterMl * 10) / 10) : '',
        e.waterEstimateStatus === 'verified'
          ? 'Đã xác minh'
          : e.waterEstimateStatus === 'estimated'
          ? 'Ước tính'
          : 'Thiếu dữ liệu',
        e.hydrationLinkId ? `Có (${e.linkedMealType ?? ''})` : 'Không',
        e.notes ?? '',
      ]);
    }
  }

  const escapeCsv = (cell: string) => {
    const needsQuotes = cell.includes(',') || cell.includes('"') || cell.includes('\n');
    const escaped = cell.replace(/"/g, '""');
    return needsQuotes ? `"${escaped}"` : escaped;
  };
  const csvBody = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\r\n');
  return `\uFEFF${csvBody}`;
}
