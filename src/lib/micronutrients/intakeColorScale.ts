import { formatMicronutrientAmount } from './micronutrientEngine';
import { DailyFattyAcidsSummary } from '../../types/lynaProduct';
import { MealTypeId } from '../../types/diary';
import { MicronutrientDayStatus } from '../../types/micronutrients';
import {
  Vdd2025EssentialFattyAcidId,
  Vdd2025EssentialFattyAcidTarget,
} from '../vdd2025/vdd2025Engine';
import { formatShortSourceCitation } from '../../utils/sourceCitation';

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
const GREEN_END_RGB: [number, number, number] = [0x15, 0x69, 0x55]; // #156955 (200%)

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

/**
 * Formats an exact unrounded percentage for display without crossing critical thresholds:
 * - 29.6% stays "29,6" (never rounded up to 30%)
 * - 99.6% stays "99,6" (never rounded up to 100%)
 * - 200.4% stays "200,4" (never rounded down to 200%)
 */
export function formatExactDisplayPercent(exactPercent: number): string {
  if (!Number.isFinite(exactPercent)) return '0';
  if (exactPercent < 30 && Math.round(exactPercent) >= 30) {
    const floored = Math.min(29.9, Math.floor(exactPercent * 10) / 10);
    return floored.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  if (exactPercent < 100 && Math.round(exactPercent) >= 100) {
    const floored = Math.min(99.9, Math.floor(exactPercent * 10) / 10);
    return floored.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  if (exactPercent > 200 && Math.round(exactPercent) <= 200) {
    const ceiled = Math.max(200.1, Math.ceil(exactPercent * 10) / 10);
    return ceiled.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  }
  return Math.round(exactPercent).toLocaleString('vi-VN');
}

/**
 * Resolves the accurate short source tag for an essential fatty acid target
 * so badge, subtitle, %, status pill, and detail panel always agree with the actual source
 * (including fallback sources such as FAO/WHO 2010 or EFSA/FAO-WHO 2010).
 */
export function resolveEfaShortSourceTag(
  efa: Pick<Vdd2025EssentialFattyAcidTarget, 'sourceLabel' | 'isFallbackSource'>,
  referenceStandard: 'vdd2025' | 'nasem_v3'
): string {
  const s = (efa.sourceLabel ?? '').toLowerCase();
  if (s.includes('efsa') && s.includes('fao')) return 'EFSA/FAO-WHO 2010';
  if (s.includes('fao/who') || s.includes('fao-who')) return 'FAO/WHO 2010';
  if (s.includes('efsa')) return 'EFSA 2010';
  if (s.includes('nasem') || s.includes('iom')) return 'NASEM';
  if (s.includes('2026')) return 'VDD 2026';
  if (s.includes('viện dinh dưỡng') || s.includes('vdd')) return 'VDD 2025';
  const short = formatShortSourceCitation(efa.sourceLabel);
  if (short) return short;
  return referenceStandard === 'vdd2025' ? 'VDD 2025' : 'NASEM';
}

/**
 * Determines whether the Omega-3 S2/S3 Lyna supplement panel should be displayed
 * for the currently tracked/selected fatty acids and clinical eligibility:
 * - Suppressed when automatic references/suggestions are disabled (e.g. fluid/electrolyte restriction)
 * - Shown ONLY when at least one tracked fatty acid has verified S2/S3 label data:
 *   DHA + EPA (both VDD & NASEM), or Total Omega-3 under VDD (never Omega-6 or NASEM ALA).
 */
export function shouldShowOmegaLynaRecommendations(params: {
  visibleFattyAcidIds: Vdd2025EssentialFattyAcidId[];
  referenceStandard: 'vdd2025' | 'nasem_v3';
  eligibleForReferences: boolean;
}): boolean {
  const { visibleFattyAcidIds, referenceStandard, eligibleForReferences } = params;
  if (!eligibleForReferences) return false;
  if (visibleFattyAcidIds.includes('dha_epa')) return true;
  if (referenceStandard === 'vdd2025' && visibleFattyAcidIds.includes('omega_3')) return true;
  return false;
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
 * Resolves the unified v0.5.2 visual color scale using EXACT unrounded values:
 * - < 30%: Yellow warning (#faefdc)
 * - 30% to 200% (inclusive): Green progression (#25b694 -> #156955)
 * - Strictly > 200% (or UL / Sodium limit exceeded): Red alert (#C76C58 / #9a4635)
 * - When `suppressOverThresholdAlert` is true (DHA + EPA): never shows red alert; >= 30% stays green.
 * - Missing / no entries / reference disabled: Neutral slate (never coerced to 0%)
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

  // Prefer exact ratio from totalKnown/targetValue when available so rounding never flips boundaries
  const exactPercent =
    totalKnown !== null && targetValue !== null && targetValue > 0
      ? (totalKnown / targetValue) * 100
      : percentOfTarget;

  if (exactPercent === null || !Number.isFinite(exactPercent)) {
    return NEUTRAL_STYLE;
  }

  if (!suppressOverThresholdAlert && exactPercent > 200) {
    return EXCEEDED_RED_STYLE;
  }

  if (exactPercent < 30) {
    return LOW_YELLOW_STYLE;
  }

  return buildGreenStyle(exactPercent);
}

/**
 * Produces an accurate, honest Vietnamese warning/status label using EXACT unrounded thresholds:
 * - Strictly honors UL & Sodium limit warnings first
 * - < 30%: yellow warning with remaining deficit
 * - 30% to < 100%: green progress/tracking label explicitly showing remaining deficit (NEVER claims reached or "Trong ngưỡng khuyến cáo")
 * - 100% to 200% (or >= 100% when suppressOverThresholdAlert): reached target label
 * - > 200% (unless suppressOverThresholdAlert): red alert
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
  totalKnown?: number | null;
  targetValue?: number | null;
  unit?: string;
  isDayComplete?: boolean;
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
    totalKnown = null,
    targetValue = null,
    unit,
    isDayComplete,
  } = params;

  if (
    isLimitNutrient ||
    status === 'no_entries' ||
    status === 'insufficient_data' ||
    status === 'reference_disabled' ||
    status === 'above_ul_logged' ||
    status === 'above_guideline_limit'
  ) {
    return fallbackLabel;
  }

  const exactPercent =
    totalKnown !== null && targetValue !== null && targetValue > 0
      ? (totalKnown / targetValue) * 100
      : percentOfTarget;

  if (exactPercent === null || !Number.isFinite(exactPercent)) {
    return fallbackLabel;
  }

  const isPartial = totalItemCount > 0 && coveredItemCount < totalItemCount;
  const pctStr = formatExactDisplayPercent(exactPercent);
  const partialSuffix = isPartial ? ` · ${coveredItemCount}/${totalItemCount} món có DL` : '';

  const deficitAmt =
    totalKnown !== null && targetValue !== null && totalKnown < targetValue
      ? Math.round((targetValue - totalKnown) * 100) / 100
      : null;
  const deficitText =
    deficitAmt !== null && deficitAmt > 0 && unit
      ? `còn thiếu ${formatMicronutrientAmount(deficitAmt, unit)}`
      : null;

  if (!suppressOverThresholdAlert && exactPercent > 200) {
    return `Vượt ngưỡng trên 200% (${pctStr}% mốc ${standardLabel}${partialSuffix})`;
  }

  if (exactPercent < 30) {
    if (deficitText) {
      return isPartial
        ? `Dưới 30% (${pctStr}% · ${deficitText} · ${coveredItemCount}/${totalItemCount} món có DL)`
        : isDayComplete === false
        ? `Đang ghi nhận · Dưới 30% (${pctStr}% · ${deficitText})`
        : `Dưới 30% mốc ${standardLabel} (${pctStr}% · ${deficitText})`;
    }
    return `Dưới 30% mốc ${standardLabel} (${pctStr}%${partialSuffix})`;
  }

  // Strictly below 100% (e.g. 36% or 99.6%) -> NEVER report as met!
  if (exactPercent < 100) {
    if (isPartial) {
      return deficitText
        ? `Tổng đã biết (${pctStr}%) · ${deficitText} · ${coveredItemCount}/${totalItemCount} món có DL`
        : `Tổng đã biết (${pctStr}% mốc ${standardLabel} · ${coveredItemCount}/${totalItemCount} món có DL)`;
    }
    if (isDayComplete === false || status === 'tracking_today') {
      return deficitText
        ? `Đang ghi nhận (${pctStr}%) · ${deficitText}`
        : `Đang ghi nhận (${pctStr}% mốc ${standardLabel})`;
    }
    return deficitText
      ? `Chưa đạt mốc ${standardLabel} (${pctStr}%) · ${deficitText}`
      : `Chưa đạt mốc ${standardLabel} (${pctStr}%)`;
  }

  // Exact >= 100% (and <= 200%, or >= 100% when suppressOverThresholdAlert)
  return isPartial
    ? `Đạt mốc ${standardLabel} (${pctStr}% · ${coveredItemCount}/${totalItemCount} món có DL)`
    : `Đạt mốc ${standardLabel} (${pctStr}%)`;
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
  /** Accurate short label of the actual reference source (e.g. "VDD 2025", "VDD 2026", "FAO/WHO 2010", "EFSA/FAO-WHO 2010", "NASEM") */
  sourceShortTag: string;
  totalKnown: number | null;
  totalDisplay: string;
  coveredCount: number;
  totalItemsCount: number;
  /** Exact unrounded percentage vs target (null when missing/disabled) */
  exactPercentOfTarget: number | null;
  /** Boundary-safe numeric percentage (null when missing/disabled) */
  percentOfTarget: number | null;
  /** Boundary-safe formatted percentage string (e.g. "99,6", "200,4", "520") */
  displayPercentText: string | null;
  deltaToTarget: number | null;
  attainmentState: FattyAcidAttainmentState;
  /** true = đã đạt (hoặc vượt), false = chưa đạt (trên DL đã biết), null = chưa đủ DL hoặc tắt mốc */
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
 * with strict v0.5/v0.5.2 rules:
 * - DHA+EPA strictly uses verified dhaPlusEpaMg (no red alert above 200%)
 * - VDD Omega-3 uses declared Total Omega-3 (never defaults to DHA+EPA)
 * - NASEM Omega-3 (ALA) strictly uses declared ALA (never adds DHA/EPA or Total Omega-3)
 * - Omega-6 strictly uses declared Omega-6 (never inferred)
 * - Missing data stays null (never coerced to 0 or 0%)
 * - When `eligibleForReferences` is false, hides % / target delta / attainment and sets `reference_disabled`
 * - Uses accurate `sourceShortTag` matching fallback sources (FAO/WHO 2010, EFSA/FAO-WHO 2010)
 */
export function evaluateEssentialFattyAcidDailyStatus(params: {
  efa: Vdd2025EssentialFattyAcidTarget;
  dailyFattyAcids: DailyFattyAcidsSummary;
  referenceStandard: 'vdd2025' | 'nasem_v3';
  eligibleForReferences: boolean;
  ineligibleReason?: string | null;
}): EssentialFattyAcidDailyEvaluation {
  const { efa, dailyFattyAcids, referenceStandard, eligibleForReferences, ineligibleReason } = params;
  const sourceShortTag = resolveEfaShortSourceTag(efa, referenceStandard);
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
      sourceShortTag,
      totalKnown: null,
      totalDisplay: '—',
      coveredCount: 0,
      totalItemsCount: 0,
      exactPercentOfTarget: null,
      percentOfTarget: null,
      displayPercentText: null,
      deltaToTarget: null,
      attainmentState: eligibleForReferences ? 'no_entries' : 'reference_disabled',
      isMet: null,
      statusLabel: eligibleForReferences
        ? 'Chưa có ghi chép'
        : 'Chưa có ghi chép (tắt mốc tự động)',
      statusDetail: eligibleForReferences
        ? 'Ngày này chưa ghi nhận món ăn hoặc sản phẩm nào (không quy đổi thành 0).'
        : ineligibleReason ??
          'Mốc đối chiếu tự động đang tạm tắt theo hồ sơ hiện tại; ngày này chưa ghi nhận món ăn nào.',
      subBreakdownText: null,
      mealContributions: [],
      contributors: [],
      visualStyle: NEUTRAL_STYLE,
    };
  }

  if (!eligibleForReferences) {
    const hasData = coveredCount > 0 && totalKnown !== null;
    return {
      id: efa.id,
      unitShort,
      sourceShortTag,
      totalKnown,
      totalDisplay,
      coveredCount,
      totalItemsCount,
      exactPercentOfTarget: null,
      percentOfTarget: null,
      displayPercentText: null,
      deltaToTarget: null,
      attainmentState: 'reference_disabled',
      isMet: null,
      statusLabel: hasData
        ? 'Đã ghi nhận (tắt mốc tự động)'
        : 'Chưa có dữ liệu (tắt mốc tự động)',
      statusDetail: hasData
        ? ineligibleReason ??
          'Mốc đối chiếu tự động và gợi ý bổ sung đang tạm tắt theo hồ sơ hiện tại; chỉ hiển thị lượng thực tế đã ghi nhận theo ngày và theo bữa.'
        : ineligibleReason ??
          'Mốc đối chiếu tự động đang tạm tắt theo hồ sơ hiện tại; các mục đã ghi hiện chưa công bố dữ liệu cho chỉ tiêu này.',
      subBreakdownText,
      mealContributions,
      contributors,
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
      sourceShortTag,
      totalKnown: null,
      totalDisplay: 'Chưa có DL',
      coveredCount: 0,
      totalItemsCount,
      exactPercentOfTarget: null,
      percentOfTarget: null,
      displayPercentText: null,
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

  const targetVal = efa.targetValue;
  const exactPercent = targetVal > 0 ? (totalKnown / targetVal) * 100 : null;
  const displayPercentText =
    exactPercent !== null ? formatExactDisplayPercent(exactPercent) : null;
  const percentOfTarget =
    exactPercent !== null
      ? exactPercent < 100 && Math.round(exactPercent) >= 100
        ? Math.min(99.9, Math.floor(exactPercent * 10) / 10)
        : exactPercent > 200 && Math.round(exactPercent) <= 200
        ? Math.max(200.1, Math.ceil(exactPercent * 10) / 10)
        : Math.round(exactPercent)
      : null;
  const deltaToTarget = r2(totalKnown - targetVal);
  const hasMissingRegular = coveredCount < totalItemsCount;
  const partialTag = hasMissingRegular ? ` · ${coveredCount}/${totalItemsCount} mục có DL` : '';

  const suppressRedAlert = efa.id === 'dha_epa';
  const hasRange = efa.targetMin != null && efa.targetMax != null;
  let attainmentState: FattyAcidAttainmentState;
  let isMet: boolean;
  let mappedMicroStatus: MicronutrientDayStatus;

  if (hasRange) {
    if (!suppressRedAlert && exactPercent !== null && exactPercent > 200) {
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
  } else if (!suppressRedAlert && exactPercent !== null && exactPercent > 200) {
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
    percentOfTarget: exactPercent,
    status: mappedMicroStatus,
    isLimitNutrient: false,
    suppressOverThresholdAlert: suppressRedAlert,
    totalKnown,
    targetValue: targetVal,
  });

  const pctDisplay = displayPercentText ?? '0';
  let statusLabel: string;
  let statusDetail: string;

  if (attainmentState === 'exceeded_target') {
    statusLabel = `Đã đạt · Vượt ngưỡng trên 200% (${pctDisplay}% mốc ${sourceShortTag}${partialTag})`;
    statusDetail = `Lượng ${efa.shortLabel} đã ghi nhận (${totalDisplay}) vượt 200% mốc tham khảo ${sourceShortTag} (${efa.targetDisplay})${
      hasMissingRegular
        ? `; lưu ý ${totalItemsCount - coveredCount} món ăn thường chưa có dữ liệu axit béo.`
        : '.'
    }`;
  } else if (attainmentState === 'met_target') {
    statusLabel = `Đã đạt mốc ${sourceShortTag} (${pctDisplay}%${partialTag})`;
    statusDetail = `Lượng ${efa.shortLabel} đã ghi nhận (${totalDisplay}) đạt mốc khuyến nghị ${sourceShortTag} (${efa.targetDisplay})${
      hasMissingRegular
        ? ` (dựa trên ${coveredCount}/${totalItemsCount} mục có dữ liệu).`
        : '.'
    }`;
  } else if (exactPercent !== null && exactPercent < 30) {
    statusLabel = `Chưa đạt · Dưới 30% mốc ${sourceShortTag} (${pctDisplay}%${partialTag})`;
    statusDetail = `Lượng ${efa.shortLabel} hiện biết (${totalDisplay}) đạt ${pctDisplay}% mốc ${sourceShortTag} (${efa.targetDisplay})${
      hasMissingRegular
        ? `. Còn ${totalItemsCount - coveredCount} món ăn thường chưa có dữ liệu axit béo nên không quy đổi món thiếu thành 0.`
        : '.'
    }`;
  } else {
    const missingStr =
      deltaToTarget < 0
        ? ` · còn thiếu ${formatMicronutrientAmount(Math.abs(deltaToTarget), unitShort)}`
        : '';
    statusLabel = `Chưa đạt mốc ${sourceShortTag} (${pctDisplay}%${missingStr}${partialTag})`;
    statusDetail = `Lượng ${efa.shortLabel} hiện biết (${totalDisplay}) đạt ${pctDisplay}% mốc ${sourceShortTag} (${efa.targetDisplay})${
      hasMissingRegular
        ? `. Còn ${totalItemsCount - coveredCount} món ăn thường chưa có dữ liệu axit béo nên không quy đổi món thiếu thành 0.`
        : '.'
    }`;
  }

  return {
    id: efa.id,
    unitShort,
    sourceShortTag,
    totalKnown,
    totalDisplay,
    coveredCount,
    totalItemsCount,
    exactPercentOfTarget: exactPercent,
    percentOfTarget,
    displayPercentText,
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
