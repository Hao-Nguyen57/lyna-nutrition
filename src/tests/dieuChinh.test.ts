import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import { VDD_2025_MACRO_GUIDELINES } from '../data/vdd2025Reference';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
  summarizeDailyDiary,
  syncMealsWithProfilePreserveItems,
} from '../lib/diary/diaryEngine';
import { generateDailyInsights } from '../lib/diary/insightsEngine';
import { applyRedistributionToDiary } from '../lib/diary/redistributionEngine';
import {
  addHydrationEntryToLog,
  createEmptyHydrationLog,
  summarizeDailyHydration,
  updateHydrationEntryInLog,
} from '../lib/hydration/hydrationEngine';
import {
  calculateLynaMixingWaterMl,
  createMealItemFromLynaProduct,
  rescaleLynaDiaryItem,
  resolveLynaModalMixingWaterMl,
} from '../lib/lyna/lynaProductEngine';
import {
  calculateDailyPortions,
  calculateMealDistribution,
  computeNutritionPlan,
  resolveMealTypesForProfile,
  resolvePreferredSnacksForCount,
} from '../lib/nutrition';
import {
  generateSevenDayMealPlan,
  isMealPlanOutdatedVsProfile,
} from '../lib/planner/mealPlannerEngine';
import { buildVdd2025ProfileRecommendations } from '../lib/vdd2025/vdd2025Engine';
import { DEFAULT_HYDRATION_SETTINGS } from '../services/storageV2';
import { UserFoodPreferences } from '../types/diary';
import { UserProfile } from '../types/user';
import { formatShortSourceCitation, stripCitationLocatorsFromNote } from '../utils/sourceCitation';

const BASE_PROFILE: UserProfile = {
  id: 'dieu_chinh_test',
  name: 'Nguyễn Văn B',
  age: 28,
  biologicalSex: 'male',
  heightCm: 172,
  weightKg: 65,
  targetWeightKg: 65,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4,
  preferredSnackMealTypes: ['afternoon_snack'],
  goal: 'maintain',
  specialCondition: 'none',
  updatedAt: '2026-12-17T00:00:00.000Z',
};

