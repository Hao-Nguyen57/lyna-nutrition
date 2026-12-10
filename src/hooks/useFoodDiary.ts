import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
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
  canAddFoodToMeal,
  completeMealInDiary,
  confirmPlannedItemAsEaten,
  copyMealFromSourceDiary,
  createDailyDiary,
  createMealItemFromFood,
  duplicateMealItemInDiary,
  removeMealItemFromDiary,
  removePlannedItemFromMeal,
  replaceMealItemInDiary,
  restoreMealInDiary,
  skipMealInDiary,
  summarizeDailyDiary,
  syncActiveTodayTargetSnapshot,
  syncMealsWithProfilePreserveItems,
  updateMealItemWeight,
} from '../lib/diary/diaryEngine';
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
  AppSettingsV2,
  ensureV2StorageMigration,
  exportAllDataJson,
  exportDiariesToCsv,
  exportHydrationToCsv,
  exportMicronutrientsToCsv,
  loadAppSettingsV2,
  loadCustomFoods,
  loadCustomRecipes,
  loadDiaries,
  loadFoodPreferences,
  loadHydrationLogs,
  loadHydrationSettings,
  normalizeTrackedMicronutrientIds,
  saveAppSettingsV2,
  saveCustomFoods,
  saveCustomRecipes,
  saveDiaries,
  saveFoodPreferences,
  saveHydrationLogs,
  saveHydrationSettings,
  validateAndImportDataJson,
} from '../services/storageV2';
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
import { MicronutrientId } from '../types/micronutrients';
import { NutritionPlanSummary } from '../types/nutrition';
import { UserProfile } from '../types/user';

