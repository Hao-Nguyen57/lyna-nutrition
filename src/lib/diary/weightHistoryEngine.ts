import { DEFAULT_TIMEZONE, getTodayDateString, shiftDateString } from './dateUtils';
import { WeightChartViewMode, WeightLogEntry } from '../../types/weightLog';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^\d{2}:\d{2}$/;

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

/**
 * Validates that a YYYY-MM-DD string represents an actual calendar date
 * (rejects non-existent dates like 2026-02-31, 2025-02-29, 2026-04-31, 2026-13-01).
 */
export function isValidCalendarDate(dateStr: string): boolean {
  if (typeof dateStr !== 'string' || !DATE_RE.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  if (y < 1900 || y > 2200 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

/**
 * Validates that a HH:mm string represents a real 24-hour clock time (00:00..23:59).
 */
export function isValidTimeHHMM(timeStr: string): boolean {
  if (typeof timeStr !== 'string' || !TIME_RE.test(timeStr)) return false;
  const [h, m] = timeStr.split(':').map(Number);
  return h >= 0 && h <= 23 && m >= 0 && m <= 59;
}

export function sortWeightLogs(entries: WeightLogEntry[]): WeightLogEntry[] {
  return [...entries].sort((a, b) => {
    const keyA = `${a.date}T${a.time}`;
    const keyB = `${b.date}T${b.time}`;
    if (keyA !== keyB) return keyA.localeCompare(keyB);
    return a.createdAt.localeCompare(b.createdAt);
  });
}

export function normalizeWeightLogEntry(
  raw: unknown,
  maxDateStr?: string
): WeightLogEntry | null {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const r = raw as Partial<WeightLogEntry>;
  if (typeof r.date !== 'string' || !isValidCalendarDate(r.date)) return null;
  if (maxDateStr && r.date > maxDateStr) return null;
  const weightKg = Number(r.weightKg);
  if (!Number.isFinite(weightKg) || weightKg < 10 || weightKg > 250) return null;
  const time = r.time === undefined ? '08:00' : r.time;
  if (typeof time !== 'string' || !isValidTimeHHMM(time)) return null;
  const id =
    typeof r.id === 'string' && r.id.trim()
      ? r.id.trim()
      : `wt_${r.date}_${time.replace(':', '')}_${Math.random().toString(36).slice(2, 7)}`;
  const createdAt =
    typeof r.createdAt === 'string' && r.createdAt.trim()
      ? r.createdAt
      : new Date().toISOString();
  const note = typeof r.note === 'string' && r.note.trim() ? r.note.trim() : undefined;
  const prevWeight =
    r.previousProfileWeightKg !== undefined && r.previousProfileWeightKg !== null
      ? Number(r.previousProfileWeightKg)
      : NaN;
  const validPrevWeight =
    Number.isFinite(prevWeight) && prevWeight >= 10 && prevWeight <= 250
      ? round2(prevWeight)
      : undefined;
  return {
    id,
    date: r.date,
    time,
    weightKg: round2(weightKg),
    ...(note ? { note } : {}),
    ...(typeof r.syncedToProfile === 'boolean' ? { syncedToProfile: r.syncedToProfile } : {}),
    ...(validPrevWeight !== undefined ? { previousProfileWeightKg: validPrevWeight } : {}),
    createdAt,
  };
}

export function normalizeWeightLogs(raw: unknown, maxDateStr?: string): WeightLogEntry[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: WeightLogEntry[] = [];
  for (const item of raw) {
    const entry = normalizeWeightLogEntry(item, maxDateStr);
    if (entry && !seen.has(entry.id)) {
      seen.add(entry.id);
      out.push(entry);
    }
  }
  return sortWeightLogs(out);
}

/**
 * Strictly validates `weightLogs` during JSON backup import:
 * - `undefined` is allowed for backward compatibility with older backups (returns empty list)
 * - Non-array values (e.g. "invalid", null, {}) are REJECTED with a clear error
 * - Any entry with invalid calendar date (e.g. 2026-02-31), future date (relative to app timezone),
 *   invalid clock time (e.g. 29:99), or invalid weight (< 10 or > 250 kg) is REJECTED so existing data is never overwritten.
 */
export function validateWeightLogsForImport(
  raw: unknown,
  timezone = DEFAULT_TIMEZONE,
  todayOverride?: string
): { ok: boolean; error?: string; entries?: WeightLogEntry[] } {
  if (raw === undefined) {
    return { ok: true, entries: [] };
  }
  if (!Array.isArray(raw)) {
    return {
      ok: false,
      error:
        'Cấu trúc dữ liệu cân nặng (weightLogs) không hợp lệ (phải là danh sách mảng). Dữ liệu hiện tại được giữ nguyên.',
    };
  }
  const todayStr = todayOverride ?? getTodayDateString(timezone);
  const seen = new Set<string>();
  const valid: WeightLogEntry[] = [];

  for (let i = 0; i < raw.length; i++) {
    const item = raw[i];
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      return {
        ok: false,
        error: `Mốc cân nặng #${i + 1} không đúng định dạng đối tượng. Dữ liệu hiện tại được giữ nguyên.`,
      };
    }
    const r = item as Record<string, unknown>;
    if (typeof r.date !== 'string' || !isValidCalendarDate(r.date)) {
      return {
        ok: false,
        error: `Mốc cân nặng #${i + 1} có ngày không tồn tại trên lịch (${String(r.date ?? '')}). Dữ liệu hiện tại được giữ nguyên.`,
      };
    }
    if (r.date > todayStr) {
      return {
        ok: false,
        error: `Mốc cân nặng #${i + 1} có ngày trong tương lai (${r.date} > ${todayStr}). Dữ liệu hiện tại được giữ nguyên.`,
      };
    }
    if (r.time !== undefined && (typeof r.time !== 'string' || !isValidTimeHHMM(r.time))) {
      return {
        ok: false,
        error: `Mốc cân nặng #${i + 1} có giờ không hợp lệ (${String(r.time)}). Dữ liệu hiện tại được giữ nguyên.`,
      };
    }
    const weightKg = typeof r.weightKg === 'number' ? r.weightKg : Number(r.weightKg);
    if (
      r.weightKg === null ||
      r.weightKg === '' ||
      typeof r.weightKg === 'boolean' ||
      !Number.isFinite(weightKg) ||
      weightKg < 10 ||
      weightKg > 250
    ) {
      return {
        ok: false,
        error: `Mốc cân nặng #${i + 1} có cân nặng không hợp lệ (cần trong khoảng 10–250 kg). Dữ liệu hiện tại được giữ nguyên.`,
      };
    }

    if (
      r.previousProfileWeightKg !== undefined &&
      r.previousProfileWeightKg !== null &&
      (typeof r.previousProfileWeightKg === 'boolean' ||
        r.previousProfileWeightKg === '' ||
        !Number.isFinite(Number(r.previousProfileWeightKg)) ||
        Number(r.previousProfileWeightKg) < 10 ||
        Number(r.previousProfileWeightKg) > 250)
    ) {
      return {
        ok: false,
        error: `Mốc cân nặng #${i + 1} có cân nặng trước đồng bộ không hợp lệ (cần trong khoảng 10–250 kg). Dữ liệu hiện tại được giữ nguyên.`,
      };
    }

    const normalized = normalizeWeightLogEntry(item, todayStr);
    if (!normalized) {
      return {
        ok: false,
        error: `Mốc cân nặng #${i + 1} không hợp lệ. Dữ liệu hiện tại được giữ nguyên.`,
      };
    }
    if (!seen.has(normalized.id)) {
      seen.add(normalized.id);
      valid.push(normalized);
    }
  }

  return { ok: true, entries: sortWeightLogs(valid) };
}

export function createWeightLogEntry(params: {
  date: string;
  time?: string;
  weightKg: number;
  note?: string;
  syncedToProfile?: boolean;
  previousProfileWeightKg?: number;
  todayStr?: string;
  timezone?: string;
}): { ok: boolean; error?: string; entry?: WeightLogEntry } {
  const date = (params.date ?? '').trim();
  if (!isValidCalendarDate(date)) {
    return { ok: false, error: 'Ngày ghi nhận không hợp lệ hoặc không tồn tại trên lịch (YYYY-MM-DD).' };
  }
  const maxDate = params.todayStr ?? getTodayDateString(params.timezone ?? DEFAULT_TIMEZONE);
  if (date > maxDate) {
    return {
      ok: false,
      error: `Không thể ghi mốc cân nặng cho ngày trong tương lai (${date} > ${maxDate}).`,
    };
  }
  const time = (params.time ?? '08:00').trim();
  if (!isValidTimeHHMM(time)) {
    return { ok: false, error: 'Giờ ghi nhận không hợp lệ (cần từ 00:00 đến 23:59).' };
  }
  const weightKg = Number(params.weightKg);
  if (!Number.isFinite(weightKg) || weightKg < 10 || weightKg > 250) {
    return { ok: false, error: 'Cân nặng cần nằm trong khoảng 10 – 250 kg.' };
  }
  const prevRaw =
    params.previousProfileWeightKg !== undefined ? Number(params.previousProfileWeightKg) : NaN;
  const previousProfileWeightKg =
    params.syncedToProfile &&
    Number.isFinite(prevRaw) &&
    prevRaw >= 10 &&
    prevRaw <= 250
      ? round2(prevRaw)
      : undefined;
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
      ...(typeof params.syncedToProfile === 'boolean'
        ? { syncedToProfile: params.syncedToProfile }
        : {}),
      ...(previousProfileWeightKg !== undefined ? { previousProfileWeightKg } : {}),
      createdAt: nowIso,
    },
  };
}