describe('feature/dieu-chinh – Tra cứu, Bữa phụ Nhật ký, Nước pha Sữa non & Chuẩn hóa nguồn', () => {
  it('resolves meal counts (3/4/5/6) and custom snack slots chronologically for Diary & Distribution', () => {
    // 3 meals -> only 3 main meals
    expect(resolveMealTypesForProfile(3, ['morning_snack', 'evening_snack'])).toEqual([
      'breakfast',
      'lunch',
      'dinner',
    ]);

    // 4 meals choosing morning_snack
    expect(resolveMealTypesForProfile(4, ['morning_snack'])).toEqual([
      'breakfast',
      'morning_snack',
      'lunch',
      'dinner',
    ]);

    // 4 meals choosing evening_snack
    expect(resolveMealTypesForProfile(4, ['evening_snack'])).toEqual([
      'breakfast',
      'lunch',
      'dinner',
      'evening_snack',
    ]);

    // 5 meals choosing morning_snack + evening_snack
    expect(resolveMealTypesForProfile(5, ['morning_snack', 'evening_snack'])).toEqual([
      'breakfast',
      'morning_snack',
      'lunch',
      'dinner',
      'evening_snack',
    ]);

    // 6 meals always includes all 3 snacks
    expect(resolveMealTypesForProfile(6, ['morning_snack'])).toEqual([
      'breakfast',
      'morning_snack',
      'lunch',
      'afternoon_snack',
      'dinner',
      'evening_snack',
    ]);

    expect(resolvePreferredSnacksForCount(4, ['evening_snack'])).toEqual(['evening_snack']);

    // Verify calculateMealDistribution & syncMealsWithProfilePreserveItems honor custom snack slot
    const plan = computeNutritionPlan(BASE_PROFILE);
    const portions = calculateDailyPortions({
      macros: plan.macros,
      targetKcal: plan.energy.targetKcal,
      waterRecommendedMl: plan.limits.waterRecommendedMl,
    });
    const dist = calculateMealDistribution({
      mealsPerDay: 4,
      preferredSnackMealTypes: ['morning_snack'],
      macros: plan.macros,
      dailyTargetKcal: plan.energy.targetKcal,
      dailyPortions: portions,
    });
    expect(dist.meals.map((m) => m.id)).toEqual([
      'breakfast',
      'morning_snack',
      'lunch',
      'dinner',
    ]);
    expect(dist.totalPercentage).toBe(100);

    const today = '2026-12-17';
    const diary4Evening = createDailyDiary(today, {
      ...BASE_PROFILE,
      mealsPerDay: 4,
      preferredSnackMealTypes: ['evening_snack'],
    }, plan);
    expect(diary4Evening.meals.map((m) => m.mealType)).toEqual([
      'breakfast',
      'lunch',
      'dinner',
      'evening_snack',
    ]);

    // Switching snack slot to morning_snack updates empty meals cleanly
    const syncedToMorning = syncMealsWithProfilePreserveItems(
      diary4Evening,
      {
        ...BASE_PROFILE,
        mealsPerDay: 4,
        preferredSnackMealTypes: ['morning_snack'],
      },
      today
    );
    expect(syncedToMorning.meals.map((m) => m.mealType)).toEqual([
      'breakfast',
      'morning_snack',
      'lunch',
      'dinner',
    ]);
  });

  it('calculates Ultra Colostrum mixing water strictly at 1 muỗng = 100 mL and keeps rescale synced', () => {
    const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
    const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];

    expect(calculateLynaMixingWaterMl(colostrum, 0.5)).toBe(50);
    expect(calculateLynaMixingWaterMl(colostrum, 1)).toBe(100);
    expect(calculateLynaMixingWaterMl(colostrum, 1.5)).toBe(150);
    expect(calculateLynaMixingWaterMl(colostrum, 2)).toBe(200);
    expect(calculateLynaMixingWaterMl(s2, 2)).toBeNull();

    const item = createMealItemFromLynaProduct({
      product: colostrum,
      servings: 1,
      mixingWaterMl: 100,
      hydrationLinkId: 'hlink_test_1',
    });
    expect(item.lynaProductSnapshot?.mixingWaterMl).toBe(100);

    const rescaled = rescaleLynaDiaryItem(item, 1.5);
    expect(rescaled.lynaProductSnapshot?.servings).toBe(1.5);
    expect(rescaled.lynaProductSnapshot?.powderWeightG).toBe(15);
    expect(rescaled.lynaProductSnapshot?.mixingWaterMl).toBe(150);
  });

  it('shortens verbose source citations into strictly "Tên nguồn (Năm)" without page/table locators', () => {
    expect(
      formatShortSourceCitation(
        'Viện Dinh dưỡng Quốc gia VN (Phiên bản 2026 · bản PDF 258 trang) · Bảng 10 (tr. 41) và Phụ lục 3.3 (tr. 188)'
      )
    ).toBe('Viện Dinh dưỡng Quốc gia VN (2026)');

    expect(
      formatShortSourceCitation(
        'Viện Dinh dưỡng Quốc gia VN (VDD · bản PDF 224 trang) · Bảng 9 & Phụ lục 3.2 (tr. 34, 162)'
      )
    ).toBe('Viện Dinh dưỡng Quốc gia VN (2025)');

    expect(formatShortSourceCitation('Bảng 14 / Phụ lục 5 (tr. 50, 198)')).toBe(
      'Viện Dinh dưỡng Quốc gia VN (2025)'
    );

    expect(
      formatShortSourceCitation('EFSA / FAO-WHO 2010 (nguồn thay thế cho 11–17 tuổi)')
    ).toBe('EFSA / FAO-WHO (2010)');

    expect(
      formatShortSourceCitation('FAO/WHO 2010 (nguồn thay thế — NASEM chưa đặt riêng RDA)')
    ).toBe('FAO/WHO (2010)');

    expect(formatShortSourceCitation('NASEM / IOM DRI (2002/2005)')).toBe(
      'NASEM DRI (2002–2005)'
    );

    expect(formatShortSourceCitation('USDA FoodData Central SR Legacy (2018-04)')).toBe(
      'USDA SR Legacy (2018)'
    );

    expect(formatShortSourceCitation('WHO Sodium reduction (2012)')).toBe('WHO (2012)');

    expect(
      stripCitationLocatorsFromNote(
        'VDD (Mục 3.5.3, tr. 34; dẫn Codex/FAO-WHO 2017): nhu cầu EPA + DHA khuyến nghị 250 mg/ngày.'
      )
    ).toBe('Viện Dinh dưỡng Quốc gia VN (2025) (dẫn Codex/FAO-WHO 2017): nhu cầu EPA + DHA khuyến nghị 250 mg/ngày.');

    expect(
      stripCitationLocatorsFromNote(
        'Bảng 9 VDD (tr. 34, Phụ lục 3.2 tr. 162): Nhóm 18–29 tuổi (Nam) khuyến nghị 2,0 g Omega-3/ngày.'
      )
    ).toBe('Viện Dinh dưỡng Quốc gia VN (2025): Nhóm 18–29 tuổi (Nam) khuyến nghị 2,0 g Omega-3/ngày.');
  });

  it('Bug 1: archives removed snack meal with logged items instead of overflowing active meals or daily target', () => {
    const today = '2026-12-17';
    const yesterday = '2026-12-16';
    const profileAfternoon: UserProfile = {
      ...BASE_PROFILE,
      mealsPerDay: 4,
      preferredSnackMealTypes: ['afternoon_snack'],
    };
    const planAfternoon = computeNutritionPlan(profileAfternoon);
    const targetKcal = planAfternoon.energy.targetKcal;
    expect(targetKcal).toBeGreaterThan(2000);

    const emptyPrefs: UserFoodPreferences = {
      favoriteFoodIds: [],
      recentFoodIds: [],
      excludedFoodIds: [],
      dietaryPreferences: [],
      hiddenLynaProductIds: [],
      hideLynaSuggestions: false,
    };

    const initialPlan = generateSevenDayMealPlan({
      profile: profileAfternoon,
      planSummary: planAfternoon,
      startDate: today,
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: emptyPrefs,
      repetitionMode: 'variety',
    }).mealPlan!;

    // Past day diary stays untouched later
    const pastDiary = createDailyDiary(yesterday, profileAfternoon, planAfternoon);

    // Log 100g cooked white rice (130 kcal) into afternoon_snack
    const rice = getFoodV2ById('com-trang')!;
    let todayDiary = createDailyDiary(today, profileAfternoon, planAfternoon);
    todayDiary = addMealItemToDiary(
      todayDiary,
      'afternoon_snack',
      createMealItemFromFood({
        food: rice,
        weightG: 100,
        quantity: 100,
        portionId: null,
        entryMethod: 'manual',
      })
    );
    const loggedKcal = Math.round(
      todayDiary.meals.find((m) => m.mealType === 'afternoon_snack')!.actualItems[0].nutrientsSnapshot.energyKcal
    );
    expect(loggedKcal).toBe(130);

    // Switch to 4 meals with evening_snack
    const profileEvening: UserProfile = {
      ...BASE_PROFILE,
      mealsPerDay: 4,
      preferredSnackMealTypes: ['evening_snack'],
    };
    const planEvening = computeNutritionPlan(profileEvening);

    const synced = syncMealsWithProfilePreserveItems(todayDiary, profileEvening, today);
    const redistributed = applyRedistributionToDiary(synced, { foods: FOOD_DATABASE_V2 });

    const archivedAfternoon = redistributed.meals.find((m) => m.mealType === 'afternoon_snack')!;
    expect(archivedAfternoon).toBeDefined();
    expect(archivedAfternoon.archivedFromSchedule).toBe(true);
    expect(archivedAfternoon.status).toBe('COMPLETED');
    expect(archivedAfternoon.actualItems).toHaveLength(1);

    // Active eligible meals = exact 4 meals (breakfast, lunch, dinner, evening_snack)
    const activeMeals = redistributed.meals.filter((m) => !m.archivedFromSchedule);
    expect(activeMeals.map((m) => m.mealType)).toEqual([
      'breakfast',
      'lunch',
      'dinner',
      'evening_snack',
    ]);

    const summary = redistributed.redistribution!;
    expect(summary.eligibleMealIds).toEqual(['breakfast', 'lunch', 'dinner', 'evening_snack']);
    expect(summary.remainingNutrients.energyKcal).toBe(targetKcal - 130);

    // Total allocated across all meals (1 archived actual + 4 active remaining) === targetKcal
    const totalAllocatedKcal = Object.values(summary.adjustedDistribution).reduce(
      (acc, n) => acc + n.targetEnergyKcal,
      0
    );
    const totalAllocatedProtein = Object.values(summary.adjustedDistribution).reduce(
      (acc, n) => acc + n.proteinTargetG,
      0
    );
    const totalAllocatedCarb = Object.values(summary.adjustedDistribution).reduce(
      (acc, n) => acc + n.carbohydrateTargetG,
      0
    );
    const totalAllocatedFat = Object.values(summary.adjustedDistribution).reduce(
      (acc, n) => acc + n.fatTargetG,
      0
    );

    expect(Math.abs(totalAllocatedKcal - targetKcal)).toBeLessThanOrEqual(2);
    expect(Math.abs(totalAllocatedProtein - planEvening.macros.proteinGrams)).toBeLessThanOrEqual(2);
    expect(Math.abs(totalAllocatedCarb - planEvening.macros.carbGrams)).toBeLessThanOrEqual(2);
    expect(Math.abs(totalAllocatedFat - planEvening.macros.lipidGrams)).toBeLessThanOrEqual(2);

    // Outdated MealPlan flags meal-structure change; regenerating uses evening_snack
    const outdated = isMealPlanOutdatedVsProfile(initialPlan, planEvening, profileEvening);
    expect(outdated.isOutdated).toBe(true);

    const regen = generateSevenDayMealPlan({
      profile: profileEvening,
      planSummary: planEvening,
      startDate: today,
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: emptyPrefs,
      repetitionMode: 'variety',
    }).mealPlan!;
    expect(regen.days[0].meals.map((m) => m.mealType)).toEqual([
      'breakfast',
      'lunch',
      'dinner',
      'evening_snack',
    ]);
    expect(pastDiary.meals.map((m) => m.mealType)).toEqual([
      'breakfast',
      'lunch',
      'afternoon_snack',
      'dinner',
    ]);
  });

  it('Bug 2: keeps mixing water estimated volume synced when editing Ultra Colostrum scoops (1 -> 1.5 -> 0.5)', () => {
    const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
    const plan = computeNutritionPlan(BASE_PROFILE);
    const linkId = 'hlink_colostrum_bug2';

    const item = createMealItemFromLynaProduct({
      product: colostrum,
      servings: 1,
      mixingWaterMl: 100,
      hydrationLinkId: linkId,
    });
    let diary = createDailyDiary('2026-12-17', BASE_PROFILE, plan);
    diary = addMealItemToDiary(diary, 'breakfast', item, { allowRapidDuplicate: true });

    let hydLog = createEmptyHydrationLog('2026-12-17', BASE_PROFILE, DEFAULT_HYDRATION_SETTINGS);
    const addHyd = addHydrationEntryToLog(hydLog, {
      volumeMl: 100,
      time: '08:00',
      beverageType: 'other_beverage',
      label: 'Nước nguội pha Ultra Colostrum',
      linkedMealType: 'breakfast',
      linkedMealItemId: item.id,
      hydrationLinkId: linkId,
      explicitMixingWaterMl: 100,
      allowRapidDuplicate: true,
    });
    expect(addHyd.ok).toBe(true);
    hydLog = addHyd.log;
    const entryId = addHyd.entry!.id;

    // 1 scoop = 100 mL estimated
    let summary = summarizeDailyHydration(hydLog, diary, BASE_PROFILE, DEFAULT_HYDRATION_SETTINGS, true);
    expect(summary.totalBeverageVolumeMl).toBe(100);
    expect(summary.estimatedTotalWaterMl).toBe(100);

    // Edit 1 -> 1.5 scoops WITHOUT passing explicitMixingWaterMl (relies on user_mixing_water_confirmed)
    const edit15 = updateHydrationEntryInLog(hydLog, entryId, {
      volumeMl: 150,
    });
    expect(edit15.ok).toBe(true);
    hydLog = edit15.log;
    expect(hydLog.entries).toHaveLength(1);
    expect(hydLog.entries[0].volumeMl).toBe(150);
    expect(hydLog.entries[0].estimatedWaterMl).toBe(150);
    expect(hydLog.entries[0].waterEstimateStatus).toBe('verified');

    summary = summarizeDailyHydration(hydLog, diary, BASE_PROFILE, DEFAULT_HYDRATION_SETTINGS, true);
    expect(summary.totalBeverageVolumeMl).toBe(150);
    expect(summary.estimatedTotalWaterMl).toBe(150);

    // Edit 1.5 -> 0.5 scoops WITH explicitMixingWaterMl: 50
    const edit05 = updateHydrationEntryInLog(hydLog, entryId, {
      volumeMl: 50,
      explicitMixingWaterMl: 50,
    });
    expect(edit05.ok).toBe(true);
    hydLog = edit05.log;
    expect(hydLog.entries).toHaveLength(1);
    expect(hydLog.entries[0].volumeMl).toBe(50);
    expect(hydLog.entries[0].estimatedWaterMl).toBe(50);
    expect(hydLog.entries[0].waterEstimateStatus).toBe('verified');

    summary = summarizeDailyHydration(hydLog, diary, BASE_PROFILE, DEFAULT_HYDRATION_SETTINGS, true);
    expect(summary.totalBeverageVolumeMl).toBe(50);
    expect(summary.estimatedTotalWaterMl).toBe(50);
  });

  it('Bug 4: attributes Omega-6 consistently to Viện Dinh dưỡng Quốc gia VN (2026) while keeping 2025/WHO labels on respective items', () => {
    const lipidGuideline = VDD_2025_MACRO_GUIDELINES.find((g) => g.id === 'lipid')!;
    expect(lipidGuideline).toBeDefined();
    expect(lipidGuideline.shortSourceCitation).toContain('Viện Dinh dưỡng Quốc gia VN (2025)');
    expect(lipidGuideline.shortSourceCitation).toContain('Omega-6: Viện Dinh dưỡng Quốc gia VN (2026)');
    expect(lipidGuideline.shortSourceCitation).toContain('WHO (2023)');
    expect(lipidGuideline.details).toContain('Omega-6 (axit linoleic — Viện Dinh dưỡng Quốc gia VN (2026))');

    expect(formatShortSourceCitation(lipidGuideline.tableRef)).toBe(
      'Viện Dinh dưỡng Quốc gia VN (2025) · Omega-6: Viện Dinh dưỡng Quốc gia VN (2026)'
    );

    const child3Profile: UserProfile = {
      ...BASE_PROFILE,
      age: 3,
      weightKg: 14,
      heightCm: 95,
      targetWeightKg: 14,
    };
    const child3Vdd = buildVdd2025ProfileRecommendations(child3Profile);
    const omega6Target = child3Vdd.essentialFattyAcids.find((t) => t.id === 'omega_6')!;
    expect(omega6Target).toBeDefined();
    expect(omega6Target.targetValue).toBe(3);
    expect(formatShortSourceCitation(omega6Target.sourceLabel)).toBe('Viện Dinh dưỡng Quốc gia VN (2026)');
  });

  it('Follow-up Bug 1: excludes archived out-of-schedule meals from progress counts (0/4 -> 1/4, not 1/5) while preserving 130 kcal total', () => {
    const today = '2026-12-17';
    const profileAfternoon: UserProfile = {
      ...BASE_PROFILE,
      heightCm: 170,
      mealsPerDay: 4,
      preferredSnackMealTypes: ['afternoon_snack'],
    };
    const planAfternoon = computeNutritionPlan(profileAfternoon);
    expect(planAfternoon.energy.targetKcal).toBe(2446);

    const rice = getFoodV2ById('com-trang')!;
    let diary = createDailyDiary(today, profileAfternoon, planAfternoon);
    diary = addMealItemToDiary(
      diary,
      'afternoon_snack',
      createMealItemFromFood({
        food: rice,
        weightG: 100,
        quantity: 100,
        portionId: null,
        entryMethod: 'manual',
      })
    );

    const profileEvening: UserProfile = {
      ...profileAfternoon,
      preferredSnackMealTypes: ['evening_snack'],
    };
    const synced = syncMealsWithProfilePreserveItems(diary, profileEvening, today);
    const redistributed = applyRedistributionToDiary(synced, { foods: FOOD_DATABASE_V2 });

    const summaryAfterSwitch = summarizeDailyDiary(redistributed);
    expect(summaryAfterSwitch.activeScheduleMealsCount).toBe(4);
    expect(summaryAfterSwitch.mealsLoggedCount).toBe(0);
    expect(summaryAfterSwitch.consumed.energyKcal).toBe(130);
    expect(summaryAfterSwitch.remainingKcal).toBe(2316);

    const insightsAfterSwitch = generateDailyInsights(redistributed, summaryAfterSwitch);
    const partialInsight = insightsAfterSwitch.find((i) => i.id === 'partial-day');
    expect(partialInsight?.message).toContain('0/4 bữa ăn');
    expect(partialInsight?.message).toContain('2316 kcal');

    // Now log a food in an active meal (breakfast) -> becomes 1/4
    const withBreakfast = addMealItemToDiary(
      redistributed,
      'breakfast',
      createMealItemFromFood({
        food: rice,
        weightG: 100,
        quantity: 100,
        portionId: null,
        entryMethod: 'manual',
      })
    );
    const summaryWithBreakfast = summarizeDailyDiary(withBreakfast);
    expect(summaryWithBreakfast.activeScheduleMealsCount).toBe(4);
    expect(summaryWithBreakfast.mealsLoggedCount).toBe(1);
    const insightsWithBreakfast = generateDailyInsights(withBreakfast, summaryWithBreakfast);
    expect(insightsWithBreakfast.find((i) => i.id === 'partial-day')?.message).toContain('1/4 bữa ăn');
  });

  it('Follow-up Bug 2: resolves modal mixing water synchronously from saved servings, custom override, and toggle', () => {
    const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
    const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];

    expect(
      resolveLynaModalMixingWaterMl({
        product: colostrum,
        servings: 1.5,
        logMixingWater: true,
        customMixingWaterMl: null,
      })
    ).toBe(150);

    // Simulates rapid confirm right after 1.5 -> 1 muỗng before any useEffect runs
    expect(
      resolveLynaModalMixingWaterMl({
        product: colostrum,
        servings: 1,
        logMixingWater: true,
        customMixingWaterMl: null,
      })
    ).toBe(100);

    expect(
      resolveLynaModalMixingWaterMl({
        product: colostrum,
        servings: 0.5,
        logMixingWater: true,
        customMixingWaterMl: null,
      })
    ).toBe(50);

    // User custom override takes precedence
    expect(
      resolveLynaModalMixingWaterMl({
        product: colostrum,
        servings: 1,
        logMixingWater: true,
        customMixingWaterMl: 180,
      })
    ).toBe(180);

    // Unchecked toggle yields null (do not create Hydration entry)
    expect(
      resolveLynaModalMixingWaterMl({
        product: colostrum,
        servings: 1,
        logMixingWater: false,
        customMixingWaterMl: 180,
      })
    ).toBeNull();

    // Non-powder supplement yields null
    expect(
      resolveLynaModalMixingWaterMl({
        product: s2,
        servings: 2,
        logMixingWater: true,
        customMixingWaterMl: null,
      })
    ).toBeNull();
  });
});
