import { describe, expect, it } from 'vitest';
import { getFoodMicronutrientProfile } from '../data/foodMicronutrientsV3';
import { FOOD_DATABASE_V2, FOOD_ID_ALIASES, getFoodV2ById } from '../data/foodsV2';
import { isLynaProductId, LYNA_PRODUCT_MAP, LYNA_PRODUCTS } from '../data/lynaProducts';
import { DATA_SOURCE_MAP_V3 } from '../data/sourcesV3';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
} from '../lib/diary/diaryEngine';
import {
  getConflictingDietaryLabels,
  inferFoodAllergenTags,
  matchesDietaryAndAllergyConstraints,
} from '../lib/diary/dietaryFilter';
import {
  generateFoodRecommendations,
  hasCompleteMacroData,
  isFoodEligibleForAutoMenu,
} from '../lib/diary/recommendationEngine';
import {
  calculateLynaProductForServings,
  getVisibleLynaProducts,
} from '../lib/lyna/lynaProductEngine';
import { generateMicronutrientFoodSuggestions } from '../lib/micronutrients/micronutrientRecommendationEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import { buildNasemEssentialFattyAcidTargets } from '../lib/vdd2025/vdd2025Engine';
import { passesStrictPlannerSafety } from '../lib/planner/allergySafety';
import {
  addFoodToPlannedMeal,
  generateSevenDayMealPlan,
  getSwapCandidatesForPlannedItem,
  skipPlannedMeal,
  toggleLockPlannedItem,
} from '../lib/planner/mealPlannerEngine';
import {
  buildMealPlanPrintHtml,
  formatMealCellLines,
  resolveMealPdfCell,
} from '../services/mealPlanPdfExport';
import { UserFoodPreferences } from '../types/diary';
import { UserProfile } from '../types/user';

const BASE_PROFILE: UserProfile = {
  id: 'v51_test_profile',
  name: 'Nguyễn Minh Test',
  age: 29,
  biologicalSex: 'male',
  heightCm: 170,
  weightKg: 65,
  targetWeightKg: 65,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4,
  preferredSnackMealTypes: ['afternoon_snack'],
  goal: 'maintain',
  specialCondition: 'none',
  updatedAt: '2026-12-18T00:00:00.000Z',
};

const EMPTY_PREFS: UserFoodPreferences = {
  favoriteFoodIds: [],
  recentFoodIds: [],
  excludedFoodIds: [],
  dietaryPreferences: [],
  hiddenLynaProductIds: [],
  hideLynaSuggestions: false,
};

