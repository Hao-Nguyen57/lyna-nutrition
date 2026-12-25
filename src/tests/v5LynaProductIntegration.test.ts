import { describe, expect, it, beforeEach } from 'vitest';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import {
  getLynaProductById,
  LYNA_PRODUCT_MAP,
  LYNA_PRODUCTS,
  LYNA_PRODUCTS_DATA_VERSION,
} from '../data/lynaProducts';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
  summarizeDailyDiary,
  updateLynaMealItemServings,
} from '../lib/diary/diaryEngine';
import {
  addHydrationEntryToLog,
  createEmptyHydrationLog,
  summarizeDailyHydration,
} from '../lib/hydration/hydrationEngine';
import {
  calculateLynaProductForServings,
  countCombinedDailyLynaServings,
  countDailyLynaServingsInPlanDay,
  createMealItemFromLynaProduct,
  evaluateLynaProductSuitability,
  evaluateMicronutrientDeficitStatus,
  generateLynaMicronutrientRecommendations,
  getAgeBasedLynaDoseRule,
  getCombinedUsedInMealByProductId,
  getCombinedUsedTodayByProductId,
  getLynaMicronutrientLabelMatches,
  getVisibleLynaProducts,
  resolveDailyLynaAllowance,
  resolveLynaPowderGrams,
  summarizeDailyFattyAcidsFromDiary,
  summarizeDailyFattyAcidsFromPlanDay,
  validateLynaServingLimit,
} from '../lib/lyna/lynaProductEngine';
import { summarizeDailyMicronutrients } from '../lib/micronutrients/micronutrientEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import {
  addLynaProductToPlannedMeal,
  generateSevenDayMealPlan,
  markPlannedItemLinkedToDiary,
  regenerateMealPlanDayWithFeedback,
  removePlannedItemFromMealPlan,
  restorePlannedMealWithFeedback,
  skipPlannedMeal,
  summarizeMealPlanDay,
  toggleLockPlannedItem,
  updateLynaProductServingsInMealPlan,
} from '../lib/planner/mealPlannerEngine';
import {
  buildMealPlanPrintHtml,
  formatMealCellLines,
  resolveMealPdfCell,
} from '../services/mealPlanPdfExport';
import {
  DEFAULT_HYDRATION_SETTINGS,
  exportAllDataJson,
  loadDiaries,
  loadFoodPreferences,
  loadMealPlan,
  saveDiaries,
  saveFoodPreferences,
  saveHydrationLogs,
  saveMealPlan,
  SCHEMA_VERSION,
  validateAndImportDataJson,
} from '../services/storageV2';
import { saveUserProfile } from '../services/storage';
import { UserFoodPreferences } from '../types/diary';
import { UserProfile } from '../types/user';

const TEST_PROFILE: UserProfile = {
  id: 'profile_v5_test',
  name: 'Nguyễn Văn A',
  age: 30,
  biologicalSex: 'male',
  heightCm: 172,
  weightKg: 68,
  targetWeightKg: 68,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4,
  goal: 'maintain',
  specialCondition: 'none',
  updatedAt: '2026-12-16T00:00:00.000Z',
};

const EMPTY_PREFS: UserFoodPreferences = {
  favoriteFoodIds: [],
  recentFoodIds: [],
  excludedFoodIds: [],
  dietaryPreferences: [],
  hiddenLynaProductIds: [],
  hideLynaSuggestions: false,
};

function installMockLocalStorage() {
  const store = new Map<string, string>();
  const mock = {
    getItem: (k: string) => (store.has(k) ? store.get(k)! : null),
    setItem: (k: string, v: string) => {
      store.set(k, String(v));
    },
    removeItem: (k: string) => {
      store.delete(k);
    },
    clear: () => {
      store.clear();
    },
    get length() {
      return store.size;
    },
    key: (idx: number) => Array.from(store.keys())[idx] ?? null,
  };
  Object.defineProperty(globalThis, 'window', {
    value: { localStorage: mock },
    writable: true,
    configurable: true,
  });
  return store;
}

