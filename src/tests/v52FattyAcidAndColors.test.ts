import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import { PRIMARY_MICRONUTRIENT_IDS } from '../data/micronutrientDefinitions';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
} from '../lib/diary/diaryEngine';
import { summarizeDailyHydration } from '../lib/hydration/hydrationEngine';
import {
  createMealItemFromLynaProduct,
  summarizeDailyFattyAcidsFromDiary,
} from '../lib/lyna/lynaProductEngine';
import {
  evaluateEssentialFattyAcidDailyStatus,
  formatDailyIntakeAlertLabel,
  interpolateGreenHex,
  resolveDailyIntakeVisualStyle,
} from '../lib/micronutrients/intakeColorScale';
import { summarizeDailyMicronutrients } from '../lib/micronutrients/micronutrientEngine';
import { computeNutritionPlan } from '../lib/nutrition';
import {
  buildNasemEssentialFattyAcidTargets,
  buildVdd2025ProfileRecommendations,
} from '../lib/vdd2025/vdd2025Engine';
import { MicronutrientsPage } from '../pages/MicronutrientsPage';
import {
  ALL_ESSENTIAL_FATTY_ACID_IDS,
  DEFAULT_FOOD_PREFERENCES,
  DEFAULT_HYDRATION_SETTINGS,
  normalizeTrackedFattyAcidIds,
} from '../services/storageV2';
import { UserProfile } from '../types/user';

const ADULT_PROFILE: UserProfile = {
  id: 'v52_adult',
  name: 'Kiểm thử v0.5.2',
  age: 35,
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
  updatedAt: '2026-12-23T00:00:00.000Z',
};

