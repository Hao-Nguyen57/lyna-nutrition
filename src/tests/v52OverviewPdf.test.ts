import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
} from '../lib/diary/diaryEngine';
import { createMealItemFromLynaProduct } from '../lib/lyna/lynaProductEngine';
import { summarizeDailyMicronutrients } from '../lib/micronutrients/micronutrientEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import {
  buildOverviewPdfModel,
  buildOverviewPrintHtml,
  LYNA_PHARMTECH_LOGO_PATH,
  VDD_2025_FULL_NAME,
} from '../services/overviewPdfExport';
import { DEFAULT_APP_SETTINGS_V2 } from '../services/storageV2';
import { UserFoodPreferences } from '../types/diary';
import { MicronutrientId } from '../types/micronutrients';
import { UserProfile } from '../types/user';

function makeAdultProfile(overrides: Partial<UserProfile> = {}): UserProfile {
  return {
    id: 'test-overview-pdf',
    name: 'Nguyễn Minh An',
    age: 28,
    biologicalSex: 'male',
    heightCm: 170,
    weightKg: 65,
    targetWeightKg: 62,
    bodyFatPercent: 18.5,
    waistCm: 80,
    activityLevel: 'moderate',
    workoutsPerWeek: 4,
    mealsPerDay: 4,
    goal: 'lose_weight',
    weightChangeRateKgPerWeek: 0.5,
    specialCondition: 'none',
    updatedAt: '2026-12-24T00:00:00.000Z',
    ...overrides,
  };
}

