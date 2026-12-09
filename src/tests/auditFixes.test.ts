import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import { matchesDietaryAndAllergyConstraints } from '../lib/diary/dietaryFilter';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
  duplicateMealItemInDiary,
  skipMealInDiary,
  summarizeDailyDiary,
} from '../lib/diary/diaryEngine';
import { buildHistoryReport } from '../lib/diary/historyEngine';
import { generateFoodRecommendations } from '../lib/diary/recommendationEngine';
import {
  applyRedistributionToDiary,
  computeMealRedistribution,
} from '../lib/diary/redistributionEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import { DEFAULT_USER_PROFILE, loadUserProfile, saveUserProfile } from '../services/storage';
import {
  exportAllDataJson,
  exportDiariesToCsv,
  loadDiaries,
  loadFoodPreferences,
  saveDiaries,
  saveFoodPreferences,
  validateAndImportDataJson,
} from '../services/storageV2';
import { DailyDiary, UserFoodPreferences } from '../types/diary';
import { UserProfile } from '../types/user';

const BASE_PROFILE: UserProfile = {
  ...DEFAULT_USER_PROFILE,
  name: 'Audit Tester',
  age: 28,
  biologicalSex: 'male',
  heightCm: 172,
  weightKg: 68,
  targetWeightKg: 68,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4,
  goal: 'maintain',
  specialCondition: 'none',
};

function createMockLocalStorage() {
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
    key: (i: number) => Array.from(store.keys())[i] ?? null,
    get length() {
      return store.size;
    },
  };
}

describe('P1: Unified dietary & allergy filtering across both engines', () => {
  const plan = computeNutritionPlan(BASE_PROFILE);

  it('filters vegetarian foods consistently across Food Recommendation & Smart Meal Redistribution', () => {
    const prefs: UserFoodPreferences = {
      favoriteFoodIds: [],
      recentFoodIds: [],
      excludedFoodIds: [],
      dietaryPreferences: ['vegetarian'],
    };

    const chicken = getFoodV2ById('uc-ga-luoc-chin')!;
    const salmon = getFoodV2ById('ca-hoi-ap-chao')!;
    const phoBo = getFoodV2ById('pho-bo-tai-chin')!;
    const tofu = getFoodV2ById('dau-phu-trang')!;
    const rauMuong = getFoodV2ById('rau-muong-xao-toi')!;

    expect(matchesDietaryAndAllergyConstraints(chicken, prefs)).toBe(false);
    expect(matchesDietaryAndAllergyConstraints(salmon, prefs)).toBe(false);
    expect(matchesDietaryAndAllergyConstraints(phoBo, prefs)).toBe(false);
    expect(matchesDietaryAndAllergyConstraints(tofu, prefs)).toBe(true);
    expect(matchesDietaryAndAllergyConstraints(rauMuong, prefs)).toBe(true);

    const diary = createDailyDiary('2026-12-09', BASE_PROFILE, plan);
    const summary = summarizeDailyDiary(diary);
    const recs = generateFoodRecommendations({
      foods: FOOD_DATABASE_V2,
      targetKcal: diary.nutritionTargetSnapshot.targetEnergy,
      targetProteinG: diary.nutritionTargetSnapshot.proteinTarget,
      targetCarbG: diary.nutritionTargetSnapshot.carbohydrateTarget,
      targetFatG: diary.nutritionTargetSnapshot.fatTarget,
      consumedKcal: summary.consumed.energyKcal,
      consumedProteinG: summary.consumed.proteinG ?? 0,
      consumedCarbG: summary.consumed.carbohydrateG ?? 0,
      consumedFatG: summary.consumed.fatG ?? 0,
      remainingMealsCount: 4,
      goal: BASE_PROFILE.goal,
      favoriteFoodIds: prefs.favoriteFoodIds,
      excludedFoodIds: prefs.excludedFoodIds,
      dietaryPreferences: prefs.dietaryPreferences,
    });
    expect(recs.recommendations.length).toBeGreaterThan(0);
    for (const r of recs.recommendations) {
      const f = getFoodV2ById(r.foodId)!;
      expect(matchesDietaryAndAllergyConstraints(f, prefs)).toBe(true);
    }

    const redist = computeMealRedistribution(diary, {
      mode: 'SMART_BALANCE',
      foods: FOOD_DATABASE_V2,
      favoriteFoodIds: prefs.favoriteFoodIds,
      excludedFoodIds: prefs.excludedFoodIds,
      dietaryPreferences: prefs.dietaryPreferences,
    });
    const allRedistRecs = Object.values(redist.recommendedFoods).flat();
    expect(allRedistRecs.length).toBeGreaterThan(0);
    for (const r of allRedistRecs) {
      const f = getFoodV2ById(r.foodId)!;
      expect(matchesDietaryAndAllergyConstraints(f, prefs)).toBe(true);
    }
  });

  it('blocks dairy, seafood, egg, nut allergies and explicitly excludedFoodIds', () => {
    const allPrefs: UserFoodPreferences = {
      favoriteFoodIds: [],
      recentFoodIds: [],
      excludedFoodIds: ['dau-phu-trang', 'com-trang'],
      dietaryPreferences: ['dairy_free', 'seafood_free', 'egg_free', 'nut_free'],
    };

    const bannedIds = [
      'sua-tuoi-khong-duong',
      'sua-chua-khong-duong',
      'whey-protein-powder',
      'ca-hoi-ap-chao',
      'nuoc-mam',
      'trung-ga-luoc',
      'thit-kho-trung',
      'lac-rang',
      'hanh-nhan-rang',
      'dau-phu-trang',
      'com-trang',
    ];
    for (const id of bannedIds) {
      const food = getFoodV2ById(id);
      if (food) {
        expect(matchesDietaryAndAllergyConstraints(food, allPrefs)).toBe(false);
      }
    }

    const diary = createDailyDiary('2026-12-09', BASE_PROFILE, plan);
    const summary = summarizeDailyDiary(diary);
    const recs = generateFoodRecommendations({
      foods: FOOD_DATABASE_V2,
      targetKcal: diary.nutritionTargetSnapshot.targetEnergy,
      targetProteinG: diary.nutritionTargetSnapshot.proteinTarget,
      targetCarbG: diary.nutritionTargetSnapshot.carbohydrateTarget,
      targetFatG: diary.nutritionTargetSnapshot.fatTarget,
      consumedKcal: summary.consumed.energyKcal,
      consumedProteinG: summary.consumed.proteinG ?? 0,
      consumedCarbG: summary.consumed.carbohydrateG ?? 0,
      consumedFatG: summary.consumed.fatG ?? 0,
      remainingMealsCount: 4,
      goal: BASE_PROFILE.goal,
      excludedFoodIds: allPrefs.excludedFoodIds,
      dietaryPreferences: allPrefs.dietaryPreferences,
    });
    for (const r of recs.recommendations) {
      const f = getFoodV2ById(r.foodId)!;
      expect(matchesDietaryAndAllergyConstraints(f, allPrefs)).toBe(true);
      expect(allPrefs.excludedFoodIds).not.toContain(r.foodId);
    }
  });
});

