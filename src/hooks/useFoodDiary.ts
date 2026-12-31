import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FOOD_DATABASE_V2, resolveCanonicalFoodId } from '../data/foodsV2';
import {
  getTodayDateString,
  isFutureDateString,
  shiftDateString,
} from '../lib/diary/dateUtils';
import {
  addMealItemToDiary,
  addPlannedItemToMeal,
  addSnackMealToDiary,
  attachHydrationLinkToMealItem,
  attachPlannedItemLinkToMealItem,
  canAddFoodToMeal,
  completeMealInDiary,
  confirmPlannedItemAsEaten,
  copyMealFromSourceDiary,
  createDailyDiary,
  createMealItemFromFood,
  duplicateMealItemInDiary,
  MEAL_TYPE_LABELS,
  removeMealItemFromDiary,
  removePlannedItemFromMeal,
  replaceMealItemInDiary,
  restoreMealInDiary,
  skipMealInDiary,
  summarizeDailyDiary,
  syncActiveTodayTargetSnapshot,
  syncMealsWithProfilePreserveItems,
  updateLynaMealItemServings,
  updateMealItemWeight,
} from '../lib/diary/diaryEngine';
import { getLynaProductById } from '../data/lynaProducts';
import { Vdd2025EssentialFattyAcidId } from '../lib/vdd2025/vdd2025Engine';
import { createWeightLogEntry, sortWeightLogs } from '../lib/diary/weightHistoryEngine';
import { WeightLogEntry } from '../types/weightLog';
import {
  calculateLynaMixingWaterMl,
  calculateLynaProductForServings,
  countCombinedDailyLynaServings,
  createMealItemFromLynaProduct,
  validateLynaServingLimit,
} from '../lib/lyna/lynaProductEngine';
import { LynaProduct } from '../types/lynaProduct';
import { generateDailyInsights } from '../lib/diary/insightsEngine';
import { generateFoodRecommendations } from '../lib/diary/recommendationEngine';
import {
  applyRedistributionToDiary,
  computeMealRedistribution,
} from '../lib/diary/redistributionEngine';
import {
  addHydrationEntryToLog,
  BEVERAGE_TYPE_MAP_V3,
  createEmptyHydrationLog,
  getCurrentLocalTimeHHMM,
  inferBeverageTypeFromFood,
  removeHydrationEntryFromLog,
  summarizeDailyHydration,
  updateHydrationEntryInLog,
} from '../lib/hydration/hydrationEngine';
import {
  buildRetrospectiveMicronutrientEstimates,
  summarizeDailyMicronutrients,
} from '../lib/micronutrients/micronutrientEngine';
import { buildDailyMicronutrientReferenceSnapshot } from '../lib/micronutrients/referenceResolver';
import {
  MICRONUTRIENT_DEFINITIONS,
  PRIMARY_MICRONUTRIENT_IDS,
} from '../data/micronutrientDefinitions';
import {
  addFoodToPlannedMeal as addFoodToMealPlanEngine,
  addLynaProductToPlannedMeal as addLynaProductToMealPlanEngine,
  applySwapPlannedItem,
  changePlanDayRedistributionMode as changePlanDayRedistEngine,
  generateSevenDayMealPlan,
  markPlannedItemLinkedToDiary,
  MealRegenerationFeedback,
  reconcileMealPlanWithDiaries,
  regenerateMealPlanDayWithFeedback as regenerateMealPlanDayWithFeedbackEngine,
  regenerateSinglePlannedMealWithFeedback as regenerateSinglePlannedMealWithFeedbackEngine,
  RemovedLockedItemNotice,
  RemovedRestoredItemNotice,
  resolveMealPlanMicronutrientReferenceSnapshot,
  removePlannedItemFromMealPlan,
  restorePlannedMealWithFeedback as restorePlannedMealWithFeedbackEngine,
  skipPlannedMeal as skipPlannedMealEngine,
  toggleLockPlannedItem as toggleLockPlannedItemEngine,
  updateLynaProductServingsInMealPlan as updateLynaServingsInMealPlanEngine,
} from '../lib/planner/mealPlannerEngine';
import { customRecipeToPlannerFood } from '../lib/planner/allergySafety';
import {
  ALL_ESSENTIAL_FATTY_ACID_IDS,
  AppSettingsV2,
  DEFAULT_APP_SETTINGS_V2,
  DEFAULT_FOOD_PREFERENCES,
  DEFAULT_HYDRATION_SETTINGS,
  ensureV2StorageMigration,
  exportAllDataJson,
  exportDiariesToCsv,
  exportHydrationToCsv,
  exportMicronutrientsToCsv,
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
  saveAppSettingsV2,
  saveCustomFoods,
  saveCustomRecipes,
  saveDiaries,
  saveFoodPreferences,
  saveHydrationLogs,
  saveHydrationSettings,
  saveMealPlan,
  saveWeightLogs,
  SCHEMA_VERSION,
  validateAndImportDataJson,
} from '../services/storageV2';
import { parseBackupJsonPure } from '../lib/migration/localToCloudMigration';
import { CustomerWorkspaceBundle } from '../types/customer';
import {
  CustomRecipe,
  DailyDiary,
  EntryMethod,
  MealTypeId,
  RedistributionMode,
  UserFoodPreferences,
} from '../types/diary';
import { Food } from '../types/food';
import {
  BeverageTypeId,
  DailyHydrationLog,
  HydrationGoalSettings,
} from '../types/hydration';
import { MealPlan, MealPlanRepetitionMode } from '../types/mealPlan';
import { MicronutrientId } from '../types/micronutrients';
import { NutritionPlanSummary } from '../types/nutrition';
import { UserProfile } from '../types/user';

function hasTodayPlanSnapshotChanged(a: DailyDiary, b: DailyDiary): boolean {
  const sA = a.nutritionTargetSnapshot;
  const sB = b.nutritionTargetSnapshot;
  if (
    sA.bmi !== sB.bmi ||
    sA.bmiEvaluationMode !== sB.bmiEvaluationMode ||
    sA.bmiClassificationLabel !== sB.bmiClassificationLabel ||
    sA.ree !== sB.ree ||
    sA.targetEnergy !== sB.targetEnergy ||
    sA.proteinTarget !== sB.proteinTarget ||
    sA.carbohydrateTarget !== sB.carbohydrateTarget ||
    sA.fatTarget !== sB.fatTarget ||
    sA.tdee !== sB.tdee ||
    sA.goalType !== sB.goalType
  ) {
    return true;
  }
  if (a.meals.length !== b.meals.length) return true;
  for (let i = 0; i < a.meals.length; i++) {
    const mA = a.meals[i];
    const mB = b.meals[i];
    if (
      mA.mealType !== mB.mealType ||
      mA.status !== mB.status ||
      Boolean(mA.archivedFromSchedule) !== Boolean(mB.archivedFromSchedule) ||
      mA.originalTarget.percentageOfDay !== mB.originalTarget.percentageOfDay ||
      mA.originalTarget.targetEnergyKcal !== mB.originalTarget.targetEnergyKcal ||
      mA.originalTarget.proteinTargetG !== mB.originalTarget.proteinTargetG ||
      mA.originalTarget.carbohydrateTargetG !== mB.originalTarget.carbohydrateTargetG ||
      mA.originalTarget.fatTargetG !== mB.originalTarget.fatTargetG
    ) {
      return true;
    }
  }
  return false;
}

export interface UseFoodDiaryOptions {
  storageMode?: 'local' | 'cloud';
  initialBundle?: CustomerWorkspaceBundle;
}

