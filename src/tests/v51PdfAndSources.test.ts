import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { MealPlanPdfPreviewModal } from '../components/planner/MealPlanPdfPreviewModal';
import { MERGED_VDD_MICRO_TO_CORE } from '../data/foodAliases';
import {
  FOOD_MICRONUTRIENT_PROFILES_V3,
  getFoodMicronutrientProfile,
  getFoodNutrientValueRecord,
  resolveFoodNutrientSourceMeta,
} from '../data/foodMicronutrientsV3';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import vddMicronutrientsRaw from '../data/vddMicronutrients.json';
import { addMealItemToDiary, createDailyDiary, createMealItemFromFood } from '../lib/diary/diaryEngine';
import {
  buildMealItemMicronutrientsSnapshot,
  summarizeDailyMicronutrients,
} from '../lib/micronutrients/micronutrientEngine';
import { generateMicronutrientFoodSuggestions } from '../lib/micronutrients/micronutrientRecommendationEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import {
  addFoodToPlannedMeal,
  generateSevenDayMealPlan,
  skipPlannedMeal,
} from '../lib/planner/mealPlannerEngine';
import {
  buildMealPlanPrintHtml,
  chunkMealPlanByWeeks,
  formatMissingMacroFooterText,
  getWeekMissingMacros,
} from '../services/mealPlanPdfExport';
import { UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { FoodMicronutrientProfile, MicronutrientId } from '../types/micronutrients';
import { UserProfile } from '../types/user';

const ADULT_PROFILE: UserProfile = {
  id: 'qa_pdf_sources_adult',
  name: 'Nguyễn Văn Kiểm Thử',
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

function makeCustomIncompleteFood(id: string, name: string, missing: 'protein' | 'carb' | 'fat'): Food {
  const base = FOOD_DATABASE_V2[0];
  return {
    ...base,
    id,
    name,
    isCustom: true,
    nutrientsPer100g: {
      ...base.nutrientsPer100g,
      proteinG: missing === 'protein' ? null : 5,
      carbohydrateG: missing === 'carb' ? null : 10,
      fatG: missing === 'fat' ? null : 2,
    },
  };
}

describe('v0.5.1 – Regression suite for PDF preview warnings & per-nutrient merged sources (commit 33d720f)', () => {
  describe('Bug 1: MealPlanPdfPreviewModal matches buildMealPlanPrintHtml incomplete-macro warnings', () => {
    it.each([7, 14, 30] as const)(
      'marks incomplete lipid items with * and shows per-week footnote only for weeks containing them (%d-day plan)',
      (durationDays) => {
        const planSummary = computeNutritionPlan(ADULT_PROFILE);
        const generated = generateSevenDayMealPlan({
          profile: ADULT_PROFILE,
          planSummary,
          startDate: '2026-12-18',
          durationDays,
          allFoods: FOOD_DATABASE_V2,
          customRecipes: [],
          preferences: EMPTY_PREFS,
          repetitionMode: 'variety',
        });
        expect(generated.ok).toBe(true);
        const cleanPlan = generated.mealPlan!;

        // Baseline: strip any hypothetical incomplete item and verify clean plan has no * or warning
        const cleanWeeks = chunkMealPlanByWeeks(cleanPlan);
        const cleanHasAnyMissing = cleanWeeks.some((w) => getWeekMissingMacros(w.days).length > 0);
        if (!cleanHasAnyMissing) {
          const cleanPreview = renderToStaticMarkup(
            React.createElement(MealPlanPdfPreviewModal, {
              mealPlan: cleanPlan,
              profile: ADULT_PROFILE,
              onClose: () => {},
            })
          );
          const cleanPrint = buildMealPlanPrintHtml(cleanPlan, ADULT_PROFILE);
          expect(cleanPreview).not.toContain('* Lưu ý dữ liệu chưa đầy đủ:');
          expect(cleanPreview).not.toContain('<sup');
          expect(cleanPrint).not.toContain('* Lưu ý dữ liệu chưa đầy đủ:');
          expect(cleanPrint).not.toContain('<sup>*</sup>');
        }

        // Add 100g rau muống luộc (fatG = null) to day 1 (week 1)
        const rauMuongLuoc = getFoodV2ById('vdd-4083002-rau-muong-luoc')!;
        expect(rauMuongLuoc.nutrientsPer100g.fatG).toBeNull();
        const added = addFoodToPlannedMeal({
          mealPlan: cleanPlan,
          date: cleanPlan.days[0].date,
          mealType: 'lunch',
          food: rauMuongLuoc,
          weightG: 100,
        });
        expect(added.ok).toBe(true);
        const mp = added.mealPlan!;

        const weeks = chunkMealPlanByWeeks(mp);
        expect(getWeekMissingMacros(weeks[0].days)).toContain('Lipid');
        const expectedNote = formatMissingMacroFooterText(getWeekMissingMacros(weeks[0].days))!;
        expect(expectedNote).toContain('Lipid');
        expect(expectedNote).toContain('không quy đổi thành 0');
        expect(expectedNote).toContain('chênh lệch với mục tiêu chỉ tính trên phần dữ liệu đã biết');

        const previewHtml = renderToStaticMarkup(
          React.createElement(MealPlanPdfPreviewModal, {
            mealPlan: mp,
            profile: ADULT_PROFILE,
            onClose: () => {},
          })
        );
        const printHtml = buildMealPlanPrintHtml(mp, ADULT_PROFILE);

        // Week 1 shows * and matching footnote in both preview and print HTML
        expect(previewHtml).toContain('data-testid="pdf-preview-missing-macros-week-1"');
        expect(previewHtml).toContain('* Lưu ý dữ liệu chưa đầy đủ:');
        expect(previewHtml).toContain(expectedNote);
        expect(previewHtml).toMatch(/Rau muống luộc[\s\S]*100g[\s\S]*<sup[^>]*>\*<\/sup>/);

        expect(printHtml).toContain('Rau muống luộc <strong>100g</strong><sup>*</sup>');
        expect(printHtml).toContain(expectedNote);

        // Later weeks that have no incomplete items do NOT show the warning
        for (let i = 1; i < weeks.length; i++) {
          if (getWeekMissingMacros(weeks[i].days).length === 0) {
            expect(previewHtml).not.toContain(`data-testid="pdf-preview-missing-macros-week-${weeks[i].weekNumber}"`);
          }
        }
      }
    );

    it('identifies Protein, Carbohydrate, and Lipid in deterministic order and excludes skipped meals', () => {
      const planSummary = computeNutritionPlan(ADULT_PROFILE);
      const generated = generateSevenDayMealPlan({
        profile: ADULT_PROFILE,
        planSummary,
        startDate: '2026-12-18',
        durationDays: 7,
        allFoods: FOOD_DATABASE_V2,
        customRecipes: [],
        preferences: EMPTY_PREFS,
        repetitionMode: 'variety',
      });
      let mp = generated.mealPlan!;
      const day0 = mp.days[0].date;

      const noP = makeCustomIncompleteFood('test-no-p', 'Món thiếu Đạm', 'protein');
      const noC = makeCustomIncompleteFood('test-no-c', 'Món thiếu Carb', 'carb');
      const noF = makeCustomIncompleteFood('test-no-f', 'Món thiếu Béo', 'fat');

      mp = addFoodToPlannedMeal({ mealPlan: mp, date: day0, mealType: 'breakfast', food: noF, weightG: 100 }).mealPlan!;
      mp = addFoodToPlannedMeal({ mealPlan: mp, date: day0, mealType: 'breakfast', food: noP, weightG: 100 }).mealPlan!;
      mp = addFoodToPlannedMeal({ mealPlan: mp, date: day0, mealType: 'dinner', food: noC, weightG: 100 }).mealPlan!;

      const week1 = chunkMealPlanByWeeks(mp)[0];
      expect(getWeekMissingMacros(week1.days)).toEqual(['Protein', 'Carbohydrate', 'Lipid']);

      // Skip dinner (containing only the missing-carb item); Carbohydrate drops out of the missing list
      const skipped = skipPlannedMeal({ mealPlan: mp, date: day0, mealType: 'dinner', mode: 'SMART_BALANCE' });
      const week1AfterSkip = chunkMealPlanByWeeks(skipped)[0];
      expect(getWeekMissingMacros(week1AfterSkip.days)).toEqual(['Protein', 'Lipid']);

      const previewHtml = renderToStaticMarkup(
        React.createElement(MealPlanPdfPreviewModal, {
          mealPlan: skipped,
          profile: ADULT_PROFILE,
          onClose: () => {},
        })
      );
      expect(previewHtml).toContain('Protein, Lipid');
      expect(previewHtml).not.toContain('Protein, Carbohydrate, Lipid');
    });
  });

  describe('Bug 2: Per-nutrient source provenance on all 15 merged VDD foods', () => {
    it('preserves VDD 2026 for Calcium (120 mg) and USDA 2018 for Vitamin B12 (0.37 µg) on sua-chua-khong-duong and its legacy alias', () => {
      const ca = getFoodNutrientValueRecord('sua-chua-khong-duong', 'calcium');
      expect(ca.foodId).toBe('sua-chua-khong-duong');
      expect(ca.amount).toBe(120);
      expect(ca.sourceId).toBe('vdd_online_2026');
      expect(ca.recordId).toBe('VDD:10004');
      expect(ca.status).toBe('verified');

      const b12 = getFoodNutrientValueRecord('sua-chua-khong-duong', 'vitamin_b12');
      expect(b12.foodId).toBe('sua-chua-khong-duong');
      expect(b12.amount).toBe(0.37);
      expect(b12.sourceId).toBe('usda_sr_legacy_2018');
      expect(b12.recordId).toMatch(/^FDC:/);
      expect(b12.recordId).not.toBe('VDD:10004');
      expect(b12.datasetVersion).toBe('USDA-SR-Legacy-2018-04');
      expect(b12.status).toBe('verified');

      // Legacy alias resolves canonical foodId and preserves USDA source
      const aliasB12 = getFoodNutrientValueRecord('vdd-10004-sua-chua', 'vitamin_b12');
      expect(aliasB12.foodId).toBe('sua-chua-khong-duong');
      expect(aliasB12.amount).toBe(0.37);
      expect(aliasB12.sourceId).toBe('usda_sr_legacy_2018');
      expect(aliasB12.recordId).toBe(b12.recordId);
    });

    it('keeps xoai-chin at 69 kcal and 30 mg Vitamin C/100g from VDD 2026', () => {
      const xoai = getFoodV2ById('xoai-chin')!;
      expect(xoai.nutrientsPer100g.energyKcal).toBe(69);

      const vitC = getFoodNutrientValueRecord('xoai-chin', 'vitamin_c');
      expect(vitC.amount).toBe(30);
      expect(vitC.sourceId).toBe('vdd_online_2026');
      expect(vitC.recordId).toBe('VDD:5055');
    });

    it('propagates per-nutrient source into diary snapshots, contributors, and micronutrient recommendations', () => {
      const yogurt = getFoodV2ById('sua-chua-khong-duong')!;
      const snap = buildMealItemMicronutrientsSnapshot(yogurt, 100);
      expect(snap.micronutrientsSnapshot.calcium?.amount).toBe(120);
      expect(snap.micronutrientsSnapshot.calcium?.sourceId).toBe('vdd_online_2026');
      expect(snap.micronutrientsSnapshot.calcium?.recordId).toBe('VDD:10004');

      expect(snap.micronutrientsSnapshot.vitamin_b12?.amount).toBe(0.37);
      expect(snap.micronutrientsSnapshot.vitamin_b12?.sourceId).toBe('usda_sr_legacy_2018');
      expect(snap.micronutrientsSnapshot.vitamin_b12?.recordId).toMatch(/^FDC:/);

      // Diary summary contributors carry per-nutrient source metadata
      const planSummary = computeNutritionPlan(ADULT_PROFILE);
      let diary = createDailyDiary('2026-12-18', ADULT_PROFILE, planSummary);
      const yogurtItem = createMealItemFromFood({
        food: yogurt,
        weightG: 100,
        quantity: 1,
        portionId: null,
        portionLabel: '100 g',
        entryMethod: 'search',
      });
      diary = addMealItemToDiary(diary, 'breakfast', yogurtItem);
      const microSum = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      const caItem = microSum.items.find((i) => i.nutrient.id === 'calcium')!;
      const b12Item = microSum.items.find((i) => i.nutrient.id === 'vitamin_b12')!;
      expect(caItem.contributors[0].sourceId).toBe('vdd_online_2026');
      expect(caItem.contributors[0].recordId).toBe('VDD:10004');
      expect(b12Item.contributors[0].sourceId).toBe('usda_sr_legacy_2018');
      expect(b12Item.contributors[0].recordId).toMatch(/^FDC:/);

      // Recommendation engine uses per-nutrient source for both Calcium and Vitamin B12
      const caSugg = generateMicronutrientFoodSuggestions({
        nutrientId: 'calcium',
        allFoods: FOOD_DATABASE_V2,
        preferences: EMPTY_PREFS,
        targetMeal: null,
        dailySodiumConsumedMg: 0,
        limit: 1000,
      }).find((s) => s.foodId === 'sua-chua-khong-duong');
      expect(caSugg).toBeDefined();
      expect(caSugg!.sourceId).toBe('vdd_online_2026');
      expect(caSugg!.recordId).toBe('VDD:10004');

      const b12Sugg = generateMicronutrientFoodSuggestions({
        nutrientId: 'vitamin_b12',
        allFoods: FOOD_DATABASE_V2,
        preferences: EMPTY_PREFS,
        targetMeal: null,
        dailySodiumConsumedMg: 0,
        limit: 1000,
      }).find((s) => s.foodId === 'sua-chua-khong-duong');
      expect(b12Sugg).toBeDefined();
      expect(b12Sugg!.sourceId).toBe('usda_sr_legacy_2018');
      expect(b12Sugg!.recordId).toMatch(/^FDC:/);
    });

    it('audits all 15 merged VDD foods: VDD nutrients keep VDD source, fallback nutrients never carry VDD source', () => {
      expect(MERGED_VDD_MICRO_TO_CORE).toHaveLength(15);
      const vddMap = vddMicronutrientsRaw as Record<string, FoodMicronutrientProfile>;
      let totalFallbackNutrients = 0;

      for (const [vddId, coreId] of MERGED_VDD_MICRO_TO_CORE) {
        const vddProf = vddMap[vddId];
        const mergedProf = getFoodMicronutrientProfile(coreId);
        expect(mergedProf, `Missing merged profile for ${coreId}`).not.toBeNull();
        expect(FOOD_MICRONUTRIENT_PROFILES_V3[coreId]).toBe(mergedProf);

        for (const [nidRaw, val] of Object.entries(mergedProf!.nutrients)) {
          if (val === undefined) continue;
          const nid = nidRaw as MicronutrientId;
          const meta = resolveFoodNutrientSourceMeta(mergedProf!, nid);
          const rec = getFoodNutrientValueRecord(coreId, nid);

          if (vddProf && vddProf.nutrients[nid] !== undefined) {
            expect(rec.amount, `${coreId}.${nid} should prioritize VDD value`).toBe(vddProf.nutrients[nid]);
            expect(meta.sourceId, `${coreId}.${nid} should keep VDD sourceId`).toBe(vddProf.sourceId);
            expect(meta.recordId, `${coreId}.${nid} should keep VDD recordId`).toBe(vddProf.recordId);
          } else {
            totalFallbackNutrients++;
            expect(meta.sourceId, `${coreId}.${nid} fallback must not use VDD sourceId`).not.toBe('vdd_online_2026');
            expect(meta.recordId, `${coreId}.${nid} fallback must not use VDD recordId`).not.toMatch(/^VDD:/);
            expect(rec.sourceId).toBe(meta.sourceId);
            expect(rec.recordId).toBe(meta.recordId);
            expect(rec.datasetVersion).toBe(meta.datasetVersion);
          }
        }
      }

      // Ensure we actually audited supplemented nutrients across the 15 merged foods
      expect(totalFallbackNutrients).toBeGreaterThan(0);
    });
  });
});
