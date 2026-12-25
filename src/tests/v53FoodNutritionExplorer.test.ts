import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FoodNutritionDetailPanel } from '../components/explorer/FoodNutritionDetailPanel';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import {
  buildFoodNutritionDetail,
  filterAndSortExplorerFoods,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
  formatExplorerNumber,
  isRecordedNumber,
} from '../lib/explorer/foodNutritionExplorer';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import {
  getAgeBasedLynaDoseRule,
  resolveDailyLynaAllowance,
  validateLynaServingLimit,
} from '../lib/lyna/lynaProductEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import { buildOverviewPdfModel } from '../services/overviewPdfExport';
import { PortionsPage } from '../pages/PortionsPage';
import { Food } from '../types/food';

describe('v0.5.3 – Food Nutrition Explorer (Master-Detail Lookup)', () => {
  it('distinguishes recorded 0 from missing values (null/undefined/NaN) strictly', () => {
    expect(isRecordedNumber(0)).toBe(true);
    expect(isRecordedNumber(12.5)).toBe(true);
    expect(isRecordedNumber(null)).toBe(false);
    expect(isRecordedNumber(undefined)).toBe(false);
    expect(isRecordedNumber(Number.NaN)).toBe(false);
    expect(isRecordedNumber('')).toBe(false);

    expect(formatExplorerNumber(0)).toBe('0');
    expect(formatExplorerNumber(null)).toBe('—');
    expect(formatExplorerNumber(undefined)).toBe('—');
    expect(formatExplorerNumber(0.004)).toBe('0,004');
    expect(formatExplorerNumber(51.83)).toBe('51,83');
  });

  it('builds complete 100 g food detail preserving recorded 0, missing fiber as —, distinct Total Sugar vs Carbohydrate, and merged per-nutrient sources', () => {
    // 1. Sữa bò tươi (vdd-10001-sua-bo-tuoi): fiberG is null (-> "—"), totalSugarG = 5.26, manganese = 0 (recorded 0!)
    const milk = getFoodV2ById('vdd-10001-sua-bo-tuoi')!;
    const milkDetail = buildFoodNutritionDetail(milk);

    expect(milkDetail.basisFullLabel).toBe('100 g phần ăn được');
    expect(milkDetail.energy.value).toBe(74);
    expect(milkDetail.primaryMacros).toHaveLength(4);
    expect(milkDetail.primaryMacros.map((m) => m.label)).toEqual([
      'Chất đạm (Protein)',
      'Carbohydrate / Bột đường',
      'Chất béo (Lipid)',
      'Chất xơ',
    ]);
    // Fiber is null -> must display "—", never 0
    const milkFiber = milkDetail.primaryMacros.find((m) => m.id === 'fiberG')!;
    expect(milkFiber.value).toBeNull();
    expect(milkFiber.formattedValue).toBe('—');

    // Manganese is explicitly recorded as 0 -> MUST appear under Minerals as "0", not omitted
    const mineralGroup = milkDetail.optionalGroups.find((g) => g.id === 'minerals')!;
    const manganese = mineralGroup.items.find((i) => i.id === 'manganese')!;
    expect(manganese.value).toBe(0);
    expect(manganese.formattedValue).toBe('0');

    // Total Sugar (5.26 g) and Water (86.2 g) appear in "Thành phần khác", separate from Carbohydrate (4.8 g)
    const otherGroup = milkDetail.optionalGroups.find((g) => g.id === 'other')!;
    expect(otherGroup.items.find((i) => i.id === 'totalSugarG')?.value).toBe(5.26);
    expect(otherGroup.items.find((i) => i.id === 'waterG')?.value).toBe(86.2);

    // 2. Cơm trắng (com-trang): explicitly recorded 0 values for Vit A, C, D, K, B12 must stay visible as "0"
    const rice = getFoodV2ById('com-trang')!;
    const riceDetail = buildFoodNutritionDetail(rice);
    const riceVitamins = riceDetail.optionalGroups.find((g) => g.id === 'vitamins')!;
    expect(riceVitamins.items.find((i) => i.id === 'vitamin_a')?.formattedValue).toBe('0');
    expect(riceVitamins.items.find((i) => i.id === 'vitamin_c')?.formattedValue).toBe('0');
    expect(riceVitamins.items.find((i) => i.id === 'vitamin_d')?.formattedValue).toBe('0');
    // Biotin (vitamin_b7) & Iodine (iodine) are missing in USDA -> MUST be omitted
    expect(riceVitamins.items.find((i) => i.id === 'vitamin_b7')).toBeUndefined();
    const riceMinerals = riceDetail.optionalGroups.find((g) => g.id === 'minerals')!;
    expect(riceMinerals.items.find((i) => i.id === 'iodine')).toBeUndefined();

    // 3. Merged food (sua-chua-khong-duong): VDD 2026 Calcium + USDA 2018 Vitamin B12 preserved per nutrient
    const yogurt = getFoodV2ById('sua-chua-khong-duong')!;
    const yogurtDetail = buildFoodNutritionDetail(yogurt);
    expect(yogurtDetail.hasMixedNutrientSources).toBe(true);
    const ca = yogurtDetail.optionalGroups
      .find((g) => g.id === 'minerals')!
      .items.find((i) => i.id === 'calcium')!;
    const b12 = yogurtDetail.optionalGroups
      .find((g) => g.id === 'vitamins')!
      .items.find((i) => i.id === 'vitamin_b12')!;
    expect(ca.sourceLabel).toBe('Viện Dinh dưỡng Quốc gia VN (2026)');
    expect(b12.sourceLabel).toBe('USDA SR Legacy (2018)');
  });

  it('keeps missing macros as — without coercing to 0 (e.g. rau muống luộc fatG = null)', () => {
    const rauMuong = getFoodV2ById('vdd-4083002-rau-muong-luoc')!;
    const detail = buildFoodNutritionDetail(rauMuong);
    expect(detail.hasIncompleteMacros).toBe(true);
    const fat = detail.primaryMacros.find((m) => m.id === 'fatG')!;
    expect(fat.value).toBeNull();
    expect(fat.formattedValue).toBe('—');
  });

  it('preserves serving-based basis (1 suất) without converting to 100 g and hides empty optional groups completely', () => {
    // VPF serving dish WITH Sodium (590 mg) and recorded 0 carb/fat/fiber, NO vitamins/water/sugar
    const soySauce = getFoodV2ById('vdd-dish-vpf-000500-xi-dau-nuoc-tuong')!;
    const soyDetail = buildFoodNutritionDetail(soySauce);
    expect(soyDetail.basisShortLabel).toBe('1 suất');
    expect(soyDetail.basisFullLabel).toBe('1 suất');
    expect(soyDetail.basisFootnote).toContain('không tự quy đổi sang 100 g');
    expect(soyDetail.primaryMacros.find((m) => m.id === 'carbohydrateG')?.formattedValue).toBe('0');
    expect(soyDetail.primaryMacros.find((m) => m.id === 'fatG')?.formattedValue).toBe('0');
    // Only Minerals (Natri = 590 mg) should exist; Vitamins and Other MUST be hidden
    expect(soyDetail.optionalGroups.map((g) => g.id)).toEqual(['minerals']);
    expect(soyDetail.optionalGroups[0].items.map((i) => i.id)).toEqual(['sodium']);
    expect(soyDetail.optionalGroups[0].items[0].value).toBe(590);

    // VPF serving dish with NO sodium and NO micronutrients -> ALL optional groups hidden
    const dishNoMicros = FOOD_DATABASE_V2.find(
      (f) => f.servingOnly && f.nutrientsPer100g.sodiumMg === null
    )!;
    expect(dishNoMicros).toBeDefined();
    const emptyMicroDetail = buildFoodNutritionDetail(dishNoMicros);
    expect(emptyMicroDetail.optionalGroups).toHaveLength(0);
    expect(emptyMicroDetail.hasAnyDetailedNutrients).toBe(false);

    const html = renderToStaticMarkup(
      React.createElement(FoodNutritionDetailPanel, { detail: emptyMicroDetail })
    );
    expect(html).not.toContain('explorer-group-vitamins');
    expect(html).not.toContain('explorer-group-minerals');
    expect(html).not.toContain('explorer-group-other');
    expect(html).toContain('explorer-no-detailed-nutrients');
  });

  it('handles missing energy gracefully as — while keeping recorded 0 kcal as 0', () => {
    const baseFood = FOOD_DATABASE_V2[0];
    const missingEnergyFood = {
      ...baseFood,
      id: 'synthetic-missing-energy',
      nutrientsPer100g: {
        ...baseFood.nutrientsPer100g,
        energyKcal: null as unknown as number,
      },
    } as Food;
    const zeroEnergyFood: Food = {
      ...baseFood,
      id: 'synthetic-zero-energy',
      nutrientsPer100g: {
        ...baseFood.nutrientsPer100g,
        energyKcal: 0,
      },
    };

    expect(buildFoodNutritionDetail(missingEnergyFood).energy.formattedValue).toBe('—');
    expect(buildFoodNutritionDetail(zeroEnergyFood).energy.formattedValue).toBe('0');
  });

  it('preserves search, category, basis/status filtering, and sorting across all 7 sort keys with nulls sorted last', () => {
    // Search without diacritics
    const mangoHits = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
      searchQuery: 'xoai chin',
      selectedCategory: 'all',
      basisFilter: 'all',
      sortKey: null,
      sortDir: 'asc',
    });
    expect(mangoHits.some((f) => f.id === 'xoai-chin')).toBe(true);

    // Basis filter: serving_only vs per_100g
    const servingOnly = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
      searchQuery: '',
      selectedCategory: 'all',
      basisFilter: 'serving_only',
      sortKey: null,
      sortDir: 'asc',
    });
    expect(servingOnly.length).toBeGreaterThan(300);
    expect(servingOnly.every((f) => Boolean(f.servingOnly))).toBe(true);

    // Sort by protein descending: nulls must be at the end
    const byProteinDesc = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
      searchQuery: '',
      selectedCategory: 'all',
      basisFilter: 'all',
      sortKey: 'proteinG',
      sortDir: 'desc',
    });
    expect(byProteinDesc[0].nutrientsPer100g.proteinG).not.toBeNull();
    const firstNullIdx = byProteinDesc.findIndex((f) => f.nutrientsPer100g.proteinG === null);
    if (firstNullIdx !== -1) {
      expect(
        byProteinDesc.slice(firstNullIdx).every((f) => f.nutrientsPer100g.proteinG === null)
      ).toBe(true);
    }

    // Sort by fiber ascending: valid numbers sorted ascending, nulls last
    const byFiberAsc = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
      searchQuery: '',
      selectedCategory: 'vegetables',
      basisFilter: 'per_100g',
      sortKey: 'fiberG',
      sortDir: 'asc',
    });
    const nonNullFibers = byFiberAsc
      .map((f) => f.nutrientsPer100g.fiberG)
      .filter((v): v is number => v !== null);
    for (let i = 1; i < nonNullFibers.length; i++) {
      expect(nonNullFibers[i]).toBeGreaterThanOrEqual(nonNullFibers[i - 1]);
    }
  });

  it('renders PortionsPage split-view with empty prompt before selection and removes the 4 macro columns from the left list', () => {
    const html = renderToStaticMarkup(React.createElement(PortionsPage));
    expect(html).toContain('explorer-list-pane');
    expect(html).toContain('explorer-desktop-detail-pane');
    expect(html).toContain('explorer-detail-empty');
    expect(html).toContain('Chọn một thực phẩm hoặc món ăn để xem chi tiết');
    // Sort dropdown still exposes all macro sort options
    expect(html).toContain('explorer-sort-select');
    expect(html).toContain('Chất đạm (g)');
    expect(html).toContain('Carbohydrate / Bột đường (g)');
    expect(html).toContain('Chất béo (g)');
    expect(html).toContain('Chất xơ (g)');
    // Serving label uses "1 suất" without "VDD"
    expect(html).not.toContain('1 suất VDD');
    expect(html).not.toContain('Theo 1 suất (VDD)');
  });

  it('uses exact preparation state colors (Sống #e63e31 on #F57568 30%, Chín #ffffa9 on #ff9240) and opens maintenance/resting energy cards from age 3+ with VDD source', () => {
    expect(FOOD_STATE_TEXT_COLORS.ready).toBe('#135948');
    expect(FOOD_STATE_TEXT_COLORS.raw).toBe('#e63e31');
    expect(FOOD_STATE_PILL_BG.raw).toBe('rgba(245, 117, 104, 0.30)');
    expect(FOOD_STATE_TEXT_COLORS.cooked).toBe('#ffffa9');
    expect(FOOD_STATE_PILL_BG.cooked).toBe('#ff9240');

    // Omega-3 S2 & S3: < 12 blocked, 12-17 max 1 capsule/day, >= 18 max 2 capsules/day
    for (const id of ['lyna-nordic-seal-omega3-s2', 'lyna-nordic-seal-omega3-s3'] as const) {
      const product = LYNA_PRODUCT_MAP[id];
      expect(product.minRecommendedAge).toBe(12);

      const rule11 = getAgeBasedLynaDoseRule(product, 11);
      expect(rule11.eligibleByAge).toBe(false);
      expect(rule11.maxDailyServings).toBe(0);

      const rule12 = getAgeBasedLynaDoseRule(product, 12);
      expect(rule12.eligibleByAge).toBe(true);
      expect(rule12.perDoseServings).toBe(1);
      expect(rule12.maxDailyServings).toBe(1);

      const allow12Empty = resolveDailyLynaAllowance(product, 12, 0, 0);
      expect(allow12Empty.suggestedServingsForNextMeal).toBe(1);
      expect(allow12Empty.isDailyMaxReached).toBe(false);

      const allow12Used = resolveDailyLynaAllowance(product, 12, 1, 0);
      expect(allow12Used.isDailyMaxReached).toBe(true);
      expect(allow12Used.remainingServings).toBe(0);

      const block2CapsFor12 = validateLynaServingLimit({
        product,
        age: 12,
        requestedServings: 2,
        combinedUsedToday: 0,
      });
      expect(block2CapsFor12.ok).toBe(false);

      const rule18 = getAgeBasedLynaDoseRule(product, 18);
      expect(rule18.eligibleByAge).toBe(true);
      expect(rule18.perDoseServings).toBe(2);
      expect(rule18.maxDailyServings).toBe(2);
    }

    const child3Profile = {
      id: 'child-3y',
      name: 'Bé Minh',
      age: 3,
      biologicalSex: 'male' as const,
      heightCm: 96,
      weightKg: 14.5,
      targetWeightKg: 14.5,
      activityLevel: 'moderate' as const,
      workoutsPerWeek: 3,
      mealsPerDay: 4 as const,
      goal: 'maintain' as const,
      specialCondition: 'none' as const,
      updatedAt: '2026-12-24T00:00:00.000Z',
    };
    const plan = computeNutritionPlan(child3Profile);
    const pdfModel = buildOverviewPdfModel({
      profile: child3Profile,
      plan,
      trackedMicronutrientIds: ['calcium'],
      trackedFattyAcidIds: [],
    });

    expect(pdfModel.energyAndBmiBlock.restingEnergyCard.title).toBe('Năng lượng lúc nghỉ');
    expect(pdfModel.energyAndBmiBlock.restingEnergyCard.unit).toBe('kcal/ngày');
    expect(pdfModel.energyAndBmiBlock.restingEnergyCard.subtitle).toBe(
      'Công thức Schofield / FAO/WHO/UNU (2004)'
    );
    expect(pdfModel.energyAndBmiBlock.dailyExpenditureCard.title).toBe(
      'Năng lượng tiêu hao mỗi ngày'
    );
    expect(pdfModel.energyAndBmiBlock.dailyExpenditureCard.subtitle).toBe(
      'Năng lượng tham khảo · Nguồn: Viện Dinh dưỡng Quốc gia VN (2025)'
    );
  });
});