describe('v0.5.2 – Essential Fatty Acid filter, daily tracking & 3-band intake colors', () => {
  describe('1. Essential Fatty Acid filter toggle normalization & UI visibility', () => {
    it('normalizes trackedFattyAcidIds with all 3 as default while allowing explicit empty array (off)', () => {
      expect(normalizeTrackedFattyAcidIds(undefined)).toEqual(ALL_ESSENTIAL_FATTY_ACID_IDS);
      expect(normalizeTrackedFattyAcidIds(null)).toEqual(ALL_ESSENTIAL_FATTY_ACID_IDS);
      expect(normalizeTrackedFattyAcidIds([])).toEqual([]);
      expect(normalizeTrackedFattyAcidIds(['dha_epa', 'dha_epa', 'invalid'])).toEqual(['dha_epa']);
      expect(normalizeTrackedFattyAcidIds(['omega_3', 'omega_6'])).toEqual(['omega_3', 'omega_6']);
    });

    it('hides or selectively displays essential fatty acid cards based on trackedFattyAcidIds', () => {
      const plan = computeNutritionPlan(ADULT_PROFILE);
      const diary = createDailyDiary('2026-12-23', ADULT_PROFILE, plan);
      const summary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      const hydration = summarizeDailyHydration(
        null,
        diary,
        ADULT_PROFILE,
        DEFAULT_HYDRATION_SETTINGS,
        true
      );

      const baseProps = {
        profile: ADULT_PROFILE,
        todayStr: '2026-12-23',
        selectedDate: '2026-12-23',
        isSelectedDateFuture: false,
        diaries: { '2026-12-23': diary },
        activeDiary: diary,
        activeSummary: summary,
        activeHydrationSummary: hydration,
        allFoods: FOOD_DATABASE_V2,
        preferences: DEFAULT_FOOD_PREFERENCES,
        trackedMicronutrientIds: [...PRIMARY_MICRONUTRIENT_IDS],
        onToggleTrackedMicronutrient: () => {},
        onSetTrackedMicronutrients: () => {},
        onResetTrackedMicronutrients: () => {},
        onSelectDate: () => {},
        onToggleComplete: () => {},
        onAddFood: () => {},
        onReplaceMealItem: () => {},
        onApplyRetrospectiveEstimate: () => {},
        onExportMicronutrientsCsv: () => '',
        onExportHydrationCsv: () => '',
      };

      // Turned completely off -> section omitted in "all" view
      const htmlOff = renderToStaticMarkup(
        React.createElement(MicronutrientsPage, {
          ...baseProps,
          trackedFattyAcidIds: [],
        })
      );
      expect(htmlOff).not.toContain('data-testid="essential-fatty-acids-section"');
      expect(htmlOff).toContain('0/3 axit béo');
      expect(htmlOff).toContain('data-testid="micro-card-vitamin_a"');

      // Only DHA + EPA turned on -> renders only DHA + EPA card
      const htmlPartial = renderToStaticMarkup(
        React.createElement(MicronutrientsPage, {
          ...baseProps,
          trackedFattyAcidIds: ['dha_epa'],
        })
      );
      expect(htmlPartial).toContain('data-testid="essential-fatty-acids-section"');
      expect(htmlPartial).toContain('data-testid="efa-tracking-card-dha_epa"');
      expect(htmlPartial).not.toContain('data-testid="efa-tracking-card-omega_3"');
      expect(htmlPartial).not.toContain('data-testid="efa-tracking-card-omega_6"');
    });
  });

  describe('2. Essential Fatty Acid daily tracking & attainment evaluation', () => {
    it('evaluates empty day, regular-food-only day, <30% yellow, 30-100% green, >100% red, and NASEM ALA guard', () => {
      const plan = computeNutritionPlan(ADULT_PROFILE);
      const vddRec = buildVdd2025ProfileRecommendations(ADULT_PROFILE, plan.energy.targetKcal);
      const [vddDha, vddOmega3, vddOmega6] = vddRec.essentialFattyAcids;
      const nasemOmega3 = buildNasemEssentialFattyAcidTargets(ADULT_PROFILE).find(
        (e) => e.id === 'omega_3'
      )!;

      // A. Empty day -> no_entries, neutral, never 0%
      const emptyDiary = createDailyDiary('2026-12-23', ADULT_PROFILE, plan);
      const emptyFa = summarizeDailyFattyAcidsFromDiary(emptyDiary);
      const emptyEval = evaluateEssentialFattyAcidDailyStatus({
        efa: vddDha,
        dailyFattyAcids: emptyFa,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(emptyEval.attainmentState).toBe('no_entries');
      expect(emptyEval.percentOfTarget).toBeNull();
      expect(emptyEval.isMet).toBeNull();
      expect(emptyEval.visualStyle.tone).toBe('neutral');

      // B. Regular food only -> insufficient_data, never 0%
      let diary = addMealItemToDiary(
        emptyDiary,
        'breakfast',
        createMealItemFromFood({
          food: getFoodV2ById('xoai-chin')!,
          weightG: 100,
          quantity: 1,
          portionId: null,
          entryMethod: 'search',
        })
      );
      const regFa = summarizeDailyFattyAcidsFromDiary(diary);
      const regEval = evaluateEssentialFattyAcidDailyStatus({
        efa: vddOmega3,
        dailyFattyAcids: regFa,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(regEval.attainmentState).toBe('insufficient_data');
      expect(regEval.percentOfTarget).toBeNull();
      expect(regEval.isMet).toBeNull();
      expect(regEval.totalDisplay).toBe('Chưa có DL');

      // C. Log 1 capsule of S3 (DHA+EPA 500 mg = 200% red; Omega-3 0.6 g / 2.1 g = 29% yellow <30%)
      const s3 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'];
      const diaryS3One = addMealItemToDiary(
        diary,
        'lunch',
        createMealItemFromLynaProduct({ product: s3, servings: 1 })
      );
      const faS3One = summarizeDailyFattyAcidsFromDiary(diaryS3One);

      const dhaS3 = evaluateEssentialFattyAcidDailyStatus({
        efa: vddDha,
        dailyFattyAcids: faS3One,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(dhaS3.totalKnown).toBe(500);
      expect(dhaS3.percentOfTarget).toBe(200);
      expect(dhaS3.attainmentState).toBe('exceeded_target');
      expect(dhaS3.isMet).toBe(true);
      expect(dhaS3.visualStyle.tone).toBe('exceeded_red');
      expect(dhaS3.mealContributions).toHaveLength(1);
      expect(dhaS3.mealContributions[0].mealType).toBe('lunch');
      expect(dhaS3.mealContributions[0].amount).toBe(500);

      const o3S3 = evaluateEssentialFattyAcidDailyStatus({
        efa: vddOmega3,
        dailyFattyAcids: faS3One,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(o3S3.totalKnown).toBe(0.6);
      expect(o3S3.percentOfTarget).toBe(29);
      expect(o3S3.attainmentState).toBe('below_target');
      expect(o3S3.isMet).toBe(false);
      expect(o3S3.visualStyle.tone).toBe('low_yellow');
      expect(o3S3.visualStyle.badgeBg).toBe('#faefdc');

      // Omega-6 remains Chưa có dữ liệu (never inferred)
      const o6S3 = evaluateEssentialFattyAcidDailyStatus({
        efa: vddOmega6,
        dailyFattyAcids: faS3One,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(o6S3.attainmentState).toBe('insufficient_data');
      expect(o6S3.percentOfTarget).toBeNull();
      expect(o6S3.isMet).toBeNull();

      // D. Log 2 capsules of S2 (Total Omega-3 1.5 g / 2.1 g = 71% -> green band; NASEM ALA remains null!)
      const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
      const diaryS2Two = addMealItemToDiary(
        diary,
        'dinner',
        createMealItemFromLynaProduct({ product: s2, servings: 2 })
      );
      const faS2Two = summarizeDailyFattyAcidsFromDiary(diaryS2Two);

      const o3S2Vdd = evaluateEssentialFattyAcidDailyStatus({
        efa: vddOmega3,
        dailyFattyAcids: faS2Two,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(o3S2Vdd.totalKnown).toBe(1.5);
      expect(o3S2Vdd.percentOfTarget).toBe(71);
      expect(o3S2Vdd.attainmentState).toBe('below_target');
      expect(o3S2Vdd.isMet).toBe(false);
      expect(o3S2Vdd.visualStyle.tone).toBe('optimal_green');
      expect(o3S2Vdd.visualStyle.barFillBackground).toContain('#25b694');

      // NASEM ALA strictly ignores DHA/EPA & Total Omega-3 from S2
      const o3S2Nasem = evaluateEssentialFattyAcidDailyStatus({
        efa: nasemOmega3,
        dailyFattyAcids: faS2Two,
        referenceStandard: 'nasem_v3',
        eligibleForReferences: true,
      });
      expect(o3S2Nasem.totalKnown).toBeNull();
      expect(o3S2Nasem.percentOfTarget).toBeNull();
      expect(o3S2Nasem.attainmentState).toBe('insufficient_data');
      expect(o3S2Nasem.isMet).toBeNull();
    });
  });

  describe('3. Three-band color scale for Vitamins & Minerals', () => {
    it('interpolates green cleanly from #25b694 (30%) to #156955 (100%)', () => {
      expect(interpolateGreenHex(30)).toBe('#25b694');
      expect(interpolateGreenHex(100)).toBe('#156955');
      expect(interpolateGreenHex(65)).toBe('#1d9075');
    });

    it('maps <30% to yellow (#faefdc), 30-100% to green (#25b694..#156955), and >100% / UL / Sodium limit to red', () => {
      // < 30% yellow
      const low = resolveDailyIntakeVisualStyle({
        percentOfTarget: 22,
        status: 'partial_data',
      });
      expect(low.tone).toBe('low_yellow');
      expect(low.badgeBg).toBe('#faefdc');
      expect(low.valueBg).toBe('#faefdc');
      expect(low.barTrackBg).toBe('#faefdc');

      // 30% exact -> green #25b694
      const midStart = resolveDailyIntakeVisualStyle({
        percentOfTarget: 30,
        status: 'partial_data',
      });
      expect(midStart.tone).toBe('optimal_green');
      expect(midStart.accentHex).toBe('#25b694');
      expect(midStart.barFillBackground).toBe('linear-gradient(90deg, #25b694 0%, #25b694 100%)');

      // 67% partial data (like Vitamin A in screenshot) -> green instead of dull gray
      const mid67 = resolveDailyIntakeVisualStyle({
        percentOfTarget: 67,
        status: 'partial_data',
      });
      expect(mid67.tone).toBe('optimal_green');
      expect(mid67.badgeText).toBe('#156955');

      // 100% -> deep green #156955
      const met100 = resolveDailyIntakeVisualStyle({
        percentOfTarget: 100,
        status: 'meets_reference_logged',
      });
      expect(met100.tone).toBe('optimal_green');
      expect(met100.accentHex).toBe('#156955');

      // > 100% -> red warning
      const over100 = resolveDailyIntakeVisualStyle({
        percentOfTarget: 125,
        status: 'meets_reference_logged',
      });
      expect(over100.tone).toBe('exceeded_red');
      expect(over100.accentHex).toBe('#C76C58');

      // Sodium > 2000 mg limit -> red warning
      const sodiumOver = resolveDailyIntakeVisualStyle({
        percentOfTarget: 200,
        status: 'above_guideline_limit',
        isLimitNutrient: true,
        totalKnown: 3998,
        targetValue: 2000,
      });
      expect(sodiumOver.tone).toBe('exceeded_red');

      // Sodium within limit (500 mg < 2000 mg) -> safe green (not low-yellow deficiency!)
      const sodiumSafe = resolveDailyIntakeVisualStyle({
        percentOfTarget: 25,
        status: 'meets_reference_logged',
        isLimitNutrient: true,
        totalKnown: 500,
        targetValue: 2000,
      });
      expect(sodiumSafe.tone).toBe('optimal_green');

      // Alert labels reflect exact bands
      expect(
        formatDailyIntakeAlertLabel({
          percentOfTarget: 18,
          status: 'partial_data',
          fallbackLabel: 'Tổng đã biết',
          coveredItemCount: 3,
          totalItemCount: 5,
          standardLabel: 'VDD',
        })
      ).toContain('Dưới 30%');
      expect(
        formatDailyIntakeAlertLabel({
          percentOfTarget: 140,
          status: 'meets_reference_logged',
          fallbackLabel: 'Đạt mốc VDD 2025',
          coveredItemCount: 5,
          totalItemCount: 5,
          standardLabel: 'VDD',
        })
      ).toContain('Vượt ngưỡng khuyến cáo');
    });

    it('renders distinct low_yellow, optimal_green, and exceeded_red status badges in MicronutrientsPage SSR output', () => {
      const plan = computeNutritionPlan(ADULT_PROFILE);
      let diary = createDailyDiary('2026-12-23', ADULT_PROFILE, plan);
      // 100g xoài chín (30 mg Vit C = 30% VDD green; 10 mg Ca = 1% VDD yellow)
      // + 2 capsules S2 (DHA+EPA 1300 mg = 520% red; Omega-3 1.5 g = 71% green)
      diary = addMealItemToDiary(
        diary,
        'breakfast',
        createMealItemFromFood({
          food: getFoodV2ById('xoai-chin')!,
          weightG: 100,
          quantity: 1,
          portionId: null,
          entryMethod: 'search',
        })
      );
      diary = addMealItemToDiary(
        diary,
        'breakfast',
        createMealItemFromLynaProduct({
          product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'],
          servings: 2,
        })
      );

      const summary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      const hydration = summarizeDailyHydration(
        null,
        diary,
        ADULT_PROFILE,
        DEFAULT_HYDRATION_SETTINGS,
        true
      );

      const html = renderToStaticMarkup(
        React.createElement(MicronutrientsPage, {
          profile: ADULT_PROFILE,
          todayStr: '2026-12-23',
          selectedDate: '2026-12-23',
          isSelectedDateFuture: false,
          diaries: { '2026-12-23': diary },
          activeDiary: diary,
          activeSummary: summary,
          activeHydrationSummary: hydration,
          allFoods: FOOD_DATABASE_V2,
          preferences: DEFAULT_FOOD_PREFERENCES,
          trackedMicronutrientIds: ['calcium', 'vitamin_c', 'sodium'],
          trackedFattyAcidIds: [...ALL_ESSENTIAL_FATTY_ACID_IDS],
          onToggleTrackedMicronutrient: () => {},
          onSetTrackedMicronutrients: () => {},
          onResetTrackedMicronutrients: () => {},
          onSelectDate: () => {},
          onToggleComplete: () => {},
          onAddFood: () => {},
          onReplaceMealItem: () => {},
          onApplyRetrospectiveEstimate: () => {},
          onExportMicronutrientsCsv: () => '',
          onExportHydrationCsv: () => '',
        })
      );

      // Calcium 1% -> low_yellow (#faefdc)
      expect(html).toContain('data-testid="micro-status-badge-calcium" data-tone="low_yellow"');
      // Vitamin C 30% -> optimal_green (#25b694)
      expect(html).toContain('data-testid="micro-status-badge-vitamin_c" data-tone="optimal_green"');
      // DHA+EPA 520% -> exceeded_red
      expect(html).toContain('data-testid="efa-status-badge-dha_epa" data-tone="exceeded_red"');
      // Omega-3 71% -> optimal_green
      expect(html).toContain('data-testid="efa-status-badge-omega_3" data-tone="optimal_green"');
      // Omega-6 missing -> neutral
      expect(html).toContain('data-testid="efa-status-badge-omega_6" data-tone="neutral"');
    });
  });
});
