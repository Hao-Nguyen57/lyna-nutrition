import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FOOD_DATABASE_V2, getFoodV2ById } from '../data/foodsV2';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import {
  addMealItemToDiary,
  createDailyDiary,
  createMealItemFromFood,
  summarizeDailyDiary,
} from '../lib/diary/diaryEngine';
import {
  buildWeightChartSeries,
  createWeightLogEntry,
  evaluateWeightDeletionProfileSync,
  isValidCalendarDate,
  isValidTimeHHMM,
  validateWeightLogsForImport,
} from '../lib/diary/weightHistoryEngine';
import { summarizeDailyHydration } from '../lib/hydration/hydrationEngine';
import {
  createMealItemFromLynaProduct,
  summarizeDailyFattyAcidsFromDiary,
} from '../lib/lyna/lynaProductEngine';
import {
  evaluateEssentialFattyAcidDailyStatus,
  formatDailyIntakeAlertLabel,
  formatExactDisplayPercent,
  resolveDailyIntakeVisualStyle,
  resolveEfaShortSourceTag,
  shouldShowOmegaLynaRecommendations,
} from '../lib/micronutrients/intakeColorScale';
import { summarizeDailyMicronutrients } from '../lib/micronutrients/micronutrientEngine';
import {
  calculateDailyPortions,
  calculateMealDistribution,
  computeNutritionPlan,
} from '../lib/nutrition';
import {
  buildNasemEssentialFattyAcidTargets,
  buildVdd2025ProfileRecommendations,
  compareDailyIntakeWithVdd2025,
  Vdd2025EssentialFattyAcidId,
} from '../lib/vdd2025/vdd2025Engine';
import {
  generateSevenDayMealPlan,
  isMealPlanOutdatedVsProfile,
} from '../lib/planner/mealPlannerEngine';
import { MicronutrientsPage } from '../pages/MicronutrientsPage';
import { OverviewPage } from '../pages/OverviewPage';
import {
  ALL_ESSENTIAL_FATTY_ACID_IDS,
  DEFAULT_FOOD_PREFERENCES,
  DEFAULT_HYDRATION_SETTINGS,
  validateAndImportDataJson,
} from '../services/storageV2';
import { UserProfile } from '../types/user';
import { WeightLogEntry } from '../types/weightLog';

const MALE_28_PROFILE: UserProfile = {
  id: 'qa_v52_male_28',
  name: 'Kiểm thử QA v0.5.2',
  age: 28,
  biologicalSex: 'male',
  heightCm: 170,
  weightKg: 70,
  targetWeightKg: 70,
  activityLevel: 'moderate',
  workoutsPerWeek: 3,
  mealsPerDay: 4,
  preferredSnackMealTypes: ['afternoon_snack'],
  goal: 'maintain',
  specialCondition: 'none',
  updatedAt: '2026-12-23T00:00:00.000Z',
};

