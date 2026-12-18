import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import { getTodayDateString } from '../lib/diary/dateUtils';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
  replaceMealItemInDiary,
  skipMealInDiary,
  updateMealItemWeight,
} from '../lib/diary/diaryEngine';
import { resolveWeightGramsFromUnit } from '../lib/diary/portionMath';
import { buildCustomRecipe } from '../lib/diary/recipeBuilder';
import { applyRedistributionToDiary } from '../lib/diary/redistributionEngine';
import {
  addHydrationEntryToLog,
  createEmptyHydrationLog,
  removeHydrationEntryFromLog,
  summarizeDailyHydration,
  updateHydrationEntryInLog,
} from '../lib/hydration/hydrationEngine';
import {
  buildMealItemMicronutrientsSnapshot,
  buildRetrospectiveMicronutrientEstimates,
  summarizeDailyMicronutrients,
} from '../lib/micronutrients/micronutrientEngine';
import { buildMicronutrientPeriodReport } from '../lib/micronutrients/micronutrientHistoryEngine';
import {
  generateMicronutrientFoodSuggestions,
  getActiveMealsForSuggestion,
  previewSuggestionMealDelta,
} from '../lib/micronutrients/micronutrientRecommendationEngine';
import { buildDailyMicronutrientReferenceSnapshot } from '../lib/micronutrients/referenceResolver';
import { computeNutritionPlan } from '../lib/nutrition';
import { DEFAULT_USER_PROFILE, saveUserProfile } from '../services/storage';
import {
  DEFAULT_HYDRATION_SETTINGS,
  ensureV2StorageMigration,
  exportAllDataJson,
  exportDiariesToCsv,
  exportHydrationToCsv,
  exportMicronutrientsToCsv,
  loadDiaries,
  loadHydrationLogs,
  loadHydrationSettings,
  saveDiaries,
  saveHydrationLogs,
  saveHydrationSettings,
  SCHEMA_VERSION,
  STORAGE_KEYS_V2,
  validateAndImportDataJson,
} from '../services/storageV2';
import { DailyDiary, UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';

function makeProfile(patch: Partial<UserProfile> = {}): UserProfile {
  return {
    ...DEFAULT_USER_PROFILE,
    age: 28,
    biologicalSex: 'female',
    heightCm: 162,
    weightKg: 55,
    targetWeightKg: 55,
    goal: 'maintain',
    specialCondition: 'none',
    fluidOrElectrolyteRestriction: false,
    ...patch,
  };
}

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

describe('v0.3 [1]: Unit conversion, 0 vs missing vs below_loq, and partial composite recipes', () => {
  it('computes exact unrounded micronutrients for g/mL/portions and distinguishes 0 from missing and below_loq', () => {
    const milk = getFoodV2ById('sua-tuoi-khong-duong')!; // density 1.03 g/mL, verified USDA 172217
    const mlRes = resolveWeightGramsFromUnit(milk, 'ml', 200);
    expect(mlRes.valid).toBe(true);
    expect(mlRes.weightG).toBe(206); // 200 * 1.03

    const snap = buildMealItemMicronutrientsSnapshot(milk, mlRes.weightG);
    // USDA 172217 Calcium = 113 mg/100g -> 206g = 232.78 mg (exact unrounded!)
    expect(snap.micronutrientsSnapshot.calcium?.amount).toBeCloseTo(232.78, 2);
    expect(snap.micronutrientsSnapshot.calcium?.status).toBe('verified');
    // USDA 172217 Vitamin C = 0 mg/100g (explicit zero from source, NOT missing!)
    expect(snap.micronutrientsSnapshot.vitamin_c?.amount).toBe(0);
    expect(snap.micronutrientsSnapshot.vitamin_c?.status).toBe('verified');
    // Biotin & Iodine are NOT in USDA SR Legacy -> absent (missing), NEVER defaulted to 0
    expect(snap.micronutrientsSnapshot.vitamin_b7).toBeUndefined();
    expect(snap.micronutrientsSnapshot.iodine).toBeUndefined();

    // Test explicit `below_loq` synthetic fixture (test-only)
    const profile = makeProfile();
    const plan = computeNutritionPlan(profile);
    let diary = createDailyDiary('2026-12-09', profile, plan);
    const rice = getFoodV2ById('com-trang')!;
    const loqItem = createMealItemFromFood({
      food: rice,
      weightG: 100,
      quantity: 100,
      portionId: null,
      entryMethod: 'search',
    });
    loqItem.micronutrientsSnapshot = {
      ...loqItem.micronutrientsSnapshot,
      vitamin_d: {
        amount: null,
        unit: 'µg',
        status: 'below_loq',
        sourceId: 'test_synthetic_fixture',
        recordId: 'TEST:BELOW_LOQ',
      },
    };
    diary = addMealItemToDiary(diary, 'lunch', loqItem);
    const summary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
    const vitD = summary.items.find((x) => x.nutrient.id === 'vitamin_d')!;
    expect(vitD.hasBelowLoqData).toBe(true);
    expect(vitD.coveredItemCount).toBe(1);
    expect(vitD.totalKnown).toBe(0);
  });

  it('computes partial recipe micronutrients cleanly when one ingredient lacks data', () => {
    const rice = getFoodV2ById('com-trang')!; // has USDA data
    const waterSpinach = getFoodV2ById('rau-muong-luoc')!; // honestly missing USDA data

    const recipe = buildCustomRecipe({
      name: 'Cơm rau muống (test)',
      ingredients: [
        { id: '1', foodId: rice.id, foodName: rice.name, weightG: 200, nutrientsPer100g: rice.nutrientsPer100g },
        { id: '2', foodId: waterSpinach.id, foodName: waterSpinach.name, weightG: 100, nutrientsPer100g: waterSpinach.nutrientsPer100g },
      ],
      totalCookedWeightG: null,
      servings: 2,
      allFoods: FOOD_DATABASE_V2,
    });

    expect(recipe.hasPartialMicronutrientData).toBe(true);
    expect(recipe.perServingMicronutrients?.calcium?.status).toBe('estimated');
    expect(recipe.perServingMicronutrients?.calcium?.recordId).toBe('RECIPE(1/2)');
  });
});

describe('v0.3 [2]: Age boundaries, reference kinds, UL scope, below AI, exact 2000 mg Sodium, out-of-scope', () => {
  it('resolves exact NASEM DRI age/sex boundary transitions (18, 19, 30->31, 50->51, 70->71)', () => {
    const under19 = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 18 }));
    expect(under19.eligible).toBe(false);
    expect(under19.waterReference).toBeNull();

    const f30 = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 30, biologicalSex: 'female' }));
    const f31 = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 31, biologicalSex: 'female' }));
    expect(f30.references.magnesium.target?.value).toBe(310);
    expect(f31.references.magnesium.target?.value).toBe(320);

    const m30 = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 30, biologicalSex: 'male' }));
    const m31 = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 31, biologicalSex: 'male' }));
    expect(m30.references.magnesium.target?.value).toBe(400);
    expect(m31.references.magnesium.target?.value).toBe(420);

    const f50 = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 50, biologicalSex: 'female' }));
    const f51 = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 51, biologicalSex: 'female' }));
    expect(f50.references.iron.target?.value).toBe(18);
    expect(f51.references.iron.target?.value).toBe(8);
    expect(f50.references.calcium.target?.value).toBe(1000);
    expect(f51.references.calcium.target?.value).toBe(1200);
    expect(f50.references.calcium.ul?.value).toBe(2500);
    expect(f51.references.calcium.ul?.value).toBe(2000);
    expect(f50.references.vitamin_b6.target?.value).toBe(1.3);
    expect(f51.references.vitamin_b6.target?.value).toBe(1.5);

    const m70 = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 70, biologicalSex: 'male' }));
    const m71 = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 71, biologicalSex: 'male' }));
    expect(m70.references.vitamin_d.target?.value).toBe(15);
    expect(m71.references.vitamin_d.target?.value).toBe(20);
    expect(m70.references.phosphorus.ul?.value).toBe(4000);
    expect(m71.references.phosphorus.ul?.value).toBe(3000);
  });

  it('enforces UL scope strictly (never applies supplement-only/preformed-only ULs to total diet)', () => {
    const snap = buildDailyMicronutrientReferenceSnapshot(makeProfile({ age: 30, biologicalSex: 'male' }));
    expect(snap.references.calcium.ulApplicableToTotalDiet).toBe(true);
    expect(snap.references.iron.ulApplicableToTotalDiet).toBe(true);
    expect(snap.references.vitamin_d.ul?.value).toBe(100);
    expect(snap.references.vitamin_d.ulApplicableToTotalDiet).toBe(true);

    // Non-total-diet ULs MUST be false
    expect(snap.references.magnesium.ulApplicableToTotalDiet).toBe(false);
    expect(snap.references.vitamin_e.ulApplicableToTotalDiet).toBe(false);
    expect(snap.references.vitamin_b9.ulApplicableToTotalDiet).toBe(false);
    expect(snap.references.vitamin_b3.ulApplicableToTotalDiet).toBe(false);
    expect(snap.references.vitamin_a.ulApplicableToTotalDiet).toBe(false);
  });

  it('handles exact 2000 mg Sodium ("Đã chạm mốc giới hạn"), above 2000 mg, below AI, and restricted profiles', () => {
    const profile = makeProfile({ age: 28, biologicalSex: 'female' });
    const plan = computeNutritionPlan(profile);

    // Synthetic test-only custom food with exact 2000 mg sodium & 500 mg potassium (below AI 2600 mg)
    const testFood: Food = {
      id: 'test-synth-sodium',
      name: 'Món test natri 2000mg',
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: 200, proteinG: 10, carbohydrateG: 20, fatG: 5, fiberG: 2, totalSugarG: 1, sodiumMg: 2000,
      },
      portions: [],
      source: 'Test fixture only',
      dataVersion: 'test',
      verificationStatus: 'user_custom',
      isCustom: true,
      customMicronutrientsPer100g: {
        sodium: 2000,
        potassium: 500,
        magnesium: 500, // Exceeds supplement-only UL 350 mg — MUST NOT trigger above_ul_logged!
      },
    };

    let diary = createDailyDiary('2026-12-09', profile, plan);
    diary = addMealItemToDiary(
      diary,
      'lunch',
      createMealItemFromFood({ food: testFood, weightG: 100, quantity: 100, portionId: null, entryMethod: 'manual' })
    );
    diary.isComplete = true;

    const summary = summarizeDailyMicronutrients(diary, [...FOOD_DATABASE_V2, testFood]);
    const na = summary.items.find((x) => x.nutrient.id === 'sodium')!;
    expect(na.status).toBe('at_guideline_limit');
    expect(na.statusLabel).toBe('Đã chạm mốc giới hạn');

    // Below AI (potassium 500 < 2600 AI) must NEVER conclude deficiency
    const k = summary.items.find((x) => x.nutrient.id === 'potassium')!;
    expect(k.status).toBe('below_ai_logged');
    expect(k.statusLabel).not.toContain('thiếu');

    // Magnesium 500 mg from food exceeds 350 mg supplement UL -> must still be meets_reference_logged!
    const mg = summary.items.find((x) => x.nutrient.id === 'magnesium')!;
    expect(mg.status).toBe('meets_reference_logged');

    // Above 2000 mg sodium
    const diaryOver = updateMealItemWeight(diary, 'lunch', diary.meals[1].items[0].id, 120, testFood.nutrientsPer100g, testFood);
    const naOver = summarizeDailyMicronutrients(diaryOver, [...FOOD_DATABASE_V2, testFood]).items.find(
      (x) => x.nutrient.id === 'sodium'
    )!;
    expect(naOver.status).toBe('above_guideline_limit');

    // Pregnant & fluid-restricted profiles disable automatic references while preserving recorded totals
    const pregDiary = createDailyDiary('2026-12-09', makeProfile({ specialCondition: 'pregnant' }), plan);
    const pregWithFood = addMealItemToDiary(
      pregDiary,
      'lunch',
      createMealItemFromFood({ food: testFood, weightG: 100, quantity: 100, portionId: null, entryMethod: 'manual' })
    );
    const pregSummary = summarizeDailyMicronutrients(pregWithFood, [...FOOD_DATABASE_V2, testFood]);
    expect(pregSummary.eligibleForReferences).toBe(false);
    expect(pregSummary.items.find((x) => x.nutrient.id === 'sodium')?.totalKnown).toBe(2000);
    expect(pregSummary.items.find((x) => x.nutrient.id === 'sodium')?.status).toBe('reference_disabled');

    const restrictedRef = buildDailyMicronutrientReferenceSnapshot(
      makeProfile({ fluidOrElectrolyteRestriction: true })
    );
    expect(restrictedRef.eligible).toBe(false);
    expect(restrictedRef.waterReference).toBeNull();
  });
});

