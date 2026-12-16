import { MICRONUTRIENT_DEFINITIONS } from '../../data/micronutrientDefinitions';
import { DATA_SOURCE_MAP_V3 } from '../../data/sourcesV3';
import { DailyDiary } from '../../types/diary';
import { Food } from '../../types/food';
import {
  DailyMicronutrientReferenceSnapshot,
  DailyMicronutrientSummary,
  MicronutrientPeriodReport,
  MicronutrientPeriodRow,
  NutrientReferenceKind,
} from '../../types/micronutrients';
import { UserProfile } from '../../types/user';
import { getDateRangeList, shiftDateString } from '../diary/dateUtils';
import {
  buildVdd2025ReferenceSnapshotForProfile,
  Vdd2025ResolutionOptions,
} from '../vdd2025/vdd2025Engine';
import { summarizeDailyMicronutrients } from './micronutrientEngine';

export interface MicronutrientPeriodReportOptions {
  referenceMode?: 'saved_snapshot' | 'vdd2025';
  profile?: UserProfile;
  vddOptions?: Vdd2025ResolutionOptions;
}

/**
 * Builds a 7-day or 30-day micronutrient report ending on `endDate`.
 * Rules enforced:
 * - Never counts empty (unlogged) days as 0.
 * - Averages used for reference comparison include ONLY completed days with full coverage for THAT nutrient.
 * - Preserves each day's saved `micronutrientReferenceSnapshot` (never mutates historical records).
 * - When `options.referenceMode === 'vdd2025'`, performs a clearly labeled fresh VDD 2025 re-comparison
 *   using the exact same profile & Iron/Zinc options as the Daily view and CSV export.
 * - Trend display rule: >= 3 eligible days in 7 days, >= 10 eligible days in 30 days (explicitly marked as display rule).
 */
