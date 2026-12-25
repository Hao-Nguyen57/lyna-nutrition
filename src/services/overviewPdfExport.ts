import { APP_VERSION_TAG } from '../config/appVersion';
import { getActivityLevelById } from '../data/activityLevels';
import { NUTRITION_GOALS } from '../data/goals';
import { MICRONUTRIENT_DEFINITION_MAP } from '../data/micronutrientDefinitions';
import { DATA_SOURCE_MAP_V3 } from '../data/sourcesV3';
import { DIETARY_PREFERENCE_OPTIONS } from '../lib/diary/dietaryFilter';
import { summarizeDailyFattyAcidsFromDiary } from '../lib/lyna/lynaProductEngine';
import {
  DailyIntakeVisualStyle,
  evaluateEssentialFattyAcidDailyStatus,
  formatExactDisplayPercent,
  resolveDailyIntakeVisualStyle,
} from '../lib/micronutrients/intakeColorScale';
import { formatMicronutrientAmount } from '../lib/micronutrients/micronutrientEngine';
import { evaluateMicronutrientEligibility } from '../lib/micronutrients/referenceResolver';
import {
  buildNasemEssentialFattyAcidTargets,
  buildVdd2025ProfileRecommendations,
  buildVdd2025ReferenceSnapshotForProfile,
  compareDailyIntakeWithVdd2025,
  Vdd2025EssentialFattyAcidId,
  Vdd2025IronBioavailability,
  Vdd2025ZincAbsorption,
} from '../lib/vdd2025/vdd2025Engine';
import { ALL_ESSENTIAL_FATTY_ACID_IDS } from './storageV2';
import { DailyDiary, UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { DailyMicronutrientSummary, MicronutrientId } from '../types/micronutrients';
import { BmiReferenceSource, NutritionPlanSummary } from '../types/nutrition';
import { SpecialConditionId, UserProfile } from '../types/user';
import { formatNumber, formatSignedKcal } from '../utils/format';
import { formatShortSourceCitation } from '../utils/sourceCitation';

export const LYNA_PHARMTECH_LOGO_PATH = '/images/lyna/lyna-pharmtech-logo.png';
export const VDD_2025_FULL_NAME = 'Viện Dinh dưỡng Quốc gia VN (2025)';

export interface OverviewPdfBuildInput {
  profile: UserProfile;
  plan: NutritionPlanSummary;
  preferences?: UserFoodPreferences;
  allFoods?: Food[];
  todayDiary?: DailyDiary;
  todayMicronutrientSummary?: DailyMicronutrientSummary;
  trackedMicronutrientIds?: MicronutrientId[];
  trackedFattyAcidIds?: Vdd2025EssentialFattyAcidId[];
  referenceStandard?: 'vdd2025' | 'nasem_v3';
  ironBioavailability?: Vdd2025IronBioavailability;
  zincAbsorption?: Vdd2025ZincAbsorption;
  /** Mặc định false — chỉ hiển thị Chuẩn châu Á (WHO 2004); bật true để hiển thị thêm Chuẩn quốc tế (WHO) */
  showInternationalBmi?: boolean;
  exportedAt?: Date;
}

export type OverviewPdfCoverageState = 'empty' | 'none' | 'partial' | 'full';

export interface OverviewPdfNutrientCard {
  id: string;
  kind: 'fatty_acid' | 'micronutrient';
  name: string;
  unit: string;
  hasEstimatedData: boolean;
  hasUserEnteredData: boolean;
  /** Subtitle line (e.g. "Nhu cầu khuyến nghị: 15 µg" or "Giới hạn khuyến nghị: < 2.000 mg") */
  subtitleLine: string;
  /** Item coverage metadata matching MicronutrientsPage (empty / none / partial / full) */
  coverageState: OverviewPdfCoverageState;
  coveredItemCount: number;
  totalItemCount: number;
  coverageText: string | null;
  valueDisplay: string;
  percentDisplay: string | null;
  /** 0-100 progress bar width; null hides the progress bar (when reference disabled or no data) */
  barFillPct: number | null;
  bottomLeftText: string;
  sourceText: string;
  visualStyle: DailyIntakeVisualStyle;
}

export interface OverviewPdfMacroTargetItem {
  id: 'protein' | 'carb' | 'lipid';
  label: string;
  shortLabel: string;
  grams: number;
  kcal: number;
  percent: number;
  note: string;
  color: string;
  softBg: string;
}

export interface OverviewPdfModel {
  header: {
    logoPath: string;
    title: string;
    subtitle: string;
    exportedAtLabel: string;
    diaryDateLabel: string | null;
  };
  profileBlock: {
    name: string;
    ageText: string;
    sexText: string;
    heightText: string;
    currentWeightText: string;
    targetWeightText: string;
    bodyFatText: string | null;
    waistText: string | null;
    healthStatusText: string;
    activityText: string;
    goalText: string;
    allergyLabels: string[];
    excludedFoodNames: string[];
  };
  energyAndBmiBlock: {
    isPediatricBmi: boolean;
    showInternationalBmi: boolean;
    bmiCard: {
      title: string;
      value: string;
      unit: string;
      asianLabel: string;
      globalLabel: string;
      pediatricSubtitle?: string;
      badgeText: string;
      isNormalAsian: boolean;
    };
    restingEnergyCard: {
      title: string;
      value: string;
      unit: string;
      subtitle: string;
    };
    dailyExpenditureCard: {
      title: string;
      value: string;
      unit: string;
      subtitle: string;
    };
    targetEnergyCard: {
      title: string;
      value: string;
      unit: string;
      subtitle: string;
      badgeText: string;
    };
    bmiBar: {
      isPediatric: boolean;
      pediatricStatus?: 'evaluated' | 'insufficient_data';
      isUnder5?: boolean;
      title: string;
      value: number;
      markerPct: number;
      markerLabel?: string;
      asianRangeText: string | null;
      globalRangeText: string | null;
      asianLabel: string;
      globalLabel: string;
      pediatricMetaLine?: string;
      pediatricClassification?: string;
      pediatricZBand?: string;
      pediatricSource?: string;
      pediatricReferenceSource?: BmiReferenceSource;
      pediatricMissingMessage?: string;
      pediatricSdTicks?: Array<{ sd: string; val: string }>;
    };
  };
  macroBlock: {
    isCustomRatio: boolean;
    totalTargetKcal: number;
    items: OverviewPdfMacroTargetItem[];
  };
  micronutrientBlock: {
    referenceStandard: 'vdd2025' | 'nasem_v3';
    referenceStandardLabel: string;
    eligibleForReferences: boolean;
    /** Exact explanation when automatic reference comparison is disabled (age < 19 NASEM, special condition, or fluid/electrolyte restriction) */
    ineligibleReason: string | null;
    hasDiaryEntriesToday: boolean;
    trackedMicronutrientCount: number;
    trackedFattyAcidCount: number;
    cards: OverviewPdfNutrientCard[];
  };
}

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDateTimeVi(dt: Date): string {
  const dd = String(dt.getDate()).padStart(2, '0');
  const mm = String(dt.getMonth() + 1).padStart(2, '0');
  const yyyy = dt.getFullYear();
  const hh = String(dt.getHours()).padStart(2, '0');
  const min = String(dt.getMinutes()).padStart(2, '0');
  return `${dd}/${mm}/${yyyy} · ${hh}:${min}`;
}

function formatIsoDateVi(dateStr?: string | null): string | null {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return null;
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

function formatSpecialConditionText(
  condition: SpecialConditionId,
  trimester?: 1 | 2 | 3,
  fluidRestriction?: boolean
): string {
  let base = 'Khỏe mạnh (không có bệnh lý đặc biệt)';
  if (condition === 'pregnant') {
    const triLabel =
      trimester === 1
        ? '3 tháng đầu'
        : trimester === 2
        ? '3 tháng giữa'
        : trimester === 3
        ? '3 tháng cuối'
        : null;
    base = triLabel ? `Đang mang thai (${triLabel})` : 'Đang mang thai';
  } else if (condition === 'breastfeeding') {
    base = 'Đang cho con bú';
  } else if (condition === 'medical_condition') {
    base = 'Có bệnh lý đặc biệt cần giám sát y khoa';
  } else if (condition === 'eating_disorder_risk') {
    base = 'Nguy cơ rối loạn ăn uống cần giám sát chuyên môn';
  }
  if (fluidRestriction) {
    return `${base} · Chỉ định hạn chế nước/điện giải`;
  }
  return base;
}

function resolveOverviewReferenceEligibility(
  profile: UserProfile,
  referenceStandard: 'vdd2025' | 'nasem_v3',
  ironBioavailability: Vdd2025IronBioavailability,
  zincAbsorption: Vdd2025ZincAbsorption
): {
  eligible: boolean;
  sectionNote: string | null;
  cardDisabledSubtitle: string;
} {
  if (referenceStandard === 'vdd2025') {
    const vddSnap = buildVdd2025ReferenceSnapshotForProfile(profile, {
      ironBioavailability,
      zincAbsorption,
    });
    if (vddSnap.eligible) {
      return { eligible: true, sectionNote: null, cardDisabledSubtitle: '' };
    }
    return {
      eligible: false,
      sectionNote:
        vddSnap.ineligibleReason ??
        'Mốc đối chiếu tự động đang tạm tắt theo chỉ định y tế hạn chế nước/điện giải trong Hồ sơ.',
      cardDisabledSubtitle: 'Tắt mốc tự động (chỉ định hạn chế nước/điện giải)',
    };
  }

  // NASEM DRI / WHO eligibility — mirrors evaluateMicronutrientEligibility(profile)
  const nasemEligibility = evaluateMicronutrientEligibility(profile);
  if (nasemEligibility.eligible) {
    return { eligible: true, sectionNote: null, cardDisabledSubtitle: '' };
  }
  if (!Number.isFinite(profile.age) || profile.age < 19) {
    return {
      eligible: false,
      sectionNote:
        'Hồ sơ dưới 19 tuổi nằm ngoài phạm vi mốc người trưởng thành của ứng dụng (NASEM DRI / WHO). Lượng đã ghi vẫn được hiển thị; mốc đối chiếu tự động được tạm tắt.',
      cardDisabledSubtitle: 'Tắt mốc tự động (ngoài phạm vi mốc người trưởng thành)',
    };
  }
  if (profile.specialCondition !== 'none') {
    const cleanReason = (
      nasemEligibility.reason ??
      'Hồ sơ thuộc nhóm đối tượng đặc biệt ngoài phạm vi mốc người trưởng thành của ứng dụng.'
    ).replace(/\bv0\.3\b/g, 'ứng dụng');
    return {
      eligible: false,
      sectionNote: cleanReason,
      cardDisabledSubtitle: 'Tắt mốc tự động (nhóm đối tượng đặc biệt)',
    };
  }
  return {
    eligible: false,
    sectionNote:
      'Mốc đối chiếu tự động đang tạm tắt theo chỉ định y tế hạn chế nước/điện giải trong Hồ sơ.',
    cardDisabledSubtitle: 'Tắt mốc tự động (chỉ định hạn chế nước/điện giải)',
  };
}

function buildCoverageInfo(
  coveredItemCount: number,
  totalItemCount: number
): {
  coverageState: OverviewPdfCoverageState;
  coverageText: string | null;
} {
  if (totalItemCount <= 0) {
    return { coverageState: 'empty', coverageText: null };
  }
  if (coveredItemCount <= 0) {
    return {
      coverageState: 'none',
      coverageText: `0/${totalItemCount} món có dữ liệu`,
    };
  }
  if (coveredItemCount < totalItemCount) {
    return {
      coverageState: 'partial',
      coverageText: `Tổng đã biết: ${coveredItemCount}/${totalItemCount} món có dữ liệu`,
    };
  }
  return {
    coverageState: 'full',
    coverageText: `Đủ dữ liệu (${coveredItemCount}/${totalItemCount} món)`,
  };
}

function formatSodiumStatusText(params: {
  totalKnown: number;
  limitVal: number;
  unit: string;
  status: string;
  coveredCount: number;
  totalCount: number;
}): string {
  const { totalKnown, limitVal, unit, status, coveredCount, totalCount } = params;
  const isFullCoverage = totalCount > 0 && coveredCount === totalCount;
  const limitStr = limitVal.toLocaleString('vi-VN');
  const isAbove = status === 'above_guideline_limit' || totalKnown > limitVal + 0.05;
  const isAt =
    !isAbove && (status === 'at_guideline_limit' || Math.abs(totalKnown - limitVal) < 0.05);

  if (isAbove) {
    const overStr = formatMicronutrientAmount(totalKnown - limitVal, unit);
    return isFullCoverage
      ? `Vượt giới hạn (+${overStr})`
      : `Tổng đã biết vượt giới hạn (+${overStr})`;
  }
  if (isAt) {
    return isFullCoverage
      ? `Đã chạm mốc giới hạn ${limitStr} ${unit}`
      : `Tổng đã biết chạm mốc giới hạn ${limitStr} ${unit}`;
  }
  if (!isFullCoverage) {
    const missingCount = Math.max(1, totalCount - coveredCount);
    return `Dưới giới hạn (trên DL đã biết · thiếu ${missingCount} món)`;
  }
  return `Trong giới hạn (< ${limitStr} ${unit})`;
}

export function buildOverviewPdfModel(input: OverviewPdfBuildInput): OverviewPdfModel {
  const {
    profile,
    plan,
    preferences,
    allFoods = [],
    todayDiary,
    todayMicronutrientSummary,
    trackedMicronutrientIds = ['calcium', 'iron', 'vitamin_c', 'sodium'],
    trackedFattyAcidIds = ALL_ESSENTIAL_FATTY_ACID_IDS,
    referenceStandard = 'vdd2025',
    ironBioavailability = '10',
    zincAbsorption = 'medium',
    showInternationalBmi = false,
    exportedAt = new Date(),
  } = input;

  const activityMeta = getActivityLevelById(profile.activityLevel);
  const goalMeta = NUTRITION_GOALS.find((g) => g.id === plan.energy.effectiveGoal);
  const isChildVdd = plan.energy.energyBasisSource === 'vdd_2025';

  // Profile Block (Khối 1)
  const dietaryOptionMap = new Map<string, string>(
    DIETARY_PREFERENCE_OPTIONS.map((o) => [o.id, o.label])
  );
  const allergyLabels = (preferences?.dietaryPreferences ?? [])
    .map((id) => dietaryOptionMap.get(id))
    .filter((label): label is string => Boolean(label));
  const foodNameMap = new Map(allFoods.map((f) => [f.id, f.name]));
  const excludedFoodNames = (preferences?.excludedFoodIds ?? [])
    .map((id) => foodNameMap.get(id) ?? id)
    .filter(Boolean);

  const selectedRateText = plan.energy.selectedRateKgPerWeek
    ? ` (${String(plan.energy.selectedRateKgPerWeek).replace('.', ',')} kg/tuần)`
    : '';

  // BMI bar position: pediatric uses Z-score (-3.5..+3.5 SD); adult uses BMI (14..34)
  const isPediatricBmi = plan.bmi.isPediatric;
  const pedEval = plan.bmi.pediatric;
  const effectiveShowInternationalBmi = isPediatricBmi ? false : Boolean(showInternationalBmi);
  const clampedBmi = Math.max(14, Math.min(34, plan.bmi.value));
  const adultMarkerPct = Math.round((((clampedBmi - 14) / 20) * 100) * 10) / 10;
  const pediatricMarkerPct =
    pedEval?.status === 'evaluated' && pedEval.zScore !== null
      ? Math.round((((Math.max(-3.5, Math.min(3.5, pedEval.zScore)) + 3.5) / 7) * 100) * 10) / 10
      : 50;
  const markerPct = isPediatricBmi ? pediatricMarkerPct : adultMarkerPct;
  const fmtBmiVi1 = (n: number) =>
    n.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const pediatricSdTicks =
    pedEval?.status === 'evaluated' && pedEval.sdCutoffs
      ? [
          { sd: '−3 SD', val: fmtBmiVi1(pedEval.sdCutoffs.sd3neg) },
          { sd: '−2 SD', val: fmtBmiVi1(pedEval.sdCutoffs.sd2neg) },
          { sd: '−1 SD', val: fmtBmiVi1(pedEval.sdCutoffs.sd1neg) },
          { sd: '0 SD', val: fmtBmiVi1(pedEval.sdCutoffs.median) },
          { sd: '+1 SD', val: fmtBmiVi1(pedEval.sdCutoffs.sd1) },
          { sd: '+2 SD', val: fmtBmiVi1(pedEval.sdCutoffs.sd2) },
          { sd: '+3 SD', val: fmtBmiVi1(pedEval.sdCutoffs.sd3) },
        ]
      : undefined;

  // Macro Block (Khối 3 — targets only)
  const macroItems: OverviewPdfMacroTargetItem[] = [
    {
      id: 'protein',
      label: 'Đạm (Protein)',
      shortLabel: 'Đạm',
      grams: plan.macros.proteinGrams,
      kcal: plan.macros.proteinKcal,
      percent: plan.macros.proteinPercent,
      note: `${plan.macros.proteinGramsPerKg} g/kg cân nặng`,
      color: '#4D86C5',
      softBg: '#EEF5FC',
    },
    {
      id: 'carb',
      label: 'Đường / Tinh bột (Carbohydrate)',
      shortLabel: 'Đường / Tinh bột',
      grams: plan.macros.carbGrams,
      kcal: plan.macros.carbKcal,
      percent: plan.macros.carbPercent,
      note: `${plan.macros.carbPercent}% tổng năng lượng`,
      color: '#54A987',
      softBg: '#EDF7F2',
    },
    {
      id: 'lipid',
      label: 'Béo (Lipid)',
      shortLabel: 'Béo',
      grams: plan.macros.lipidGrams,
      kcal: plan.macros.lipidKcal,
      percent: plan.macros.lipidPercent,
      note: `${plan.macros.lipidPercent}% tổng năng lượng`,
      color: '#DDA649',
      softBg: '#FDF6E9',
    },
  ];

  // Micronutrients & Essential Fatty Acids Block (Khối 4 — ALL filtered items, Hình 1 compact card layout)
  const vddRec = buildVdd2025ProfileRecommendations(profile, plan.energy.targetKcal, {
    ironBioavailability,
    zincAbsorption,
  });
  const refEligibility = resolveOverviewReferenceEligibility(
    profile,
    referenceStandard,
    ironBioavailability,
    zincAbsorption
  );
  const eligibleForReferences = refEligibility.eligible;
  const hasDiaryEntriesToday = (todayMicronutrientSummary?.totalFoodItems ?? 0) > 0;

  const cards: OverviewPdfNutrientCard[] = [];

  // 4A. Tracked Essential Fatty Acids
  const allEfaTargets =
    referenceStandard === 'vdd2025'
      ? vddRec.essentialFattyAcids
      : buildNasemEssentialFattyAcidTargets(profile);
  const activeEfaSet = new Set(trackedFattyAcidIds);
  const visibleEfas = allEfaTargets.filter((e) => activeEfaSet.has(e.id));
  const todayFattyAcids = summarizeDailyFattyAcidsFromDiary(todayDiary);

  for (const efa of visibleEfas) {
    const evalRes = evaluateEssentialFattyAcidDailyStatus({
      efa,
      dailyFattyAcids: todayFattyAcids,
      referenceStandard,
      eligibleForReferences,
      ineligibleReason: refEligibility.sectionNote,
    });
    const isDhaEpa = efa.id === 'dha_epa';
    const sourceCitation = formatShortSourceCitation(efa.sourceLabel);
    const subtitleLine = !eligibleForReferences
      ? refEligibility.cardDisabledSubtitle
      : `Nhu cầu khuyến nghị: ${efa.targetDisplay}`;

    const coverage = buildCoverageInfo(evalRes.coveredCount, evalRes.totalItemsCount);
    const isPartial = coverage.coverageState === 'partial';

    const percentDisplay =
      !isDhaEpa && eligibleForReferences && evalRes.displayPercentText !== null
        ? `${evalRes.displayPercentText}%`
        : null;

    const barFillPct =
      eligibleForReferences && evalRes.exactPercentOfTarget !== null
        ? evalRes.exactPercentOfTarget > 0
          ? Math.max(4, Math.min(100, evalRes.exactPercentOfTarget))
          : 0
        : null;

    let bottomLeftText = 'Chưa có dữ liệu hôm nay';
    if (!eligibleForReferences) {
      bottomLeftText =
        evalRes.totalKnown !== null
          ? 'Đã ghi nhận (tắt mốc tự động)'
          : evalRes.totalItemsCount === 0
          ? 'Chưa có dữ liệu hôm nay'
          : 'Không có dữ liệu công bố (tắt mốc tự động)';
    } else if (evalRes.totalItemsCount === 0) {
      bottomLeftText = 'Chưa có dữ liệu hôm nay';
    } else if (evalRes.totalKnown === null) {
      bottomLeftText = 'Không có dữ liệu công bố';
    } else if (evalRes.deltaToTarget !== null) {
      if (evalRes.deltaToTarget < 0) {
        const deficitStr = formatMicronutrientAmount(
          Math.abs(evalRes.deltaToTarget),
          evalRes.unitShort
        );
        bottomLeftText = isPartial
          ? `Còn thiếu (trên DL đã biết): ${deficitStr}`
          : `Còn thiếu: ${deficitStr}`;
      } else if (isDhaEpa || evalRes.deltaToTarget === 0) {
        bottomLeftText = isPartial
          ? 'Đạt nhu cầu khuyến nghị (trên DL đã biết)'
          : 'Đạt nhu cầu khuyến nghị';
      } else {
        const overStr = formatMicronutrientAmount(evalRes.deltaToTarget, evalRes.unitShort);
        bottomLeftText = isPartial
          ? `Vượt mốc (trên DL đã biết): +${overStr}`
          : `Vượt mốc: +${overStr}`;
      }
    }

    cards.push({
      id: `efa-${efa.id}`,
      kind: 'fatty_acid',
      name: efa.labelVi,
      unit: evalRes.unitShort,
      hasEstimatedData: false,
      hasUserEnteredData: false,
      subtitleLine,
      coverageState: coverage.coverageState,
      coveredItemCount: evalRes.coveredCount,
      totalItemCount: evalRes.totalItemsCount,
      coverageText: coverage.coverageText,
      valueDisplay: evalRes.totalDisplay,
      percentDisplay,
      barFillPct,
      bottomLeftText,
      sourceText: `Nguồn: ${sourceCitation}`,
      visualStyle: evalRes.visualStyle,
    });
  }

  // 4B. Tracked Vitamins & Minerals (ALL tracked items — no 8-card truncation)
  const vddComparison =
    referenceStandard === 'vdd2025' && todayDiary && todayMicronutrientSummary
      ? compareDailyIntakeWithVdd2025(
          todayDiary,
          todayMicronutrientSummary,
          profile,
          allFoods,
          { ironBioavailability, zincAbsorption }
        )
      : null;

  for (const nid of trackedMicronutrientIds) {
    const def = MICRONUTRIENT_DEFINITION_MAP[nid];
    if (!def) continue;
    const isSodium = nid === 'sodium';

    if (referenceStandard === 'vdd2025') {
      const cmp = vddComparison?.items.find((x) => x.nutrientId === nid);
      const target = cmp?.vddTarget ?? vddRec.trackedMicronutrients[nid];
      if (!target) continue;

      const totalKnown = cmp ? cmp.totalKnown : null;
      const coveredCount = cmp ? cmp.coveredItemCount : 0;
      const totalCount = cmp ? cmp.totalItemCount : 0;
      const coverage = buildCoverageInfo(coveredCount, totalCount);
      const isPartial = coverage.coverageState === 'partial';

      const exactPct =
        eligibleForReferences && totalKnown !== null && target.targetValue > 0
          ? cmp?.exactPercentOfVdd ?? (totalKnown / target.targetValue) * 100
          : null;
      const displayPctText = exactPct !== null ? formatExactDisplayPercent(exactPct) : null;
      const status =
        cmp?.status ?? (!eligibleForReferences ? 'reference_disabled' : 'no_entries');

      const visualStyle = resolveDailyIntakeVisualStyle({
        percentOfTarget: exactPct,
        status,
        isLimitNutrient: isSodium,
        totalKnown,
        targetValue: eligibleForReferences ? target.targetValue : null,
      });

      const sourceCitation = formatShortSourceCitation(target.sourceLabel ?? target.tableRef);
      const subtitleLine = !eligibleForReferences
        ? refEligibility.cardDisabledSubtitle
        : isSodium
        ? `Giới hạn khuyến nghị: < ${target.targetValue.toLocaleString('vi-VN')} ${target.unit}`
        : `Nhu cầu khuyến nghị: ${target.targetValue.toLocaleString('vi-VN')} ${target.unit}`;

      const valueDisplay =
        totalKnown !== null
          ? formatMicronutrientAmount(totalKnown, target.unit)
          : totalCount === 0
          ? '—'
          : 'Chưa có DL';

      const percentDisplay =
        eligibleForReferences && displayPctText !== null && !isSodium
          ? `${displayPctText}%`
          : null;

      let barFillPct: number | null = null;
      if (eligibleForReferences && totalKnown !== null) {
        if (isSodium && target.targetValue > 0) {
          barFillPct = Math.min(100, (totalKnown / target.targetValue) * 100);
        } else if (exactPct !== null) {
          barFillPct = exactPct > 0 ? Math.max(4, Math.min(100, exactPct)) : 0;
        }
      }

      let bottomLeftText = 'Chưa có dữ liệu hôm nay';
      if (!eligibleForReferences) {
        bottomLeftText =
          totalKnown !== null
            ? 'Đã ghi nhận (tắt mốc tự động)'
            : totalCount === 0
            ? 'Chưa có dữ liệu hôm nay'
            : 'Không có dữ liệu công bố (tắt mốc tự động)';
      } else if (totalCount === 0) {
        bottomLeftText = 'Chưa có dữ liệu hôm nay';
      } else if (totalKnown === null) {
        bottomLeftText = 'Không có dữ liệu công bố';
      } else if (isSodium) {
        bottomLeftText = formatSodiumStatusText({
          totalKnown,
          limitVal: target.targetValue,
          unit: target.unit,
          status,
          coveredCount,
          totalCount,
        });
      } else if (cmp && cmp.deltaToTarget !== null) {
        if (cmp.deltaToTarget < 0) {
          const deficitStr = formatMicronutrientAmount(Math.abs(cmp.deltaToTarget), target.unit);
          bottomLeftText = isPartial
            ? `Còn thiếu (trên DL đã biết): ${deficitStr}`
            : `Còn thiếu: ${deficitStr}`;
        } else if (cmp.deltaToTarget === 0) {
          bottomLeftText = isPartial
            ? 'Đạt nhu cầu khuyến nghị (trên DL đã biết)'
            : 'Đạt nhu cầu khuyến nghị';
        } else {
          const overStr = formatMicronutrientAmount(cmp.deltaToTarget, target.unit);
          bottomLeftText = isPartial
            ? `Vượt mốc (trên DL đã biết): +${overStr}`
            : `Vượt mốc: +${overStr}`;
        }
      }

      cards.push({
        id: nid,
        kind: 'micronutrient',
        name: def.labelVi,
        unit: target.unit,
        hasEstimatedData: Boolean(cmp?.baseSummary.hasEstimatedData),
        hasUserEnteredData: Boolean(cmp?.baseSummary.hasUserEnteredData),
        subtitleLine,
        coverageState: coverage.coverageState,
        coveredItemCount: coveredCount,
        totalItemCount: totalCount,
        coverageText: coverage.coverageText,
        valueDisplay,
        percentDisplay,
        barFillPct,
        bottomLeftText,
        sourceText: `Nguồn: ${sourceCitation}`,
        visualStyle,
      });
    } else {
      // NASEM DRI / WHO mode
      const item = todayMicronutrientSummary?.items.find((x) => x.nutrient.id === nid);
      const totalKnown = item ? item.totalKnown : null;
      const coveredCount = item ? item.coveredItemCount : 0;
      const totalCount = item ? item.totalItemCount : 0;
      const coverage = buildCoverageInfo(coveredCount, totalCount);
      const isPartial = coverage.coverageState === 'partial';

      const targetRef = item?.targetRef ?? null;
      const targetVal = targetRef?.value ?? null;
      const exactPct =
        eligibleForReferences && totalKnown !== null && targetVal !== null && targetVal > 0
          ? (totalKnown / targetVal) * 100
          : null;
      const displayPctText = exactPct !== null ? formatExactDisplayPercent(exactPct) : null;
      const status =
        item?.status ?? (!eligibleForReferences ? 'reference_disabled' : 'no_entries');

      const visualStyle = resolveDailyIntakeVisualStyle({
        percentOfTarget: exactPct,
        status,
        isLimitNutrient: isSodium,
        totalKnown,
        targetValue: eligibleForReferences ? targetVal : null,
      });

      const rawNasemSource = targetRef
        ? DATA_SOURCE_MAP_V3[targetRef.sourceId]?.title ?? targetRef.sourceId
        : 'NASEM DRI (2019)';
      const sourceCitation = formatShortSourceCitation(rawNasemSource);
      const subtitleLine = !eligibleForReferences
        ? refEligibility.cardDisabledSubtitle
        : targetRef && targetVal !== null
        ? isSodium
          ? `Giới hạn khuyến nghị: < ${targetVal.toLocaleString('vi-VN')} ${def.unit}`
          : `Nhu cầu khuyến nghị: ${targetVal.toLocaleString('vi-VN')} ${def.unit}`
        : 'Chưa có mốc tham chiếu';

      const valueDisplay =
        totalKnown !== null
          ? formatMicronutrientAmount(totalKnown, def.unit)
          : totalCount === 0
          ? '—'
          : 'Chưa có DL';

      const percentDisplay =
        eligibleForReferences && displayPctText !== null && !isSodium
          ? `${displayPctText}%`
          : null;

      let barFillPct: number | null = null;
      if (eligibleForReferences && totalKnown !== null && targetVal !== null && targetVal > 0) {
        if (isSodium) {
          barFillPct = Math.min(100, (totalKnown / targetVal) * 100);
        } else if (exactPct !== null) {
          barFillPct = exactPct > 0 ? Math.max(4, Math.min(100, exactPct)) : 0;
        }
      }

      let bottomLeftText = 'Chưa có dữ liệu hôm nay';
      if (!eligibleForReferences) {
        bottomLeftText =
          totalKnown !== null
            ? 'Đã ghi nhận (tắt mốc tự động)'
            : totalCount === 0
            ? 'Chưa có dữ liệu hôm nay'
            : 'Không có dữ liệu công bố (tắt mốc tự động)';
      } else if (totalCount === 0) {
        bottomLeftText = 'Chưa có dữ liệu hôm nay';
      } else if (totalKnown === null) {
        bottomLeftText = 'Không có dữ liệu công bố';
      } else if (isSodium && targetVal !== null) {
        bottomLeftText = formatSodiumStatusText({
          totalKnown,
          limitVal: targetVal,
          unit: def.unit,
          status,
          coveredCount,
          totalCount,
        });
      } else if (targetVal !== null) {
        const delta = Math.round((totalKnown - targetVal) * 100) / 100;
        if (delta < 0) {
          const deficitStr = formatMicronutrientAmount(Math.abs(delta), def.unit);
          bottomLeftText = isPartial
            ? `Còn thiếu (trên DL đã biết): ${deficitStr}`
            : `Còn thiếu: ${deficitStr}`;
        } else if (delta === 0) {
          bottomLeftText = isPartial
            ? 'Đạt nhu cầu khuyến nghị (trên DL đã biết)'
            : 'Đạt nhu cầu khuyến nghị';
        } else {
          const overStr = formatMicronutrientAmount(delta, def.unit);
          bottomLeftText = isPartial
            ? `Vượt mốc (trên DL đã biết): +${overStr}`
            : `Vượt mốc: +${overStr}`;
        }
      }

      cards.push({
        id: nid,
        kind: 'micronutrient',
        name: def.labelVi,
        unit: def.unit,
        hasEstimatedData: Boolean(item?.hasEstimatedData),
        hasUserEnteredData: Boolean(item?.hasUserEnteredData),
        subtitleLine,
        coverageState: coverage.coverageState,
        coveredItemCount: coveredCount,
        totalItemCount: totalCount,
        coverageText: coverage.coverageText,
        valueDisplay,
        percentDisplay,
        barFillPct,
        bottomLeftText,
        sourceText: `Nguồn: ${sourceCitation}`,
        visualStyle,
      });
    }
  }

  return {
    header: {
      logoPath: LYNA_PHARMTECH_LOGO_PATH,
      title: 'BÁO CÁO TỔNG QUAN DINH DƯỠNG CÁ NHÂN',
      subtitle: `LYNA NUTRITION ${APP_VERSION_TAG} · Lyna Pharmtech`,
      exportedAtLabel: formatDateTimeVi(exportedAt),
      diaryDateLabel: formatIsoDateVi(todayDiary?.date),
    },
    profileBlock: {
      name: profile.name?.trim() || 'Khách hàng',
      ageText:
        profile.age < 19 &&
        profile.ageExtraMonths !== null &&
        profile.ageExtraMonths !== undefined
          ? `${profile.age} tuổi ${profile.ageExtraMonths} tháng (${Math.floor(profile.age) * 12 + profile.ageExtraMonths} tháng)`
          : `${profile.age} tuổi`,
      sexText: profile.biologicalSex === 'male' ? 'Nam' : 'Nữ',
      heightText: `${profile.heightCm} cm`,
      currentWeightText: `${profile.weightKg} kg`,
      targetWeightText: `${profile.targetWeightKg} kg`,
      bodyFatText:
        profile.bodyFatPercent != null && profile.bodyFatPercent > 0
          ? `${profile.bodyFatPercent}%`
          : null,
      waistText:
        profile.waistCm != null && profile.waistCm > 0 ? `${profile.waistCm} cm` : null,
      healthStatusText: formatSpecialConditionText(
        profile.specialCondition,
        profile.pregnancyTrimester,
        profile.fluidOrElectrolyteRestriction
      ),
      activityText: `${activityMeta.label} (${profile.workoutsPerWeek} buổi/tuần)`,
      goalText: `${goalMeta?.label ?? 'Duy trì cân nặng'}${selectedRateText}`,
      allergyLabels,
      excludedFoodNames,
    },
    energyAndBmiBlock: {
      isPediatricBmi,
      showInternationalBmi: effectiveShowInternationalBmi,
      bmiCard: {
        title: 'Chỉ số BMI',
        value: String(plan.bmi.value),
        unit: 'kg/m²',
        asianLabel: plan.bmi.asianLabel,
        globalLabel: plan.bmi.globalLabel,
        pediatricSubtitle: isPediatricBmi
          ? pedEval?.status === 'evaluated'
            ? `${pedEval.categoryLabel} · ${pedEval.zScoreDisplay} · ${pedEval.zScoreBandLabel} (${pedEval.ageMonths} tháng)`
            : 'Chưa đủ dữ liệu tháng tuổi để phân loại BMI theo tuổi & giới tính'
          : undefined,
        badgeText: isPediatricBmi
          ? pedEval?.status === 'evaluated'
            ? `BMI theo tuổi · ${pedEval.categoryLabel}`
            : 'Chưa đủ dữ liệu tháng tuổi'
          : plan.bmi.asianCategory === 'normal'
          ? 'Chuẩn châu Á'
          : 'Lưu ý châu Á',
        isNormalAsian: isPediatricBmi
          ? pedEval?.status === 'evaluated' && pedEval.tone === 'normal'
          : plan.bmi.asianCategory === 'normal',
      },
      restingEnergyCard: {
        title: 'Năng lượng lúc nghỉ',
        value: formatNumber(plan.ree.kcal),
        unit: 'kcal/ngày',
        subtitle: `Công thức ${plan.ree.formulaName}`,
      },
      dailyExpenditureCard: {
        title: 'Năng lượng tiêu hao mỗi ngày',
        value: formatNumber(plan.tdee.kcal),
        unit: 'kcal/ngày',
        subtitle: isChildVdd
          ? `Năng lượng tham khảo · Nguồn: ${VDD_2025_FULL_NAME}`
          : `Hệ số vận động x${plan.tdee.activityFactor}`,
      },
      targetEnergyCard: {
        title: 'Năng lượng mục tiêu',
        value: formatNumber(plan.energy.targetKcal),
        unit: 'kcal/ngày',
        subtitle: `Chênh lệch: ${formatSignedKcal(plan.energy.deltaKcal)} (${plan.energy.deltaPercent}%)`,
        badgeText: goalMeta?.label ?? 'Mục tiêu',
      },
      bmiBar: {
        isPediatric: isPediatricBmi,
        pediatricStatus: pedEval?.status,
        isUnder5: plan.bmi.evaluationMode === 'pediatric_under5',
        title: isPediatricBmi
          ? pedEval?.status === 'evaluated'
            ? 'Thanh phân loại BMI theo tuổi và giới tính (Z-score / BAZ)'
            : 'Đánh giá BMI theo tuổi và giới tính (Chưa đủ dữ liệu tháng tuổi)'
          : effectiveShowInternationalBmi
          ? 'Thanh phân loại BMI (Chuẩn châu Á & Quốc tế)'
          : 'Thanh phân loại BMI (Chuẩn châu Á)',
        value: plan.bmi.value,
        markerPct,
        markerLabel:
          isPediatricBmi && pedEval?.status === 'evaluated' && pedEval.zScoreDisplay
            ? `${fmtBmiVi1(plan.bmi.value)} (${pedEval.zScoreDisplay})`
            : String(plan.bmi.value),
        asianRangeText:
          !isPediatricBmi && plan.bmi.healthyWeightRangeAsianKg
            ? `${plan.bmi.healthyWeightRangeAsianKg.min}–${plan.bmi.healthyWeightRangeAsianKg.max} kg`
            : null,
        globalRangeText:
          !isPediatricBmi && plan.bmi.healthyWeightRangeGlobalKg
            ? `${plan.bmi.healthyWeightRangeGlobalKg.min}–${plan.bmi.healthyWeightRangeGlobalKg.max} kg`
            : null,
        asianLabel: plan.bmi.asianLabel,
        globalLabel: plan.bmi.globalLabel,
        pediatricMetaLine:
          isPediatricBmi && pedEval?.status === 'evaluated'
            ? `Phương pháp: ${pedEval.methodLabel} · Tuổi đối chiếu: ${pedEval.ageMonths} tháng · Giới tính: ${pedEval.sex === 'male' ? 'Nam' : 'Nữ'}`
            : undefined,
        pediatricClassification:
          isPediatricBmi && pedEval?.status === 'evaluated'
            ? pedEval.categoryDetailLabel
            : undefined,
        pediatricZBand:
          isPediatricBmi && pedEval?.status === 'evaluated'
            ? `${pedEval.zScoreBandLabel} (${pedEval.zScoreDisplay})`
            : undefined,
        pediatricSource: isPediatricBmi && pedEval ? pedEval.sourceCitation : undefined,
        pediatricReferenceSource: isPediatricBmi && pedEval ? pedEval.referenceSource : undefined,
        pediatricMissingMessage:
          isPediatricBmi && pedEval?.status === 'insufficient_data'
            ? pedEval.missingDataMessage
            : undefined,
        pediatricSdTicks,
      },
    },
    macroBlock: {
      isCustomRatio: Boolean(profile.macroOverride),
      totalTargetKcal: plan.energy.targetKcal,
      items: macroItems,
    },
    micronutrientBlock: {
      referenceStandard,
      referenceStandardLabel:
        referenceStandard === 'vdd2025' ? VDD_2025_FULL_NAME : 'NASEM DRI / WHO',
      eligibleForReferences,
      ineligibleReason: refEligibility.sectionNote,
      hasDiaryEntriesToday,
      trackedMicronutrientCount: trackedMicronutrientIds.length,
      trackedFattyAcidCount: visibleEfas.length,
      cards,
    },
  };
}

/**
 * Generates clean standalone A4 portrait HTML for printing / saving the Overview PDF.
 * Uses the exact same `OverviewPdfModel` rendered by `OverviewPdfPreviewModal`.
 */
export function buildOverviewPrintHtml(
  model: OverviewPdfModel,
  logoAbsoluteUrl?: string
): string {
  const logoSrc = logoAbsoluteUrl ?? model.header.logoPath;
  const p = model.profileBlock;
  const e = model.energyAndBmiBlock;
  const m = model.macroBlock;
  const micro = model.micronutrientBlock;

  const profileRows: Array<{ label: string; value: string }> = [
    { label: 'Họ tên', value: p.name },
    { label: 'Tuổi & Giới tính', value: `${p.ageText} · ${p.sexText}` },
    { label: 'Chiều cao', value: p.heightText },
    { label: 'Cân nặng hiện tại', value: p.currentWeightText },
    { label: 'Cân nặng mong muốn', value: p.targetWeightText },
  ];
  if (p.bodyFatText) profileRows.push({ label: 'Tỷ lệ mỡ cơ thể', value: p.bodyFatText });
  if (p.waistText) profileRows.push({ label: 'Vòng eo', value: p.waistText });
  profileRows.push({ label: 'Tình trạng sức khỏe', value: p.healthStatusText });
  profileRows.push({ label: 'Mức độ vận động', value: p.activityText });
  profileRows.push({ label: 'Mục tiêu dinh dưỡng', value: p.goalText });

  const hasAllergyOrExclusions = p.allergyLabels.length > 0 || p.excludedFoodNames.length > 0;
  if (hasAllergyOrExclusions) {
    const parts: string[] = [];
    if (p.allergyLabels.length > 0) parts.push(p.allergyLabels.join(', '));
    if (p.excludedFoodNames.length > 0) {
      parts.push(`Loại trừ: ${p.excludedFoodNames.join(', ')}`);
    }
    profileRows.push({ label: 'Dị ứng & Chế độ ăn', value: parts.join(' · ') });
  }

  const profileGridHtml = profileRows
    .map(
      (row) => `
        <div class="profile-cell">
          <div class="profile-label">${escapeHtml(row.label)}</div>
          <div class="profile-value">${escapeHtml(row.value)}</div>
        </div>`
    )
    .join('');

  const bmiSubLines = e.isPediatricBmi
    ? escapeHtml(e.bmiCard.pediatricSubtitle ?? e.bmiCard.asianLabel)
    : e.showInternationalBmi
    ? `Chuẩn châu Á: ${escapeHtml(e.bmiCard.asianLabel)}<br/>Quốc tế: ${escapeHtml(e.bmiCard.globalLabel)}`
    : `Chuẩn châu Á: ${escapeHtml(e.bmiCard.asianLabel)}`;

  const bmiBoxHtml = e.bmiBar.isPediatric
    ? e.bmiBar.pediatricStatus === 'evaluated'
      ? (() => {
          const segHtml = e.bmiBar.isUnder5
            ? `
              <div style="width:7.14%;background:#C76C58;"></div>
              <div style="width:14.29%;background:#E5AD52;"></div>
              <div style="width:42.86%;background:#54A987;"></div>
              <div style="width:14.29%;background:#DDA649;"></div>
              <div style="width:14.29%;background:#E0864B;"></div>
              <div style="width:7.14%;background:#C76C58;"></div>`
            : `
              <div style="width:7.14%;background:#C76C58;"></div>
              <div style="width:14.29%;background:#E5AD52;"></div>
              <div style="width:42.86%;background:#54A987;"></div>
              <div style="width:14.29%;background:#DDA649;"></div>
              <div style="width:21.43%;background:#C76C58;"></div>`;
          const ticksHtml = (e.bmiBar.pediatricSdTicks ?? [])
            .map(
              (t) =>
                `<div style="text-align:center;"><div style="font-weight:700;color:#475569;">${escapeHtml(t.sd)}</div><div style="color:#64748b;">${escapeHtml(t.val)}</div></div>`
            )
            .join('');
          return `
    <div class="bmi-box">
      <div class="bmi-head">
        <div>
          <div class="bmi-title">${escapeHtml(e.bmiBar.title)}</div>
          <div class="bmi-range">${escapeHtml(e.bmiBar.pediatricMetaLine ?? '')}</div>
        </div>
        <div class="bmi-big">${e.bmiBar.value} <span style="font-size:10px;font-weight:500;color:#64748b;">kg/m²</span></div>
      </div>
      <div class="bmi-track-wrap">
        <div class="bmi-marker" style="left:${e.bmiBar.markerPct}%;">
          <div class="bmi-marker-pill">${escapeHtml(e.bmiBar.markerLabel ?? String(e.bmiBar.value))}</div>
          <div class="bmi-marker-line"></div>
        </div>
        <div class="bmi-bar">${segHtml}</div>
        <div style="display:grid;grid-template-columns:repeat(7,minmax(0,1fr));gap:4px;margin-top:5px;font-size:8.5px;">${ticksHtml}</div>
      </div>
      <div class="bmi-class-grid two-cols">
        <div class="bmi-class-pill"><span>Đánh giá: </span><strong>${escapeHtml(e.bmiBar.pediatricClassification ?? '')}</strong></div>
        <div class="bmi-class-pill"><span>Khoảng Z-score: </span><strong>${escapeHtml(e.bmiBar.pediatricZBand ?? '')}</strong></div>
      </div>
      ${
        e.bmiBar.pediatricReferenceSource
          ? `<div style="margin-top:6px;font-size:8.2px;color:#64748b;line-height:1.45;">
        <div><strong>Hướng dẫn đánh giá:</strong> ${escapeHtml(e.bmiBar.pediatricReferenceSource.assessmentGuideline)}</div>
        <div><strong>Bảng tham chiếu:</strong> ${escapeHtml(e.bmiBar.pediatricReferenceSource.referenceTable)}</div>
        <div><strong>Tham số tính Z-score:</strong> ${escapeHtml(e.bmiBar.pediatricReferenceSource.calculationDataset)}</div>
      </div>`
          : `<div style="margin-top:6px;font-size:8.5px;color:#64748b;"><strong>Nguồn:</strong> ${escapeHtml(e.bmiBar.pediatricSource ?? '')}</div>`
      }
    </div>`;
        })()
      : `
    <div class="bmi-box" style="border-color:#E5AD52;">
      <div class="bmi-head">
        <div>
          <div class="bmi-title">${escapeHtml(e.bmiBar.title)}</div>
          <div class="bmi-range">Không áp dụng ngưỡng BMI người trưởng thành (18,5 / 23 / 27,5).</div>
        </div>
        <div class="bmi-big">${e.bmiBar.value} <span style="font-size:10px;font-weight:500;color:#64748b;">kg/m²</span></div>
      </div>
      <div style="background:#faefdc;border:1px solid #E5AD52;border-radius:8px;padding:7px 10px;font-size:9.5px;color:#7a500d;margin-top:4px;">
        ${escapeHtml(e.bmiBar.pediatricMissingMessage ?? '')}
      </div>
      <div style="margin-top:6px;font-size:8.5px;color:#64748b;"><strong>Nguồn chuẩn dự kiến:</strong> ${escapeHtml(e.bmiBar.pediatricSource ?? '')}</div>
    </div>`
    : (() => {
        const bmiRangeHtml = e.showInternationalBmi
          ? `Khoảng cân nặng tham chiếu (BMI 18.5–22.9 châu Á): <strong>${escapeHtml(e.bmiBar.asianRangeText ?? '')}</strong> | Quốc tế (18.5–24.9): <strong>${escapeHtml(e.bmiBar.globalRangeText ?? '')}</strong>`
          : `Khoảng cân nặng tham chiếu (BMI 18.5–22.9 châu Á): <strong>${escapeHtml(e.bmiBar.asianRangeText ?? '')}</strong>`;
        const bmiClassGridHtml = e.showInternationalBmi
          ? `
      <div class="bmi-class-grid two-cols">
        <div class="bmi-class-pill"><span>Ngưỡng châu Á (WHO 2004): </span><strong>${escapeHtml(e.bmiBar.asianLabel)}</strong></div>
        <div class="bmi-class-pill"><span>Ngưỡng quốc tế (WHO): </span><strong>${escapeHtml(e.bmiBar.globalLabel)}</strong></div>
      </div>`
          : `
      <div class="bmi-class-grid one-col">
        <div class="bmi-class-pill"><span>Ngưỡng châu Á (WHO 2004): </span><strong>${escapeHtml(e.bmiBar.asianLabel)}</strong></div>
      </div>`;
        return `
    <div class="bmi-box">
      <div class="bmi-head">
        <div>
          <div class="bmi-title">${escapeHtml(e.bmiBar.title)}</div>
          <div class="bmi-range">${bmiRangeHtml}</div>
        </div>
        <div class="bmi-big">${e.bmiBar.value} <span style="font-size:10px;font-weight:500;color:#64748b;">kg/m²</span></div>
      </div>
      <div class="bmi-track-wrap">
        <div class="bmi-marker" style="left:${e.bmiBar.markerPct}%;">
          <div class="bmi-marker-pill">${e.bmiBar.value}</div>
          <div class="bmi-marker-line"></div>
        </div>
        <div class="bmi-bar">
          <div style="width:22.5%;background:#4D86C5;"></div>
          <div style="width:22.5%;background:#54A987;"></div>
          <div style="width:22.5%;background:#DDA649;"></div>
          <div style="width:32.5%;background:#C76C58;"></div>
        </div>
        <div class="bmi-ticks">
          <span>14</span><span>18.5</span><span>23.0</span><span>27.5</span><span>34+</span>
        </div>
      </div>
      ${bmiClassGridHtml}
    </div>`;
      })();

  const macroBarHtml = m.items
    .map(
      (item) =>
        `<div style="width:${item.percent}%;background:${item.color};height:100%;"></div>`
    )
    .join('');

  const macroCardsHtml = m.items
    .map(
      (item) => `
        <div class="macro-card" style="background:${item.softBg};border-color:${item.color}33;">
          <div class="macro-title" style="color:${item.color};">${escapeHtml(item.label)}</div>
          <div class="macro-grams">${item.grams} <span>g/ngày</span></div>
          <div class="macro-meta">${formatNumber(item.kcal)} kcal/ngày · ${item.percent}%</div>
          <div class="macro-note">${escapeHtml(item.note)}</div>
        </div>`
    )
    .join('');

  const microCardsHtml =
    micro.cards.length === 0
      ? `<div class="empty-box">Chưa chọn Vitamin, Khoáng chất hoặc Axit béo nào trong bộ lọc hiện tại.</div>`
      : `<div class="micro-grid">${micro.cards
          .map((card) => {
            const vs = card.visualStyle;
            const badgesHtml = [
              `<span class="unit-pill">${escapeHtml(card.unit)}</span>`,
              card.hasUserEnteredData
                ? `<span class="tag-pill tag-user">Người dùng nhập</span>`
                : '',
              card.hasEstimatedData
                ? `<span class="tag-pill tag-est">Có ước tính</span>`
                : '',
            ].join('');

            const pctHtml = card.percentDisplay
              ? `<div class="micro-pct" style="color:${vs.percentText};">${escapeHtml(card.percentDisplay)}</div>`
              : '';

            const barHtml =
              card.barFillPct !== null
                ? `<div class="micro-bar-track" style="background:${vs.barTrackBg};">
                     <div class="micro-bar-fill" style="width:${card.barFillPct}%;background:${vs.barFillBackground};"></div>
                   </div>`
                : `<div class="micro-bar-track" style="background:#f1f5f9;"></div>`;

            const coverageHtml = card.coverageText
              ? `<div class="micro-cov micro-cov-${card.coverageState}">${escapeHtml(card.coverageText)}</div>`
              : '';

            return `
              <div class="micro-card">
                <div class="micro-top">
                  <div class="micro-left">
                    <div class="micro-name-row">
                      <span class="micro-name">${escapeHtml(card.name)}</span>
                      ${badgesHtml}
                    </div>
                    <div class="micro-sub">${escapeHtml(card.subtitleLine)}</div>
                    ${coverageHtml}
                  </div>
                  <div class="micro-right">
                    <div class="micro-val" style="background:${vs.valueBg};color:${vs.valueText};">${escapeHtml(card.valueDisplay)}</div>
                    ${pctHtml}
                  </div>
                </div>
                ${barHtml}
                <div class="micro-foot">
                  <span>${escapeHtml(card.bottomLeftText)}</span>
                  <span class="micro-source">${escapeHtml(card.sourceText)}</span>
                </div>
              </div>`;
          })
          .join('')}</div>`;

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <title>Báo cáo Tổng quan Dinh dưỡng - ${escapeHtml(p.name)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 10mm 11mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    body {
      margin: 0;
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      color: #0f172a;
      background: #ffffff;
      font-size: 11px;
      line-height: 1.4;
    }
    .doc-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 14px;
      padding-bottom: 10px;
      border-bottom: 2px solid #176B57;
      margin-bottom: 12px;
    }
    .brand-left {
      display: flex;
      align-items: center;
      gap: 12px;
    }
    .brand-logo {
      width: 64px;
      height: 50px;
      object-fit: contain;
      flex-shrink: 0;
    }
    .doc-title {
      margin: 0;
      font-size: 15px;
      font-weight: 800;
      color: #176B57;
      letter-spacing: 0.3px;
    }
    .doc-sub {
      margin: 2px 0 0;
      font-size: 10px;
      color: #475569;
      font-weight: 600;
    }
    .doc-meta {
      text-align: right;
      font-size: 9.5px;
      color: #64748b;
    }
    .section {
      margin-bottom: 12px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .section-flow {
      margin-bottom: 12px;
    }
    .section-heading {
      font-size: 11.5px;
      font-weight: 700;
      color: #176B57;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      margin: 0 0 7px;
      padding-left: 8px;
      border-left: 3px solid #176B57;
    }
    .profile-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 6px;
      background: #f8fafc;
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 8px 10px;
    }
    .profile-cell {
      padding: 3px 4px;
    }
    .profile-label {
      font-size: 9px;
      color: #64748b;
      text-transform: uppercase;
      font-weight: 600;
    }
    .profile-value {
      font-size: 10.5px;
      font-weight: 700;
      color: #0f172a;
      margin-top: 1px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 8px;
    }
    .kpi-card {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 8px 10px;
      background: #ffffff;
    }
    .kpi-title {
      font-size: 9px;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
    }
    .kpi-val {
      font-size: 15px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 4px;
      line-height: 1.2;
    }
    .kpi-val.small-text {
      font-size: 10.5px;
    }
    .kpi-unit {
      font-size: 9.5px;
      font-weight: 500;
      color: #64748b;
      margin-left: 2px;
    }
    .kpi-sub {
      font-size: 9px;
      color: #475569;
      margin-top: 4px;
    }
    .kpi-badge {
      display: inline-block;
      margin-top: 4px;
      padding: 1.5px 6px;
      border-radius: 999px;
      font-size: 8.5px;
      font-weight: 700;
      background: #e6f4ef;
      color: #176B57;
    }
    .kpi-badge.warn {
      background: #faefdc;
      color: #8c5d12;
    }
    .bmi-box {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 9px 11px;
      background: #ffffff;
    }
    .bmi-head {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
      margin-bottom: 6px;
    }
    .bmi-title {
      font-size: 11px;
      font-weight: 700;
      color: #0f172a;
    }
    .bmi-range {
      font-size: 9.5px;
      color: #475569;
      margin-top: 2px;
    }
    .bmi-big {
      font-size: 14px;
      font-weight: 800;
      color: #176B57;
      white-space: nowrap;
    }
    .bmi-track-wrap {
      position: relative;
      padding-top: 22px;
      padding-bottom: 3px;
    }
    .bmi-marker {
      position: absolute;
      top: 0;
      transform: translateX(-50%);
      display: flex;
      flex-direction: column;
      align-items: center;
    }
    .bmi-marker-pill {
      background: #176B57;
      color: #ffffff;
      font-size: 9px;
      font-weight: 700;
      padding: 1px 6px;
      border-radius: 4px;
      white-space: nowrap;
    }
    .bmi-marker-line {
      width: 2px;
      height: 8px;
      background: #176B57;
    }
    .bmi-bar {
      height: 10px;
      width: 100%;
      border-radius: 999px;
      overflow: hidden;
      display: flex;
    }
    .bmi-ticks {
      display: flex;
      justify-content: space-between;
      font-size: 9px;
      color: #64748b;
      margin-top: 3px;
    }
    .bmi-class-grid {
      display: grid;
      gap: 6px;
      margin-top: 7px;
    }
    .bmi-class-grid.one-col {
      grid-template-columns: 1fr;
    }
    .bmi-class-grid.two-cols {
      grid-template-columns: 1fr 1fr;
    }
    .bmi-class-pill {
      background: #F3F6F5;
      border-radius: 7px;
      padding: 5px 8px;
      font-size: 9.5px;
      color: #334155;
    }
    .macro-bar {
      height: 9px;
      width: 100%;
      border-radius: 999px;
      overflow: hidden;
      display: flex;
      margin-bottom: 8px;
    }
    .macro-grid {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 8px;
    }
    .macro-card {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 8px 10px;
    }
    .macro-title {
      font-size: 9.5px;
      font-weight: 700;
      text-transform: uppercase;
    }
    .macro-grams {
      font-size: 16px;
      font-weight: 800;
      color: #0f172a;
      margin-top: 3px;
    }
    .macro-grams span {
      font-size: 10px;
      font-weight: 600;
      color: #475569;
    }
    .macro-meta {
      font-size: 9.5px;
      font-weight: 600;
      color: #334155;
      margin-top: 2px;
    }
    .macro-note {
      font-size: 9px;
      color: #64748b;
      margin-top: 2px;
    }
    .micro-meta-note {
      font-size: 9.5px;
      color: #475569;
      margin: 0 0 7px;
    }
    .micro-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 8px;
    }
    .micro-card {
      border: 1px solid #e2e8f0;
      border-radius: 10px;
      padding: 8px 10px;
      background: #ffffff;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .micro-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 8px;
    }
    .micro-left {
      min-width: 0;
      flex: 1;
    }
    .micro-name-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 4px;
    }
    .micro-name {
      font-size: 11px;
      font-weight: 700;
      color: #0f172a;
    }
    .unit-pill {
      font-size: 8.5px;
      font-weight: 600;
      padding: 1px 5px;
      border-radius: 4px;
      background: #F3F6F5;
      color: #475569;
    }
    .tag-pill {
      font-size: 8px;
      font-weight: 700;
      padding: 1px 5px;
      border-radius: 4px;
    }
    .tag-est {
      background: #faefdc;
      color: #8c5d12;
    }
    .tag-user {
      background: #e6f0fa;
      color: #376ba6;
    }
    .micro-sub {
      font-size: 9px;
      color: #64748b;
      margin-top: 2px;
    }
    .micro-cov {
      display: inline-block;
      margin-top: 3px;
      padding: 1px 6px;
      border-radius: 4px;
      font-size: 8px;
      font-weight: 600;
    }
    .micro-cov-full {
      background: #EDF7F2;
      color: #156955;
    }
    .micro-cov-partial {
      background: #faefdc;
      color: #8c5d12;
    }
    .micro-cov-none {
      background: #f1f5f9;
      color: #475569;
    }
    .micro-right {
      text-align: right;
      flex-shrink: 0;
    }
    .micro-val {
      display: inline-block;
      font-size: 11.5px;
      font-weight: 800;
      padding: 1.5px 6px;
      border-radius: 6px;
    }
    .micro-pct {
      font-size: 9px;
      font-weight: 700;
      margin-top: 2px;
    }
    .micro-bar-track {
      height: 7px;
      width: 100%;
      border-radius: 999px;
      overflow: hidden;
      margin: 6px 0 4px;
    }
    .micro-bar-fill {
      height: 100%;
      border-radius: 999px;
    }
    .micro-foot {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 6px;
      font-size: 8.5px;
      color: #64748b;
    }
    .micro-source {
      text-align: right;
    }
    .empty-box {
      border: 1px dashed #cbd5e1;
      border-radius: 10px;
      padding: 12px;
      text-align: center;
      color: #64748b;
      font-size: 10px;
    }
    .doc-footer {
      margin-top: 12px;
      padding-top: 7px;
      border-top: 1px solid #e2e8f0;
      font-size: 8.5px;
      color: #64748b;
      text-align: center;
    }
  </style>
</head>
<body>
  <header class="doc-header">
    <div class="brand-left">
      <img src="${escapeHtml(logoSrc)}" alt="Lyna Pharmtech" class="brand-logo" />
      <div>
        <h1 class="doc-title">${escapeHtml(model.header.title)}</h1>
        <p class="doc-sub">${escapeHtml(model.header.subtitle)}</p>
      </div>
    </div>
    <div class="doc-meta">
      <div>Ngày xuất: <strong>${escapeHtml(model.header.exportedAtLabel)}</strong></div>
      ${
        model.header.diaryDateLabel
          ? `<div>Nhật ký đối chiếu: <strong>${escapeHtml(model.header.diaryDateLabel)}</strong></div>`
          : ''
      }
    </div>
  </header>

  <section class="section">
    <h2 class="section-heading">1. Thông tin hồ sơ cá nhân</h2>
    <div class="profile-grid">${profileGridHtml}</div>
  </section>

  <section class="section">
    <h2 class="section-heading">2. Chỉ số BMI &amp; Năng lượng mục tiêu</h2>
    <div class="kpi-grid">
      <div class="kpi-card">
        <div class="kpi-title">${escapeHtml(e.bmiCard.title)}</div>
        <div class="kpi-val">${escapeHtml(e.bmiCard.value)}<span class="kpi-unit">${escapeHtml(e.bmiCard.unit)}</span></div>
        <div class="kpi-sub">${bmiSubLines}</div>
        <span class="kpi-badge ${e.bmiCard.isNormalAsian ? '' : 'warn'}">${escapeHtml(e.bmiCard.badgeText)}</span>
      </div>
      <div class="kpi-card">
        <div class="kpi-title">${escapeHtml(e.restingEnergyCard.title)}</div>
        <div class="kpi-val ${e.restingEnergyCard.unit ? '' : 'small-text'}">${escapeHtml(e.restingEnergyCard.value)}${
          e.restingEnergyCard.unit
            ? `<span class="kpi-unit">${escapeHtml(e.restingEnergyCard.unit)}</span>`
            : ''
        }</div>
        <div class="kpi-sub">${escapeHtml(e.restingEnergyCard.subtitle)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-title">${escapeHtml(e.dailyExpenditureCard.title)}</div>
        <div class="kpi-val">${escapeHtml(e.dailyExpenditureCard.value)}<span class="kpi-unit">${escapeHtml(e.dailyExpenditureCard.unit)}</span></div>
        <div class="kpi-sub">${escapeHtml(e.dailyExpenditureCard.subtitle)}</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-title">${escapeHtml(e.targetEnergyCard.title)}</div>
        <div class="kpi-val" style="color:#176B57;">${escapeHtml(e.targetEnergyCard.value)}<span class="kpi-unit">${escapeHtml(e.targetEnergyCard.unit)}</span></div>
        <div class="kpi-sub">${escapeHtml(e.targetEnergyCard.subtitle)}</div>
        <span class="kpi-badge">${escapeHtml(e.targetEnergyCard.badgeText)}</span>
      </div>
    </div>

    ${bmiBoxHtml}
  </section>

  <section class="section">
    <h2 class="section-heading">3. Lượng Đạm – Đường – Béo mục tiêu (${formatNumber(m.totalTargetKcal)} kcal/ngày)</h2>
    <div class="macro-bar">${macroBarHtml}</div>
    <div class="macro-grid">${macroCardsHtml}</div>
  </section>

  <section class="section-flow">
    <h2 class="section-heading">4. Vitamin, Khoáng chất &amp; Axit béo theo bộ lọc (${micro.cards.length} chỉ tiêu)</h2>
    <p class="micro-meta-note">
      Chuẩn đối chiếu: <strong>${escapeHtml(micro.referenceStandardLabel)}</strong>${
        !micro.eligibleForReferences && micro.ineligibleReason
          ? ` · ${escapeHtml(micro.ineligibleReason)}`
          : !micro.hasDiaryEntriesToday
          ? ' · Ngày hôm nay chưa có ghi chép món ăn (không quy đổi ngày trống thành 0).'
          : ''
      }
    </p>
    ${microCardsHtml}
  </section>

  <footer class="doc-footer">
    LYNA NUTRITION ${escapeHtml(APP_VERSION_TAG)} · Lyna Pharmtech — Báo cáo chỉ mang tính tham khảo dinh dưỡng cá nhân, không thay thế chẩn đoán hay chỉ định y khoa.
  </footer>
</body>
</html>`;
}

/**
 * Triggers native browser Print / Save-as-PDF for ONLY the formatted Overview report
 * via an isolated hidden iframe, waiting briefly for the Lyna logo image to finish loading.
 */
export function printOverviewPdf(model: OverviewPdfModel): boolean {
  if (typeof document === 'undefined') return false;
  const origin = typeof window !== 'undefined' ? window.location.origin : '';
  const logoAbsUrl = origin
    ? `${origin}${model.header.logoPath}`
    : model.header.logoPath;
  const html = buildOverviewPrintHtml(model, logoAbsUrl);

  const iframe = document.createElement('iframe');
  iframe.setAttribute('aria-hidden', 'true');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  document.body.appendChild(iframe);

  const doc = iframe.contentWindow?.document;
  if (!doc || !iframe.contentWindow) {
    document.body.removeChild(iframe);
    return false;
  }

  doc.open();
  doc.write(html);
  doc.close();

  let printed = false;
  const cleanup = () => {
    window.setTimeout(() => {
      if (iframe.parentNode) {
        iframe.parentNode.removeChild(iframe);
      }
    }, 600);
  };

  const runPrint = () => {
    if (printed) return;
    printed = true;
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(cleanup, 2500);
    }
  };

  iframe.contentWindow.onafterprint = cleanup;

  const img = doc.querySelector('img');
  if (img && !img.complete) {
    img.addEventListener('load', () => window.setTimeout(runPrint, 120), { once: true });
    img.addEventListener('error', () => window.setTimeout(runPrint, 120), { once: true });
    window.setTimeout(runPrint, 900);
  } else {
    window.setTimeout(runPrint, 250);
  }

  return true;
}