describe('v0.5.1 – Menu Update: VDD foods/dishes hygiene, strict allergies, planner integration & v0.5 compatibility', () => {
  it('A1: preserves all core food IDs, prevents ID collisions with Lyna products, and registers vdd_online_2026 source', () => {
    expect(FOOD_DATABASE_V2.length).toBeGreaterThan(1300);

    const ids = new Set<string>();
    for (const food of FOOD_DATABASE_V2) {
      expect(ids.has(food.id)).toBe(false);
      expect(isLynaProductId(food.id)).toBe(false);
      ids.add(food.id);
    }

    // Core curated v0.2 IDs preserved
    for (const coreId of [
      'com-trang',
      'pho-bo-tai-chin',
      'uc-ga-luoc-chin',
      'sua-chua-hy-lap',
      'dau-o-liu',
      'yen-mach',
    ]) {
      expect(getFoodV2ById(coreId)).toBeDefined();
    }

    // Registered data source resolves cleanly for VDD micronutrient profiles
    expect(DATA_SOURCE_MAP_V3['vdd_online_2026']).toBeDefined();
    const sampleVddFood = FOOD_DATABASE_V2.find((f) => f.id.startsWith('vdd-') && !f.servingOnly)!;
    const microProfile = getFoodMicronutrientProfile(sampleVddFood.id);
    expect(microProfile?.sourceId).toBe('vdd_online_2026');
  });

  it('A2: cleans raw/cooked states, quarantines corrupted VPF dishes, flags kcal mismatch, and never coerces null macros to 0', () => {
    const vddFoods = FOOD_DATABASE_V2.filter((f) => f.id.startsWith('vdd-') && !f.servingOnly);

    // No explicit "sống" item should be marked cooked
    const rawWithCookedState = vddFoods.filter(
      (f) => /\bsống\b/i.test(f.name) && f.preparationState === 'cooked'
    );
    expect(rawWithCookedState).toEqual([]);

    // Ripe fruits ("chín") stay raw; dried raw grains/legumes stay raw
    const quatChin = vddFoods.find((f) => f.name.startsWith('Quất chín'));
    expect(quatChin).toBeDefined();
    expect(quatChin?.preparationState).toBe('raw');
    const xoaiMerged = getFoodV2ById('xoai-chin');
    expect(xoaiMerged?.name).toBe('Xoài chín tươi');
    expect(getFoodV2ById('vdd-5055-xoai-chin-tuoi')?.id).toBe('xoai-chin');
    const lacKho = vddFoods.find((f) => f.name === 'Lạc hạt, khô');
    expect(lacKho).toBeDefined();
    expect(lacKho?.preparationState).toBe('raw');

    // Quarantined corrupted VPF records are excluded from catalog
    const corruptNames = [
      'Sinh tố dưa hấu',
      'Thịt lợn xá xíu',
      'Cá Trắm kho',
      'Canh bí đao nấu sườn lợn',
    ];
    for (const bad of corruptNames) {
      expect(FOOD_DATABASE_V2.some((f) => f.name === bad && f.servingOnly)).toBe(false);
    }

    // Energy-vs-macro mismatch flagged needs_confirmation and excluded from auto menu
    const bunDocMung = getFoodV2ById('vdd-15037-bun-doc-mung');
    expect(bunDocMung).toBeDefined();
    expect(bunDocMung?.verificationStatus).toBe('needs_confirmation');
    expect(isFoodEligibleForAutoMenu(bunDocMung!)).toBe(false);

    // Missing macros remain null (not 0) and excluded from auto menu
    const skimYogurt = getFoodV2ById('vdd-10005-sua-chua-vot-beo');
    expect(skimYogurt).toBeDefined();
    expect(skimYogurt?.nutrientsPer100g.fatG).toBeNull();
    expect(hasCompleteMacroData(skimYogurt!)).toBe(false);
    expect(isFoodEligibleForAutoMenu(skimYogurt!)).toBe(false);
  });

  it('B1: integrates eligible VDD foods into 7/14/30-day meal plans while excluding incomplete, needs_confirmation, and servingOnly items', () => {
    const planSummary = computeNutritionPlan(BASE_PROFILE);
    const foodMap = new Map(FOOD_DATABASE_V2.map((f) => [f.id, f]));

    for (const durationDays of [7, 14, 30] as const) {
      const res = generateSevenDayMealPlan({
        profile: BASE_PROFILE,
        planSummary,
        startDate: '2026-12-18',
        durationDays,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      });
      expect(res.ok).toBe(true);
      expect(res.mealPlan?.days).toHaveLength(durationDays);

      const usedFoodIds = new Set<string>();
      for (const day of res.mealPlan!.days) {
        for (const meal of day.meals) {
          for (const item of meal.items) {
            usedFoodIds.add(item.foodId);
            // Never auto-insert Lyna products or human breast milk
            expect(isLynaProductId(item.foodId)).toBe(false);
            expect(item.foodId).not.toBe('vdd-10003-sua-me-sua-nguoi');
            const catalogFood = foodMap.get(item.foodId)!;
            expect(catalogFood).toBeDefined();
            expect(catalogFood.servingOnly).not.toBe(true);
            expect(catalogFood.verificationStatus).not.toBe('needs_confirmation');
            expect(
              hasCompleteMacroData(catalogFood) ||
                catalogFood.id === 'vdd-4083002-rau-muong-luoc'
            ).toBe(true);
          }
        }
      }

      if (durationDays === 30) {
        // Expanded VDD catalog genuinely contributes variety over a 30-day rotation
        const vddUsedCount = Array.from(usedFoodIds).filter((id) => id.startsWith('vdd-')).length;
        expect(vddUsedCount).toBeGreaterThan(0);
      }
    }

    // Meal recommendations also exclude incomplete/servingOnly/non-menu items
    const recs = generateFoodRecommendations({
      foods: FOOD_DATABASE_V2,
      targetKcal: planSummary.energy.targetKcal,
      targetProteinG: planSummary.macros.proteinGrams,
      targetCarbG: planSummary.macros.carbGrams,
      targetFatG: planSummary.macros.lipidGrams,
      consumedKcal: 0,
      consumedProteinG: 0,
      consumedCarbG: 0,
      consumedFatG: 0,
      remainingMealsCount: 4,
      goal: 'maintain',
      selectedMealType: 'lunch',
      mealTargetKcal: 850,
      batchSize: 30,
    });
    expect(recs.recommendations.length).toBeGreaterThan(0);
    for (const r of recs.recommendations) {
      const f = foodMap.get(r.foodId)!;
      expect(isFoodEligibleForAutoMenu(f)).toBe(true);
    }
  });

  it('B2: enforces strict allergy & vegetarian filtering across all 1.300+ foods in recommendations and meal plans', () => {
    const nutShrimpItem = FOOD_DATABASE_V2.find((f) => /tôm/i.test(f.name) && f.category === 'fish_seafood');
    expect(nutShrimpItem).toBeDefined();
    expect(inferFoodAllergenTags(nutShrimpItem!)).toContain('seafood');

    const peanutVdd = FOOD_DATABASE_V2.find((f) => /lạc hạt/i.test(f.name));
    expect(peanutVdd).toBeDefined();
    expect(inferFoodAllergenTags(peanutVdd!)).toContain('nut');

    const strictPrefs: UserFoodPreferences = {
      ...EMPTY_PREFS,
      dietaryPreferences: ['seafood_free', 'nut_free', 'dairy_free', 'egg_free'],
    };

    const planSummary = computeNutritionPlan(BASE_PROFILE);
    const allergyPlan = generateSevenDayMealPlan({
      profile: BASE_PROFILE,
      planSummary,
      startDate: '2026-12-18',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: strictPrefs,
      repetitionMode: 'variety',
    });
    expect(allergyPlan.ok).toBe(true);

    const foodMap = new Map(FOOD_DATABASE_V2.map((f) => [f.id, f]));
    for (const day of allergyPlan.mealPlan!.days) {
      for (const meal of day.meals) {
        for (const item of meal.items) {
          const f = foodMap.get(item.foodId)!;
          expect(passesStrictPlannerSafety(f, strictPrefs)).toBe(true);
          expect(matchesDietaryAndAllergyConstraints(f, strictPrefs)).toBe(true);
        }
      }
    }

    // Vegetarian filter excludes meat & fish dishes from VDD too
    const vegPrefs: UserFoodPreferences = {
      ...EMPTY_PREFS,
      dietaryPreferences: ['vegetarian'],
    };
    const phoBoVdd = FOOD_DATABASE_V2.find((f) => f.id.startsWith('vdd-') && f.name === 'Phở bò tái');
    if (phoBoVdd) {
      expect(matchesDietaryAndAllergyConstraints(phoBoVdd, vegPrefs)).toBe(false);
    }
  });

  it('C1 & D1: handles swaps, locked items, skipped meals, servingOnly PDF formatting, Diary logging & v0.5 Lyna priority', () => {
    const planSummary = computeNutritionPlan(BASE_PROFILE);
    const gen = generateSevenDayMealPlan({
      profile: BASE_PROFILE,
      planSummary,
      startDate: '2026-12-18',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: EMPTY_PREFS,
      repetitionMode: 'variety',
    });
    let plan = gen.mealPlan!;
    const day0 = plan.days[0];
    const lunchItem = day0.meals.find((m) => m.mealType === 'lunch')!.items[0];

    // Swap candidates use safe catalog
    const swapRes = getSwapCandidatesForPlannedItem({
      mealPlan: plan,
      date: day0.date,
      mealType: 'lunch',
      stableItemId: lunchItem.stableItemId,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: EMPTY_PREFS,
    });
    expect(swapRes.candidates.length).toBeGreaterThan(0);

    // Lock lunch item and skip dinner
    plan = toggleLockPlannedItem(plan, day0.date, 'lunch', lunchItem.stableItemId);
    expect(
      plan.days[0].meals.find((m) => m.mealType === 'lunch')!.items[0].locked
    ).toBe(true);

    plan = skipPlannedMeal({
      mealPlan: plan,
      date: day0.date,
      mealType: 'dinner',
      mode: 'SMART_BALANCE',
    });

    // Adding a servingOnly dish into skipped dinner is rejected cleanly
    const vpfDish = FOOD_DATABASE_V2.find((f) => f.servingOnly)!;
    const addToSkipped = addFoodToPlannedMeal({
      mealPlan: plan,
      date: day0.date,
      mealType: 'dinner',
      food: vpfDish,
      weightG: 100,
    });
    expect(addToSkipped.ok).toBe(false);

    // Adding a servingOnly dish into active lunch shows "1 suất (VDD)" in PDF helpers
    const addToLunch = addFoodToPlannedMeal({
      mealPlan: plan,
      date: day0.date,
      mealType: 'lunch',
      food: vpfDish,
      weightG: 100,
    });
    expect(addToLunch.ok).toBe(true);
    const updatedLunch = addToLunch.mealPlan.days[0].meals.find((m) => m.mealType === 'lunch')!;
    const cell = resolveMealPdfCell(updatedLunch);
    expect(cell.kind).toBe('items');
    if (cell.kind === 'items') {
      expect(cell.items.some((i) => i.servingText === '1 suất (VDD)')).toBe(true);
    }
    const lines = formatMealCellLines(updatedLunch);
    expect(lines.some((l) => l.includes('1 suất (VDD)'))).toBe(true);
    const html = buildMealPlanPrintHtml(addToLunch.mealPlan, BASE_PROFILE);
    expect(html).toContain('1 suất (VDD)');

    // Confirming into diary preserves calories without duplicate
    let diary = createDailyDiary(day0.date, BASE_PROFILE, planSummary);
    diary = addMealItemToDiary(
      diary,
      'lunch',
      createMealItemFromFood({
        food: vpfDish,
        weightG: 100,
        quantity: 1,
        portionId: 'vdd-serving-1',
        portionLabel: '1 suất (VDD)',
        entryMethod: 'planned_confirmed',
        plannedItemId: updatedLunch.items[updatedLunch.items.length - 1].stableItemId,
        mealPlanId: plan.id,
      })
    );
    expect(diary.meals.find((m) => m.mealType === 'lunch')!.actualItems).toHaveLength(1);

    // v0.5 Lyna products stay intact (3 distinct IDs) and visible
    expect(LYNA_PRODUCTS.map((p) => p.id)).toEqual([
      'lyna-ultra-colostrum',
      'lyna-nordic-seal-omega3-s2',
      'lyna-nordic-seal-omega3-s3',
    ]);
    const visibleLyna = getVisibleLynaProducts(EMPTY_PREFS);
    expect(visibleLyna.length).toBe(3);
  });

  it('7. Ultra Colostrum displays verified Vitamin C, Vitamin A, and Folic Acid (B9) with clean linear scaling & zero pending confirmations', () => {
    const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
    expect(colostrum).toBeDefined();
    expect(colostrum.verificationStatus).toBe('verified');
    expect(colostrum.unconfirmedNutrients).toEqual([]);
    expect(colostrum.pendingConfirmations).toEqual([]);
    expect(LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'].pendingConfirmations).toEqual([]);
    expect(LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'].pendingConfirmations).toEqual([]);

    // Base label values per 16 g (Vitamin C: 53 mg, Vitamin A: 416 µg RE, Folic Acid: 176 µg -> 299.2 µg DFE)
    expect(colostrum.perServingMicronutrients?.vitamin_c?.amountPerServing).toBeCloseTo(53, 2);
    expect(colostrum.perServingMicronutrients?.vitamin_a?.amountPerServing).toBeCloseTo(416, 2);
    expect(colostrum.perServingMicronutrients?.vitamin_b9?.amountPerServing).toBeCloseTo(299.2, 2);

    // 1 muỗng = 10 g powder -> 10/16 scaling
    const scaled1Scoop = calculateLynaProductForServings(colostrum, 1);
    expect(scaled1Scoop.powderWeightG).toBeCloseTo(10, 2);
    expect(scaled1Scoop.micronutrientsSnapshot.vitamin_c?.amount).toBeCloseTo(53 * (10 / 16), 1);
    expect(scaled1Scoop.micronutrientsSnapshot.vitamin_a?.amount).toBeCloseTo(416 * (10 / 16), 1);
    expect(scaled1Scoop.micronutrientsSnapshot.vitamin_b9?.amount).toBeCloseTo(299.2 * (10 / 16), 1);

    // 1.5 muỗng = 15 g powder -> 15/16 scaling
    const scaled15Scoops = calculateLynaProductForServings(colostrum, 1.5);
    expect(scaled15Scoops.powderWeightG).toBeCloseTo(15, 2);
    expect(scaled15Scoops.micronutrientsSnapshot.vitamin_c?.amount).toBeCloseTo(53 * (15 / 16), 1);
    expect(scaled15Scoops.micronutrientsSnapshot.vitamin_a?.amount).toBeCloseTo(416 * (15 / 16), 1);
    expect(scaled15Scoops.micronutrientsSnapshot.vitamin_b9?.amount).toBeCloseTo(299.2 * (15 / 16), 1);
  });

  it('8. Strict allergy filtering blocks milk, peanut/nuts, and eggs across ages 3-99 in FoodSearchDialog & micronutrient suggestions while keeping plant lookalikes safe', () => {
    const strictPrefs: UserFoodPreferences = {
      favoriteFoodIds: [],
      recentFoodIds: [],
      excludedFoodIds: [],
      dietaryPreferences: ['nut_free', 'dairy_free', 'egg_free'],
      hiddenLynaProductIds: [],
    };

    const dairyMatches = FOOD_DATABASE_V2.filter((f) =>
      /sữa tươi|sữa bò|sữa hộp|phó mát|kem tươi/i.test(f.name) && !/đậu nành/i.test(f.name),
    );
    const nutMatches = FOOD_DATABASE_V2.filter((f) =>
      /\blạc\b|đậu phộng|hạt điều|hạnh nhân/i.test(f.name),
    );
    const eggMatches = FOOD_DATABASE_V2.filter((f) =>
      /trứng gà ta|trứng vịt|bánh trứng|ốp la/i.test(f.name) && !/quả trứng gà|đậu trứng cuốc/i.test(f.name),
    );

    expect(dairyMatches.length).toBeGreaterThan(0);
    expect(nutMatches.length).toBeGreaterThan(0);
    expect(eggMatches.length).toBeGreaterThan(0);

    for (const food of [...dairyMatches, ...nutMatches, ...eggMatches]) {
      expect(matchesDietaryAndAllergyConstraints(food, strictPrefs)).toBe(false);
    }

    // Plant lookalikes must stay allowed (and never match "trứng" searches under egg_free)
    const eggSearchMatchesUnderAllergy = FOOD_DATABASE_V2.filter(
      (f) =>
        /trứng|trung/i.test(`${f.name} ${(f.aliases ?? []).join(' ')}`) &&
        !/\b(trung binh|tiet trung|thanh trung|khong trung)\b/i.test(
          `${f.name} ${(f.aliases ?? []).join(' ')}`
              .normalize('NFD')
              .replace(/[\u0300-\u036f]/g, '')
              .toLowerCase()
        ) &&
        matchesDietaryAndAllergyConstraints(f, strictPrefs),
    );
    const accentedTrungSearch = FOOD_DATABASE_V2.filter(
      (f) =>
        /trứng/i.test(`${f.name} ${(f.aliases ?? []).join(' ')}`) &&
        matchesDietaryAndAllergyConstraints(f, strictPrefs),
    );
    expect(accentedTrungSearch).toEqual([]);
    expect(eggSearchMatchesUnderAllergy.every((f) => !/trứng/i.test(f.name))).toBe(true);

    const safePlantFoods = FOOD_DATABASE_V2.filter((f) =>
      /quả lêkima|đậu hạt đốm|sữa đậu nành/i.test(f.name),
    );
    expect(safePlantFoods.length).toBeGreaterThanOrEqual(4);
    for (const safeFood of safePlantFoods) {
      expect(matchesDietaryAndAllergyConstraints(safeFood, strictPrefs)).toBe(true);
    }

    // Manual input strings (accented and unaccented) must trigger allergy block labels
    for (const manualName of ['Sữa tươi', 'Đậu phộng', 'Trứng gà', 'sua tuoi', 'dau phong', 'trung ga']) {
      const conflicts = getConflictingDietaryLabels(
        { id: 'manual-test', name: manualName, category: 'packaged_foods' },
        strictPrefs,
      );
      expect(conflicts.length).toBeGreaterThan(0);
    }

    // Check across ages 3..99 (including 6yo) that micronutrient food suggestions also exclude all milk/nut/egg items
    const forbiddenIds = new Set([...dairyMatches, ...nutMatches, ...eggMatches].map((f) => f.id));
    for (const age of [3, 6, 12, 28, 65, 99]) {
      const profile: UserProfile = { ...BASE_PROFILE, age };
      const plan = computeNutritionPlan(profile);
      const diary = createDailyDiary('2026-12-18', profile, plan);
      expect(plan.energy.targetKcal).toBeGreaterThan(0);
      for (const nutrientId of ['calcium', 'vitamin_d', 'vitamin_c', 'iron'] as const) {
        const suggestions = generateMicronutrientFoodSuggestions({
          nutrientId,
          allFoods: FOOD_DATABASE_V2,
          preferences: strictPrefs,
          targetMeal: diary.meals[0],
          dailySodiumConsumedMg: null,
          limit: 15,
        });
        for (const item of suggestions) {
          expect(forbiddenIds.has(item.foodId)).toBe(false);
        }
      }
    }
  });

  it('9. Applies Lyna Part A & Part B duplicate-review decisions, preserves alias resolution, and resolves all EFA linkedFoodId targets', () => {
    // All 19 merged/removed duplicate IDs stay resolvable via getFoodV2ById without breaking saved diaries/plans
    expect(Object.keys(FOOD_ID_ALIASES)).toHaveLength(19);
    for (const [legacyId, targetId] of Object.entries(FOOD_ID_ALIASES)) {
      expect(FOOD_DATABASE_V2.some((f) => f.id === legacyId)).toBe(false);
      expect(getFoodV2ById(legacyId)?.id).toBe(targetId);
    }

    // Key Part A renames & state adjustments
    expect(getFoodV2ById('bun-tuoi')?.preparationState).toBe('raw');
    expect(getFoodV2ById('bun-tuoi')?.name).toBe('Bún tươi');
    expect(getFoodV2ById('duong-cat-trang')?.name).toBe('Đường cát');
    expect(getFoodV2ById('khoai-tay-luoc')?.name).toBe('Khoai tây luộc');
    expect(getFoodV2ById('cai-thia-luoc')?.name).toBe('Cải thìa luộc');
    expect(getFoodV2ById('buoi-ngot')?.name).toBe('Bưởi tươi');
    expect(getFoodV2ById('trung-ga-song')?.name).toBe('Trứng gà ta');
    expect(getFoodV2ById('vdd-1013-banh-pho')?.name).toBe('Bánh phở (nguyên liệu, sống)');
    expect(getFoodV2ById('vdd-3032-sua-dau-nanh-100g-dau-lit')?.name).toBe('Sữa đậu nành');
    expect(getFoodV2ById('vdd-3032-sua-dau-nanh-100g-dau-lit')?.preparationState).toBe('ready');
    expect(getFoodV2ById('vdd-9003-long-trang-trung-ga')?.name).toBe('Lòng trắng trứng gà (sống)');
    expect(getFoodV2ById('vdd-9004-trung-vit')?.name).toBe('Trứng vịt (sống)');

    // Rau muống luộc kept with fatG=null and still eligible for menus as Lyna requested
    const rauMuongLuoc = getFoodV2ById('vdd-4083002-rau-muong-luoc');
    expect(rauMuongLuoc?.name).toBe('Rau muống luộc');
    expect(rauMuongLuoc?.nutrientsPer100g.fatG).toBeNull();
    expect(isFoodEligibleForAutoMenu(rauMuongLuoc!)).toBe(true);

    // Part B serving labels standardized & removed lipid-missing VPF records aliased
    expect(getFoodV2ById('vdd-dish-vpf-000394-sua-tuoi-tiet-trung-khong-duong-th-true-milk')?.name).toBe(
      'Sữa tươi tiệt trùng không đường TH True Milk (1 hộp/suất)'
    );
    expect(getFoodV2ById('vdd-dish-vpf-000390-sua-dau-nanh')?.name).toBe(
      'Sữa đậu nành (có đường, 1 suất)'
    );
    expect(getFoodV2ById('vdd-dish-vpf-000380-trung-vit-luoc')?.name).toBe(
      'Trứng vịt luộc (1 quả/suất)'
    );

    // Every linkedFoodId in Essential Fatty Acid food sources resolves cleanly in FOOD_DATABASE_V2
    const efaTargets = buildNasemEssentialFattyAcidTargets(BASE_PROFILE);
    const linkedIds = efaTargets.flatMap((t) =>
      t.foodSources.map((s) => s.linkedFoodId).filter((id): id is string => Boolean(id))
    );
    expect(linkedIds.length).toBeGreaterThanOrEqual(10);
    for (const fid of linkedIds) {
      expect(getFoodV2ById(fid)).toBeDefined();
    }
  });
});