export function buildMicronutrientPeriodReport(
  diaries: Record<string, DailyDiary>,
  endDate: string,
  windowDays: 7 | 30,
  allFoods: Food[],
  options?: MicronutrientPeriodReportOptions
): MicronutrientPeriodReport {
  const startDate = shiftDateString(endDate, -(windowDays - 1));
  const dates = getDateRangeList(startDate, endDate);
  const minDaysRule = windowDays === 7 ? 3 : 10;

  const useVdd2025 = options?.referenceMode === 'vdd2025' && Boolean(options?.profile);
  const vddOverrideSnapshot: DailyMicronutrientReferenceSnapshot | undefined =
    useVdd2025 && options?.profile
      ? buildVdd2025ReferenceSnapshotForProfile(options.profile, options.vddOptions)
      : undefined;

  const referenceMode: 'vdd2025' | 'saved_snapshot' = useVdd2025 ? 'vdd2025' : 'saved_snapshot';
  const referenceSummaryLabel = useVdd2025
    ? `Đối chiếu mới theo Viện Dinh dưỡng VN 2025 (${vddOverrideSnapshot?.referenceSetVersion ?? 'vdd-2025'}) · giữ nguyên bản ghi & mốc lịch sử gốc`
    : 'Đối chiếu theo mốc lịch sử đã lưu từng ngày (NASEM DRI / WHO v0.3)';

  const dayDetails: Array<{
    date: string;
    shortDate: string;
    isComplete: boolean;
    totalItems: number;
    summary: DailyMicronutrientSummary;
  }> = [];

  for (const date of dates) {
    const [, m, d] = date.split('-');
    const shortDate = `${d}/${m}`;
    const diary = diaries[date];
    if (!diary) {
      dayDetails.push({
        date,
        shortDate,
        isComplete: false,
        totalItems: 0,
        summary: {
          date,
          isComplete: false,
          totalFoodItems: 0,
          eligibleForReferences: false,
          ineligibleReason: null,
          hasRetrospectiveEstimate: false,
          items: [],
        },
      });
      continue;
    }

    const summary = summarizeDailyMicronutrients(diary, allFoods, undefined, vddOverrideSnapshot);
    dayDetails.push({
      date,
      shortDate,
      isComplete: diary.isComplete,
      totalItems: summary.totalFoodItems,
      summary,
    });
  }

  const rows: MicronutrientPeriodRow[] = MICRONUTRIENT_DEFINITIONS.map((def) => {
    let eligibleDaysCount = 0;
    let incompleteDataDaysCount = 0;
    let noDataDaysCount = 0;

    let eligibleSum = 0;
    let provisionalSum = 0;
    let provisionalDays = 0;

    const refBuckets = new Map<
      string,
      {
        value: number;
        kind: NutrientReferenceKind;
        unit: string;
        sourceId: string;
        sourceLabel: string;
        locator: string;
        isFallbackSource: boolean;
        daysCount: number;
        sumAmount: number;
      }
    >();

    for (const day of dayDetails) {
      if (day.totalItems === 0) {
        noDataDaysCount++;
        continue;
      }
      const itemSummary = day.summary.items.find((x) => x.nutrient.id === def.id);
      if (!itemSummary || itemSummary.totalKnown === null) {
        incompleteDataDaysCount++;
        continue;
      }

      provisionalSum += itemSummary.totalKnown;
      provisionalDays++;

      const isFullyCovered = itemSummary.missingItemCount === 0;
      if (day.isComplete && isFullyCovered) {
        eligibleDaysCount++;
        eligibleSum += itemSummary.totalKnown;
        if (itemSummary.targetRef) {
          const refKey = `${itemSummary.targetRef.kind}:${itemSummary.targetRef.value}:${itemSummary.targetRef.unit}:${itemSummary.targetRef.sourceId}`;
          const existing = refBuckets.get(refKey);
          if (existing) {
            existing.daysCount++;
            existing.sumAmount += itemSummary.totalKnown;
          } else {
            const srcMeta = DATA_SOURCE_MAP_V3[itemSummary.targetRef.sourceId];
            const isFallback = useVdd2025 && itemSummary.targetRef.sourceId !== 'vdd_2025_book';
            const srcLabel =
              itemSummary.targetRef.sourceId === 'vdd_2025_book'
                ? 'VDD 2025'
                : isFallback
                ? `${srcMeta?.organization ?? 'NASEM/WHO'} (nguồn thay thế)`
                : srcMeta?.organization ?? 'NASEM DRI / WHO';
            refBuckets.set(refKey, {
              value: itemSummary.targetRef.value,
              kind: itemSummary.targetRef.kind,
              unit: itemSummary.targetRef.unit,
              sourceId: itemSummary.targetRef.sourceId,
              sourceLabel: srcLabel,
              locator: itemSummary.targetRef.locator,
              isFallbackSource: isFallback,
              daysCount: 1,
              sumAmount: itemSummary.totalKnown,
            });
          }
        }
      } else {
        incompleteDataDaysCount++;
      }
    }

    const averageEligible =
      eligibleDaysCount > 0 ? eligibleSum / eligibleDaysCount : null;
    const averageProvisional =
      provisionalDays > 0 ? provisionalSum / provisionalDays : null;

    const referenceGroups = Array.from(refBuckets.values()).map((b) => ({
      value: b.value,
      kind: b.kind,
      unit: b.unit,
      sourceId: b.sourceId,
      sourceLabel: b.sourceLabel,
      locator: b.locator,
      isFallbackSource: b.isFallbackSource,
      daysCount: b.daysCount,
      avgAmount: b.daysCount > 0 ? b.sumAmount / b.daysCount : 0,
    }));

    const referenceChangedInPeriod = referenceGroups.length > 1;
    const trendEligible = eligibleDaysCount >= minDaysRule && averageEligible !== null;

    let trendLabel: string;
    if (def.lowDatabaseCoverage && eligibleDaysCount === 0) {
      trendLabel = 'Chưa đủ dữ liệu nguồn';
    } else if (!trendEligible) {
      trendLabel = `Chưa đủ ngày hoàn thành có đủ dữ liệu (${eligibleDaysCount}/${minDaysRule} ngày theo quy tắc hiển thị)`;
    } else if (referenceChangedInPeriod) {
      trendLabel = `Mốc tham chiếu có thay đổi trong ${windowDays} ngày (xem theo từng nhóm mốc)`;
    } else if (referenceGroups.length === 1) {
      const grp = referenceGroups[0];
      if (grp.kind === 'GUIDELINE_LIMIT') {
        if (averageEligible > grp.value + 0.05) {
          trendLabel = `Trung bình vượt mốc giới hạn (${Math.round(averageEligible)} / < ${grp.value} ${grp.unit})`;
        } else if (Math.abs(averageEligible - grp.value) < 0.05) {
          trendLabel = 'Trung bình chạm mốc giới hạn';
        } else {
          trendLabel = 'Trung bình nằm trong giới hạn hướng dẫn';
        }
      } else if (averageEligible >= grp.value) {
        trendLabel = `Trung bình đạt mốc ${grp.kind} trong nhật ký`;
      } else if (grp.kind === 'AI') {
        trendLabel = 'Trung bình dưới mức AI (không đủ cơ sở suy ra thiếu)';
      } else {
        trendLabel = 'Xu hướng thấp hơn mốc tham chiếu trong nhật ký';
      }
    } else {
      trendLabel = 'Đã tổng hợp trung bình (tắt mốc tự động)';
    }

    return {
      nutrient: def,
      windowDays,
      eligibleDaysCount,
      incompleteDataDaysCount,
      noDataDaysCount,
      averageEligible,
      averageProvisional,
      referenceGroups,
      referenceChangedInPeriod,
      trendEligible,
      trendMinDaysRule: minDaysRule,
      trendLabel,
    };
  });

  return {
    endDate,
    startDate,
    windowDays,
    minDaysRule,
    referenceMode,
    referenceSummaryLabel,
    rows,
    dayDetails,
  };
}
