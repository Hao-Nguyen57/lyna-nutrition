import { formatMicronutrientAmount } from './micronutrientEngine';
import { DailyFattyAcidsSummary } from '../../types/lynaProduct';
import { MealTypeId } from '../../types/diary';
import { MicronutrientDayStatus } from '../../types/micronutrients';
import { Vdd2025EssentialFattyAcidTarget } from '../vdd2025/vdd2025Engine';

export type DailyIntakeTone = 'neutral' | 'low_yellow' | 'optimal_green' | 'exceeded_red';

export interface DailyIntakeVisualStyle {
  tone: DailyIntakeTone;
  /** Primary accent hex for the current level */
  accentHex: string;
  /** Progress bar fill background (solid or linear-gradient) */
  barFillBackground: string;
  /** Progress bar track background */
  barTrackBg: string;
  /** Prominent warning/status pill styles (matching Image 2) */
  badgeBg: string;
  badgeText: string;
  badgeBorder: string;
  /** Highlighted daily intake value badge styles */
  valueBg: string;
  valueText: string;
  percentText: string;
}

const GREEN_START_RGB: [number, number, number] = [0x25, 0xb6, 0x94]; // #25b694 (30%)
const GREEN_END_RGB: [number, number, number] = [0x15, 0x69, 0x55]; // #156955 (100%)

function toHexByte(n: number): string {
  return Math.max(0, Math.min(255, Math.round(n)))
    .toString(16)
    .padStart(2, '0');
}

/**
 * Linearly interpolates green color from #25b694 (at 30%) to #156955 (at 200%).
 */
export function interpolateGreenHex(percent: number): string {
  const t = Math.max(0, Math.min(1, (percent - 30) / 170));
  const r = GREEN_START_RGB[0] + (GREEN_END_RGB[0] - GREEN_START_RGB[0]) * t;
  const g = GREEN_START_RGB[1] + (GREEN_END_RGB[1] - GREEN_START_RGB[1]) * t;
  const b = GREEN_START_RGB[2] + (GREEN_END_RGB[2] - GREEN_START_RGB[2]) * t;
  return `#${toHexByte(r)}${toHexByte(g)}${toHexByte(b)}`;
}

const NEUTRAL_STYLE: DailyIntakeVisualStyle = {
  tone: 'neutral',
  accentHex: '#94a3b8',
  barFillBackground: '#cbd5e1',
  barTrackBg: '#f1f5f9',
  badgeBg: '#f1f5f9',
  badgeText: '#475569',
  badgeBorder: '#e2e8f0',
  valueBg: 'transparent',
  valueText: '#0f172a',
  percentText: '#64748b',
};

const LOW_YELLOW_STYLE: DailyIntakeVisualStyle = {
  tone: 'low_yellow',
  accentHex: '#E5AD52',
  barFillBackground: '#E5AD52',
  barTrackBg: '#faefdc',
  badgeBg: '#faefdc',
  badgeText: '#8c5d12',
  badgeBorder: 'rgba(229, 173, 82, 0.55)',
  valueBg: '#faefdc',
  valueText: '#8c5d12',
  percentText: '#8c5d12',
};

const EXCEEDED_RED_STYLE: DailyIntakeVisualStyle = {
  tone: 'exceeded_red',
  accentHex: '#C76C58',
  barFillBackground: '#C76C58',
  barTrackBg: '#FCE8E6',
  badgeBg: 'rgba(199, 108, 88, 0.16)',
  badgeText: '#9a4635',
  badgeBorder: 'rgba(199, 108, 88, 0.35)',
  valueBg: 'rgba(199, 108, 88, 0.13)',
  valueText: '#9a4635',
  percentText: '#9a4635',
};