describe('v0.3 [3]: Empty/active/completed days, 7/30-day exact denominators, and immutable history snapshots', () => {
  it('excludes empty & incomplete days from eligible 7-day averages and preserves historical references', () => {
    const pFemale30 = makeProfile({ age: 30, biologicalSex: 'female' }); // Iron RDA 18 mg
    const pFemale52 = makeProfile({ age: 52, biologicalSex: 'female' }); // Iron RDA 8 mg
    const plan = computeNutritionPlan(pFemale30);
    const rice = getFoodV2ById('com-trang')!;
    const waterSpinach = getFoodV2ById('rau-muong-luoc')!; // missing micro

    // Day 1 (2026-12-05): Complete, full coverage (200g rice), ref = female 30 (Iron 18 mg)
    let d1 = createDailyDiary('2026-12-05', pFemale30, plan);
    d1 = addMealItemToDiary(d1, 'lunch', createMealItemFromFood({ food: rice, weightG: 200, quantity: 200, portionId: null, entryMethod: 'search' }));
    d1.isComplete = true;

    // Day 2 (2026-12-06): Complete, full coverage (400g rice), ref = female 30
    let d2 = createDailyDiary('2026-12-06', pFemale30, plan);
    d2 = addMealItemToDiary(d2, 'lunch', createMealItemFromFood({ food: rice, weightG: 400, quantity: 400, portionId: null, entryMethod: 'search' }));
    d2.isComplete = true;

    // Day 3 (2026-12-07): Complete, full coverage (300g rice), ref changed -> female 52 (Iron 8 mg)
    let d3 = createDailyDiary('2026-12-07', pFemale52, plan);
    d3 = addMealItemToDiary(d3, 'lunch', createMealItemFromFood({ food: rice, weightG: 300, quantity: 300, portionId: null, entryMethod: 'search' }));
    d3.isComplete = true;

    // Day 4 (2026-12-08): Active (NOT complete) -> must NOT enter eligible average!
    let d4 = createDailyDiary('2026-12-08', pFemale52, plan);
    d4 = addMealItemToDiary(d4, 'lunch', createMealItemFromFood({ food: rice, weightG: 100, quantity: 100, portionId: null, entryMethod: 'search' }));

    // Day 5 (2026-12-09): Complete, PARTIAL coverage (rice + unmapped rau-muong) -> must NOT enter eligible average!
    let d5 = createDailyDiary('2026-12-09', pFemale52, plan);
    d5 = addMealItemToDiary(d5, 'lunch', createMealItemFromFood({ food: rice, weightG: 100, quantity: 100, portionId: null, entryMethod: 'search' }));
    d5 = addMealItemToDiary(d5, 'lunch', createMealItemFromFood({ food: waterSpinach, weightG: 100, quantity: 100, portionId: null, entryMethod: 'search' }));
    d5.isComplete = true;

    // Empty day check
    const emptyDiary = createDailyDiary('2026-12-04', pFemale30, plan);
    const emptySum = summarizeDailyMicronutrients(emptyDiary, FOOD_DATABASE_V2);
    expect(emptySum.items[0].status).toBe('no_entries');
    expect(emptySum.items[0].totalKnown).toBeNull();

    // Active day check
    const activeSum = summarizeDailyMicronutrients(d4, FOOD_DATABASE_V2);
    expect(activeSum.items.find((x) => x.nutrient.id === 'iron')?.status).toBe('tracking_today');

    // Partial coverage day check (never concludes below target!)
    const partialSum = summarizeDailyMicronutrients(d5, FOOD_DATABASE_V2);
    const partialIron = partialSum.items.find((x) => x.nutrient.id === 'iron')!;
    expect(partialIron.status).toBe('partial_data');
    expect(partialIron.statusLabel).toBe('Tổng đã biết · 1/2 món có dữ liệu');
    expect(partialIron.percentOfRef).toBeNull();

    // 7-day report ending 2026-12-09 (days 03..09): 3 eligible days (05, 06, 07), 2 incomplete (08, 09), 2 no-data (03, 04)
    const diaries: Record<string, DailyDiary> = {
      '2026-12-05': d1,
      '2026-12-06': d2,
      '2026-12-07': d3,
      '2026-12-08': d4,
      '2026-12-09': d5,
    };
    const report = buildMicronutrientPeriodReport(diaries, '2026-12-09', 7, FOOD_DATABASE_V2);
    const ironRow = report.rows.find((r) => r.nutrient.id === 'iron')!;
    expect(ironRow.eligibleDaysCount).toBe(3);
    expect(ironRow.incompleteDataDaysCount).toBe(2);
    expect(ironRow.noDataDaysCount).toBe(2);
    expect(ironRow.trendEligible).toBe(true); // >= 3/7 rule
    expect(ironRow.referenceChangedInPeriod).toBe(true); // 18 mg (2 days) & 8 mg (1 day)
    expect(ironRow.referenceGroups).toHaveLength(2);
  });
});