describe('v0.5.2 – Regression suite for 7 QA fixes (commit 668ed75)', () => {
  it('Bug #1: syncs all 8 on/off combinations of the 3 essential fatty acids with OverviewPage including Omega-6-only', () => {
    const plan = computeNutritionPlan(MALE_28_PROFILE);
    const dailyPortions = calculateDailyPortions({
      macros: plan.macros,
      targetKcal: plan.energy.targetKcal,
      waterRecommendedMl: plan.limits.waterRecommendedMl,
      selectedFoodIdsByGroup: MALE_28_PROFILE.selectedFoodIdsByGroup,
    });
    const mealDistribution = calculateMealDistribution({
      mealsPerDay: MALE_28_PROFILE.mealsPerDay,
      preferredSnackMealTypes: MALE_28_PROFILE.preferredSnackMealTypes,
      customPercentages: MALE_28_PROFILE.mealEnergyPercentages,
      macros: plan.macros,
      dailyTargetKcal: plan.energy.targetKcal,
      dailyPortions,
    });
    let diary = createDailyDiary('2026-12-23', MALE_28_PROFILE, plan);
    diary = addMealItemToDiary(
      diary,
      'breakfast',
      createMealItemFromLynaProduct({
        product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'],
        servings: 2,
      })
    );
    const todaySummary = summarizeDailyDiary(diary);
    const microSummary = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
    const hydration = summarizeDailyHydration(
      null,
      diary,
      MALE_28_PROFILE,
      DEFAULT_HYDRATION_SETTINGS,
      true
    );

    // Enumerate all 8 combinations of [dha_epa, omega_3, omega_6]
    const all3 = ALL_ESSENTIAL_FATTY_ACID_IDS;
    for (let mask = 0; mask < 8; mask++) {
      const subset: Vdd2025EssentialFattyAcidId[] = all3.filter((_, idx) => Boolean(mask & (1 << idx)));
      const html = renderToStaticMarkup(
        React.createElement(OverviewPage, {
          profile: MALE_28_PROFILE,
          plan,
          mealDistribution,
          todayDiary: diary,
          todaySummary,
          todayHydrationSummary: hydration,
          todayMicronutrientSummary: microSummary,
          trackedMicronutrientIds: [],
          trackedFattyAcidIds: subset,
          referenceStandard: 'vdd2025',
          onChangeGoal: () => {},
          onNavigate: () => {},
        })
      );

      for (const id of all3) {
        if (subset.includes(id)) {
          expect(html, `mask=${mask} should render ${id}`).toContain(`data-testid="overview-efa-card-${id}"`);
        } else {
          expect(html, `mask=${mask} should hide ${id}`).not.toContain(`data-testid="overview-efa-card-${id}"`);
        }
      }

      if (subset.length === 1 && subset[0] === 'omega_6') {
        expect(html).toContain('1 axit béo đang lọc');
        expect(html).not.toContain('0 đang lọc');
        expect(html).toContain('Chưa có dữ liệu');
        expect(html).toContain('2,0 g/ngày');
      }
      if (subset.length === 0) {
        expect(html).toContain('0 đang lọc');
      }
    }

    // Hidden nutrients still recorded in background (S2 logged while tracked=[] still computes 1300 mg DHA+EPA)
    const bgFa = summarizeDailyFattyAcidsFromDiary(diary);
    expect(bgFa.dhaPlusEpaMg).toBe(1300);
    expect(bgFa.totalOmega3Mg).toBe(1500);
  });

  it('Bug #2: scopes Omega-3 S2/S3 suggestions strictly to tracked fatty acids with verified S2/S3 data', () => {
    expect(
      shouldShowOmegaLynaRecommendations({
        visibleFattyAcidIds: ['omega_6'],
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      })
    ).toBe(false);

    expect(
      shouldShowOmegaLynaRecommendations({
        visibleFattyAcidIds: ['omega_3'],
        referenceStandard: 'nasem_v3',
        eligibleForReferences: true,
      })
    ).toBe(false);

    expect(
      shouldShowOmegaLynaRecommendations({
        visibleFattyAcidIds: ['omega_3', 'omega_6'],
        referenceStandard: 'nasem_v3',
        eligibleForReferences: true,
      })
    ).toBe(false);

    expect(
      shouldShowOmegaLynaRecommendations({
        visibleFattyAcidIds: ['omega_3'],
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      })
    ).toBe(true);

    expect(
      shouldShowOmegaLynaRecommendations({
        visibleFattyAcidIds: ['dha_epa'],
        referenceStandard: 'nasem_v3',
        eligibleForReferences: true,
      })
    ).toBe(true);

    // SSR MicronutrientsPage with ONLY Omega-6 enabled hides S2/S3 suggestion panel and shows honest notice
    const plan = computeNutritionPlan(MALE_28_PROFILE);
    const diary = createDailyDiary('2026-12-23', MALE_28_PROFILE, plan);
    const htmlOmega6Only = renderToStaticMarkup(
      React.createElement(MicronutrientsPage, {
        profile: MALE_28_PROFILE,
        todayStr: '2026-12-23',
        selectedDate: '2026-12-23',
        isSelectedDateFuture: false,
        diaries: { '2026-12-23': diary },
        activeDiary: diary,
        activeSummary: summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2),
        activeHydrationSummary: summarizeDailyHydration(
          null,
          diary,
          MALE_28_PROFILE,
          DEFAULT_HYDRATION_SETTINGS,
          true
        ),
        allFoods: FOOD_DATABASE_V2,
        preferences: DEFAULT_FOOD_PREFERENCES,
        trackedMicronutrientIds: [],
        trackedFattyAcidIds: ['omega_6'],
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
    expect(htmlOmega6Only).toContain('data-testid="efa-lyna-ineligible-notice"');
    expect(htmlOmega6Only).not.toContain('Đề xuất bổ sung DHA / EPA');
  });

  it('Bug #3: synchronizes Essential Fatty Acids with fluidOrElectrolyteRestriction (shows 1.300 mg & per-meal, hides %, target, suggestions, no contradicting "Chưa có dữ liệu công bố")', () => {
    const restrictedProfile: UserProfile = {
      ...MALE_28_PROFILE,
      fluidOrElectrolyteRestriction: true,
    };
    const plan = computeNutritionPlan(restrictedProfile);
    let diary = createDailyDiary('2026-12-23', restrictedProfile, plan);
    diary = addMealItemToDiary(
      diary,
      'breakfast',
      createMealItemFromLynaProduct({
        product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'],
        servings: 2,
      })
    );

    const vddRec = buildVdd2025ProfileRecommendations(restrictedProfile, plan.energy.targetKcal);
    const dhaTarget = vddRec.essentialFattyAcids.find((e) => e.id === 'dha_epa')!;
    const fa = summarizeDailyFattyAcidsFromDiary(diary);

    const restrictedEval = evaluateEssentialFattyAcidDailyStatus({
      efa: dhaTarget,
      dailyFattyAcids: fa,
      referenceStandard: 'vdd2025',
      eligibleForReferences: false,
    });
    expect(restrictedEval.totalKnown).toBe(1300);
    expect(restrictedEval.totalDisplay).toBe('1.300 mg');
    expect(restrictedEval.percentOfTarget).toBeNull();
    expect(restrictedEval.deltaToTarget).toBeNull();
    expect(restrictedEval.isMet).toBeNull();
    expect(restrictedEval.attainmentState).toBe('reference_disabled');
    expect(restrictedEval.mealContributions).toHaveLength(1);
    expect(restrictedEval.mealContributions[0].amount).toBe(1300);

    const htmlRestricted = renderToStaticMarkup(
      React.createElement(MicronutrientsPage, {
        profile: restrictedProfile,
        todayStr: '2026-12-23',
        selectedDate: '2026-12-23',
        isSelectedDateFuture: false,
        diaries: { '2026-12-23': diary },
        activeDiary: diary,
        activeSummary: summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2),
        activeHydrationSummary: summarizeDailyHydration(
          null,
          diary,
          restrictedProfile,
          DEFAULT_HYDRATION_SETTINGS,
          true
        ),
        allFoods: FOOD_DATABASE_V2,
        preferences: DEFAULT_FOOD_PREFERENCES,
        trackedMicronutrientIds: ['calcium'],
        trackedFattyAcidIds: ['dha_epa'],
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

    expect(htmlRestricted).toContain('data-testid="efa-restriction-notice"');
    expect(htmlRestricted).not.toContain('Đề xuất bổ sung DHA / EPA');
    expect(htmlRestricted).toContain('1.300 mg');
    expect(htmlRestricted).toContain('Bữa sáng');
    expect(htmlRestricted).toContain('Đã ghi nhận (tắt mốc tự động)');
    expect(htmlRestricted).not.toContain('Chưa có dữ liệu công bố');
    expect(htmlRestricted).not.toContain('520%');
    expect(htmlRestricted).not.toContain('Gợi ý món');

    // Turning restriction OFF restores references & suggestions
    expect(
      shouldShowOmegaLynaRecommendations({
        visibleFattyAcidIds: ['dha_epa'],
        referenceStandard: 'vdd2025',
        eligibleForReferences: true,
      })
    ).toBe(true);
  });

  it('Bug #4: uses exact reference source name (FAO/WHO 2010, EFSA/FAO-WHO 2010, VDD 2025/2026, NASEM) consistently across all ages & physiological groups', () => {
    const plan = computeNutritionPlan(MALE_28_PROFILE);
    let diary = createDailyDiary('2026-12-23', MALE_28_PROFILE, plan);
    diary = addMealItemToDiary(
      diary,
      'breakfast',
      createMealItemFromLynaProduct({
        product: LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'],
        servings: 2,
      })
    );
    const fa = summarizeDailyFattyAcidsFromDiary(diary);

    // Adult NASEM -> DHA+EPA uses FAO/WHO 2010 (NEVER "mốc NASEM"!)
    const nasemDha = buildNasemEssentialFattyAcidTargets(MALE_28_PROFILE).find(
      (e) => e.id === 'dha_epa'
    )!;
    const nasemDhaEval = evaluateEssentialFattyAcidDailyStatus({
      efa: nasemDha,
      dailyFattyAcids: fa,
      referenceStandard: 'nasem_v3',
      eligibleForReferences: true,
    });
    expect(nasemDhaEval.sourceShortTag).toBe('FAO/WHO 2010');
    expect(nasemDhaEval.statusLabel).toContain('FAO/WHO 2010');
    expect(nasemDhaEval.statusLabel).not.toContain('NASEM');
    expect(nasemDhaEval.statusDetail).toContain('FAO/WHO 2010');

    // Teen 15y VDD -> DHA+EPA uses EFSA/FAO-WHO 2010
    const teenProfile: UserProfile = { ...MALE_28_PROFILE, age: 15 };
    const teenDha = buildVdd2025ProfileRecommendations(teenProfile, 2200).essentialFattyAcids.find(
      (e) => e.id === 'dha_epa'
    )!;
    expect(resolveEfaShortSourceTag(teenDha, 'vdd2025')).toBe('EFSA/FAO-WHO 2010');

    // Pregnant VDD -> DHA+EPA uses FAO/WHO 2010
    const pregnantProfile: UserProfile = {
      ...MALE_28_PROFILE,
      biologicalSex: 'female',
      specialCondition: 'pregnant',
      pregnancyTrimester: 2,
    };
    const pregDha = buildVdd2025ProfileRecommendations(
      pregnantProfile,
      2200
    ).essentialFattyAcids.find((e) => e.id === 'dha_epa')!;
    expect(resolveEfaShortSourceTag(pregDha, 'vdd2025')).toBe('FAO/WHO 2010');

    // Adult VDD -> DHA+EPA uses VDD 2025, Omega-6 uses VDD 2026
    const adultEfas = buildVdd2025ProfileRecommendations(MALE_28_PROFILE, 2500).essentialFattyAcids;
    expect(resolveEfaShortSourceTag(adultEfas[0], 'vdd2025')).toBe('VDD 2025');
    expect(resolveEfaShortSourceTag(adultEfas[2], 'vdd2025')).toBe('VDD 2026');
  });

  it('Bug #5: uses exact unrounded values for 36 mg (36%), 99.6 mg (99.6%), and 200.4 mg (200.4%) Vitamin C on male 28y (target 100 mg)', () => {
    const plan = computeNutritionPlan(MALE_28_PROFILE);
    const xoai = getFoodV2ById('xoai-chin')!;

    const evalMangoWeight = (weightG: number, isComplete = false) => {
      let diary = createDailyDiary('2026-12-23', MALE_28_PROFILE, plan);
      diary = addMealItemToDiary(
        diary,
        'breakfast',
        createMealItemFromFood({
          food: xoai,
          weightG,
          quantity: 1,
          portionId: null,
          entryMethod: 'search',
        })
      );
      diary = { ...diary, isComplete };
      const microSum = summarizeDailyMicronutrients(diary, FOOD_DATABASE_V2);
      const vddCmp = compareDailyIntakeWithVdd2025(diary, microSum, MALE_28_PROFILE, FOOD_DATABASE_V2);
      const vitC = vddCmp.items.find((i) => i.nutrientId === 'vitamin_c')!;
      const exactPct = vitC.exactPercentOfVdd!;
      const style = resolveDailyIntakeVisualStyle({
        percentOfTarget: exactPct,
        status: vitC.status,
        totalKnown: vitC.totalKnown,
        targetValue: vitC.vddTarget.targetValue,
      });
      const label = formatDailyIntakeAlertLabel({
        percentOfTarget: exactPct,
        status: vitC.status,
        fallbackLabel: vitC.statusLabel,
        coveredItemCount: vitC.coveredItemCount,
        totalItemCount: vitC.totalItemCount,
        standardLabel: 'VDD',
        totalKnown: vitC.totalKnown,
        targetValue: vitC.vddTarget.targetValue,
        unit: vitC.vddTarget.unit,
        isDayComplete: isComplete,
      });
      return { vitC, exactPct, style, label, displayPct: formatExactDisplayPercent(exactPct) };
    };

    // Case 1: 120 g -> 36 mg (36%, deficit 64 mg): GREEN, explicitly mentions deficit/tracking, NOT "Trong ngưỡng khuyến cáo"
    const c120 = evalMangoWeight(120, false);
    expect(c120.vitC.totalKnown).toBeCloseTo(36, 1);
    expect(c120.style.tone).toBe('optimal_green');
    expect(c120.label).not.toContain('Trong ngưỡng khuyến cáo');
    expect(c120.label).toContain('còn thiếu 64 mg');

    // Case 2: 332 g -> 99.6 mg (99.6%, deficit 0.4 mg): GREEN, NOT 100%, NOT "Đạt mốc"
    const c332 = evalMangoWeight(332, true);
    expect(c332.vitC.totalKnown).toBeCloseTo(99.6, 1);
    expect(c332.vitC.percentOfVdd).toBe(99.6);
    expect(c332.displayPct).toBe('99,6');
    expect(c332.style.tone).toBe('optimal_green');
    expect(c332.label).not.toContain('Đạt mốc');
    expect(c332.label).toContain('99,6%');
    expect(c332.label).toContain('còn thiếu');

    // Case 3: 668 g -> 200.4 mg (200.4%): RED (strictly > 200%), displays "200,4"
    const c668 = evalMangoWeight(668, false);
    expect(c668.vitC.totalKnown).toBeCloseTo(200.4, 1);
    expect(c668.vitC.percentOfVdd).toBe(200.4);
    expect(c668.displayPct).toBe('200,4');
    expect(c668.style.tone).toBe('exceeded_red');
    expect(c668.label).toContain('Vượt ngưỡng trên 200%');
    expect(c668.label).toContain('200,4%');
  });

  it('Bug #6: syncs deleted latest weight entry back to previous synced weight (72 -> 70 kg -> 2.523 kcal) while respecting manual profile edits and unsynced entries', () => {
    const plan70 = computeNutritionPlan({ ...MALE_28_PROFILE, weightKg: 70 });
    const plan72 = computeNutritionPlan({ ...MALE_28_PROFILE, weightKg: 72 });
    expect(plan70.energy.targetKcal).toBe(2523);
    expect(plan72.energy.targetKcal).toBe(2554);

    const w70: WeightLogEntry = {
      id: 'w_70',
      date: '2026-12-23',
      time: '08:00',
      weightKg: 70,
      syncedToProfile: true,
      createdAt: '2026-12-23T01:00:00Z',
    };
    const w72: WeightLogEntry = {
      id: 'w_72',
      date: '2026-12-23',
      time: '09:00',
      weightKg: 72,
      syncedToProfile: true,
      createdAt: '2026-12-23T02:00:00Z',
    };

    // Deleting synced 72 kg while profile is 72 kg -> prompts restore to 70 kg
    const del72 = evaluateWeightDeletionProfileSync({
      deletedEntry: w72,
      remainingEntries: [w70],
      currentProfileWeightKg: 72,
    });
    expect(del72.shouldPromptRestore).toBe(true);
    expect(del72.suggestedWeightKg).toBe(70);

    // Deleting unsynced entry -> does NOT prompt
    const delUnsynced = evaluateWeightDeletionProfileSync({
      deletedEntry: { ...w72, syncedToProfile: false },
      remainingEntries: [w70],
      currentProfileWeightKg: 72,
    });
    expect(delUnsynced.shouldPromptRestore).toBe(false);

    // User manually edited Profile weight to 71.5 kg -> deleting 72 kg respects manual edit!
    const delAfterManualEdit = evaluateWeightDeletionProfileSync({
      deletedEntry: w72,
      remainingEntries: [w70],
      currentProfileWeightKg: 71.5,
    });
    expect(delAfterManualEdit.shouldPromptRestore).toBe(false);

    // Restoring profile from 72 kg to 70 kg flags an existing 72-kg meal plan as outdated
    const mp72 = generateSevenDayMealPlan({
      profile: { ...MALE_28_PROFILE, weightKg: 72 },
      planSummary: plan72,
      startDate: '2026-12-23',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(mp72.ok).toBe(true);
    const outdatedCheck = isMealPlanOutdatedVsProfile(
      mp72.mealPlan!,
      plan70,
      { ...MALE_28_PROFILE, weightKg: 70 },
      DEFAULT_FOOD_PREFERENCES
    );
    expect(outdatedCheck.isOutdated).toBe(true);
    expect(outdatedCheck.reasons.join(' ')).toContain('2523');
  });

  it('Bug #6b: deleting the sole/last synced weight entry (60 -> 64 kg -> delete 64 kg) prompts restore to pre-sync 60 kg, keep 64 kg, or enter new weight (62 kg), and stays backward-compatible with legacy entries', () => {
    // 1. Sole synced entry WITH previousProfileWeightKg = 60
    const createdSole = createWeightLogEntry({
      date: '2026-12-23',
      time: '09:00',
      weightKg: 64,
      syncedToProfile: true,
      previousProfileWeightKg: 60,
      todayStr: '2026-12-23',
    });
    expect(createdSole.ok).toBe(true);
    expect(createdSole.entry?.previousProfileWeightKg).toBe(60);

    const soleEval = evaluateWeightDeletionProfileSync({
      deletedEntry: createdSole.entry!,
      remainingEntries: [],
      currentProfileWeightKg: 64,
    });
    expect(soleEval.shouldPromptRestore).toBe(true);
    expect(soleEval.restoreSource).toBe('pre_sync_profile_weight');
    expect(soleEval.suggestedWeightKg).toBe(60);
    expect(soleEval.suggestedEntry).toBeNull();

    // 2. Legacy sole synced entry WITHOUT previousProfileWeightKg -> manual_only (no fabricated previous weight!)
    const legacySole: WeightLogEntry = {
      id: 'legacy_sole_64',
      date: '2026-12-23',
      time: '09:00',
      weightKg: 64,
      syncedToProfile: true,
      createdAt: '2026-12-23T02:00:00Z',
    };
    const legacySoleEval = evaluateWeightDeletionProfileSync({
      deletedEntry: legacySole,
      remainingEntries: [],
      currentProfileWeightKg: 64,
    });
    expect(legacySoleEval.shouldPromptRestore).toBe(true);
    expect(legacySoleEval.restoreSource).toBe('manual_only');
    expect(legacySoleEval.suggestedWeightKg).toBeNull();

    // 3. Unsynced sole entry -> no prompt
    const unsyncedSoleEval = evaluateWeightDeletionProfileSync({
      deletedEntry: { ...createdSole.entry!, syncedToProfile: false },
      remainingEntries: [],
      currentProfileWeightKg: 64,
    });
    expect(unsyncedSoleEval.shouldPromptRestore).toBe(false);

    // 4. Manual profile override (64 -> 63 kg) before deleting 64 kg -> no prompt
    const manualOverrideEval = evaluateWeightDeletionProfileSync({
      deletedEntry: createdSole.entry!,
      remainingEntries: [],
      currentProfileWeightKg: 63,
    });
    expect(manualOverrideEval.shouldPromptRestore).toBe(false);

    // 5. Legacy JSON entries lacking syncedToProfile & previousProfileWeightKg still import cleanly
    const legacyImport = validateWeightLogsForImport(
      [{ id: 'old1', date: '2026-12-10', time: '07:30', weightKg: 60 }],
      'Asia/Ho_Chi_Minh',
      '2026-12-23'
    );
    expect(legacyImport.ok).toBe(true);
    expect(legacyImport.entries).toHaveLength(1);
    expect(legacyImport.entries![0].previousProfileWeightKg).toBeUndefined();

    // Invalid previousProfileWeightKg in JSON is rejected
    const badPrevImport = validateWeightLogsForImport(
      [{ id: 'badp', date: '2026-12-10', time: '07:30', weightKg: 64, syncedToProfile: true, previousProfileWeightKg: 5 }],
      'Asia/Ho_Chi_Minh',
      '2026-12-23'
    );
    expect(badPrevImport.ok).toBe(false);

    // 6. Changing weight 64 -> 60 kg or 64 -> 62 kg recomputes BMI, REE, TDEE, targetKcal & triggers MealPlan outdated check
    const plan64 = computeNutritionPlan({ ...MALE_28_PROFILE, weightKg: 64, targetWeightKg: 64 });
    const plan60 = computeNutritionPlan({ ...MALE_28_PROFILE, weightKg: 60, targetWeightKg: 60 });
    const plan62 = computeNutritionPlan({ ...MALE_28_PROFILE, weightKg: 62, targetWeightKg: 62 });
    expect(plan60.bmi.value).not.toBe(plan64.bmi.value);
    expect(plan60.energy.targetKcal).toBeLessThan(plan62.energy.targetKcal);
    expect(plan62.energy.targetKcal).toBeLessThan(plan64.energy.targetKcal);

    const mp64 = generateSevenDayMealPlan({
      profile: { ...MALE_28_PROFILE, weightKg: 64, targetWeightKg: 64 },
      planSummary: plan64,
      startDate: '2026-12-23',
      durationDays: 7,
      allFoods: FOOD_DATABASE_V2,
      customRecipes: [],
      preferences: DEFAULT_FOOD_PREFERENCES,
      repetitionMode: 'variety',
    });
    expect(mp64.ok).toBe(true);
    const outdated62 = isMealPlanOutdatedVsProfile(
      mp64.mealPlan!,
      plan62,
      { ...MALE_28_PROFILE, weightKg: 62, targetWeightKg: 62 },
      DEFAULT_FOOD_PREFERENCES
    );
    expect(outdated62.isOutdated).toBe(true);
  });

  it('Bug #7: rejects invalid calendar dates (2026-02-31), invalid times (29:99), future dates, and non-array weightLogs without overwriting existing data', () => {
    expect(isValidCalendarDate('2026-02-31')).toBe(false);
    expect(isValidCalendarDate('2025-02-29')).toBe(false);
    expect(isValidCalendarDate('2024-02-29')).toBe(true);
    expect(isValidTimeHHMM('29:99')).toBe(false);
    expect(isValidTimeHHMM('24:00')).toBe(false);
    expect(isValidTimeHHMM('23:59')).toBe(true);

    const tz = 'Asia/Ho_Chi_Minh';
    const today = '2026-12-23';

    // 1. Future date rejected
    expect(
      validateWeightLogsForImport(
        [{ id: 'f1', date: '2026-12-24', time: '08:00', weightKg: 70 }],
        tz,
        today
      ).ok
    ).toBe(false);

    // 2. Non-existent calendar date 2026-02-31 rejected
    expect(
      validateWeightLogsForImport(
        [{ id: 'f2', date: '2026-02-31', time: '08:00', weightKg: 70 }],
        tz,
        today
      ).ok
    ).toBe(false);

    // 3. Invalid time 29:99 rejected
    expect(
      validateWeightLogsForImport(
        [{ id: 'f3', date: '2026-12-20', time: '29:99', weightKg: 70 }],
        tz,
        today
      ).ok
    ).toBe(false);

    // 4. Non-array weightLogs: "invalid" rejected
    expect(validateWeightLogsForImport('invalid', tz, today).ok).toBe(false);

    // 5. Legacy backup with undefined weightLogs stays valid
    const legacy = validateWeightLogsForImport(undefined, tz, today);
    expect(legacy.ok).toBe(true);
    expect(legacy.entries).toEqual([]);

    // 6. createWeightLogEntry blocks future date & invalid date/time
    expect(createWeightLogEntry({ date: '2026-12-24', time: '08:00', weightKg: 70, todayStr: today }).ok).toBe(false);
    expect(createWeightLogEntry({ date: '2026-02-31', time: '08:00', weightKg: 70, todayStr: today }).ok).toBe(false);
    expect(createWeightLogEntry({ date: '2026-12-23', time: '29:99', weightKg: 70, todayStr: today }).ok).toBe(false);

    // 7. Chart series filters out any future/invalid entries uniformly across day/month/year/custom
    const mixed: WeightLogEntry[] = [
      { id: 'ok1', date: '2026-12-20', time: '08:00', weightKg: 70, createdAt: '2026-12-20T01:00:00Z' },
      { id: 'bad_future', date: '2027-01-05', time: '08:00', weightKg: 75, createdAt: '2027-01-05T01:00:00Z' },
      { id: 'bad_date', date: '2026-02-31', time: '08:00', weightKg: 71, createdAt: '2026-02-28T01:00:00Z' },
      { id: 'bad_time', date: '2026-12-21', time: '29:99', weightKg: 72, createdAt: '2026-12-21T01:00:00Z' },
    ];
    for (const mode of ['day', 'month', 'year', 'custom'] as const) {
      const s = buildWeightChartSeries({
        entries: mixed,
        mode,
        todayStr: today,
        customStart: '2026-01-01',
        customEnd: '2027-12-31',
      });
      expect(s.filteredEntries.map((e) => e.id), `mode=${mode} must keep only ok1`).toEqual(['ok1']);
    }

    // 8. Full validateAndImportDataJson rejects malformed weightLogs before touching storage
    const badBackup = JSON.stringify({
      schemaVersion: '5.0.0',
      profile: MALE_28_PROFILE,
      diaries: {},
      appSettings: { timezone: tz },
      weightLogs: 'invalid',
    });
    const imp = validateAndImportDataJson(badBackup);
    expect(imp.ok).toBe(false);
    expect(imp.error).toContain('weightLogs');
  });
});