function buildGreenStyle(percent: number): DailyIntakeVisualStyle {
  const greenHex = interpolateGreenHex(percent);
  const t = Math.max(0, Math.min(1, (percent - 30) / 170));
  const r = Math.round(GREEN_START_RGB[0] + (GREEN_END_RGB[0] - GREEN_START_RGB[0]) * t);
  const g = Math.round(GREEN_START_RGB[1] + (GREEN_END_RGB[1] - GREEN_START_RGB[1]) * t);
  const b = Math.round(GREEN_START_RGB[2] + (GREEN_END_RGB[2] - GREEN_START_RGB[2]) * t);
  return {
    tone: 'optimal_green',
    accentHex: greenHex,
    barFillBackground: `linear-gradient(90deg, #25b694 0%, ${greenHex} 100%)`,
    barTrackBg: '#E6F5F0',
    badgeBg: `rgba(${r}, ${g}, ${b}, 0.16)`,
    badgeText: '#156955',
    badgeBorder: `rgba(${r}, ${g}, ${b}, 0.36)`,
    valueBg: `rgba(${r}, ${g}, ${b}, 0.13)`,
    valueText: '#156955',
    percentText: '#156955',
  };
}

/**
 * Resolves the unified v0.5.2 visual color scale for daily vitamin, mineral & essential fatty acid intake:
 * - < 30%: Yellow warning (#faefdc)
 * - 30% to 200%: Green progression (#25b694 -> #156955)
 * - Above 200% (or UL / Sodium limit exceeded): Red alert (#C76C58 / #9a4635)
 * - When `suppressOverThresholdAlert` is true (e.g. DHA + EPA): never shows red alert; >= 30% stays green.
 * - Missing / no entries / reference disabled: Neutral slate (never coerced to 0%)
 *
 * For upper-limit nutrients (Sodium): <= limit is green (safe), at limit is yellow, > limit is red.
 */
export function resolveDailyIntakeVisualStyle(params: {
  percentOfTarget: number | null;
  status: MicronutrientDayStatus;
  isLimitNutrient?: boolean;
  suppressOverThresholdAlert?: boolean;
  totalKnown?: number | null;
  targetValue?: number | null;
}): DailyIntakeVisualStyle {
  const {
    percentOfTarget,
    status,
    isLimitNutrient = false,
    suppressOverThresholdAlert = false,
    totalKnown = null,
    targetValue = null,
  } = params;

  if (
    status === 'no_entries' ||
    status === 'insufficient_data' ||
    status === 'reference_disabled'
  ) {
    return NEUTRAL_STYLE;
  }

  if (isLimitNutrient) {
    if (
      status === 'above_guideline_limit' ||
      (totalKnown !== null && targetValue !== null && totalKnown > targetValue + 0.05)
    ) {
      return EXCEEDED_RED_STYLE;
    }
    if (
      status === 'at_guideline_limit' ||
      (totalKnown !== null && targetValue !== null && Math.abs(totalKnown - targetValue) < 0.05)
    ) {
      return LOW_YELLOW_STYLE;
    }
    if (totalKnown !== null && targetValue !== null && targetValue > 0) {
      const pct = Math.min(200, Math.max(30, (totalKnown / targetValue) * 100));
      return buildGreenStyle(pct);
    }
    return NEUTRAL_STYLE;
  }

  if (
    !suppressOverThresholdAlert &&
    (status === 'above_ul_logged' || status === 'above_guideline_limit')
  ) {
    return EXCEEDED_RED_STYLE;
  }

  if (percentOfTarget === null || !Number.isFinite(percentOfTarget)) {
    return NEUTRAL_STYLE;
  }

  if (!suppressOverThresholdAlert && percentOfTarget > 200) {
    return EXCEEDED_RED_STYLE;
  }

  if (percentOfTarget < 30) {
    return LOW_YELLOW_STYLE;
  }

  return buildGreenStyle(percentOfTarget);
}

/**
 * Produces a concise, prominent Vietnamese warning/status label matching the 3 color bands
 * while preserving exact UL/Sodium limit warnings and partial-data honesty.
 */
