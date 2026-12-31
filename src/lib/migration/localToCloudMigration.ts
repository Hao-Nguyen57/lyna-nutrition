import { resolveCanonicalFoodId } from '../../data/foodsV2';
import { getTodayDateString } from '../diary/dateUtils';
import { sortWeightLogs, validateWeightLogsForImport } from '../diary/weightHistoryEngine';
import { reconcileMealPlanWithDiaries } from '../planner/mealPlannerEngine';
import { DEFAULT_USER_PROFILE, loadUserProfile, sanitizeProfileSexCondition } from '../../services/storage';
import {
  DEFAULT_APP_SETTINGS_V2,
  DEFAULT_HYDRATION_SETTINGS,
  FullExportPayloadV2,
  loadAppSettingsV2,
  loadCustomFoods,
  loadCustomRecipes,
  loadDiaries,
  loadFoodPreferences,
  loadHydrationLogs,
  loadHydrationSettings,
  loadMealPlan,
  loadWeightLogs,
  normalizeTrackedFattyAcidIds,
  normalizeTrackedMicronutrientIds,
  sanitizeHydrationLinks,
  SCHEMA_VERSION,
  validateMealPlanStructure,
} from '../../services/storageV2';
import { CustomerWorkspaceBundle } from '../../types/customer';
import { DailyDiary, MealItem, UserFoodPreferences } from '../../types/diary';
import { DailyHydrationLog, HydrationEntry } from '../../types/hydration';
import { UserProfile } from '../../types/user';
import { WeightLogEntry } from '../../types/weightLog';

export interface LegacyLocalStorageSummary {
  hasMeaningfulData: boolean;
  profileName: string;
  profileCustomized: boolean;
  diaryDaysCount: number;
  diaryItemsCount: number;
  hydrationDaysCount: number;
  hydrationEntriesCount: number;
  weightLogsCount: number;
  hasMealPlan: boolean;
  mealPlanDaysCount: number;
  customFoodsCount: number;
  customRecipesCount: number;
  bundle: CustomerWorkspaceBundle;
  rawJsonBackup: string;
}

export interface MigrationMergeStats {
  diaryDaysAdded: number;
  diaryItemsAdded: number;
  diaryItemsSkippedDuplicate: number;
  hydrationEntriesAdded: number;
  hydrationEntriesSkippedDuplicate: number;
  weightLogsAdded: number;
  weightLogsSkippedDuplicate: number;
  customFoodsAdded: number;
  customFoodsSkippedDuplicate: number;
  customRecipesAdded: number;
  customRecipesSkippedDuplicate: number;
  mealPlanImported: boolean;
}

function isProfileMeaningfullyCustomized(profile: UserProfile): boolean {
  return (
    profile.name.trim() !== DEFAULT_USER_PROFILE.name.trim() ||
    profile.age !== DEFAULT_USER_PROFILE.age ||
    profile.biologicalSex !== DEFAULT_USER_PROFILE.biologicalSex ||
    profile.heightCm !== DEFAULT_USER_PROFILE.heightCm ||
    profile.weightKg !== DEFAULT_USER_PROFILE.weightKg ||
    profile.targetWeightKg !== DEFAULT_USER_PROFILE.targetWeightKg ||
    profile.goal !== DEFAULT_USER_PROFILE.goal ||
    profile.specialCondition !== DEFAULT_USER_PROFILE.specialCondition ||
    Boolean(profile.birthDate) ||
    Boolean(profile.macroOverride)
  );
}

/**
 * Pure read-only inspection of legacy LocalStorage data on this device.
 * NEVER modifies, overwrites, or deletes any LocalStorage key.
 */
