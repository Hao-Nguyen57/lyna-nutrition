import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { APP_VERSION_TAG } from '../config/appVersion';
import { BmiScaleBar } from '../components/dashboard/BmiScaleBar';
import { OverviewPdfPreviewModal } from '../components/dashboard/OverviewPdfPreviewModal';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import { getAgeBasedLynaDoseRule } from '../lib/lyna/lynaProductEngine';
import {
  VDD_3777_BMI_SD_CUTOFFS_BOYS,
  VDD_3777_BMI_SD_CUTOFFS_GIRLS,
  WHO_BMI_LMS_BOYS,
  WHO_BMI_LMS_GIRLS,
} from '../data/whoBmiForAgeReference';
import {
  calculateBmi,
  calculateBmiForAge,
  calculateBmiValue,
  calculateCompletedMonthsFromBirthDate,
  classifyAdultBmi,
  classifyPediatricBmi,
  formatZScoreDisplay,
  resolveAgeInMonths,
  resolveBmiReference,
} from '../lib/nutrition/bmi';
import { computeNutritionPlan } from '../lib/nutrition';
import { calculateMealDistribution } from '../lib/nutrition/mealDistribution';
import { calculateDailyPortions } from '../lib/nutrition/portion';
import { buildNutritionSummaryText } from '../services/exportService';
import { buildOverviewPdfModel, buildOverviewPrintHtml } from '../services/overviewPdfExport';
import { createDailyDiary, syncActiveTodayTargetSnapshot } from '../lib/diary/diaryEngine';
import { BiologicalSex, NutritionGoalId, UserProfile } from '../types/user';

const BASE_PROFILE: UserProfile = {
  id: 'pediatric-bmi-qa',
  name: 'Hồ sơ QA BMI',
  age: 12,
  ageExtraMonths: 0,
  birthDate: null,
  biologicalSex: 'male',
  heightCm: 150,
  weightKg: 40,
  targetWeightKg: 40,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4,
  goal: 'maintain',
  weightChangeRateKgPerWeek: null,
  specialCondition: 'none',
  macroOverride: null,
  mealEnergyPercentages: null,
  updatedAt: '2026-12-24T00:00:00Z',
};