describe('P2: Storage JSON Export/Import, legacy migration & CSV export', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    const mockStorage = createMockLocalStorage();
    (globalThis as { window?: unknown }).window = { localStorage: mockStorage };
  });

  afterEach(() => {
    if (originalWindow === undefined) {
      delete (globalThis as { window?: unknown }).window;
    } else {
      (globalThis as { window?: unknown }).window = originalWindow;
    }
  });

  it('round-trips full backup via exportAllDataJson and validateAndImportDataJson', () => {
    const plan = computeNutritionPlan(BASE_PROFILE);
    const rice = getFoodV2ById('com-trang')!;
    let diary = createDailyDiary('2026-12-08', BASE_PROFILE, plan);
    const riceItem = createMealItemFromFood({
      food: rice,
      weightG: 200,
      quantity: 200,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'lunch', riceItem);

    saveUserProfile({ ...BASE_PROFILE, name: 'Hao Backup' });
    saveDiaries({ '2026-12-08': diary });
    saveFoodPreferences({
      favoriteFoodIds: ['com-trang'],
      recentFoodIds: ['com-trang'],
      excludedFoodIds: ['nuoc-mam'],
      dietaryPreferences: ['seafood_free'],
    });

    const exported = exportAllDataJson();
    expect(exported).toContain('Hao Backup');

    // Wipe storage and restore from JSON
    (globalThis as unknown as { window: { localStorage: { clear: () => void } } }).window.localStorage.clear();
    const res = validateAndImportDataJson(exported);
    expect(res.ok).toBe(true);
    expect(loadUserProfile().name).toBe('Hao Backup');
    expect(
      loadDiaries()['2026-12-08'].meals.find((m) => m.mealType === 'lunch')?.items
    ).toHaveLength(1);
    expect(loadFoodPreferences().dietaryPreferences).toEqual(['seafood_free']);
    expect(loadFoodPreferences().excludedFoodIds).toEqual(['nuoc-mam']);
  });

  it('migrates legacy v2.0.0 diary records missing status/originalTarget/plannedItems on import', () => {
    const legacyPayload = JSON.stringify({
      schemaVersion: '2.0.0',
      profile: BASE_PROFILE,
      diaries: {
        '2026-12-01': {
          id: 'diary_2026-12-01',
          date: '2026-12-01',
          timezone: 'Asia/Ho_Chi_Minh',
          profileId: 'default',
          nutritionTargetSnapshot: {
            bmi: 23,
            ree: 1640,
            tdee: 2446,
            targetEnergy: 2446,
            proteinTarget: 120,
            carbohydrateTarget: 330,
            fatTarget: 72,
            goalType: 'maintain',
            formulaVersion: '1.0',
          },
          meals: [
            {
              id: 'meal_breakfast',
              mealType: 'breakfast',
              label: 'Bữa sáng',
              targetSnapshot: {
                targetEnergyKcal: 612,
                proteinTargetG: 30,
                carbohydrateTargetG: 83,
                fatTargetG: 18,
                percentageOfDay: 25,
              },
              items: [
                {
                  id: 'legacy_item_1',
                  foodId: 'com-trang-chin',
                  foodNameSnapshot: 'Cơm trắng (nấu chín)',
                  foodDataVersion: '2.0',
                  preparationStateSnapshot: 'cooked',
                  quantity: 150,
                  portionId: null,
                  weightG: 150,
                  nutrientsSnapshot: {
                    energyKcal: 195,
                    proteinG: 4.1,
                    carbohydrateG: 42.3,
                    fatG: 0.5,
                    fiberG: 0.6,
                    totalSugarG: 0.2,
                    sodiumMg: 2,
                  },
                  entryMethod: 'search',
                  createdAt: '2026-12-01T07:00:00Z',
                  updatedAt: '2026-12-01T07:00:00Z',
                },
              ],
            },
          ],
          isComplete: false,
          createdAt: '2026-12-01T07:00:00Z',
          updatedAt: '2026-12-01T07:00:00Z',
        },
      },
    });

    const res = validateAndImportDataJson(legacyPayload);
    expect(res.ok).toBe(true);
    const migrated = loadDiaries()['2026-12-01'];
    expect(migrated.redistributionMode).toBe('SMART_BALANCE');
    expect(migrated.meals[0].status).toBe('IN_PROGRESS');
    expect(migrated.meals[0].originalTarget.targetEnergyKcal).toBe(612);
    expect(migrated.meals[0].plannedItems).toEqual([]);
  });

  it('rejects corrupted JSON and missing required fields cleanly', () => {
    expect(validateAndImportDataJson('{broken-json').ok).toBe(false);
    expect(validateAndImportDataJson(JSON.stringify({ diaries: {} })).ok).toBe(false);
    expect(validateAndImportDataJson(JSON.stringify({ profile: BASE_PROFILE })).ok).toBe(false);
  });

  it('exports CSV with UTF-8 BOM and Vietnamese diacritics intact', () => {
    const plan = computeNutritionPlan(BASE_PROFILE);
    const rice = getFoodV2ById('com-trang')!;
    let diary = createDailyDiary('2026-12-08', BASE_PROFILE, plan);
    const riceItem = createMealItemFromFood({
      food: rice,
      weightG: 100,
      quantity: 100,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'breakfast', riceItem);

    const csv = exportDiariesToCsv({ '2026-12-08': diary });
    expect(csv.startsWith('\uFEFF')).toBe(true);
    expect(csv).toContain('Bữa sáng');
    expect(csv).toContain('Cơm trắng');
  });
});

