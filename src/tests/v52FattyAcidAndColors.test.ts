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
import {
  buildWeightChartSeries,
  createWeightLogEntry,
  normalizeWeightLogs,
} from '../lib/diary/weightHistoryEngine';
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
import { HistoryPage } from '../pages/HistoryPage';
import { MicronutrientsPage } from '../pages/MicronutrientsPage';
import { ProfilePage } from '../pages/ProfilePage';
import {
  ALL_ESSENTIAL_FATTY_ACID_IDS,
  DEFAULT_FOOD_PREFERENCES,
  DEFAULT_HYDRATION_SETTINGS,
  normalizeTrackedFattyAcidIds,
} from '../services/storageV2';
import { UserProfile } from '../types/user';
import { WeightLogEntry } from '../types/weightLog';

const ADULT_PROFILE: UserProfile = {
  id: 'v52_adult',
  name: 'Kiểm thử v0.5.2',
  age: 35,
  biologicalSex: 'male',
  heightCm: 170,
  weightKg: 65,
  targetWeightKg: 62,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4,
  preferredSnackMealTypes: ['afternoon_snack'],
  goal: 'lose_weight',
  specialCondition: 'none',
  updatedAt: '2026-12-23T00:00:00.000Z',
};

describe('v0.5.2 – Fatty Acid filter, 30–200% color scale, DHA+EPA rule, layout order & weight tracking', () => {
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

      const htmlOff = renderToStaticMarkup(
        React.createElement(MicronutrientsPage, {
          ...baseProps,
          trackedFattyAcidIds: [],
        })
      );
      expect(htmlOff).not.toContain('data-testid="essential-fatty-acids-section"');
      expect(htmlOff).toContain('0/3 axit béo');
      expect(htmlOff).toContain('data-testid="micro-card-vitamin_a"');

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

  describe('2. Essential Fatty Acid daily tracking & no red alert for DHA + EPA', () => {
    it('never shows red alert on DHA + EPA even at 200% or 520%, while tracking Omega-3 bands and NASEM ALA guard', () => {
      const plan = computeNutritionPlan(ADULT_PROFILE);
      const vddRec = buildVdd2025ProfileRecommendations(ADULT_PROFILE, plan.energy.targetKcal);
      const [vddDha, vddOmega3, vddOmega6] = vddRec.essentialFattyAcids;
      const nasemOmega3 = buildNasemEssentialFattyAcidTargets(ADULT_PROFILE).find(
        (e) => e.id === 'omega_3'
      )!;

      // Empty day -> neutral
      const emptyDiary = createDailyDiary('2026-12-23', ADULT_PROFILE, plan);
      const emptyEval = evaluateEssentialFattyAcidDailyStatus({
        efa: vddDha,
        dailyFattyAcids: summarizeDailyFattyAcidsFromDiary(emptyDiary),
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(emptyEval.attainmentState).toBe('no_entries');
      expect(emptyEval.percentOfTarget).toBeNull();
      expect(emptyEval.visualStyle.tone).toBe('neutral');

      // Log regular food + 1 capsule S3 (DHA+EPA 500 mg = 200%; Omega-3 0.6 g / 2.1 g = 29% yellow)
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
      expect(dhaS3.attainmentState).toBe('met_target');
      expect(dhaS3.isMet).toBe(true);
      expect(dhaS3.visualStyle.tone).toBe('optimal_green');
      expect(dhaS3.visualStyle.accentHex).toBe('#156955');
      expect(dhaS3.mealContributions).toHaveLength(1);
      expect(dhaS3.mealContributions[0].amount).toBe(500);

      const o3S3 = evaluateEssentialFattyAcidDailyStatus({
        efa: vddOmega3,
        dailyFattyAcids: faS3One,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(o3S3.percentOfTarget).toBe(29);
      expect(o3S3.visualStyle.tone).toBe('low_yellow');
      expect(o3S3.visualStyle.badgeBg).toBe('#faefdc');

      const o6S3 = evaluateEssentialFattyAcidDailyStatus({
        efa: vddOmega6,
        dailyFattyAcids: faS3One,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(o6S3.attainmentState).toBe('insufficient_data');
      expect(o6S3.percentOfTarget).toBeNull();

      // Log 2 capsules S2 (DHA+EPA 1300 mg = 520% -> STILL optimal_green, NEVER red!; Omega-3 1.5 g = 71% green)
      const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
      const diaryS2Two = addMealItemToDiary(
        diary,
        'dinner',
        createMealItemFromLynaProduct({ product: s2, servings: 2 })
      );
      const faS2Two = summarizeDailyFattyAcidsFromDiary(diaryS2Two);

      const dhaS2 = evaluateEssentialFattyAcidDailyStatus({
        efa: vddDha,
        dailyFattyAcids: faS2Two,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(dhaS2.totalKnown).toBe(1300);
      expect(dhaS2.percentOfTarget).toBe(520);
      expect(dhaS2.attainmentState).toBe('met_target');
      expect(dhaS2.visualStyle.tone).toBe('optimal_green');
      expect(dhaS2.statusLabel).not.toContain('Vượt ngưỡng');

      const o3S2Vdd = evaluateEssentialFattyAcidDailyStatus({
        efa: vddOmega3,
        dailyFattyAcids: faS2Two,
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      });
      expect(o3S2Vdd.percentOfTarget).toBe(71);
      expect(o3S2Vdd.visualStyle.tone).toBe('optimal_green');

      // NASEM ALA strictly ignores DHA/EPA & Total Omega-3 from S2
      const o3S2Nasem = evaluateEssentialFattyAcidDailyStatus({
        efa: nasemOmega3,
        dailyFattyAcids: faS2Two,
        referenceStandard: 'nasem_v3',
        eligibleForReferences: true,
      });
      expect(o3S2Nasem.totalKnown).toBeNull();
      expect(o3S2Nasem.attainmentState).toBe('insufficient_data');
    });
  });

  describe('3. Three-band color scale: <30% yellow (#faefdc), 30–200% green (#25b694 -> #156955), >200% red', () => {
    it('interpolates green cleanly from #25b694 (30%) to #156955 (200%)', () => {
      expect(interpolateGreenHex(30)).toBe('#25b694');
      expect(interpolateGreenHex(200)).toBe('#156955');
      expect(interpolateGreenHex(115)).toBe('#1d9075');
    });

    it('maps <30% yellow, 30–200% green (including 122%, 153%, 200%), and >200% / UL / Sodium limit red', () => {
      const low = resolveDailyIntakeVisualStyle({ percentOfTarget: 25, status: 'partial_data' });
      expect(low.tone).toBe('low_yellow');
      expect(low.badgeBg).toBe('#faefdc');

      const start30 = resolveDailyIntakeVisualStyle({ percentOfTarget: 30, status: 'partial_data' });
      expect(start30.tone).toBe('optimal_green');
      expect(start30.accentHex).toBe('#25b694');

      // 122% (Canxi) & 153% (Folate) & 200% are all green (30–200%)
      for (const pct of [70, 100, 122, 153, 200]) {
        const res = resolveDailyIntakeVisualStyle({
          percentOfTarget: pct,
          status: 'meets_reference_logged',
        });
        expect(res.tone, `Expected ${pct}% to be optimal_green`).toBe('optimal_green');
      }
      expect(
        resolveDailyIntakeVisualStyle({ percentOfTarget: 200, status: 'meets_reference_logged' })
          .accentHex
      ).toBe('#156955');

      // > 200% -> red alert
      const over200 = resolveDailyIntakeVisualStyle({
        percentOfTarget: 201,
        status: 'meets_reference_logged',
      });
      expect(over200.tone).toBe('exceeded_red');
      expect(over200.accentHex).toBe('#C76C58');

      // Suppressed over-threshold (DHA+EPA at 520%) stays green
      const dha520 = resolveDailyIntakeVisualStyle({
        percentOfTarget: 520,
        status: 'meets_reference_logged',
        suppressOverThresholdAlert: true,
      });
      expect(dha520.tone).toBe('optimal_green');
      expect(dha520.accentHex).toBe('#156955');

      // Sodium > 2000 mg limit -> red alert
      const sodiumOver = resolveDailyIntakeVisualStyle({
        percentOfTarget: 200,
        status: 'above_guideline_limit',
        isLimitNutrient: true,
        totalKnown: 3998,
        targetValue: 2000,
      });
      expect(sodiumOver.tone).toBe('exceeded_red');

      // Alert label wording
      expect(
        formatDailyIntakeAlertLabel({
          percentOfTarget: 153,
          status: 'partial_data',
          fallbackLabel: 'Tổng đã biết',
          coveredItemCount: 3,
          totalItemCount: 5,
          standardLabel: 'VDD',
        })
      ).toContain('Đạt mốc VDD (153%');
      expect(
        formatDailyIntakeAlertLabel({
          percentOfTarget: 250,
          status: 'meets_reference_logged',
          fallbackLabel: 'Đạt mốc VDD 2025',
          coveredItemCount: 5,
          totalItemCount: 5,
          standardLabel: 'VDD',
        })
      ).toContain('Vượt ngưỡng trên 200%');
    });

    it('renders yellow (<30%), green (30–200% & DHA+EPA 520%), and red (>200%) badges in MicronutrientsPage SSR', () => {
      const plan = computeNutritionPlan(ADULT_PROFILE);
      let diary = createDailyDiary('2026-12-23', ADULT_PROFILE, plan);
      // 100g Xoài chín (Ca 1% yellow, Vit C 30 mg) + 150g Ổi tươi (Vit C 342 mg -> total 372% red)
      // + 2 capsules S2 (DHA+EPA 520% green!, Omega-3 71% green)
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
      const oi = getFoodV2ById('oi-xanh') ?? FOOD_DATABASE_V2.find((f) => f.name.includes('Ổi'))!;
      diary = addMealItemToDiary(
        diary,
        'lunch',
        createMealItemFromFood({
          food: oi,
          weightG: 150,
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
          trackedMicronutrientIds: ['calcium', 'vitamin_c', 'vitamin_b9'],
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

      expect(html).toContain('data-testid="micro-status-badge-calcium" data-tone="low_yellow"');
      expect(html).toContain('data-testid="micro-status-badge-vitamin_c" data-tone="exceeded_red"');
      expect(html).toContain('data-testid="efa-status-badge-dha_epa" data-tone="optimal_green"');
      expect(html).toContain('data-testid="efa-status-badge-omega_3" data-tone="optimal_green"');
      expect(html).toContain('data-testid="efa-status-badge-omega_6" data-tone="neutral"');
    });
  });

  describe('4. ProfilePage section order & Weight log history chart', () => {
    it('places "Chế độ ăn & Dị ứng thực phẩm" between "Thông tin cá nhân & Chỉ số cơ thể" and "Mức độ vận động hằng ngày (5 cấp độ)"', () => {
      const plan = computeNutritionPlan(ADULT_PROFILE);
      const html = renderToStaticMarkup(
        React.createElement(ProfilePage, {
          profile: ADULT_PROFILE,
          plan,
          allFoods: FOOD_DATABASE_V2,
          preferences: DEFAULT_FOOD_PREFERENCES,
          onUpdate: () => {},
          onReset: () => {},
          onToggleDietaryPreference: () => {},
          onToggleExcludedFood: () => {},
        })
      );
      const idxBasic = html.indexOf('Thông tin cá nhân &amp; Chỉ số cơ thể');
      const idxDiet = html.indexOf('Chế độ ăn &amp; Dị ứng thực phẩm');
      const idxActivity = html.indexOf('Mức độ vận động hằng ngày (5 cấp độ)');
      expect(idxBasic).toBeGreaterThan(-1);
      expect(idxDiet).toBeGreaterThan(idxBasic);
      expect(idxActivity).toBeGreaterThan(idxDiet);
    });

    it('aggregates timestamped weight logs accurately across Day, Month, Year, and Custom views and replaces Macro Donut in HistoryPage', () => {
      expect(createWeightLogEntry({ date: '2026-12-23', time: '07:30', weightKg: 5 }).ok).toBe(
        false
      );
      const created = createWeightLogEntry({
        date: '2026-12-23',
        time: '07:30',
        weightKg: 64.4,
        note: 'Sáng sớm',
      });
      expect(created.ok).toBe(true);
      expect(created.entry?.weightKg).toBe(64.4);

      const rawEntries: WeightLogEntry[] = normalizeWeightLogs([
        { id: 'w1', date: '2025-11-10', time: '08:00', weightKg: 68.0, createdAt: '2025-11-10T01:00:00Z' },
        { id: 'w2', date: '2026-10-05', time: '07:45', weightKg: 66.2, createdAt: '2026-10-05T00:45:00Z' },
        { id: 'w3', date: '2026-12-20', time: '07:30', weightKg: 65.0, createdAt: '2026-12-20T00:30:00Z' },
        { id: 'w4', date: '2026-12-23', time: '07:30', weightKg: 64.4, createdAt: '2026-12-23T00:30:00Z' },
        { id: 'w5', date: '2026-12-23', time: '19:15', weightKg: 64.8, createdAt: '2026-12-23T12:15:00Z' },
      ]);

      // Day view: last 30 days -> 3 entries (w3, w4, w5), with time shown on multi-entry day 23/12
      const daySeries = buildWeightChartSeries({
        entries: rawEntries,
        mode: 'day',
        todayStr: '2026-12-23',
      });
      expect(daySeries.points).toHaveLength(3);
      expect(daySeries.points[0].label).toBe('20/12');
      expect(daySeries.points[1].label).toBe('23/12 07:30');
      expect(daySeries.points[2].label).toBe('23/12 19:15');
      expect(daySeries.stats.deltaKg).toBe(-0.2);

      // Month view: last 12 months (2026-01..2026-12) -> 10/2026 & 12/2026
      const monthSeries = buildWeightChartSeries({
        entries: rawEntries,
        mode: 'month',
        todayStr: '2026-12-23',
      });
      expect(monthSeries.points.map((p) => p.label)).toEqual(['10/2026', '12/2026']);
      expect(monthSeries.points[1].count).toBe(3);
      expect(monthSeries.points[1].weightKg).toBe(64.73);

      // Year view: 2025 & 2026
      const yearSeries = buildWeightChartSeries({
        entries: rawEntries,
        mode: 'year',
        todayStr: '2026-12-23',
      });
      expect(yearSeries.points.map((p) => p.label)).toEqual(['2025', '2026']);
      expect(yearSeries.points[0].weightKg).toBe(68);
      expect(yearSeries.points[1].count).toBe(4);

      // Custom view: exact range
      const customSeries = buildWeightChartSeries({
        entries: rawEntries,
        mode: 'custom',
        todayStr: '2026-12-23',
        customStart: '2026-10-01',
        customEnd: '2026-12-21',
      });
      expect(customSeries.points).toHaveLength(2);
      expect(customSeries.stats.firstKg).toBe(66.2);
      expect(customSeries.stats.latestKg).toBe(65);

      // HistoryPage SSR renders WeightProgressChartCard & omits Macro Donut
      const historyHtml = renderToStaticMarkup(
        React.createElement(HistoryPage, {
          todayStr: '2026-12-23',
          diaries: {},
          weightLogs: rawEntries,
          currentWeightKg: 64.8,
          targetWeightKg: 62,
          onExportJson: () => '{}',
          onExportCsv: () => '',
          onImportJson: () => ({ ok: true }),
          onClearAllDiaries: () => {},
        })
      );
      expect(historyHtml).toContain('data-testid="weight-progress-card"');
      expect(historyHtml).toContain('data-testid="weight-mode-day"');
      expect(historyHtml).toContain('data-testid="weight-mode-month"');
      expect(historyHtml).toContain('data-testid="weight-mode-year"');
      expect(historyHtml).toContain('data-testid="weight-mode-custom"');
      expect(historyHtml).not.toContain('Tỷ lệ phân bổ Macro trung bình');
    });
  });
});