describe('v0.5.3 P0 – Pediatric BMI-for-age (VDD QĐ 3777/QĐ-BYT & WHO 2006/2007)', () => {
  // =========================================================================
  // TEST 1 — Original bug reproduction: Boy 12y 0m (144 months), 150 cm, 40 kg
  // =========================================================================
  it('Test 1: Boy 12y 0m (144m), 150 cm, 40 kg -> BMI 17.8, Bình thường (BAZ), exact QĐ 3777 Mục 7.6.2 SD cutoffs, no adult 18.5/41.6–51.5 range, REE 1366 & VDD 2500 preserved', () => {
    const ref144 = resolveBmiReference(144, 'male')!;
    expect(ref144).not.toBeNull();
    // Mandatory verification table from Bộ Y tế QĐ 3777/QĐ-BYT Mục 7.6.2 (p. 52)
    expect(ref144.sdCutoffs).toEqual({
      sd3neg: 13.4,
      sd2neg: 14.5,
      sd1neg: 15.8,
      median: 17.5,
      sd1: 19.9,
      sd2: 23.6,
      sd3: 30.0,
    });
    expect(ref144.sourceCitation).toContain('3777/QĐ-BYT');
    expect(ref144.sourceCitation).toContain('Mục 7.6.2');
    expect(ref144.sourceCitation).toContain('WHO (2007)');

    const plan = computeNutritionPlan(BASE_PROFILE);
    expect(plan.bmi.value).toBe(17.8);
    expect(plan.bmi.isPediatric).toBe(true);
    expect(plan.bmi.evaluationMode).toBe('pediatric_5_to_19');
    expect(plan.bmi.pediatric?.status).toBe('evaluated');
    expect(plan.bmi.pediatric?.ageMonths).toBe(144);
    expect(plan.bmi.pediatric?.category).toBe('normal');
    expect(plan.bmi.pediatric?.categoryLabel).toBe('Bình thường');
    expect(plan.bmi.pediatric?.zScoreBandLabel).toBe('Từ trung vị đến +1 SD');
    expect(plan.bmi.pediatric?.zScore).toBeGreaterThan(0);
    expect(plan.bmi.pediatric?.zScore).toBeLessThan(1);
    // Must NEVER leak adult healthy weight ranges or adult underweight label
    expect(plan.bmi.healthyWeightRangeAsianKg).toBeNull();
    expect(plan.bmi.healthyWeightRangeGlobalKg).toBeNull();
    expect(plan.bmi.displaySummaryLabel).not.toContain('<18.5');
    expect(plan.bmi.displaySummaryLabel).not.toContain('Thiếu cân');

    // REE, VDD daily target energy, macros remain intact
    expect(plan.ree.kcal).toBe(1366);
    expect(plan.ree.referenceId).toBe('fao-who-unu-schofield-2004');
    expect(plan.tdee.kcal).toBe(2500);
    expect(plan.energy.targetKcal).toBe(2500);

    // BmiScaleBar renders Z-score bar with no adult 18.5 / 41.6–51.5 text
    const barHtml = renderToStaticMarkup(React.createElement(BmiScaleBar, { bmi: plan.bmi }));
    expect(barHtml).toContain('BMI theo tuổi và giới tính');
    expect(barHtml).toContain('144 tháng');
    expect(barHtml).toContain('Bình thường');
    expect(barHtml).toContain('3777/QĐ-BYT');
    expect(barHtml).not.toContain('41.6–51.5');
    expect(barHtml).not.toContain('Thiếu cân (<18.5)');
    expect(barHtml).not.toContain('Chuẩn châu Á');
  });

  // =========================================================================
  // TEST 2 — Age group boundary transitions (M & F) from 3y to 60y + independence from REE/Lyna
  // =========================================================================
  it('Test 2: handles every age transition (3y, 4y11m, 5y0m, 5y1m, 7y, 9y11m, 10y, 12y, 15y, 16y, 17y11m, 18y, 18y11m, 19y, 25y, 60y) for both sexes with zero gaps or overlaps', () => {
    const cases: Array<{
      age: number;
      extraMonths: number | null;
      expectedMode: string;
      expectedDatasetOrSource: string;
      weightKg: number;
      heightCm: number;
    }> = [
      { age: 3, extraMonths: 0, expectedMode: 'pediatric_under5', expectedDatasetOrSource: 'WHO Child Growth Standards (2006)', weightKg: 14.5, heightCm: 96 },
      { age: 4, extraMonths: 11, expectedMode: 'pediatric_under5', expectedDatasetOrSource: 'WHO Child Growth Standards (2006)', weightKg: 18, heightCm: 109 },
      { age: 5, extraMonths: 0, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: '3777/QĐ-BYT', weightKg: 18.5, heightCm: 110 },
      { age: 5, extraMonths: 1, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: '3777/QĐ-BYT', weightKg: 18.8, heightCm: 110.5 },
      { age: 7, extraMonths: 0, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: '3777/QĐ-BYT', weightKg: 23, heightCm: 122 },
      { age: 9, extraMonths: 11, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: '3777/QĐ-BYT', weightKg: 31, heightCm: 138 },
      { age: 10, extraMonths: 0, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: '3777/QĐ-BYT', weightKg: 32, heightCm: 139 },
      { age: 12, extraMonths: 0, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: '3777/QĐ-BYT', weightKg: 40, heightCm: 150 },
      { age: 15, extraMonths: 0, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: '3777/QĐ-BYT', weightKg: 54, heightCm: 165 },
      { age: 16, extraMonths: 0, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: 'WHO Growth Reference (2007)', weightKg: 56, heightCm: 168 },
      { age: 17, extraMonths: 11, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: 'WHO Growth Reference (2007)', weightKg: 60, heightCm: 170 },
      { age: 18, extraMonths: 0, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: 'WHO Growth Reference (2007)', weightKg: 62, heightCm: 170 },
      { age: 18, extraMonths: 11, expectedMode: 'pediatric_5_to_19', expectedDatasetOrSource: 'WHO Growth Reference (2007)', weightKg: 62, heightCm: 170 },
      { age: 19, extraMonths: null, expectedMode: 'adult', expectedDatasetOrSource: 'WHO Expert Consultation (2004', weightKg: 65, heightCm: 170 },
      { age: 25, extraMonths: null, expectedMode: 'adult', expectedDatasetOrSource: 'WHO Expert Consultation (2004', weightKg: 65, heightCm: 170 },
      { age: 60, extraMonths: null, expectedMode: 'adult', expectedDatasetOrSource: 'WHO Expert Consultation (2004', weightKg: 65, heightCm: 170 },
    ];

    for (const sex of ['male', 'female'] as BiologicalSex[]) {
      for (const tc of cases) {
        const res = calculateBmi(tc.weightKg, tc.heightCm, {
          age: tc.age,
          ageExtraMonths: tc.extraMonths,
          biologicalSex: sex,
        });
        expect(res.evaluationMode, `${sex} ${tc.age}y${tc.extraMonths}m`).toBe(tc.expectedMode);
        expect(res.sourceCitation).toContain(tc.expectedDatasetOrSource);
        if (tc.age < 19) {
          expect(res.isPediatric).toBe(true);
          expect(res.pediatric?.status).toBe('evaluated');
          expect(res.pediatric?.sex).toBe(sex);
          expect(res.healthyWeightRangeAsianKg).toBeNull();
        } else {
          expect(res.isPediatric).toBe(false);
          expect(res.healthyWeightRangeAsianKg).not.toBeNull();
        }
      }
    }

    // Age 18: BMI uses WHO 2007 BAZ, while REE STILL uses Mifflin–St Jeor (1990) and Omega-3 S2/S3 STILL defaults to 2 capsules/day!
    const profile18: UserProfile = {
      ...BASE_PROFILE,
      age: 18,
      ageExtraMonths: 0,
      heightCm: 170,
      weightKg: 65,
      targetWeightKg: 65,
    };
    const plan18 = computeNutritionPlan(profile18);
    expect(plan18.bmi.isPediatric).toBe(true);
    expect(plan18.bmi.evaluationMode).toBe('pediatric_5_to_19');
    expect(plan18.ree.referenceId).toBe('mifflin-st-jeor-1990');
    const s2Rule18 = getAgeBasedLynaDoseRule(LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'], 18);
    expect(s2Rule18.perDoseServings).toBe(2);
    expect(s2Rule18.maxDailyServings).toBe(2);
  });

  // =========================================================================
  // TEST 3 — Exact SD threshold boundaries (-3, -2, -1, 0, +1, +2, +3 SD) for <5y vs 5–19y & unrounded classification
  // =========================================================================
  it('Test 3: classifies exact, just-below, and just-above Z-score thresholds separately for <5y (WHO 2006) vs 5–19y (WHO 2007) without premature rounding', () => {
    // 5–19 years (144 months): -3, -2, +1, +2 boundaries
    expect(classifyPediatricBmi(-3.01, 144).category).toBe('severe_thinness');
    expect(classifyPediatricBmi(-3.0, 144).category).toBe('thinness'); // exact line -> less severe
    expect(classifyPediatricBmi(-2.01, 144).category).toBe('thinness');
    expect(classifyPediatricBmi(-2.0, 144).category).toBe('normal');
    expect(classifyPediatricBmi(-1.0, 144).category).toBe('normal');
    expect(classifyPediatricBmi(0.0, 144).category).toBe('normal');
    expect(classifyPediatricBmi(1.0, 144).category).toBe('normal');
    expect(classifyPediatricBmi(1.01, 144).category).toBe('overweight');
    expect(classifyPediatricBmi(2.0, 144).category).toBe('overweight');
    expect(classifyPediatricBmi(2.01, 144).category).toBe('obese');
    expect(classifyPediatricBmi(3.2, 144).category).toBe('obese');

    // Under 5 years (48 months): separate WHO 2006 cutoffs (+1..+2 = risk_of_overweight, +2..+3 = overweight, >+3 = obese!)
    expect(classifyPediatricBmi(-3.01, 48).category).toBe('severe_thinness');
    expect(classifyPediatricBmi(-3.0, 48).category).toBe('thinness');
    expect(classifyPediatricBmi(-2.01, 48).category).toBe('thinness');
    expect(classifyPediatricBmi(-2.0, 48).category).toBe('normal');
    expect(classifyPediatricBmi(1.0, 48).category).toBe('normal');
    expect(classifyPediatricBmi(1.01, 48).category).toBe('risk_of_overweight');
    expect(classifyPediatricBmi(2.0, 48).category).toBe('risk_of_overweight');
    expect(classifyPediatricBmi(2.01, 48).category).toBe('overweight');
    expect(classifyPediatricBmi(3.0, 48).category).toBe('overweight');
    expect(classifyPediatricBmi(3.01, 48).category).toBe('obese');

    // Unrounded BMI check on adult boundary: 18.46 rounds to 18.5 for display, MUST classify as underweight (< 18.5)!
    const adultUnrounded = classifyAdultBmi(18.46, 1.7);
    expect(adultUnrounded.value).toBe(18.5);
    expect(adultUnrounded.globalCategory).toBe('underweight');
    expect(adultUnrounded.asianCategory).toBe('underweight');

    // Unrounded pediatric check: Boy 144m exact +1 SD BMI is 19.946 (displays 19.9); 19.96 (rounds to 20.0) > +1 SD -> overweight, 19.94 <= +1 SD -> normal
    const below1Sd = calculateBmiForAge(19.94, 144, 'male')!;
    const above1Sd = calculateBmiForAge(19.96, 144, 'male')!;
    expect(classifyPediatricBmi(below1Sd.zScore, 144).category).toBe('normal');
    expect(classifyPediatricBmi(above1Sd.zScore, 144).category).toBe('overweight');
  });

  // =========================================================================
  // TEST 4 — Continuous profile mutations (sex, months, height, weight, 25y <-> 12y)
  // =========================================================================
  it('Test 4: updates BMI & reference tables immediately across sex, month, height, weight, and adult<->child switches without stale state', () => {
    const boy144 = calculateBmi(40, 150, { age: 12, ageExtraMonths: 0, biologicalSex: 'male' });
    const girl144 = calculateBmi(40, 150, { age: 12, ageExtraMonths: 0, biologicalSex: 'female' });
    // Girls 144m median is 18.0 vs Boys 17.5 -> Z-score differs immediately
    expect(boy144.pediatric?.zScore).toBeGreaterThan(0);
    expect(girl144.pediatric?.zScore).toBeLessThan(0);
    expect(girl144.sourceCitation).toContain('Mục 7.6.1');
    expect(boy144.sourceCitation).toContain('Mục 7.6.2');

    // Changing months 12y0m (144m) -> 12y6m (150m) updates Z-score
    const boy150 = calculateBmi(40, 150, { age: 12, ageExtraMonths: 6, biologicalSex: 'male' });
    expect(boy150.pediatric?.ageMonths).toBe(150);
    expect(boy150.pediatric?.zScore).not.toBe(boy144.pediatric?.zScore);

    // Switching to adult 25y clears pediatric Z-score & enables adult thresholds
    const adult25 = calculateBmi(65, 170, { age: 25, ageExtraMonths: null, biologicalSex: 'male' });
    expect(adult25.isPediatric).toBe(false);
    expect(adult25.pediatric).toBeUndefined();
    expect(adult25.healthyWeightRangeAsianKg).not.toBeNull();

    // Switching back to 12y 0m restores pediatric BAZ & clears adult thresholds
    const back12 = calculateBmi(40, 150, { age: 12, ageExtraMonths: 0, biologicalSex: 'male' });
    expect(back12.isPediatric).toBe(true);
    expect(back12.healthyWeightRangeAsianKg).toBeNull();
    expect(back12.pediatric?.category).toBe('normal');
  });

  // =========================================================================
  // TEST 5 — Goal safety warnings for child (no adult <18.5 warning, consistent applied goal)
  // =========================================================================
  it('Test 5: blocks adult <18.5 / >=27.5 warnings on 12y child across maintain/lose/gain goals, preserves VDD 2500 kcal maintenance, and keeps UI/Copy/PDF applied goal consistent', () => {
    for (const goal of ['maintain', 'lose_weight', 'lose_fat', 'gain_weight', 'gain_muscle'] as NutritionGoalId[]) {
      const childProfile: UserProfile = { ...BASE_PROFILE, goal };
      const plan = computeNutritionPlan(childProfile);

      // NEVER emits adult "<18.5" underweight warning!
      const allWarnings = plan.safety.warnings.join(' ');
      expect(allWarnings).not.toContain('<18.5');
      expect(allWarnings).not.toContain('thiếu cân');
      expect(allWarnings).not.toContain('>=27.5');

      // Always protects growth with VDD 2025 Bảng 5 maintenance (2.500 kcal)
      expect(plan.energy.effectiveGoal).toBe('maintain');
      expect(plan.energy.targetKcal).toBe(2500);

      // Copy Summary & Overview PDF both show "Duy trì cân nặng" (NEVER "Giảm cân"!)
      const portions = calculateDailyPortions({
        macros: plan.macros,
        targetKcal: plan.energy.targetKcal,
        waterRecommendedMl: plan.limits.waterRecommendedMl,
      });
      const meals = calculateMealDistribution({
        mealsPerDay: 4,
        macros: plan.macros,
        dailyTargetKcal: plan.energy.targetKcal,
        dailyPortions: portions,
      });
      const summary = buildNutritionSummaryText(childProfile, plan, portions, meals);
      expect(summary).toContain('Mục tiêu áp dụng: Duy trì cân nặng');

      const pdfModel = buildOverviewPdfModel({ profile: childProfile, plan });
      expect(pdfModel.profileBlock.goalText).toContain('Duy trì cân nặng');
      expect(pdfModel.energyAndBmiBlock.targetEnergyCard.badgeText).toBe('Duy trì cân nặng');
    }

    // Adult >= 19y with BMI < 18.5 STILL triggers adult underweight protection
    const thinAdult: UserProfile = {
      ...BASE_PROFILE,
      age: 25,
      ageExtraMonths: null,
      heightCm: 175,
      weightKg: 52, // BMI ~17.0
      goal: 'lose_weight',
    };
    const thinAdultPlan = computeNutritionPlan(thinAdult);
    expect(thinAdultPlan.safety.warnings.join(' ')).toContain('<18.5');
    expect(thinAdultPlan.energy.effectiveGoal).toBe('maintain');
  });

  // =========================================================================
  // TEST 6 — Copy Summary, Overview PDF Preview, and Print HTML match for child & adult
  // =========================================================================
  it('Test 6: keeps BMI classification, Z-score bar, source, REE, VDD energy, and v0.5.3 identical across Copy Summary, Overview PDF Preview, and Print HTML', () => {
    const plan12 = computeNutritionPlan(BASE_PROFILE);
    const pdfModel = buildOverviewPdfModel({ profile: BASE_PROFILE, plan: plan12 });
    const printHtml = buildOverviewPrintHtml(pdfModel);
    const previewHtml = renderToStaticMarkup(
      React.createElement(OverviewPdfPreviewModal, {
        profile: BASE_PROFILE,
        plan: plan12,
        onClose: () => {},
      })
    );

    for (const html of [printHtml, previewHtml]) {
      expect(html).toContain(`LYNA NUTRITION ${APP_VERSION_TAG}`);
      expect(html).toContain('17.8');
      expect(html).toContain('Bình thường');
      expect(html).toContain('144 tháng');
      expect(html).toContain('3777/QĐ-BYT');
      expect(html).toContain('1.366');
      expect(html).toContain('Schofield / FAO/WHO/UNU (2004)');
      expect(html).toContain('2.500');
      expect(html).not.toContain('41.6–51.5');
      expect(html).not.toContain('Thiếu cân (&lt;18.5)');
      expect(html).not.toContain('Ngưỡng châu Á (WHO 2004)');
    }

    const portions = calculateDailyPortions({
      macros: plan12.macros,
      targetKcal: plan12.energy.targetKcal,
      waterRecommendedMl: plan12.limits.waterRecommendedMl,
    });
    const meals = calculateMealDistribution({
      mealsPerDay: 4,
      macros: plan12.macros,
      dailyTargetKcal: plan12.energy.targetKcal,
      dailyPortions: portions,
    });
    const copyText = buildNutritionSummaryText(BASE_PROFILE, plan12, portions, meals);
    expect(copyText.split('\n')[0]).toBe(`=== LYNA NUTRITION ${APP_VERSION_TAG} ===`);
    expect(copyText).toContain('17.8 kg/m² — Bình thường');
    expect(copyText).toContain('144 tháng');
    expect(copyText).toContain('3777/QĐ-BYT');
    expect(copyText).not.toContain('<18.5');
  });

  // =========================================================================
  // TEST 7 — Legacy profiles, missing months, invalid inputs, DOB calculation, frozen diary history
  // =========================================================================
  it('Test 7: handles legacy profiles without months safely (insufficient_data, never defaults 12y -> 144m or adult BMI), computes DOB months, rejects invalid months, and preserves historical diary snapshots', () => {
    // Legacy profile: age 12 without ageExtraMonths or birthDate -> NEVER assumes 144 months or adult BMI!
    const legacyChild: UserProfile = {
      ...BASE_PROFILE,
      ageExtraMonths: undefined,
      birthDate: undefined,
    };
    expect(resolveAgeInMonths({ age: 12 })).toBeNull();
    const legacyPlan = computeNutritionPlan(legacyChild);
    expect(legacyPlan.bmi.value).toBe(17.8);
    expect(legacyPlan.bmi.isPediatric).toBe(true);
    expect(legacyPlan.bmi.evaluationMode).toBe('pediatric_missing_months');
    expect(legacyPlan.bmi.pediatric?.status).toBe('insufficient_data');
    expect(legacyPlan.bmi.pediatric?.missingDataMessage).toContain('17,8 kg/m²');
    expect(legacyPlan.bmi.pediatric?.missingDataMessage).toContain('tháng tuổi');
    expect(legacyPlan.bmi.healthyWeightRangeAsianKg).toBeNull();
    expect(Number.isNaN(legacyPlan.bmi.value)).toBe(false);

    // Invalid extra months (e.g. 15 or -1) flagged by safetyRules and never crashes
    const invalidMonthsProfile: UserProfile = { ...BASE_PROFILE, ageExtraMonths: 15 };
    const invalidPlan = computeNutritionPlan(invalidMonthsProfile);
    expect(invalidPlan.safety.isValidInput).toBe(false);
    expect(invalidPlan.safety.errors.join(' ')).toContain('0 đến 11');
    expect(invalidPlan.bmi.evaluationMode).toBe('pediatric_missing_months');

    // Valid DOB computes exact completed months; invalid calendar date rejected
    const refDate = new Date(2026, 11, 24); // 2026-12-24
    expect(calculateCompletedMonthsFromBirthDate('2014-12-24', refDate)).toBe(144);
    expect(calculateCompletedMonthsFromBirthDate('2014-06-24', refDate)).toBe(150);
    expect(calculateCompletedMonthsFromBirthDate('2020-02-31', refDate)).toBeNull();
    expect(calculateCompletedMonthsFromBirthDate('2030-01-01', refDate)).toBeNull();

    // calculateBmiValue rejects <= 0 or NaN
    expect(() => calculateBmiValue(0, 150)).toThrow();
    expect(() => calculateBmiValue(Number.NaN, 150)).toThrow();

    // Historical diary day (past date) keeps its frozen BMI snapshot when profile age later changes
    const plan12 = computeNutritionPlan(BASE_PROFILE);
    const pastDiary = createDailyDiary('2026-12-20', BASE_PROFILE, plan12, 'Asia/Ho_Chi_Minh');
    expect(pastDiary.nutritionTargetSnapshot.bmiEvaluationMode).toBe('pediatric_5_to_19');
    expect(pastDiary.nutritionTargetSnapshot.bmiAgeMonths).toBe(144);

    const adult25Profile: UserProfile = {
      ...BASE_PROFILE,
      age: 25,
      ageExtraMonths: null,
      weightKg: 65,
      heightCm: 170,
    };
    const plan25 = computeNutritionPlan(adult25Profile);
    const syncedPast = syncActiveTodayTargetSnapshot(pastDiary, plan25, '2026-12-24');
    // Past day is NEVER silently re-classified using current adult age!
    expect(syncedPast.nutritionTargetSnapshot.bmiEvaluationMode).toBe('pediatric_5_to_19');
    expect(syncedPast.nutritionTargetSnapshot.bmiAgeMonths).toBe(144);
  });

  // =========================================================================
  // QA FIX 1 — 1,834/1,834 VDD QĐ 3777/QĐ-BYT display SD cutoffs (including all 10 discrepant cases)
  // =========================================================================
  it('QA Fix 1: matches all 10 discrepant VDD QĐ 3777/QĐ-BYT cutoffs and all 1,834 values across 61–191 months without altering LMS or <5y/16–19y tables', () => {
    // 1. Explicit independent verification of all 10 QA discrepant cases from QĐ 3777/QĐ-BYT Phụ lục 6 (Mục 7.6.1 & 7.6.2)
    const qa10Cases: Array<{
      sex: BiologicalSex;
      month: number;
      key: 'sd3neg' | 'sd2neg' | 'sd1neg' | 'median' | 'sd1' | 'sd2' | 'sd3';
      expectedVdd: number;
    }> = [
      { sex: 'male', month: 66, key: 'sd2', expectedVdd: 18.4 },
      { sex: 'female', month: 68, key: 'sd1', expectedVdd: 17.0 },
      { sex: 'male', month: 84, key: 'sd3neg', expectedVdd: 12.3 },
      { sex: 'female', month: 86, key: 'sd1neg', expectedVdd: 14.0 },
      { sex: 'male', month: 130, key: 'median', expectedVdd: 16.9 },
      { sex: 'male', month: 167, key: 'sd1neg', expectedVdd: 17.0 },
      { sex: 'female', month: 172, key: 'sd2', expectedVdd: 27.7 },
      { sex: 'female', month: 183, key: 'median', expectedVdd: 20.4 },
      { sex: 'female', month: 184, key: 'sd3neg', expectedVdd: 14.5 },
      { sex: 'male', month: 187, key: 'sd3neg', expectedVdd: 15.0 },
    ];

    for (const tc of qa10Cases) {
      const ref = resolveBmiReference(tc.month, tc.sex)!;
      expect(ref, `${tc.sex} ${tc.month}m`).not.toBeNull();
      expect(ref.sdCutoffs[tc.key], `${tc.sex} ${tc.month}m ${tc.key}`).toBe(tc.expectedVdd);
    }

    // 2. Verify Boy 66m raw LMS cutoff remains exact (~18.349663) while display cutoff is 18.4
    const refBoy66 = resolveBmiReference(66, 'male')!;
    expect(refBoy66.rawSdCutoffs.sd2).toBeCloseTo(18.349663, 5);
    expect(refBoy66.sdCutoffs.sd2).toBe(18.4);

    // 3. Full independent sweep of all 1,834 values (61..191 months × 2 sexes × 7 SDs)
    const zList = [-3, -2, -1, 0, 1, 2, 3] as const;
    const keys = ['sd3neg', 'sd2neg', 'sd1neg', 'median', 'sd1', 'sd2', 'sd3'] as const;
    let totalChecked = 0;
    let totalMatched = 0;

    for (const sex of ['male', 'female'] as BiologicalSex[]) {
      const lmsTable = sex === 'male' ? WHO_BMI_LMS_BOYS : WHO_BMI_LMS_GIRLS;
      const vddTable =
        sex === 'male' ? VDD_3777_BMI_SD_CUTOFFS_BOYS : VDD_3777_BMI_SD_CUTOFFS_GIRLS;

      for (let m = 61; m <= 191; m++) {
        const ref = resolveBmiReference(m, sex)!;
        const [L, M, S] = lmsTable[m];
        const vddRow = vddTable[m];
        expect(vddRow).toBeDefined();

        for (let i = 0; i < 7; i++) {
          totalChecked += 1;
          const exactFromLms = M * Math.pow(1 + L * S * zList[i], 1 / L);
          // Independent WHO 2007 3-decimal published SD rounded to 1 decimal (verified 1,834/1,834 against QĐ 3777)
          const independentExpected =
            Math.round((Math.round(exactFromLms * 1000) / 1000) * 10) / 10;
          expect(ref.sdCutoffs[keys[i]]).toBe(vddRow[i]);
          if (ref.sdCutoffs[keys[i]] === independentExpected) {
            totalMatched += 1;
          }
        }
      }
    }
    expect(totalChecked).toBe(1834);
    expect(totalMatched).toBe(1834);

    // 4. Verify < 5 years (WHO 2006, 24–60m) is NOT broken by 3-decimal pre-rounding
    expect(resolveBmiReference(40, 'male')!.sdCutoffs.sd2).toBe(18.2);
    expect(resolveBmiReference(52, 'female')!.sdCutoffs.median).toBe(15.2);
    expect(resolveBmiReference(59, 'female')!.sdCutoffs.sd3neg).toBe(11.6);

    // 5. Verify Girl 68m (5y 8m, 110 cm, 20.5 kg) renders +1 SD = 17,0 on Overview bar & PDF
    const girl68Profile: UserProfile = {
      ...BASE_PROFILE,
      name: 'Bé Nữ 68 tháng',
      biologicalSex: 'female',
      age: 5,
      ageExtraMonths: 8,
      heightCm: 110,
      weightKg: 20.5,
      targetWeightKg: 20.5,
    };
    const girl68Plan = computeNutritionPlan(girl68Profile);
    expect(girl68Plan.bmi.pediatric?.sdCutoffs?.sd1).toBe(17.0);
    const girl68BarHtml = renderToStaticMarkup(
      React.createElement(BmiScaleBar, { bmi: girl68Plan.bmi })
    );
    const girl68PdfHtml = buildOverviewPrintHtml(
      buildOverviewPdfModel({ profile: girl68Profile, plan: girl68Plan })
    );
    expect(girl68BarHtml).toContain('17,0');
    expect(girl68PdfHtml).toContain('17,0');
    expect(girl68PdfHtml).toContain('Mục 7.6.1');
  });

  // =========================================================================
  // QA FIX 2 — Smart Z-score formatting prevents rounding contradictions near thresholds
  // =========================================================================
  it('QA Fix 2: formats Z-scores smartly at all 7 thresholds (-3..+3 SD) without rounding contradictions or fake −0,00 SD', () => {
    // Exact examples from QA specification
    expect(formatZScoreDisplay(0.120734, { ageMonths: 144 })).toBe('+0,12 SD');
    expect(formatZScoreDisplay(1.0042, { ageMonths: 144 })).toBe('+1,004 SD');
    expect(formatZScoreDisplay(2.004733, { ageMonths: 66 })).toBe('+2,005 SD');
    expect(formatZScoreDisplay(2.000001, { ageMonths: 66 })).toBe('> +2 SD');
    expect(formatZScoreDisplay(2.0, { ageMonths: 66 })).toBe('+2,00 SD');
    expect(formatZScoreDisplay(-2.0032, { ageMonths: 144 })).toBe('−2,003 SD');
    expect(formatZScoreDisplay(-3.000001, { ageMonths: 144 })).toBe('< −3 SD');

    // Exact, just-below, and just-above every threshold (-3, -2, -1, 0, +1, +2, +3)
    expect(formatZScoreDisplay(-3.0, { ageMonths: 144 })).toBe('−3,00 SD');
    expect(formatZScoreDisplay(-2.999999, { ageMonths: 144 })).toBe('> −3 SD');
    expect(formatZScoreDisplay(-2.996, { ageMonths: 144 })).toBe('−2,996 SD');
    expect(formatZScoreDisplay(-2.0, { ageMonths: 144 })).toBe('−2,00 SD');
    expect(formatZScoreDisplay(-1.999999, { ageMonths: 144 })).toBe('> −2 SD');
    expect(formatZScoreDisplay(-1.0004, { ageMonths: 144 })).toBe('−1,0004 SD');
    expect(formatZScoreDisplay(-1.0, { ageMonths: 144 })).toBe('−1,00 SD');
    expect(formatZScoreDisplay(0, { ageMonths: 144 })).toBe('0,00 SD');
    expect(formatZScoreDisplay(-0, { ageMonths: 144 })).toBe('0,00 SD');
    expect(formatZScoreDisplay(-1e-12, { ageMonths: 144 })).toBe('0,00 SD');
    expect(formatZScoreDisplay(-0.000001, { ageMonths: 144 })).toBe('< 0 SD');
    expect(formatZScoreDisplay(0.000001, { ageMonths: 144 })).toBe('> 0 SD');
    expect(formatZScoreDisplay(-0.004, { ageMonths: 144 })).toBe('−0,004 SD');
    expect(formatZScoreDisplay(1.0, { ageMonths: 144 })).toBe('+1,00 SD');
    expect(formatZScoreDisplay(1.996, { ageMonths: 144 })).toBe('+1,996 SD');
    expect(formatZScoreDisplay(1.999999, { ageMonths: 144 })).toBe('< +2 SD');
    // Under-5 separate +3 SD boundary (overweight <= +3 SD vs obese > +3 SD)
    expect(formatZScoreDisplay(3.0, { ageMonths: 48 })).toBe('+3,00 SD');
    expect(formatZScoreDisplay(3.004, { ageMonths: 48 })).toBe('+3,004 SD');
    expect(formatZScoreDisplay(3.000001, { ageMonths: 48 })).toBe('> +3 SD');
    expect(formatZScoreDisplay(2.999999, { ageMonths: 48 })).toBe('< +3 SD');

    // Never produces fake negative zero "−0,00 SD"
    for (const z of [-0, -1e-12, -0.0000001, -0.001, -0.0049]) {
      expect(formatZScoreDisplay(z, { ageMonths: 144 })).not.toBe('−0,00 SD');
    }

    // Exact QA repro profile: Boy 5y 6m (66m), 102 cm, 19.1 kg -> BMI 18.4, Z = +2.004733 -> "+2,005 SD", Béo phì (> +2 SD)
    const boy66Profile: UserProfile = {
      ...BASE_PROFILE,
      name: 'Bé Nam 66 tháng QA',
      biologicalSex: 'male',
      age: 5,
      ageExtraMonths: 6,
      heightCm: 102,
      weightKg: 19.1,
      targetWeightKg: 19.1,
    };
    const boy66Plan = computeNutritionPlan(boy66Profile);
    expect(boy66Plan.bmi.value).toBe(18.4);
    expect(boy66Plan.bmi.pediatric?.zScore).toBeCloseTo(2.004733, 5);
    expect(boy66Plan.bmi.pediatric?.zScoreDisplay).toBe('+2,005 SD');
    expect(boy66Plan.bmi.pediatric?.category).toBe('obese');
    expect(boy66Plan.bmi.pediatric?.categoryLabel).toBe('Béo phì');
    expect(boy66Plan.bmi.pediatric?.zScoreBandLabel).toBe('Từ trên +2 SD đến +3 SD');
    expect(boy66Plan.bmi.pediatric?.sdCutoffs?.sd2).toBe(18.4);

    // Consistency across BmiScaleBar, Copy Summary, PDF Preview, and Print HTML
    const barHtml = renderToStaticMarkup(React.createElement(BmiScaleBar, { bmi: boy66Plan.bmi }));
    const pdfModel = buildOverviewPdfModel({ profile: boy66Profile, plan: boy66Plan });
    const printHtml = buildOverviewPrintHtml(pdfModel);
    const previewHtml = renderToStaticMarkup(
      React.createElement(OverviewPdfPreviewModal, {
        profile: boy66Profile,
        plan: boy66Plan,
        onClose: () => {},
      })
    );
    const portions = calculateDailyPortions({
      macros: boy66Plan.macros,
      targetKcal: boy66Plan.energy.targetKcal,
      waterRecommendedMl: boy66Plan.limits.waterRecommendedMl,
    });
    const meals = calculateMealDistribution({
      mealsPerDay: 4,
      macros: boy66Plan.macros,
      dailyTargetKcal: boy66Plan.energy.targetKcal,
      dailyPortions: portions,
    });
    const copyText = buildNutritionSummaryText(boy66Profile, boy66Plan, portions, meals);

    for (const output of [barHtml, printHtml, previewHtml, copyText]) {
      expect(output).toContain('+2,005 SD');
      expect(output).toContain('Béo phì');
      expect(output).not.toContain('+2,00 SD');
    }

    // Standard baseline Boy 12y 0m (144m), 150 cm, 40 kg STILL shows +0,12 SD & Bình thường + exact macros 81/393/67
    const plan12 = computeNutritionPlan(BASE_PROFILE);
    expect(plan12.bmi.pediatric?.zScoreDisplay).toBe('+0,12 SD');
    expect(plan12.bmi.pediatric?.categoryLabel).toBe('Bình thường');
    expect(plan12.macros.proteinGrams).toBe(81);
    expect(plan12.macros.carbGrams).toBe(393);
    expect(plan12.macros.lipidGrams).toBe(67);
  });

  // =========================================================================
  // QA FIX 3 — Exact structured source attribution across 59, 60, 61, 191, 192, 227, 228 months
  // =========================================================================
  it('QA Fix 3: separates assessmentGuideline, referenceTable, and calculationDataset accurately at months 59, 60, 61, 191, 192, 227, and 228 for both sexes', () => {
    for (const sex of ['male', 'female'] as BiologicalSex[]) {
      const expectedSection = sex === 'male' ? 'Mục 7.6.2' : 'Mục 7.6.1';
      const oppositeSection = sex === 'male' ? 'Mục 7.6.1' : 'Mục 7.6.2';

      // Month 59 (< 5y): WHO 2006
      const r59 = resolveBmiReference(59, sex)!;
      expect(r59.dataset).toBe('who_2006');
      expect(r59.referenceSource.referenceTable).toContain('WHO Child Growth Standards (2006)');
      expect(r59.referenceSource.calculationDataset).toContain('WHO Child Growth Standards (2006)');
      expect(r59.sourceCitation).not.toContain('7.6.1');
      expect(r59.sourceCitation).not.toContain('7.6.2');
      expect(r59.sourceCitation).not.toContain('VDD 2025');

      // Month 60 (exact 5y 0m): WHO 2006 LMS & table; QĐ 3777 Bảng 8–9 guideline ONLY — NEVER cites Mục 7.6.1 or 7.6.2!
      const r60 = resolveBmiReference(60, sex)!;
      const r61 = resolveBmiReference(61, sex)!;
      expect(r60.dataset).toBe('who_2006');
      expect(r60.referenceSource.assessmentGuideline).toContain('3777/QĐ-BYT');
      expect(r60.referenceSource.assessmentGuideline).toContain('Bảng 8');
      expect(r60.referenceSource.referenceTable).toContain('WHO Child Growth Standards (2006)');
      expect(r60.referenceSource.calculationDataset).toContain('WHO Child Growth Standards (2006)');
      expect(r60.referenceSource.referenceTable).not.toContain('7.6.1');
      expect(r60.referenceSource.referenceTable).not.toContain('7.6.2');
      expect(r60.sourceCitation).not.toContain('7.6.1');
      expect(r60.sourceCitation).not.toContain('7.6.2');
      // Must NOT copy month 61 LMS into month 60
      expect(r60.lms).not.toEqual(r61.lms);

      // Month 61 (5y 1m): WHO 2007 LMS + QĐ 3777 Phụ lục 6 Mục 7.6.2 (male) / 7.6.1 (female)
      expect(r61.dataset).toBe('who_2007');
      expect(r61.referenceSource.referenceTable).toContain(expectedSection);
      expect(r61.referenceSource.referenceTable).not.toContain(oppositeSection);
      expect(r61.referenceSource.calculationDataset).toContain('WHO Growth Reference (2007)');

      // Month 191 (15y 11m): still QĐ 3777 Phụ lục 6
      const r191 = resolveBmiReference(191, sex)!;
      expect(r191.dataset).toBe('who_2007');
      expect(r191.referenceSource.referenceTable).toContain(expectedSection);
      expect(r191.referenceSource.referenceTable).toContain('61–191 tháng');

      // Month 192 (16y 0m): transitions out of QĐ 3777 Phụ lục 6 -> VDD community guidance + WHO 2007
      const r192 = resolveBmiReference(192, sex)!;
      expect(r192.dataset).toBe('who_2007');
      expect(r192.referenceSource.assessmentGuideline).toContain('Viện Dinh dưỡng Quốc gia VN');
      expect(r192.referenceSource.referenceTable).toContain('WHO Growth Reference (2007)');
      expect(r192.referenceSource.referenceTable).not.toContain('7.6.1');
      expect(r192.referenceSource.referenceTable).not.toContain('7.6.2');

      // Month 227 (18y 11m): still pediatric WHO 2007
      const r227 = resolveBmiReference(227, sex)!;
      expect(r227).not.toBeNull();
      expect(r227.dataset).toBe('who_2007');

      // Month 228 (19y 0m): out of pediatric table -> routes to adult BMI
      expect(resolveBmiReference(228, sex)).toBeNull();
      const bmi19 = calculateBmi(65, 170, { age: 19, ageExtraMonths: 0, biologicalSex: sex });
      expect(bmi19.evaluationMode).toBe('adult');
      expect(bmi19.isPediatric).toBe(false);
    }

    // Repro profile: Boy 5y 0m (60m), 110 cm, 18 kg -> consistent across UI, Copy, PDF Preview, Print HTML
    const boy60Profile: UserProfile = {
      ...BASE_PROFILE,
      name: 'Bé Nam 60 tháng QA',
      biologicalSex: 'male',
      age: 5,
      ageExtraMonths: 0,
      heightCm: 110,
      weightKg: 18,
      targetWeightKg: 18,
    };
    const boy60Plan = computeNutritionPlan(boy60Profile);
    expect(boy60Plan.bmi.evaluationMode).toBe('pediatric_5_to_19');
    expect(boy60Plan.bmi.pediatric?.ageMonths).toBe(60);
    const bar60Html = renderToStaticMarkup(React.createElement(BmiScaleBar, { bmi: boy60Plan.bmi }));
    const pdf60Model = buildOverviewPdfModel({ profile: boy60Profile, plan: boy60Plan });
    const print60Html = buildOverviewPrintHtml(pdf60Model);
    const preview60Html = renderToStaticMarkup(
      React.createElement(OverviewPdfPreviewModal, {
        profile: boy60Profile,
        plan: boy60Plan,
        onClose: () => {},
      })
    );
    const portions60 = calculateDailyPortions({
      macros: boy60Plan.macros,
      targetKcal: boy60Plan.energy.targetKcal,
      waterRecommendedMl: boy60Plan.limits.waterRecommendedMl,
    });
    const meals60 = calculateMealDistribution({
      mealsPerDay: 4,
      macros: boy60Plan.macros,
      dailyTargetKcal: boy60Plan.energy.targetKcal,
      dailyPortions: portions60,
    });
    const copy60 = buildNutritionSummaryText(boy60Profile, boy60Plan, portions60, meals60);

    for (const output of [bar60Html, print60Html, preview60Html, copy60]) {
      expect(output).toContain('WHO Child Growth Standards (2006)');
      expect(output).toContain('60 tháng');
      expect(output).not.toContain('Mục 7.6.1');
      expect(output).not.toContain('Mục 7.6.2');
    }
  });
});
