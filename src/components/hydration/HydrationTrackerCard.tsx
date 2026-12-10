import React, { useMemo, useState } from 'react';
import {
  Check,
  Droplets,
  Edit3,
  Info,
  Link2,
  Plus,
  Settings2,
  Trash2,
  X,
} from 'lucide-react';
import {
  BEVERAGE_TYPE_MAP_V3,
  BEVERAGE_TYPES_V3,
  getCurrentLocalTimeHHMM,
  inferBeverageTypeFromFood,
} from '../../lib/hydration/hydrationEngine';
import { DailyDiary, MealTypeId } from '../../types/diary';
import { Food } from '../../types/food';
import {
  BeverageTypeId,
  DailyHydrationLog,
  DailyHydrationSummary,
  HydrationGoalSettings,
} from '../../types/hydration';

interface HydrationTrackerCardProps {
  log: DailyHydrationLog;
  summary: DailyHydrationSummary;
  diary: DailyDiary;
  allFoods: Food[];
  hydrationLogs: Record<string, DailyHydrationLog>;
  settings: HydrationGoalSettings;
  isLocked: boolean;
  isToday: boolean;
  timezone: string;
  onUpdateSettings: (next: HydrationGoalSettings) => void;
  onAddEntry: (params: {
    volumeMl: number;
    time?: string;
    beverageType: BeverageTypeId;
    label?: string;
    notes?: string;
    alsoLogToMealType?: MealTypeId | null;
    allowRapidDuplicate?: boolean;
  }) => { ok: boolean; error?: string };
  onUpdateEntry: (
    entryId: string,
    patch: {
      volumeMl?: number;
      time?: string;
      beverageType?: BeverageTypeId;
      label?: string;
      notes?: string;
    }
  ) => { ok: boolean; error?: string };
  onRemoveEntry: (entryId: string, alsoRemoveLinkedMealItem?: boolean) => void;
  onLinkExistingMealItem: (mealType: MealTypeId, itemId: string) => { ok: boolean; error?: string };
}

