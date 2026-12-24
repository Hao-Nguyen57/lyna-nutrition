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
    expect(dhaCard.percentDisplay).toBeNull(); // DHA+EPA hides %
    expect(dhaCard.bottomLeftText).toBe('Đạt nhu cầu khuyến nghị'); // DHA+EPA never shows "Vượt mốc"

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
    for (const card of restrictedModel.micronutrientBlock.cards) {
      expect(card.percentDisplay).toBeNull();
      expect(card.barFillPct).toBeNull();
      expect(card.subtitleLine).toContain('Tắt mốc tự động');
    }
  });
});
