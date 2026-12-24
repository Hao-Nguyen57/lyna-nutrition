import React, { useEffect, useMemo, useState } from 'react';
import {
  CartesianGrid,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Plus, RotateCcw, Scale, Trash2 } from 'lucide-react';
import { shiftDateString } from '../../lib/diary/dateUtils';
import {
  buildWeightChartSeries,
  evaluateWeightDeletionProfileSync,
  WeightChartPoint,
  WeightDeletionRestoreSource,
} from '../../lib/diary/weightHistoryEngine';
import { WeightChartViewMode, WeightLogEntry } from '../../types/weightLog';

interface WeightProgressChartCardProps {
  todayStr: string;
  weightLogs: WeightLogEntry[];
  currentWeightKg?: number;
  targetWeightKg?: number;
  onAddWeightEntry: (params: {
    date: string;
    time: string;
    weightKg: number;
    note?: string;
    syncedToProfile?: boolean;
    previousProfileWeightKg?: number;
  }) => { ok: boolean; error?: string; entry?: WeightLogEntry };
  onRemoveWeightEntry: (id: string) => void;
  onSyncProfileWeight?: (weightKg: number) => void;
}

function getCurrentLocalTimeHHMM(): string {
  const now = new Date();
  return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
}

export const WeightProgressChartCard: React.FC<WeightProgressChartCardProps> = ({
  todayStr,
  weightLogs,
  currentWeightKg,
  targetWeightKg,
  onAddWeightEntry,
  onRemoveWeightEntry,
  onSyncProfileWeight,
}) => {
  const [viewMode, setViewMode] = useState<WeightChartViewMode>('day');
  const [customStart, setCustomStart] = useState<string>(shiftDateString(todayStr, -29));
  const [customEnd, setCustomEnd] = useState<string>(todayStr);

  const [formOpen, setFormOpen] = useState<boolean>(weightLogs.length === 0);
  const [dateInput, setDateInput] = useState<string>(todayStr);
  const [timeInput, setTimeInput] = useState<string>(() => getCurrentLocalTimeHHMM());
  const [weightInput, setWeightInput] = useState<string>(
    currentWeightKg ? String(currentWeightKg) : ''
  );
  const [noteInput, setNoteInput] = useState<string>('');
  const [syncToProfile, setSyncToProfile] = useState<boolean>(true);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [showAllLogs, setShowAllLogs] = useState<boolean>(false);
  const [pendingRestorePrompt, setPendingRestorePrompt] = useState<{
    deletedWeightKg: number;
    restoreSource: WeightDeletionRestoreSource;
    suggestedWeightKg: number | null;
    suggestedDate?: string;
    suggestedTime?: string;
  } | null>(null);
  const [customRestoreWeight, setCustomRestoreWeight] = useState<string>('');
  const [customRestoreError, setCustomRestoreError] = useState<string | null>(null);

  useEffect(() => {
    if (currentWeightKg && Number.isFinite(currentWeightKg)) {
      setWeightInput(String(currentWeightKg));
    }
  }, [currentWeightKg]);

  const series = useMemo(
    () =>
      buildWeightChartSeries({
        entries: weightLogs,
        mode: viewMode,
        todayStr,
        customStart,
        customEnd,
      }),
    [weightLogs, viewMode, todayStr, customStart, customEnd]
  );

  const yDomain = useMemo((): [number, number] | ['auto', 'auto'] => {
    if (series.points.length === 0) return ['auto', 'auto'];
    const vals = series.points.map((p) => p.weightKg);
    if (targetWeightKg && Number.isFinite(targetWeightKg)) {
      vals.push(targetWeightKg);
    }
    const min = Math.min(...vals);
    const max = Math.max(...vals);
    const pad = Math.max(0.5, Math.round((max - min) * 0.2 * 10) / 10);
    return [Math.max(0, Math.floor((min - pad) * 10) / 10), Math.ceil((max + pad) * 10) / 10];
  }, [series.points, targetWeightKg]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);
    setPendingRestorePrompt(null);
    const parsedWeight = Number(weightInput);

    // Determine whether this entry will actually become the latest synced profile weight
    const newKey = `${dateInput}T${timeInput}`;
    const latestExisting = weightLogs.reduce<string | null>((acc, item) => {
      const k = `${item.date}T${item.time}`;
      return !acc || k > acc ? k : acc;
    }, null);
    const willSyncProfile = Boolean(
      syncToProfile && onSyncProfileWeight && (!latestExisting || newKey >= latestExisting)
    );

    const res = onAddWeightEntry({
      date: dateInput,
      time: timeInput,
      weightKg: parsedWeight,
      note: noteInput,
      syncedToProfile: willSyncProfile,
      previousProfileWeightKg: willSyncProfile ? currentWeightKg : undefined,
    });
    if (!res.ok) {
      setFormError(res.error ?? 'Không thể lưu mốc cân nặng.');
      return;
    }

    if (willSyncProfile && onSyncProfileWeight && res.entry) {
      onSyncProfileWeight(res.entry.weightKg);
    }

    setNoteInput('');
    setFormSuccess(
      `Đã ghi ${res.entry?.weightKg.toLocaleString('vi-VN')} kg (${dateInput} ${timeInput})${
        willSyncProfile ? ' và cập nhật vào Hồ sơ.' : '.'
      }`
    );
  };

  const handleDeleteEntry = (entry: WeightLogEntry) => {
    const remaining = weightLogs.filter((x) => x.id !== entry.id);
    onRemoveWeightEntry(entry.id);
    setFormError(null);
    setFormSuccess(null);

    if (onSyncProfileWeight) {
      const syncEval = evaluateWeightDeletionProfileSync({
        deletedEntry: entry,
        remainingEntries: remaining,
        currentProfileWeightKg: currentWeightKg,
      });
      if (syncEval.shouldPromptRestore) {
        setPendingRestorePrompt({
          deletedWeightKg: entry.weightKg,
          restoreSource: syncEval.restoreSource,
          suggestedWeightKg: syncEval.suggestedWeightKg,
          suggestedDate: syncEval.suggestedEntry?.date,
          suggestedTime: syncEval.suggestedEntry?.time,
        });
        setCustomRestoreWeight('');
        setCustomRestoreError(null);
        return;
      }
    }
    setPendingRestorePrompt(null);
  };

  const handleApplyCustomRestoreWeight = () => {
    if (!onSyncProfileWeight || !pendingRestorePrompt) return;
    const parsed = Number(customRestoreWeight);
    if (!Number.isFinite(parsed) || parsed < 10 || parsed > 250) {
      setCustomRestoreError('Vui lòng nhập cân nặng hợp lệ trong khoảng 10 – 250 kg.');
      return;
    }
    const rounded = Math.round(parsed * 100) / 100;
    onSyncProfileWeight(rounded);
    setCustomRestoreError(null);
    setCustomRestoreWeight('');
    setFormSuccess(
      `Đã cập nhật cân nặng Hồ sơ thành ${rounded.toLocaleString('vi-VN')} kg và đồng bộ mục tiêu dinh dưỡng.`
    );
    setPendingRestorePrompt(null);
  };

  const recentEntries = useMemo(
    () => [...series.filteredEntries].reverse(),
    [series.filteredEntries]
  );
  const visibleEntries = showAllLogs ? recentEntries : recentEntries.slice(0, 4);

  return (
    <div
      data-testid="weight-progress-card"
      className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5"
    >
      {/* Card Header */}
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
            <Scale className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-900">
              Biến động cân nặng theo thời gian (kg)
            </h3>
            <p className="text-[11px] text-slate-500 mt-0.5">{series.rangeLabel}</p>
          </div>
        </div>

        <button
          type="button"
          data-testid="toggle-weight-form-btn"
          onClick={() => {
            setFormOpen((v) => !v);
            setFormError(null);
            setFormSuccess(null);
          }}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          {formOpen ? 'Ẩn biểu mẫu' : 'Ghi cân nặng'}
        </button>
      </div>

      {/* View Mode Switcher: Ngày / Tháng / Năm / Tùy chỉnh */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'day', label: 'Theo ngày' },
              { id: 'month', label: 'Theo tháng' },
              { id: 'year', label: 'Theo năm' },
              { id: 'custom', label: 'Tùy chỉnh' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              data-testid={`weight-mode-${tab.id}`}
              onClick={() => setViewMode(tab.id)}
              className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                viewMode === tab.id
                  ? 'bg-[#176B57] text-white border-[#176B57]'
                  : 'bg-[#F3F6F5] text-slate-700 border-transparent hover:border-[#72B5A0]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {series.stats.latestKg !== null && (
          <div className="flex items-center gap-1.5 text-[11px]">
            <span className="font-bold text-slate-900">
              Gần nhất: {series.stats.latestKg.toLocaleString('vi-VN')} kg
            </span>
            {series.stats.deltaKg !== null && series.stats.count > 1 && (
              <span
                className={`px-1.5 py-0.5 rounded-full font-semibold ${
                  series.stats.deltaKg === 0
                    ? 'bg-slate-100 text-slate-600'
                    : series.stats.deltaKg < 0
                    ? 'bg-[#25b694]/15 text-[#156955]'
                    : 'bg-[#faefdc] text-[#8c5d12]'
                }`}
              >
                {series.stats.deltaKg > 0 ? '+' : ''}
                {series.stats.deltaKg.toLocaleString('vi-VN')} kg
              </span>
            )}
          </div>
        )}
      </div>

      {/* Custom Date Range Picker */}
      {viewMode === 'custom' && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs bg-[#F3F6F5] rounded-xl px-3 py-2">
          <span className="text-[11px] font-medium text-slate-600 mr-1">Khoảng thời gian:</span>
          <input
            type="date"
            data-testid="weight-custom-start"
            value={customStart}
            max={todayStr}
            onChange={(e) => setCustomStart(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
            aria-label="Từ ngày"
          />
          <span className="text-slate-400">→</span>
          <input
            type="date"
            data-testid="weight-custom-end"
            value={customEnd}
            max={todayStr}
            onChange={(e) => setCustomEnd(e.target.value)}
            className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs"
            aria-label="Đến ngày"
          />
        </div>
      )}

      {/* Weight Check-in Form */}
      {formOpen && (
        <form
          onSubmit={handleSubmit}
          data-testid="weight-entry-form"
          className="rounded-xl border border-slate-200 bg-[#F9FBFA] p-3 space-y-2.5 text-xs"
        >
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Ngày</label>
              <input
                type="date"
                data-testid="weight-input-date"
                value={dateInput}
                max={todayStr}
                onChange={(e) => setDateInput(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">Giờ</label>
              <input
                type="time"
                data-testid="weight-input-time"
                value={timeInput}
                onChange={(e) => setTimeInput(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Cân nặng (kg)
              </label>
              <input
                type="number"
                data-testid="weight-input-kg"
                step="0.1"
                min={10}
                max={250}
                value={weightInput}
                onChange={(e) => setWeightInput(e.target.value)}
                placeholder="VD: 64.5"
                required
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 mb-1">
                Ghi chú (tùy chọn)
              </label>
              <input
                type="text"
                data-testid="weight-input-note"
                value={noteInput}
                onChange={(e) => setNoteInput(e.target.value)}
                placeholder="Sáng trước ăn..."
                className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            {onSyncProfileWeight ? (
              <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer">
                <input
                  type="checkbox"
                  checked={syncToProfile}
                  onChange={(e) => setSyncToProfile(e.target.checked)}
                  className="rounded border-slate-300 text-[#176B57]"
                />
                Cập nhật vào Hồ sơ khi là mốc mới nhất
              </label>
            ) : (
              <span />
            )}

            <button
              type="submit"
              data-testid="save-weight-entry-btn"
              className="px-3 py-1.5 rounded-lg bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold transition-colors"
            >
              Lưu cân nặng
            </button>
          </div>

          {formError && <p className="text-[11px] font-medium text-[#9a4635]">{formError}</p>}
        </form>
      )}

      {formSuccess && (
        <p
          data-testid="weight-action-feedback"
          className="rounded-lg bg-[#25b694]/15 px-3 py-1.5 text-[11px] font-medium text-[#156955]"
        >
          {formSuccess}
        </p>
      )}

      {/* Sync-back confirmation banner when deleting a weight entry that synced to Profile */}
      {pendingRestorePrompt && onSyncProfileWeight && (
        <div
          data-testid="weight-delete-sync-prompt"
          className="rounded-xl border border-[#E5AD52]/60 bg-[#faefdc] p-3.5 space-y-2.5 text-xs text-[#8c5d12]"
        >
          <p className="leading-relaxed">
            {pendingRestorePrompt.restoreSource === 'previous_synced_entry' &&
            pendingRestorePrompt.suggestedWeightKg !== null ? (
              <>
                Mốc <strong>{pendingRestorePrompt.deletedWeightKg.toLocaleString('vi-VN')} kg</strong>{' '}
                vừa xóa đang đồng bộ với Hồ sơ cá nhân. Bạn có thể khôi phục về mốc đồng bộ gần nhất{' '}
                <strong>
                  {pendingRestorePrompt.suggestedWeightKg.toLocaleString('vi-VN')} kg
                </strong>{' '}
                ({pendingRestorePrompt.suggestedDate} · {pendingRestorePrompt.suggestedTime}), nhập
                cân nặng mới hoặc giữ nguyên cân nặng hiện tại.
              </>
            ) : pendingRestorePrompt.restoreSource === 'pre_sync_profile_weight' &&
              pendingRestorePrompt.suggestedWeightKg !== null ? (
              <>
                Mốc <strong>{pendingRestorePrompt.deletedWeightKg.toLocaleString('vi-VN')} kg</strong>{' '}
                vừa xóa là mốc đồng bộ cuối cùng với Hồ sơ cá nhân. Bạn có thể khôi phục cân nặng
                trước khi đồng bộ (
                <strong>
                  {pendingRestorePrompt.suggestedWeightKg.toLocaleString('vi-VN')} kg
                </strong>
                ), nhập cân nặng hiện tại mới hoặc giữ nguyên{' '}
                <strong>{pendingRestorePrompt.deletedWeightKg.toLocaleString('vi-VN')} kg</strong>.
              </>
            ) : (
              <>
                Mốc <strong>{pendingRestorePrompt.deletedWeightKg.toLocaleString('vi-VN')} kg</strong>{' '}
                vừa xóa là mốc đồng bộ cuối cùng với Hồ sơ cá nhân (chưa lưu cân nặng trước đồng bộ).
                Bạn có thể giữ nguyên{' '}
                <strong>{pendingRestorePrompt.deletedWeightKg.toLocaleString('vi-VN')} kg</strong>{' '}
                hoặc nhập cân nặng hiện tại mới.
              </>
            )}
          </p>

          <div className="flex flex-wrap items-center gap-2">
            {pendingRestorePrompt.suggestedWeightKg !== null && (
              <button
                type="button"
                data-testid="confirm-restore-weight-btn"
                onClick={() => {
                  const targetKg = pendingRestorePrompt.suggestedWeightKg!;
                  onSyncProfileWeight(targetKg);
                  setFormSuccess(
                    `Đã khôi phục cân nặng Hồ sơ về ${targetKg.toLocaleString('vi-VN')} kg và đồng bộ mục tiêu dinh dưỡng.`
                  );
                  setPendingRestorePrompt(null);
                }}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold transition-colors"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                {pendingRestorePrompt.restoreSource === 'pre_sync_profile_weight'
                  ? `Khôi phục ${pendingRestorePrompt.suggestedWeightKg.toLocaleString('vi-VN')} kg (trước đồng bộ)`
                  : `Khôi phục ${pendingRestorePrompt.suggestedWeightKg.toLocaleString('vi-VN')} kg vào Hồ sơ`}
              </button>
            )}
            <button
              type="button"
              data-testid="keep-current-weight-btn"
              onClick={() => {
                setFormSuccess(
                  `Đã giữ nguyên cân nặng hiện tại ${pendingRestorePrompt.deletedWeightKg.toLocaleString('vi-VN')} kg trong Hồ sơ.`
                );
                setPendingRestorePrompt(null);
              }}
              className="px-3 py-1.5 rounded-lg bg-white border border-slate-200 text-slate-700 text-xs font-semibold hover:bg-slate-50"
            >
              Giữ nguyên {pendingRestorePrompt.deletedWeightKg.toLocaleString('vi-VN')} kg
            </button>
          </div>

          <div className="pt-2 border-t border-[#E5AD52]/35 flex flex-wrap items-center gap-2">
            <label
              htmlFor="custom-restore-weight-input"
              className="text-[11px] font-semibold text-[#8c5d12]"
            >
              Hoặc nhập cân nặng mới (kg):
            </label>
            <input
              id="custom-restore-weight-input"
              type="number"
              step="0.1"
              min={10}
              max={250}
              data-testid="custom-restore-weight-input"
              value={customRestoreWeight}
              onChange={(e) => {
                setCustomRestoreWeight(e.target.value);
                setCustomRestoreError(null);
              }}
              placeholder="VD: 62"
              className="w-24 rounded-lg border border-[#E5AD52]/60 bg-white px-2.5 py-1 text-xs text-slate-900"
            />
            <button
              type="button"
              data-testid="apply-custom-restore-weight-btn"
              onClick={handleApplyCustomRestoreWeight}
              className="px-3 py-1 rounded-lg bg-[#8c5d12] hover:bg-[#70490d] text-white text-xs font-semibold transition-colors"
            >
              Cập nhật cân nặng mới
            </button>
            {customRestoreError && (
              <span className="text-[11px] font-medium text-[#9a4635] w-full">
                {customRestoreError}
              </span>
            )}
          </div>
        </div>
      )}

      {/* Weight Line Chart */}
      {series.points.length === 0 ? (
        <div className="h-52 flex flex-col items-center justify-center text-center px-4 text-xs text-slate-500 bg-[#F3F6F5] rounded-xl space-y-1">
          <p className="font-semibold text-slate-700">
            Chưa có mốc cân nặng nào trong khoảng hiển thị này.
          </p>
          <p className="text-[11px]">
            {weightLogs.length > 0
              ? 'Hãy chuyển sang Theo tháng, Theo năm hoặc Tùy chỉnh để xem các mốc cũ hơn, hoặc ghi thêm mốc mới.'
              : 'Nhập cân nặng theo ngày/giờ ở biểu mẫu trên để theo dõi biểu đồ thay đổi cân nặng.'}
          </p>
        </div>
      ) : (
        <div className="h-56 w-full" data-testid="weight-line-chart">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={series.points} margin={{ top: 10, right: 12, left: -12, bottom: 4 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
              <XAxis dataKey="label" tick={{ fontSize: 11 }} />
              <YAxis domain={yDomain} tick={{ fontSize: 11 }} unit=" kg" />
              <Tooltip
                content={({ active, payload }) => {
                  if (!active || !payload || payload.length === 0) return null;
                  const pt = payload[0].payload as WeightChartPoint;
                  return (
                    <div className="rounded-xl border border-slate-200 bg-white px-3 py-2 shadow-md text-xs space-y-0.5">
                      <p className="font-semibold text-slate-900">{pt.fullLabel}</p>
                      <p className="text-[#176B57] font-bold">
                        {pt.count > 1 ? 'TB: ' : ''}
                        {pt.weightKg.toLocaleString('vi-VN')} kg
                      </p>
                      {pt.count > 1 && (
                        <p className="text-[11px] text-slate-600">
                          Gần nhất: {pt.latestKg.toLocaleString('vi-VN')} kg · Khoảng:{' '}
                          {pt.minKg.toLocaleString('vi-VN')}–{pt.maxKg.toLocaleString('vi-VN')} kg
                        </p>
                      )}
                      {pt.note && <p className="text-[11px] text-slate-500">Ghi chú: {pt.note}</p>}
                    </div>
                  );
                }}
              />
              {targetWeightKg && Number.isFinite(targetWeightKg) && (
                <ReferenceLine
                  y={targetWeightKg}
                  stroke="#DDA649"
                  strokeDasharray="4 4"
                  label={{
                    value: `Mục tiêu ${targetWeightKg} kg`,
                    position: 'insideTopRight',
                    fill: '#8c5d12',
                    fontSize: 10,
                  }}
                />
              )}
              <Line
                type="monotone"
                dataKey="weightKg"
                name="Cân nặng (kg)"
                stroke="#176B57"
                strokeWidth={2.5}
                dot={{ r: 4, fill: '#176B57', strokeWidth: 2, stroke: '#ffffff' }}
                activeDot={{ r: 6, fill: '#25b694' }}
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Logged Weight Entries List */}
      {recentEntries.length > 0 && (
        <div className="pt-2 border-t border-slate-100 space-y-1.5">
          <div className="flex items-center justify-between text-[11px]">
            <span className="font-semibold text-slate-600">
              Các mốc đã ghi trong khoảng ({recentEntries.length})
            </span>
            {recentEntries.length > 4 && (
              <button
                type="button"
                onClick={() => setShowAllLogs((v) => !v)}
                className="font-semibold text-[#176B57] hover:underline"
              >
                {showAllLogs ? 'Thu gọn' : `Xem tất cả (${recentEntries.length})`}
              </button>
            )}
          </div>
          <div className="space-y-1">
            {visibleEntries.map((item) => (
              <div
                key={item.id}
                data-testid={`weight-log-row-${item.id}`}
                className="flex items-center justify-between gap-2 rounded-lg bg-[#F9FBFA] border border-slate-200/60 px-2.5 py-1.5 text-[11px]"
              >
                <div className="min-w-0">
                  <span className="font-semibold text-slate-800">
                    {item.date} · {item.time}
                  </span>
                  {item.note && <span className="text-slate-500 ml-1.5">— {item.note}</span>}
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <strong className="text-[#176B57]">
                    {item.weightKg.toLocaleString('vi-VN')} kg
                  </strong>
                  <button
                    type="button"
                    data-testid={`delete-weight-entry-${item.id}`}
                    onClick={() => handleDeleteEntry(item)}
                    className="p-1 rounded-md text-slate-400 hover:text-[#9a4635] hover:bg-[#C76C58]/10 transition-colors"
                    aria-label={`Xóa mốc cân nặng ${item.date} ${item.time}`}
                    title="Xóa mốc này"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