describe('v0.3 [4]: Hydration logging, midnight TZ, rapid guard vs 2 glasses, and 1:1 linked caloric drink', () => {
  it('validates input, respects Asia/Ho_Chi_Minh near midnight, prevents rapid duplicate tap, allows 2 separate glasses, and never double-counts linked caloric drinks', () => {
    // 2026-12-09T16:55:00Z === 2026-12-09 23:55 Asia/Ho_Chi_Minh (still Dec 9!)
    // 2026-12-09T17:05:00Z === 2026-12-10 00:05 Asia/Ho_Chi_Minh (Dec 10!)
    expect(getTodayDateString('Asia/Ho_Chi_Minh', new Date('2026-12-09T16:55:00Z'))).toBe('2026-12-09');
    expect(getTodayDateString('Asia/Ho_Chi_Minh', new Date('2026-12-09T17:05:00Z'))).toBe('2026-12-10');

    const profile = makeProfile({ biologicalSex: 'female' }); // EFSA AI = 2000 mL total water
    const plan = computeNutritionPlan(profile);
    let log = createEmptyHydrationLog('2026-12-09', profile, DEFAULT_HYDRATION_SETTINGS);

    // Reject invalid volume & invalid time
    expect(
      addHydrationEntryToLog(log, { volumeMl: 0, time: '08:00', beverageType: 'plain_water' }).ok
    ).toBe(false);
    expect(
      addHydrationEntryToLog(log, { volumeMl: Number.NaN, time: '08:00', beverageType: 'plain_water' }).ok
    ).toBe(false);
    expect(
      addHydrationEntryToLog(log, { volumeMl: 250, time: '25:99', beverageType: 'plain_water' }).ok
    ).toBe(false);

    // Quick add +250 mL at t=10000
    const r1 = addHydrationEntryToLog(log, {
      volumeMl: 250, time: '08:00', beverageType: 'plain_water', nowMs: 10000,
    });
    expect(r1.ok).toBe(true);
    log = r1.log;

    // Accidental rapid double-tap 300ms later -> blocked!
    const rDup = addHydrationEntryToLog(log, {
      volumeMl: 250, time: '08:00', beverageType: 'plain_water', nowMs: 10300,
    });
    expect(rDup.ok).toBe(false);

    // Intentional second glass 5 seconds later -> allowed!
    const r2 = addHydrationEntryToLog(log, {
      volumeMl: 250, time: '08:01', beverageType: 'plain_water', nowMs: 15000,
    });
    expect(r2.ok).toBe(true);
    log = r2.log;

    // Edit & delete entry
    const edited = updateHydrationEntryInLog(log, r2.entry!.id, { volumeMl: 300, notes: 'Sau tập' });
    expect(edited.ok).toBe(true);
    log = edited.log;
    expect(log.entries[1].volumeMl).toBe(300);

    // Linked caloric beverage (200 mL fresh milk = 206 g) linked 1:1 with MealItem
    const milk = getFoodV2ById('sua-tuoi-khong-duong')!;
    const linkId = 'hlink_test_milk_1';
    let diary = createDailyDiary('2026-12-09', profile, plan);
    const milkMealItem = createMealItemFromFood({
      food: milk,
      weightG: 206,
      quantity: 200,
      portionId: null,
      entryMethod: 'search',
      hydrationLinkId: linkId,
    });
    diary = addMealItemToDiary(diary, 'breakfast', milkMealItem);

    // Also add 150g cooked white rice (non-linked food with moisture)
    const rice = getFoodV2ById('com-trang')!;
    diary = addMealItemToDiary(
      diary,
      'lunch',
      createMealItemFromFood({ food: rice, weightG: 150, quantity: 150, portionId: null, entryMethod: 'search' })
    );

    const rMilk = addHydrationEntryToLog(log, {
      volumeMl: 200,
      time: '08:30',
      beverageType: 'milk_dairy',
      linkedFood: milk,
      linkedMealType: 'breakfast',
      linkedMealItemId: milkMealItem.id,
      hydrationLinkId: linkId,
      nowMs: 20000,
    });
    expect(rMilk.ok).toBe(true);
    log = rMilk.log;

    const sumNoGoal = summarizeDailyHydration(log, diary, profile, DEFAULT_HYDRATION_SETTINGS, true);
    expect(sumNoGoal.plainWaterMl).toBe(550); // 250 + 300
    expect(sumNoGoal.totalBeverageVolumeMl).toBe(750); // 250 + 300 + 200
    // No default % when custom goal is unset!
    expect(sumNoGoal.customBeverageGoalMl).toBeNull();
    expect(sumNoGoal.customGoalCompletionPct).toBeNull();
    // Linked milk MUST NOT be counted in foodItems! Only rice (1 item) counted in non-linked food items!
    expect(sumNoGoal.totalNonLinkedFoodItems).toBe(1);
    expect(sumNoGoal.foodItemsWithWaterData).toBe(1);
    // Milk water ~ 206 * 88.13% ≈ 181.5 mL; beverages total water = 550 + 181.5 ≈ 732 mL (NOT 732 + 181.5!)
    expect(sumNoGoal.estimatedWaterFromBeveragesMl).toBeGreaterThan(720);
    expect(sumNoGoal.estimatedWaterFromBeveragesMl).toBeLessThan(745);
    expect(sumNoGoal.scientificTotalWaterRefMl).toBe(2000);

    // Custom goal set to 1500 mL -> 750 / 1500 = 50%
    const sumWithGoal = summarizeDailyHydration(
      log,
      diary,
      profile,
      { enabled: true, customBeverageGoalMl: 1500 },
      true
    );
    expect(sumWithGoal.customGoalCompletionPct).toBe(50);

    // Delete entry cleanly
    log = removeHydrationEntryFromLog(log, r1.entry!.id);
    expect(log.entries).toHaveLength(2);
  });
});