describe('P2: Per-item duplication, History meal distribution, High-BMI gain_muscle & Main-meal delta', () => {
  const plan = computeNutritionPlan(BASE_PROFILE);

  it('duplicates a logged meal item cleanly without hitting the 2s rapid-add guard', () => {
    const egg = getFoodV2ById('trung-ga-luoc')!;
    let diary = createDailyDiary('2026-12-09', BASE_PROFILE, plan);
    const eggItem = createMealItemFromFood({
      food: egg,
      weightG: 50,
      quantity: 50,
      portionId: null,
      entryMethod: 'search',
    });
    diary = addMealItemToDiary(diary, 'breakfast', eggItem);
    const itemId = diary.meals.find((m) => m.mealType === 'breakfast')!.items[0].id;
    const singleKcal = summarizeDailyDiary(diary).consumed.energyKcal;

    const duplicated = duplicateMealItemInDiary(diary, 'breakfast', itemId);
    const breakfastItems = duplicated.meals.find((m) => m.mealType === 'breakfast')!.items;
    expect(breakfastItems).toHaveLength(2);
    expect(breakfastItems[0].id).not.toBe(breakfastItems[1].id);
    expect(breakfastItems[1].entryMethod).toBe('copied');
    expect(summarizeDailyDiary(duplicated).consumed.energyKcal).toBe(singleKcal * 2);
  });

  it('computes mealDistributionAvg in buildHistoryReport with accurate averages & ~100% shares', () => {
    const rice = getFoodV2ById('com-trang')!;
    const chicken = getFoodV2ById('uc-ga-luoc-chin')!;

    let day1 = createDailyDiary('2026-12-07', BASE_PROFILE, plan);
    day1 = addMealItemToDiary(
      day1,
      'breakfast',
      createMealItemFromFood({ food: rice, weightG: 150, quantity: 150, portionId: null, entryMethod: 'search' })
    );
    day1 = addMealItemToDiary(
      day1,
      'lunch',
      createMealItemFromFood({ food: chicken, weightG: 200, quantity: 200, portionId: null, entryMethod: 'search' })
    );

    let day2 = createDailyDiary('2026-12-08', BASE_PROFILE, plan);
    day2 = addMealItemToDiary(
      day2,
      'breakfast',
      createMealItemFromFood({ food: rice, weightG: 250, quantity: 250, portionId: null, entryMethod: 'search' })
    );
    day2 = addMealItemToDiary(
      day2,
      'dinner',
      createMealItemFromFood({ food: chicken, weightG: 150, quantity: 150, portionId: null, entryMethod: 'search' })
    );

    const diaries: Record<string, DailyDiary> = {
      '2026-12-07': day1,
      '2026-12-08': day2,
    };

    const report = buildHistoryReport(diaries, '2026-12-07', '2026-12-08');
    expect(report.mealDistributionAvg.length).toBe(3);
    const totalShare = report.mealDistributionAvg.reduce((s, x) => s + x.sharePct, 0);
    expect(totalShare).toBeGreaterThan(99.5);
    expect(totalShare).toBeLessThanOrEqual(100.5);
    expect(
      report.mealDistributionAvg.find((m) => m.mealType === 'breakfast')?.avgKcal
    ).toBeGreaterThan(0);
  });

  it('blocks gain_muscle calorie surplus when BMI >= 27.5 and falls back to maintenance', () => {
    const highBmiProfile: UserProfile = {
      ...BASE_PROFILE,
      heightCm: 170,
      weightKg: 85, // BMI ~ 29.4 >= 27.5
      targetWeightKg: 90,
      goal: 'gain_muscle',
    };
    const highBmiPlan = computeNutritionPlan(highBmiProfile);
    expect(highBmiPlan.bmi.value).toBeGreaterThanOrEqual(27.5);
    expect(highBmiPlan.energy.deltaKcal).toBe(0);
    expect(highBmiPlan.energy.targetKcal).toBe(highBmiPlan.tdee.kcal);
    expect(highBmiPlan.safety.blockWeightChangeGoal).toBe(true);
    expect(
      highBmiPlan.safety.warnings.some((w) => w.includes('tăng cân/tăng cơ'))
    ).toBe(true);
  });

  it('provides a main-meal delta hint when a recommended food is already logged in an IN_PROGRESS main meal', () => {
    const chicken = getFoodV2ById('uc-ga-luoc-chin')!;
    let diary = createDailyDiary('2026-12-09', BASE_PROFILE, plan);
    diary = addMealItemToDiary(
      diary,
      'lunch',
      createMealItemFromFood({ food: chicken, weightG: 40, quantity: 40, portionId: null, entryMethod: 'search' })
    );

    const redist = computeMealRedistribution(diary, {
      mode: 'SMART_BALANCE',
      foods: FOOD_DATABASE_V2,
      favoriteFoodIds: ['uc-ga-luoc-chin'],
      excludedFoodIds: [],
      dietaryPreferences: [],
    });

    const lunchRecs = redist.recommendedFoods['lunch'] ?? [];
    const chickenRec = lunchRecs.find((r) => r.foodId === 'uc-ga-luoc-chin');
    expect(chickenRec).toBeDefined();
    expect(chickenRec!.actionHint).toContain('Tăng thêm +');
    expect(chickenRec!.reason).toContain('Điều chỉnh tăng khẩu phần');
  });

  it('strictly honors custom slider percentages without silently overflowing capped snack excess into dinner', () => {
    let diary = createDailyDiary('2026-12-09', BASE_PROFILE, plan);
    // Skip breakfast and lunch -> 2 meals left: afternoon_snack (capped ~520) and dinner
    diary = skipMealInDiary(diary, 'breakfast');
    diary = skipMealInDiary(diary, 'lunch');

    const at40 = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: { afternoon_snack: 40, dinner: 60 },
    });
    const at70 = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: { afternoon_snack: 70, dinner: 30 },
    });
    const at90 = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: { afternoon_snack: 90, dinner: 10 },
    });

    const d40 = at40.redistribution!.adjustedDistribution.dinner;
    const d70 = at70.redistribution!.adjustedDistribution.dinner;
    const d90 = at90.redistribution!.adjustedDistribution.dinner;

    // Dinner kcal and P/C/L MUST decrease monotonically as its slider drops 60% -> 30% -> 10%
    expect(d70.targetEnergyKcal).toBeLessThan(d40.targetEnergyKcal);
    expect(d90.targetEnergyKcal).toBeLessThan(d70.targetEnergyKcal);
    expect(d70.proteinTargetG).toBeLessThan(d40.proteinTargetG);
    expect(d90.proteinTargetG).toBeLessThan(d70.proteinTargetG);
    expect(d70.carbohydrateTargetG).toBeLessThan(d40.carbohydrateTargetG);
    expect(d90.carbohydrateTargetG).toBeLessThan(d70.carbohydrateTargetG);
    expect(d70.fatTargetG).toBeLessThan(d40.fatTargetG);
    expect(d90.fatTargetG).toBeLessThan(d70.fatTargetG);

    // Meal card adjustedTarget must stay strictly synced with redistribution table
    const dinnerCard70 = at70.meals.find((m) => m.mealType === 'dinner')!.adjustedTarget!;
    expect(dinnerCard70.proteinTargetG).toBe(d70.proteinTargetG);
    expect(dinnerCard70.carbohydrateTargetG).toBe(d70.carbohydrateTargetG);
    expect(dinnerCard70.fatTargetG).toBe(d70.fatTargetG);

    // Excess above snack cap is reported cleanly in unallocatedNutrients
    expect(at70.redistribution!.unallocatedNutrients.energyKcal).toBeGreaterThan(0);
  });

  it('3-meal plan skipping breakfast updates BOTH lunch and dinner kcal & P/C/L across SMART_BALANCE and CUSTOM_DISTRIBUTION sliders', () => {
    const threeMealProfile: UserProfile = {
      ...BASE_PROFILE,
      mealsPerDay: 3,
    };
    const threePlan = computeNutritionPlan(threeMealProfile);
    let diary = createDailyDiary('2026-12-09', threeMealProfile, threePlan);
    diary = skipMealInDiary(diary, 'breakfast');

    const smart = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'SMART_BALANCE',
    });
    // Default 3-meal lunch (40%) > dinner (35%) must NOT be flattened to 50/50
    expect(smart.redistribution!.adjustedDistribution.lunch.targetEnergyKcal).toBeGreaterThan(
      smart.redistribution!.adjustedDistribution.dinner.targetEnergyKcal
    );

    const custom58 = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: { lunch: 58, dinner: 42 },
    });
    const custom42 = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: { lunch: 42, dinner: 58 },
    });
    const custom75 = applyRedistributionToDiary(diary, {
      foods: FOOD_DATABASE_V2,
      mode: 'CUSTOM_DISTRIBUTION',
      customPercentages: { lunch: 75, dinner: 25 },
    });

    // Both lunch and dinner kcal + P/C/L change between 58/42 and 42/58
    const l58 = custom58.redistribution!.adjustedDistribution.lunch;
    const d58 = custom58.redistribution!.adjustedDistribution.dinner;
    const l42 = custom42.redistribution!.adjustedDistribution.lunch;
    const d42 = custom42.redistribution!.adjustedDistribution.dinner;
    const d75 = custom75.redistribution!.adjustedDistribution.dinner;

    expect(l58.targetEnergyKcal).toBeGreaterThan(l42.targetEnergyKcal);
    expect(l58.proteinTargetG).toBeGreaterThan(l42.proteinTargetG);
    expect(l58.carbohydrateTargetG).toBeGreaterThan(l42.carbohydrateTargetG);
    expect(l58.fatTargetG).toBeGreaterThan(l42.fatTargetG);

    expect(d42.targetEnergyKcal).toBeGreaterThan(d58.targetEnergyKcal);
    expect(d58.targetEnergyKcal).toBeGreaterThan(d75.targetEnergyKcal);
    expect(d58.proteinTargetG).toBeGreaterThan(d75.proteinTargetG);
    expect(d58.carbohydrateTargetG).toBeGreaterThan(d75.carbohydrateTargetG);
    expect(d58.fatTargetG).toBeGreaterThan(d75.fatTargetG);
  });
});
