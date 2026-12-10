import React, { useState } from 'react';
import {
  CalendarDays,
  CheckCircle2,
  Info,
  Repeat,
  ShieldAlert,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { NUTRITION_GOALS } from '../../data/goals';
import { shiftDateString } from '../../lib/diary/dateUtils';
import { MEAL_ORDER_BY_COUNT, MEAL_TYPE_LABELS } from '../../lib/diary/diaryEngine';
import { DIETARY_PREFERENCE_OPTIONS } from '../../lib/diary/dietaryFilter';
import { getDefaultMealPercentages } from '../../lib/nutrition';
import { UserFoodPreferences } from '../../types/diary';
import { MealPlanRepetitionMode } from '../../types/mealPlan';
import { NutritionPlanSummary } from '../../types/nutrition';
import { UserProfile } from '../../types/user';
import { formatNumber } from '../../utils/format';

interface MealPlannerSetupCardProps {
  profile: UserProfile;
  planSummary: NutritionPlanSummary;
  preferences: UserFoodPreferences;
  todayStr: string;
  initialStartDate?: string;
  initialRepetitionMode?: MealPlanRepetitionMode;
  hasExistingPlan?: boolean;
  onGenerate: (params: {
    startDate: string;
    repetitionMode: MealPlanRepetitionMode;
  }) => { ok: boolean; error?: string };
  onCancel?: () => void;
  onNavigateProfile: () => void;
}

export const MealPlannerSetupCard: React.FC<MealPlannerSetupCardProps> = ({
  profile,
  planSummary,
  preferences,
  todayStr,
  initialStartDate,
  initialRepetitionMode = 'variety',
  hasExistingPlan = false,
  onGenerate,
  onCancel,
  onNavigateProfile,
}) => {
  const [startDate, setStartDate] = useState<string>(initialStartDate || todayStr);
  const [repetitionMode, setRepetitionMode] =
    useState<MealPlanRepetitionMode>(initialRepetitionMode);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const endDate = shiftDateString(startDate, 6);
  const mealTypes = MEAL_ORDER_BY_COUNT[profile.mealsPerDay] ?? MEAL_ORDER_BY_COUNT[4];
  const pcts =
    profile.mealEnergyPercentages && profile.mealEnergyPercentages.length === mealTypes.length
      ? profile.mealEnergyPercentages
      : getDefaultMealPercentages(profile.mealsPerDay);
  const goalMeta = NUTRITION_GOALS.find((g) => g.id === planSummary.energy.effectiveGoal);

  const isInvalidOrBlocked =
    !planSummary.safety.isValidInput ||
    planSummary.safety.requiresMedicalSupervision ||
    planSummary.energy.targetKcal <= 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = onGenerate({ startDate, repetitionMode });
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Không thể tạo thực đơn 7 ngày.');
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
            <Sparkles className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              {hasExistingPlan ? 'Tạo thực đơn 7 ngày mới' : 'Khởi tạo thực đơn 7 ngày thông minh'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Xác nhận thông tin hồ sơ, mục tiêu dinh dưỡng, bữa ăn và bộ lọc dị ứng trước khi lập kế hoạch 7 ngày liên tiếp.
            </p>
          </div>
        </div>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Quay lại thực đơn hiện tại
          </button>
        )}
      </div>

      {isInvalidOrBlocked && (
        <div className="rounded-xl border border-[#C76C58]/50 bg-[#C76C58]/10 p-4 space-y-2 text-xs text-[#9a4635]">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {!planSummary.safety.isValidInput
                ? 'Hồ sơ dinh dưỡng chưa đầy đủ hoặc có giá trị không hợp lệ. Vui lòng hoàn thiện hồ sơ trước khi tạo thực đơn.'
                : 'Hồ sơ hiện thuộc nhóm cần giám sát y khoa hoặc ngoài độ tuổi trưởng thành hỗ trợ (19–59 tuổi), nên hệ thống không tự tạo thực đơn.'}
            </span>
          </div>
          <button
            type="button"
            onClick={onNavigateProfile}
            className="px-3 py-1.5 rounded-lg bg-[#176B57] text-white font-semibold"
          >
            Cập nhật hồ sơ cá nhân →
          </button>
        </div>
      )}

      {/* Confirmation Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Targets Summary */}
        <div className="rounded-xl bg-[#F3F6F5] p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mục tiêu dinh dưỡng / ngày
            </span>
            <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#176B57]/10 text-[#176B57]">
              {goalMeta?.label ?? profile.goal}
            </span>
          </div>
          <p className="text-xl font-bold text-[#176B57]">
            {formatNumber(planSummary.energy.targetKcal)} kcal/ngày
          </p>
          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="bg-white rounded-lg p-2 text-center">
              <span className="text-[10px] text-slate-500 block">Protein</span>
              <strong className="text-[#4D86C5]">{planSummary.macros.proteinGrams} g</strong>
            </div>
            <div className="bg-white rounded-lg p-2 text-center">
              <span className="text-[10px] text-slate-500 block">Carb</span>
              <strong className="text-[#54A987]">{planSummary.macros.carbGrams} g</strong>
            </div>
            <div className="bg-white rounded-lg p-2 text-center">
              <span className="text-[10px] text-slate-500 block">Lipid</span>
              <strong className="text-[#DDA649]">{planSummary.macros.lipidGrams} g</strong>
            </div>
          </div>
        </div>

        {/* Active Meals & Dietary Filters */}
        <div className="rounded-xl bg-[#F3F6F5] p-4 space-y-3">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
              <Utensils className="w-3.5 h-3.5 text-[#176B57]" />
              Cấu trúc {profile.mealsPerDay} bữa đang bật
            </span>
            <div className="flex flex-wrap gap-1.5 mt-2">
              {mealTypes.map((mt, idx) => (
                <span
                  key={mt}
                  className="px-2 py-1 rounded-lg bg-white border border-slate-200/80 text-[11px] font-medium text-slate-700"
                >
                  {MEAL_TYPE_LABELS[mt]} ({pcts[idx] ?? 0}%)
                </span>
              ))}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/70">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                Dị ứng & Chế độ ăn
              </span>
              <button
                type="button"
                onClick={onNavigateProfile}
                className="text-[11px] font-semibold text-[#176B57] hover:underline"
              >
                Chỉnh trong Hồ sơ →
              </button>
            </div>
            {preferences.dietaryPreferences.length === 0 &&
            preferences.excludedFoodIds.length === 0 ? (
              <p className="text-xs text-slate-600 mt-1">
                Không có giới hạn dị ứng hoặc món loại trừ.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 mt-1.5">
                {preferences.dietaryPreferences.map((prefId) => {
                  const opt = DIETARY_PREFERENCE_OPTIONS.find((o) => o.id === prefId);
                  return (
                    <span
                      key={prefId}
                      className="px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57] text-[11px] font-semibold"
                    >
                      {opt?.label ?? prefId}
                    </span>
                  );
                })}
                {preferences.excludedFoodIds.length > 0 && (
                  <span className="px-2 py-0.5 rounded-full bg-slate-200 text-slate-700 text-[11px] font-medium">
                    Loại trừ {preferences.excludedFoodIds.length} món
                  </span>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Start Date & Repetition Preference */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl border border-slate-200/80 p-4 space-y-2">
          <label
            htmlFor="meal-plan-start-date"
            className="text-xs font-semibold text-slate-800 flex items-center gap-1.5"
          >
            <CalendarDays className="w-4 h-4 text-[#176B57]" />
            Ngày bắt đầu thực đơn (7 ngày liên tiếp)
          </label>
          <input
            id="meal-plan-start-date"
            type="date"
            value={startDate}
            onChange={(e) => {
              if (e.target.value) setStartDate(e.target.value);
            }}
            className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white focus:outline-none focus:border-[#176B57]"
          />
          <p className="text-xs text-slate-500">
            Khoảng thời gian dự kiến: <strong className="text-slate-800">{startDate}</strong> →{' '}
            <strong className="text-slate-800">{endDate}</strong> (múi giờ địa phương).
          </p>
        </div>

        <div className="rounded-xl border border-slate-200/80 p-4 space-y-2">
          <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <Repeat className="w-4 h-4 text-[#176B57]" />
            Mức độ lặp món trong 7 ngày
          </span>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {(
              [
                {
                  id: 'variety',
                  label: 'Ưu tiên đa dạng',
                  desc: 'Hạn chế lặp lại món giữa các ngày liên tiếp.',
                },
                {
                  id: 'allow_repeat',
                  label: 'Cho phép lặp món',
                  desc: 'Thuận tiện nấu và chuẩn bị trước (meal prep).',
                },
              ] as const
            ).map((opt) => {
              const active = repetitionMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRepetitionMode(opt.id)}
                  aria-pressed={active}
                  className={`text-left rounded-xl border p-2.5 transition-colors ${
                    active
                      ? 'border-[#176B57] bg-[#176B57]/5'
                      : 'border-slate-200 hover:border-[#72B5A0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900">{opt.label}</span>
                    {active && <CheckCircle2 className="w-3.5 h-3.5 text-[#176B57] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Clear Plan vs Diary separation note */}
      <div className="rounded-xl bg-[#F3F6F5] px-4 py-3 text-xs text-slate-600 flex items-start gap-2">
        <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
        <span>
          <strong>Lưu ý:</strong> Tạo thực đơn chỉ lưu kế hoạch dự kiến, <strong>không</strong> tự động đưa món vào Nhật ký ăn uống. Bạn chỉ ghi nhận vào nhật ký khi bấm xác nhận <strong>Đã ăn</strong>. Dữ liệu sử dụng thư viện thực phẩm Việt Nam hiện có (không tự tạo dữ liệu giả).
        </span>
      </div>

      {errorMsg && (
        <div className="rounded-xl bg-[#C76C58]/10 border border-[#C76C58]/40 px-4 py-2.5 text-xs text-[#9a4635]">
          {errorMsg}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-end gap-2">
        <button
          type="submit"
          disabled={isInvalidOrBlocked}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-sm font-semibold disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          Tạo thực đơn 7 ngày
        </button>
      </div>
    </form>
  );
};
