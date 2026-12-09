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
  completeMealInDiary,
  confirmPlannedItemAsEaten,
  copyMealFromSourceDiary,
  createDailyDiary,
  createMealItemFromFood,
  duplicateMealItemInDiary,
  removeMealItemFromDiary,
  removePlannedItemFromMeal,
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
  AppSettingsV2,
  ensureV2StorageMigration,
  exportAllDataJson,
  exportDiariesToCsv,
  loadAppSettingsV2,
  loadCustomFoods,
  loadCustomRecipes,
  loadDiaries,
  loadFoodPreferences,
  saveAppSettingsV2,
  saveCustomFoods,
  saveCustomRecipes,
  saveDiaries,
  saveFoodPreferences,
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
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  useEffect(() => {
    const res = saveDiaries(diaries);
    if (!res.ok && res.error) setStorageWarning(res.error);
  }, [diaries]);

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
    }) => {
      const targetDate = params.date ?? selectedDate;
      if (isFutureDateString(targetDate, appSettings.timezone)) {
        return { ok: false, error: 'Không thể nhập món ăn vào ngày tương lai.' };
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
        addMealItemToDiary(base, params.mealType, item)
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
    [selectedDate, appSettings.timezone, mutateSelectedDiary]
  );

  const updateItemWeight = useCallback(
    (mealType: MealTypeId, itemId: string, newWeightG: number, foodId: string) => {
      const food = allFoods.find((f) => f.id === foodId);
      mutateSelectedDiary(selectedDate, (base) =>
        updateMealItemWeight(base, mealType, itemId, newWeightG, food?.nutrientsPer100g)
      );
    },
    [allFoods, selectedDate, mutateSelectedDiary]
  );

  const removeItem = useCallback(
    (mealType: MealTypeId, itemId: string) => {
      mutateSelectedDiary(selectedDate, (base) =>
        removeMealItemFromDiary(base, mealType, itemId)
      );
    },
    [selectedDate, mutateSelectedDiary]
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
  }, []);

  const exportJsonBackup = useCallback(() => exportAllDataJson(), []);
  const exportCsvBackup = useCallback(() => exportDiariesToCsv(diaries), [diaries]);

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
    storageWarning,
    activeDiary,
    activeRedistribution,
    activeSummary,
    activeInsights,
    activeRecommendations,
    todayDiary,
    todaySummary,
    todayRecommendations,
    addFoodToMeal,
    updateItemWeight,
    removeItem,
    duplicateItem,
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
    importJsonBackup,
  };
}