describe('LYNA NUTRITION v0.5 – Lyna Product Integration', () => {
  beforeEach(() => {
    installMockLocalStorage();
  });

  // =========================================================================
  // A. CATALOG INTEGRITY
  // =========================================================================
  describe('A. Danh mục 3 sản phẩm Lyna', () => {
    it('contains exactly 3 products with unique stable IDs and separated S2/S3 data', () => {
      expect(LYNA_PRODUCTS).toHaveLength(3);
      const ids = LYNA_PRODUCTS.map((p) => p.id);
      expect(new Set(ids).size).toBe(3);
      expect(ids).toEqual([
        'lyna-ultra-colostrum',
        'lyna-nordic-seal-omega3-s2',
        'lyna-nordic-seal-omega3-s3',
      ]);

      const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
      const s3 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'];
      const s2Daily = calculateLynaProductForServings(s2, 2);
      const s3Daily = calculateLynaProductForServings(s3, 2);

      // S2: 2 capsules = 1500 mg Total Omega-3, 1000 mg DHA, 300 mg EPA, 1300 mg DHA+EPA
      expect(s2Daily.fattyAcids.totalOmega3Mg).toBe(1500);
      expect(s2Daily.fattyAcids.dhaMg).toBe(1000);
      expect(s2Daily.fattyAcids.epaMg).toBe(300);
      expect(s2Daily.fattyAcids.dhaPlusEpaMg).toBe(1300);

      // S3: 2 capsules = 1200 mg Total Omega-3, 400 mg DHA, 600 mg EPA, 1000 mg DHA+EPA
      expect(s3Daily.fattyAcids.totalOmega3Mg).toBe(1200);
      expect(s3Daily.fattyAcids.dhaMg).toBe(400);
      expect(s3Daily.fattyAcids.epaMg).toBe(600);
      expect(s3Daily.fattyAcids.dhaPlusEpaMg).toBe(1000);
    });

    it('never converts unknown/undeclared fields to 0 and flags unconfirmed discrepancies', () => {
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
      const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
      const s3 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'];

      // S2 & S3: undeclared energy, macros, ALA, Omega-6 stay strictly null
      for (const omega of [s2, s3]) {
        expect(omega.perServingUnit.energyKcal).toBeNull();
        expect(omega.perServingUnit.proteinG).toBeNull();
        expect(omega.perServingUnit.carbohydrateG).toBeNull();
        expect(omega.perServingUnit.fatG).toBeNull();
        expect(omega.perServingUnit.sodiumMg).toBeNull();
        expect(omega.perServingFattyAcids.alaMg).toBeNull();
        expect(omega.perServingFattyAcids.omega6Mg).toBeNull();

        const calc = calculateLynaProductForServings(omega, 2);
        expect(calc.energyDeclared).toBe(false);
        expect(calc.incompleteEnergy).toBe(true);
        expect(calc.incompleteMacros).toBe(true);
        expect(calc.nutrients.proteinG).toBeNull();
        expect(calc.nutrients.carbohydrateG).toBeNull();
        expect(calc.nutrients.fatG).toBeNull();
      }

      // Ultra Colostrum: verified energy (208 kJ ≈ 50 kcal), macros & 16 verified micronutrients
      // (including Vitamin C 53 mg/16g, Vitamin A 416 µg RAE/16g, Vitamin B9 299.2 µg DFE/16g)
      expect(colostrum.perServingUnit.energyKj).toBe(208);
      expect(colostrum.perServingUnit.fiberG).toBeNull();
      expect(colostrum.perServingMicronutrients.calcium?.amountPerServing).toBe(1000);
      expect(colostrum.perServingMicronutrients.vitamin_b7?.amountPerServing).toBe(53);
      expect(colostrum.perServingMicronutrients.vitamin_c?.amountPerServing).toBe(53);
      expect(colostrum.perServingMicronutrients.vitamin_a?.amountPerServing).toBe(416);
      expect(colostrum.perServingMicronutrients.vitamin_b9?.amountPerServing).toBe(299.2);
      expect(colostrum.unconfirmedNutrients).toEqual([]);
      expect(colostrum.verificationStatus).toBe('verified');

      // Provenance & no disease-treatment claims
      for (const prod of LYNA_PRODUCTS) {
        expect(prod.dataVersion).toBe(LYNA_PRODUCTS_DATA_VERSION);
        expect(prod.sourceDocuments.length).toBeGreaterThanOrEqual(2);
        expect(prod.disclaimer).toContain('không phải là thuốc');
        expect(JSON.stringify(prod).toLowerCase()).not.toContain('ung thư');
        expect(JSON.stringify(prod).toLowerCase()).not.toContain('hóa trị');
      }
    });
  });

  // =========================================================================
  // B. SUGGESTIONS, ALLERGY FILTERS & NO AUTO-ADD
  // =========================================================================
  describe('B. Gợi ý, lựa chọn & Bộ lọc dị ứng / đối tượng', () => {
    it('never auto-adds any Lyna product when generating 7, 14, or 30-day meal plans', () => {
      const planSummary = computeNutritionPlan(TEST_PROFILE);
      for (const durationDays of [7, 14, 30] as const) {
        const res = generateSevenDayMealPlan({
          profile: TEST_PROFILE,
          planSummary,
          startDate: '2026-12-16',
          durationDays,
          allFoods: FOOD_DATABASE_V2,
          customRecipes: [],
          preferences: EMPTY_PREFS,
          repetitionMode: 'variety',
        });
        expect(res.ok).toBe(true);
        expect(res.mealPlan?.days).toHaveLength(durationDays);
        const lynaItems = res.mealPlan!.days
          .flatMap((d) => d.meals)
          .flatMap((m) => m.items)
          .filter((it) => Boolean(it.lynaProductSnapshot) || getLynaProductById(it.foodId) !== null);
        expect(lynaItems).toHaveLength(0);
      }
    });

    it('applies verified allergy filters and marks unverified cross-contamination as check_required', () => {
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
      const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
      const s3 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'];

      // Dairy-free blocks Ultra Colostrum, marks S2/S3 as check_required (not falsely safe!)
      const dairyPrefs: UserFoodPreferences = { ...EMPTY_PREFS, dietaryPreferences: ['dairy_free'] };
      expect(evaluateLynaProductSuitability(colostrum, TEST_PROFILE, dairyPrefs).blockedByVerifiedAllergy).toBe(true);
      expect(evaluateLynaProductSuitability(s2, TEST_PROFILE, dairyPrefs).status).toBe('check_required');

      // Seafood-free blocks S2 & S3, marks Ultra Colostrum as check_required
      const seafoodPrefs: UserFoodPreferences = { ...EMPTY_PREFS, dietaryPreferences: ['seafood_free'] };
      expect(evaluateLynaProductSuitability(s2, TEST_PROFILE, seafoodPrefs).blockedByVerifiedAllergy).toBe(true);
      expect(evaluateLynaProductSuitability(s3, TEST_PROFILE, seafoodPrefs).blockedByVerifiedAllergy).toBe(true);
      expect(evaluateLynaProductSuitability(colostrum, TEST_PROFILE, seafoodPrefs).status).toBe('check_required');

      // Vegetarian blocks S2 & S3 (fish/seal oil + gelatine), flags Ultra Colostrum for dairy check
      const vegPrefs: UserFoodPreferences = { ...EMPTY_PREFS, dietaryPreferences: ['vegetarian'] };
      expect(evaluateLynaProductSuitability(s2, TEST_PROFILE, vegPrefs).blockedByVerifiedAllergy).toBe(true);
      expect(evaluateLynaProductSuitability(colostrum, TEST_PROFILE, vegPrefs).status).toBe('check_required');

      // Under-12 profile triggers age warning on S2/S3; 12–17 profile is eligible (max 1 capsule/day)
      const child11Profile: UserProfile = { ...TEST_PROFILE, age: 11 };
      expect(evaluateLynaProductSuitability(s2, child11Profile, EMPTY_PREFS).ageWarning).toContain(
        '12 tuổi'
      );
      const teen15Profile: UserProfile = { ...TEST_PROFILE, age: 15 };
      expect(evaluateLynaProductSuitability(s2, teen15Profile, EMPTY_PREFS).ageWarning).toBeNull();

      // Hidden product preference filters visible suggestion list
      const hiddenPrefs: UserFoodPreferences = {
        ...EMPTY_PREFS,
        hiddenLynaProductIds: ['lyna-nordic-seal-omega3-s3'],
      };
      expect(getVisibleLynaProducts(hiddenPrefs).map((p) => p.id)).toEqual([
        'lyna-ultra-colostrum',
        'lyna-nordic-seal-omega3-s2',
      ]);
    });
  });

  // =========================================================================
  // C. NUTRITION & ESSENTIAL FATTY ACIDS RULES
  // =========================================================================
  describe('C. Dinh dưỡng, vi chất & Axit béo thiết yếu (DHA, EPA, Omega-3, ALA, Omega-6)', () => {
    it('strictly separates DHA+EPA, Total Omega-3, ALA, and Omega-6 without conflation', () => {
      const planSummary = computeNutritionPlan(TEST_PROFILE);
      let diary = createDailyDiary('2026-12-16', TEST_PROFILE, planSummary);
      const rice = FOOD_DATABASE_V2.find((f) => f.id === 'com-trang')!;
      const riceItem = createMealItemFromFood({
        food: rice,
        weightG: 150,
        quantity: 150,
        portionId: null,
        entryMethod: 'search',
      });
      diary = addMealItemToDiary(diary, 'lunch', riceItem, { allowRapidDuplicate: true });

      const s2Item = createMealItemFromLynaProduct({
        product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'],
        servings: 2,
      });
      diary = addMealItemToDiary(diary, 'lunch', s2Item, { allowRapidDuplicate: true });

      const fa = summarizeDailyFattyAcidsFromDiary(diary);
      expect(fa.totalItemsCount).toBe(2);
      expect(fa.dhaMg).toBe(1000);
      expect(fa.epaMg).toBe(300);
      expect(fa.dhaPlusEpaMg).toBe(1300);
      expect(fa.totalOmega3Mg).toBe(1500); // Distinct from DHA+EPA (1300)!
      expect(fa.alaMg).toBeNull(); // DHA/EPA NEVER summed into ALA!
      expect(fa.omega6Mg).toBeNull(); // Omega-6 NEVER inferred!
      expect(fa.hasMissingRegularFoodData).toBe(true); // Rice lacks fatty acid data
      expect(fa.dhaPlusEpaCoveredCount).toBe(1);

      // Diary energy & macros: S2 did NOT fabricate kcal or macros on top of rice
      const summary = summarizeDailyDiary(diary);
      expect(summary.consumed.energyKcal).toBe(riceItem.nutrientsSnapshot.energyKcal);
      expect(summary.hasIncompleteMacros).toBe(true);
    });

    it('updates daily calories, macros, and verified micronutrients when adding & editing Ultra Colostrum scoops (strict 1 muỗng = 10 g)', () => {
      const planSummary = computeNutritionPlan(TEST_PROFILE);
      let diary = createDailyDiary('2026-12-16', TEST_PROFILE, planSummary);
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];

      // Strict linear convention: 1 muỗng = 10 g bột
      expect(resolveLynaPowderGrams(colostrum, 0.5)).toBe(5);
      expect(resolveLynaPowderGrams(colostrum, 1)).toBe(10);
      expect(resolveLynaPowderGrams(colostrum, 1.5)).toBe(15);
      expect(resolveLynaPowderGrams(colostrum, 3)).toBe(30);

      const colItem = createMealItemFromLynaProduct({
        product: colostrum,
        servings: 1.5, // 1,5 muỗng = 15 g bột -> scaled from 16 g verified label (15/16)
      });
      diary = addMealItemToDiary(diary, 'breakfast', colItem, { allowRapidDuplicate: true });

      let sum = summarizeDailyDiary(diary);
      expect(sum.consumed.energyKcal).toBe(47);
      expect(sum.consumed.proteinG).toBe(2.4);
      expect(sum.consumed.carbohydrateG).toBe(8.3);

      let micro = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      const ca = micro.items.find((i) => i.nutrient.id === 'calcium');
      const biotin = micro.items.find((i) => i.nutrient.id === 'vitamin_b7');
      const vitC = micro.items.find((i) => i.nutrient.id === 'vitamin_c');
      const vitA = micro.items.find((i) => i.nutrient.id === 'vitamin_a');
      const vitB9 = micro.items.find((i) => i.nutrient.id === 'vitamin_b9');
      expect(ca?.totalKnown).toBe(937.5);
      expect(biotin?.totalKnown).toBe(49.69);
      expect(vitC?.totalKnown).toBe(49.69);
      expect(vitA?.totalKnown).toBe(390);
      expect(vitB9?.totalKnown).toBe(280.5);

      // Edit serving to 1 muỗng (10 g bột) -> 625 mg Canxi, 31 kcal
      diary = updateLynaMealItemServings(diary, 'breakfast', colItem.id, 1);
      sum = summarizeDailyDiary(diary);
      expect(sum.consumed.energyKcal).toBe(31);
      expect(sum.consumed.proteinG).toBe(1.6);
      micro = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      expect(micro.items.find((i) => i.nutrient.id === 'calcium')?.totalKnown).toBe(625);

      // Edit serving to 3 muỗng (30 g bột) -> 1875 mg Canxi, 93 kcal
      diary = updateLynaMealItemServings(diary, 'breakfast', colItem.id, 3);
      sum = summarizeDailyDiary(diary);
      expect(sum.consumed.energyKcal).toBe(93);
      expect(sum.consumed.proteinG).toBe(4.9);
      micro = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      expect(micro.items.find((i) => i.nutrient.id === 'calcium')?.totalKnown).toBe(1875);
    });

    it('enforces age-based servings, 2-capsule label default for Omega-3 S2/S3, and auto-hides once daily max is reached', () => {
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
      const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
      const s3 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'];

      // Official cover + label images
      expect(colostrum.imageUrl).toContain('ultra-colostrum-cover.jpg');
      expect(colostrum.labelImageUrl).toContain('ultra-colostrum-label.jpg');
      expect(s2.imageUrl).toContain('nordic-seal-omega3-s2-cover.jpg');
      expect(s3.imageUrl).toContain('nordic-seal-omega3-s3-cover.jpg');

      // Child 3-12y: Ultra Colostrum 1 muỗng/lần, max 2 muỗng/ngày; S2/S3 ineligible (<18)
      const childColRule = getAgeBasedLynaDoseRule(colostrum, 8);
      expect(childColRule.eligibleByAge).toBe(true);
      expect(childColRule.perDoseServings).toBe(1);
      expect(childColRule.maxDailyServings).toBe(2);
      expect(getAgeBasedLynaDoseRule(s2, 8).eligibleByAge).toBe(false);

      expect(resolveDailyLynaAllowance(colostrum, 8, 1).suggestedServingsForNextMeal).toBe(1);
      expect(resolveDailyLynaAllowance(colostrum, 8, 2).isDailyMaxReached).toBe(true);

      // Adult >12y: Ultra Colostrum 1,5 muỗng/lần, max 3 muỗng/ngày
      const adultColRule = getAgeBasedLynaDoseRule(colostrum, 30);
      expect(adultColRule.perDoseServings).toBe(1.5);
      expect(adultColRule.maxDailyServings).toBe(3);
      expect(resolveDailyLynaAllowance(colostrum, 30, 2).suggestedServingsForNextMeal).toBe(1);
      expect(resolveDailyLynaAllowance(colostrum, 30, 3).isDailyMaxReached).toBe(true);

      // Omega-3 S2/S3 (≥18y): label default 2 viên/lần; if 1 viên already used -> 1 viên remaining; at 2 -> max reached
      const s2Day0 = resolveDailyLynaAllowance(s2, 30, 0);
      expect(s2Day0.suggestedServingsForNextMeal).toBe(2);
      expect(s2Day0.maxDailyServings).toBe(2);
      const s2Day1 = resolveDailyLynaAllowance(s2, 30, 1);
      expect(s2Day1.suggestedServingsForNextMeal).toBe(1);
      expect(s2Day1.isDailyMaxReached).toBe(false);
      const s2Day2 = resolveDailyLynaAllowance(s2, 30, 2);
      expect(s2Day2.isDailyMaxReached).toBe(true);
    });

    it('looks up verified Lyna label nutrients without using daily intake to infer a dose', () => {
      const params = {
        nutrientIds: ['calcium', 'vitamin_d', 'vitamin_c', 'zinc'] as const,
        profile: TEST_PROFILE,
        preferences: EMPTY_PREFS,
      };
      const findMatches = (preferences = params.preferences, profile = params.profile) =>
        getLynaMicronutrientLabelMatches({
          nutrientIds: [...params.nutrientIds], preferences, profile,
        });

      expect(findMatches()).toEqual([{
        product: LYNA_PRODUCT_MAP['lyna-ultra-colostrum'],
        matchedNutrientIds: ['calcium', 'vitamin_d', 'vitamin_c'],
      }]);
      expect(findMatches({ ...EMPTY_PREFS, dietaryPreferences: ['dairy_free'] })).toEqual([]);
      expect(findMatches({ ...EMPTY_PREFS, hiddenLynaProductIds: ['lyna-ultra-colostrum'] })).toEqual([]);
      expect(findMatches(EMPTY_PREFS, { ...TEST_PROFILE, age: 2 })).toEqual([]);
    });

    it('caps a micronutrient recommendation at the remaining allowance in the selected meal', () => {
      const params: Parameters<typeof generateLynaMicronutrientRecommendations>[0] = {
        selectedSelection: 'calcium',
        trackedNutrientIds: ['calcium'],
        deficits: {
          calcium: {
            nutrientId: 'calcium', targetValue: 1000, totalKnown: 50, unit: 'mg',
            coveredItemCount: 1, totalItemCount: 1, eligibleForReferences: true,
          },
        },
        profile: TEST_PROFILE,
        preferences: EMPTY_PREFS,
        usedTodayByProductId: { 'lyna-ultra-colostrum': 1.5 },
      };
      expect(generateLynaMicronutrientRecommendations({
        ...params, usedInMealByProductId: { 'lyna-ultra-colostrum': 1 },
      })[0]?.suggestedServings).toBe(0.5);
      expect(generateLynaMicronutrientRecommendations({
        ...params, usedInMealByProductId: { 'lyna-ultra-colostrum': 1.5 },
      })).toEqual([]);
      expect(generateLynaMicronutrientRecommendations(params)[0]?.suggestedServings).toBe(1.5);
    });

    it('recommends matching Lyna product and exact scoop dose for verified below-target vitamin/mineral deficits', () => {
      // Deficit: 600 mg Calcium (target 1000 mg, consumed 400 mg, full data) -> Ultra Colostrum 1 muỗng (10 g = 625 mg Ca)
      const recs600 = generateLynaMicronutrientRecommendations({
        selectedSelection: 'calcium',
        trackedNutrientIds: ['calcium', 'iron', 'vitamin_d'],
        deficits: {
          calcium: {
            nutrientId: 'calcium',
            targetValue: 1000,
            totalKnown: 400,
            unit: 'mg',
            coveredItemCount: 2,
            totalItemCount: 2,
            eligibleForReferences: true,
          },
        },
        profile: TEST_PROFILE,
        preferences: EMPTY_PREFS,
        usedTodayByProductId: {},
      });
      expect(recs600).toHaveLength(1);
      expect(recs600[0].product.id).toBe('lyna-ultra-colostrum');
      expect(recs600[0].suggestedServings).toBe(1);
      expect(recs600[0].servingDisplayLabel).toContain('1 muỗng (10 g bột)');
      expect(recs600[0].providedAmount).toBe(625);

      // Deficit: 950 mg Calcium (adult) -> capped at per-dose 1,5 muỗng (15 g = 937,5 mg Ca)
      const recs950 = generateLynaMicronutrientRecommendations({
        selectedSelection: 'calcium',
        trackedNutrientIds: ['calcium'],
        deficits: {
          calcium: {
            nutrientId: 'calcium',
            targetValue: 1000,
            totalKnown: 50,
            unit: 'mg',
            coveredItemCount: 1,
            totalItemCount: 1,
            eligibleForReferences: true,
          },
        },
        profile: TEST_PROFILE,
        preferences: EMPTY_PREFS,
        usedTodayByProductId: {},
      });
      expect(recs950[0].suggestedServings).toBe(1.5);
      expect(recs950[0].providedAmount).toBe(937.5);

      // Nutrient NOT in Ultra Colostrum (zinc) -> should NOT suggest Ultra Colostrum
      const recsZinc = generateLynaMicronutrientRecommendations({
        selectedSelection: 'zinc',
        trackedNutrientIds: ['zinc'],
        deficits: {
          zinc: {
            nutrientId: 'zinc',
            targetValue: 11,
            totalKnown: 3,
            unit: 'mg',
            coveredItemCount: 1,
            totalItemCount: 1,
            eligibleForReferences: true,
          },
        },
        profile: TEST_PROFILE,
        preferences: EMPTY_PREFS,
        usedTodayByProductId: {},
      });
      expect(recsZinc).toHaveLength(0);

      // Already reached daily max (3 muỗng for adult) -> no longer suggested
      const recsMaxed = generateLynaMicronutrientRecommendations({
        selectedSelection: 'calcium',
        trackedNutrientIds: ['calcium'],
        deficits: {
          calcium: {
            nutrientId: 'calcium',
            targetValue: 1000,
            totalKnown: 400,
            unit: 'mg',
            coveredItemCount: 1,
            totalItemCount: 1,
            eligibleForReferences: true,
          },
        },
        profile: TEST_PROFILE,
        preferences: EMPTY_PREFS,
        usedTodayByProductId: { 'lyna-ultra-colostrum': 3 },
      });
      expect(recsMaxed).toHaveLength(0);
    });
  });

  // =========================================================================
  // D. MEAL PLANNER, SKIP/RESTORE, LOCK, DIARY IDEMPOTENCY & HYDRATION
  // =========================================================================
  describe('D. Thực đơn 7/14/30 ngày, bỏ bữa, khóa, chống ghi trùng & nước pha', () => {
    it('blocks adding Lyna product to skipped meal, preserves on skip/restore, respects lock, and never alters confirmed diary', () => {
      const planSummary = computeNutritionPlan(TEST_PROFILE);
      const gen = generateSevenDayMealPlan({
        profile: TEST_PROFILE,
        planSummary,
        startDate: '2026-12-16',
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      });
      let plan = gen.mealPlan!;
      const date = plan.days[0].date;

      // Skip lunch first -> adding S2 to skipped lunch MUST be rejected
      plan = skipPlannedMeal({ mealPlan: plan, date, mealType: 'lunch' });
      const blockedAdd = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'],
        servings: 2,
      });
      expect(blockedAdd.ok).toBe(false);
      expect(blockedAdd.error).toContain('bỏ bữa');

      // Restore lunch -> add S3 (2 capsules) to lunch & Ultra Colostrum (1 serving) to breakfast
      plan = restorePlannedMealWithFeedback({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        allFoods: FOOD_DATABASE_V2,
        preferences: EMPTY_PREFS,
      }).mealPlan;

      const addS3 = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'],
        servings: 2,
      });
      expect(addS3.ok).toBe(true);
      plan = addS3.mealPlan;
      const s3StableId = addS3.addedItem!.stableItemId;

      // Verify day summary reflects S3 fatty acids & same-day count
      const daySum = summarizeMealPlanDay(plan.days[0]);
      expect(daySum.fattyAcids?.dhaMg).toBe(400);
      expect(daySum.fattyAcids?.epaMg).toBe(600);
      expect(daySum.fattyAcids?.dhaPlusEpaMg).toBe(1000);
      expect(daySum.fattyAcids?.totalOmega3Mg).toBe(1200);
      expect(countDailyLynaServingsInPlanDay(plan.days[0], 'lyna-nordic-seal-omega3-s3').totalServings).toBe(2);

      // Lock S3 -> regenerate day -> S3 stays preserved!
      plan = toggleLockPlannedItem(plan, date, 'lunch', s3StableId);
      const regen = regenerateMealPlanDayWithFeedback({
        mealPlan: plan,
        date,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
      });
      plan = regen.mealPlan;
      const lunchAfterRegen = plan.days[0].meals.find((m) => m.mealType === 'lunch')!;
      expect(lunchAfterRegen.items.some((it) => it.stableItemId === s3StableId)).toBe(true);

      // Skip lunch AFTER adding S3 -> S3 stays inside skipped lunch (never moved to another meal) and excluded from active fatty acids!
      plan = skipPlannedMeal({ mealPlan: plan, date, mealType: 'lunch' });
      const skippedLunch = plan.days[0].meals.find((m) => m.mealType === 'lunch')!;
      expect(skippedLunch.items.some((it) => it.stableItemId === s3StableId)).toBe(true);
      expect(summarizeDailyFattyAcidsFromPlanDay(plan.days[0]).dhaPlusEpaMg).toBeNull();
      const otherMealsHasS3 = plan.days[0].meals
        .filter((m) => m.mealType !== 'lunch')
        .some((m) => m.items.some((it) => it.stableItemId === s3StableId));
      expect(otherMealsHasS3).toBe(false);

      // Restore lunch with seafood_free active -> unlogged S3 is cleanly removed with feedback!
      const restoredWithAllergy = restorePlannedMealWithFeedback({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        allFoods: FOOD_DATABASE_V2,
        preferences: { ...EMPTY_PREFS, dietaryPreferences: ['seafood_free'] },
      });
      expect(restoredWithAllergy.removedItems.some((r) => r.foodId === 'lyna-nordic-seal-omega3-s3')).toBe(true);

      // Confirm to diary idempotency & editing plan does not mutate logged diary record
      const restoreClean = restorePlannedMealWithFeedback({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        allFoods: FOOD_DATABASE_V2,
        preferences: EMPTY_PREFS,
      }).mealPlan;
      let diary = createDailyDiary(date, TEST_PROFILE, planSummary);
      const confirmedItem = createMealItemFromLynaProduct({
        product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'],
        servings: 2,
        entryMethod: 'planned_confirmed',
        plannedItemId: s3StableId,
        mealPlanId: restoreClean.id,
      });
      diary = addMealItemToDiary(diary, 'lunch', confirmedItem, { allowRapidDuplicate: true });
      // Attempt duplicate confirmation with same plannedItemId -> ignored!
      diary = addMealItemToDiary(diary, 'lunch', { ...confirmedItem, id: 'dup_attempt' }, { allowRapidDuplicate: true });
      expect(diary.meals.find((m) => m.mealType === 'lunch')!.items).toHaveLength(1);

      // Link plan & edit plan serving to 1 capsule -> logged diary record stays at 2 capsules!
      const linkedPlan = markPlannedItemLinkedToDiary({
        mealPlan: restoreClean,
        date,
        mealType: 'lunch',
        stableItemId: s3StableId,
        diaryEntryId: confirmedItem.id,
      });
      const editedPlanRes = updateLynaProductServingsInMealPlan({
        mealPlan: linkedPlan,
        date,
        mealType: 'lunch',
        stableItemId: s3StableId,
        newServings: 1,
      });
      expect(editedPlanRes.ok).toBe(true);
      const diaryS3 = diary.meals.find((m) => m.mealType === 'lunch')!.items[0];
      expect(diaryS3.lynaProductSnapshot?.servings).toBe(2);
      expect(diaryS3.fattyAcidsSnapshot?.epaMg).toBe(600);
    });

    it('separates Ultra Colostrum powder, cold mixing water, and plain water with zero double-counting', () => {
      const planSummary = computeNutritionPlan(TEST_PROFILE);
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
      const linkId = 'hlink_lyna_test_1';

      let diary = createDailyDiary('2026-12-16', TEST_PROFILE, planSummary);
      const colItem = createMealItemFromLynaProduct({
        product: colostrum,
        servings: 1,
        mixingWaterMl: 150,
        hydrationLinkId: linkId,
      });
      expect(colItem.waterContentG).toBeNull();
      diary = addMealItemToDiary(diary, 'breakfast', colItem, { allowRapidDuplicate: true });

      const hydBase = createEmptyHydrationLog('2026-12-16', TEST_PROFILE, DEFAULT_HYDRATION_SETTINGS);
      const hydAdd = addHydrationEntryToLog(hydBase, {
        volumeMl: 150,
        time: '08:00',
        beverageType: 'other_beverage',
        label: 'Nước nguội pha Ultra Colostrum',
        linkedMealType: 'breakfast',
        linkedMealItemId: colItem.id,
        hydrationLinkId: linkId,
        explicitMixingWaterMl: 150,
        allowRapidDuplicate: true,
      });
      expect(hydAdd.ok).toBe(true);

      const hydSum = summarizeDailyHydration(
        hydAdd.log,
        diary,
        TEST_PROFILE,
        DEFAULT_HYDRATION_SETTINGS,
        true
      );
      // Mixing water is NEVER treated as plain water, and NEVER double-counted!
      expect(hydSum.plainWaterMl).toBe(0);
      expect(hydSum.totalBeverageVolumeMl).toBe(150);
      expect(hydSum.estimatedWaterFromBeveragesMl).toBe(150);
      expect(hydSum.estimatedWaterFromFoodsMl).toBeNull();
      expect(hydSum.estimatedTotalWaterMl).toBe(150);
    });
  });

  // =========================================================================
  // E. BACKUP / RESTORE & PDF EXPORT
  // =========================================================================
  describe('E. Sao lưu / khôi phục (tương thích ngược) & Xuất PDF', () => {
    it('exports and restores v5.0.0 backups with Lyna products, accepts legacy v4.0.0 backups, and rejects broken JSON safely', () => {
      const planSummary = computeNutritionPlan(TEST_PROFILE);
      saveUserProfile(TEST_PROFILE);

      let plan = generateSevenDayMealPlan({
        profile: TEST_PROFILE,
        planSummary,
        startDate: '2026-12-16',
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      }).mealPlan!;

      plan = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date: '2026-12-16',
        mealType: 'breakfast',
        product: LYNA_PRODUCT_MAP['lyna-ultra-colostrum'],
        servings: 1,
      }).mealPlan;

      let diary = createDailyDiary('2026-12-16', TEST_PROFILE, planSummary);
      const s2Item = createMealItemFromLynaProduct({
        product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'],
        servings: 2,
      });
      diary = addMealItemToDiary(diary, 'lunch', s2Item, { allowRapidDuplicate: true });

      saveDiaries({ '2026-12-16': diary });
      saveMealPlan(plan);
      saveHydrationLogs({});
      saveFoodPreferences({
        ...EMPTY_PREFS,
        hiddenLynaProductIds: ['lyna-nordic-seal-omega3-s3'],
      });

      const exported = exportAllDataJson();
      expect(JSON.parse(exported).schemaVersion).toBe(SCHEMA_VERSION);

      // Corrupt JSON import MUST fail without overwriting existing data!
      const badRes = validateAndImportDataJson('{invalid json');
      expect(badRes.ok).toBe(false);
      expect(loadMealPlan()?.days[0].meals[0].items.some((i) => i.foodId === 'lyna-ultra-colostrum')).toBe(true);

      // Re-import valid v5 backup after clearing storage
      installMockLocalStorage();
      const goodRes = validateAndImportDataJson(exported);
      expect(goodRes.ok).toBe(true);
      expect(loadDiaries()['2026-12-16'].meals.find((m) => m.mealType === 'lunch')!.items[0].fattyAcidsSnapshot?.dhaMg).toBe(1000);
      expect(loadFoodPreferences().hiddenLynaProductIds).toEqual(['lyna-nordic-seal-omega3-s3']);

      // Legacy v4.0.0 backup (no hiddenLynaProductIds / no Lyna fields) imports cleanly!
      const v4Backup = JSON.stringify({
        schemaVersion: '4.0.0',
        exportedAt: '2026-12-10T00:00:00.000Z',
        profile: TEST_PROFILE,
        diaries: {},
        customFoods: [],
        customRecipes: [],
        preferences: {
          favoriteFoodIds: ['com-trang'],
          recentFoodIds: [],
          excludedFoodIds: [],
          dietaryPreferences: [],
        },
        appSettings: { timezone: 'Asia/Ho_Chi_Minh', macroDisplayMode: 'grams' },
      });
      const v4Res = validateAndImportDataJson(v4Backup);
      expect(v4Res.ok).toBe(true);
      expect(loadFoodPreferences().favoriteFoodIds).toEqual(['com-trang']);
      expect(loadFoodPreferences().hiddenLynaProductIds).toEqual([]);
    });

    it('renders Lyna products cleanly with verified serving units in PDF export', () => {
      const planSummary = computeNutritionPlan(TEST_PROFILE);
      let plan = generateSevenDayMealPlan({
        profile: TEST_PROFILE,
        planSummary,
        startDate: '2026-12-16',
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      }).mealPlan!;

      plan = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date: '2026-12-16',
        mealType: 'lunch',
        product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'],
        servings: 2,
      }).mealPlan;

      const lunch = plan.days[0].meals.find((m) => m.mealType === 'lunch')!;
      const cell = resolveMealPdfCell(lunch);
      expect(cell.kind).toBe('items');
      if (cell.kind === 'items') {
        const s2Cell = cell.items.find((i) => i.isLynaProduct);
        expect(s2Cell?.servingText).toBe('2 viên');
      }

      const lines = formatMealCellLines(lunch);
      expect(lines.some((l) => l.includes('Nordic Seal Omega-3 S2 (2 viên)'))).toBe(true);

      const html = buildMealPlanPrintHtml(plan, TEST_PROFILE);
      expect(html).toContain('Nordic Seal Omega-3 S2');
      expect(html).toContain('2 viên');
      expect(html).toContain('[SP Lyna]');
    });
  });

  // =========================================================================
  // F. REGRESSION SUITE FOR BUGS 2, 3, 4, 5 (b208630 QA FIXES)
  // =========================================================================
  describe('F. Hồi quy 4 lỗi QA (Lỗi 2, 3, 4, 5)', () => {
    const MALE_28: UserProfile = { ...TEST_PROFILE, age: 28 };
    const CHILD_7: UserProfile = {
      ...TEST_PROFILE,
      id: 'profile_child_7',
      age: 7,
      heightCm: 122,
      weightKg: 24,
      targetWeightKg: 24,
    };

    it('Lỗi 2: enforces per-meal dose cap (max 1.5 muỗng/lần adult, max 1 muỗng/lần 7yo), blocks saving over daily cap, and counts only delta on edit', () => {
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];

      // 1) 28yo male with large Vitamin D deficit (14 µg missing vs 3.69 µg/muỗng) -> MUST cap single-meal recommendation at 1.5 muỗng (NOT 3 muỗng!)
      const vitDRecs = generateLynaMicronutrientRecommendations({
        selectedSelection: 'vitamin_d',
        trackedNutrientIds: ['vitamin_d'],
        deficits: {
          vitamin_d: {
            nutrientId: 'vitamin_d',
            targetValue: 15,
            totalKnown: 1,
            unit: 'µg',
            coveredItemCount: 2,
            totalItemCount: 2,
            eligibleForReferences: true,
          },
        },
        profile: MALE_28,
        preferences: EMPTY_PREFS,
        usedTodayByProductId: {},
      });
      expect(vitDRecs).toHaveLength(1);
      expect(vitDRecs[0].suggestedServings).toBe(1.5);
      expect(vitDRecs[0].servingDisplayLabel).toBe('1,5 muỗng (15 g bột)');

      // 2) MealPlan day with 2.5/3 muỗng -> remaining is 0.5 muỗng; trying to add 1 muỗng MUST be blocked at save time
      const planSummary = computeNutritionPlan(MALE_28);
      let plan = generateSevenDayMealPlan({
        profile: MALE_28,
        planSummary,
        startDate: '2026-12-16',
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      }).mealPlan!;
      const date = plan.days[0].date;

      const add1 = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date,
        mealType: 'breakfast',
        product: colostrum,
        servings: 1.5,
        profileAge: 28,
      });
      expect(add1.ok).toBe(true);
      plan = add1.mealPlan;

      const add2 = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        product: colostrum,
        servings: 1,
        profileAge: 28,
      });
      expect(add2.ok).toBe(true);
      plan = add2.mealPlan;

      // Now total is 2.5/3 -> allowance for next meal MUST be 0.5
      const remAfter25 = resolveDailyLynaAllowance(colostrum, 28, 2.5);
      expect(remAfter25.remainingServings).toBe(0.5);
      expect(remAfter25.suggestedServingsForNextMeal).toBe(0.5);

      // Attempt to add 1 muỗng (would total 3.5/3) -> MUST fail and NOT save!
      const overAdd = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date,
        mealType: 'dinner',
        product: colostrum,
        servings: 1,
        profileAge: 28,
      });
      expect(overAdd.ok).toBe(false);
      expect(overAdd.error?.toLowerCase()).toContain('vượt');
      expect(
        countCombinedDailyLynaServings({ date, productId: colostrum.id, mealPlanDay: overAdd.mealPlan.days[0] })
          .totalServings
      ).toBe(2.5);

      // Edit existing lunch item (1.0 -> 1.5 muỗng): delta = +0.5 -> total 3.0/3 -> MUST succeed!
      const editOk = updateLynaProductServingsInMealPlan({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        stableItemId: add2.addedItem!.stableItemId,
        newServings: 1.5,
        profileAge: 28,
      });
      expect(editOk.ok).toBe(true);
      expect(
        countCombinedDailyLynaServings({ date, productId: colostrum.id, mealPlanDay: editOk.mealPlan.days[0] })
          .totalServings
      ).toBe(3);

      // Edit existing lunch item to 2.0 muỗng -> MUST fail (exceeds per-meal 1.5 & daily 3.0)
      const editOver = updateLynaProductServingsInMealPlan({
        mealPlan: editOk.mealPlan,
        date,
        mealType: 'lunch',
        stableItemId: add2.addedItem!.stableItemId,
        newServings: 2,
        profileAge: 28,
      });
      expect(editOver.ok).toBe(false);

      // Adding 0.5 muỗng to dinner from the 2.5 state -> succeeds cleanly (3.0/3)
      const add3 = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date,
        mealType: 'dinner',
        product: colostrum,
        servings: 0.5,
        profileAge: 28,
      });
      expect(add3.ok).toBe(true);
      expect(
        countCombinedDailyLynaServings({ date, productId: colostrum.id, mealPlanDay: add3.mealPlan.days[0] })
          .totalServings
      ).toBe(3);

      // 3) Child 7yo: max 1 muỗng/lần and max 2 muỗng/ngày
      const childPlan = generateSevenDayMealPlan({
        profile: CHILD_7,
        planSummary: computeNutritionPlan(CHILD_7),
        startDate: '2026-12-16',
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      }).mealPlan!;

      // 1.5 muỗng in one meal -> rejected (per-meal max is 1)
      const childOverDose = addLynaProductToPlannedMeal({
        mealPlan: childPlan,
        date,
        mealType: 'breakfast',
        product: colostrum,
        servings: 1.5,
        profileAge: 7,
      });
      expect(childOverDose.ok).toBe(false);

      // 1 + 1 across two meals -> succeeds; 3rd meal 0.5 -> rejected
      const childM1 = addLynaProductToPlannedMeal({
        mealPlan: childPlan,
        date,
        mealType: 'breakfast',
        product: colostrum,
        servings: 1,
        profileAge: 7,
      });
      expect(childM1.ok).toBe(true);
      const childM2 = addLynaProductToPlannedMeal({
        mealPlan: childM1.mealPlan,
        date,
        mealType: 'lunch',
        product: colostrum,
        servings: 1,
        profileAge: 7,
      });
      expect(childM2.ok).toBe(true);
      const childM3 = addLynaProductToPlannedMeal({
        mealPlan: childM2.mealPlan,
        date,
        mealType: 'dinner',
        product: colostrum,
        servings: 0.5,
        profileAge: 7,
      });
      expect(childM3.ok).toBe(false);
    });

    it('Lỗi 3: defaults Omega-3 S2 & S3 to 2 capsules per dose while supporting user-chosen 1+1 split across 2 meals', () => {
      const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
      const s3 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'];
      const planSummary = computeNutritionPlan(MALE_28);
      const date = '2026-12-16';

      for (const prod of [s2, s3]) {
        const expectedDha2 = prod.id === 'lyna-nordic-seal-omega3-s2' ? 1000 : 400;
        const expectedEpa2 = prod.id === 'lyna-nordic-seal-omega3-s2' ? 300 : 600;
        const expectedTotal2 = prod.id === 'lyna-nordic-seal-omega3-s2' ? 1500 : 1200;

        // Default at 0 used -> 2 capsules once daily
        const a0 = resolveDailyLynaAllowance(prod, 28, 0);
        expect(a0.eligibleByAge).toBe(true);
        expect(a0.perDoseServings).toBe(2);
        expect(a0.suggestedServingsForNextMeal).toBe(2);
        expect(a0.maxDailyServings).toBe(2);

        // Mode A: 2 capsules in 1 meal (lunch)
        let diaryA = createDailyDiary(date, MALE_28, planSummary);
        diaryA = addMealItemToDiary(
          diaryA,
          'lunch',
          createMealItemFromLynaProduct({ product: prod, servings: 2 }),
          { allowRapidDuplicate: true }
        );
        const faA = summarizeDailyFattyAcidsFromDiary(diaryA);
        expect(faA.dhaMg).toBe(expectedDha2);
        expect(faA.epaMg).toBe(expectedEpa2);
        expect(faA.totalOmega3Mg).toBe(expectedTotal2);
        const usedA = countCombinedDailyLynaServings({ date, productId: prod.id, diary: diaryA }).totalServings;
        expect(usedA).toBe(2);
        expect(resolveDailyLynaAllowance(prod, 28, usedA).isDailyMaxReached).toBe(true);

        // Mode B: user-chosen 1 + 1 split across breakfast & dinner
        let diaryB = createDailyDiary(date, MALE_28, planSummary);
        diaryB = addMealItemToDiary(
          diaryB,
          'breakfast',
          createMealItemFromLynaProduct({ product: prod, servings: 1 }),
          { allowRapidDuplicate: true }
        );
        const usedB1 = countCombinedDailyLynaServings({ date, productId: prod.id, diary: diaryB }).totalServings;
        expect(usedB1).toBe(1);
        const a1 = resolveDailyLynaAllowance(prod, 28, usedB1);
        expect(a1.remainingServings).toBe(1);
        expect(a1.suggestedServingsForNextMeal).toBe(1);
        expect(a1.isDailyMaxReached).toBe(false);

        // Trying to add 2 capsules at dinner when 1 is already logged MUST fail validation
        const overCheck = validateLynaServingLimit({
          product: prod,
          age: 28,
          requestedServings: 2,
          combinedUsedToday: usedB1,
        });
        expect(overCheck.ok).toBe(false);

        diaryB = addMealItemToDiary(
          diaryB,
          'dinner',
          createMealItemFromLynaProduct({ product: prod, servings: 1 }),
          { allowRapidDuplicate: true }
        );
        const faB = summarizeDailyFattyAcidsFromDiary(diaryB);
        expect(faB.dhaMg).toBe(expectedDha2);
        expect(faB.epaMg).toBe(expectedEpa2);
        expect(faB.totalOmega3Mg).toBe(expectedTotal2);
        const usedB2 = countCombinedDailyLynaServings({ date, productId: prod.id, diary: diaryB }).totalServings;
        expect(usedB2).toBe(2);
        expect(resolveDailyLynaAllowance(prod, 28, usedB2).isDailyMaxReached).toBe(true);
      }
    });

    it('Lỗi 4: synchronizes daily remaining across Diary + unlinked active MealPlan, deduplicates linked items, and updates on skip/restore/date-switch', () => {
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
      const planSummary = computeNutritionPlan(MALE_28);
      let plan = generateSevenDayMealPlan({
        profile: MALE_28,
        planSummary,
        startDate: '2026-12-16',
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      }).mealPlan!;
      const day0Date = plan.days[0].date;
      const day1Date = plan.days[1].date;

      // Case 1: 3/3 muỗng logged directly in Diary -> MealPlanner MUST see 0 remaining & stop suggesting
      let diary = createDailyDiary(day0Date, MALE_28, planSummary);
      diary = addMealItemToDiary(
        diary,
        'breakfast',
        createMealItemFromLynaProduct({ product: colostrum, servings: 1.5 }),
        { allowRapidDuplicate: true }
      );
      diary = addMealItemToDiary(
        diary,
        'dinner',
        createMealItemFromLynaProduct({ product: colostrum, servings: 1.5 }),
        { allowRapidDuplicate: true }
      );
      const usedFullDiary = getCombinedUsedTodayByProductId({
        date: day0Date,
        diary,
        mealPlanDay: plan.days[0],
      });
      expect(usedFullDiary[colostrum.id]).toBe(3);
      expect(resolveDailyLynaAllowance(colostrum, 28, usedFullDiary[colostrum.id]!).isDailyMaxReached).toBe(true);
      const blockedPlanAdd = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date: day0Date,
        mealType: 'lunch',
        product: colostrum,
        servings: 0.5,
        profileAge: 28,
        diaryForDate: diary,
      });
      expect(blockedPlanAdd.ok).toBe(false);

      // Case 2: 1.5 muỗng logged in Diary + 1.5 muỗng unlinked planned in MealPlan -> combined 3/3 (0 remaining)
      let diaryHalf = createDailyDiary(day0Date, MALE_28, planSummary);
      diaryHalf = addMealItemToDiary(
        diaryHalf,
        'breakfast',
        createMealItemFromLynaProduct({ product: colostrum, servings: 1.5 }),
        { allowRapidDuplicate: true }
      );
      const addPlanLunch = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date: day0Date,
        mealType: 'lunch',
        product: colostrum,
        servings: 1.5,
        profileAge: 28,
        diaryForDate: diaryHalf,
      });
      expect(addPlanLunch.ok).toBe(true);
      plan = addPlanLunch.mealPlan;
      const lunchStableId = addPlanLunch.addedItem!.stableItemId;

      const combinedHalfAndHalf = countCombinedDailyLynaServings({
        date: day0Date,
        productId: colostrum.id,
        diary: diaryHalf,
        mealPlanDay: plan.days[0],
      });
      expect(combinedHalfAndHalf.diaryLoggedServings).toBe(1.5);
      expect(combinedHalfAndHalf.unlinkedPlannedServings).toBe(1.5);
      expect(combinedHalfAndHalf.totalServings).toBe(3);
      expect(resolveDailyLynaAllowance(colostrum, 28, combinedHalfAndHalf.totalServings).isDailyMaxReached).toBe(true);

      // Case 3: Skip lunch in MealPlan -> unlinked 1.5 excluded -> combined drops to 1.5 (remaining 1.5); Restore -> back to 3.0
      plan = skipPlannedMeal({ mealPlan: plan, date: day0Date, mealType: 'lunch' });
      expect(
        countCombinedDailyLynaServings({
          date: day0Date,
          productId: colostrum.id,
          diary: diaryHalf,
          mealPlanDay: plan.days[0],
        }).totalServings
      ).toBe(1.5);
      plan = restorePlannedMealWithFeedback({
        mealPlan: plan,
        date: day0Date,
        mealType: 'lunch',
        allFoods: FOOD_DATABASE_V2,
        preferences: EMPTY_PREFS,
      }).mealPlan;
      expect(
        countCombinedDailyLynaServings({
          date: day0Date,
          productId: colostrum.id,
          diary: diaryHalf,
          mealPlanDay: plan.days[0],
        }).totalServings
      ).toBe(3);

      // Case 4: Confirm planned lunch (1.5 -> actual 1.0 in Diary) -> linked item counted ONCE by actual Diary amount (1.5 + 1.0 = 2.5, remaining 0.5)
      const confirmedLunchItem = createMealItemFromLynaProduct({
        product: colostrum,
        servings: 1.0,
        entryMethod: 'planned_confirmed',
        plannedItemId: lunchStableId,
        mealPlanId: plan.id,
      });
      diaryHalf = addMealItemToDiary(diaryHalf, 'lunch', confirmedLunchItem, { allowRapidDuplicate: true });
      plan = markPlannedItemLinkedToDiary({
        mealPlan: plan,
        date: day0Date,
        mealType: 'lunch',
        stableItemId: lunchStableId,
        diaryEntryId: confirmedLunchItem.id,
      });
      const combinedAfterLink = countCombinedDailyLynaServings({
        date: day0Date,
        productId: colostrum.id,
        diary: diaryHalf,
        mealPlanDay: plan.days[0],
      });
      expect(combinedAfterLink.diaryLoggedServings).toBe(2.5);
      expect(combinedAfterLink.unlinkedPlannedServings).toBe(0);
      expect(combinedAfterLink.totalServings).toBe(2.5);
      expect(resolveDailyLynaAllowance(colostrum, 28, combinedAfterLink.totalServings).remainingServings).toBe(0.5);

      // Case 5: Switch date to day1Date -> completely independent (0 used, 3 remaining)
      const day1Combined = countCombinedDailyLynaServings({
        date: day1Date,
        productId: colostrum.id,
        diary: undefined,
        mealPlanDay: plan.days[1],
      });
      expect(day1Combined.totalServings).toBe(0);
      expect(resolveDailyLynaAllowance(colostrum, 28, day1Combined.totalServings).remainingServings).toBe(3);
    });

    it('Lỗi 5: enforces 3-state micronutrient deficit logic (insufficient_data, below_target, met_or_exceeded) and reference_disabled', () => {
      // 1) Empty day (totalItemCount = 0) -> insufficient_data, NEVER assumes 0 -> 800 mg deficit!
      const evalEmpty = evaluateMicronutrientDeficitStatus({
        nutrientId: 'calcium',
        targetValue: 800,
        totalKnown: null,
        unit: 'mg',
        coveredItemCount: 0,
        totalItemCount: 0,
        eligibleForReferences: true,
      });
      expect(evalEmpty.state).toBe('insufficient_data');
      expect(evalEmpty.deficitAmount).toBeNull();
      expect(
        generateLynaMicronutrientRecommendations({
          selectedSelection: 'calcium',
          trackedNutrientIds: ['calcium'],
          deficits: {
            calcium: {
              nutrientId: 'calcium',
              targetValue: 800,
              totalKnown: null,
              unit: 'mg',
              coveredItemCount: 0,
              totalItemCount: 0,
              eligibleForReferences: true,
            },
          },
          profile: MALE_28,
          preferences: EMPTY_PREFS,
          usedTodayByProductId: {},
        })
      ).toHaveLength(0);

      // 2) Partial food data (1 of 2 items missing Calcium) -> insufficient_data, NO auto-suggestion
      const evalPartial = evaluateMicronutrientDeficitStatus({
        nutrientId: 'calcium',
        targetValue: 800,
        totalKnown: 300,
        unit: 'mg',
        coveredItemCount: 1,
        totalItemCount: 2,
        eligibleForReferences: true,
      });
      expect(evalPartial.state).toBe('insufficient_data');
      expect(evalPartial.deficitAmount).toBeNull();

      // 3) Full data & below target (500 / 800 mg -> deficit exactly 300 mg) -> below_target, suggests 0.5 muỗng (312.5 mg)
      const evalBelow = evaluateMicronutrientDeficitStatus({
        nutrientId: 'calcium',
        targetValue: 800,
        totalKnown: 500,
        unit: 'mg',
        coveredItemCount: 2,
        totalItemCount: 2,
        eligibleForReferences: true,
      });
      expect(evalBelow.state).toBe('below_target');
      expect(evalBelow.deficitAmount).toBe(300);
      const recsBelow = generateLynaMicronutrientRecommendations({
        selectedSelection: 'calcium',
        trackedNutrientIds: ['calcium'],
        deficits: {
          calcium: {
            nutrientId: 'calcium',
            targetValue: 800,
            totalKnown: 500,
            unit: 'mg',
            coveredItemCount: 2,
            totalItemCount: 2,
            eligibleForReferences: true,
          },
        },
        profile: MALE_28,
        preferences: EMPTY_PREFS,
        usedTodayByProductId: {},
      });
      expect(recsBelow).toHaveLength(1);
      expect(recsBelow[0].suggestedServings).toBe(0.5);
      expect(recsBelow[0].providedAmount).toBe(312.5);

      // 4) Exact target (800 / 800) AND above target (1000 / 800) -> met_or_exceeded, removed in BOTH single and ALL_TRACKED modes
      for (const loggedCa of [800, 1000]) {
        const evalMet = evaluateMicronutrientDeficitStatus({
          nutrientId: 'calcium',
          targetValue: 800,
          totalKnown: loggedCa,
          unit: 'mg',
          coveredItemCount: 1,
          totalItemCount: 1,
          eligibleForReferences: true,
        });
        expect(evalMet.state).toBe('met_or_exceeded');
        expect(evalMet.deficitAmount).toBe(0);

        for (const mode of ['calcium', 'ALL_TRACKED'] as const) {
          const recsMet = generateLynaMicronutrientRecommendations({
            selectedSelection: mode,
            trackedNutrientIds: ['calcium'],
            deficits: {
              calcium: {
                nutrientId: 'calcium',
                targetValue: 800,
                totalKnown: loggedCa,
                unit: 'mg',
                coveredItemCount: 1,
                totalItemCount: 1,
                eligibleForReferences: true,
              },
            },
            profile: MALE_28,
            preferences: EMPTY_PREFS,
            usedTodayByProductId: {},
          });
          expect(recsMet).toHaveLength(0);
        }
      }

      // 5) Automatic references disabled for profile -> reference_disabled, NO suggestion
      const evalDisabled = evaluateMicronutrientDeficitStatus({
        nutrientId: 'calcium',
        targetValue: null,
        totalKnown: 400,
        unit: 'mg',
        coveredItemCount: 1,
        totalItemCount: 1,
        eligibleForReferences: false,
      });
      expect(evalDisabled.state).toBe('reference_disabled');
      expect(
        generateLynaMicronutrientRecommendations({
          selectedSelection: 'calcium',
          trackedNutrientIds: ['calcium'],
          deficits: {
            calcium: {
              nutrientId: 'calcium',
              targetValue: 800,
              totalKnown: 400,
              unit: 'mg',
              coveredItemCount: 1,
              totalItemCount: 1,
              eligibleForReferences: false,
            },
          },
          profile: MALE_28,
          preferences: EMPTY_PREFS,
          usedTodayByProductId: {},
        })
      ).toHaveLength(0);
    });

    it('Lỗi 2 (bổ sung): enforces cumulative per-meal cap across multiple adds in same meal (7yo 1 muỗng/bữa, 0.5+0.5 ok, 3rd 0.5 blocked, delta edit & linked dedup)', () => {
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
      const date = '2026-12-16';
      const childSummary = computeNutritionPlan(CHILD_7);

      // 1) 7yo logs 1 muỗng in Bữa sáng -> Bữa sáng reaches per-meal max (1/1), Bữa trưa still allows 1 muỗng
      let childDiary = createDailyDiary(date, CHILD_7, childSummary);
      childDiary = addMealItemToDiary(
        childDiary,
        'breakfast',
        createMealItemFromLynaProduct({ product: colostrum, servings: 1 }),
        { allowRapidDuplicate: true }
      );
      const usageAfter1 = countCombinedDailyLynaServings({
        date,
        productId: colostrum.id,
        diary: childDiary,
      });
      expect(usageAfter1.totalServings).toBe(1);
      expect(usageAfter1.byMealType.breakfast).toBe(1);
      expect(usageAfter1.byMealType.lunch ?? 0).toBe(0);

      // Allowance for Bữa sáng -> isMealMaxReached = true, suggested = 0; Bữa trưa -> still suggests 1 muỗng
      const breakfastAllowance = resolveDailyLynaAllowance(colostrum, 7, 1, 1);
      expect(breakfastAllowance.isDailyMaxReached).toBe(false);
      expect(breakfastAllowance.isMealMaxReached).toBe(true);
      expect(breakfastAllowance.suggestedServingsForNextMeal).toBe(0);

      const lunchAllowance = resolveDailyLynaAllowance(colostrum, 7, 1, 0);
      expect(lunchAllowance.isDailyMaxReached).toBe(false);
      expect(lunchAllowance.isMealMaxReached).toBe(false);
      expect(lunchAllowance.suggestedServingsForNextMeal).toBe(1);

      // Manual attempt to add 0.5 muỗng to Bữa sáng MUST be blocked!
      const blockedSameMeal = validateLynaServingLimit({
        product: colostrum,
        age: 7,
        requestedServings: 0.5,
        combinedUsedToday: usageAfter1.totalServings,
        combinedUsedInMeal: usageAfter1.byMealType.breakfast ?? 0,
        mealLabel: 'Bữa sáng',
      });
      expect(blockedSameMeal.ok).toBe(false);
      expect(blockedSameMeal.maxAllowedForThisAction).toBe(0);

      // Adding 1 muỗng to Bữa trưa MUST pass!
      const okOtherMeal = validateLynaServingLimit({
        product: colostrum,
        age: 7,
        requestedServings: 1,
        combinedUsedToday: usageAfter1.totalServings,
        combinedUsedInMeal: usageAfter1.byMealType.lunch ?? 0,
        mealLabel: 'Bữa trưa',
      });
      expect(okOtherMeal.ok).toBe(true);

      // 2) Adding 0.5 + 0.5 muỗng in the SAME meal -> first two succeed (1.0/1), third 0.5 blocked!
      let childPlan = generateSevenDayMealPlan({
        profile: CHILD_7,
        planSummary: childSummary,
        startDate: date,
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      }).mealPlan!;

      const addFirstHalf = addLynaProductToPlannedMeal({
        mealPlan: childPlan,
        date,
        mealType: 'breakfast',
        product: colostrum,
        servings: 0.5,
        profileAge: 7,
      });
      expect(addFirstHalf.ok).toBe(true);
      childPlan = addFirstHalf.mealPlan;

      const addSecondHalf = addLynaProductToPlannedMeal({
        mealPlan: childPlan,
        date,
        mealType: 'breakfast',
        product: colostrum,
        servings: 0.5,
        profileAge: 7,
      });
      expect(addSecondHalf.ok).toBe(true);
      childPlan = addSecondHalf.mealPlan;

      const usedInBreakfast = getCombinedUsedInMealByProductId({
        date,
        mealType: 'breakfast',
        mealPlanDay: childPlan.days[0],
      });
      expect(usedInBreakfast[colostrum.id]).toBe(1);

      const addThirdHalf = addLynaProductToPlannedMeal({
        mealPlan: childPlan,
        date,
        mealType: 'breakfast',
        product: colostrum,
        servings: 0.5,
        profileAge: 7,
      });
      expect(addThirdHalf.ok).toBe(false);

      // Delta edit check: editing one of the two 0.5 items to 1.0 (projected meal = 1.5 > 1.0) MUST fail
      const editOverMeal = updateLynaProductServingsInMealPlan({
        mealPlan: childPlan,
        date,
        mealType: 'breakfast',
        stableItemId: addSecondHalf.addedItem!.stableItemId,
        newServings: 1,
        profileAge: 7,
      });
      expect(editOverMeal.ok).toBe(false);

      // Remove second 0.5 item -> editing first 0.5 to 1.0 (delta +0.5, projected meal 1.0) MUST succeed!
      childPlan = removePlannedItemFromMealPlan({
        mealPlan: childPlan,
        date,
        mealType: 'breakfast',
        stableItemId: addSecondHalf.addedItem!.stableItemId,
      }).mealPlan;
      const editDeltaOk = updateLynaProductServingsInMealPlan({
        mealPlan: childPlan,
        date,
        mealType: 'breakfast',
        stableItemId: addFirstHalf.addedItem!.stableItemId,
        newServings: 1,
        profileAge: 7,
      });
      expect(editDeltaOk.ok).toBe(true);

      // 3) Linked item dedup in same meal: planned 1.0 linked to actual 0.5 in Diary -> counted ONCE as 0.5 in Bữa sáng!
      let linkedDiary = createDailyDiary(date, CHILD_7, childSummary);
      const actualHalf = createMealItemFromLynaProduct({
        product: colostrum,
        servings: 0.5,
        entryMethod: 'planned_confirmed',
        plannedItemId: addFirstHalf.addedItem!.stableItemId,
        mealPlanId: editDeltaOk.mealPlan.id,
      });
      linkedDiary = addMealItemToDiary(linkedDiary, 'breakfast', actualHalf, {
        allowRapidDuplicate: true,
      });
      const linkedPlan = markPlannedItemLinkedToDiary({
        mealPlan: editDeltaOk.mealPlan,
        date,
        mealType: 'breakfast',
        stableItemId: addFirstHalf.addedItem!.stableItemId,
        diaryEntryId: actualHalf.id,
      });
      const linkedUsage = countCombinedDailyLynaServings({
        date,
        productId: colostrum.id,
        diary: linkedDiary,
        mealPlanDay: linkedPlan.days[0],
      });
      expect(linkedUsage.totalServings).toBe(0.5);
      expect(linkedUsage.byMealType.breakfast).toBe(0.5);
      // Can still add 0.5 more to Bữa sáng (total 1.0/1), but NOT 1.0 (would be 1.5/1)
      expect(
        validateLynaServingLimit({
          product: colostrum,
          age: 7,
          requestedServings: 0.5,
          combinedUsedToday: linkedUsage.totalServings,
          combinedUsedInMeal: linkedUsage.byMealType.breakfast ?? 0,
        }).ok
      ).toBe(true);
      expect(
        validateLynaServingLimit({
          product: colostrum,
          age: 7,
          requestedServings: 1,
          combinedUsedToday: linkedUsage.totalServings,
          combinedUsedInMeal: linkedUsage.byMealType.breakfast ?? 0,
        }).ok
      ).toBe(false);
    });

    it('Lỗi 4 (bổ sung): blocks restoring skipped meal if combined daily total would exceed cap (4.5/3), preserves skipped meal, and allows restore after reducing 1.5 muỗng', () => {
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
      const date = '2026-12-16';
      const planSummary = computeNutritionPlan(MALE_28);

      let plan = generateSevenDayMealPlan({
        profile: MALE_28,
        planSummary,
        startDate: date,
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      }).mealPlan!;

      // 1) Adult logs 1.5 muỗng in Diary (Bữa sáng) + plans 1.5 muỗng in Bữa trưa -> combined 3/3
      let diary = createDailyDiary(date, MALE_28, planSummary);
      diary = addMealItemToDiary(
        diary,
        'breakfast',
        createMealItemFromLynaProduct({ product: colostrum, servings: 1.5 }),
        { allowRapidDuplicate: true }
      );
      const addLunch = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        product: colostrum,
        servings: 1.5,
        profileAge: 28,
        diaryForDate: diary,
      });
      expect(addLunch.ok).toBe(true);
      plan = addLunch.mealPlan;
      const lunchItemCountBeforeSkip = plan.days[0].meals.find((m) => m.mealType === 'lunch')!.items.length;

      // 2) Skip Bữa trưa -> remaining becomes 1.5/3
      plan = skipPlannedMeal({ mealPlan: plan, date, mealType: 'lunch' });
      const afterSkipUsage = countCombinedDailyLynaServings({
        date,
        productId: colostrum.id,
        diary,
        mealPlanDay: plan.days[0],
      });
      expect(afterSkipUsage.totalServings).toBe(1.5);

      // 3) Add 1.5 muỗng to Bữa tối -> combined becomes 3/3
      const addDinner = addLynaProductToPlannedMeal({
        mealPlan: plan,
        date,
        mealType: 'dinner',
        product: colostrum,
        servings: 1.5,
        profileAge: 28,
        diaryForDate: diary,
      });
      expect(addDinner.ok).toBe(true);
      plan = addDinner.mealPlan;
      const dinnerLynaId = addDinner.addedItem!.stableItemId;

      // 4) Attempt to restore Bữa trưa -> MUST be blocked (would be 4.5/3 -> excess 1.5 muỗng)!
      const blockedRestore = restorePlannedMealWithFeedback({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        allFoods: FOOD_DATABASE_V2,
        preferences: EMPTY_PREFS,
        profileAge: 28,
        diaryForDate: diary,
      });
      expect(blockedRestore.ok).toBe(false);
      expect(blockedRestore.blockedByLynaLimit).toBe(true);
      expect(blockedRestore.error).toContain('4,5/3');
      expect(blockedRestore.error).toContain('1,5');
      // Bữa trưa MUST stay skipped with all saved items intact!
      const lunchStillSkipped = blockedRestore.mealPlan.days[0].meals.find((m) => m.mealType === 'lunch')!;
      expect(lunchStillSkipped.status).toBe('skipped');
      expect(lunchStillSkipped.items).toHaveLength(lunchItemCountBeforeSkip);
      expect(
        countCombinedDailyLynaServings({
          date,
          productId: colostrum.id,
          diary,
          mealPlanDay: blockedRestore.mealPlan.days[0],
        }).totalServings
      ).toBe(3);

      // 5) Remove 1.5 muỗng from Bữa tối -> retry restore Bữa trưa -> MUST succeed!
      const removeDinnerRes = removePlannedItemFromMealPlan({
        mealPlan: plan,
        date,
        mealType: 'dinner',
        stableItemId: dinnerLynaId,
      });
      expect(removeDinnerRes.ok).toBe(true);
      plan = removeDinnerRes.mealPlan;

      const okRestore = restorePlannedMealWithFeedback({
        mealPlan: plan,
        date,
        mealType: 'lunch',
        allFoods: FOOD_DATABASE_V2,
        preferences: EMPTY_PREFS,
        profileAge: 28,
        diaryForDate: diary,
      });
      expect(okRestore.ok).toBe(true);
      const lunchRestored = okRestore.mealPlan.days[0].meals.find((m) => m.mealType === 'lunch')!;
      expect(lunchRestored.status).toBe('active');
      const finalUsage = countCombinedDailyLynaServings({
        date,
        productId: colostrum.id,
        diary,
        mealPlanDay: okRestore.mealPlan.days[0],
      });
      expect(finalUsage.diaryLoggedServings).toBe(1.5);
      expect(finalUsage.unlinkedPlannedServings).toBe(1.5);
      expect(finalUsage.totalServings).toBe(3);
      expect(resolveDailyLynaAllowance(colostrum, 28, finalUsage.totalServings).isDailyMaxReached).toBe(true);
    });
  });
});
