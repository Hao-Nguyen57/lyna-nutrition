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
  countDailyLynaServingsInPlanDay,
  createMealItemFromLynaProduct,
  evaluateLynaProductSuitability,
  generateLynaMicronutrientRecommendations,
  getAgeBasedLynaDoseRule,
  getVisibleLynaProducts,
  resolveDailyLynaAllowance,
  resolveLynaPowderGrams,
  summarizeDailyFattyAcidsFromDiary,
  summarizeDailyFattyAcidsFromPlanDay,
} from '../lib/lyna/lynaProductEngine';
import { summarizeDailyMicronutrients } from '../lib/micronutrients/micronutrientEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import {
  addLynaProductToPlannedMeal,
  generateSevenDayMealPlan,
  markPlannedItemLinkedToDiary,
  regenerateMealPlanDayWithFeedback,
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

      // Ultra Colostrum: verified energy (208 kJ ≈ 50 kcal), macros & 13 verified micronutrients;
      // disputed Vitamin C (53 mg vs 53 µg), Vitamin A (µg RE vs RAE), Folic Acid (µg vs DFE) held in unconfirmedNutrients
      expect(colostrum.perServingUnit.energyKj).toBe(208);
      expect(colostrum.perServingUnit.fiberG).toBeNull();
      expect(colostrum.perServingMicronutrients.calcium?.amountPerServing).toBe(1000);
      expect(colostrum.perServingMicronutrients.vitamin_b7?.amountPerServing).toBe(53);
      expect(colostrum.perServingMicronutrients.vitamin_c).toBeUndefined();
      expect(colostrum.unconfirmedNutrients.some((u) => u.label === 'Vitamin C')).toBe(true);
      expect(colostrum.verificationStatus).toBe('needs_confirmation');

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

      // Under-18 profile triggers age warning on S2/S3
      const teenProfile: UserProfile = { ...TEST_PROFILE, age: 15 };
      expect(evaluateLynaProductSuitability(s2, teenProfile, EMPTY_PREFS).ageWarning).toContain('18 tuổi');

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

    it('updates daily calories, macros, and verified micronutrients when adding & editing Ultra Colostrum scoops', () => {
      const planSummary = computeNutritionPlan(TEST_PROFILE);
      let diary = createDailyDiary('2026-12-16', TEST_PROFILE, planSummary);
      const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];

      // 1 muỗng = 10 g bột (~31 kcal, 625 mg Canxi); 1,5 muỗng = 16 g bột (~50 kcal, 1.000 mg Canxi)
      expect(resolveLynaPowderGrams(colostrum, 1)).toBe(10);
      expect(resolveLynaPowderGrams(colostrum, 1.5)).toBe(16);
      expect(resolveLynaPowderGrams(colostrum, 3)).toBe(32);

      const colItem = createMealItemFromLynaProduct({
        product: colostrum,
        servings: 1.5, // 1,5 muỗng = 16 g bột chuẩn nhãn
      });
      diary = addMealItemToDiary(diary, 'breakfast', colItem, { allowRapidDuplicate: true });

      let sum = summarizeDailyDiary(diary);
      expect(sum.consumed.energyKcal).toBe(50);
      expect(sum.consumed.proteinG).toBe(2.6);
      expect(sum.consumed.carbohydrateG).toBe(8.9);

      let micro = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      const ca = micro.items.find((i) => i.nutrient.id === 'calcium');
      const biotin = micro.items.find((i) => i.nutrient.id === 'vitamin_b7');
      const vitC = micro.items.find((i) => i.nutrient.id === 'vitamin_c');
      expect(ca?.totalKnown).toBe(1000);
      expect(biotin?.totalKnown).toBe(53);
      expect(vitC?.totalKnown).toBeNull(); // Disputed Vitamin C stays excluded!

      // Edit serving to 1 muỗng (10 g bột) -> 625 mg Canxi, 31 kcal
      diary = updateLynaMealItemServings(diary, 'breakfast', colItem.id, 1);
      sum = summarizeDailyDiary(diary);
      expect(sum.consumed.energyKcal).toBe(31);
      expect(sum.consumed.proteinG).toBe(1.6);
      micro = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      expect(micro.items.find((i) => i.nutrient.id === 'calcium')?.totalKnown).toBe(625);

      // Edit serving to 3 muỗng (32 g bột) -> 2000 mg Canxi, 99 kcal
      diary = updateLynaMealItemServings(diary, 'breakfast', colItem.id, 3);
      sum = summarizeDailyDiary(diary);
      expect(sum.consumed.energyKcal).toBe(99);
      expect(sum.consumed.proteinG).toBe(5.2);
      micro = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      expect(micro.items.find((i) => i.nutrient.id === 'calcium')?.totalKnown).toBe(2000);
    });

    it('enforces age-based servings, 1-capsule split for Omega-3 S2/S3, and auto-hides once daily max is reached', () => {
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

      // Omega-3 S2/S3 (≥18y): split 1 viên/lần × 2 bữa, max 2 viên/ngày
      const s2Day0 = resolveDailyLynaAllowance(s2, 30, 0);
      expect(s2Day0.suggestedServingsForNextMeal).toBe(1);
      expect(s2Day0.maxDailyServings).toBe(2);
      const s2Day1 = resolveDailyLynaAllowance(s2, 30, 1);
      expect(s2Day1.suggestedServingsForNextMeal).toBe(1);
      expect(s2Day1.isDailyMaxReached).toBe(false);
      const s2Day2 = resolveDailyLynaAllowance(s2, 30, 2);
      expect(s2Day2.isDailyMaxReached).toBe(true);
    });

    it('recommends matching Lyna product and exact scoop dose for vitamin/mineral deficits (e.g. 600 mg Calcium -> 1 muỗng)', () => {
      // Deficit: 600 mg Calcium (target 1000 mg, consumed 400 mg) -> should suggest Ultra Colostrum 1 muỗng (10 g = 625 mg Ca)
      const recs600 = generateLynaMicronutrientRecommendations({
        selectedSelection: 'calcium',
        trackedNutrientIds: ['calcium', 'iron', 'vitamin_d'],
        deficits: {
          calcium: { nutrientId: 'calcium', targetValue: 1000, totalKnown: 400, unit: 'mg' },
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

      // Deficit: 950 mg Calcium (adult) -> should suggest 1,5 muỗng (16 g = 1000 mg Ca)
      const recs950 = generateLynaMicronutrientRecommendations({
        selectedSelection: 'calcium',
        trackedNutrientIds: ['calcium'],
        deficits: {
          calcium: { nutrientId: 'calcium', targetValue: 1000, totalKnown: 50, unit: 'mg' },
        },
        profile: TEST_PROFILE,
        preferences: EMPTY_PREFS,
        usedTodayByProductId: {},
      });
      expect(recs950[0].suggestedServings).toBe(1.5);
      expect(recs950[0].providedAmount).toBe(1000);

      // Nutrient NOT in Ultra Colostrum (zinc) -> should NOT suggest Ultra Colostrum
      const recsZinc = generateLynaMicronutrientRecommendations({
        selectedSelection: 'zinc',
        trackedNutrientIds: ['zinc'],
        deficits: {
          zinc: { nutrientId: 'zinc', targetValue: 11, totalKnown: 3, unit: 'mg' },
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
          calcium: { nutrientId: 'calcium', targetValue: 1000, totalKnown: 400, unit: 'mg' },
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
});