export function useFoodDiary(
  profile: UserProfile,
  plan: NutritionPlanSummary,
  isProfileBlocked = false,
  onProfileImported?: (importedProfile: UserProfile) => void,
  options?: UseFoodDiaryOptions
) {
  const isCloudMode = options?.storageMode === 'cloud';
  const initialBundle = options?.initialBundle;

  useEffect(() => {
    if (isCloudMode) return;
    ensureV2StorageMigration();
  }, [isCloudMode]);

  const persistDiaries = useCallback(
    (next: Record<string, DailyDiary>): { ok: boolean; error?: string } =>
      isCloudMode ? { ok: true } : saveDiaries(next),
    [isCloudMode]
  );
  const persistMealPlan = useCallback(
    (next: MealPlan | null): { ok: boolean; error?: string } =>
      isCloudMode ? { ok: true } : saveMealPlan(next),
    [isCloudMode]
  );
  const persistHydrationLogs = useCallback(
    (next: Record<string, DailyHydrationLog>): { ok: boolean; error?: string } =>
      isCloudMode ? { ok: true } : saveHydrationLogs(next),
    [isCloudMode]
  );

  const [appSettings, setAppSettings] = useState<AppSettingsV2>(() =>
    isCloudMode ? (initialBundle?.appSettings ?? { ...DEFAULT_APP_SETTINGS_V2 }) : loadAppSettingsV2()
  );
  const todayStr = getTodayDateString(appSettings.timezone);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [diaries, setDiaries] = useState<Record<string, DailyDiary>>(() =>
    isCloudMode ? (initialBundle?.diaries ?? {}) : loadDiaries()
  );
  const [customFoods, setCustomFoods] = useState<Food[]>(() =>
    isCloudMode ? (initialBundle?.customFoods ?? []) : loadCustomFoods()
  );
  const [customRecipes, setCustomRecipes] = useState<CustomRecipe[]>(() =>
    isCloudMode ? (initialBundle?.customRecipes ?? []) : loadCustomRecipes()
  );
  const [preferences, setPreferences] = useState<UserFoodPreferences>(() =>
    isCloudMode
      ? (initialBundle?.preferences ?? { ...DEFAULT_FOOD_PREFERENCES })
      : loadFoodPreferences()
  );
  const [hydrationLogs, setHydrationLogs] = useState<Record<string, DailyHydrationLog>>(() =>
    isCloudMode ? (initialBundle?.hydrationLogs ?? {}) : loadHydrationLogs()
  );
  const [hydrationSettings, setHydrationSettings] = useState<HydrationGoalSettings>(() =>
    isCloudMode
      ? (initialBundle?.hydrationSettings ?? { ...DEFAULT_HYDRATION_SETTINGS })
      : loadHydrationSettings()
  );
  const [weightLogs, setWeightLogs] = useState<WeightLogEntry[]>(() =>
    isCloudMode ? (initialBundle?.weightLogs ?? []) : loadWeightLogs(loadAppSettingsV2().timezone)
  );
  const [mealPlan, setMealPlan] = useState<MealPlan | null>(() =>
    isCloudMode
      ? reconcileMealPlanWithDiaries(initialBundle?.mealPlan ?? null, initialBundle?.diaries ?? {})
      : reconcileMealPlanWithDiaries(loadMealPlan(), loadDiaries())
  );
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  // Live refs so rapid back-to-back mutations (e.g., logging 2 identical glasses of milk
  // or confirming planned items rapidly) always validate against latest state without stale-closure races.
  const diariesRef = useRef<Record<string, DailyDiary>>(diaries);
  diariesRef.current = diaries;
  const hydrationLogsRef = useRef<Record<string, DailyHydrationLog>>(hydrationLogs);
  hydrationLogsRef.current = hydrationLogs;
  const mealPlanRef = useRef<MealPlan | null>(mealPlan);
  mealPlanRef.current = mealPlan;
  const hydrationLinkSeqRef = useRef<number>(0);

  useEffect(() => {
    const res = persistDiaries(diaries);
    if (!res.ok && res.error) setStorageWarning(res.error);
    // Keep v0.4 MealPlan diary links synchronized whenever diary entries are edited or deleted
    setMealPlan((prev) => {
      if (!prev) return prev;
      const reconciled = reconcileMealPlanWithDiaries(prev, diaries);
      return reconciled ?? prev;
    });
  }, [diaries, persistDiaries]);

  useEffect(() => {
    const res = persistMealPlan(mealPlan);
    if (!res.ok && res.error) setStorageWarning(res.error);
  }, [mealPlan, persistMealPlan]);

  useEffect(() => {
    persistHydrationLogs(hydrationLogs);
  }, [hydrationLogs, persistHydrationLogs]);

  useEffect(() => {
    if (isCloudMode) return;
    saveWeightLogs(weightLogs, appSettings.timezone);
  }, [isCloudMode, weightLogs, appSettings.timezone]);

  useEffect(() => {
    if (isCloudMode) return;
    saveHydrationSettings(hydrationSettings);
  }, [isCloudMode, hydrationSettings]);

  useEffect(() => {
    if (isCloudMode) return;
    saveCustomFoods(customFoods);
  }, [isCloudMode, customFoods]);

  useEffect(() => {
    if (isCloudMode) return;
    saveCustomRecipes(customRecipes);
  }, [isCloudMode, customRecipes]);

  useEffect(() => {
    if (isCloudMode) return;
    saveFoodPreferences(preferences);
  }, [isCloudMode, preferences]);

  useEffect(() => {
    if (isCloudMode) return;
    saveAppSettingsV2(appSettings);
  }, [isCloudMode, appSettings]);

  const allFoods = useMemo(() => [...customFoods, ...FOOD_DATABASE_V2], [customFoods]);

  const redistributionOpts = useCallback(
    (
      diary: DailyDiary,
      modeOverride?: RedistributionMode,
      customOverride?: Record<string, number> | null
    ) => ({
      foods: allFoods,
      mode: modeOverride ?? diary.redistributionMode ?? 'SMART_BALANCE',
      customPercentages:
        customOverride !== undefined ? customOverride : diary.customRedistributionPercentages,
      favoriteFoodIds: preferences.favoriteFoodIds,
      excludedFoodIds: preferences.excludedFoodIds,
      dietaryPreferences: preferences.dietaryPreferences,
    }),
    [allFoods, preferences]
  );

  const prevPlanSyncKeyRef = useRef<string>(
    JSON.stringify({
      macroOverride: profile.macroOverride ?? null,
      mealsPerDay: profile.mealsPerDay,
      preferredSnackMealTypes: profile.preferredSnackMealTypes ?? null,
      mealEnergyPercentages: profile.mealEnergyPercentages ?? null,
      goal: profile.goal,
      weightChangeRateKgPerWeek: profile.weightChangeRateKgPerWeek ?? null,
    })
  );

  // Persist today's updated macro/energy/meal-split snapshot to LocalStorage immediately
  // when user edits Macro sliders, meal percentages, goal, or weight-change pace,
  // even without logging another food. NEVER touches past days, completed days, or blocked profiles.
  useEffect(() => {
    if (isProfileBlocked) return;
    const currentSyncKey = JSON.stringify({
      macroOverride: profile.macroOverride ?? null,
      mealsPerDay: profile.mealsPerDay,
      preferredSnackMealTypes: profile.preferredSnackMealTypes ?? null,
      mealEnergyPercentages: profile.mealEnergyPercentages ?? null,
      goal: profile.goal,
      weightChangeRateKgPerWeek: profile.weightChangeRateKgPerWeek ?? null,
    });
    const planConfigJustChanged = currentSyncKey !== prevPlanSyncKeyRef.current;
    prevPlanSyncKeyRef.current = currentSyncKey;

    setDiaries((prev) => {
      const existingToday = prev[todayStr];
      if (!existingToday) {
        // If user explicitly changed macro ratio today even before logging any food,
        // save today's snapshot so closing/reloading or moving to next day preserves it.
        if (planConfigJustChanged && profile.macroOverride !== null) {
          const created = createDailyDiary(todayStr, profile, plan, appSettings.timezone);
          const redistributed = applyRedistributionToDiary(
            created,
            redistributionOpts(created)
          );
          return {
            ...prev,
            [todayStr]: redistributed,
          };
        }
        return prev;
      }
      if (existingToday.isComplete) {
        return prev;
      }
      const synced = syncMealsWithProfilePreserveItems(
        syncActiveTodayTargetSnapshot(existingToday, plan, todayStr),
        profile,
        todayStr
      );
      if (!hasTodayPlanSnapshotChanged(existingToday, synced)) {
        return prev;
      }
      const redistributed = applyRedistributionToDiary(synced, redistributionOpts(synced));
      return {
        ...prev,
        [todayStr]: redistributed,
      };
    });
  }, [isProfileBlocked, todayStr, plan, profile, appSettings.timezone, redistributionOpts]);

  const resolveDiaryForDate = useCallback(
    (dateStr: string): DailyDiary => {
      const existing = diaries[dateStr];
      if (existing) {
        // Past days and completed days stay strictly frozen to their own historical snapshot & meal structure
        if (dateStr !== todayStr || existing.isComplete || isProfileBlocked) {
          return applyRedistributionToDiary(existing, redistributionOpts(existing));
        }
        const synced = syncMealsWithProfilePreserveItems(
          syncActiveTodayTargetSnapshot(existing, plan, todayStr),
          profile,
          todayStr
        );
        return applyRedistributionToDiary(synced, redistributionOpts(synced));
      }

      const created = createDailyDiary(dateStr, profile, plan, appSettings.timezone);
      return applyRedistributionToDiary(created, redistributionOpts(created));
    },
    [diaries, todayStr, isProfileBlocked, plan, profile, appSettings.timezone, redistributionOpts]
  );

  const activeDiary = useMemo(
    () => resolveDiaryForDate(selectedDate),
    [resolveDiaryForDate, selectedDate]
  );

  const activeRedistribution = useMemo(
    () =>
      activeDiary.redistribution ??
      computeMealRedistribution(activeDiary, redistributionOpts(activeDiary)),
    [activeDiary, redistributionOpts]
  );

  const activeSummary = useMemo(() => summarizeDailyDiary(activeDiary), [activeDiary]);

  const todayDiary = useMemo(
    () => resolveDiaryForDate(todayStr),
    [resolveDiaryForDate, todayStr]
  );

  const todaySummary = useMemo(() => summarizeDailyDiary(todayDiary), [todayDiary]);

  const currentMicroRefSnapshot = useMemo(
    () => buildDailyMicronutrientReferenceSnapshot(profile),
    [profile]
  );

  const activeMicronutrientSummary = useMemo(
    () =>
      summarizeDailyMicronutrients(
        activeDiary,
        allFoods,
        selectedDate === todayStr ? currentMicroRefSnapshot : undefined
      ),
    [activeDiary, allFoods, selectedDate, todayStr, currentMicroRefSnapshot]
  );

  const todayMicronutrientSummary = useMemo(
    () => summarizeDailyMicronutrients(todayDiary, allFoods, currentMicroRefSnapshot),
    [todayDiary, allFoods, currentMicroRefSnapshot]
  );

  const activeHydrationLog = useMemo(
    () =>
      hydrationLogs[selectedDate] ??
      createEmptyHydrationLog(selectedDate, profile, hydrationSettings),
    [hydrationLogs, selectedDate, profile, hydrationSettings]
  );

  const activeHydrationSummary = useMemo(
    () =>
      summarizeDailyHydration(
        hydrationLogs[selectedDate] ?? null,
        activeDiary,
        profile,
        hydrationSettings,
        selectedDate === todayStr
      ),
    [hydrationLogs, selectedDate, activeDiary, profile, hydrationSettings, todayStr]
  );

  const todayHydrationSummary = useMemo(
    () =>
      summarizeDailyHydration(
        hydrationLogs[todayStr] ?? null,
        todayDiary,
        profile,
        hydrationSettings,
        true
      ),
    [hydrationLogs, todayStr, todayDiary, profile, hydrationSettings]
  );

  const activeInsights = useMemo(
    () => generateDailyInsights(activeDiary, activeSummary),
    [activeDiary, activeSummary]
  );

  const todayRecommendations = useMemo(() => {
    const remainingMealsCount = Math.max(
      1,
      todayDiary.meals.filter(
        (m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS'
      ).length
    );
    return generateFoodRecommendations({
      foods: allFoods,
      targetKcal: todayDiary.nutritionTargetSnapshot.targetEnergy,
      targetProteinG: todayDiary.nutritionTargetSnapshot.proteinTarget,
      targetCarbG: todayDiary.nutritionTargetSnapshot.carbohydrateTarget,
      targetFatG: todayDiary.nutritionTargetSnapshot.fatTarget,
      consumedKcal: todaySummary.consumed.energyKcal,
      consumedProteinG: todaySummary.consumed.proteinG ?? 0,
      consumedCarbG: todaySummary.consumed.carbohydrateG ?? 0,
      consumedFatG: todaySummary.consumed.fatG ?? 0,
      remainingMealsCount,
      goal: todayDiary.nutritionTargetSnapshot.goalType,
      favoriteFoodIds: preferences.favoriteFoodIds,
      excludedFoodIds: preferences.excludedFoodIds,
      dietaryPreferences: preferences.dietaryPreferences,
      hasIncompleteMacros: todaySummary.hasIncompleteMacros,
      incompleteMacroKcal: todaySummary.incompleteMacroKcal,
    });
  }, [allFoods, todayDiary, todaySummary, preferences]);

  const activeRecommendations = useMemo(() => {
    const remainingMealsCount = Math.max(
      1,
      activeDiary.meals.filter(
        (m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS'
      ).length
    );
    return generateFoodRecommendations({
      foods: allFoods,
      targetKcal: activeDiary.nutritionTargetSnapshot.targetEnergy,
      targetProteinG: activeDiary.nutritionTargetSnapshot.proteinTarget,
      targetCarbG: activeDiary.nutritionTargetSnapshot.carbohydrateTarget,
      targetFatG: activeDiary.nutritionTargetSnapshot.fatTarget,
      consumedKcal: activeSummary.consumed.energyKcal,
      consumedProteinG: activeSummary.consumed.proteinG ?? 0,
      consumedCarbG: activeSummary.consumed.carbohydrateG ?? 0,
      consumedFatG: activeSummary.consumed.fatG ?? 0,
      remainingMealsCount,
      goal: activeDiary.nutritionTargetSnapshot.goalType,
      favoriteFoodIds: preferences.favoriteFoodIds,
      excludedFoodIds: preferences.excludedFoodIds,
      dietaryPreferences: preferences.dietaryPreferences,
      hasIncompleteMacros: activeSummary.hasIncompleteMacros,
      incompleteMacroKcal: activeSummary.incompleteMacroKcal,
    });
  }, [allFoods, activeDiary, activeSummary, preferences]);

  const isSelectedDateFuture = isFutureDateString(selectedDate, appSettings.timezone);

  const ensureDiaryForMutation = useCallback(
    (prev: Record<string, DailyDiary>, dateStr: string): DailyDiary => {
      if (prev[dateStr]) {
        // Keep historical / completed day snapshots & meal structure frozen!
        if (dateStr !== todayStr || prev[dateStr].isComplete || isProfileBlocked) {
          return prev[dateStr];
        }
        return syncMealsWithProfilePreserveItems(
          syncActiveTodayTargetSnapshot(prev[dateStr], plan, todayStr),
          profile,
          todayStr
        );
      }
      return createDailyDiary(dateStr, profile, plan, appSettings.timezone);
    },
    [profile, plan, todayStr, isProfileBlocked, appSettings.timezone]
  );

  const mutateSelectedDiary = useCallback(
    (
      dateStr: string,
      updater: (base: DailyDiary) => DailyDiary,
      modeOverride?: RedistributionMode,
      customOverride?: Record<string, number> | null
    ) => {
      setDiaries((prev) => {
        const base = ensureDiaryForMutation(prev, dateStr);
        const modified = updater(base);
        const redistributed = applyRedistributionToDiary(
          modified,
          redistributionOpts(modified, modeOverride, customOverride)
        );
        return { ...prev, [dateStr]: redistributed };
      });
    },
    [ensureDiaryForMutation, redistributionOpts]
  );

  const addFoodToMeal = useCallback(
    (params: {
      date?: string;
      mealType: MealTypeId;
      food: Food;
      weightG: number;
      quantity: number;
      portionId: string | null;
      portionLabel?: string;
      entryMethod: EntryMethod;
      allowRapidDuplicate?: boolean;
    }): { ok: boolean; error?: string } => {
      const targetDate = params.date ?? selectedDate;
      if (isFutureDateString(targetDate, appSettings.timezone)) {
        return { ok: false, error: 'Không thể nhập món ăn vào ngày tương lai.' };
      }

      const currentBase = ensureDiaryForMutation(diariesRef.current, targetDate);
      const eligibility = canAddFoodToMeal(currentBase, params.mealType);
      if (!eligibility.ok) {
        return { ok: false, error: eligibility.error };
      }

      const item = createMealItemFromFood({
        food: params.food,
        weightG: params.weightG,
        quantity: params.quantity,
        portionId: params.portionId,
        portionLabel: params.portionLabel,
        entryMethod: params.entryMethod,
      });

      mutateSelectedDiary(targetDate, (base) =>
        addMealItemToDiary(base, params.mealType, item, {
          allowRapidDuplicate: params.allowRapidDuplicate,
        })
      );

      setPreferences((prev) => {
        const canonicalId = resolveCanonicalFoodId(params.food.id);
        return {
          ...prev,
          recentFoodIds: [
            canonicalId,
            ...prev.recentFoodIds
              .map((id) => resolveCanonicalFoodId(id))
              .filter((id) => id !== canonicalId),
          ].slice(0, 15),
        };
      });

      return { ok: true };
    },
    [selectedDate, appSettings.timezone, ensureDiaryForMutation, mutateSelectedDiary]
  );

  const addLynaProductToDiaryMeal = useCallback(
    (params: {
      date?: string;
      mealType: MealTypeId;
      product: LynaProduct;
      servings: number;
      mixingWaterMl?: number | null;
      entryMethod?: EntryMethod;
      allowRapidDuplicate?: boolean;
    }): { ok: boolean; error?: string } => {
      const targetDate = params.date ?? selectedDate;
      if (isFutureDateString(targetDate, appSettings.timezone)) {
        return { ok: false, error: 'Không thể ghi sản phẩm cho ngày tương lai.' };
      }
      if (!Number.isFinite(params.servings) || params.servings <= 0) {
        return { ok: false, error: 'Khẩu phần sản phẩm phải lớn hơn 0.' };
      }

      const currentBase = ensureDiaryForMutation(diariesRef.current, targetDate);
      const eligibility = canAddFoodToMeal(currentBase, params.mealType);
      if (!eligibility.ok) {
        return { ok: false, error: eligibility.error };
      }

      // Enforce per-meal & unified daily cap (Diary + unlinked active MealPlan items)
      const mealPlanDay = mealPlanRef.current?.days.find((d) => d.date === targetDate) ?? null;
      const combinedUsage = countCombinedDailyLynaServings({
        date: targetDate,
        productId: params.product.id,
        diary: currentBase,
        mealPlanDay,
      });
      const limitCheck = validateLynaServingLimit({
        product: params.product,
        age: profile.age,
        requestedServings: params.servings,
        combinedUsedToday: combinedUsage.totalServings,
        combinedUsedInMeal: combinedUsage.byMealType[params.mealType] ?? 0,
        mealLabel: MEAL_TYPE_LABELS[params.mealType],
      });
      if (!limitCheck.ok) {
        return {
          ok: false,
          error: limitCheck.error ?? 'Vượt giới hạn khẩu phần sản phẩm Lyna trong ngày.',
        };
      }

      const confirmedMixingWaterMl =
        params.product.hydrationSpec?.isPowderMixDrink &&
        typeof params.mixingWaterMl === 'number' &&
        Number.isFinite(params.mixingWaterMl) &&
        params.mixingWaterMl > 0
          ? Math.round(params.mixingWaterMl)
          : null;

      const nowMs = Date.now();
      let linkId: string | null = null;
      if (confirmedMixingWaterMl !== null) {
        hydrationLinkSeqRef.current += 1;
        linkId = `hlink_lyna_${nowMs}_${hydrationLinkSeqRef.current}_${Math.random().toString(36).slice(2, 7)}`;
      }

      const item = createMealItemFromLynaProduct({
        product: params.product,
        servings: params.servings,
        entryMethod: params.entryMethod ?? 'recommendation',
        mixingWaterMl: confirmedMixingWaterMl,
        hydrationLinkId: linkId,
      });

      if (confirmedMixingWaterMl !== null && linkId) {
        const currentHydLog =
          hydrationLogsRef.current[targetDate] ??
          createEmptyHydrationLog(targetDate, profile, hydrationSettings);
        const hydCheck = addHydrationEntryToLog(currentHydLog, {
          volumeMl: confirmedMixingWaterMl,
          time: getCurrentLocalTimeHHMM(appSettings.timezone, new Date(nowMs)),
          beverageType: 'other_beverage',
          label: `Nước nguội pha ${params.product.shortName}`,
          notes: `Nước nguội dùng để pha ${item.portionLabelSnapshot ?? params.product.shortName} (tách riêng với lượng bột & không cộng trùng)`,
          linkedMealType: params.mealType,
          linkedMealItemId: item.id,
          hydrationLinkId: linkId,
          explicitMixingWaterMl: confirmedMixingWaterMl,
          allowRapidDuplicate: true,
          nowMs,
        });
        if (!hydCheck.ok || !hydCheck.entry) {
          return { ok: false, error: hydCheck.error ?? 'Không thể ghi lượng nước pha đã xác nhận.' };
        }
        const committedHyd = hydCheck.entry;
        hydrationLogsRef.current = { ...hydrationLogsRef.current, [targetDate]: hydCheck.log };
        persistHydrationLogs(hydrationLogsRef.current);
        setHydrationLogs((prev) => {
          const baseLog =
            prev[targetDate] ?? createEmptyHydrationLog(targetDate, profile, hydrationSettings);
          if (baseLog.entries.some((e) => e.id === committedHyd.id)) return prev;
          return {
            ...prev,
            [targetDate]: {
              ...baseLog,
              entries: [...baseLog.entries, committedHyd],
              updatedAt: committedHyd.updatedAt,
            },
          };
        });
      }

      mutateSelectedDiary(targetDate, (base) =>
        addMealItemToDiary(base, params.mealType, item, {
          allowRapidDuplicate: params.allowRapidDuplicate,
        })
      );

      return { ok: true };
    },
    [
      selectedDate,
      appSettings.timezone,
      ensureDiaryForMutation,
      mutateSelectedDiary,
      profile,
      hydrationSettings,
    ]
  );

  const updateLynaDiaryItemServings = useCallback(
    (
      mealType: MealTypeId,
      itemId: string,
      newServings: number
    ): { ok: boolean; error?: string } => {
      if (!Number.isFinite(newServings) || newServings <= 0) {
        return { ok: false, error: 'Khẩu phần sản phẩm phải lớn hơn 0.' };
      }
      const curDiary = diariesRef.current[selectedDate] ?? activeDiary;
      const meal = curDiary.meals.find((m) => m.mealType === mealType);
      const targetItem = meal?.items.find((it) => it.id === itemId);
      if (!targetItem?.lynaProductSnapshot) {
        return { ok: false, error: 'Không tìm thấy sản phẩm Lyna cần chỉnh khẩu phần.' };
      }
      const prod = getLynaProductById(targetItem.foodId);
      if (prod) {
        const mealPlanDay = mealPlanRef.current?.days.find((d) => d.date === selectedDate) ?? null;
        const combinedUsage = countCombinedDailyLynaServings({
          date: selectedDate,
          productId: prod.id,
          diary: curDiary,
          mealPlanDay,
        });
        const limitCheck = validateLynaServingLimit({
          product: prod,
          age: profile.age,
          requestedServings: newServings,
          combinedUsedToday: combinedUsage.totalServings,
          existingItemContributionInCombined: targetItem.lynaProductSnapshot.servings,
          combinedUsedInMeal: combinedUsage.byMealType[mealType] ?? 0,
          existingItemContributionInMeal: targetItem.lynaProductSnapshot.servings,
          mealLabel: MEAL_TYPE_LABELS[mealType],
        });
        if (!limitCheck.ok) {
          return {
            ok: false,
            error: limitCheck.error ?? 'Vượt giới hạn khẩu phần sản phẩm Lyna.',
          };
        }
      }
      mutateSelectedDiary(selectedDate, (base) =>
        updateLynaMealItemServings(base, mealType, itemId, newServings)
      );

      // Sync linked hydration entry volume + estimated water (1 muỗng = 100 mL) when Ultra Colostrum servings change
      if (targetItem.hydrationLinkId && prod) {
        const syncedWaterMl = calculateLynaMixingWaterMl(prod, newServings);
        if (syncedWaterMl !== null) {
          const linkId = targetItem.hydrationLinkId;
          const updatedItemLabel = calculateLynaProductForServings(prod, newServings).servingDisplayLabel;
          const syncedNotes = `Nước nguội dùng để pha ${updatedItemLabel} (tách riêng với lượng bột & không cộng trùng)`;
          const curHyd = hydrationLogsRef.current[selectedDate];
          if (curHyd) {
            const targetEntry = curHyd.entries.find((e) => e.hydrationLinkId === linkId);
            if (targetEntry) {
              const res = updateHydrationEntryInLog(curHyd, targetEntry.id, {
                volumeMl: syncedWaterMl,
                explicitMixingWaterMl: syncedWaterMl,
                notes: syncedNotes,
              });
              if (res.ok) {
                const nextHydLogs = { ...hydrationLogsRef.current, [selectedDate]: res.log };
                hydrationLogsRef.current = nextHydLogs;
                persistHydrationLogs(nextHydLogs);
              }
            }
          }
          setHydrationLogs((prev) => {
            const log = prev[selectedDate];
            if (!log) return prev;
            const targetEntry = log.entries.find((e) => e.hydrationLinkId === linkId);
            if (!targetEntry) return prev;
            const res = updateHydrationEntryInLog(log, targetEntry.id, {
              volumeMl: syncedWaterMl,
              explicitMixingWaterMl: syncedWaterMl,
              notes: syncedNotes,
            });
            return res.ok ? { ...prev, [selectedDate]: res.log } : prev;
          });
        }
      }
      return { ok: true };
    },
    [selectedDate, activeDiary, profile.age, mutateSelectedDiary]
  );

  const updateItemWeight = useCallback(
    (mealType: MealTypeId, itemId: string, newWeightG: number, foodId: string) => {
      const food = allFoods.find((f) => f.id === foodId);
      let linkedHydrationId: string | null = null;
      const existingMeal = activeDiary.meals.find((m) => m.mealType === mealType);
      const existingItem = existingMeal?.items.find((it) => it.id === itemId);
      if (existingItem?.hydrationLinkId) {
        linkedHydrationId = existingItem.hydrationLinkId;
      }

      mutateSelectedDiary(selectedDate, (base) =>
        updateMealItemWeight(base, mealType, itemId, newWeightG, food?.nutrientsPer100g, food)
      );

      // Keep linked HydrationEntry volume synchronized if linked 1:1
      if (linkedHydrationId && food && food.densityGPerMl && food.densityGPerMl > 0) {
        const syncedVolumeMl = Math.round((newWeightG / food.densityGPerMl) * 10) / 10;
        setHydrationLogs((prev) => {
          const log = prev[selectedDate];
          if (!log) return prev;
          const targetEntry = log.entries.find((e) => e.hydrationLinkId === linkedHydrationId);
          if (!targetEntry) return prev;
          const res = updateHydrationEntryInLog(
            log,
            targetEntry.id,
            { volumeMl: syncedVolumeMl },
            food
          );
          return res.ok ? { ...prev, [selectedDate]: res.log } : prev;
        });
      }
    },
    [allFoods, activeDiary, selectedDate, mutateSelectedDiary]
  );

  const removeItem = useCallback(
    (mealType: MealTypeId, itemId: string) => {
      const existingMeal = activeDiary.meals.find((m) => m.mealType === mealType);
      const existingItem = existingMeal?.items.find((it) => it.id === itemId);
      const linkedHydrationId = existingItem?.hydrationLinkId ?? null;

      mutateSelectedDiary(selectedDate, (base) =>
        removeMealItemFromDiary(base, mealType, itemId)
      );

      if (linkedHydrationId) {
        const curHyd = hydrationLogsRef.current[selectedDate];
        if (curHyd) {
          const entry = curHyd.entries.find((e) => e.hydrationLinkId === linkedHydrationId);
          if (entry) {
            const nextHydLogs = {
              ...hydrationLogsRef.current,
              [selectedDate]: removeHydrationEntryFromLog(curHyd, entry.id),
            };
            hydrationLogsRef.current = nextHydLogs;
            persistHydrationLogs(nextHydLogs);
          }
        }
        setHydrationLogs((prev) => {
          const log = prev[selectedDate];
          if (!log) return prev;
          const entry = log.entries.find((e) => e.hydrationLinkId === linkedHydrationId);
          if (!entry) return prev;
          return { ...prev, [selectedDate]: removeHydrationEntryFromLog(log, entry.id) };
        });
      }
    },
    [activeDiary, selectedDate, mutateSelectedDiary]
  );

  const replaceMealItem = useCallback(
    (params: {
      mealType: MealTypeId;
      oldItemId: string;
      food: Food;
      weightG: number;
      entryMethod?: EntryMethod;
    }) => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) return;
      const newItem = createMealItemFromFood({
        food: params.food,
        weightG: params.weightG,
        quantity: params.weightG,
        portionId: null,
        entryMethod: params.entryMethod ?? 'recommendation',
      });
      mutateSelectedDiary(selectedDate, (base) =>
        replaceMealItemInDiary(base, params.mealType, params.oldItemId, newItem)
      );
    },
    [selectedDate, appSettings.timezone, mutateSelectedDiary]
  );

  const addHydrationEntry = useCallback(
    (params: {
      date?: string;
      volumeMl: number;
      time?: string;
      beverageType: BeverageTypeId;
      label?: string;
      notes?: string;
      alsoLogToMealType?: MealTypeId | null;
      linkedFoodId?: string | null;
      allowRapidDuplicate?: boolean;
    }): { ok: boolean; error?: string } => {
      const targetDate = params.date ?? selectedDate;
      if (isFutureDateString(targetDate, appSettings.timezone)) {
        return { ok: false, error: 'Không thể ghi đồ uống cho ngày tương lai.' };
      }

      const meta = BEVERAGE_TYPE_MAP_V3[params.beverageType];
      const resolvedFoodId = params.linkedFoodId ?? meta.defaultFoodId;
      const linkedFood = resolvedFoodId
        ? allFoods.find((f) => f.id === resolvedFoodId) ?? null
        : null;

      // Plain water NEVER creates an empty 0-kcal meal item!
      const shouldLinkToMeal =
        params.beverageType !== 'plain_water' &&
        Boolean(params.alsoLogToMealType) &&
        Boolean(linkedFood);

      // Validate meal eligibility BEFORE touching either hydrationLogs or diaries!
      if (shouldLinkToMeal && params.alsoLogToMealType) {
        const currentDiaryBase = ensureDiaryForMutation(diariesRef.current, targetDate);
        const mealCheck = canAddFoodToMeal(currentDiaryBase, params.alsoLogToMealType);
        if (!mealCheck.ok) {
          return { ok: false, error: mealCheck.error };
        }
      }

      const nowMs = Date.now();
      const time = params.time || getCurrentLocalTimeHHMM(appSettings.timezone, new Date(nowMs));
      hydrationLinkSeqRef.current += 1;
      const linkId = shouldLinkToMeal
        ? `hlink_${nowMs}_${hydrationLinkSeqRef.current}_${Math.random().toString(36).slice(2, 7)}`
        : null;

      let mealItem: ReturnType<typeof createMealItemFromFood> | null = null;
      if (shouldLinkToMeal && linkedFood && params.alsoLogToMealType) {
        const density = linkedFood.densityGPerMl ?? meta.densityGPerMl ?? 1;
        const weightG = Math.round(params.volumeMl * density * 10) / 10;
        mealItem = createMealItemFromFood({
          food: linkedFood,
          weightG,
          quantity: params.volumeMl,
          portionId: null,
          portionLabel: `${params.volumeMl} mL`,
          entryMethod: 'search',
          hydrationLinkId: linkId,
        });
      }

      // Validate hydration entry synchronously against latest ref BEFORE mutating either store (1:1 atomicity!)
      const currentHydLog =
        hydrationLogsRef.current[targetDate] ??
        createEmptyHydrationLog(targetDate, profile, hydrationSettings);
      const precheck = addHydrationEntryToLog(currentHydLog, {
        volumeMl: params.volumeMl,
        time,
        beverageType: params.beverageType,
        label: params.label,
        notes: params.notes,
        linkedFood,
        linkedMealType: shouldLinkToMeal ? params.alsoLogToMealType : null,
        linkedMealItemId: mealItem?.id ?? null,
        hydrationLinkId: linkId,
        allowRapidDuplicate: params.allowRapidDuplicate,
        nowMs,
      });

      if (!precheck.ok || !precheck.entry) {
        return { ok: false, error: precheck.error };
      }

      const committedEntry = precheck.entry;
      const nextHydLogs = { ...hydrationLogsRef.current, [targetDate]: precheck.log };
      hydrationLogsRef.current = nextHydLogs;
      setHydrationLogs((prev) => {
        const baseLog =
          prev[targetDate] ?? createEmptyHydrationLog(targetDate, profile, hydrationSettings);
        if (baseLog.entries.some((e) => e.id === committedEntry.id)) return prev;
        return {
          ...prev,
          [targetDate]: {
            ...baseLog,
            entries: [...baseLog.entries, committedEntry],
            updatedAt: committedEntry.updatedAt,
          },
        };
      });

      if (shouldLinkToMeal && mealItem && params.alsoLogToMealType) {
        const linkedItem = mealItem;
        const targetMealType = params.alsoLogToMealType;
        mutateSelectedDiary(targetDate, (base) =>
          // Hydration already passed duplicate validation above -> pass allowRapidDuplicate: true so 2 glasses link 1:1!
          addMealItemToDiary(base, targetMealType, linkedItem, { allowRapidDuplicate: true })
        );
      }

      return { ok: true };
    },
    [
      selectedDate,
      appSettings.timezone,
      allFoods,
      ensureDiaryForMutation,
      mutateSelectedDiary,
      profile,
      hydrationSettings,
    ]
  );

  const linkExistingMealItemToHydration = useCallback(
    (mealType: MealTypeId, itemId: string): { ok: boolean; error?: string } => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) {
        return { ok: false, error: 'Không thể liên kết ở ngày tương lai.' };
      }
      const meal = activeDiary.meals.find((m) => m.mealType === mealType);
      const item = meal?.items.find((it) => it.id === itemId);
      if (!item) return { ok: false, error: 'Không tìm thấy món ăn.' };
      if (item.hydrationLinkId) {
        return { ok: false, error: 'Đồ uống này đã được liên kết vào mục Nước uống.' };
      }

      const food = allFoods.find((f) => f.id === item.foodId) ?? null;
      const beverageType = (food ? inferBeverageTypeFromFood(food) : null) ?? 'other_beverage';
      const density =
        food?.densityGPerMl ?? BEVERAGE_TYPE_MAP_V3[beverageType].densityGPerMl ?? 1;
      const volumeMl = Math.max(1, Math.round(item.weightG / density));
      const nowMs = Date.now();
      const linkId = `hlink_${nowMs}_${Math.random().toString(36).slice(2, 7)}`;

      mutateSelectedDiary(selectedDate, (base) =>
        attachHydrationLinkToMealItem(base, mealType, itemId, linkId)
      );

      let resObj: { ok: boolean; error?: string } = { ok: true };
      setHydrationLogs((prev) => {
        const baseLog =
          prev[selectedDate] ?? createEmptyHydrationLog(selectedDate, profile, hydrationSettings);
        const added = addHydrationEntryToLog(baseLog, {
          volumeMl,
          time: getCurrentLocalTimeHHMM(appSettings.timezone, new Date(nowMs)),
          beverageType,
          label: item.foodNameSnapshot,
          linkedFood: food,
          linkedMealType: mealType,
          linkedMealItemId: item.id,
          hydrationLinkId: linkId,
          allowRapidDuplicate: true,
          nowMs,
        });
        resObj = { ok: added.ok, error: added.error };
        if (!added.ok) return prev;
        return { ...prev, [selectedDate]: added.log };
      });
      return resObj;
    },
    [
      selectedDate,
      appSettings.timezone,
      activeDiary,
      allFoods,
      mutateSelectedDiary,
      profile,
      hydrationSettings,
    ]
  );

  const updateHydrationEntry = useCallback(
    (
      entryId: string,
      patch: {
        volumeMl?: number;
        time?: string;
        beverageType?: BeverageTypeId;
        label?: string;
        notes?: string;
      }
    ): { ok: boolean; error?: string } => {
      const log = hydrationLogsRef.current[selectedDate] ?? hydrationLogs[selectedDate];
      if (!log) return { ok: false, error: 'Không tìm thấy bản ghi nước uống.' };
      const existing = log.entries.find((e) => e.id === entryId);
      if (!existing) return { ok: false, error: 'Không tìm thấy bản ghi nước uống.' };

      const linkedFood = existing.linkedFoodId
        ? allFoods.find((f) => f.id === existing.linkedFoodId) ?? null
        : null;

      const updated = updateHydrationEntryInLog(log, entryId, patch, linkedFood);
      if (!updated.ok) {
        return { ok: false, error: updated.error };
      }

      hydrationLogsRef.current = { ...hydrationLogsRef.current, [selectedDate]: updated.log };
      setHydrationLogs((prev) => {
        const cur = prev[selectedDate];
        if (!cur) return prev;
        const next = updateHydrationEntryInLog(cur, entryId, patch, linkedFood);
        return next.ok ? { ...prev, [selectedDate]: next.log } : prev;
      });

      // Keep linked MealItem weight synchronized if linked
      if (
        patch.volumeMl !== undefined &&
        existing.hydrationLinkId &&
        existing.linkedMealType &&
        existing.linkedMealItemId &&
        linkedFood
      ) {
        const density =
          linkedFood.densityGPerMl ??
          BEVERAGE_TYPE_MAP_V3[existing.beverageType].densityGPerMl ??
          1;
        const newWeightG = Math.max(1, Math.round(patch.volumeMl * density * 10) / 10);
        const mealType = existing.linkedMealType;
        const mealItemId = existing.linkedMealItemId;
        mutateSelectedDiary(selectedDate, (base) =>
          updateMealItemWeight(
            base,
            mealType,
            mealItemId,
            newWeightG,
            linkedFood.nutrientsPer100g,
            linkedFood
          )
        );
      }

      return { ok: true };
    },
    [hydrationLogs, selectedDate, allFoods, mutateSelectedDiary]
  );

  const removeHydrationEntry = useCallback(
    (entryId: string, alsoRemoveLinkedMealItem = true) => {
      const log = hydrationLogsRef.current[selectedDate] ?? hydrationLogs[selectedDate];
      const existing = log?.entries.find((e) => e.id === entryId);

      if (log) {
        hydrationLogsRef.current = {
          ...hydrationLogsRef.current,
          [selectedDate]: removeHydrationEntryFromLog(log, entryId),
        };
      }
      setHydrationLogs((prev) => {
        const cur = prev[selectedDate];
        if (!cur) return prev;
        return { ...prev, [selectedDate]: removeHydrationEntryFromLog(cur, entryId) };
      });

      if (existing?.hydrationLinkId && existing.linkedMealType && existing.linkedMealItemId) {
        if (alsoRemoveLinkedMealItem) {
          mutateSelectedDiary(selectedDate, (base) =>
            removeMealItemFromDiary(base, existing.linkedMealType!, existing.linkedMealItemId!)
          );
        } else {
          mutateSelectedDiary(selectedDate, (base) =>
            attachHydrationLinkToMealItem(
              base,
              existing.linkedMealType!,
              existing.linkedMealItemId!,
              null
            )
          );
        }
      }
    },
    [hydrationLogs, selectedDate, mutateSelectedDiary]
  );

  const applyRetrospectiveMicronutrientEstimate = useCallback(
    (dateStr: string) => {
      setDiaries((prev) => {
        const d = prev[dateStr];
        if (!d) return prev;
        const estimates = buildRetrospectiveMicronutrientEstimates(d, allFoods);
        if (Object.keys(estimates).length === 0) return prev;
        return {
          ...prev,
          [dateStr]: {
            ...d,
            retrospectiveMicronutrientEstimates: {
              ...(d.retrospectiveMicronutrientEstimates ?? {}),
              ...estimates,
            },
            updatedAt: new Date().toISOString(),
          },
        };
      });
    },
    [allFoods]
  );

  const duplicateItem = useCallback(
    (mealType: MealTypeId, itemId: string) => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) return;
      const curDiary = diariesRef.current[selectedDate] ?? activeDiary;
      const meal = curDiary.meals.find((m) => m.mealType === mealType);
      const source = meal?.items.find((it) => it.id === itemId);
      if (source?.lynaProductSnapshot) {
        const prod = getLynaProductById(source.foodId);
        if (prod) {
          const mealPlanDay = mealPlanRef.current?.days.find((d) => d.date === selectedDate) ?? null;
          const combinedUsage = countCombinedDailyLynaServings({
            date: selectedDate,
            productId: prod.id,
            diary: curDiary,
            mealPlanDay,
          });
          const limitCheck = validateLynaServingLimit({
            product: prod,
            age: profile.age,
            requestedServings: source.lynaProductSnapshot.servings,
            combinedUsedToday: combinedUsage.totalServings,
            combinedUsedInMeal: combinedUsage.byMealType[mealType] ?? 0,
            mealLabel: MEAL_TYPE_LABELS[mealType],
          });
          if (!limitCheck.ok) {
            return;
          }
        }
      }
      mutateSelectedDiary(selectedDate, (base) =>
        duplicateMealItemInDiary(base, mealType, itemId)
      );
    },
    [selectedDate, appSettings.timezone, activeDiary, profile.age, mutateSelectedDiary]
  );

  const skipMeal = useCallback(
    (
      mealType: MealTypeId,
      mode: RedistributionMode,
      skipReason?: string,
      customPercentages?: Record<string, number> | null
    ) => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) return;
      mutateSelectedDiary(
        selectedDate,
        (base) => skipMealInDiary(base, mealType, skipReason),
        mode,
        customPercentages !== undefined ? customPercentages : null
      );
    },
    [selectedDate, appSettings.timezone, mutateSelectedDiary]
  );

  const restoreMeal = useCallback(
    (mealType: MealTypeId) => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) return;
      mutateSelectedDiary(selectedDate, (base) => restoreMealInDiary(base, mealType));
    },
    [selectedDate, appSettings.timezone, mutateSelectedDiary]
  );

  const completeMeal = useCallback(
    (mealType: MealTypeId) => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) return;
      mutateSelectedDiary(selectedDate, (base) => completeMealInDiary(base, mealType));
    },
    [selectedDate, appSettings.timezone, mutateSelectedDiary]
  );

  const changeRedistributionMode = useCallback(
    (mode: RedistributionMode, customPercentages?: Record<string, number> | null) => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) return;
      mutateSelectedDiary(
        selectedDate,
        (base) => ({
          ...base,
          redistributionMode: mode,
          customRedistributionPercentages:
            customPercentages !== undefined
              ? customPercentages
              : base.customRedistributionPercentages,
        }),
        mode,
        customPercentages
      );
    },
    [selectedDate, appSettings.timezone, mutateSelectedDiary]
  );

  const addSnackMeal = useCallback(
    (snackType: MealTypeId) => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) return;
      mutateSelectedDiary(selectedDate, (base) => addSnackMealToDiary(base, snackType));
    },
    [selectedDate, appSettings.timezone, mutateSelectedDiary]
  );

  const applyRecommendationToPlan = useCallback(
    (params: { mealType: MealTypeId; foodId: string; weightG: number }) => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) return;
      const food = allFoods.find((f) => f.id === params.foodId);
      if (!food) return;
      const planned = createMealItemFromFood({
        food,
        weightG: params.weightG,
        quantity: params.weightG,
        portionId: null,
        entryMethod: 'recommendation',
      });
      mutateSelectedDiary(selectedDate, (base) =>
        addPlannedItemToMeal(base, params.mealType, planned)
      );
    },
    [allFoods, selectedDate, appSettings.timezone, mutateSelectedDiary]
  );

  const removePlannedItem = useCallback(
    (mealType: MealTypeId, itemId: string) => {
      mutateSelectedDiary(selectedDate, (base) =>
        removePlannedItemFromMeal(base, mealType, itemId)
      );
    },
    [selectedDate, mutateSelectedDiary]
  );

  const confirmPlannedItem = useCallback(
    (mealType: MealTypeId, itemId: string) => {
      mutateSelectedDiary(selectedDate, (base) =>
        confirmPlannedItemAsEaten(base, mealType, itemId)
      );
    },
    [selectedDate, mutateSelectedDiary]
  );

  const previewSkipMeal = useCallback(
    (
      mealType: MealTypeId,
      mode: RedistributionMode,
      customPercentages?: Record<string, number> | null
    ) => {
      const simulated = skipMealInDiary(activeDiary, mealType);
      return computeMealRedistribution(
        simulated,
        redistributionOpts(simulated, mode, customPercentages)
      );
    },
    [activeDiary, redistributionOpts]
  );

  const toggleDayComplete = useCallback(() => {
    setDiaries((prev) => {
      const base = ensureDiaryForMutation(prev, selectedDate);
      return {
        ...prev,
        [selectedDate]: {
          ...base,
          isComplete: !base.isComplete,
          updatedAt: new Date().toISOString(),
        },
      };
    });
  }, [selectedDate, ensureDiaryForMutation]);

  const copyMealFromPreviousDay = useCallback(
    (mealType: MealTypeId) => {
      if (isFutureDateString(selectedDate, appSettings.timezone)) return false;
      const prevDate = shiftDateString(selectedDate, -1);
      const sourceDiary = diaries[prevDate];
      if (!sourceDiary) return false;
      const sourceMeal = sourceDiary.meals.find((m) => m.mealType === mealType);
      if (!sourceMeal || sourceMeal.items.length === 0) return false;

      mutateSelectedDiary(selectedDate, (base) =>
        copyMealFromSourceDiary(base, sourceDiary, mealType)
      );
      return true;
    },
    [selectedDate, appSettings.timezone, diaries, mutateSelectedDiary]
  );

  const trackedMicronutrientIds = useMemo(
    () => normalizeTrackedMicronutrientIds(appSettings.trackedMicronutrientIds),
    [appSettings.trackedMicronutrientIds]
  );

  const trackedFattyAcidIds = useMemo(
    () => normalizeTrackedFattyAcidIds(appSettings.trackedFattyAcidIds),
    [appSettings.trackedFattyAcidIds]
  );

  const toggleTrackedMicronutrient = useCallback((id: MicronutrientId) => {
    setAppSettings((prev) => {
      const current = normalizeTrackedMicronutrientIds(prev.trackedMicronutrientIds);
      const exists = current.includes(id);
      const next = exists
        ? current.filter((x) => x !== id)
        : MICRONUTRIENT_DEFINITIONS.map((d) => d.id).filter(
            (x) => x === id || current.includes(x)
          );
      return { ...prev, trackedMicronutrientIds: next };
    });
  }, []);

  const setTrackedMicronutrientIds = useCallback((ids: MicronutrientId[]) => {
    setAppSettings((prev) => ({
      ...prev,
      trackedMicronutrientIds: normalizeTrackedMicronutrientIds(ids),
    }));
  }, []);

  const toggleTrackedFattyAcid = useCallback((id: Vdd2025EssentialFattyAcidId) => {
    setAppSettings((prev) => {
      const current = normalizeTrackedFattyAcidIds(prev.trackedFattyAcidIds);
      const exists = current.includes(id);
      const next = exists
        ? current.filter((x) => x !== id)
        : ALL_ESSENTIAL_FATTY_ACID_IDS.filter((x) => x === id || current.includes(x));
      return { ...prev, trackedFattyAcidIds: next };
    });
  }, []);

  const setTrackedFattyAcidIds = useCallback((ids: Vdd2025EssentialFattyAcidId[]) => {
    setAppSettings((prev) => ({
      ...prev,
      trackedFattyAcidIds: normalizeTrackedFattyAcidIds(ids),
    }));
  }, []);

  const resetTrackedMicronutrients = useCallback(() => {
    setAppSettings((prev) => ({
      ...prev,
      trackedMicronutrientIds: [...PRIMARY_MICRONUTRIENT_IDS],
      trackedFattyAcidIds: [...ALL_ESSENTIAL_FATTY_ACID_IDS],
    }));
  }, []);

  const toggleFavoriteFood = useCallback((foodId: string) => {
    const canonicalId = resolveCanonicalFoodId(foodId);
    setPreferences((prev) => {
      const normalized = prev.favoriteFoodIds.map((id) => resolveCanonicalFoodId(id));
      const exists = normalized.includes(canonicalId);
      return {
        ...prev,
        favoriteFoodIds: exists
          ? normalized.filter((id) => id !== canonicalId)
          : [canonicalId, ...normalized],
      };
    });
  }, []);

  const toggleDietaryPreference = useCallback((prefId: string) => {
    setPreferences((prev) => {
      const exists = prev.dietaryPreferences.includes(prefId);
      return {
        ...prev,
        dietaryPreferences: exists
          ? prev.dietaryPreferences.filter((p) => p !== prefId)
          : [...prev.dietaryPreferences, prefId],
      };
    });
  }, []);

  const toggleExcludedFood = useCallback((foodId: string) => {
    const canonicalId = resolveCanonicalFoodId(foodId);
    setPreferences((prev) => {
      const normalized = prev.excludedFoodIds.map((id) => resolveCanonicalFoodId(id));
      const exists = normalized.includes(canonicalId);
      return {
        ...prev,
        excludedFoodIds: exists
          ? normalized.filter((id) => id !== canonicalId)
          : [canonicalId, ...normalized],
      };
    });
  }, []);

  const toggleHideLynaProduct = useCallback((productId: string) => {
    setPreferences((prev) => {
      const current = prev.hiddenLynaProductIds ?? [];
      const exists = current.includes(productId);
      return {
        ...prev,
        hiddenLynaProductIds: exists
          ? current.filter((id) => id !== productId)
          : [...current, productId],
      };
    });
  }, []);

  const toggleHideLynaSuggestions = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      hideLynaSuggestions: !prev.hideLynaSuggestions,
    }));
  }, []);

  const resetHiddenLynaProducts = useCallback(() => {
    setPreferences((prev) => ({
      ...prev,
      hiddenLynaProductIds: [],
      hideLynaSuggestions: false,
    }));
  }, []);

  const addCustomFood = useCallback((food: Food) => {
    setCustomFoods((prev) => {
      const idx = prev.findIndex((f) => f.id === food.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = food;
        return next;
      }
      return [food, ...prev];
    });
  }, []);

  const saveRecipe = useCallback((recipe: CustomRecipe) => {
    setCustomRecipes((prev) => {
      const idx = prev.findIndex((r) => r.id === recipe.id);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = recipe;
        return next;
      }
      return [recipe, ...prev];
    });
  }, []);

  const deleteRecipe = useCallback((recipeId: string) => {
    setCustomRecipes((prev) => prev.filter((r) => r.id !== recipeId));
  }, []);

  const clearAllDiaries = useCallback(() => {
    setDiaries({});
    setHydrationLogs({});
  }, []);

  const addWeightLogEntry = useCallback(
    (params: {
      date: string;
      time?: string;
      weightKg: number;
      note?: string;
      syncedToProfile?: boolean;
      previousProfileWeightKg?: number;
    }) => {
      const created = createWeightLogEntry({
        ...params,
        todayStr,
        timezone: appSettings.timezone,
      });
      if (!created.ok || !created.entry) return created;
      setWeightLogs((prev) => sortWeightLogs([...prev, created.entry!]));
      return created;
    },
    [todayStr, appSettings.timezone]
  );

  const removeWeightLogEntry = useCallback((id: string) => {
    setWeightLogs((prev) => prev.filter((item) => item.id !== id));
  }, []);

  const exportJsonBackup = useCallback(() => {
    if (!isCloudMode) {
      return exportAllDataJson();
    }
    const payload: FullExportPayloadV2 = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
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
    return JSON.stringify(payload, null, 2);
  }, [
    isCloudMode,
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
  ]);
  const exportCsvBackup = useCallback(() => exportDiariesToCsv(diaries), [diaries]);
  const exportMicronutrientsCsv = useCallback(
    () =>
      exportMicronutrientsToCsv(diaries, allFoods, {
        referenceMode:
          appSettings.micronutrientReferenceStandard === 'nasem_v3'
            ? 'saved_snapshot'
            : 'vdd2025',
        profile,
        vddOptions: {
          ironBioavailability: appSettings.vddIronBioavailability ?? '10',
          zincAbsorption: appSettings.vddZincAbsorption ?? 'medium',
        },
      }),
    [
      diaries,
      allFoods,
      appSettings.micronutrientReferenceStandard,
      appSettings.vddIronBioavailability,
      appSettings.vddZincAbsorption,
      profile,
    ]
  );
  const exportHydrationCsv = useCallback(
    () => exportHydrationToCsv(hydrationLogs),
    [hydrationLogs]
  );

  // --- v0.4 Smart Meal Planner (7 / 14 / 30 days) Actions ---
  const createOrGenerateMealPlan = useCallback(
    (params: {
      startDate: string;
      durationDays?: 7 | 14 | 30;
      repetitionMode: MealPlanRepetitionMode;
      preserveLockedFromCurrent?: boolean;
    }): { ok: boolean; error?: string; removedLockedItems?: RemovedLockedItemNotice[] } => {
      const durationDays = params.durationDays ?? 7;
      const res = generateSevenDayMealPlan({
        profile,
        planSummary: plan,
        startDate: params.startDate,
        timezone: appSettings.timezone,
        durationDays,
        allFoods,
        customRecipes,
        preferences,
        repetitionMode: params.repetitionMode,
        existingPlan: params.preserveLockedFromCurrent ? mealPlanRef.current : null,
        micronutrientReferenceOptions: {
          standard: appSettings.micronutrientReferenceStandard ?? 'vdd2025',
          vddOptions: {
            ironBioavailability: appSettings.vddIronBioavailability ?? '10',
            zincAbsorption: appSettings.vddZincAbsorption ?? 'medium',
          },
        },
      });
      if (!res.ok || !res.mealPlan) {
        return { ok: false, error: res.error };
      }
      const reconciled = reconcileMealPlanWithDiaries(res.mealPlan, diariesRef.current);
      const saveRes = persistMealPlan(reconciled);
      if (!saveRes.ok) {
        if (saveRes.error) setStorageWarning(saveRes.error);
        return { ok: false, error: saveRes.error };
      }
      mealPlanRef.current = reconciled;
      setMealPlan(reconciled);
      return { ok: true, removedLockedItems: res.removedLockedItems ?? [] };
    },
    [
      profile,
      plan,
      appSettings.timezone,
      appSettings.micronutrientReferenceStandard,
      appSettings.vddIronBioavailability,
      appSettings.vddZincAbsorption,
      allFoods,
      customRecipes,
      preferences,
    ]
  );

  const regenerateAllMealPlanDays = useCallback((): {
    ok: boolean;
    error?: string;
    removedLockedItems?: RemovedLockedItemNotice[];
  } => {
    const cur = mealPlanRef.current;
    if (!cur) return { ok: false, error: 'Chưa có thực đơn.' };
    const safeDuration: 7 | 14 | 30 =
      cur.durationDays === 30 ? 30 : cur.durationDays === 14 ? 14 : 7;
    return createOrGenerateMealPlan({
      startDate: cur.startDate,
      durationDays: safeDuration,
      repetitionMode: cur.preferencesSnapshot.repetitionMode,
      preserveLockedFromCurrent: true,
    });
  }, [createOrGenerateMealPlan]);

  const regenerateSingleMealPlanDay = useCallback(
    (date: string): { ok: boolean; error?: string; removedLockedItems: RemovedLockedItemNotice[] } => {
      const prev = mealPlanRef.current;
      if (!prev) return { ok: false, error: 'Chưa có thực đơn.', removedLockedItems: [] };
      if (plan.energy.isBlockedBySafetyFloor) {
        return {
          ok: false,
          error:
            plan.energy.safetyAdjustmentReason ??
            'Mức năng lượng đã chọn thấp hơn ngưỡng an toàn nên hệ thống tạm chặn tạo lại ngày thực đơn.',
          removedLockedItems: [],
        };
      }
      const currentMicroRefSnap = resolveMealPlanMicronutrientReferenceSnapshot(profile, {
        standard: appSettings.micronutrientReferenceStandard ?? 'vdd2025',
        vddOptions: {
          ironBioavailability: appSettings.vddIronBioavailability ?? '10',
          zincAbsorption: appSettings.vddZincAbsorption ?? 'medium',
        },
      });
      const { mealPlan: next, removedLockedItems } = regenerateMealPlanDayWithFeedbackEngine({
        mealPlan: prev,
        date,
        allFoods,
        customRecipes,
        preferences,
        micronutrientReferenceSnapshot: currentMicroRefSnap,
      });
      const reconciled = reconcileMealPlanWithDiaries(next, diariesRef.current);
      if (reconciled) {
        persistMealPlan(reconciled);
        mealPlanRef.current = reconciled;
        setMealPlan(reconciled);
      }
      return { ok: true, removedLockedItems };
    },
    [
      plan.energy.isBlockedBySafetyFloor,
      plan.energy.safetyAdjustmentReason,
      profile,
      appSettings.micronutrientReferenceStandard,
      appSettings.vddIronBioavailability,
      appSettings.vddZincAbsorption,
      allFoods,
      customRecipes,
      preferences,
    ]
  );

  const regenerateSingleMealInMealPlan = useCallback(
    (date: string, mealType: MealTypeId): MealRegenerationFeedback | null => {
      const prev = mealPlanRef.current;
      if (!prev) return null;
      if (plan.energy.isBlockedBySafetyFloor) {
        return null;
      }
      const currentMicroRefSnap = resolveMealPlanMicronutrientReferenceSnapshot(profile, {
        standard: appSettings.micronutrientReferenceStandard ?? 'vdd2025',
        vddOptions: {
          ironBioavailability: appSettings.vddIronBioavailability ?? '10',
          zincAbsorption: appSettings.vddZincAbsorption ?? 'medium',
        },
      });
      const { mealPlan: next, feedback } = regenerateSinglePlannedMealWithFeedbackEngine({
        mealPlan: prev,
        date,
        mealType,
        allFoods,
        customRecipes,
        preferences,
        micronutrientReferenceSnapshot: currentMicroRefSnap,
      });
      const reconciled = reconcileMealPlanWithDiaries(next, diariesRef.current);
      if (reconciled) {
        persistMealPlan(reconciled);
        mealPlanRef.current = reconciled;
        setMealPlan(reconciled);
      }
      return feedback;
    },
    [
      plan.energy.isBlockedBySafetyFloor,
      profile,
      appSettings.micronutrientReferenceStandard,
      appSettings.vddIronBioavailability,
      appSettings.vddZincAbsorption,
      allFoods,
      customRecipes,
      preferences,
    ]
  );

  const swapMealPlanItem = useCallback(
    (params: {
      date: string;
      mealType: MealTypeId;
      stableItemId: string;
      newFoodId: string;
      newWeightG: number;
      forceUnlock?: boolean;
    }): { ok: boolean; error?: string } => {
      const cur = mealPlanRef.current;
      if (!cur) return { ok: false, error: 'Chưa có thực đơn.' };
      const recipe = params.newFoodId.startsWith('recipe_')
        ? customRecipes.find((r) => `recipe_${r.id}` === params.newFoodId) ?? null
        : null;
      const newFood = recipe
        ? customRecipeToPlannerFood(recipe)
        : allFoods.find((f) => f.id === params.newFoodId) ?? null;
      if (!newFood) {
        return { ok: false, error: 'Không tìm thấy món thay thế trong thư viện.' };
      }
      const res = applySwapPlannedItem({
        mealPlan: cur,
        date: params.date,
        mealType: params.mealType,
        stableItemId: params.stableItemId,
        newFood,
        newWeightG: params.newWeightG,
        recipe,
        forceUnlock: params.forceUnlock,
      });
      if (!res.ok) return { ok: false, error: res.error };
      mealPlanRef.current = res.mealPlan;
      setMealPlan(res.mealPlan);
      return { ok: true };
    },
    [allFoods, customRecipes]
  );

  const toggleLockMealPlanItem = useCallback(
    (date: string, mealType: MealTypeId, stableItemId: string) => {
      setMealPlan((prev) => {
        if (!prev) return prev;
        const next = toggleLockPlannedItemEngine(prev, date, mealType, stableItemId);
        mealPlanRef.current = next;
        return next;
      });
    },
    []
  );

  const addFoodToMealPlanMeal = useCallback(
    (params: {
      date: string;
      mealType: MealTypeId;
      food: Food;
      weightG: number;
      portionLabel?: string;
    }): { ok: boolean; error?: string } => {
      const cur = mealPlanRef.current;
      if (!cur) return { ok: false, error: 'Chưa có thực đơn.' };
      const res = addFoodToMealPlanEngine({
        mealPlan: cur,
        date: params.date,
        mealType: params.mealType,
        food: params.food,
        weightG: params.weightG,
        portionLabel: params.portionLabel,
      });
      if (!res.ok) return { ok: false, error: res.error };
      mealPlanRef.current = res.mealPlan;
      setMealPlan(res.mealPlan);
      return { ok: true };
    },
    []
  );

  const addLynaProductToMealPlanMeal = useCallback(
    (params: {
      date: string;
      mealType: MealTypeId;
      product: LynaProduct;
      servings: number;
    }): { ok: boolean; error?: string } => {
      const cur = mealPlanRef.current;
      if (!cur) return { ok: false, error: 'Chưa có thực đơn.' };
      const res = addLynaProductToMealPlanEngine({
        mealPlan: cur,
        date: params.date,
        mealType: params.mealType,
        product: params.product,
        servings: params.servings,
        profileAge: profile.age,
        diaryForDate: diariesRef.current[params.date] ?? null,
      });
      if (!res.ok) return { ok: false, error: res.error };
      mealPlanRef.current = res.mealPlan;
      setMealPlan(res.mealPlan);
      return { ok: true };
    },
    [profile.age]
  );

  const updateLynaMealPlanItemServings = useCallback(
    (params: {
      date: string;
      mealType: MealTypeId;
      stableItemId: string;
      newServings: number;
    }): { ok: boolean; error?: string } => {
      const cur = mealPlanRef.current;
      if (!cur) return { ok: false, error: 'Chưa có thực đơn.' };
      const res = updateLynaServingsInMealPlanEngine({
        mealPlan: cur,
        date: params.date,
        mealType: params.mealType,
        stableItemId: params.stableItemId,
        newServings: params.newServings,
        profileAge: profile.age,
        diaryForDate: diariesRef.current[params.date] ?? null,
      });
      if (!res.ok) return { ok: false, error: res.error };
      mealPlanRef.current = res.mealPlan;
      setMealPlan(res.mealPlan);
      return { ok: true };
    },
    [profile.age]
  );

  const removeItemFromMealPlan = useCallback(
    (params: {
      date: string;
      mealType: MealTypeId;
      stableItemId: string;
      forceUnlock?: boolean;
    }): { ok: boolean; error?: string } => {
      const cur = mealPlanRef.current;
      if (!cur) return { ok: false, error: 'Chưa có thực đơn.' };
      const res = removePlannedItemFromMealPlan({
        mealPlan: cur,
        ...params,
      });
      if (!res.ok) return { ok: false, error: res.error };
      mealPlanRef.current = res.mealPlan;
      setMealPlan(res.mealPlan);
      return { ok: true };
    },
    []
  );

  const skipMealInMealPlan = useCallback(
    (
      date: string,
      mealType: MealTypeId,
      mode?: RedistributionMode,
      customPercentages?: Record<string, number> | null
    ) => {
      setMealPlan((prev) => {
        if (!prev) return prev;
        const next = skipPlannedMealEngine({
          mealPlan: prev,
          date,
          mealType,
          mode,
          customPercentages,
        });
        mealPlanRef.current = next;
        return next;
      });
    },
    []
  );

  const restoreMealInMealPlan = useCallback(
    (
      date: string,
      mealType: MealTypeId
    ): {
      ok: boolean;
      error?: string;
      removedItems: RemovedRestoredItemNotice[];
      remainingCount: number;
    } => {
      const prev = mealPlanRef.current;
      if (!prev) {
        return { ok: false, error: 'Chưa có thực đơn.', removedItems: [], remainingCount: 0 };
      }
      const res = restorePlannedMealWithFeedbackEngine({
        mealPlan: prev,
        date,
        mealType,
        allFoods,
        customRecipes,
        preferences,
        profileAge: profile.age,
        diaryForDate: diariesRef.current[date] ?? null,
      });
      if (!res.ok) {
        return {
          ok: false,
          error: res.error,
          removedItems: [],
          remainingCount: 0,
        };
      }
      const reconciled = reconcileMealPlanWithDiaries(res.mealPlan, diariesRef.current);
      if (reconciled) {
        persistMealPlan(reconciled);
        mealPlanRef.current = reconciled;
        setMealPlan(reconciled);
      }
      return {
        ok: true,
        removedItems: res.removedItems,
        remainingCount: res.restoredMeal?.items.length ?? 0,
      };
    },
    [allFoods, customRecipes, preferences, profile.age]
  );

  const changeMealPlanDayRedistribution = useCallback(
    (
      date: string,
      mode: RedistributionMode,
      customPercentages?: Record<string, number> | null
    ) => {
      setMealPlan((prev) => {
        if (!prev) return prev;
        const next = changePlanDayRedistEngine(prev, date, mode, customPercentages);
        mealPlanRef.current = next;
        return next;
      });
    },
    []
  );

  const deleteMealPlan = useCallback(() => {
    mealPlanRef.current = null;
    setMealPlan(null);
    persistMealPlan(null);
  }, [persistMealPlan]);

  /**
   * Idempotently confirms a single planned item as eaten and logs (or links) it in DailyDiary.
   * - Rejects future dates and COMPLETED/SKIPPED meals cleanly.
   * - Never creates duplicate entries on rapid clicks, reloads, or retries.
   * - Persists to storage BEFORE marking the planned item as linked (partial-save safety).
   */
  const confirmMealPlanItemToDiary = useCallback(
    (params: {
      date: string;
      mealType: MealTypeId;
      stableItemId: string;
      actualWeightG: number;
      actualServings?: number;
      mixingWaterMl?: number | null;
      linkExistingMealItemId?: string | null;
    }): { ok: boolean; error?: string; diaryEntryId?: string } => {
      const curPlan = mealPlanRef.current;
      if (!curPlan) return { ok: false, error: 'Không tìm thấy thực đơn hiện tại.' };

      if (isFutureDateString(params.date, appSettings.timezone)) {
        return {
          ok: false,
          error:
            'Không thể xác nhận đã ăn cho ngày tương lai. Nhật ký chỉ ghi nhận bữa ăn của hôm nay hoặc ngày đã qua.',
        };
      }

      const day = curPlan.days.find((d) => d.date === params.date);
      const meal = day?.meals.find((m) => m.mealType === params.mealType);
      const plannedItem = meal?.items.find((it) => it.stableItemId === params.stableItemId);
      if (!day || !meal || !plannedItem) {
        return { ok: false, error: 'Không tìm thấy món cần xác nhận trong thực đơn.' };
      }

      const isLynaItem = Boolean(plannedItem.lynaProductSnapshot);
      if (isLynaItem) {
        const safeServ = params.actualServings ?? plannedItem.lynaProductSnapshot?.servings ?? 1;
        if (!Number.isFinite(safeServ) || safeServ <= 0) {
          return { ok: false, error: 'Khẩu phần thực tế phải lớn hơn 0.' };
        }
      } else if (!Number.isFinite(params.actualWeightG) || params.actualWeightG <= 0) {
        return { ok: false, error: 'Khối lượng thực tế phải lớn hơn 0 g.' };
      }

      const baseDiary = ensureDiaryForMutation(diariesRef.current, params.date);

      // 1. Idempotency check: if already logged in diary with this stableItemId or diaryEntryId, reuse it!
      const targetDiaryMeal = baseDiary.meals.find((m) => m.mealType === params.mealType);
      const alreadyLogged = targetDiaryMeal?.items.find(
        (it) =>
          it.plannedItemId === plannedItem.stableItemId ||
          (plannedItem.diaryEntryId && it.id === plannedItem.diaryEntryId)
      );
      if (alreadyLogged) {
        const syncedPlan = markPlannedItemLinkedToDiary({
          mealPlan: curPlan,
          date: params.date,
          mealType: params.mealType,
          stableItemId: plannedItem.stableItemId,
          diaryEntryId: alreadyLogged.id,
        });
        mealPlanRef.current = syncedPlan;
        setMealPlan(syncedPlan);
        return { ok: true, diaryEntryId: alreadyLogged.id };
      }

      // 2. Option A: User explicitly chose to link to an existing manual diary record
      if (params.linkExistingMealItemId) {
        const existingManual = targetDiaryMeal?.items.find(
          (it) => it.id === params.linkExistingMealItemId
        );
        if (!existingManual) {
          return { ok: false, error: 'Bản ghi nhật ký được chọn để liên kết không còn tồn tại.' };
        }
        const linkedDiary = applyRedistributionToDiary(
          attachPlannedItemLinkToMealItem(
            baseDiary,
            params.mealType,
            existingManual.id,
            plannedItem.stableItemId,
            curPlan.id
          ),
          redistributionOpts(baseDiary)
        );
        const nextDiaries = { ...diariesRef.current, [params.date]: linkedDiary };
        const persisted = persistDiaries(nextDiaries);
        if (!persisted.ok) {
          if (persisted.error) setStorageWarning(persisted.error);
          return { ok: false, error: persisted.error ?? 'Lỗi lưu nhật ký.' };
        }
        diariesRef.current = nextDiaries;
        setDiaries(nextDiaries);

        const nextPlan = markPlannedItemLinkedToDiary({
          mealPlan: curPlan,
          date: params.date,
          mealType: params.mealType,
          stableItemId: plannedItem.stableItemId,
          diaryEntryId: existingManual.id,
        });
        persistMealPlan(nextPlan);
        mealPlanRef.current = nextPlan;
        setMealPlan(nextPlan);
        return { ok: true, diaryEntryId: existingManual.id };
      }

      // 3. Option B: Create a fresh MealItem in DailyDiary using exact diary validation & snapshot model
      const eligibility = canAddFoodToMeal(baseDiary, params.mealType);
      if (!eligibility.ok) {
        return { ok: false, error: eligibility.error };
      }

      const lynaProduct = isLynaItem ? getLynaProductById(plannedItem.foodId) : null;
      if (isLynaItem && lynaProduct) {
        const actualServings =
          params.actualServings ??
          plannedItem.lynaProductSnapshot?.servings ??
          lynaProduct.defaultServings;
        const combinedUsage = countCombinedDailyLynaServings({
          date: params.date,
          productId: lynaProduct.id,
          diary: baseDiary,
          mealPlanDay: day,
        });
        const existingPlannedContribution =
          meal.status !== 'skipped' ? plannedItem.lynaProductSnapshot?.servings ?? 0 : 0;
        const limitCheck = validateLynaServingLimit({
          product: lynaProduct,
          age: profile.age,
          requestedServings: actualServings,
          combinedUsedToday: combinedUsage.totalServings,
          existingItemContributionInCombined: existingPlannedContribution,
          combinedUsedInMeal: combinedUsage.byMealType[params.mealType] ?? 0,
          existingItemContributionInMeal: existingPlannedContribution,
          mealLabel: meal.label,
        });
        if (!limitCheck.ok) {
          return {
            ok: false,
            error: limitCheck.error ?? 'Khẩu phần thực tế vượt giới hạn sản phẩm Lyna trong ngày.',
          };
        }
      }

      const confirmedMixingWaterMl =
        lynaProduct?.hydrationSpec?.isPowderMixDrink &&
        typeof params.mixingWaterMl === 'number' &&
        Number.isFinite(params.mixingWaterMl) &&
        params.mixingWaterMl > 0
          ? Math.round(params.mixingWaterMl)
          : null;

      const nowMs = Date.now();
      let lynaHydLinkId: string | null = null;
      if (confirmedMixingWaterMl !== null) {
        hydrationLinkSeqRef.current += 1;
        lynaHydLinkId = `hlink_lyna_${nowMs}_${hydrationLinkSeqRef.current}_${Math.random().toString(36).slice(2, 7)}`;
      }

      let newMealItem: ReturnType<typeof createMealItemFromFood>;
      if (isLynaItem && lynaProduct) {
        const actualServings =
          params.actualServings ?? plannedItem.lynaProductSnapshot?.servings ?? lynaProduct.defaultServings;
        newMealItem = createMealItemFromLynaProduct({
          product: lynaProduct,
          servings: actualServings,
          entryMethod: 'planned_confirmed',
          mixingWaterMl: confirmedMixingWaterMl,
          hydrationLinkId: lynaHydLinkId,
          plannedItemId: plannedItem.stableItemId,
          mealPlanId: curPlan.id,
        });
      } else {
        const catalogFood = allFoods.find((f) => f.id === plannedItem.foodId);
        const recipe = plannedItem.recipeId
          ? customRecipes.find((r) => r.id === plannedItem.recipeId) ?? null
          : null;
        const foodForLog: Food =
          catalogFood ??
          (recipe ? customRecipeToPlannerFood(recipe) : {
            id: plannedItem.foodSnapshot.id,
            name: plannedItem.foodSnapshot.name,
            aliases: [],
            category: plannedItem.foodSnapshot.category,
            preparationState: plannedItem.foodSnapshot.preparationState,
            nutrientsPer100g: plannedItem.foodSnapshot.nutrientsPer100g,
            portions: [],
            source: plannedItem.foodSnapshot.source,
            dataVersion: plannedItem.foodSnapshot.dataVersion,
            verificationStatus: plannedItem.foodSnapshot.verificationStatus,
            isCustom: plannedItem.foodSnapshot.kind === 'custom_recipe',
            incompleteMacros: plannedItem.incompleteMacros,
          });

        const isServingOnly = plannedItem.portion.portionId === 'vdd-serving-1';
        const servingQty = Math.max(0.5, Math.round((params.actualWeightG / 100) * 10) / 10);
        newMealItem = createMealItemFromFood({
          food: foodForLog,
          weightG: params.actualWeightG,
          quantity: isServingOnly ? servingQty : params.actualWeightG,
          portionId: isServingOnly ? 'vdd-serving-1' : null,
          portionLabel: isServingOnly
            ? `${servingQty} suất (VDD)`
            : Math.abs(params.actualWeightG - plannedItem.portion.weightG) < 0.5
            ? plannedItem.portion.portionLabel ?? undefined
            : `${Math.round(params.actualWeightG * 10) / 10} g`,
          entryMethod: 'planned_confirmed',
          plannedItemId: plannedItem.stableItemId,
          mealPlanId: curPlan.id,
        });
      }

      // If Ultra Colostrum with user-confirmed mixing water, validate hydration BEFORE saving diary
      let pendingHydLog: DailyHydrationLog | null = null;
      if (confirmedMixingWaterMl !== null && lynaHydLinkId && lynaProduct) {
        const currentHydLog =
          hydrationLogsRef.current[params.date] ??
          createEmptyHydrationLog(params.date, profile, hydrationSettings);
        const hydRes = addHydrationEntryToLog(currentHydLog, {
          volumeMl: confirmedMixingWaterMl,
          time: getCurrentLocalTimeHHMM(appSettings.timezone, new Date(nowMs)),
          beverageType: 'other_beverage',
          label: `Nước nguội pha ${lynaProduct.shortName}`,
          notes: `Nước nguội dùng để pha ${newMealItem.portionLabelSnapshot ?? lynaProduct.shortName} (xác nhận từ Thực đơn, không cộng trùng)`,
          linkedMealType: params.mealType,
          linkedMealItemId: newMealItem.id,
          hydrationLinkId: lynaHydLinkId,
          explicitMixingWaterMl: confirmedMixingWaterMl,
          allowRapidDuplicate: true,
          nowMs,
        });
        if (!hydRes.ok) {
          return { ok: false, error: hydRes.error ?? 'Không thể ghi lượng nước pha đã xác nhận.' };
        }
        pendingHydLog = hydRes.log;
      }

      const modifiedDiary = addMealItemToDiary(baseDiary, params.mealType, newMealItem, {
        allowRapidDuplicate: true,
      });
      const redistributed = applyRedistributionToDiary(
        modifiedDiary,
        redistributionOpts(modifiedDiary)
      );
      const nextDiaries = { ...diariesRef.current, [params.date]: redistributed };
      const persisted = persistDiaries(nextDiaries);
      if (!persisted.ok) {
        if (persisted.error) setStorageWarning(persisted.error);
        return { ok: false, error: persisted.error ?? 'Lỗi lưu bản ghi vào nhật ký.' };
      }

      diariesRef.current = nextDiaries;
      setDiaries(nextDiaries);

      if (pendingHydLog) {
        const nextHydLogs = { ...hydrationLogsRef.current, [params.date]: pendingHydLog };
        persistHydrationLogs(nextHydLogs);
        hydrationLogsRef.current = nextHydLogs;
        setHydrationLogs(nextHydLogs);
      }

      const nextPlan = markPlannedItemLinkedToDiary({
        mealPlan: curPlan,
        date: params.date,
        mealType: params.mealType,
        stableItemId: plannedItem.stableItemId,
        diaryEntryId: newMealItem.id,
      });
      persistMealPlan(nextPlan);
      mealPlanRef.current = nextPlan;
      setMealPlan(nextPlan);

      return { ok: true, diaryEntryId: newMealItem.id };
    },
    [
      appSettings.timezone,
      allFoods,
      customRecipes,
      ensureDiaryForMutation,
      redistributionOpts,
      profile,
      hydrationSettings,
    ]
  );

  /**
   * Confirms multiple items in a meal (whole-meal confirmation) with strict partial-failure tracking:
   * Only items actually persisted to diaries get marked linked; failed items are reported clearly for safe retry.
   */
  const confirmMealPlanWholeMealToDiary = useCallback(
    (params: {
      date: string;
      mealType: MealTypeId;
      items: Array<{
        stableItemId: string;
        foodName: string;
        actualWeightG: number;
        actualServings?: number;
        mixingWaterMl?: number | null;
        linkExistingMealItemId?: string | null;
      }>;
    }): {
      ok: boolean;
      succeededIds: string[];
      failedItems: Array<{ stableItemId: string; foodName: string; error: string }>;
    } => {
      const succeededIds: string[] = [];
      const failedItems: Array<{ stableItemId: string; foodName: string; error: string }> = [];

      for (const entry of params.items) {
        const res = confirmMealPlanItemToDiary({
          date: params.date,
          mealType: params.mealType,
          stableItemId: entry.stableItemId,
          actualWeightG: entry.actualWeightG,
          actualServings: entry.actualServings,
          mixingWaterMl: entry.mixingWaterMl,
          linkExistingMealItemId: entry.linkExistingMealItemId,
        });
        if (res.ok) {
          succeededIds.push(entry.stableItemId);
        } else {
          failedItems.push({
            stableItemId: entry.stableItemId,
            foodName: entry.foodName,
            error: res.error ?? 'Không thể lưu món này vào nhật ký.',
          });
        }
      }

      return {
        ok: failedItems.length === 0,
        succeededIds,
        failedItems,
      };
    },
    [confirmMealPlanItemToDiary]
  );

  const importJsonBackup = useCallback(
    (rawJson: string) => {
      if (isCloudMode) {
        const parsed = parseBackupJsonPure(rawJson);
        if (!parsed.ok || !parsed.bundle) {
          return { ok: false, error: parsed.error };
        }
        const importedBundle = parsed.bundle;
        if (onProfileImported) {
          onProfileImported({
            ...importedBundle.profile,
            id: profile.id,
            name: profile.name,
          });
        }
        diariesRef.current = importedBundle.diaries;
        setDiaries(importedBundle.diaries);
        setCustomFoods(importedBundle.customFoods);
        setCustomRecipes(importedBundle.customRecipes);
        setPreferences(importedBundle.preferences);
        setAppSettings(importedBundle.appSettings);
        hydrationLogsRef.current = importedBundle.hydrationLogs;
        setHydrationLogs(importedBundle.hydrationLogs);
        setHydrationSettings(importedBundle.hydrationSettings);
        setWeightLogs(importedBundle.weightLogs);
        mealPlanRef.current = importedBundle.mealPlan;
        setMealPlan(importedBundle.mealPlan);
        return { ok: true };
      }

      const res = validateAndImportDataJson(rawJson);
      if (res.ok && res.imported) {
        if (onProfileImported) {
          onProfileImported(res.imported.profile);
        }
        diariesRef.current = res.imported.diaries;
        setDiaries(res.imported.diaries);
        setCustomFoods(res.imported.customFoods);
        setCustomRecipes(res.imported.customRecipes);
        setPreferences(res.imported.preferences);
        setAppSettings(res.imported.appSettings);
        const nextHyd = res.imported.hydrationLogs ?? {};
        hydrationLogsRef.current = nextHyd;
        setHydrationLogs(nextHyd);
        if (res.imported.hydrationSettings) {
          setHydrationSettings(res.imported.hydrationSettings);
        }
        setWeightLogs(res.imported.weightLogs ?? []);
        const nextPlan = res.imported.mealPlan ?? null;
        mealPlanRef.current = nextPlan;
        setMealPlan(nextPlan);
      }
      return res;
    },
    [isCloudMode, onProfileImported, profile.id, profile.name]
  );

  const workspaceBundle = useMemo<CustomerWorkspaceBundle>(
    () => ({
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
    }),
    [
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
    ]
  );

  return {
    todayStr,
    selectedDate,
    setSelectedDate,
    isSelectedDateFuture,
    diaries,
    allFoods,
    customFoods,
    customRecipes,
    preferences,
    appSettings,
    setAppSettings,
    trackedMicronutrientIds,
    toggleTrackedMicronutrient,
    setTrackedMicronutrientIds,
    trackedFattyAcidIds,
    toggleTrackedFattyAcid,
    setTrackedFattyAcidIds,
    resetTrackedMicronutrients,
    storageWarning,
    activeDiary,
    activeRedistribution,
    activeSummary,
    activeInsights,
    activeRecommendations,
    todayDiary,
    todaySummary,
    todayRecommendations,
    activeMicronutrientSummary,
    todayMicronutrientSummary,
    hydrationLogs,
    hydrationSettings,
    setHydrationSettings,
    activeHydrationLog,
    activeHydrationSummary,
    todayHydrationSummary,
    addFoodToMeal,
    addLynaProductToDiaryMeal,
    updateItemWeight,
    updateLynaDiaryItemServings,
    removeItem,
    replaceMealItem,
    duplicateItem,
    addHydrationEntry,
    linkExistingMealItemToHydration,
    updateHydrationEntry,
    removeHydrationEntry,
    applyRetrospectiveMicronutrientEstimate,
    skipMeal,
    restoreMeal,
    completeMeal,
    changeRedistributionMode,
    addSnackMeal,
    applyRecommendationToPlan,
    removePlannedItem,
    confirmPlannedItem,
    previewSkipMeal,
    toggleDayComplete,
    copyMealFromPreviousDay,
    toggleFavoriteFood,
    toggleDietaryPreference,
    toggleExcludedFood,
    toggleHideLynaProduct,
    toggleHideLynaSuggestions,
    resetHiddenLynaProducts,
    addCustomFood,
    saveRecipe,
    deleteRecipe,
    clearAllDiaries,
    exportJsonBackup,
    exportCsvBackup,
    exportMicronutrientsCsv,
    exportHydrationCsv,
    importJsonBackup,
    // v0.5.2 Weight history logs
    weightLogs,
    addWeightLogEntry,
    removeWeightLogEntry,
    // v0.4 Smart Meal Planner
    mealPlan,
    createOrGenerateMealPlan,
    regenerateAllMealPlanDays,
    regenerateSingleMealPlanDay,
    regenerateSingleMealInMealPlan,
    swapMealPlanItem,
    toggleLockMealPlanItem,
    addFoodToMealPlanMeal,
    addLynaProductToMealPlanMeal,
    updateLynaMealPlanItemServings,
    removeItemFromMealPlan,
    skipMealInMealPlan,
    restoreMealInMealPlan,
    changeMealPlanDayRedistribution,
    deleteMealPlan,
    confirmMealPlanItemToDiary,
    confirmMealPlanWholeMealToDiary,
    workspaceBundle,
  };
}
