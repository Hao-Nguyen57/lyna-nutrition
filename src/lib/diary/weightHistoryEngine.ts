import { shiftDateString } from './dateUtils';
import { WeightChartViewMode, WeightLogEntry } from '../../types/weightLog';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function sortWeightLogs(entries: WeightLogEntry[]): WeightLogEntry[] {
  return [...entries].sort((a, b) => {
    const keyA = `${a.date}T${a.time}`;
    const keyB = `${b.date}T${b.time}`;
    if (keyA !== keyB) return keyA.localeCompare(keyB);
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function normalizeWeightLogEntry(raw: unknown): WeightLogEntry | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Partial<WeightLogEntry>;
  if (typeof r.date !== 'string' || !DATE_RE.test(r.date)) return null;
  const weightKg = Number(r.weightKg);
  if (!Number.isFinite(weightKg) || weightKg < 10 || weightKg > 250) return null;
  const time = typeof r.time === 'string' && TIME_RE.test(r.time) ? r.time : '08:00';
  const id =
    typeof r.id === 'string' && r.id.trim()
      ? r.id.trim()
      : `wt_${r.date}_${time.replace(':', '')}_${Math.random().toString(36).slice(2, 7)}`;
  const createdAt =
    typeof r.createdAt === 'string' && r.createdAt.trim()
      ? r.createdAt
      : new Date().toISOString();
  const note = typeof r.note === 'string' && r.note.trim() ? r.note.trim() : undefined;
  return {
    id,
    date: r.date,
    time,
    weightKg: round2(weightKg),
    ...(note ? { note } : {}),
    createdAt,
  };
}

export function normalizeWeightLogs(raw: unknown): WeightLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: WeightLogEntry[] = [];
  for (const item of raw) {
    const entry = normalizeWeightLogEntry(item);
    if (entry && !seen.has(entry.id)) {
      seen.add(entry.id);
      out.push(entry);
    }
  }
  return sortWeightLogs(out);
}

export function createWeightLogEntry(params: {
  date: string;
  time?: string;
  weightKg: number;
  note?: string;
}): { ok: boolean; error?: string; entry?: WeightLogEntry } {
  const date = (params.date ?? '').trim();
  if (!DATE_RE.test(date)) {
    return { ok: false, error: 'Ngày ghi nhận không hợp lệ (cần định dạng YYYY-MM-DD).' };
  }
  const time = (params.time ?? '08:00').trim();
  if (!TIME_RE.test(time)) {
    return { ok: false, error: 'Giờ ghi nhận không hợp lệ (cần định dạng HH:mm).' };
  }
  const weightKg = Number(params.weightKg);
  if (!Number.isFinite(weightKg) || weightKg < 10 || weightKg > 250) {
    return { ok: false, error: 'Cân nặng cần nằm trong khoảng 10 – 250 kg.' };
  }
  const nowIso = new Date().toISOString();
  const note = params.note?.trim();
  return {
    ok: true,
    entry: {
      id: `wt_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      date,
      time,
      weightKg: round2(weightKg),
      ...(note ? { note } : {}),
      createdAt: nowIso,
    },
  };
}

export interface WeightChartPoint {
  key: string;
  /** Short X-axis label */
  label: string;
  /** Detailed tooltip title */
  fullLabel: string;
  /** Plotted weight (kg): exact weight for day/custom; period average for month/year */
  weightKg: number;
  latestKg: number;
  minKg: number;
  maxKg: number;
  count: number;
  note?: string;
}

export interface WeightChartSeriesResult {
  mode: WeightChartViewMode;
  rangeLabel: string;
  points: WeightChartPoint[];
  filteredEntries: WeightLogEntry[];
  stats: {
    latestKg: number | null;
    firstKg: number | null;
    deltaKg: number | null;
    minKg: number | null;
    maxKg: number | null;
    count: number;
  };
}

function formatShortDateVi(isoDate: string, includeYear = false): string {
  const [y, m, d] = isoDate.split('-');
  return includeYear ? `${d}/${m}/${y}` : `${d}/${m}`;
}

function shiftMonthKey(yearMonth: string, deltaMonths: number): string {
  const [yStr, mStr] = yearMonth.split('-');
  const total = Number(yStr) * 12 + (Number(mStr) - 1) + deltaMonths;
  const ny = Math.floor(total / 12);
  const nm = ((total % 12) + 12) % 12 + 1;
  return `${ny}-${String(nm).padStart(2, '0')}`;
}

export function buildWeightChartSeries(params: {
  entries: WeightLogEntry[];
  mode: WeightChartViewMode;
  todayStr: string;
  customStart?: string;
  customEnd?: string;
}): WeightChartSeriesResult {
  const { mode, todayStr } = params;
  const sorted = sortWeightLogs(params.entries);

  let filteredEntries: WeightLogEntry[] = [];
  let rangeLabel = '';
  let points: WeightChartPoint[] = [];

  if (mode === 'day') {
    const start = shiftDateString(todayStr, -29);
    filteredEntries = sorted.filter((e) => e.date >= start && e.date <= todayStr);
    rangeLabel = `Theo ngày (30 ngày gần nhất: ${formatShortDateVi(start)} – ${formatShortDateVi(todayStr)})`;

    const countByDate = new Map<string, number>();
    for (const e of filteredEntries) {
      countByDate.set(e.date, (countByDate.get(e.date) ?? 0) + 1);
    }
    points = filteredEntries.map((e) => {
      const multi = (countByDate.get(e.date) ?? 0) > 1;
      return {
        key: e.id,
        label: multi ? `${formatShortDateVi(e.date)} ${e.time}` : formatShortDateVi(e.date),
        fullLabel: `${formatShortDateVi(e.date, true)} lúc ${e.time}`,
        weightKg: e.weightKg,
        latestKg: e.weightKg,
        minKg: e.weightKg,
        maxKg: e.weightKg,
        count: 1,
        note: e.note,
      };
    });
  } else if (mode === 'month') {
    const endMonth = todayStr.slice(0, 7);
    const startMonth = shiftMonthKey(endMonth, -11);
    filteredEntries = sorted.filter((e) => {
      const ym = e.date.slice(0, 7);
      return ym >= startMonth && ym <= endMonth;
    });
    rangeLabel = `Theo tháng (12 tháng gần nhất: ${startMonth.slice(5)}/${startMonth.slice(0, 4)} – ${endMonth.slice(5)}/${endMonth.slice(0, 4)})`;

    const grouped = new Map<string, WeightLogEntry[]>();
    for (const e of filteredEntries) {
      const ym = e.date.slice(0, 7);
      const list = grouped.get(ym) ?? [];
      list.push(e);
      grouped.set(ym, list);
    }
    points = Array.from(grouped.entries()).map(([ym, list]) => {
      const weights = list.map((x) => x.weightKg);
      const avg = round2(weights.reduce((s, v) => s + v, 0) / weights.length);
      const [y, m] = ym.split('-');
      return {
        key: ym,
        label: `${m}/${y}`,
        fullLabel: `Tháng ${m}/${y} (${list.length} lần ghi)`,
        weightKg: avg,
        latestKg: list[list.length - 1].weightKg,
        minKg: Math.min(...weights),
        maxKg: Math.max(...weights),
        count: list.length,
      };
    });
  } else if (mode === 'year') {
    filteredEntries = sorted;
    rangeLabel = 'Theo năm (toàn bộ các năm đã ghi nhận)';

    const grouped = new Map<string, WeightLogEntry[]>();
    for (const e of filteredEntries) {
      const y = e.date.slice(0, 4);
      const list = grouped.get(y) ?? [];
      list.push(e);
      grouped.set(y, list);
    }
    points = Array.from(grouped.entries()).map(([y, list]) => {
      const weights = list.map((x) => x.weightKg);
      const avg = round2(weights.reduce((s, v) => s + v, 0) / weights.length);
      return {
        key: y,
        label: y,
        fullLabel: `Năm ${y} (${list.length} lần ghi)`,
        weightKg: avg,
        latestKg: list[list.length - 1].weightKg,
        minKg: Math.min(...weights),
        maxKg: Math.max(...weights),
        count: list.length,
      };
    });
  } else {
    const rawStart = params.customStart && DATE_RE.test(params.customStart)
      ? params.customStart
      : shiftDateString(todayStr, -29);
    const rawEnd = params.customEnd && DATE_RE.test(params.customEnd)
      ? params.customEnd
      : todayStr;
    const start = rawStart <= rawEnd ? rawStart : rawEnd;
    const end = rawEnd >= rawStart ? rawEnd : rawStart;
    filteredEntries = sorted.filter((e) => e.date >= start && e.date <= end);
    rangeLabel = `Tùy chỉnh (${formatShortDateVi(start, true)} – ${formatShortDateVi(end, true)})`;

    const spansMultipleYears = start.slice(0, 4) !== end.slice(0, 4);
    const countByDate = new Map<string, number>();
    for (const e of filteredEntries) {
      countByDate.set(e.date, (countByDate.get(e.date) ?? 0) + 1);
    }
    points = filteredEntries.map((e) => {
      const multi = (countByDate.get(e.date) ?? 0) > 1;
      const dLabel = formatShortDateVi(e.date, spansMultipleYears);
      return {
        key: e.id,
        label: multi ? `${dLabel} ${e.time}` : dLabel,
        fullLabel: `${formatShortDateVi(e.date, true)} lúc ${e.time}`,
        weightKg: e.weightKg,
        latestKg: e.weightKg,
        minKg: e.weightKg,
        maxKg: e.weightKg,
        count: 1,
        note: e.note,
      };
    });
  }

  const weights = filteredEntries.map((e) => e.weightKg);
  const firstKg = weights.length > 0 ? weights[0] : null;
  const latestKg = weights.length > 0 ? weights[weights.length - 1] : null;
  const deltaKg = firstKg !== null && latestKg !== null ? round2(latestKg - firstKg) : null;

  return {
    mode,
    rangeLabel,
    points,
    filteredEntries,
    stats: {
      latestKg,
      firstKg,
      deltaKg,
      minKg: weights.length > 0 ? Math.min(...weights) : null,
      maxKg: weights.length > 0 ? Math.max(...weights) : null,
      count: filteredEntries.length,
    },
  };
}