export function detectLegacyLocalStorageData(): LegacyLocalStorageSummary {
  const profile = loadUserProfile();
  const diaries = loadDiaries();
  const customFoods = loadCustomFoods();
  const customRecipes = loadCustomRecipes();
  const preferences = loadFoodPreferences();
  const appSettings = loadAppSettingsV2();
  const hydrationLogs = loadHydrationLogs();
  const hydrationSettings = loadHydrationSettings();
  const mealPlan = loadMealPlan();
  const weightLogs = loadWeightLogs(appSettings.timezone);

  const diaryDates = Object.keys(diaries);
  let diaryItemsCount = 0;
  let hasSkippedOrCompletedDiary = false;
  for (const d of Object.values(diaries)) {
    if (d.isComplete) hasSkippedOrCompletedDiary = true;
    for (const m of d.meals) {
      diaryItemsCount += m.items.length;
      if (m.status === 'SKIPPED') hasSkippedOrCompletedDiary = true;
    }
  }

  let hydrationEntriesCount = 0;
  for (const h of Object.values(hydrationLogs)) {
    hydrationEntriesCount += h.entries.length;
  }

  const profileCustomized = isProfileMeaningfullyCustomized(profile);
  const hasPrefs =
    preferences.dietaryPreferences.length > 0 ||
    preferences.excludedFoodIds.length > 0 ||
    preferences.favoriteFoodIds.length > 0;

  const hasMeaningfulData =
    profileCustomized ||
    diaryItemsCount > 0 ||
    hasSkippedOrCompletedDiary ||
    hydrationEntriesCount > 0 ||
    weightLogs.length > 0 ||
    Boolean(mealPlan) ||
    customFoods.length > 0 ||
    customRecipes.length > 0 ||
    hasPrefs;

  const bundle: CustomerWorkspaceBundle = {
    profile,
    diaries,
    customFoods,
    customRecipes,
    preferences,
    appSettings,
    hydrationLogs,
    hydrationSettings,
    mealPlan,
    weightLogs,
  };

  const payload: FullExportPayloadV2 = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    ...bundle,
  };

  return {
    hasMeaningfulData,
    profileName: profile.name || DEFAULT_USER_PROFILE.name,
    profileCustomized,
    diaryDaysCount: diaryDates.length,
    diaryItemsCount,
    hydrationDaysCount: Object.keys(hydrationLogs).length,
    hydrationEntriesCount,
    weightLogsCount: weightLogs.length,
    hasMealPlan: Boolean(mealPlan),
    mealPlanDaysCount: mealPlan?.durationDays ?? 0,
    customFoodsCount: customFoods.length,
    customRecipesCount: customRecipes.length,
    bundle,
    rawJsonBackup: JSON.stringify(payload, null, 2),
  };
}

/**
 * Pure JSON backup parser & validator for cloud imports.
 * NEVER touches window.localStorage.
 */
