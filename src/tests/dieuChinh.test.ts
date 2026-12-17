import { describe, expect, it } from 'vitest';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import {
  createDailyDiary,
  syncMealsWithProfilePreserveItems,
} from '../lib/diary/diaryEngine';
import {
  calculateLynaMixingWaterMl,
  createMealItemFromLynaProduct,
  rescaleLynaDiaryItem,
} from '../lib/lyna/lynaProductEngine';
import {
  calculateDailyPortions,
  calculateMealDistribution,
  computeNutritionPlan,
  resolveMealTypesForProfile,
  resolvePreferredSnacksForCount,
} from '../lib/nutrition';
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
});
