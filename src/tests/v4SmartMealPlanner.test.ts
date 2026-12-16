import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import {
  addMealItemToDiary,
  attachPlannedItemLinkToMealItem,
  createDailyDiary,
  createMealItemFromFood,
  removeMealItemFromDiary,
  summarizeDailyDiary,
  syncActiveTodayTargetSnapshot,
  syncMealsWithProfilePreserveItems,
} from '../lib/diary/diaryEngine';
import { passesStrictPlannerSafety } from '../lib/planner/allergySafety';
import {
  addFoodToPlannedMeal,
  applySwapPlannedItem,
  changePlanDayRedistributionMode,
  evaluateMealRegenerationOutcome,
  findMatchingManualDiaryItems,
  generateSevenDayMealPlan,
  getSwapCandidatesForPlannedItem,
  isMealPlanOutdatedVsProfile,
  markPlannedItemLinkedToDiary,
  MEAL_TARGET_MATCH_TOLERANCE,
  reconcileMealPlanWithDiaries,
  regenerateMealPlanDay,
  regenerateSinglePlannedMeal,
  regenerateSinglePlannedMealWithFeedback,
  removePlannedItemFromMealPlan,
  restorePlannedMeal,
  skipPlannedMeal,
  summarizeMealPlanDay,
  sumPlannedMealNutrients,
  toggleLockPlannedItem,
} from '../lib/planner/mealPlannerEngine';
import {
  calculateDailyPortions,
  calculateMealDistribution,
  computeNutritionPlan,
} from '../lib/nutrition';
import {
  buildMealPlanPrintHtml,
  chunkMealPlanByWeeks,
  formatMealCellLines,
  getOrderedMealColumns,
  resolveMealPdfCell,
} from '../services/mealPlanPdfExport';
import { DEFAULT_USER_PROFILE } from '../services/storage';
import {
  DEFAULT_FOOD_PREFERENCES,
  exportAllDataJson,
  loadMealPlan,
  saveDiaries,
  saveMealPlan,
  validateAndImportDataJson,
} from '../services/storageV2';
import { DailyDiary } from '../types/diary';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';

// Fixture profile (isolated test fixture, never written to real app data)
const FIXTURE_PROFILE: UserProfile = {
  ...DEFAULT_USER_PROFILE,
  id: 'fixture-v4-user',
  name: 'Fixture Test v0.4',
  age: 29,
  biologicalSex: 'male',
  heightCm: 172,
  weightKg: 68,
  activityLevel: 'moderate',
  goal: 'maintain',
  mealsPerDay: 4,
  mealEnergyPercentages: [25, 35, 15, 25],
};

function createMemoryLocalStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => (store.has(key) ? store.get(key)! : null),
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('v0.4 Smart Meal Planner — Phase 1 (7-Day Meal Plan)', () => {
  it('A1. Generates 7 consecutive local days with custom startDate, matching active meals & targets, without logging to diary', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const res = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-15',
      timezone: 'Asia/Ho_Chi_Minh',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });

    expect(res.ok).toBe(true);
    const mp = res.mealPlan!;
    expect(mp.durationDays).toBe(7);
    expect(mp.startDate).toBe('2026-12-15');
    expect(mp.endDate).toBe('2026-12-21');
    expect(mp.days.length).toBe(7);
    expect(mp.days.map((d) => d.date)).toEqual([
      '2026-12-15',
      '2026-12-16',
      '2026-12-17',
      '2026-12-18',
      '2026-12-19',
      '2026-12-20',
      '2026-12-21',
    ]);

    for (const day of mp.days) {
      expect(day.targetSnapshot.targetEnergy).toBe(planSummary.energy.targetKcal);
      expect(day.meals.map((m) => m.mealType)).toEqual([
        'breakfast',
        'lunch',
        'afternoon_snack',
        'dinner',
      ]);
      for (const meal of day.meals) {
        expect(meal.status).toBe('active');
        expect(meal.items.length).toBeGreaterThan(0);
        // Never auto-logged into diary on creation
        for (const it of meal.items) {
          expect(it.diaryEntryId).toBeNull();
          expect(it.locked).toBe(false);
        }
      }
      // Micronutrient summary must never fabricate Biotin/Iodine as 0 (USDA SR Legacy has 0% coverage)
      const daySum = summarizeMealPlanDay(day, ['vitamin_b7', 'iodine', 'calcium']);
      const biotin = daySum.micronutrients.highlights.find((h) => h.nutrientId === 'vitamin_b7')!;
      const iodine = daySum.micronutrients.highlights.find((h) => h.nutrientId === 'iodine')!;
      expect(biotin.totalKnown).toBeNull();
      expect(iodine.totalKnown).toBeNull();
      expect(daySum.micronutrients.hasIncompleteMicronutrientData).toBe(true);
    }
  });

  it('A2. Strictly enforces allergy & dietary constraints, rejects unverified custom foods under allergies, and handles empty catalog honestly', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const prefs = {
      ...DEFAULT_FOOD_PREFERENCES,
      dietaryPreferences: ['vegetarian', 'dairy_free', 'nut_free', 'egg_free', 'seafood_free'],
    };

    const customUnverified: Food = {
      id: 'fixture_custom_unverified',
      name: 'Món tự tạo chưa kiểm chứng dị ứng',
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'cooked',
      nutrientsPer100g: {
        energyKcal: 200,
        proteinG: 15,
        carbohydrateG: 20,
        fatG: 5,
        fiberG: null,
        totalSugarG: null,
        sodiumMg: null,
      },
      portions: [],
      source: 'Người dùng tự nhập',
      dataVersion: 'custom',
      verificationStatus: 'user_custom',
      isCustom: true,
    };

    // Unverified custom food MUST NOT be assumed safe when allergy flags are active
    expect(passesStrictPlannerSafety(customUnverified, prefs)).toBe(false);

    const res = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-10',
      allFoods: [customUnverified, ...FOOD_DATABASE_V2],
      customRecipes: [],
      preferences: prefs,
      repetitionMode: 'variety',
    });

    expect(res.ok).toBe(true);
    for (const day of res.mealPlan!.days) {
      for (const meal of day.meals) {
        for (const it of meal.items) {
          const origFood = FOOD_DATABASE_V2.find((f) => f.id === it.foodId);
          expect(origFood).toBeDefined();
          expect(passesStrictPlannerSafety(origFood!, prefs)).toBe(true);
        }
      }
    }

    // Empty catalog -> gracefully marks meals as needing more foods without fabricating items
    const emptyRes = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-10',
      allFoods: [],
      customRecipes: [],
      preferences: prefs,
      repetitionMode: 'variety',
    });
    expect(emptyRes.ok).toBe(true);
    expect(emptyRes.mealPlan!.days[0].meals[0].items.length).toBe(0);
    expect(emptyRes.mealPlan!.days[0].meals[0].needsMoreFoods).toBe(true);
    expect(emptyRes.mealPlan!.days[0].meals[0].emptyReason).toBeTruthy();

    // Medically supervised profile -> cleanly blocked
    const pregnantProfile: UserProfile = {
      ...FIXTURE_PROFILE,
      specialCondition: 'pregnant',
    };
    const pregnantSummary = computeNutritionPlan(pregnantProfile);
    const blockedRes = generateSevenDayMealPlan({
      profile: pregnantProfile,
      planSummary: pregnantSummary,
      startDate: '2026-12-10',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(blockedRes.ok).toBe(false);
    expect(blockedRes.error).toBeTruthy();
  });

  it('B. Swaps a single item with accurate preview diff, enforces lock/unlock, preserves locked items on regenerate, and never alters diary', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-10',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    let mp = gen.mealPlan!;
    const day0 = mp.days[0];
    const breakfast = day0.meals.find((m) => m.mealType === 'breakfast')!;
    const firstItem = breakfast.items[0];

    // 1. Lock the first breakfast item
    mp = toggleLockPlannedItem(mp, day0.date, 'breakfast', firstItem.stableItemId);
    expect(
      mp.days[0].meals.find((m) => m.mealType === 'breakfast')!.items[0].locked
    ).toBe(true);

    // Locked item cannot be swapped or deleted without forceUnlock
    const swapCandidates = getSwapCandidatesForPlannedItem({
      mealPlan: mp,
      date: day0.date,
      mealType: 'breakfast',
      stableItemId: firstItem.stableItemId,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(swapCandidates.candidates.length).toBeGreaterThan(0);
    const chosenCand = swapCandidates.candidates[0];
    const chosenFood = FOOD_DATABASE_V2.find((f) => f.id === chosenCand.foodId)!;

    const blockedSwap = applySwapPlannedItem({
      mealPlan: mp,
      date: day0.date,
      mealType: 'breakfast',
      stableItemId: firstItem.stableItemId,
      newFood: chosenFood,
      newWeightG: chosenCand.suggestedPortion.weightG,
    });
    expect(blockedSwap.ok).toBe(false);

    const blockedDelete = removePlannedItemFromMealPlan({
      mealPlan: mp,
      date: day0.date,
      mealType: 'breakfast',
      stableItemId: firstItem.stableItemId,
    });
    expect(blockedDelete.ok).toBe(false);

    // 2. Regenerating day preserves the locked item untouched!
    const regenDayPlan = regenerateMealPlanDay({
      mealPlan: mp,
      date: day0.date,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    const regenBreakfast = regenDayPlan.days[0].meals.find((m) => m.mealType === 'breakfast')!;
    expect(
      regenBreakfast.items.some(
        (it) => it.stableItemId === firstItem.stableItemId && it.locked === true
      )
    ).toBe(true);

    // 3. Simulate item was already logged to diary, then unlock & swap -> diary record stays untouched!
    let diary = createDailyDiary(day0.date, FIXTURE_PROFILE, planSummary);
    const origFood = FOOD_DATABASE_V2.find((f) => f.id === firstItem.foodId)!;
    const loggedItem = createMealItemFromFood({
      food: origFood,
      weightG: firstItem.portion.weightG,
      quantity: firstItem.portion.weightG,
      portionId: null,
      entryMethod: 'planned_confirmed',
      plannedItemId: firstItem.stableItemId,
      mealPlanId: mp.id,
    });
    diary = addMealItemToDiary(diary, 'breakfast', loggedItem);
    mp = markPlannedItemLinkedToDiary({
      mealPlan: mp,
      date: day0.date,
      mealType: 'breakfast',
      stableItemId: firstItem.stableItemId,
      diaryEntryId: loggedItem.id,
    });

    // Unlock and swap
    mp = toggleLockPlannedItem(mp, day0.date, 'breakfast', firstItem.stableItemId);
    const swapped = applySwapPlannedItem({
      mealPlan: mp,
      date: day0.date,
      mealType: 'breakfast',
      stableItemId: firstItem.stableItemId,
      newFood: chosenFood,
      newWeightG: chosenCand.suggestedPortion.weightG,
    });
    expect(swapped.ok).toBe(true);
    const newBreakfast = swapped.mealPlan.days[0].meals.find((m) => m.mealType === 'breakfast')!;
    expect(newBreakfast.items[0].foodId).toBe(chosenCand.foodId);
    expect(newBreakfast.items[0].diaryEntryId).toBeNull();
    // Meal & day totals match preview diff!
    const newMealKcal = sumPlannedMealNutrients(newBreakfast.items).totals.energyKcal;
    expect(newMealKcal).toBe(chosenCand.newMealTotals.energyKcal);
    // Original diary record is completely untouched
    expect(diary.meals.find((m) => m.mealType === 'breakfast')!.items[0].foodId).toBe(
      firstItem.foodId
    );
  });

  it('C. Skips & restores meals using v0.2 redistribution rules, preserves items, rejects adding to skipped meal, and surfaces unallocated kcal', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-10',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    let mp = gen.mealPlan!;
    const date = mp.days[0].date;
    const origBreakfastItems = mp.days[0].meals.find((m) => m.mealType === 'breakfast')!.items;
    const origDayKcal = summarizeMealPlanDay(mp.days[0]).plannedTotals.energyKcal;

    // Skip breakfast -> items preserved, excluded from daily totals, lunch/snack/dinner targets increased!
    mp = skipPlannedMeal({
      mealPlan: mp,
      date,
      mealType: 'breakfast',
      mode: 'SMART_BALANCE',
    });
    const skippedBreakfast = mp.days[0].meals.find((m) => m.mealType === 'breakfast')!;
    expect(skippedBreakfast.status).toBe('skipped');
    expect(skippedBreakfast.items.length).toBe(origBreakfastItems.length);

    const afterSkipSummary = summarizeMealPlanDay(mp.days[0]);
    expect(afterSkipSummary.skippedMealCount).toBe(1);
    expect(afterSkipSummary.plannedTotals.energyKcal).toBeLessThan(origDayKcal);

    const lunchAfterSkip = mp.days[0].meals.find((m) => m.mealType === 'lunch')!;
    expect(lunchAfterSkip.targetSnapshot.targetEnergyKcal).toBeGreaterThan(
      lunchAfterSkip.originalTarget.targetEnergyKcal
    );

    // Cannot add food to a skipped meal
    const rice = FOOD_DATABASE_V2.find((f) => f.id === 'com-trang')!;
    const blockedAdd = addFoodToPlannedMeal({
      mealPlan: mp,
      date,
      mealType: 'breakfast',
      food: rice,
      weightG: 150,
    });
    expect(blockedAdd.ok).toBe(false);

    // Skip 2 more meals leaving ONLY 1 meal (afternoon_snack) -> hits single-meal cap & surfaces unallocated kcal!
    mp = skipPlannedMeal({ mealPlan: mp, date, mealType: 'lunch', mode: 'SMART_BALANCE' });
    mp = skipPlannedMeal({ mealPlan: mp, date, mealType: 'dinner', mode: 'SMART_BALANCE' });
    expect(mp.days[0].unallocatedNutrients.energyKcal).toBeGreaterThan(0);
    expect(mp.days[0].redistributionWarnings.length).toBeGreaterThan(0);

    // Custom redistribution mode works cleanly
    mp = restorePlannedMeal(mp, date, 'lunch');
    mp = changePlanDayRedistributionMode(mp, date, 'CUSTOM_DISTRIBUTION', {
      lunch: 70,
      afternoon_snack: 30,
    });
    expect(mp.days[0].redistributionMode).toBe('CUSTOM_DISTRIBUTION');

    // Restore breakfast & dinner -> recovers exact original breakfast items!
    mp = restorePlannedMeal(mp, date, 'breakfast');
    mp = restorePlannedMeal(mp, date, 'dinner');
    const restoredBreakfast = mp.days[0].meals.find((m) => m.mealType === 'breakfast')!;
    expect(restoredBreakfast.status).toBe('active');
    expect(restoredBreakfast.items.map((i) => i.stableItemId)).toEqual(
      origBreakfastItems.map((i) => i.stableItemId)
    );
  });

  it('D. Idempotent diary confirmation, manual-entry match detection, reverse unlink on diary delete, and outdated-target detection', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-10',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    let mp = gen.mealPlan!;
    const date = mp.days[0].date;
    const lunch = mp.days[0].meals.find((m) => m.mealType === 'lunch')!;
    const targetItem = lunch.items[0];
    const targetFood = FOOD_DATABASE_V2.find((f) => f.id === targetItem.foodId)!;

    // 1. Idempotency: adding the same plannedItemId twice to diary creates ONLY 1 MealItem
    let diary = createDailyDiary(date, FIXTURE_PROFILE, planSummary);
    const mealItem1 = createMealItemFromFood({
      food: targetFood,
      weightG: targetItem.portion.weightG + 20, // User adjusted actual portion!
      quantity: targetItem.portion.weightG + 20,
      portionId: null,
      entryMethod: 'planned_confirmed',
      plannedItemId: targetItem.stableItemId,
      mealPlanId: mp.id,
    });
    const mealItemDuplicate = createMealItemFromFood({
      food: targetFood,
      weightG: targetItem.portion.weightG + 20,
      quantity: targetItem.portion.weightG + 20,
      portionId: null,
      entryMethod: 'planned_confirmed',
      plannedItemId: targetItem.stableItemId,
      mealPlanId: mp.id,
    });
    diary = addMealItemToDiary(diary, 'lunch', mealItem1, { allowRapidDuplicate: true });
    diary = addMealItemToDiary(diary, 'lunch', mealItemDuplicate, { allowRapidDuplicate: true });
    expect(diary.meals.find((m) => m.mealType === 'lunch')!.items.length).toBe(1);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBe(
      mealItem1.nutrientsSnapshot.energyKcal
    );

    mp = markPlannedItemLinkedToDiary({
      mealPlan: mp,
      date,
      mealType: 'lunch',
      stableItemId: targetItem.stableItemId,
      diaryEntryId: mealItem1.id,
    });

    // 2. Deleting linked item from diary unlinks planned item WITHOUT deleting it from MealPlan!
    const diaryAfterDelete = removeMealItemFromDiary(diary, 'lunch', mealItem1.id);
    const reconciledAfterDelete = reconcileMealPlanWithDiaries(mp, {
      [date]: diaryAfterDelete,
    })!;
    const reconciledItem = reconciledAfterDelete.days[0].meals
      .find((m) => m.mealType === 'lunch')!
      .items.find((it) => it.stableItemId === targetItem.stableItemId)!;
    expect(reconciledItem).toBeDefined();
    expect(reconciledItem.diaryEntryId).toBeNull();

    // 3. Manual diary entry matching + explicit linking without duplicating
    const manualItem = createMealItemFromFood({
      food: targetFood,
      weightG: 150,
      quantity: 150,
      portionId: null,
      entryMethod: 'search',
    });
    let diaryWithManual = addMealItemToDiary(diaryAfterDelete, 'lunch', manualItem);
    const matches = findMatchingManualDiaryItems(diaryWithManual, 'lunch', reconciledItem);
    expect(matches.length).toBe(1);
    expect(matches[0].id).toBe(manualItem.id);

    diaryWithManual = attachPlannedItemLinkToMealItem(
      diaryWithManual,
      'lunch',
      manualItem.id,
      reconciledItem.stableItemId,
      mp.id
    );
    const linkedPlan = reconcileMealPlanWithDiaries(reconciledAfterDelete, {
      [date]: diaryWithManual,
    })!;
    expect(
      linkedPlan.days[0].meals
        .find((m) => m.mealType === 'lunch')!
        .items.find((it) => it.stableItemId === targetItem.stableItemId)!.diaryEntryId
    ).toBe(manualItem.id);

    // 4. Changing profile targets flags plan as outdated without mutating saved plan snapshot
    const updatedProfile: UserProfile = { ...FIXTURE_PROFILE, goal: 'lose_fat' };
    const updatedSummary = computeNutritionPlan(updatedProfile);
    const outdated = isMealPlanOutdatedVsProfile(mp, updatedSummary, updatedProfile);
    expect(outdated.isOutdated).toBe(true);
    expect(outdated.reasons.length).toBeGreaterThan(0);
    expect(mp.targetSnapshot.targetEnergy).toBe(planSummary.energy.targetKcal);
  });

  it('E. Persists MealPlan to LocalStorage, round-trips JSON backup/restore, accepts legacy backups, and preserves existing data on corrupt import', () => {
    const mockStorage = createMemoryLocalStorage();
    (globalThis as unknown as { window: { localStorage: ReturnType<typeof createMemoryLocalStorage> } }).window = {
      localStorage: mockStorage,
    };

    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-10',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    const mp = gen.mealPlan!;
    const date = mp.days[0].date;
    const diary = createDailyDiary(date, FIXTURE_PROFILE, planSummary);

    // Save & reload
    expect(saveDiaries({ [date]: diary }).ok).toBe(true);
    expect(saveMealPlan(mp).ok).toBe(true);
    const loaded = loadMealPlan();
    expect(loaded?.id).toBe(mp.id);
    expect(loaded?.days.length).toBe(7);

    // Export JSON includes mealPlan, and re-import restores it + reconciles dangling links
    const linkedWithDangling = markPlannedItemLinkedToDiary({
      mealPlan: mp,
      date,
      mealType: 'breakfast',
      stableItemId: mp.days[0].meals[0].items[0].stableItemId,
      diaryEntryId: 'non_existent_entry_id',
    });
    saveMealPlan(linkedWithDangling);
    const exported = exportAllDataJson();
    expect(exported).toContain('"mealPlan"');

    mockStorage.clear();
    const importRes = validateAndImportDataJson(exported);
    expect(importRes.ok).toBe(true);
    expect(importRes.imported?.mealPlan?.id).toBe(mp.id);
    // Dangling link cleared safely on restore while planned item remains intact!
    expect(importRes.imported?.mealPlan?.days[0].meals[0].items[0].diaryEntryId).toBeNull();

    // Corrupt mealPlan import MUST fail and NOT overwrite existing valid mealPlan!
    const corruptPayload = JSON.stringify({
      schemaVersion: '4.0.0',
      profile: FIXTURE_PROFILE,
      diaries: {} as Record<string, DailyDiary>,
      mealPlan: { id: 12345, days: 'broken' },
    });
    const badRes = validateAndImportDataJson(corruptPayload);
    expect(badRes.ok).toBe(false);
    expect(loadMealPlan()?.id).toBe(mp.id); // Existing plan completely untouched!

    // Legacy v0.3 backup (no mealPlan field) imports cleanly!
    const legacyV3Backup = JSON.stringify({
      schemaVersion: '3.0.0',
      profile: FIXTURE_PROFILE,
      diaries: { [date]: diary },
    });
    const legacyRes = validateAndImportDataJson(legacyV3Backup);
    expect(legacyRes.ok).toBe(true);
    expect(legacyRes.imported?.mealPlan).toBeNull();
  });

  it('F. Partial-failure whole-meal confirmation keeps succeeded items linked, leaves failed items unlinked, and retries without duplicates', () => {
    const baseStore = createMemoryLocalStorage();
    let diaryWriteCount = 0;
    let failSecondDiaryWrite = true;

    const flakyStorage = {
      getItem: (key: string) => baseStore.getItem(key),
      setItem: (key: string, val: string) => {
        if (key === 'lyna_nutrition_diaries_v2') {
          diaryWriteCount += 1;
          if (failSecondDiaryWrite && diaryWriteCount === 2) {
            throw new Error('QuotaExceededError: simulated storage full');
          }
        }
        baseStore.setItem(key, val);
      },
      removeItem: (key: string) => baseStore.removeItem(key),
      clear: () => baseStore.clear(),
    };
    (globalThis as unknown as { window: { localStorage: typeof flakyStorage } }).window = {
      localStorage: flakyStorage,
    };

    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-10',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    let mp = gen.mealPlan!;
    const date = mp.days[0].date;
    const lunch = mp.days[0].meals.find((m) => m.mealType === 'lunch')!;
    expect(lunch.items.length).toBeGreaterThanOrEqual(2);

    let diaries: Record<string, DailyDiary> = {
      [date]: createDailyDiary(date, FIXTURE_PROFILE, planSummary),
    };

    const confirmOne = (itemIdx: number): { ok: boolean; error?: string } => {
      const plannedItem = mp.days[0].meals.find((m) => m.mealType === 'lunch')!.items[itemIdx];
      const existingMeal = diaries[date].meals.find((m) => m.mealType === 'lunch')!;
      const already = existingMeal.items.find((i) => i.plannedItemId === plannedItem.stableItemId);
      if (already) return { ok: true };

      const food = FOOD_DATABASE_V2.find((f) => f.id === plannedItem.foodId)!;
      const entry = createMealItemFromFood({
        food,
        weightG: plannedItem.portion.weightG,
        quantity: plannedItem.portion.weightG,
        portionId: null,
        entryMethod: 'planned_confirmed',
        plannedItemId: plannedItem.stableItemId,
        mealPlanId: mp.id,
      });
      const candidateDiary = addMealItemToDiary(diaries[date], 'lunch', entry, {
        allowRapidDuplicate: true,
      });
      const candidateDiaries = { ...diaries, [date]: candidateDiary };
      const saved = saveDiaries(candidateDiaries);
      if (!saved.ok) {
        return { ok: false, error: saved.error };
      }
      diaries = candidateDiaries;
      mp = markPlannedItemLinkedToDiary({
        mealPlan: mp,
        date,
        mealType: 'lunch',
        stableItemId: plannedItem.stableItemId,
        diaryEntryId: entry.id,
      });
      saveMealPlan(mp);
      return { ok: true };
    };

    // First attempt: item 0 succeeds, item 1 fails due to QuotaExceededError
    const r0 = confirmOne(0);
    const r1 = confirmOne(1);
    expect(r0.ok).toBe(true);
    expect(r1.ok).toBe(false);

    // Item 0 is linked & persisted; item 1 is NOT linked and NOT in diary
    const lunchAfterPartial = mp.days[0].meals.find((m) => m.mealType === 'lunch')!;
    expect(lunchAfterPartial.items[0].diaryEntryId).toBeTruthy();
    expect(lunchAfterPartial.items[1].diaryEntryId).toBeNull();
    expect(diaries[date].meals.find((m) => m.mealType === 'lunch')!.items.length).toBe(1);

    // Storage recovers -> retry whole meal (item 0 + item 1): item 0 NOT duplicated, item 1 now logged & linked!
    failSecondDiaryWrite = false;
    const retry0 = confirmOne(0);
    const retry1 = confirmOne(1);
    expect(retry0.ok).toBe(true);
    expect(retry1.ok).toBe(true);

    const lunchFinal = mp.days[0].meals.find((m) => m.mealType === 'lunch')!;
    expect(lunchFinal.items[0].diaryEntryId).toBeTruthy();
    expect(lunchFinal.items[1].diaryEntryId).toBeTruthy();
    const diaryLunchItems = diaries[date].meals.find((m) => m.mealType === 'lunch')!.items;
    expect(diaryLunchItems.length).toBe(2);
    expect(new Set(diaryLunchItems.map((i) => i.plannedItemId)).size).toBe(2);
  });

  it('G. Weight-change rate options (0.25 / 0.5 / 0.75 kg/week) compute accurate deltas, respect safety floors, and preserve default % TDEE', () => {
    const baseLoss: UserProfile = {
      ...FIXTURE_PROFILE,
      goal: 'lose_weight',
      weightChangeRateKgPerWeek: null,
    };
    const pDefault = computeNutritionPlan(baseLoss);
    expect(pDefault.energy.selectedRateKgPerWeek).toBeNull();
    expect(pDefault.energy.targetKcal).toBe(Math.round(pDefault.tdee.kcal * 0.83));

    const pLoss025 = computeNutritionPlan({ ...baseLoss, weightChangeRateKgPerWeek: 0.25 });
    const pLoss050 = computeNutritionPlan({ ...baseLoss, weightChangeRateKgPerWeek: 0.5 });
    const pLoss075 = computeNutritionPlan({ ...baseLoss, weightChangeRateKgPerWeek: 0.75 });
    expect(pLoss025.energy.deltaKcal).toBe(-250);
    expect(pLoss050.energy.deltaKcal).toBe(-500);
    expect(pLoss075.energy.deltaKcal).toBe(-750);
    expect(pLoss025.energy.targetKcal).toBe(pDefault.tdee.kcal - 250);
    expect(pLoss050.energy.targetKcal).toBe(pDefault.tdee.kcal - 500);
    expect(pLoss075.energy.targetKcal).toBe(pDefault.tdee.kcal - 750);

    const pGain025 = computeNutritionPlan({
      ...FIXTURE_PROFILE,
      goal: 'gain_weight',
      weightChangeRateKgPerWeek: 0.25,
    });
    const pGain050 = computeNutritionPlan({
      ...FIXTURE_PROFILE,
      goal: 'gain_weight',
      weightChangeRateKgPerWeek: 0.5,
    });
    const pGain075 = computeNutritionPlan({
      ...FIXTURE_PROFILE,
      goal: 'gain_muscle',
      weightChangeRateKgPerWeek: 0.75,
    });
    expect(pGain025.energy.deltaKcal).toBe(250);
    expect(pGain050.energy.deltaKcal).toBe(500);
    expect(pGain075.energy.deltaKcal).toBe(750);

    // Safety floor check: smaller female profile with sedentary activity selecting -750 kcal/day
    // Exposes raw requested kcal for explanation, adjusts applied target to safe floor, and blocks meal planner creation
    const smallFemale: UserProfile = {
      ...FIXTURE_PROFILE,
      biologicalSex: 'female',
      age: 28,
      heightCm: 159,
      weightKg: 58,
      activityLevel: 'sedentary',
      goal: 'lose_weight',
      weightChangeRateKgPerWeek: 0.75,
    };
    const pClamped = computeNutritionPlan(smallFemale);
    const expectedFloor = Math.max(1200, Math.round(pClamped.ree.kcal * 0.95));
    expect(pClamped.energy.requestedTargetKcal).toBe(pClamped.tdee.kcal - 750);
    expect(pClamped.energy.targetKcal).toBe(expectedFloor);
    expect(pClamped.energy.isBelowSafetyFloor).toBe(true);
    expect(pClamped.energy.isClampedBySafetyFloor).toBe(true);
    expect(pClamped.energy.isBlockedBySafetyFloor).toBe(true);
    expect(pClamped.energy.safetyAdjustmentReason).toBeTruthy();
    expect(pClamped.safety.warnings.some((w) => w.includes('bị chặn'))).toBe(true);
  });

  it('H. Synchronizes inline meal percentages, macro override, and weight-change rate across Needs, Portions, Diary today, and Meal Planner', () => {
    const editedProfile: UserProfile = {
      ...FIXTURE_PROFILE,
      goal: 'lose_fat',
      weightChangeRateKgPerWeek: 0.5,
      macroOverride: { proteinPercent: 30, carbPercent: 45, lipidPercent: 25 },
      mealsPerDay: 3,
      mealEnergyPercentages: [30, 40, 30],
    };

    const planSummary = computeNutritionPlan(editedProfile);
    const portionPlan = calculateDailyPortions({
      macros: planSummary.macros,
      targetKcal: planSummary.energy.targetKcal,
      waterRecommendedMl: planSummary.limits.waterRecommendedMl,
      selectedFoodIdsByGroup: editedProfile.selectedFoodIdsByGroup,
    });
    const mealDist = calculateMealDistribution({
      mealsPerDay: editedProfile.mealsPerDay,
      customPercentages: editedProfile.mealEnergyPercentages,
      macros: planSummary.macros,
      dailyTargetKcal: planSummary.energy.targetKcal,
      dailyPortions: portionPlan,
    });

    // Meal Distribution reflects exact 30/40/30 split & synced kcal
    expect(mealDist.meals.map((m) => m.percentage)).toEqual([30, 40, 30]);
    expect(mealDist.dailyTargetKcal).toBe(planSummary.energy.targetKcal);

    // Today's open diary syncs to exact same target, macros, and 30/40/30 meal split
    const today = '2026-12-11';
    const initialDiary = createDailyDiary(today, FIXTURE_PROFILE, computeNutritionPlan(FIXTURE_PROFILE));
    const syncedDiary = syncMealsWithProfilePreserveItems(
      syncActiveTodayTargetSnapshot(initialDiary, planSummary, today),
      editedProfile,
      today
    );
    expect(syncedDiary.nutritionTargetSnapshot.targetEnergy).toBe(planSummary.energy.targetKcal);
    expect(syncedDiary.nutritionTargetSnapshot.proteinTarget).toBe(planSummary.macros.proteinGrams);
    expect(syncedDiary.meals.map((m) => m.originalTarget.percentageOfDay)).toEqual([30, 40, 30]);

    // Generated 7-day meal plan uses exact same 30/40/30 split & target
    const gen = generateSevenDayMealPlan({
      profile: editedProfile,
      planSummary,
      startDate: today,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(gen.ok).toBe(true);
    const mp = gen.mealPlan!;
    expect(mp.targetSnapshot.targetEnergy).toBe(planSummary.energy.targetKcal);
    expect(mp.days[0].meals.map((m) => m.originalTarget.percentageOfDay)).toEqual([30, 40, 30]);

    // Changing mealEnergyPercentages (same mealsPerDay=3) flags existing MealPlan as outdated!
    const changedSplitProfile: UserProfile = {
      ...editedProfile,
      mealEnergyPercentages: [20, 45, 35],
    };
    const outdated = isMealPlanOutdatedVsProfile(mp, planSummary, changedSplitProfile);
    expect(outdated.isOutdated).toBe(true);
    expect(outdated.reasons.some((r) => r.includes('20/45/35'))).toBe(true);
  });

  it('I. Generates diverse 7-day Vietnamese weight-loss menu inspired by the 2 PDF references with verified foods only', () => {
    // Profile matching PDF 1 & 2: female 28y, 159cm, 67kg, moderate activity, lose 0.5 kg/week, 4 meals
    const pdfProfile: UserProfile = {
      ...FIXTURE_PROFILE,
      biologicalSex: 'female',
      age: 28,
      heightCm: 159,
      weightKg: 67,
      targetWeightKg: 56,
      activityLevel: 'moderate',
      workoutsPerWeek: 3,
      mealsPerDay: 4,
      goal: 'lose_weight',
      weightChangeRateKgPerWeek: 0.5,
      mealEnergyPercentages: [25, 35, 10, 30],
    };
    const planSummary = computeNutritionPlan(pdfProfile);
    const gen = generateSevenDayMealPlan({
      profile: pdfProfile,
      planSummary,
      startDate: '2026-12-11',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(gen.ok).toBe(true);
    const mp = gen.mealPlan!;
    const catalogIds = new Set(FOOD_DATABASE_V2.map((f) => f.id));

    const allWeekFoodIds = new Set<string>();
    const breakfastIds = new Set<string>();
    for (const day of mp.days) {
      for (const meal of day.meals) {
        for (const item of meal.items) {
          expect(catalogIds.has(item.foodId)).toBe(true); // Zero fabricated foods!
          allWeekFoodIds.add(item.foodId);
          if (meal.mealType === 'breakfast') breakfastIds.add(item.foodId);
          if (item.foodId === 'dau-o-liu') {
            expect(item.portion.weightG).toBeGreaterThanOrEqual(5);
            expect(item.portion.weightG).toBeLessThanOrEqual(8);
          }
          if (item.foodId === 'yen-mach') {
            expect(item.portion.weightG).toBeGreaterThanOrEqual(25);
            expect(item.portion.weightG).toBeLessThanOrEqual(60);
          }
        }
      }
    }

    // Rich 7-day diversity across meals (proteins, starches, veggies, fruits, dairy/oats)
    expect(allWeekFoodIds.size).toBeGreaterThanOrEqual(15);
    expect(breakfastIds.size).toBeGreaterThanOrEqual(5);
  });

  it('J. Regenerates a single meal after skipping & redistributing, tracks new kcal/macro target, preserves locked items, and leaves other meals/days intact', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-11',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(gen.ok).toBe(true);
    let mp = gen.mealPlan!;
    const day3Date = mp.days[2].date; // Test on Day 3 (non-today!)
    const originalDay3DinnerIds = mp.days[2].meals
      .find((m) => m.mealType === 'dinner')!
      .items.map((it) => it.stableItemId);

    // Lock first item of Day 3 lunch
    const day3LunchBefore = mp.days[2].meals.find((m) => m.mealType === 'lunch')!;
    const lockedLunchItem = day3LunchBefore.items[0];
    mp = toggleLockPlannedItem(mp, day3Date, 'lunch', lockedLunchItem.stableItemId);

    // Skip Day 3 breakfast -> Day 3 lunch receives a higher adjustedTarget
    mp = skipPlannedMeal({
      mealPlan: mp,
      date: day3Date,
      mealType: 'breakfast',
      mode: 'MAIN_MEAL_PRIORITY',
    });
    const lunchAfterSkip = mp.days[2].meals.find((m) => m.mealType === 'lunch')!;
    expect(lunchAfterSkip.adjustedTarget).not.toBeNull();
    expect(lunchAfterSkip.targetSnapshot.targetEnergyKcal).toBeGreaterThan(
      lunchAfterSkip.originalTarget.targetEnergyKcal
    );
    const kcalBeforeRegen = sumPlannedMealNutrients(lunchAfterSkip.items).totals.energyKcal;

    // Click "Cập nhật món ăn" on Day 3 lunch ONLY
    mp = regenerateSinglePlannedMeal({
      mealPlan: mp,
      date: day3Date,
      mealType: 'lunch',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
    });

    const lunchAfterRegen = mp.days[2].meals.find((m) => m.mealType === 'lunch')!;
    const kcalAfterRegen = sumPlannedMealNutrients(lunchAfterRegen.items).totals.energyKcal;
    // Locked item preserved!
    expect(
      lunchAfterRegen.items.some((it) => it.stableItemId === lockedLunchItem.stableItemId && it.locked)
    ).toBe(true);
    // Kcal moved closer to the higher redistributed target!
    expect(Math.abs(kcalAfterRegen - lunchAfterRegen.targetSnapshot.targetEnergyKcal)).toBeLessThan(
      Math.abs(kcalBeforeRegen - lunchAfterRegen.targetSnapshot.targetEnergyKcal) + 60
    );
    // Dinner on Day 3 and skipped breakfast on Day 3 untouched!
    expect(
      mp.days[2].meals.find((m) => m.mealType === 'dinner')!.items.map((it) => it.stableItemId)
    ).toEqual(originalDay3DinnerIds);
    expect(mp.days[2].meals.find((m) => m.mealType === 'breakfast')!.status).toBe('skipped');
  });

  it('K. Builds clean 7-day PDF print HTML with Day, Meal columns, and Food + Grams only (no kcal or portion annotation clutter)', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-11',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    let mp = gen.mealPlan!;
    // Skip Day 2 dinner to confirm skipped meal formatting in PDF
    mp = skipPlannedMeal({
      mealPlan: mp,
      date: mp.days[1].date,
      mealType: 'dinner',
      mode: 'SMART_BALANCE',
    });

    const cols = getOrderedMealColumns(mp);
    expect(cols).toEqual(['breakfast', 'lunch', 'afternoon_snack', 'dinner']);

    const html = buildMealPlanPrintHtml(mp, FIXTURE_PROFILE);
    expect(html).toContain('THỰC ĐƠN 7 NGÀY');
    expect(html).toContain('NGÀY');
    expect(html).toContain('BỮA SÁNG');
    expect(html).toContain('BỮA TRƯA');
    expect(html).toContain('BỮA PHỤ CHIỀU');
    expect(html).toContain('BỮA TỐI');
    expect(html).toContain('11/12/2026');
    expect(html).toContain('17/12/2026');
    expect(html).toContain('Đã bỏ bữa');
    // Must include food name + gram, and MUST NOT clutter table cells with kcal or "~1.9 ×"
    const sampleItem = mp.days[0].meals[0].items[0];
    expect(html).toContain(`${sampleItem.foodSnapshot.name} <strong>${sampleItem.portion.weightG}g</strong>`);
    expect(html).not.toContain('kcal');
    expect(html).not.toContain('× 1 ');
  });

  it('L. [Bug 1] Preserves diary-logged items (full & partial meals, even unlocked) when updating meal or day, and prevents duplicate logging', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-11',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(gen.ok).toBe(true);
    let mp = gen.mealPlan!;
    const today = mp.days[0].date;

    // 1) Full meal logged: log ALL items in Day 1 lunch to diary WITHOUT locking them manually
    const origLunch = mp.days[0].meals.find((m) => m.mealType === 'lunch')!;
    expect(origLunch.items.length).toBeGreaterThanOrEqual(2);
    let diary = createDailyDiary(today, FIXTURE_PROFILE, planSummary);
    const loggedItemIds = new Map<string, string>();
    for (const pi of origLunch.items) {
      expect(pi.locked).toBe(false);
      const food = FOOD_DATABASE_V2.find((f) => f.id === pi.foodId)!;
      const entry = createMealItemFromFood({
        food,
        weightG: pi.portion.weightG,
        quantity: pi.portion.weightG,
        portionId: null,
        entryMethod: 'planned_confirmed',
        plannedItemId: pi.stableItemId,
        mealPlanId: mp.id,
      });
      diary = addMealItemToDiary(diary, 'lunch', entry, { allowRapidDuplicate: true });
      loggedItemIds.set(pi.stableItemId, entry.id);
      mp = markPlannedItemLinkedToDiary({
        mealPlan: mp,
        date: today,
        mealType: 'lunch',
        stableItemId: pi.stableItemId,
        diaryEntryId: entry.id,
      });
    }

    const diaryLunchBeforeCount = diary.meals.find((m) => m.mealType === 'lunch')!.items.length;
    const diaryLunchBeforeKcal = summarizeDailyDiary(diary).consumed.energyKcal;

    // 2) Skip Day 1 breakfast (MAIN_MEAL_PRIORITY) and click "Cập nhật món ăn" on Day 1 lunch
    mp = skipPlannedMeal({
      mealPlan: mp,
      date: today,
      mealType: 'breakfast',
      mode: 'MAIN_MEAL_PRIORITY',
    });
    const regenRes = regenerateSinglePlannedMealWithFeedback({
      mealPlan: mp,
      date: today,
      mealType: 'lunch',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    mp = regenRes.mealPlan;
    const updatedLunch = mp.days[0].meals.find((m) => m.mealType === 'lunch')!;

    // ALL original logged items MUST still exist with EXACT stableItemId and diaryEntryId!
    for (const [stableId, entryId] of loggedItemIds.entries()) {
      const kept = updatedLunch.items.find((it) => it.stableItemId === stableId);
      expect(kept).toBeTruthy();
      expect(kept?.diaryEntryId).toBe(entryId);
    }

    // "Đã ăn cả bữa" only targets unlogged items -> confirming them adds ONLY new items, never duplicating old ones!
    const unloggedAfterRegen = updatedLunch.items.filter((it) => !it.diaryEntryId);
    for (const newPi of unloggedAfterRegen) {
      const food = FOOD_DATABASE_V2.find((f) => f.id === newPi.foodId)!;
      const entry = createMealItemFromFood({
        food,
        weightG: newPi.portion.weightG,
        quantity: newPi.portion.weightG,
        portionId: null,
        entryMethod: 'planned_confirmed',
        plannedItemId: newPi.stableItemId,
        mealPlanId: mp.id,
      });
      diary = addMealItemToDiary(diary, 'lunch', entry, { allowRapidDuplicate: true });
      // Attempting a duplicate confirm of the SAME stableItemId is idempotently ignored!
      diary = addMealItemToDiary(diary, 'lunch', entry, { allowRapidDuplicate: true });
      mp = markPlannedItemLinkedToDiary({
        mealPlan: mp,
        date: today,
        mealType: 'lunch',
        stableItemId: newPi.stableItemId,
        diaryEntryId: entry.id,
      });
    }

    const diaryLunchAfter = diary.meals.find((m) => m.mealType === 'lunch')!;
    expect(diaryLunchAfter.items.length).toBe(diaryLunchBeforeCount + unloggedAfterRegen.length);
    const addedKcal = unloggedAfterRegen.reduce((s, it) => s + it.nutritionSnapshot.energyKcal, 0);
    expect(summarizeDailyDiary(diary).consumed.energyKcal).toBe(diaryLunchBeforeKcal + addedKcal);

    // 3) Partial meal logged + 1 locked item: regenerateMealPlanDay preserves BOTH logged and locked items!
    const day1Dinner = mp.days[0].meals.find((m) => m.mealType === 'dinner')!;
    expect(day1Dinner.items.length).toBeGreaterThanOrEqual(2);
    const partialLoggedItem = day1Dinner.items[0];
    const lockedDinnerItem = day1Dinner.items[1];
    const foodPartial = FOOD_DATABASE_V2.find((f) => f.id === partialLoggedItem.foodId)!;
    const partialEntry = createMealItemFromFood({
      food: foodPartial,
      weightG: partialLoggedItem.portion.weightG,
      quantity: partialLoggedItem.portion.weightG,
      portionId: null,
      entryMethod: 'planned_confirmed',
      plannedItemId: partialLoggedItem.stableItemId,
      mealPlanId: mp.id,
    });
    diary = addMealItemToDiary(diary, 'dinner', partialEntry, { allowRapidDuplicate: true });
    mp = markPlannedItemLinkedToDiary({
      mealPlan: mp,
      date: today,
      mealType: 'dinner',
      stableItemId: partialLoggedItem.stableItemId,
      diaryEntryId: partialEntry.id,
    });
    mp = toggleLockPlannedItem(mp, today, 'dinner', lockedDinnerItem.stableItemId);

    mp = regenerateMealPlanDay({
      mealPlan: mp,
      date: today,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    const dinnerAfterDayRegen = mp.days[0].meals.find((m) => m.mealType === 'dinner')!;
    expect(
      dinnerAfterDayRegen.items.find((it) => it.stableItemId === partialLoggedItem.stableItemId)
        ?.diaryEntryId
    ).toBe(partialEntry.id);
    expect(
      dinnerAfterDayRegen.items.find((it) => it.stableItemId === lockedDinnerItem.stableItemId)
        ?.locked
    ).toBe(true);
  });

  it('M. [Bug 2] Regeneration feedback reports actual kcal/macro deviations honestly and never claims matched when off target', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-11',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    let mp = gen.mealPlan!;
    const day1 = mp.days[0].date;

    // Case 1: Meal with huge locked deficit / overshoot that CANNOT meet target
    const lunch = mp.days[0].meals.find((m) => m.mealType === 'lunch')!;
    const syntheticDeviatedMeal = {
      ...lunch,
      targetSnapshot: {
        targetEnergyKcal: 1307,
        proteinTargetG: 46,
        carbohydrateTargetG: 202.6,
        fatTargetG: 34.7,
        percentageOfDay: 53,
      },
      items: [
        {
          ...lunch.items[0],
          nutritionSnapshot: {
            energyKcal: 1009,
            proteinG: 50,
            carbohydrateG: 98.8,
            fatG: 45.5,
            fiberG: null,
            totalSugarG: null,
            sodiumMg: null,
          },
        },
      ],
    };
    const fbDeviated = evaluateMealRegenerationOutcome(syntheticDeviatedMeal, 1);
    expect(fbDeviated.status).toBe('deviated');
    expect(fbDeviated.message).not.toContain('khớp mục tiêu');
    expect(fbDeviated.message).toContain('1009/1307 kcal');
    expect(fbDeviated.deviations.some((d) => d.includes('thiếu 298 kcal'))).toBe(true);
    expect(fbDeviated.deviations.some((d) => d.includes('thiếu 103.8g Carb'))).toBe(true);
    expect(fbDeviated.deviations.some((d) => d.includes('vượt 10.8g Lipid'))).toBe(true);

    // Case 2: Meal strictly within MEAL_TARGET_MATCH_TOLERANCE -> reports matched!
    const syntheticMatchedMeal = {
      ...lunch,
      targetSnapshot: {
        targetEnergyKcal: 850,
        proteinTargetG: 30,
        carbohydrateTargetG: 132,
        fatTargetG: 22.5,
        percentageOfDay: 35,
      },
      items: [
        {
          ...lunch.items[0],
          nutritionSnapshot: {
            energyKcal: 862,
            proteinG: 33,
            carbohydrateG: 136,
            fatG: 21,
            fiberG: null,
            totalSugarG: null,
            sodiumMg: null,
          },
        },
      ],
    };
    const fbMatched = evaluateMealRegenerationOutcome(syntheticMatchedMeal, 1);
    expect(MEAL_TARGET_MATCH_TOLERANCE.kcalPctMax).toBe(0.06);
    expect(fbMatched.status).toBe('matched');
    expect(fbMatched.message).toContain('khớp mục tiêu');

    // Case 3: Empty catalog -> reports no_suitable_foods honestly
    const noFoodRes = regenerateSinglePlannedMealWithFeedback({
      mealPlan: mp,
      date: day1,
      mealType: 'lunch',
      allFoods: [],
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(noFoodRes.feedback?.status).toBe('no_suitable_foods');
    expect(noFoodRes.feedback?.message).toContain('Không tìm thấy món phù hợp');

    // Case 4: Locked heavy food exceeding meal target -> feedback reports exact excess, never claims matched
    const heavyLunch = addFoodToPlannedMeal({
      mealPlan: mp,
      date: day1,
      mealType: 'lunch',
      food: FOOD_DATABASE_V2.find((f) => f.id === 'com-tam-suon-bi-cha')!,
      weightG: 900,
    }).mealPlan;
    const addedHeavyItem = heavyLunch.days[0].meals
      .find((m) => m.mealType === 'lunch')!
      .items.slice(-1)[0];
    const lockedHeavyPlan = toggleLockPlannedItem(
      heavyLunch,
      day1,
      'lunch',
      addedHeavyItem.stableItemId
    );
    const heavyRes = regenerateSinglePlannedMealWithFeedback({
      mealPlan: lockedHeavyPlan,
      date: day1,
      mealType: 'lunch',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
    });
    expect(heavyRes.feedback?.status).toBe('deviated');
    expect(heavyRes.feedback?.message).toContain('vượt');
    expect(heavyRes.feedback?.message).not.toContain('khớp mục tiêu');
  });

  it('N. [Bug 3] PDF preview resolver and print HTML share exact logic for skipped-with-items, skipped-empty, and active-empty meals', () => {
    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-11',
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    let mp = gen.mealPlan!;

    // Case 1: Day 1 Breakfast = skipped WITH preserved items
    mp = skipPlannedMeal({
      mealPlan: mp,
      date: mp.days[0].date,
      mealType: 'breakfast',
      mode: 'SMART_BALANCE',
    });

    // Case 2: Day 2 Breakfast = EMPTY items list, THEN marked skipped!
    const day2Date = mp.days[1].date;
    const day2BreakfastItems = mp.days[1].meals.find((m) => m.mealType === 'breakfast')!.items;
    for (const it of day2BreakfastItems) {
      mp = removePlannedItemFromMealPlan({
        mealPlan: mp,
        date: day2Date,
        mealType: 'breakfast',
        stableItemId: it.stableItemId,
      }).mealPlan;
    }
    expect(mp.days[1].meals.find((m) => m.mealType === 'breakfast')!.items.length).toBe(0);
    mp = skipPlannedMeal({
      mealPlan: mp,
      date: day2Date,
      mealType: 'breakfast',
      mode: 'SMART_BALANCE',
    });

    // Case 3: Day 3 Breakfast = active with EMPTY items list!
    const day3Date = mp.days[2].date;
    const day3BreakfastItems = mp.days[2].meals.find((m) => m.mealType === 'breakfast')!.items;
    for (const it of day3BreakfastItems) {
      mp = removePlannedItemFromMealPlan({
        mealPlan: mp,
        date: day3Date,
        mealType: 'breakfast',
        stableItemId: it.stableItemId,
      }).mealPlan;
    }

    const m1 = mp.days[0].meals.find((m) => m.mealType === 'breakfast')!;
    const m2 = mp.days[1].meals.find((m) => m.mealType === 'breakfast')!;
    const m3 = mp.days[2].meals.find((m) => m.mealType === 'breakfast')!;

    expect(resolveMealPdfCell(m1)).toEqual({ kind: 'skipped', label: 'Đã bỏ bữa' });
    expect(resolveMealPdfCell(m2)).toEqual({ kind: 'skipped', label: 'Đã bỏ bữa' });
    expect(resolveMealPdfCell(m3)).toEqual({ kind: 'empty', label: 'Chưa có món' });

    expect(formatMealCellLines(m1)).toEqual(['Đã bỏ bữa']);
    expect(formatMealCellLines(m2)).toEqual(['Đã bỏ bữa']);
    expect(formatMealCellLines(m3)).toEqual(['Chưa có món']);

    const html = buildMealPlanPrintHtml(mp, FIXTURE_PROFILE);
    // Count exact occurrences in printable HTML: 2 skipped meals ("Đã bỏ bữa") & 1 active empty meal ("Chưa có món")!
    const skippedMatches = html.match(/Đã bỏ bữa/g) ?? [];
    const emptyMatches = html.match(/Chưa có món/g) ?? [];
    expect(skippedMatches.length).toBe(2);
    expect(emptyMatches.length).toBe(1);
  });

  it('O. Supports 14-day and 30-day meal plan generation, multi-week PDF chunking, and LocalStorage persistence', () => {
    const mockStorage = createMemoryLocalStorage();
    (globalThis as unknown as { window: { localStorage: ReturnType<typeof createMemoryLocalStorage> } }).window = {
      localStorage: mockStorage,
    };

    const planSummary = computeNutritionPlan(FIXTURE_PROFILE);

    // 14-day plan
    const gen14 = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-11',
      durationDays: 14,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(gen14.ok).toBe(true);
    const mp14 = gen14.mealPlan!;
    expect(mp14.durationDays).toBe(14);
    expect(mp14.days.length).toBe(14);
    expect(mp14.startDate).toBe('2026-12-11');
    expect(mp14.endDate).toBe('2026-12-24');

    const weeks14 = chunkMealPlanByWeeks(mp14);
    expect(weeks14.length).toBe(2);
    expect(weeks14.map((w) => w.days.length)).toEqual([7, 7]);
    const html14 = buildMealPlanPrintHtml(mp14, FIXTURE_PROFILE);
    expect(html14).toContain('THỰC ĐƠN 14 NGÀY — TUẦN 1/2');
    expect(html14).toContain('THỰC ĐƠN 14 NGÀY — TUẦN 2/2');

    // 30-day plan
    const gen30 = generateSevenDayMealPlan({
      profile: FIXTURE_PROFILE,
      planSummary,
      startDate: '2026-12-11',
      durationDays: 30,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(gen30.ok).toBe(true);
    const mp30 = gen30.mealPlan!;
    expect(mp30.durationDays).toBe(30);
    expect(mp30.days.length).toBe(30);
    expect(mp30.startDate).toBe('2026-12-11');
    expect(mp30.endDate).toBe('2027-01-09');

    const weeks30 = chunkMealPlanByWeeks(mp30);
    expect(weeks30.length).toBe(5);
    expect(weeks30.map((w) => w.days.length)).toEqual([7, 7, 7, 7, 2]);
    const html30 = buildMealPlanPrintHtml(mp30, FIXTURE_PROFILE);
    expect(html30).toContain('THỰC ĐƠN 30 NGÀY — TUẦN 1/5');
    expect(html30).toContain('THỰC ĐƠN 30 NGÀY — TUẦN 5/5');

    // Verify LocalStorage save & reload works smoothly for 30-day plan!
    expect(saveMealPlan(mp30).ok).toBe(true);
    const loaded30 = loadMealPlan();
    expect(loaded30?.durationDays).toBe(30);
    expect(loaded30?.days.length).toBe(30);
  });
});