export function parseBackupJsonPure(rawJson: string): {
  ok: boolean;
  error?: string;
  bundle?: CustomerWorkspaceBundle;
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

    const isV1ProfileOnly =
      typeof parsed.schemaVersion === 'string' &&
      parsed.schemaVersion.startsWith('1.') &&
      parsed.diaries === undefined;

    if (
      !isV1ProfileOnly &&
      (!parsed.diaries || typeof parsed.diaries !== 'object' || Array.isArray(parsed.diaries))
    ) {
      return { ok: false, error: 'Thiếu cấu trúc nhật ký ăn uống trong tệp sao lưu.' };
    }

    if (
      parsed.hydrationLogs !== undefined &&
      (typeof parsed.hydrationLogs !== 'object' ||
        parsed.hydrationLogs === null ||
        Array.isArray(parsed.hydrationLogs))
    ) {
      return { ok: false, error: 'Cấu trúc dữ liệu nước uống không hợp lệ.' };
    }

    if (
      parsed.mealPlan !== undefined &&
      parsed.mealPlan !== null &&
      !validateMealPlanStructure(parsed.mealPlan)
    ) {
      return { ok: false, error: 'Cấu trúc dữ liệu thực đơn thông minh không hợp lệ.' };
    }

    const timezone =
      typeof parsed.appSettings?.timezone === 'string' && parsed.appSettings.timezone.trim()
        ? parsed.appSettings.timezone
        : DEFAULT_APP_SETTINGS_V2.timezone;
    const weightCheck = validateWeightLogsForImport(parsed.weightLogs, timezone);
    if (!weightCheck.ok) {
      return { ok: false, error: weightCheck.error };
    }

    const sanitized = sanitizeHydrationLinks(
      (parsed.diaries ?? {}) as Record<string, DailyDiary>,
      (parsed.hydrationLogs ?? {}) as Record<string, DailyHydrationLog>
    );

    const reconciledPlan = parsed.mealPlan
      ? reconcileMealPlanWithDiaries(parsed.mealPlan, sanitized.diaries)
      : null;

    const preferences: UserFoodPreferences = {
      dietaryPreferences: Array.isArray(parsed.preferences?.dietaryPreferences)
        ? parsed.preferences.dietaryPreferences
        : [],
      excludedFoodIds: Array.isArray(parsed.preferences?.excludedFoodIds)
        ? Array.from(new Set(parsed.preferences.excludedFoodIds.map(resolveCanonicalFoodId)))
        : [],
      favoriteFoodIds: Array.isArray(parsed.preferences?.favoriteFoodIds)
        ? Array.from(new Set(parsed.preferences.favoriteFoodIds.map(resolveCanonicalFoodId)))
        : [],
      recentFoodIds: Array.isArray(parsed.preferences?.recentFoodIds)
        ? Array.from(new Set(parsed.preferences.recentFoodIds.map(resolveCanonicalFoodId)))
        : [],
      hiddenLynaProductIds: Array.isArray(parsed.preferences?.hiddenLynaProductIds)
        ? parsed.preferences.hiddenLynaProductIds
        : [],
      hideLynaSuggestions: Boolean(parsed.preferences?.hideLynaSuggestions),
    };

    const bundle: CustomerWorkspaceBundle = {
      profile: sanitizeProfileSexCondition({
        ...DEFAULT_USER_PROFILE,
        ...parsed.profile,
      }),
      diaries: sanitized.diaries,
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
      customRecipes: Array.isArray(parsed.customRecipes) ? parsed.customRecipes : [],
      preferences,
      appSettings: {
        timezone,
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
      hydrationSettings: parsed.hydrationSettings
        ? {
            enabled: Boolean(parsed.hydrationSettings.enabled),
            customBeverageGoalMl:
              typeof parsed.hydrationSettings.customBeverageGoalMl === 'number' &&
              parsed.hydrationSettings.customBeverageGoalMl > 0
                ? parsed.hydrationSettings.customBeverageGoalMl
                : null,
          }
        : { ...DEFAULT_HYDRATION_SETTINGS },
      mealPlan: reconciledPlan,
      weightLogs: sortWeightLogs(weightCheck.entries ?? []),
    };

    return { ok: true, bundle };
  } catch {
    return { ok: false, error: 'Không thể đọc tệp JSON. Vui lòng kiểm tra lại định dạng tệp.' };
  }
}

function mealItemFingerprint(item: MealItem): string {
  return `${item.foodId}|${item.weightG}|${item.createdAt}`;
}

function hydrationFingerprint(entry: HydrationEntry): string {
  return `${entry.date}|${entry.time}|${entry.beverageType}|${entry.volumeMl}|${entry.label}`;
}

function weightLogFingerprint(entry: WeightLogEntry): string {
  return `${entry.date}|${entry.time}|${entry.weightKg}`;
}

/**
 * Deduplicated merge of an incoming LocalStorage / JSON workspace bundle into an
 * existing cloud customer bundle (or empty target). Never duplicates identical items.
 */