describe('v0.3 [5]: Micronutrient food suggestions, allergy filtering, skipped meal exclusion, preview & swap', () => {
  it('filters allergens strictly, refuses skipped meals, previews delta, and keeps v0.2 redistribution untouched', () => {
    const profile = makeProfile({ mealsPerDay: 4 });
    const plan = computeNutritionPlan(profile);
    let diary = createDailyDiary('2026-12-09', profile, plan);
    diary = skipMealInDiary(diary, 'breakfast');
    diary = applyRedistributionToDiary(diary, { foods: FOOD_DATABASE_V2 });

    // Skipped breakfast must NOT be in active meals
    const activeMeals = getActiveMealsForSuggestion(diary);
    expect(activeMeals.some((m) => m.mealType === 'breakfast')).toBe(false);

    // Direct call targeting skipped breakfast must return empty
    const skippedMeal = diary.meals.find((m) => m.mealType === 'breakfast')!;
    const prefs: UserFoodPreferences = {
      favoriteFoodIds: [],
      recentFoodIds: [],
      excludedFoodIds: ['dau-phu-trang'],
      dietaryPreferences: ['dairy_free', 'seafood_free'],
    };
    expect(
      generateMicronutrientFoodSuggestions({
        nutrientId: 'calcium',
        allFoods: FOOD_DATABASE_V2,
        preferences: prefs,
        targetMeal: skippedMeal,
        dailySodiumConsumedMg: 500,
      })
    ).toEqual([]);

    // Active lunch suggestions for Calcium with dairy_free + seafood_free + excluded dau-phu-trang
    const lunch = diary.meals.find((m) => m.mealType === 'lunch')!;
    const suggs = generateMicronutrientFoodSuggestions({
      nutrientId: 'calcium',
      allFoods: FOOD_DATABASE_V2,
      preferences: prefs,
      targetMeal: lunch,
      dailySodiumConsumedMg: 500,
    });
    expect(suggs.length).toBeGreaterThan(0);
    for (const s of suggs) {
      expect(s.foodId).not.toBe('dau-phu-trang');
      expect(s.foodId).not.toContain('sua-tuoi');
      expect(s.foodId).not.toContain('sua-chua');
      expect(s.foodId).not.toContain('pho-mai');
      expect(s.recordId).toMatch(/^(FDC|VDD):/);
      expect(s.foodId).not.toBe('whey-protein-powder'); // Never suggest supplements!
    }

    // Preview swap delta without mutating diary
    const rice = getFoodV2ById('com-trang')!;
    const oldItem = createMealItemFromFood({ food: rice, weightG: 150, quantity: 150, portionId: null, entryMethod: 'search' });
    const diaryWithRice = addMealItemToDiary(diary, 'lunch', oldItem);
    const delta = previewSuggestionMealDelta({
      suggestion: suggs[0],
      replaceItem: oldItem,
      allFoods: FOOD_DATABASE_V2,
    });
    expect(delta.deltaTargetNutrient).toBeGreaterThan(0);
    expect(diaryWithRice.meals.find((m) => m.mealType === 'lunch')?.items[0].id).toBe(oldItem.id);

    // Explicit swap updates meal cleanly
    const chosenFood = getFoodV2ById(suggs[0].foodId)!;
    const swapped = replaceMealItemInDiary(
      diaryWithRice,
      'lunch',
      oldItem.id,
      createMealItemFromFood({
        food: chosenFood,
        weightG: suggs[0].suggestedWeightG,
        quantity: suggs[0].suggestedWeightG,
        portionId: null,
        entryMethod: 'recommendation',
      })
    );
    expect(swapped.meals.find((m) => m.mealType === 'lunch')?.items[0].foodId).toBe(suggs[0].foodId);
  });
});

