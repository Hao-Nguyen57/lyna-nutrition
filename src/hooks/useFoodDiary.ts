import { useCallback, useEffect, useMemo, useState } from 'react';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import {
  getTodayDateString,
  isFutureDateString,
  shiftDateString,
} from '../lib/diary/dateUtils';
import {
  addMealItemToDiary,
  copyMealFromSourceDiary,
  createDailyDiary,
  createMealItemFromFood,
  removeMealItemFromDiary,
  summarizeDailyDiary,
  syncMealsWithProfilePreserveItems,
  updateMealItemWeight,
} from '../lib/diary/diaryEngine';
import { generateDailyInsights } from '../lib/diary/insightsEngine';
import { generateFoodRecommendations } from '../lib/diary/recommendationEngine';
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
  UserFoodPreferences,
} from '../types/diary';
import { Food } from '../types/food';
import { NutritionPlanSummary } from '../types/nutrition';
import { UserProfile } from '../types/user';

export function useFoodDiary(profile: UserProfile, plan: NutritionPlanSummary) {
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

  // Active diary for selectedDate (read-only view if not yet logged, or created on first mutation)
  const activeDiary = useMemo(() => {
    const existing = diaries[selectedDate];
    if (existing) {
      return syncMealsWithProfilePreserveItems(existing, profile);
    }
    return createDailyDiary(selectedDate, profile, plan, appSettings.timezone);
  }, [diaries, selectedDate, profile, plan, appSettings.timezone]);

  const activeSummary = useMemo(() => summarizeDailyDiary(activeDiary), [activeDiary]);

  const todayDiary = useMemo(() => {
    const existing = diaries[todayStr];
    if (existing) {
      return syncMealsWithProfilePreserveItems(existing, profile);
    }
    return createDailyDiary(todayStr, profile, plan, appSettings.timezone);
  }, [diaries, todayStr, profile, plan, appSettings.timezone]);

  const todaySummary = useMemo(() => summarizeDailyDiary(todayDiary), [todayDiary]);

  const activeInsights = useMemo(
    () => generateDailyInsights(activeDiary, activeSummary),
    [activeDiary, activeSummary]
  );

  const todayRecommendations = useMemo(() => {
    const remainingMealsCount = Math.max(
      1,
      todayDiary.meals.filter((m) => m.items.length === 0).length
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
    });
  }, [allFoods, todayDiary, todaySummary, preferences]);

  const activeRecommendations = useMemo(() => {
    const remainingMealsCount = Math.max(
      1,
      activeDiary.meals.filter((m) => m.items.length === 0).length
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
    });
  }, [allFoods, activeDiary, activeSummary, preferences]);

  const isSelectedDateFuture = isFutureDateString(selectedDate, appSettings.timezone);

  const ensureDiaryForMutation = useCallback(
    (prev: Record<string, DailyDiary>, dateStr: string): DailyDiary => {
      if (prev[dateStr]) {
        return syncMealsWithProfilePreserveItems(prev[dateStr], profile);
      }
      return createDailyDiary(dateStr, profile, plan, appSettings.timezone);
    },
    [profile, plan, appSettings.timezone]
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

      setDiaries((prev) => {
        const base = ensureDiaryForMutation(prev, targetDate);
        const updated = addMealItemToDiary(base, params.mealType, item);
        return { ...prev, [targetDate]: updated };
      });

      setPreferences((prev) => ({
        ...prev,
        recentFoodIds: [
          params.food.id,
          ...prev.recentFoodIds.filter((id) => id !== params.food.id),
        ].slice(0, 15),
      }));

      return { ok: true };
    },
    [selectedDate, appSettings.timezone, ensureDiaryForMutation]
  );

  const updateItemWeight = useCallback(
    (mealType: MealTypeId, itemId: string, newWeightG: number, foodId: string) => {
      const food = allFoods.find((f) => f.id === foodId);
      setDiaries((prev) => {
        const base = ensureDiaryForMutation(prev, selectedDate);
        const updated = updateMealItemWeight(
          base,
          mealType,
          itemId,
          newWeightG,
          food?.nutrientsPer100g
        );
        return { ...prev, [selectedDate]: updated };
      });
    },
    [allFoods, selectedDate, ensureDiaryForMutation]
  );

  const removeItem = useCallback(
    (mealType: MealTypeId, itemId: string) => {
      setDiaries((prev) => {
        const base = ensureDiaryForMutation(prev, selectedDate);
        const updated = removeMealItemFromDiary(base, mealType, itemId);
        return { ...prev, [selectedDate]: updated };
      });
    },
    [selectedDate, ensureDiaryForMutation]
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

      setDiaries((prev) => {
        const base = ensureDiaryForMutation(prev, selectedDate);
        const updated = copyMealFromSourceDiary(base, sourceDiary, mealType);
        return { ...prev, [selectedDate]: updated };
      });
      return true;
    },
    [selectedDate, appSettings.timezone, diaries, ensureDiaryForMutation]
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

  const importJsonBackup = useCallback((rawJson: string) => {
    const res = validateAndImportDataJson(rawJson);
    if (res.ok && res.imported) {
      setDiaries(res.imported.diaries);
      setCustomFoods(res.imported.customFoods);
      setCustomRecipes(res.imported.customRecipes);
      setPreferences(res.imported.preferences);
      setAppSettings(res.imported.appSettings);
    }
    return res;
  }, []);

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
    activeSummary,
    activeInsights,
    activeRecommendations,
    todayDiary,
    todaySummary,
    todayRecommendations,
    addFoodToMeal,
    updateItemWeight,
    removeItem,
    toggleDayComplete,
    copyMealFromPreviousDay,
    toggleFavoriteFood,
    addCustomFood,
    saveRecipe,
    deleteRecipe,
    clearAllDiaries,
    exportJsonBackup,
    exportCsvBackup,
    importJsonBackup,
  };
}