export function mergeWorkspaceBundlesDeduplicated(
  existing: CustomerWorkspaceBundle | null,
  incoming: CustomerWorkspaceBundle,
  options: {
    overwriteProfile: boolean;
    overwriteMealPlan: boolean;
  }
): { merged: CustomerWorkspaceBundle; stats: MigrationMergeStats } {
  const stats: MigrationMergeStats = {
    diaryDaysAdded: 0,
    diaryItemsAdded: 0,
    diaryItemsSkippedDuplicate: 0,
    hydrationEntriesAdded: 0,
    hydrationEntriesSkippedDuplicate: 0,
    weightLogsAdded: 0,
    weightLogsSkippedDuplicate: 0,
    customFoodsAdded: 0,
    customFoodsSkippedDuplicate: 0,
    customRecipesAdded: 0,
    customRecipesSkippedDuplicate: 0,
    mealPlanImported: false,
  };

  if (!existing) {
    for (const d of Object.values(incoming.diaries)) {
      stats.diaryDaysAdded += 1;
      for (const m of d.meals) {
        stats.diaryItemsAdded += m.items.length;
      }
    }
    for (const h of Object.values(incoming.hydrationLogs)) {
      stats.hydrationEntriesAdded += h.entries.length;
    }
    stats.weightLogsAdded = incoming.weightLogs.length;
    stats.customFoodsAdded = incoming.customFoods.length;
    stats.customRecipesAdded = incoming.customRecipes.length;
    stats.mealPlanImported = Boolean(incoming.mealPlan);

    return {
      merged: {
        ...incoming,
        weightLogs: sortWeightLogs(incoming.weightLogs),
      },
      stats,
    };
  }

  // 1. Diaries merge with item-level deduplication
  const mergedDiaries: Record<string, DailyDiary> = { ...existing.diaries };
  for (const [dateKey, inDiary] of Object.entries(incoming.diaries)) {
    const exDiary = mergedDiaries[dateKey];
    if (!exDiary) {
      mergedDiaries[dateKey] = inDiary;
      stats.diaryDaysAdded += 1;
      for (const m of inDiary.meals) {
        stats.diaryItemsAdded += m.items.length;
      }
      continue;
    }

    const mealsByType = new Map(exDiary.meals.map((m) => [m.mealType, { ...m, items: [...m.items], actualItems: [...m.items] }]));
    for (const inMeal of inDiary.meals) {
      const targetMeal = mealsByType.get(inMeal.mealType);
      if (!targetMeal) {
        mealsByType.set(inMeal.mealType, {
          ...inMeal,
          items: [...inMeal.items],
          actualItems: [...inMeal.items],
        });
        stats.diaryItemsAdded += inMeal.items.length;
        continue;
      }
      const existingIds = new Set(targetMeal.items.map((it) => it.id));
      const existingFps = new Set(targetMeal.items.map(mealItemFingerprint));
      for (const inItem of inMeal.items) {
        const fp = mealItemFingerprint(inItem);
        if (existingIds.has(inItem.id) || existingFps.has(fp)) {
          stats.diaryItemsSkippedDuplicate += 1;
          continue;
        }
        targetMeal.items.push(inItem);
        targetMeal.actualItems.push(inItem);
        existingIds.add(inItem.id);
        existingFps.add(fp);
        stats.diaryItemsAdded += 1;
      }
    }

    mergedDiaries[dateKey] = {
      ...exDiary,
      meals: Array.from(mealsByType.values()),
      updatedAt: new Date().toISOString(),
    };
  }

  // 2. Hydration merge with entry-level deduplication
  const mergedHydration: Record<string, DailyHydrationLog> = { ...existing.hydrationLogs };
  for (const [dateKey, inLog] of Object.entries(incoming.hydrationLogs)) {
    const exLog = mergedHydration[dateKey];
    if (!exLog) {
      mergedHydration[dateKey] = inLog;
      stats.hydrationEntriesAdded += inLog.entries.length;
      continue;
    }
    const existingIds = new Set(exLog.entries.map((e) => e.id));
    const existingFps = new Set(exLog.entries.map(hydrationFingerprint));
    const combinedEntries = [...exLog.entries];
    for (const inEntry of inLog.entries) {
      const fp = hydrationFingerprint(inEntry);
      if (existingIds.has(inEntry.id) || existingFps.has(fp)) {
        stats.hydrationEntriesSkippedDuplicate += 1;
        continue;
      }
      combinedEntries.push(inEntry);
      existingIds.add(inEntry.id);
      existingFps.add(fp);
      stats.hydrationEntriesAdded += 1;
    }
    mergedHydration[dateKey] = {
      ...exLog,
      entries: combinedEntries,
      updatedAt: new Date().toISOString(),
    };
  }

  const sanitized = sanitizeHydrationLinks(mergedDiaries, mergedHydration);

  // 3. Weight logs deduplication
  const weightIds = new Set(existing.weightLogs.map((w) => w.id));
  const weightFps = new Set(existing.weightLogs.map(weightLogFingerprint));
  const combinedWeights = [...existing.weightLogs];
  for (const w of incoming.weightLogs) {
    const fp = weightLogFingerprint(w);
    if (weightIds.has(w.id) || weightFps.has(fp)) {
      stats.weightLogsSkippedDuplicate += 1;
      continue;
    }
    combinedWeights.push(w);
    weightIds.add(w.id);
    weightFps.add(fp);
    stats.weightLogsAdded += 1;
  }

  // 4. Custom foods & recipes deduplication
  const existingFoodIds = new Set(existing.customFoods.map((f) => f.id));
  const combinedFoods = [...existing.customFoods];
  for (const f of incoming.customFoods) {
    if (existingFoodIds.has(f.id)) {
      stats.customFoodsSkippedDuplicate += 1;
      continue;
    }
    combinedFoods.push(f);
    existingFoodIds.add(f.id);
    stats.customFoodsAdded += 1;
  }

  const existingRecipeIds = new Set(existing.customRecipes.map((r) => r.id));
  const combinedRecipes = [...existing.customRecipes];
  for (const r of incoming.customRecipes) {
    if (existingRecipeIds.has(r.id)) {
      stats.customRecipesSkippedDuplicate += 1;
      continue;
    }
    combinedRecipes.push(r);
    existingRecipeIds.add(r.id);
    stats.customRecipesAdded += 1;
  }

  // 5. Preferences union
  const mergedPreferences: UserFoodPreferences = {
    dietaryPreferences: Array.from(
      new Set([...existing.preferences.dietaryPreferences, ...incoming.preferences.dietaryPreferences])
    ),
    excludedFoodIds: Array.from(
      new Set([...existing.preferences.excludedFoodIds, ...incoming.preferences.excludedFoodIds])
    ),
    favoriteFoodIds: Array.from(
      new Set([...existing.preferences.favoriteFoodIds, ...incoming.preferences.favoriteFoodIds])
    ),
    recentFoodIds: Array.from(
      new Set([...existing.preferences.recentFoodIds, ...incoming.preferences.recentFoodIds])
    ).slice(0, 30),
    hiddenLynaProductIds: Array.from(
      new Set([
        ...(existing.preferences.hiddenLynaProductIds ?? []),
        ...(incoming.preferences.hiddenLynaProductIds ?? []),
      ])
    ),
    hideLynaSuggestions:
      existing.preferences.hideLynaSuggestions || incoming.preferences.hideLynaSuggestions,
  };

  // 6. Meal plan
  let mergedMealPlan = existing.mealPlan;
  if (incoming.mealPlan && (!existing.mealPlan || options.overwriteMealPlan)) {
    mergedMealPlan = reconcileMealPlanWithDiaries(incoming.mealPlan, sanitized.diaries);
    stats.mealPlanImported = true;
  }

  const mergedProfile: UserProfile = options.overwriteProfile
    ? sanitizeProfileSexCondition({
        ...incoming.profile,
        id: existing.profile.id,
        name: existing.profile.name,
        updatedAt: new Date().toISOString(),
      })
    : existing.profile;

  return {
    merged: {
      profile: mergedProfile,
      diaries: sanitized.diaries,
      customFoods: combinedFoods,
      customRecipes: combinedRecipes,
      preferences: mergedPreferences,
      appSettings: options.overwriteProfile ? incoming.appSettings : existing.appSettings,
      hydrationLogs: sanitized.hydrationLogs,
      hydrationSettings: options.overwriteProfile
        ? incoming.hydrationSettings
        : existing.hydrationSettings,
      mealPlan: mergedMealPlan,
      weightLogs: sortWeightLogs(combinedWeights),
    },
    stats,
  };
}

export function buildJsonBackupFilename(prefix = 'lyna-nutrition-backup'): string {
  return `${prefix}-${getTodayDateString('Asia/Ho_Chi_Minh')}.json`;
}
