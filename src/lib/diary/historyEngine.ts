import { DailyDiary } from '../../types/diary';
import { getDateRangeList } from './dateUtils';
import { summarizeDailyDiary } from './diaryEngine';

export interface HistoryDayPoint {
  date: string;
  shortDate: string;
  targetKcal: number;
  actualKcal: number | null;
  proteinG: number | null;
  carbG: number | null;
  fatG: number | null;
  isComplete: boolean;
  hasData: boolean;
  statusLabel: string;
}

export interface HistorySummaryReport {
  days: HistoryDayPoint[];
  totalDaysInRange: number;
  loggedDaysCount: number;
  completeDaysCount: number;
  incompleteDaysCount: number;
  noDataDaysCount: number;
  onTargetDaysCount: number;
  aboveTargetDaysCount: number;
  // Averages computed ONLY over complete days (never counting no-data days as 0)
  completeDaysAvg: {
    kcal: number | null;
    proteinG: number | null;
    carbG: number | null;
    fatG: number | null;
  };
  // Provisional averages across all logged days (complete + incomplete)
  allLoggedDaysAvg: {
    kcal: number | null;
    proteinG: number | null;
    carbG: number | null;
    fatG: number | null;
  };
}

export function buildHistoryReport(
  diaries: Record<string, DailyDiary>,
  startDate: string,
  endDate: string
): HistorySummaryReport {
  const dates = getDateRangeList(startDate, endDate);

  let loggedDaysCount = 0;
  let completeDaysCount = 0;
  let incompleteDaysCount = 0;
  let noDataDaysCount = 0;
  let onTargetDaysCount = 0;
  let aboveTargetDaysCount = 0;

  const completePoints: HistoryDayPoint[] = [];
  const allLoggedPoints: HistoryDayPoint[] = [];

  const days: HistoryDayPoint[] = dates.map((date) => {
    const [, m, d] = date.split('-');
    const shortDate = `${d}/${m}`;
    const diary = diaries[date];

    if (!diary) {
      noDataDaysCount++;
      return {
        date,
        shortDate,
        targetKcal: 0,
        actualKcal: null,
        proteinG: null,
        carbG: null,
        fatG: null,
        isComplete: false,
        hasData: false,
        statusLabel: 'Chưa có dữ liệu',
      };
    }

    const summary = summarizeDailyDiary(diary);
    const hasData = summary.totalItemsCount > 0;

    if (!hasData) {
      noDataDaysCount++;
      return {
        date,
        shortDate,
        targetKcal: diary.nutritionTargetSnapshot.targetEnergy,
        actualKcal: null,
        proteinG: null,
        carbG: null,
        fatG: null,
        isComplete: false,
        hasData: false,
        statusLabel: 'Chưa có dữ liệu',
      };
    }

    loggedDaysCount++;
    if (diary.isComplete) {
      completeDaysCount++;
    } else {
      incompleteDaysCount++;
    }

    if (summary.status === 'on_target') onTargetDaysCount++;
    if (summary.status === 'above_target') aboveTargetDaysCount++;

    const pt: HistoryDayPoint = {
      date,
      shortDate,
      targetKcal: diary.nutritionTargetSnapshot.targetEnergy,
      actualKcal: summary.consumed.energyKcal,
      proteinG: summary.consumed.proteinG,
      carbG: summary.consumed.carbohydrateG,
      fatG: summary.consumed.fatG,
      isComplete: diary.isComplete,
      hasData: true,
      statusLabel: summary.statusLabel,
    };

    allLoggedPoints.push(pt);
    if (diary.isComplete) {
      completePoints.push(pt);
    }
    return pt;
  });

  const calcAvg = (pts: HistoryDayPoint[]) => {
    if (pts.length === 0) {
      return { kcal: null, proteinG: null, carbG: null, fatG: null };
    }
    const avgOf = (getter: (p: HistoryDayPoint) => number | null) => {
      const vals = pts.map(getter).filter((v): v is number => v !== null);
      if (vals.length === 0) return null;
      return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
    };
    const kcalAvg = avgOf((p) => p.actualKcal);
    return {
      kcal: kcalAvg !== null ? Math.round(kcalAvg) : null,
      proteinG: avgOf((p) => p.proteinG),
      carbG: avgOf((p) => p.carbG),
      fatG: avgOf((p) => p.fatG),
    };
  };

  return {
    days,
    totalDaysInRange: dates.length,
    loggedDaysCount,
    completeDaysCount,
    incompleteDaysCount,
    noDataDaysCount,
    onTargetDaysCount,
    aboveTargetDaysCount,
    completeDaysAvg: calcAvg(completePoints),
    allLoggedDaysAvg: calcAvg(allLoggedPoints),
  };
}