export function formatDailyIntakeAlertLabel(params: {
  percentOfTarget: number | null;
  status: MicronutrientDayStatus;
  fallbackLabel: string;
  coveredItemCount: number;
  totalItemCount: number;
  standardLabel: string;
  isLimitNutrient?: boolean;
  suppressOverThresholdAlert?: boolean;
}): string {
  const {
    percentOfTarget,
    status,
    fallbackLabel,
    coveredItemCount,
    totalItemCount,
    standardLabel,
    isLimitNutrient = false,
    suppressOverThresholdAlert = false,
  } = params;

  if (
    isLimitNutrient ||
    status === 'no_entries' ||
    status === 'insufficient_data' ||
    status === 'reference_disabled' ||
    status === 'above_ul_logged' ||
    status === 'above_guideline_limit' ||
    percentOfTarget === null
  ) {
    return fallbackLabel;
  }

  const isPartial = totalItemCount > 0 && coveredItemCount < totalItemCount;
  const pctRounded = Math.round(percentOfTarget);
  const partialSuffix = isPartial ? ` · ${coveredItemCount}/${totalItemCount} món có DL` : '';

  if (!suppressOverThresholdAlert && percentOfTarget > 200) {
    return `Vượt ngưỡng trên 200% (${pctRounded}% mốc ${standardLabel}${partialSuffix})`;
  }

  if (percentOfTarget < 30) {
    return `Dưới 30% mốc ${standardLabel} (${pctRounded}%${partialSuffix})`;
  }

  if (percentOfTarget >= 100 || status === 'meets_reference_logged') {
    return isPartial
      ? `Đạt mốc ${standardLabel} (${pctRounded}% · ${coveredItemCount}/${totalItemCount} món có DL)`
      : `Đạt mốc ${standardLabel} (${pctRounded}%)`;
  }

  return isPartial
    ? `Trong ngưỡng khuyến cáo (${pctRounded}% · ${coveredItemCount}/${totalItemCount} món có DL)`
    : `Trong ngưỡng khuyến cáo (${pctRounded}% mốc ${standardLabel})`;
}

export type FattyAcidAttainmentState =
  | 'no_entries'
  | 'insufficient_data'
  | 'reference_disabled'
  | 'below_target'
  | 'met_target'
  | 'exceeded_target';

export interface FattyAcidMealContributionItem {
  mealType: MealTypeId;
  mealLabel: string;
  amount: number;
  coveredCount: number;
  totalCount: number;
}

export interface EssentialFattyAcidDailyEvaluation {
  id: Vdd2025EssentialFattyAcidTarget['id'];
  unitShort: 'mg' | 'g';
  totalKnown: number | null;
  totalDisplay: string;
  coveredCount: number;
  totalItemsCount: number;
  percentOfTarget: number | null;
  deltaToTarget: number | null;
  attainmentState: FattyAcidAttainmentState;
  /** true = đã đạt (hoặc vượt), false = chưa đạt (trên DL đã biết), null = chưa đủ DL để kết luận */
  isMet: boolean | null;
  statusLabel: string;
  statusDetail: string;
  subBreakdownText: string | null;
  mealContributions: FattyAcidMealContributionItem[];
  contributors: Array<{
    itemId: string;
    name: string;
    mealLabel: string;
    servingLabel: string;
    amount: number;
    sharePct: number;
  }>;
  visualStyle: DailyIntakeVisualStyle;
}

function r2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Evaluates daily Essential Fatty Acid intake against the active profile's reference standard
 * with strict v0.5 rules:
 * - DHA+EPA strictly uses verified dhaPlusEpaMg
 * - VDD Omega-3 uses declared Total Omega-3 (never defaults to DHA+EPA)
 * - NASEM Omega-3 (ALA) strictly uses declared ALA (never adds DHA/EPA or Total Omega-3)
 * - Omega-6 strictly uses declared Omega-6 (never inferred)
 * - Missing data stays null (never coerced to 0 or 0%)
 */