export const HydrationTrackerCard: React.FC<HydrationTrackerCardProps> = ({
  log,
  summary,
  diary,
  allFoods,
  hydrationLogs,
  settings,
  isLocked,
  isToday,
  timezone,
  onUpdateSettings,
  onAddEntry,
  onUpdateEntry,
  onRemoveEntry,
  onLinkExistingMealItem,
}) => {
  const [beverageType, setBeverageType] = useState<BeverageTypeId>('plain_water');
  const [volumeMl, setVolumeMl] = useState<string>('250');
  const [time, setTime] = useState<string>(() => getCurrentLocalTimeHHMM(timezone));
  const [notes, setNotes] = useState<string>('');
  const [alsoLogMeal, setAlsoLogMeal] = useState<boolean>(false);
  const [selectedMealType, setSelectedMealType] = useState<MealTypeId>('afternoon_snack');
  const [feedback, setFeedback] = useState<{ tone: 'ok' | 'err'; text: string } | null>(null);

  const [showGoalEditor, setShowGoalEditor] = useState(false);
  const [goalInput, setGoalInput] = useState<string>(
    settings.customBeverageGoalMl ? String(settings.customBeverageGoalMl) : '1800'
  );
  const [showHistory, setShowHistory] = useState(false);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [editVol, setEditVol] = useState<string>('250');
  const [editTime, setEditTime] = useState<string>('08:00');
  const [editNotes, setEditNotes] = useState<string>('');

  const activeMeals = useMemo(
    () => diary.meals.filter((m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS'),
    [diary.meals]
  );

  const effectiveMealType: MealTypeId | null = useMemo(() => {
    if (activeMeals.length === 0) return null;
    if (activeMeals.some((m) => m.mealType === selectedMealType)) return selectedMealType;
    return activeMeals[0].mealType;
  }, [activeMeals, selectedMealType]);

  // Caloric beverages already logged in today's meals that are not yet linked to Hydration
  const unlinkedDiaryBeverages = useMemo(() => {
    const foodMap = new Map(allFoods.map((f) => [f.id, f]));
    const list: Array<{
      mealType: MealTypeId;
      mealLabel: string;
      itemId: string;
      name: string;
      weightG: number;
    }> = [];
    for (const meal of diary.meals) {
      for (const item of meal.items) {
        if (item.hydrationLinkId) continue;
        const food = foodMap.get(item.foodId);
        if (!food) continue;
        const bType = inferBeverageTypeFromFood(food);
        if (bType && bType !== 'plain_water') {
          list.push({
            mealType: meal.mealType,
            mealLabel: meal.label,
            itemId: item.id,
            name: item.foodNameSnapshot,
            weightG: item.weightG,
          });
        }
      }
    }
    return list;
  }, [diary.meals, allFoods]);

  const recentHydrationDays = useMemo(() => {
    return Object.values(hydrationLogs)
      .filter((l) => l.entries.length > 0)
      .sort((a, b) => (a.date < b.date ? 1 : -1))
      .slice(0, 7);
  }, [hydrationLogs]);

  const selectedMeta = BEVERAGE_TYPE_MAP_V3[beverageType];

  const handleQuickAdd = (ml: number) => {
    if (isLocked) return;
    const res = onAddEntry({
      volumeMl: ml,
      time: getCurrentLocalTimeHHMM(timezone),
      beverageType: 'plain_water',
    });
    if (res.ok) {
      setFeedback({ tone: 'ok', text: `Đã ghi +${ml} mL nước lọc.` });
    } else if (res.error) {
      setFeedback({ tone: 'err', text: res.error });
    }
  };

  const handleCustomSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (isLocked) return;
    const vol = Number(volumeMl);
    const res = onAddEntry({
      volumeMl: vol,
      time,
      beverageType,
      notes,
      alsoLogToMealType:
        selectedMeta.hasCalories && alsoLogMeal && effectiveMealType ? effectiveMealType : null,
      allowRapidDuplicate: true, // Explicit form submission allows recording two separate glasses intentionally
    });
    if (res.ok) {
      setFeedback({
        tone: 'ok',
        text: `Đã ghi ${vol} mL ${selectedMeta.labelVi.toLowerCase()}${
          selectedMeta.hasCalories && alsoLogMeal && effectiveMealType
            ? ' (đã liên kết vào bữa ăn, không cộng trùng)'
            : ''
        }.`,
      });
      setNotes('');
    } else if (res.error) {
      setFeedback({ tone: 'err', text: res.error });
    }
  };

  return (
    <section
      id="hydration-tracker-section"
      aria-label="Theo dõi nước uống"
      className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#4D86C5]/15 text-[#4D86C5] flex items-center justify-center shrink-0">
            <Droplets className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">Nước uống & Đồ uống</h3>
            <p className="text-xs text-slate-500">
              Theo dõi tách biệt nước lọc, thể tích đồ uống và tổng nước ước tính ({log.date})
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowHistory((v) => !v)}
            className="px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            {showHistory ? 'Ẩn lịch sử' : 'Lịch sử nước'}
          </button>
          {isToday && (
            <button
              type="button"
              onClick={() => setShowGoalEditor((v) => !v)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-700 hover:bg-slate-50"
            >
              <Settings2 className="w-3.5 h-3.5" />
              Mục tiêu cá nhân
            </button>
          )}
        </div>
      </div>

      {/* Optional Personal Beverage Goal Editor */}
      {showGoalEditor && isToday && (
        <div className="rounded-xl bg-[#F3F6F5] border border-slate-200/80 p-3.5 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-semibold text-slate-800">
              Mục tiêu cá nhân cho thể tích đồ uống (tùy chọn)
            </span>
            <label className="inline-flex items-center gap-1.5 cursor-pointer">
              <input
                type="checkbox"
                checked={settings.enabled}
                onChange={(e) => {
                  const enabled = e.target.checked;
                  const parsed = Number(goalInput);
                  onUpdateSettings({
                    enabled,
                    customBeverageGoalMl:
                      enabled && Number.isFinite(parsed) && parsed > 0
                        ? Math.round(parsed)
                        : settings.customBeverageGoalMl,
                  });
                }}
                className="rounded border-slate-300 text-[#176B57]"
              />
              <span className="text-slate-700">Bật mục tiêu cá nhân</span>
            </label>
          </div>
          {settings.enabled && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                min={200}
                max={6000}
                step={1}
                value={goalInput}
                onChange={(e) => setGoalInput(e.target.value)}
                className="w-28 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                aria-label="Mục tiêu thể tích đồ uống (mL)"
              />
              <span className="text-slate-500">mL/ngày (tính trên tổng thể tích đồ uống đã ghi)</span>
              <button
                type="button"
                onClick={() => {
                  const parsed = Number(goalInput);
                  if (Number.isFinite(parsed) && parsed > 0) {
                    onUpdateSettings({ enabled: true, customBeverageGoalMl: Math.round(parsed) });
                    setShowGoalEditor(false);
                  }
                }}
                className="px-3 py-1.5 rounded-lg bg-[#176B57] text-white font-semibold"
              >
                Lưu mục tiêu
              </button>
            </div>
          )}
          <p className="text-[11px] text-slate-500">
            Mục tiêu đồ uống cá nhân tách biệt hoàn toàn với mốc tổng nước khoa học EFSA (gồm cả đồ uống và nước trong thực phẩm). Khi tắt, hệ thống vẫn theo dõi chính xác số mL mà không tự tạo phần trăm mặc định.
          </p>
        </div>
      )}

      {/* 3 Strictly Separated Hydration KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
        {/* 1. Plain water */}
        <div className="rounded-xl bg-[#4D86C5]/10 border border-[#4D86C5]/20 p-3.5">
          <span className="text-slate-600 block">1. Nước lọc đã uống</span>
          <strong className="text-lg font-bold text-[#376ba6] block mt-0.5">
            {summary.plainWaterMl.toLocaleString('vi-VN')} mL
          </strong>
          <span className="text-[11px] text-slate-500 block mt-0.5">
            Chỉ tính nước lọc / nước tinh khiết
          </span>
        </div>

        {/* 2. Recorded beverage volume + optional custom goal */}
        <div className="rounded-xl bg-[#F3F6F5] border border-slate-200/80 p-3.5">
          <span className="text-slate-600 block">2. Thể tích đồ uống đã ghi</span>
          <strong className="text-lg font-bold text-slate-900 block mt-0.5">
            {summary.totalBeverageVolumeMl.toLocaleString('vi-VN')} mL
          </strong>
          {summary.customBeverageGoalMl ? (
            <div className="mt-1.5 space-y-1">
              <div className="flex items-center justify-between text-[11px] text-slate-600">
                <span>Mục tiêu cá nhân: {summary.customBeverageGoalMl.toLocaleString('vi-VN')} mL</span>
                <strong className="text-[#176B57]">{summary.customGoalCompletionPct}%</strong>
              </div>
              <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                <div
                  className="h-full bg-[#176B57] rounded-full transition-all"
                  style={{ width: `${Math.min(100, summary.customGoalCompletionPct ?? 0)}%` }}
                />
              </div>
            </div>
          ) : (
            <span className="text-[11px] text-slate-500 block mt-0.5">
              Chưa đặt mục tiêu cá nhân (chỉ theo dõi mL)
            </span>
          )}
        </div>

        {/* 3. Estimated total water from beverages + foods */}
        <div className="rounded-xl bg-[#54A987]/10 border border-[#54A987]/25 p-3.5">
          <span className="text-slate-600 block">3. Nước ước tính (đồ uống + thực phẩm)</span>
          <strong className="text-lg font-bold text-[#176B57] block mt-0.5">
            {summary.estimatedTotalWaterMl !== null
              ? `${summary.estimatedTotalWaterMl.toLocaleString('vi-VN')} mL`
              : 'Chưa có dữ liệu'}
          </strong>
          <span className="text-[11px] text-slate-600 block mt-0.5">
            Đồ uống: {summary.estimatedWaterFromBeveragesMl !== null ? `${summary.estimatedWaterFromBeveragesMl} mL` : '—'} · Thực phẩm:{' '}
            {summary.estimatedWaterFromFoodsMl !== null ? `${summary.estimatedWaterFromFoodsMl} mL` : '—'}
          </span>
          {summary.isPartialWaterEstimate && (
            <span className="text-[10px] text-[#8c5d12] block mt-0.5">
              Tổng từng phần: còn mục thiếu dữ liệu độ ẩm (không cộng trùng đồ uống đã liên kết)
            </span>
          )}
        </div>
      </div>

      {/* Separate Scientific Reference Box (EFSA 2010 Total Water AI) */}
      <div className="rounded-xl bg-slate-50 border border-slate-200/80 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-600">
        <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
        <div className="space-y-0.5">
          {summary.scientificTotalWaterRefMl ? (
            <>
              <p>
                <strong className="text-slate-800">Mốc tổng nước tham chiếu khoa học (EFSA, 2010):</strong>{' '}
                AI <strong>{summary.scientificTotalWaterRefMl.toLocaleString('vi-VN')} mL/ngày</strong> (bao gồm{' '}
                <strong>tổng nước từ cả đồ uống và thực phẩm</strong> ở nhiệt độ ôn hòa, PAL ~1,6).
                {summary.estimatedTotalWaterMl !== null && summary.scientificTotalWaterPct !== null && (
                  <>
                    {' '}
                    Ước tính hiện tại đạt <strong>{summary.scientificTotalWaterPct}%</strong>
                    {summary.isPartialWaterEstimate ? ' (tổng từng phần)' : ''}.
                  </>
                )}
              </p>
              <p className="text-[11px] text-slate-500">
                Chỉ số chỉ mang tính tham khảo nhật ký (không dùng để chẩn đoán tình trạng mất nước).
              </p>
            </>
          ) : (
            <p>
              <strong className="text-slate-800">Mốc nước tự động đang tắt:</strong>{' '}
              {summary.scientificRefIneligibleReason ??
                'Hồ sơ ngoài phạm vi tham chiếu người trưởng thành khỏe mạnh; vẫn tiếp tục ghi nhận mL bình thường.'}
            </p>
          )}
        </div>
      </div>

      {/* Quick-add buttons + Custom drink form */}
      {!isLocked && (
        <div className="space-y-3 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-semibold text-slate-700">Ghi nhanh nước lọc:</span>
            {[150, 250, 500].map((ml) => (
              <button
                key={ml}
                type="button"
                onClick={() => handleQuickAdd(ml)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#4D86C5]/10 hover:bg-[#4D86C5]/20 text-[#376ba6] text-xs font-semibold transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                +{ml} mL
              </button>
            ))}
          </div>

          <form
            onSubmit={handleCustomSubmit}
            className="rounded-xl bg-[#F3F6F5]/80 border border-slate-200/70 p-3.5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Loại đồ uống
                </label>
                <select
                  value={beverageType}
                  onChange={(e) => {
                    const next = e.target.value as BeverageTypeId;
                    setBeverageType(next);
                    if (!BEVERAGE_TYPE_MAP_V3[next].hasCalories) setAlsoLogMeal(false);
                  }}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  aria-label="Loại đồ uống"
                >
                  {BEVERAGE_TYPES_V3.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.labelVi}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Thể tích (mL)
                </label>
                <input
                  type="number"
                  min={1}
                  max={5000}
                  step={1}
                  value={volumeMl}
                  onChange={(e) => setVolumeMl(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  aria-label="Thể tích đồ uống tùy chỉnh (mL)"
                  required
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">Giờ</label>
                <input
                  type="time"
                  value={time}
                  onChange={(e) => setTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                  aria-label="Giờ uống"
                  required
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[11px] font-medium text-slate-600 mb-1">
                  Ghi chú (tùy chọn)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ví dụ: sau tập, ít đá..."
                  className="w-full rounded-xl border border-slate-200 bg-white px-2.5 py-2 text-xs"
                />
              </div>
            </div>

            {selectedMeta.hasCalories && effectiveMealType && (
              <div className="flex flex-wrap items-center gap-3 text-xs bg-white rounded-xl border border-slate-200/80 px-3 py-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={alsoLogMeal}
                    onChange={(e) => setAlsoLogMeal(e.target.checked)}
                    className="rounded border-slate-300 text-[#176B57]"
                  />
                  <span className="font-medium text-slate-800">
                    Đồng thời ghi calo/macro/vi chất vào bữa ăn (liên kết 1:1, không cộng trùng)
                  </span>
                </label>
                {alsoLogMeal && (
                  <select
                    value={effectiveMealType}
                    onChange={(e) => setSelectedMealType(e.target.value as MealTypeId)}
                    className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                    aria-label="Chọn bữa ăn liên kết đồ uống"
                  >
                    {activeMeals.map((m) => (
                      <option key={m.mealType} value={m.mealType}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            )}

            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] text-slate-500">
                {selectedMeta.waterMlPer100Ml !== null
                  ? `Ước tính nước: ~${selectedMeta.waterMlPer100Ml}% thể tích (${selectedMeta.waterRecordId})`
                  : 'Chưa có dữ liệu % nước cho loại đồ uống này (vẫn ghi nhận đầy đủ thể tích mL).'}
              </span>
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B57] text-white text-xs font-semibold hover:bg-[#135948]"
              >
                <Plus className="w-3.5 h-3.5" />
                Ghi đồ uống
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Shortcut to link existing caloric beverages from diary */}
      {!isLocked && unlinkedDiaryBeverages.length > 0 && (
        <div className="rounded-xl border border-[#72B5A0]/40 bg-[#72B5A0]/10 p-3 space-y-2 text-xs">
          <p className="font-semibold text-[#176B57] inline-flex items-center gap-1.5">
            <Link2 className="w-3.5 h-3.5" />
            Đồ uống đã ghi trong bữa ăn hôm nay chưa liên kết sang mục Nước uống:
          </p>
          <div className="flex flex-wrap gap-2">
            {unlinkedDiaryBeverages.map((b) => (
              <button
                key={b.itemId}
                type="button"
                onClick={() => {
                  const res = onLinkExistingMealItem(b.mealType, b.itemId);
                  if (res.ok) {
                    setFeedback({
                      tone: 'ok',
                      text: `Đã liên kết ${b.name} (${b.mealLabel}) vào mục Nước uống mà không cộng trùng calo/nước.`,
                    });
                  } else if (res.error) {
                    setFeedback({ tone: 'err', text: res.error });
                  }
                }}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-white border border-[#176B57]/30 text-slate-800 hover:bg-[#176B57]/5 font-medium"
              >
                <Link2 className="w-3 h-3 text-[#176B57]" />
                Liên kết {b.name} ({b.weightG} g · {b.mealLabel})
              </button>
            ))}
          </div>
        </div>
      )}

      {feedback && (
        <div
          className={`rounded-xl px-3 py-2 text-xs flex items-center justify-between ${
            feedback.tone === 'ok'
              ? 'bg-[#54A987]/15 text-[#176B57]'
              : 'bg-[#C76C58]/15 text-[#9a4635]'
          }`}
        >
          <span>{feedback.text}</span>
          <button type="button" onClick={() => setFeedback(null)} aria-label="Đóng thông báo">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Logged Hydration Entries List */}
      <div className="space-y-2">
        <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          Nhật ký đồ uống trong ngày ({log.entries.length} lần)
        </h4>
        {log.entries.length === 0 ? (
          <p className="text-xs text-slate-500 bg-[#F3F6F5] rounded-xl p-3">
            Chưa ghi nhận lần uống nước/đồ uống nào trong ngày {log.date}.
          </p>
        ) : (
          <div className="divide-y divide-slate-100 rounded-xl border border-slate-200/80 overflow-hidden">
            {log.entries.map((entry) => {
              const isEditing = editingId === entry.id;
              return (
                <div
                  key={entry.id}
                  className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs bg-white"
                >
                  {isEditing ? (
                    <div className="flex flex-wrap items-center gap-2 w-full">
                      <input
                        type="time"
                        value={editTime}
                        onChange={(e) => setEditTime(e.target.value)}
                        className="rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                      <input
                        type="number"
                        min={1}
                        max={5000}
                        value={editVol}
                        onChange={(e) => setEditVol(e.target.value)}
                        className="w-24 rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                      <span className="text-slate-500">mL</span>
                      <input
                        type="text"
                        value={editNotes}
                        onChange={(e) => setEditNotes(e.target.value)}
                        placeholder="Ghi chú"
                        className="flex-1 min-w-[120px] rounded-lg border border-slate-200 px-2 py-1 text-xs"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const res = onUpdateEntry(entry.id, {
                            volumeMl: Number(editVol),
                            time: editTime,
                            notes: editNotes,
                          });
                          if (res.ok) setEditingId(null);
                          else if (res.error) setFeedback({ tone: 'err', text: res.error });
                        }}
                        className="p-1.5 rounded-lg bg-[#176B57] text-white"
                        title="Lưu"
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setEditingId(null)}
                        className="p-1.5 rounded-lg border border-slate-200 text-slate-500"
                        title="Hủy"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    <>
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] px-1.5 py-0.5 rounded bg-[#F3F6F5] text-slate-600">
                            {entry.time}
                          </span>
                          <span className="font-semibold text-slate-800">{entry.label}</span>
                          {entry.hydrationLinkId && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57] text-[10px] font-semibold">
                              <Link2 className="w-2.5 h-2.5" />
                              Liên kết bữa ăn
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          Thể tích: <strong>{entry.volumeMl} mL</strong> · Nước ước tính:{' '}
                          <strong>
                            {entry.estimatedWaterMl !== null
                              ? `${Math.round(entry.estimatedWaterMl)} mL`
                              : 'Chưa có DL'}
                          </strong>
                          {entry.notes ? ` · ${entry.notes}` : ''}
                        </p>
                      </div>
                      {!isLocked && (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(entry.id);
                              setEditVol(String(entry.volumeMl));
                              setEditTime(entry.time);
                              setEditNotes(entry.notes ?? '');
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                            title="Sửa lần uống này"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onRemoveEntry(entry.id, true)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-[#C76C58]/10 hover:text-[#C76C58]"
                            title={
                              entry.hydrationLinkId
                                ? 'Xóa lần uống này (và món liên kết trong bữa)'
                                : 'Xóa lần uống này'
                            }
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Compact Recent History */}
      {showHistory && (
        <div className="rounded-xl bg-[#F3F6F5] p-3.5 space-y-2 text-xs">
          <h4 className="font-semibold text-slate-800">Lịch sử đồ uống gần đây (tối đa 7 ngày đã ghi)</h4>
          {recentHydrationDays.length === 0 ? (
            <p className="text-slate-500">Chưa có ngày nào ghi nhận đồ uống.</p>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {recentHydrationDays.map((l) => {
                const vol = Math.round(l.entries.reduce((s, e) => s + e.volumeMl, 0));
                const plain = Math.round(
                  l.entries
                    .filter((e) => e.beverageType === 'plain_water')
                    .reduce((s, e) => s + e.volumeMl, 0)
                );
                return (
                  <div
                    key={l.date}
                    className="bg-white rounded-lg border border-slate-200/80 px-3 py-2 flex items-center justify-between"
                  >
                    <span className="font-semibold text-slate-700">{l.date}</span>
                    <span className="text-slate-600">
                      Nước lọc <strong>{plain} mL</strong> · Tổng đồ uống <strong>{vol} mL</strong> ({l.entries.length} lần)
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
};