function hasTodayPlanSnapshotChanged(a: DailyDiary, b: DailyDiary): boolean {
  const sA = a.nutritionTargetSnapshot;
  const sB = b.nutritionTargetSnapshot;
  if (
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

export function useFoodDiary(
  profile: UserProfile,
  plan: NutritionPlanSummary,
  isProfileBlocked = false,
  onProfileImported?: (importedProfile: UserProfile) => void
) {
  useEffect(() => {
    ensureV2StorageMigration();
  }, []);

  const [appSettings, setAppSettings] = useState<AppSettingsV2>(() => loadAppSettingsV2());
  const todayStr = getTodayDateString(appSettings.timezone);

  const [selectedDate, setSelectedDate] = useState<string>(todayStr);
  const [diaries, setDiaries] = useState<Record<string, DailyDiary>>(() => loadDiaries());
  const [customFoods, setCustomFoods] = useState<Food[]>(() => loadCustomFoods());
  const [customRecipes, setCustomRecipes] = useState<CustomRecipe[]>(() => loadCustomRecipes());
  const [preferences, setPreferences] = useState<UserFoodPreferences>(() =>
    loadFoodPreferences()
  );
  const [hydrationLogs, setHydrationLogs] = useState<Record<string, DailyHydrationLog>>(() =>
    loadHydrationLogs()
  );
  const [hydrationSettings, setHydrationSettings] = useState<HydrationGoalSettings>(() =>
    loadHydrationSettings()
  );
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  // Live refs so rapid back-to-back mutations (e.g., logging 2 identical glasses of milk)
  // always validate against the latest state without stale-closure races.
  const diariesRef = useRef<Record<string, DailyDiary>>(diaries);
  diariesRef.current = diaries;
  const hydrationLogsRef = useRef<Record<string, DailyHydrationLog>>(hydrationLogs);
  hydrationLogsRef.current = hydrationLogs;
  const hydrationLinkSeqRef = useRef<number>(0);

  useEffect(() => {
    const res = saveDiaries(diaries);
    if (!res.ok && res.error) setStorageWarning(res.error);
  }, [diaries]);

  useEffect(() => {
    saveHydrationLogs(hydrationLogs);
  }, [hydrationLogs]);

  useEffect(() => {
    saveHydrationSettings(hydrationSettings);
  }, [hydrationSettings]);

  useEffect(() => {
    saveCustomFoods(customFoods);
  }, [customFoods]);

  useEffect(() => {
    saveCustomRecipes(customRecipes);
  }, [customRecipes]);

  useEffect(() => {
    saveFoodPreferences(preferences);
  }, [preferences]);

  useEffect(() => {
    saveAppSettingsV2(appSettings);
  }, [appSettings]);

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

  const prevMacroOverrideKeyRef = useRef<string>(
    JSON.stringify(profile.macroOverride ?? null)
  );

  // Persist today's updated macro/energy/meal-split snapshot to LocalStorage immediately
  // when user edits Macro sliders or Profile, even without logging another food.
  // NEVER touches past days, completed days, or when profile is invalid/blocked.
  useEffect(() => {
    if (isProfileBlocked) return;
    const currentMacroKey = JSON.stringify(profile.macroOverride ?? null);
    const macroJustChanged = currentMacroKey !== prevMacroOverrideKeyRef.current;
    prevMacroOverrideKeyRef.current = currentMacroKey;

    setDiaries((prev) => {
      const existingToday = prev[todayStr];
      if (!existingToday) {
        // If user explicitly changed macro ratio today even before logging any food,
        // save today's snapshot so closing/reloading or moving to next day preserves it.
        if (macroJustChanged && profile.macroOverride !== null) {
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

      setPreferences((prev) => ({
        ...prev,
        recentFoodIds: [
          params.food.id,
          ...prev.recentFoodIds.filter((id) => id !== params.food.id),
        ].slice(0, 15),
      }));

      return { ok: true };
    },
    [selectedDate, appSettings.timezone, ensureDiaryForMutation, mutateSelectedDiary]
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
      mutateSelectedDiary(selectedDate, (base) =>
        duplicateMealItemInDiary(base, mealType, itemId)
      );
    },
    [selectedDate, appSettings.timezone, mutateSelectedDiary]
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

  const resetTrackedMicronutrients = useCallback(() => {
    setAppSettings((prev) => ({
      ...prev,
      trackedMicronutrientIds: [...PRIMARY_MICRONUTRIENT_IDS],
    }));
  }, []);

  const toggleFavoriteFood = useCallback((foodId: string) => {
    setPreferences((prev) => {
      const exists = prev.favoriteFoodIds.includes(foodId);
      return {
        ...prev,
        favoriteFoodIds: exists
          ? prev.favoriteFoodIds.filter((id) => id !== foodId)
          : [foodId, ...prev.favoriteFoodIds],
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
    setPreferences((prev) => {
      const exists = prev.excludedFoodIds.includes(foodId);
      return {
        ...prev,
        excludedFoodIds: exists
          ? prev.excludedFoodIds.filter((id) => id !== foodId)
          : [foodId, ...prev.excludedFoodIds],
      };
    });
  }, []);

  const addCustomFood = useCallback((food: Food) => {
    setCustomFoods((prev) => [food, ...prev]);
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

  const exportJsonBackup = useCallback(() => exportAllDataJson(), []);
  const exportCsvBackup = useCallback(() => exportDiariesToCsv(diaries), [diaries]);
  const exportMicronutrientsCsv = useCallback(
    () => exportMicronutrientsToCsv(diaries, allFoods),
    [diaries, allFoods]
  );
  const exportHydrationCsv = useCallback(
    () => exportHydrationToCsv(hydrationLogs),
    [hydrationLogs]
  );

  const importJsonBackup = useCallback(
    (rawJson: string) => {
      const res = validateAndImportDataJson(rawJson);
      if (res.ok && res.imported) {
        if (onProfileImported) {
          onProfileImported(res.imported.profile);
        }
        setDiaries(res.imported.diaries);
        setCustomFoods(res.imported.customFoods);
        setCustomRecipes(res.imported.customRecipes);
        setPreferences(res.imported.preferences);
        setAppSettings(res.imported.appSettings);
        setHydrationLogs(res.imported.hydrationLogs ?? {});
        if (res.imported.hydrationSettings) {
          setHydrationSettings(res.imported.hydrationSettings);
        }
      }
      return res;
    },
    [onProfileImported]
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
    updateItemWeight,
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
    addCustomFood,
    saveRecipe,
    deleteRecipe,
    clearAllDiaries,
    exportJsonBackup,
    exportCsvBackup,
    exportMicronutrientsCsv,
    exportHydrationCsv,
    importJsonBackup,
  };
}