describe('v0.3 [6]: Migration v0.2->v3.0.0, idempotency, retrospective opt-in, invalid JSON safety, JSON round-trip & CSVs', () => {
  const originalWindow = (globalThis as { window?: unknown }).window;

  beforeEach(() => {
    (globalThis as { window?: unknown }).window = { localStorage: createMockLocalStorage() };
  });

  afterEach(() => {
    if (originalWindow === undefined) delete (globalThis as { window?: unknown }).window;
    else (globalThis as { window?: unknown }).window = originalWindow;
  });

  it('migrates v0.2 safely & idempotently without auto-backfilling old snapshots, and supports opt-in retrospective estimate', () => {
    const profile = makeProfile();
    saveUserProfile(profile);
    // Simulate legacy v0.2 diary item WITHOUT micronutrientsSnapshot
    const legacyDiary = createDailyDiary('2026-12-01', profile, computeNutritionPlan(profile));
    const rice = getFoodV2ById('com-trang')!;
    const legacyItem = createMealItemFromFood({ food: rice, weightG: 150, quantity: 150, portionId: null, entryMethod: 'search' });
    delete legacyItem.micronutrientsSnapshot;
    delete legacyItem.waterContentG;
    const withLegacy = addMealItemToDiary(legacyDiary, 'lunch', legacyItem);
    saveDiaries({ '2026-12-01': withLegacy });
    (globalThis as unknown as { window: { localStorage: { setItem: (k: string, v: string) => void; getItem: (k: string) => string | null } } }).window.localStorage.setItem(
      STORAGE_KEYS_V2.SCHEMA_VERSION,
      '2.1.0'
    );

    // Run migration TWICE (must be idempotent!)
    ensureV2StorageMigration();
    ensureV2StorageMigration();

    expect(
      (globalThis as unknown as { window: { localStorage: { getItem: (k: string) => string | null } } }).window.localStorage.getItem(
        STORAGE_KEYS_V2.SCHEMA_VERSION
      )
    ).toBe(SCHEMA_VERSION);
    expect(loadHydrationLogs()).toEqual({});
    // Old v0.2 item MUST NOT be auto-backfilled!
    const migratedItem = loadDiaries()['2026-12-01'].meals.find((m) => m.mealType === 'lunch')!.items[0];
    expect(migratedItem.micronutrientsSnapshot).toBeUndefined();

    // Explicit opt-in retrospective estimate stores separately without mutating original item
    const retro = buildRetrospectiveMicronutrientEstimates(loadDiaries()['2026-12-01'], FOOD_DATABASE_V2);
    expect(retro[migratedItem.id]?.iron?.status).toBe('estimated');
    expect(retro[migratedItem.id]?.iron?.recordId).toContain('Ước tính hồi cứu');
  });

  it('keeps existing data untouched on invalid JSON import, round-trips v3.0.0 with link sanitization, and exports valid CSVs', () => {
    const profile = makeProfile({ name: 'Bảo Toàn' });
    const plan = computeNutritionPlan(profile);
    saveUserProfile(profile);

    let diary = createDailyDiary('2026-12-09', profile, plan);
    const milk = getFoodV2ById('sua-tuoi-khong-duong')!;
    const milkItem = createMealItemFromFood({
      food: milk, weightG: 206, quantity: 200, portionId: null, entryMethod: 'search', hydrationLinkId: 'hlink_rt_1',
    });
    diary = addMealItemToDiary(diary, 'breakfast', milkItem);
    saveDiaries({ '2026-12-09': diary });

    let hLog = createEmptyHydrationLog('2026-12-09', profile, { enabled: true, customBeverageGoalMl: 1800 });
    hLog = addHydrationEntryToLog(hLog, {
      volumeMl: 200, time: '07:30', beverageType: 'milk_dairy', linkedFood: milk, linkedMealType: 'breakfast', linkedMealItemId: milkItem.id, hydrationLinkId: 'hlink_rt_1',
    }).log;
    saveHydrationLogs({ '2026-12-09': hLog });
    saveHydrationSettings({ enabled: true, customBeverageGoalMl: 1800 });

    // 1. Corrupt JSON import must fail AND preserve existing data
    expect(validateAndImportDataJson('{"profile": {"heightCm": "bad"}}').ok).toBe(false);
    expect(loadDiaries()['2026-12-09'].meals[0].items).toHaveLength(1);
    expect(loadHydrationLogs()['2026-12-09'].entries).toHaveLength(1);

    // 2. Full v3.0.0 JSON round-trip
    const backup = exportAllDataJson();
    (globalThis as unknown as { window: { localStorage: { clear: () => void } } }).window.localStorage.clear();
    const res = validateAndImportDataJson(backup);
    expect(res.ok).toBe(true);
    expect(loadHydrationSettings().customBeverageGoalMl).toBe(1800);
    expect(loadHydrationLogs()['2026-12-09'].entries[0].hydrationLinkId).toBe('hlink_rt_1');

    // 3. Broken hydrationLinkId in import gets sanitized safely without deleting entries
    const brokenObj = JSON.parse(backup);
    brokenObj.hydrationLogs['2026-12-09'].entries[0].hydrationLinkId = 'dangling_broken_id';
    const resSanitized = validateAndImportDataJson(JSON.stringify(brokenObj));
    expect(resSanitized.ok).toBe(true);
    expect(loadHydrationLogs()['2026-12-09'].entries[0].hydrationLinkId).toBeNull();
    expect(loadDiaries()['2026-12-09'].meals[0].items[0].hydrationLinkId).toBeNull();

    // 4. CSV exports: v0.2 CSV columns preserved + new v0.3 Micronutrients & Hydration UTF-8 BOM CSVs
    const csvDiary = exportDiariesToCsv(loadDiaries());
    expect(csvDiary.startsWith('\uFEFFNgày,Trạng thái,Bữa ăn,Tên món ăn')).toBe(true);

    const csvMicro = exportMicronutrientsToCsv(loadDiaries(), FOOD_DATABASE_V2);
    expect(csvMicro.startsWith('\uFEFFNgày,Trạng thái nhật ký,Vi chất')).toBe(true);
    expect(csvMicro).toContain('Canxi');

    const csvHyd = exportHydrationToCsv(loadHydrationLogs());
    expect(csvHyd.startsWith('\uFEFFNgày,Giờ,Loại đồ uống')).toBe(true);
    expect(csvHyd).toContain('200');
  });
});