export type WeightDeletionRestoreSource =
  | 'previous_synced_entry'
  | 'pre_sync_profile_weight'
  | 'manual_only'
  | null;

/**
 * Determines whether deleting a weight log entry should prompt the user to choose a replacement Profile weight:
 * - Only triggers if `deletedEntry.syncedToProfile === true`
 * - Only triggers if `currentProfileWeightKg` still matches `deletedEntry.weightKg` (respects manual edits in Profile)
 * - Only triggers if `deletedEntry` was the chronologically latest synced entry
 * - Priority for suggested replacement:
 *   1. Latest remaining entry with `syncedToProfile === true` ('previous_synced_entry')
 *   2. Stored `deletedEntry.previousProfileWeightKg` when no synced entries remain ('pre_sync_profile_weight')
 *   3. Otherwise 'manual_only' (user can keep current weight or type a new weight; never fabricates a previous weight)
 */
export function evaluateWeightDeletionProfileSync(params: {
  deletedEntry: WeightLogEntry;
  remainingEntries: WeightLogEntry[];
  currentProfileWeightKg?: number | null;
}): {
  shouldPromptRestore: boolean;
  restoreSource: WeightDeletionRestoreSource;
  suggestedWeightKg: number | null;
  suggestedEntry: WeightLogEntry | null;
} {
  const { deletedEntry, remainingEntries, currentProfileWeightKg } = params;
  if (!deletedEntry.syncedToProfile) {
    return {
      shouldPromptRestore: false,
      restoreSource: null,
      suggestedWeightKg: null,
      suggestedEntry: null,
    };
  }
  if (
    currentProfileWeightKg === undefined ||
    currentProfileWeightKg === null ||
    !Number.isFinite(currentProfileWeightKg) ||
    Math.abs(currentProfileWeightKg - deletedEntry.weightKg) >= 0.05
  ) {
    return {
      shouldPromptRestore: false,
      restoreSource: null,
      suggestedWeightKg: null,
      suggestedEntry: null,
    };
  }

  const deletedKey = `${deletedEntry.date}T${deletedEntry.time}`;
  const remainingSynced = sortWeightLogs(
    remainingEntries.filter((e) => e.syncedToProfile === true)
  );

  // If a newer synced entry still exists, the deleted entry was NOT the active synced weight
  const hasNewerSynced = remainingSynced.some((e) => `${e.date}T${e.time}` > deletedKey);
  if (hasNewerSynced) {
    return {
      shouldPromptRestore: false,
      restoreSource: null,
      suggestedWeightKg: null,
      suggestedEntry: null,
    };
  }

  const fallbackEntry =
    remainingSynced.length > 0 ? remainingSynced[remainingSynced.length - 1] : null;
  if (fallbackEntry) {
    return {
      shouldPromptRestore: true,
      restoreSource: 'previous_synced_entry',
      suggestedWeightKg: fallbackEntry.weightKg,
      suggestedEntry: fallbackEntry,
    };
  }

  // Sole / last synced entry deleted: offer pre-sync profile weight if validly stored and distinct
  const preSync = deletedEntry.previousProfileWeightKg;
  if (
    typeof preSync === 'number' &&
    Number.isFinite(preSync) &&
    preSync >= 10 &&
    preSync <= 250 &&
    Math.abs(preSync - deletedEntry.weightKg) >= 0.05
  ) {
    return {
      shouldPromptRestore: true,
      restoreSource: 'pre_sync_profile_weight',
      suggestedWeightKg: round2(preSync),
      suggestedEntry: null,
    };
  }

  // Legacy synced entry without stored previousProfileWeightKg (or unchanged weight): prompt manual/keep only
  return {
    shouldPromptRestore: true,
    restoreSource: 'manual_only',
    suggestedWeightKg: null,
    suggestedEntry: null,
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
  const nm = (((total % 12) + 12) % 12) + 1;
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
  // Apply uniform strict validation across all 4 views (reject invalid calendar dates, invalid times, and future dates)
  const sorted = sortWeightLogs(
    params.entries.filter(
      (e) =>
        isValidCalendarDate(e.date) &&
        e.date <= todayStr &&
        isValidTimeHHMM(e.time) &&
        Number.isFinite(e.weightKg) &&
        e.weightKg >= 10 &&
        e.weightKg <= 250
    )
  );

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
    const rawStart =
      params.customStart && isValidCalendarDate(params.customStart)
        ? params.customStart
        : shiftDateString(todayStr, -29);
    const rawEndRaw =
      params.customEnd && isValidCalendarDate(params.customEnd) ? params.customEnd : todayStr;
    const rawEnd = rawEndRaw > todayStr ? todayStr : rawEndRaw;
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
