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
  findMatchingManualDiaryItems,
  generateSevenDayMealPlan,
  getSwapCandidatesForPlannedItem,
  isMealPlanOutdatedVsProfile,
  markPlannedItemLinkedToDiary,
  reconcileMealPlanWithDiaries,
  regenerateMealPlanDay,
  regenerateSinglePlannedMeal,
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
  getOrderedMealColumns,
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

    // Safety floor clamp check: smaller female profile with sedentary activity selecting -750 kcal/day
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
    expect(pClamped.energy.targetKcal).toBe(expectedFloor);
    expect(pClamped.energy.isClampedBySafetyFloor).toBe(true);
    expect(pClamped.energy.safetyAdjustmentReason).toBeTruthy();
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
});