export function evaluateEssentialFattyAcidDailyStatus(params: {
  efa: Vdd2025EssentialFattyAcidTarget;
  dailyFattyAcids: DailyFattyAcidsSummary;
  referenceStandard: 'vdd2025' | 'nasem_v3';
  eligibleForReferences: boolean;
}): EssentialFattyAcidDailyEvaluation {
  const { efa, dailyFattyAcids, referenceStandard, eligibleForReferences } = params;
  const stdLabel = referenceStandard === 'vdd2025' ? 'VDD' : 'NASEM';
  const unitShort: 'mg' | 'g' = efa.id === 'dha_epa' ? 'mg' : 'g';
  const totalItemsCount = dailyFattyAcids.totalItemsCount;

  let totalKnown: number | null = null;
  let coveredCount = 0;
  let subBreakdownText: string | null = null;
  const mealContributions: FattyAcidMealContributionItem[] = [];
  const rawContributors: Array<{
    itemId: string;
    name: string;
    mealLabel: string;
    servingLabel: string;
    amount: number;
  }> = [];

  if (efa.id === 'dha_epa') {
    totalKnown = dailyFattyAcids.dhaPlusEpaMg;
    coveredCount = dailyFattyAcids.dhaPlusEpaCoveredCount;
    if (totalKnown !== null) {
      subBreakdownText = `DHA ${dailyFattyAcids.dhaMg?.toLocaleString('vi-VN') ?? '—'} mg · EPA ${
        dailyFattyAcids.epaMg?.toLocaleString('vi-VN') ?? '—'
      } mg`;
    }
    for (const m of dailyFattyAcids.byMeal ?? []) {
      if (m.dhaPlusEpaMg !== null && m.dhaPlusEpaMg > 0) {
        mealContributions.push({
          mealType: m.mealType,
          mealLabel: m.mealLabel,
          amount: m.dhaPlusEpaMg,
          coveredCount: m.dhaPlusEpaCoveredCount,
          totalCount: m.totalItemsCount,
        });
      }
    }
    for (const c of dailyFattyAcids.contributors) {
      if (c.dhaPlusEpaMg !== null && c.dhaPlusEpaMg > 0) {
        rawContributors.push({
          itemId: c.itemId,
          name: c.name,
          mealLabel: c.mealLabel,
          servingLabel: c.servingLabel,
          amount: c.dhaPlusEpaMg,
        });
      }
    }
  } else if (efa.id === 'omega_3') {
    if (referenceStandard === 'nasem_v3') {
      // Strictly ALA only — NEVER add DHA/EPA or Total Omega-3
      totalKnown = dailyFattyAcids.alaMg !== null ? r2(dailyFattyAcids.alaMg / 1000) : null;
      coveredCount = dailyFattyAcids.alaCoveredCount;
      for (const m of dailyFattyAcids.byMeal ?? []) {
        if (m.alaMg !== null && m.alaMg > 0) {
          mealContributions.push({
            mealType: m.mealType,
            mealLabel: m.mealLabel,
            amount: r2(m.alaMg / 1000),
            coveredCount: m.alaCoveredCount,
            totalCount: m.totalItemsCount,
          });
        }
      }
      for (const c of dailyFattyAcids.contributors) {
        if (c.alaMg !== null && c.alaMg !== undefined && c.alaMg > 0) {
          rawContributors.push({
            itemId: c.itemId,
            name: c.name,
            mealLabel: c.mealLabel,
            servingLabel: c.servingLabel,
            amount: r2(c.alaMg / 1000),
          });
        }
      }
    } else {
      // VDD Total Omega-3 strictly from declared Total Omega-3
      totalKnown =
        dailyFattyAcids.totalOmega3Mg !== null ? r2(dailyFattyAcids.totalOmega3Mg / 1000) : null;
      coveredCount = dailyFattyAcids.totalOmega3CoveredCount;
      if (dailyFattyAcids.totalOmega3Mg !== null) {
        subBreakdownText = `Tổng Omega-3 theo nhãn: ${dailyFattyAcids.totalOmega3Mg.toLocaleString('vi-VN')} mg`;
      }
      for (const m of dailyFattyAcids.byMeal ?? []) {
        if (m.totalOmega3Mg !== null && m.totalOmega3Mg > 0) {
          mealContributions.push({
            mealType: m.mealType,
            mealLabel: m.mealLabel,
            amount: r2(m.totalOmega3Mg / 1000),
            coveredCount: m.totalOmega3CoveredCount,
            totalCount: m.totalItemsCount,
          });
        }
      }
      for (const c of dailyFattyAcids.contributors) {
        if (c.totalOmega3Mg !== null && c.totalOmega3Mg > 0) {
          rawContributors.push({
            itemId: c.itemId,
            name: c.name,
            mealLabel: c.mealLabel,
            servingLabel: c.servingLabel,
            amount: r2(c.totalOmega3Mg / 1000),
          });
        }
      }
    }
  } else {
    // Omega-6 strictly from declared Omega-6 (never inferred)
    totalKnown = dailyFattyAcids.omega6Mg !== null ? r2(dailyFattyAcids.omega6Mg / 1000) : null;
    coveredCount = dailyFattyAcids.omega6CoveredCount;
    for (const m of dailyFattyAcids.byMeal ?? []) {
      if (m.omega6Mg !== null && m.omega6Mg > 0) {
        mealContributions.push({
          mealType: m.mealType,
          mealLabel: m.mealLabel,
          amount: r2(m.omega6Mg / 1000),
          coveredCount: m.omega6CoveredCount,
          totalCount: m.totalItemsCount,
        });
      }
    }
    for (const c of dailyFattyAcids.contributors) {
      if (c.omega6Mg !== null && c.omega6Mg !== undefined && c.omega6Mg > 0) {
        rawContributors.push({
          itemId: c.itemId,
          name: c.name,
          mealLabel: c.mealLabel,
          servingLabel: c.servingLabel,
          amount: r2(c.omega6Mg / 1000),
        });
      }
    }
  }

  const totalDisplay =
    totalKnown !== null
      ? formatMicronutrientAmount(totalKnown, unitShort)
      : totalItemsCount === 0
      ? '—'
      : 'Chưa có DL';

  const contributors = rawContributors
    .sort((a, b) => b.amount - a.amount)
    .map((c) => ({
      ...c,
      sharePct: totalKnown && totalKnown > 0 ? Math.round((c.amount / totalKnown) * 1000) / 10 : 0,
    }));

  if (totalItemsCount === 0) {
    return {
      id: efa.id,
      unitShort,
      totalKnown: null,
      totalDisplay: '—',
      coveredCount: 0,
      totalItemsCount: 0,
      percentOfTarget: null,
      deltaToTarget: null,
      attainmentState: 'no_entries',
      isMet: null,
      statusLabel: 'Chưa có ghi chép',
      statusDetail: 'Ngày này chưa ghi nhận món ăn hoặc sản phẩm nào (không quy đổi thành 0).',
      subBreakdownText: null,
      mealContributions: [],
      contributors: [],
      visualStyle: NEUTRAL_STYLE,
    };
  }

  if (coveredCount === 0 || totalKnown === null) {
    const detail =
      efa.id === 'omega_3' && referenceStandard === 'nasem_v3'
        ? 'ALA đã ghi: Chưa có dữ liệu. DHA/EPA và Tổng Omega-3 từ sản phẩm Lyna không được cộng vào mốc ALA (NASEM).'
        : efa.id === 'omega_6'
        ? 'Nhãn sản phẩm Lyna và các món ăn thường hiện chưa công bố dữ liệu Omega-6 (không quy đổi thành 0 hay kết luận thiếu/đạt).'
        : `0/${totalItemsCount} mục trong ngày có dữ liệu ${efa.shortLabel} (món ăn thường chưa có dữ liệu axit béo nên không quy đổi thành 0).`;

    return {
      id: efa.id,
      unitShort,
      totalKnown: null,
      totalDisplay: 'Chưa có DL',
      coveredCount: 0,
      totalItemsCount,
      percentOfTarget: null,
      deltaToTarget: null,
      attainmentState: 'insufficient_data',
      isMet: null,
      statusLabel: 'Chưa có dữ liệu',
      statusDetail: detail,
      subBreakdownText: null,
      mealContributions: [],
      contributors: [],
      visualStyle: NEUTRAL_STYLE,
    };
  }

  if (!eligibleForReferences) {
    return {
      id: efa.id,
      unitShort,
      totalKnown,
      totalDisplay,
      coveredCount,
      totalItemsCount,
      percentOfTarget: null,
      deltaToTarget: null,
      attainmentState: 'reference_disabled',
      isMet: null,
      statusLabel: 'Đã ghi nhận (tắt mốc tự động)',
      statusDetail:
        'Mốc đối chiếu tự động đang tắt theo chỉ định hạn chế dịch/điện giải trong hồ sơ; chỉ hiển thị lượng đã ghi.',
      subBreakdownText,
      mealContributions,
      contributors,
      visualStyle: NEUTRAL_STYLE,
    };
  }

  const targetVal = efa.targetValue;
  const percentOfTarget = targetVal > 0 ? Math.round((totalKnown / targetVal) * 100) : null;
  const deltaToTarget = r2(totalKnown - targetVal);
  const hasMissingRegular = coveredCount < totalItemsCount;
  const partialTag = hasMissingRegular ? ` · ${coveredCount}/${totalItemsCount} mục có DL` : '';

  const suppressRedAlert = efa.id === 'dha_epa';
  const hasRange = efa.targetMin != null && efa.targetMax != null;
  let attainmentState: FattyAcidAttainmentState;
  let isMet: boolean;
  let mappedMicroStatus: MicronutrientDayStatus;

  if (hasRange) {
    if (!suppressRedAlert && percentOfTarget !== null && percentOfTarget > 200) {
      attainmentState = 'exceeded_target';
      isMet = true;
      mappedMicroStatus = 'meets_reference_logged';
    } else if (totalKnown >= efa.targetMin!) {
      attainmentState = 'met_target';
      isMet = true;
      mappedMicroStatus = 'meets_reference_logged';
    } else {
      attainmentState = 'below_target';
      isMet = false;
      mappedMicroStatus = hasMissingRegular ? 'partial_data' : 'below_ai_logged';
    }
  } else if (!suppressRedAlert && percentOfTarget !== null && percentOfTarget > 200) {
    attainmentState = 'exceeded_target';
    isMet = true;
    mappedMicroStatus = 'meets_reference_logged';
  } else if (totalKnown >= targetVal) {
    attainmentState = 'met_target';
    isMet = true;
    mappedMicroStatus = 'meets_reference_logged';
  } else {
    attainmentState = 'below_target';
    isMet = false;
    mappedMicroStatus = hasMissingRegular ? 'partial_data' : 'below_ai_logged';
  }

  const visualStyle = resolveDailyIntakeVisualStyle({
    percentOfTarget,
    status: mappedMicroStatus,
    isLimitNutrient: false,
    suppressOverThresholdAlert: suppressRedAlert,
    totalKnown,
    targetValue: targetVal,
  });

  let statusLabel: string;
  let statusDetail: string;

  if (attainmentState === 'exceeded_target') {
    statusLabel = `Đã đạt · Vượt ngưỡng trên 200% (${percentOfTarget ?? 0}%${partialTag})`;
    statusDetail = `Lượng ${efa.shortLabel} đã ghi nhận (${totalDisplay}) vượt 200% mốc tham khảo ${stdLabel} (${efa.targetDisplay})${
      hasMissingRegular
        ? `; lưu ý ${totalItemsCount - coveredCount} món ăn thường chưa có dữ liệu axit béo.`
        : '.'
    }`;
  } else if (attainmentState === 'met_target') {
    statusLabel = `Đã đạt mốc ${stdLabel} (${percentOfTarget ?? 100}%${partialTag})`;
    statusDetail = `Lượng ${efa.shortLabel} đã ghi nhận (${totalDisplay}) đạt mốc khuyến nghị ${stdLabel} (${efa.targetDisplay})${
      hasMissingRegular
        ? ` (dựa trên ${coveredCount}/${totalItemsCount} mục có dữ liệu).`
        : '.'
    }`;
  } else if (percentOfTarget !== null && percentOfTarget < 30) {
    statusLabel = `Chưa đạt · Dưới 30% mốc (${percentOfTarget}%${partialTag})`;
    statusDetail = `Lượng ${efa.shortLabel} hiện biết (${totalDisplay}) đạt ${percentOfTarget}% mốc ${efa.targetDisplay}${
      hasMissingRegular
        ? `. Còn ${totalItemsCount - coveredCount} món ăn thường chưa có dữ liệu axit béo nên không quy đổi món thiếu thành 0.`
        : '.'
    }`;
  } else {
    statusLabel = `Chưa đạt mốc (${percentOfTarget ?? 0}%${partialTag})`;
    statusDetail = `Lượng ${efa.shortLabel} hiện biết (${totalDisplay}) đạt ${percentOfTarget ?? 0}% mốc ${efa.targetDisplay}${
      hasMissingRegular
        ? `. Còn ${totalItemsCount - coveredCount} món ăn thường chưa có dữ liệu axit béo nên không quy đổi món thiếu thành 0.`
        : '.'
    }`;
  }

  return {
    id: efa.id,
    unitShort,
    totalKnown,
    totalDisplay,
    coveredCount,
    totalItemsCount,
    percentOfTarget,
    deltaToTarget,
    attainmentState,
    isMet,
    statusLabel,
    statusDetail,
    subBreakdownText,
    mealContributions,
    contributors,
    visualStyle,
  };
}