describe('v0.5.2 – Overview PDF Export, Lyna Logo & BMI Asian-Default Toggle', () => {
  it('defaults showInternationalBmi to false in AppSettingsV2', () => {
    expect(DEFAULT_APP_SETTINGS_V2.showInternationalBmi).toBe(false);
  });

  it('builds all 4 Overview PDF blocks with Lyna logo, renamed Energy labels, Asian-only BMI default, and full VDD 2025 name', () => {
    const profile = makeAdultProfile();
    const plan = computeNutritionPlan(profile);
    const prefs: UserFoodPreferences = {
      favoriteFoodIds: [],
      recentFoodIds: [],
      excludedFoodIds: ['sua-tuoi-khong-duong'],
      dietaryPreferences: ['seafood_free', 'nut_free'],
      hiddenLynaProductIds: [],
      hideLynaSuggestions: false,
    };

    const diary = createDailyDiary('2026-12-24', profile, plan);
    const microSummary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);

    const model = buildOverviewPdfModel({
      profile,
      plan,
      preferences: prefs,
      allFoods: FOOD_DATABASE_V2,
      todayDiary: diary,
      todayMicronutrientSummary: microSummary,
      trackedMicronutrientIds: ['vitamin_d', 'calcium', 'iron', 'sodium'],
      trackedFattyAcidIds: ['dha_epa', 'omega_3', 'omega_6'],
      referenceStandard: 'vdd2025',
      showInternationalBmi: false,
      exportedAt: new Date(2026, 11, 24, 9, 30),
    });

    // Header & Logo
    expect(model.header.logoPath).toBe(LYNA_PHARMTECH_LOGO_PATH);
    expect(model.header.diaryDateLabel).toBe('24/12/2026');

    // Block 1: Profile (with optional bodyFat, waist, allergies)
    expect(model.profileBlock.name).toBe('Nguyễn Minh An');
    expect(model.profileBlock.bodyFatText).toBe('18.5%');
    expect(model.profileBlock.waistText).toBe('80 cm');
    expect(model.profileBlock.allergyLabels.length).toBe(2);
    expect(model.profileBlock.excludedFoodNames.length).toBe(1);

    // Block 2: Renamed energy titles + Asian BMI default
    expect(model.energyAndBmiBlock.restingEnergyCard.title).toBe('Năng lượng lúc nghỉ');
    expect(model.energyAndBmiBlock.dailyExpenditureCard.title).toBe('Năng lượng tiêu hao mỗi ngày');
    expect(model.energyAndBmiBlock.showInternationalBmi).toBe(false);
    expect(model.energyAndBmiBlock.bmiBar.title).toBe('Thanh phân loại BMI (Chuẩn châu Á)');

    // Block 3: Macro targets only (Protein, Carb, Lipid)
    expect(model.macroBlock.items).toHaveLength(3);
    expect(model.macroBlock.items.map((x) => x.grams)).toEqual([
      plan.macros.proteinGrams,
      plan.macros.carbGrams,
      plan.macros.lipidGrams,
    ]);

    // Block 4: All 3 EFAs + 4 Micronutrients, no VDD 2025 abbreviation in HTML
    expect(model.micronutrientBlock.cards).toHaveLength(7);
    expect(model.micronutrientBlock.referenceStandardLabel).toBe(VDD_2025_FULL_NAME);

    const html = buildOverviewPrintHtml(model);
    expect(html).toContain(LYNA_PHARMTECH_LOGO_PATH);
    expect(html).toContain('Năng lượng lúc nghỉ');
    expect(html).toContain('Năng lượng tiêu hao mỗi ngày');
    expect(html).toContain('Ngưỡng châu Á (WHO 2004)');
    expect(html).not.toContain('Ngưỡng quốc tế (WHO)');
    expect(html).not.toContain('Quốc tế (18.5–24.9)');
    expect(html).toContain(VDD_2025_FULL_NAME);
    expect(html).not.toContain('VDD 2025');
    // Must omit per-meal strips ("Theo bữa:") as requested (Hình 1 compact card)
    expect(html).not.toContain('Theo bữa:');
  });

  it('shows International WHO BMI when showInternationalBmi is toggled ON and hides optional profile fields when absent', () => {
    const profile = makeAdultProfile({
      bodyFatPercent: null,
      waistCm: null,
    });
    const plan = computeNutritionPlan(profile);
    const diary = createDailyDiary('2026-12-24', profile, plan);
    const microSummary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);

    const model = buildOverviewPdfModel({
      profile,
      plan,
      todayDiary: diary,
      todayMicronutrientSummary: microSummary,
      trackedMicronutrientIds: ['calcium'],
      trackedFattyAcidIds: [],
      showInternationalBmi: true,
    });

    expect(model.profileBlock.bodyFatText).toBeNull();
    expect(model.profileBlock.waistText).toBeNull();
    expect(model.profileBlock.allergyLabels).toEqual([]);
    expect(model.energyAndBmiBlock.bmiBar.title).toBe('Thanh phân loại BMI (Chuẩn châu Á & Quốc tế)');

    const html = buildOverviewPrintHtml(model);
    expect(html).not.toContain('Tỷ lệ mỡ cơ thể');
    expect(html).not.toContain('Vòng eo');
    expect(html).not.toContain('Dị ứng &amp; Chế độ ăn');
    expect(html).toContain('Ngưỡng châu Á (WHO 2004)');
    expect(html).toContain('Ngưỡng quốc tế (WHO)');
    expect(html).toContain('Quốc tế (18.5–24.9)');
  });

  it('includes ALL filtered micronutrients (no 8-item cap), respects v0.5.2 color thresholds, never marks DHA+EPA red, and honors fluid/electrolyte restriction', () => {
    const profile = makeAdultProfile();
    const plan = computeNutritionPlan(profile);
    let diary = createDailyDiary('2026-12-24', profile, plan);

    // Log 2 capsules of Omega-3 S2 (1,300 mg DHA+EPA = 520% of 250 mg) + 700g mango (210 mg Vit C = 210% of 100 mg)
    const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
    const s2Item = createMealItemFromLynaProduct({
      product: s2,
      servings: 2,
    });
    diary = addMealItemToDiary(diary, 'breakfast', s2Item);
    const mango = FOOD_DATABASE_V2.find((f) => f.id === 'xoai-chin')!;
    const mangoItem = createMealItemFromFood({
      food: mango,
      weightG: 700,
      quantity: 700,
      portionId: null,
      entryMethod: 'manual',
    });
    diary = addMealItemToDiary(diary, 'lunch', mangoItem);

    const microSummary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
    const tenMicros: MicronutrientId[] = [
      'vitamin_a',
      'vitamin_c',
      'vitamin_d',
      'vitamin_b9',
      'vitamin_b12',
      'calcium',
      'iron',
      'zinc',
      'magnesium',
      'sodium',
    ];

    const model = buildOverviewPdfModel({
      profile,
      plan,
      allFoods: FOOD_DATABASE_V2,
      todayDiary: diary,
      todayMicronutrientSummary: microSummary,
      trackedMicronutrientIds: tenMicros,
      trackedFattyAcidIds: ['dha_epa', 'omega_3', 'omega_6'],
      referenceStandard: 'vdd2025',
    });

    // Must render ALL 10 micronutrients + 3 EFAs = 13 cards (never truncated to 8)
    expect(model.micronutrientBlock.cards).toHaveLength(13);

    const dhaCard = model.micronutrientBlock.cards.find((c) => c.id === 'efa-dha_epa')!;
    expect(dhaCard.visualStyle.tone).toBe('optimal_green'); // NEVER exceeded_red even at 520%!
    expect(dhaCard.subtitleLine).toBe('Nhu cầu khuyến nghị: 250 mg/ngày');
    expect(dhaCard.coverageState).toBe('partial');
    expect(dhaCard.coverageText).toBe('Tổng đã biết: 1/2 món có dữ liệu');
    expect(dhaCard.percentDisplay).toBeNull(); // DHA+EPA hides %
    expect(dhaCard.bottomLeftText).toBe('Đạt nhu cầu khuyến nghị (trên DL đã biết)'); // DHA+EPA never shows "Vượt mốc"

    const omega3Card = model.micronutrientBlock.cards.find((c) => c.id === 'efa-omega_3')!;
    expect(omega3Card.subtitleLine).toBe('Nhu cầu khuyến nghị: 2,0 g/ngày');
    expect(omega3Card.percentDisplay).toBe('75%'); // Number + % only (no "mốc Viện Dinh dưỡng")

    const vitCCard = model.micronutrientBlock.cards.find((c) => c.id === 'vitamin_c')!;
    expect(vitCCard.visualStyle.tone).toBe('exceeded_red'); // >200% red!
    expect(vitCCard.subtitleLine).toBe('Nhu cầu khuyến nghị: 100 mg');
    expect(vitCCard.percentDisplay).toBe('210%'); // Number + % only

    // With fluidOrElectrolyteRestriction ON -> hides % and bars, disables auto reference
    const restrictedProfile = makeAdultProfile({ fluidOrElectrolyteRestriction: true });
    const restrictedPlan = computeNutritionPlan(restrictedProfile);
    const restrictedSummary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
    const restrictedModel = buildOverviewPdfModel({
      profile: restrictedProfile,
      plan: restrictedPlan,
      allFoods: FOOD_DATABASE_V2,
      todayDiary: diary,
      todayMicronutrientSummary: restrictedSummary,
      trackedMicronutrientIds: ['vitamin_c', 'sodium'],
      trackedFattyAcidIds: ['dha_epa'],
      referenceStandard: 'vdd2025',
    });

    expect(restrictedModel.micronutrientBlock.eligibleForReferences).toBe(false);
    expect(restrictedModel.micronutrientBlock.ineligibleReason).toContain('hạn chế');
    for (const card of restrictedModel.micronutrientBlock.cards) {
      expect(card.percentDisplay).toBeNull();
      expect(card.barFillPct).toBeNull();
      expect(card.subtitleLine).toContain('Tắt mốc tự động');
    }
  });

  it('QA Fix #1: matches Sodium boundary statuses (1.999 / 2.000 / 2.001 mg adult, and child VDD < 1.400 mg) across Preview & Print HTML', () => {
    const makeSodiumCustomFood = (id: string, sodiumMgPer100g: number) => ({
      ...FOOD_DATABASE_V2[0],
      id,
      name: `Món thử Natri ${sodiumMgPer100g}mg`,
      isCustom: true,
      nutrientsPer100g: {
        ...FOOD_DATABASE_V2[0].nutrientsPer100g,
        sodiumMg: sodiumMgPer100g,
      },
      customMicronutrientsPer100g: {
        sodium: sodiumMgPer100g,
      },
    });

    const adult = makeAdultProfile();
    const adultPlan = computeNutritionPlan(adult);

    const evalSodium = (
      profile: UserProfile,
      plan: ReturnType<typeof computeNutritionPlan>,
      sodiumMg: number,
      standard: 'vdd2025' | 'nasem_v3' = 'vdd2025'
    ) => {
      const food = makeSodiumCustomFood(`custom-na-${sodiumMg}`, sodiumMg);
      let diary = createDailyDiary('2026-12-24', profile, plan);
      const item = createMealItemFromFood({
        food,
        weightG: 100,
        quantity: 100,
        portionId: null,
        entryMethod: 'manual',
      });
      diary = addMealItemToDiary(diary, 'lunch', item);
      const foods = [...FOOD_DATABASE_V2, food];
      const summary = summarizeDailyMicronutrients(diary, foods);
      const model = buildOverviewPdfModel({
        profile,
        plan,
        allFoods: foods,
        todayDiary: diary,
        todayMicronutrientSummary: summary,
        trackedMicronutrientIds: ['sodium'],
        trackedFattyAcidIds: [],
        referenceStandard: standard,
      });
      const html = buildOverviewPrintHtml(model);
      return { card: model.micronutrientBlock.cards[0], html };
    };

    // Adult VDD 2025 (< 2.000 mg): 1999 / 2000 / 2001
    const r1999 = evalSodium(adult, adultPlan, 1999);
    expect(r1999.card.visualStyle.tone).toBe('optimal_green');
    expect(r1999.card.bottomLeftText).toBe('Trong giới hạn (< 2.000 mg)');
    expect(r1999.html).toContain('Trong giới hạn (&lt; 2.000 mg)');

    const r2000 = evalSodium(adult, adultPlan, 2000);
    expect(r2000.card.visualStyle.tone).toBe('low_yellow');
    expect(r2000.card.bottomLeftText).toBe('Đã chạm mốc giới hạn 2.000 mg');
    expect(r2000.html).toContain('Đã chạm mốc giới hạn 2.000 mg');
    expect(r2000.html).not.toContain('Trong giới hạn');

    const r2001 = evalSodium(adult, adultPlan, 2001);
    expect(r2001.card.visualStyle.tone).toBe('exceeded_red');
    expect(r2001.card.bottomLeftText).toBe('Vượt giới hạn (+1 mg)');
    expect(r2001.html).toContain('Vượt giới hạn (+1 mg)');

    // Adult NASEM (< 2.000 mg): 2000 mg also reports "Đã chạm mốc giới hạn 2.000 mg"
    const rNasem2000 = evalSodium(adult, adultPlan, 2000, 'nasem_v3');
    expect(rNasem2000.card.visualStyle.tone).toBe('low_yellow');
    expect(rNasem2000.card.bottomLeftText).toBe('Đã chạm mốc giới hạn 2.000 mg');

    // Child 7yo VDD 2025 (different profile limit: < 1.800 mg!)
    const child7 = makeAdultProfile({
      id: 'child-7-na',
      age: 7,
      heightCm: 122,
      weightKg: 23,
      targetWeightKg: 23,
      goal: 'maintain',
      weightChangeRateKgPerWeek: null,
    });
    const childPlan = computeNutritionPlan(child7);
    const c1799 = evalSodium(child7, childPlan, 1799);
    expect(c1799.card.subtitleLine).toBe('Giới hạn khuyến nghị: < 1.800 mg');
    expect(c1799.card.bottomLeftText).toBe('Trong giới hạn (< 1.800 mg)');
    expect(c1799.card.visualStyle.tone).toBe('optimal_green');

    const c1800 = evalSodium(child7, childPlan, 1800);
    expect(c1800.card.bottomLeftText).toBe('Đã chạm mốc giới hạn 1.800 mg');
    expect(c1800.card.visualStyle.tone).toBe('low_yellow');

    const c1801 = evalSodium(child7, childPlan, 1801);
    expect(c1801.card.bottomLeftText).toBe('Vượt giới hạn (+1 mg)');
    expect(c1801.card.visualStyle.tone).toBe('exceeded_red');
  });

  it('QA Fix #2: preserves item coverage (1/2 món) for Vitamins, Minerals & EFAs and distinguishes full data, declared 0, and missing data', () => {
    const profile = makeAdultProfile();
    const plan = computeNutritionPlan(profile);
    const mango = FOOD_DATABASE_V2.find((f) => f.id === 'xoai-chin')!;
    const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];

    // Case 2A: Partial coverage (120 g xoài chín + 2 viên Omega-3 S2)
    let partialDiary = createDailyDiary('2026-12-24', profile, plan);
    partialDiary = addMealItemToDiary(
      partialDiary,
      'breakfast',
      createMealItemFromFood({
        food: mango,
        weightG: 120,
        quantity: 120,
        portionId: null,
        entryMethod: 'manual',
      })
    );
    partialDiary = addMealItemToDiary(
      partialDiary,
      'breakfast',
      createMealItemFromLynaProduct({ product: s2, servings: 2 })
    );
    const partialSummary = summarizeDailyMicronutrients(partialDiary, FOOD_DATABASE_V2);
    const partialModel = buildOverviewPdfModel({
      profile,
      plan,
      allFoods: FOOD_DATABASE_V2,
      todayDiary: partialDiary,
      todayMicronutrientSummary: partialSummary,
      trackedMicronutrientIds: ['vitamin_c', 'sodium'],
      trackedFattyAcidIds: ['dha_epa', 'omega_6'],
      referenceStandard: 'vdd2025',
    });

    const vitC = partialModel.micronutrientBlock.cards.find((c) => c.id === 'vitamin_c')!;
    expect(vitC.valueDisplay).toBe('36 mg');
    expect(vitC.percentDisplay).toBe('36%');
    expect(vitC.coverageState).toBe('partial');
    expect(vitC.coverageText).toBe('Tổng đã biết: 1/2 món có dữ liệu');
    expect(vitC.bottomLeftText).toBe('Còn thiếu (trên DL đã biết): 64 mg');

    const sodium = partialModel.micronutrientBlock.cards.find((c) => c.id === 'sodium')!;
    expect(sodium.coverageState).toBe('partial');
    expect(sodium.coverageText).toBe('Tổng đã biết: 1/2 món có dữ liệu');
    expect(sodium.bottomLeftText).toBe('Dưới giới hạn (trên DL đã biết · thiếu 1 món)');
    expect(sodium.bottomLeftText).not.toContain('Trong giới hạn');

    const dha = partialModel.micronutrientBlock.cards.find((c) => c.id === 'efa-dha_epa')!;
    expect(dha.coverageState).toBe('partial');
    expect(dha.coverageText).toBe('Tổng đã biết: 1/2 món có dữ liệu');
    expect(dha.percentDisplay).toBeNull();
    expect(dha.bottomLeftText).toBe('Đạt nhu cầu khuyến nghị (trên DL đã biết)');
    expect(dha.bottomLeftText).not.toContain('Vượt mốc');

    const partialHtml = buildOverviewPrintHtml(partialModel);
    expect(partialHtml).toContain('Tổng đã biết: 1/2 món có dữ liệu');
    expect(partialHtml).toContain('Còn thiếu (trên DL đã biết): 64 mg');
    expect(partialHtml).toContain('Dưới giới hạn (trên DL đã biết · thiếu 1 món)');

    // Case 2B: Partial Sodium ALREADY OVER limit (> 2.000 mg from 1/2 items) still warns exceeded!
    const highNaFood = {
      ...FOOD_DATABASE_V2[0],
      id: 'custom-high-na-2100',
      name: 'Món mặn 2100mg',
      isCustom: true,
      nutrientsPer100g: { ...FOOD_DATABASE_V2[0].nutrientsPer100g, sodiumMg: 2100 },
      customMicronutrientsPer100g: { sodium: 2100 },
    };
    let partialOverNaDiary = createDailyDiary('2026-12-24', profile, plan);
    partialOverNaDiary = addMealItemToDiary(
      partialOverNaDiary,
      'lunch',
      createMealItemFromFood({
        food: highNaFood,
        weightG: 100,
        quantity: 100,
        portionId: null,
        entryMethod: 'manual',
      })
    );
    partialOverNaDiary = addMealItemToDiary(
      partialOverNaDiary,
      'lunch',
      createMealItemFromLynaProduct({ product: s2, servings: 2 })
    );
    const overNaModel = buildOverviewPdfModel({
      profile,
      plan,
      allFoods: [...FOOD_DATABASE_V2, highNaFood],
      todayDiary: partialOverNaDiary,
      todayMicronutrientSummary: summarizeDailyMicronutrients(partialOverNaDiary, [
        ...FOOD_DATABASE_V2,
        highNaFood,
      ]),
      trackedMicronutrientIds: ['sodium'],
      trackedFattyAcidIds: [],
      referenceStandard: 'vdd2025',
    });
    const overNaCard = overNaModel.micronutrientBlock.cards[0];
    expect(overNaCard.visualStyle.tone).toBe('exceeded_red');
    expect(overNaCard.coverageText).toBe('Tổng đã biết: 1/2 món có dữ liệu');
    expect(overNaCard.bottomLeftText).toBe('Tổng đã biết vượt giới hạn (+100 mg)');

    // Case 2C: Full data vs Declared 0 vs Missing data (single food: 120g xoài chín)
    let singleDiary = createDailyDiary('2026-12-24', profile, plan);
    singleDiary = addMealItemToDiary(
      singleDiary,
      'breakfast',
      createMealItemFromFood({
        food: mango,
        weightG: 120,
        quantity: 120,
        portionId: null,
        entryMethod: 'manual',
      })
    );
    const singleSummary = summarizeDailyMicronutrients(singleDiary, FOOD_DATABASE_V2);
    const singleModel = buildOverviewPdfModel({
      profile,
      plan,
      allFoods: FOOD_DATABASE_V2,
      todayDiary: singleDiary,
      todayMicronutrientSummary: singleSummary,
      trackedMicronutrientIds: ['vitamin_c', 'vitamin_d'],
      trackedFattyAcidIds: ['omega_6'],
      referenceStandard: 'vdd2025',
    });

    // Full data (positive value)
    const fullVitC = singleModel.micronutrientBlock.cards.find((c) => c.id === 'vitamin_c')!;
    expect(fullVitC.coverageState).toBe('full');
    expect(fullVitC.coverageText).toBe('Đủ dữ liệu (1/1 món)');
    expect(fullVitC.valueDisplay).toBe('36 mg');
    expect(fullVitC.bottomLeftText).toBe('Còn thiếu: 64 mg');

    // Declared 0 (Vitamin D in mango is 0 µg, verified)
    const zeroVitD = singleModel.micronutrientBlock.cards.find((c) => c.id === 'vitamin_d')!;
    expect(zeroVitD.coverageState).toBe('full');
    expect(zeroVitD.coverageText).toBe('Đủ dữ liệu (1/1 món)');
    expect(zeroVitD.valueDisplay).toBe('0 µg');
    expect(zeroVitD.percentDisplay).toBe('0%');
    expect(zeroVitD.bottomLeftText).toBe('Còn thiếu: 15 µg');

    // Missing data (Omega-6 has no declared data)
    const missingO6 = singleModel.micronutrientBlock.cards.find((c) => c.id === 'efa-omega_6')!;
    expect(missingO6.coverageState).toBe('none');
    expect(missingO6.coverageText).toBe('0/1 món có dữ liệu');
    expect(missingO6.valueDisplay).toBe('Chưa có DL');
    expect(missingO6.percentDisplay).toBeNull();
    expect(missingO6.bottomLeftText).toBe('Không có dữ liệu công bố');
  });

  it('QA Fix #3: reports accurate NASEM out-of-adult-scope reason for 7-year-old (never fluid restriction) and restores VDD age targets', () => {
    const child7 = makeAdultProfile({
      id: 'child-7-nasem',
      name: 'Bé An',
      age: 7,
      heightCm: 122,
      weightKg: 23,
      targetWeightKg: 23,
      goal: 'maintain',
      weightChangeRateKgPerWeek: null,
      fluidOrElectrolyteRestriction: false,
    });
    const childPlan = computeNutritionPlan(child7);
    const mango = FOOD_DATABASE_V2.find((f) => f.id === 'xoai-chin')!;
    let childDiary = createDailyDiary('2026-12-24', child7, childPlan);
    childDiary = addMealItemToDiary(
      childDiary,
      'breakfast',
      createMealItemFromFood({
        food: mango,
        weightG: 120,
        quantity: 120,
        portionId: null,
        entryMethod: 'manual',
      })
    );
    const childSummary = summarizeDailyMicronutrients(childDiary, FOOD_DATABASE_V2);

    // 3A. 7yo under NASEM -> disabled due to age < 19, NEVER fluid/electrolyte restriction
    const nasemModel = buildOverviewPdfModel({
      profile: child7,
      plan: childPlan,
      allFoods: FOOD_DATABASE_V2,
      todayDiary: childDiary,
      todayMicronutrientSummary: childSummary,
      trackedMicronutrientIds: ['vitamin_c', 'calcium'],
      trackedFattyAcidIds: ['dha_epa'],
      referenceStandard: 'nasem_v3',
    });
    expect(nasemModel.micronutrientBlock.eligibleForReferences).toBe(false);
    expect(nasemModel.micronutrientBlock.ineligibleReason).toContain(
      'ngoài phạm vi mốc người trưởng thành'
    );
    expect(nasemModel.micronutrientBlock.ineligibleReason).not.toContain('hạn chế nước');

    const vitCNasem = nasemModel.micronutrientBlock.cards.find((c) => c.id === 'vitamin_c')!;
    expect(vitCNasem.valueDisplay).toBe('36 mg'); // recorded intake still shown
    expect(vitCNasem.percentDisplay).toBeNull();
    expect(vitCNasem.barFillPct).toBeNull();
    expect(vitCNasem.subtitleLine).toBe('Tắt mốc tự động (ngoài phạm vi mốc người trưởng thành)');
    expect(vitCNasem.bottomLeftText).toBe('Đã ghi nhận (tắt mốc tự động)');

    const nasemHtml = buildOverviewPrintHtml(nasemModel);
    expect(nasemHtml).toContain('ngoài phạm vi mốc người trưởng thành');
    expect(nasemHtml).not.toContain('hạn chế nước/điện giải');

    // 3B. Adult with actual fluid/electrolyte restriction -> explicitly states restriction
    const restrictedAdult = makeAdultProfile({ fluidOrElectrolyteRestriction: true });
    const restrictedPlan = computeNutritionPlan(restrictedAdult);
    const adultRestrictedNasem = buildOverviewPdfModel({
      profile: restrictedAdult,
      plan: restrictedPlan,
      allFoods: FOOD_DATABASE_V2,
      todayDiary: childDiary,
      todayMicronutrientSummary: childSummary,
      trackedMicronutrientIds: ['vitamin_c'],
      trackedFattyAcidIds: ['dha_epa'],
      referenceStandard: 'nasem_v3',
    });
    expect(adultRestrictedNasem.micronutrientBlock.eligibleForReferences).toBe(false);
    expect(adultRestrictedNasem.micronutrientBlock.ineligibleReason).toContain(
      'hạn chế nước/điện giải'
    );
    expect(adultRestrictedNasem.micronutrientBlock.cards[0].subtitleLine).toBe(
      'Tắt mốc tự động (chỉ định hạn chế nước/điện giải)'
    );

    // 3C. Switch 7yo back to VDD 2025 -> age-appropriate targets restored!
    const vddChildModel = buildOverviewPdfModel({
      profile: child7,
      plan: childPlan,
      allFoods: FOOD_DATABASE_V2,
      todayDiary: childDiary,
      todayMicronutrientSummary: childSummary,
      trackedMicronutrientIds: ['vitamin_c', 'sodium'],
      trackedFattyAcidIds: ['dha_epa'],
      referenceStandard: 'vdd2025',
    });
    expect(vddChildModel.micronutrientBlock.eligibleForReferences).toBe(true);
    expect(vddChildModel.micronutrientBlock.ineligibleReason).toBeNull();
    const vitCVdd = vddChildModel.micronutrientBlock.cards.find((c) => c.id === 'vitamin_c')!;
    expect(vitCVdd.subtitleLine).toContain('Nhu cầu khuyến nghị:');
    expect(vitCVdd.percentDisplay).not.toBeNull();
    expect(vitCVdd.barFillPct).not.toBeNull();
    const naVdd = vddChildModel.micronutrientBlock.cards.find((c) => c.id === 'sodium')!;
    expect(naVdd.subtitleLine).toBe('Giới hạn khuyến nghị: < 1.800 mg');
  });
});
