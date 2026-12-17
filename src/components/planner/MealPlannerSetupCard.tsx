import React, { useState } from 'react';
import {
  ArrowLeftRight,
  BookOpen,
  CalendarDays,
  CalendarRange,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Info,
  Repeat,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { NUTRITION_GOALS } from '../../data/goals';
import { shiftDateString } from '../../lib/diary/dateUtils';
import { MEAL_TYPE_LABELS } from '../../lib/diary/diaryEngine';
import { DIETARY_PREFERENCE_OPTIONS } from '../../lib/diary/dietaryFilter';
import {
  getDefaultMealPercentagesForTypes,
  rebalanceMacroPercentages,
  rebalanceMealPercentages,
  resolveMealTypesForProfile,
} from '../../lib/nutrition';
import { UserFoodPreferences } from '../../types/diary';
import { MealPlanDurationDays, MealPlanRepetitionMode } from '../../types/mealPlan';
import { NutritionPlanSummary } from '../../types/nutrition';
import {
  MacroRatioOverride,
  NutritionGoalId,
  UserProfile,
} from '../../types/user';
import { formatNumber } from '../../utils/format';
import { WeightChangeRateSelector } from '../nutrition/WeightChangeRateSelector';

interface MealPlannerSetupCardProps {
  profile: UserProfile;
  planSummary: NutritionPlanSummary;
  preferences: UserFoodPreferences;
  todayStr: string;
  initialStartDate?: string;
  initialDurationDays?: MealPlanDurationDays;
  initialRepetitionMode?: MealPlanRepetitionMode;
  hasExistingPlan?: boolean;
  onGenerate: (params: {
    startDate: string;
    durationDays: MealPlanDurationDays;
    repetitionMode: MealPlanRepetitionMode;
  }) => { ok: boolean; error?: string };
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  onCancel?: () => void;
  onNavigateProfile: () => void;
  onNavigateMacroAdjust: () => void;
  onNavigateMealDistribution: () => void;
  onNavigateDiary: () => void;
}

export const MealPlannerSetupCard: React.FC<MealPlannerSetupCardProps> = ({
  profile,
  planSummary,
  preferences,
  todayStr,
  initialStartDate,
  initialDurationDays = 7,
  initialRepetitionMode = 'variety',
  hasExistingPlan = false,
  onGenerate,
  onUpdateProfile,
  onCancel,
  onNavigateProfile,
  onNavigateMacroAdjust,
  onNavigateMealDistribution,
  onNavigateDiary,
}) => {
  const [startDate, setStartDate] = useState<string>(initialStartDate || todayStr);
  const [durationDays, setDurationDays] =
    useState<MealPlanDurationDays>(initialDurationDays);
  const [repetitionMode, setRepetitionMode] =
    useState<MealPlanRepetitionMode>(initialRepetitionMode);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showMacroEditor, setShowMacroEditor] = useState(false);
  const [showMealEditor, setShowMealEditor] = useState(false);

  const endDate = shiftDateString(startDate, durationDays - 1);
  const mealTypes = resolveMealTypesForProfile(
    profile.mealsPerDay,
    profile.preferredSnackMealTypes
  );
  const pcts =
    profile.mealEnergyPercentages && profile.mealEnergyPercentages.length === mealTypes.length
      ? profile.mealEnergyPercentages
      : getDefaultMealPercentagesForTypes(mealTypes);
  const goalMeta = NUTRITION_GOALS.find((g) => g.id === planSummary.energy.effectiveGoal);

  const isClinicalHardBlockCondition =
    profile.specialCondition === 'medical_condition' ||
    profile.specialCondition === 'eating_disorder_risk';
  const isMaternalCondition =
    profile.biologicalSex === 'female' &&
    (profile.specialCondition === 'pregnant' || profile.specialCondition === 'breastfeeding');
  const isEnergyBlockedBySafetyFloor = Boolean(planSummary.energy.isBlockedBySafetyFloor);
  const isInvalidOrBlocked =
    !planSummary.safety.isValidInput ||
    isClinicalHardBlockCondition ||
    isEnergyBlockedBySafetyFloor ||
    planSummary.energy.targetKcal <= 0;
  const isOutsideAdultAge =
    !isInvalidOrBlocked && !planSummary.safety.isAdultTargetAge;

  const currentMacroOverride: MacroRatioOverride = {
    proteinPercent: Math.round(planSummary.macros.proteinPercent),
    carbPercent: Math.round(planSummary.macros.carbPercent),
    lipidPercent: Math.round(planSummary.macros.lipidPercent),
  };

  const handleMacroSlide = (
    key: 'proteinPercent' | 'carbPercent' | 'lipidPercent',
    val: number
  ) => {
    const next = rebalanceMacroPercentages(key, val, currentMacroOverride);
    onUpdateProfile({ macroOverride: next });
  };

  const handleMealPctSlide = (index: number, newPct: number) => {
    const next = rebalanceMealPercentages(pcts, index, newPct);
    onUpdateProfile({ mealEnergyPercentages: next });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const res = onGenerate({ startDate, durationDays, repetitionMode });
    if (!res.ok) {
      setErrorMsg(res.error ?? `Không thể tạo thực đơn ${durationDays} ngày.`);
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
              {hasExistingPlan
                ? `Tạo thực đơn ${durationDays} ngày mới`
                : 'Khởi tạo thực đơn thông minh (7 / 14 / 30 ngày)'}
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Xác nhận hoặc điều chỉnh trực tiếp mục tiêu dinh dưỡng, tỷ lệ bữa ăn và bộ lọc dị ứng trước khi lập kế hoạch {durationDays} ngày liên tiếp.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onNavigateDiary}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 border border-slate-200 text-xs font-semibold text-[#176B57] transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Nhật ký ăn uống →
          </button>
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
      </div>

      {isInvalidOrBlocked && (
        <div className="rounded-xl border border-[#C76C58]/50 bg-[#C76C58]/10 p-4 space-y-2 text-xs text-[#9a4635]">
          <div className="flex items-start gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              {!planSummary.safety.isValidInput
                ? 'Hồ sơ dinh dưỡng chưa đầy đủ hoặc có giá trị không hợp lệ. Vui lòng hoàn thiện hồ sơ trước khi tạo thực đơn.'
                : isEnergyBlockedBySafetyFloor
                ? planSummary.energy.safetyAdjustmentReason ??
                  'Mức năng lượng theo tốc độ giảm cân đã chọn thấp hơn ngưỡng an toàn nên hệ thống chặn tạo thực đơn tự động. Vui lòng đổi tốc độ giảm nhẹ hơn hoặc chuyển về mục tiêu duy trì.'
                : 'Hồ sơ hiện thuộc nhóm có bệnh lý đặc biệt hoặc nguy cơ rối loạn ăn uống cần giám sát y khoa, nên hệ thống không tự tạo thực đơn.'}
            </span>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isEnergyBlockedBySafetyFloor && (
              <button
                type="button"
                onClick={() =>
                  onUpdateProfile({
                    goal: 'maintain',
                    weightChangeRateKgPerWeek: null,
                  })
                }
                className="px-3 py-1.5 rounded-lg bg-[#176B57] text-white font-semibold"
              >
                Chuyển về Duy trì an toàn ({formatNumber(planSummary.tdee.kcal)} kcal)
              </button>
            )}
            <button
              type="button"
              onClick={onNavigateProfile}
              className={`px-3 py-1.5 rounded-lg font-semibold ${
                isEnergyBlockedBySafetyFloor
                  ? 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
                  : 'bg-[#176B57] text-white'
              }`}
            >
              Cập nhật hồ sơ cá nhân →
            </button>
          </div>
        </div>
      )}

      {!isInvalidOrBlocked && isMaternalCondition && (
        <div className="rounded-xl border border-[#E5AD52]/50 bg-[#E5AD52]/10 p-3.5 flex items-start gap-2 text-xs text-[#8c5d12]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#b57c1e]" />
          <span>
            Hồ sơ {profile.specialCondition === 'pregnant' ? 'phụ nữ đang mang thai' : 'phụ nữ đang cho con bú'}: bạn vẫn có thể tạo và tùy chỉnh thực đơn tham khảo theo mức năng lượng duy trì kèm cộng thêm chuẩn Viện Dinh dưỡng VN 2025; vui lòng tham vấn bác sĩ sản khoa hoặc chuyên gia dinh dưỡng trước khi áp dụng.
          </span>
        </div>
      )}

      {!isInvalidOrBlocked &&
        planSummary.energy.isBelowSafetyFloor &&
        planSummary.energy.safetyAdjustmentReason && (
          <div className="rounded-xl border border-[#C76C58]/50 bg-[#C76C58]/10 p-3.5 flex items-start gap-2 text-xs text-[#9a4635]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#C76C58]" />
            <span>{planSummary.energy.safetyAdjustmentReason}</span>
          </div>
        )}

      {isOutsideAdultAge && (
        <div className="rounded-xl border border-[#E5AD52]/50 bg-[#E5AD52]/10 p-3.5 flex items-start gap-2 text-xs text-[#8c5d12]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-[#b57c1e]" />
          <span>
            Hồ sơ ngoài nhóm tuổi trưởng thành chuẩn (18–59 tuổi): bạn vẫn có thể tạo và tùy chỉnh thực đơn tham khảo ở mức duy trì an toàn; vui lòng đối chiếu bảng khuyến nghị Viện Dinh dưỡng VN 2025 và tham vấn bác sĩ/chuyên gia dinh dưỡng trước khi áp dụng.
          </span>
        </div>
      )}

      {/* Confirmation Summary Grid with Inline Editing & Two-way Navigation */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Targets Summary + Inline Macro/Goal/Rate Editor */}
        <div className="rounded-xl bg-[#F3F6F5] p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mục tiêu dinh dưỡng / ngày
            </span>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#176B57]/10 text-[#176B57]">
                {goalMeta?.label ?? profile.goal}
                {planSummary.energy.selectedRateKgPerWeek
                  ? ` · ${String(planSummary.energy.selectedRateKgPerWeek).replace('.', ',')} kg/tuần`
                  : ''}
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-xl font-bold text-[#176B57]">
              {formatNumber(planSummary.energy.targetKcal)} kcal/ngày
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => setShowMacroEditor((v) => !v)}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-[#176B57] px-2 py-1 rounded-lg bg-white border border-slate-200/80 transition-colors"
                aria-expanded={showMacroEditor}
              >
                <SlidersHorizontal className="w-3 h-3" />
                {showMacroEditor ? 'Thu gọn' : 'Chỉnh tại đây'}
                {showMacroEditor ? (
                  <ChevronUp className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
              </button>
              <button
                type="button"
                onClick={onNavigateMacroAdjust}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#176B57] hover:underline"
              >
                <ArrowLeftRight className="w-3 h-3" />
                Điều chỉnh Macro →
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="bg-white rounded-lg p-2 text-center">
              <span className="text-[10px] text-slate-500 block">
                Protein ({planSummary.macros.proteinPercent}%)
              </span>
              <strong className="text-[#4D86C5]">{planSummary.macros.proteinGrams} g</strong>
            </div>
            <div className="bg-white rounded-lg p-2 text-center">
              <span className="text-[10px] text-slate-500 block">
                Carb ({planSummary.macros.carbPercent}%)
              </span>
              <strong className="text-[#54A987]">{planSummary.macros.carbGrams} g</strong>
            </div>
            <div className="bg-white rounded-lg p-2 text-center">
              <span className="text-[10px] text-slate-500 block">
                Lipid ({planSummary.macros.lipidPercent}%)
              </span>
              <strong className="text-[#DDA649]">{planSummary.macros.lipidGrams} g</strong>
            </div>
          </div>

          {showMacroEditor && !isInvalidOrBlocked && (
            <div className="pt-3 border-t border-slate-200/80 space-y-3">
              {/* Quick Goal switcher */}
              <div className="space-y-1.5">
                <span className="text-[11px] font-semibold text-slate-600 block">
                  Mục tiêu & tốc độ (đồng bộ toàn hệ thống)
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {NUTRITION_GOALS.map((g) => {
                    const active = profile.goal === g.id;
                    return (
                      <button
                        key={g.id}
                        type="button"
                        onClick={() =>
                          onUpdateProfile({
                            goal: g.id as NutritionGoalId,
                            macroOverride: null,
                            ...(g.id === 'maintain' ? { weightChangeRateKgPerWeek: null } : {}),
                          })
                        }
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                          active
                            ? 'bg-[#176B57] text-white border-[#176B57]'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                        }`}
                      >
                        {g.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {profile.goal !== 'maintain' && (
                <WeightChangeRateSelector
                  goal={profile.goal}
                  selectedRate={profile.weightChangeRateKgPerWeek}
                  tdeeKcal={planSummary.tdee.kcal}
                  energyResult={planSummary.energy}
                  onChangeRate={(weightChangeRateKgPerWeek) =>
                    onUpdateProfile({ weightChangeRateKgPerWeek })
                  }
                  compact
                />
              )}

              {/* Inline Macro Sliders */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600">
                    Tỷ lệ Macro (tổng tự cân bằng 100%)
                  </span>
                  {profile.macroOverride && (
                    <button
                      type="button"
                      onClick={() => onUpdateProfile({ macroOverride: null })}
                      className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#176B57]"
                    >
                      <RotateCcw className="w-3 h-3" />
                      Mặc định
                    </button>
                  )}
                </div>

                {(
                  [
                    {
                      key: 'proteinPercent' as const,
                      label: 'Protein',
                      color: '#4D86C5',
                      grams: planSummary.macros.proteinGrams,
                      pct: planSummary.macros.proteinPercent,
                      bounds: planSummary.macros.safeBounds.proteinPercent,
                    },
                    {
                      key: 'carbPercent' as const,
                      label: 'Carbohydrate',
                      color: '#54A987',
                      grams: planSummary.macros.carbGrams,
                      pct: planSummary.macros.carbPercent,
                      bounds: planSummary.macros.safeBounds.carbPercent,
                    },
                    {
                      key: 'lipidPercent' as const,
                      label: 'Lipid',
                      color: '#DDA649',
                      grams: planSummary.macros.lipidGrams,
                      pct: planSummary.macros.lipidPercent,
                      bounds: planSummary.macros.safeBounds.lipidPercent,
                    },
                  ] as const
                ).map((row) => (
                  <div key={row.key} className="rounded-lg bg-white p-2.5 border border-slate-200/70">
                    <div className="flex items-center justify-between text-[11px] mb-1">
                      <span className="font-semibold text-slate-800 flex items-center gap-1.5">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: row.color }}
                        />
                        {row.label}
                      </span>
                      <span className="text-slate-700 font-semibold">
                        {row.grams} g ({row.pct}%)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={row.bounds.min}
                      max={row.bounds.max}
                      value={Math.round(row.pct)}
                      onChange={(e) => handleMacroSlide(row.key, Number(e.target.value))}
                      className="w-full h-1.5 rounded-lg cursor-pointer"
                      aria-label={`Điều chỉnh tỷ lệ ${row.label} trong khởi tạo thực đơn`}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Active Meals + Inline Meal Distribution Editor & Dietary Filters */}
        <div className="rounded-xl bg-[#F3F6F5] p-4 space-y-3">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-[#176B57]" />
                Cấu trúc {profile.mealsPerDay} bữa đang bật
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowMealEditor((v) => !v)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 hover:text-[#176B57] px-2 py-1 rounded-lg bg-white border border-slate-200/80 transition-colors"
                  aria-expanded={showMealEditor}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  {showMealEditor ? 'Thu gọn' : 'Chỉnh tỉ lệ'}
                  {showMealEditor ? (
                    <ChevronUp className="w-3 h-3" />
                  ) : (
                    <ChevronDown className="w-3 h-3" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={onNavigateMealDistribution}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#176B57] hover:underline"
                >
                  <ArrowLeftRight className="w-3 h-3" />
                  Phân bổ bữa ăn →
                </button>
              </div>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {mealTypes.map((mt, idx) => {
                const mealPct = pcts[idx] ?? 0;
                const mealKcal = Math.round((planSummary.energy.targetKcal * mealPct) / 100);
                return (
                  <span
                    key={mt}
                    className="px-2 py-1 rounded-lg bg-white border border-slate-200/80 text-[11px] font-medium text-slate-700"
                  >
                    {MEAL_TYPE_LABELS[mt]} ({mealPct}% · {formatNumber(mealKcal)} kcal)
                  </span>
                );
              })}
            </div>

            {showMealEditor && (
              <div className="pt-2.5 border-t border-slate-200/80 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    {([3, 4, 5, 6] as const).map((cnt) => (
                      <button
                        key={cnt}
                        type="button"
                        onClick={() => {
                          if (profile.mealsPerDay === cnt) return;
                          const nextTypes = resolveMealTypesForProfile(
                            cnt,
                            profile.preferredSnackMealTypes
                          );
                          onUpdateProfile({
                            mealsPerDay: cnt,
                            mealEnergyPercentages: getDefaultMealPercentagesForTypes(nextTypes),
                          });
                        }}
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                          profile.mealsPerDay === cnt
                            ? 'bg-[#176B57] text-white border-[#176B57]'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                        }`}
                      >
                        {cnt} bữa
                      </button>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => onUpdateProfile({ mealEnergyPercentages: null })}
                    className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-600 hover:text-[#176B57]"
                    title="Đặt lại tỷ lệ bữa mặc định"
                  >
                    <RotateCcw className="w-3 h-3" />
                    Mặc định
                  </button>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  {mealTypes.map((mt, idx) => {
                    const mealPct = pcts[idx] ?? 0;
                    const mealKcal = Math.round((planSummary.energy.targetKcal * mealPct) / 100);
                    return (
                      <div
                        key={mt}
                        className="rounded-lg bg-white p-2.5 border border-slate-200/70"
                      >
                        <div className="flex items-center justify-between text-[11px] mb-1">
                          <span className="font-semibold text-slate-800">
                            {MEAL_TYPE_LABELS[mt]}
                          </span>
                          <span className="text-[#176B57] font-semibold">
                            {mealPct}% ({formatNumber(mealKcal)} kcal)
                          </span>
                        </div>
                        <input
                          type="range"
                          min={5}
                          max={60}
                          value={mealPct}
                          onChange={(e) => handleMealPctSlide(idx, Number(e.target.value))}
                          className="w-full h-1.5 rounded-lg cursor-pointer"
                          aria-label={`Tỷ lệ năng lượng ${MEAL_TYPE_LABELS[mt]} trong khởi tạo thực đơn`}
                        />
                      </div>
                    );
                  })}
                </div>
                <p className="text-[11px] text-slate-500">
                  Tổng tỷ lệ: <strong className="text-slate-800">{pcts.reduce((s, v) => s + v, 0)}%</strong> · Mọi thay đổi tự động đồng bộ với Khẩu phần & Bữa ăn, Nhật ký hôm nay và Tổng quan.
                </p>
              </div>
            )}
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

      {/* Duration Selector: 7 / 14 / 30 days */}
      <div className="rounded-xl border border-slate-200/80 p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-slate-800 flex items-center gap-1.5">
            <CalendarRange className="w-4 h-4 text-[#176B57]" />
            Đề xuất thời lượng thực đơn (7 / 14 / 30 ngày)
          </span>
          <span className="text-[11px] text-slate-500">
            Khoảng dự kiến: <strong className="text-slate-800">{startDate}</strong> →{' '}
            <strong className="text-slate-800">{endDate}</strong>
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
          {(
            [
              {
                days: 7 as MealPlanDurationDays,
                title: '7 ngày (1 tuần)',
                badge: 'Tiêu chuẩn',
                desc: 'Dễ theo dõi và điều chỉnh khẩu phần theo từng tuần.',
              },
              {
                days: 14 as MealPlanDurationDays,
                title: '14 ngày (2 tuần)',
                badge: 'Đề xuất 2 tuần',
                desc: 'Phù hợp duy trì nhịp độ tăng/giảm cân và xoay vòng món theo chu kỳ 2 tuần.',
              },
              {
                days: 30 as MealPlanDurationDays,
                title: '30 ngày (1 tháng)',
                badge: 'Đề xuất 1 tháng',
                desc: 'Lộ trình trọn tháng chia sẵn theo từng tuần (Tuần 1–5) và xuất PDF theo tuần.',
              },
            ] as const
          ).map((opt) => {
            const active = durationDays === opt.days;
            return (
              <button
                key={opt.days}
                type="button"
                onClick={() => setDurationDays(opt.days)}
                className={`text-left rounded-xl border p-3.5 transition-colors ${
                  active
                    ? 'border-[#176B57] bg-[#176B57]/5 ring-1 ring-[#176B57]'
                    : 'border-slate-200 bg-white hover:border-[#72B5A0]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs sm:text-sm font-bold text-slate-900">{opt.title}</span>
                  {active ? (
                    <CheckCircle2 className="w-4 h-4 text-[#176B57] shrink-0" />
                  ) : (
                    <span className="px-2 py-0.5 rounded-full bg-[#F3F6F5] text-[10px] font-semibold text-[#176B57]">
                      {opt.badge}
                    </span>
                  )}
                </div>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{opt.desc}</p>
              </button>
            );
          })}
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
            Ngày bắt đầu thực đơn ({durationDays} ngày liên tiếp)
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
            Mức độ lặp món trong {durationDays} ngày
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
                  className={`text-left rounded-xl border p-3 transition-colors ${
                    active
                      ? 'border-[#176B57] bg-[#176B57]/5 ring-1 ring-[#176B57]'
                      : 'border-slate-200 hover:border-[#72B5A0]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span className="text-xs font-semibold text-slate-900">{opt.label}</span>
                    {active && <CheckCircle2 className="w-3.5 h-3.5 text-[#176B57] shrink-0" />}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{opt.desc}</p>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Explicit Plan vs Diary Separation Notice */}
      <div className="rounded-xl bg-[#F3F6F5] border border-slate-200/70 px-4 py-3 flex items-start gap-2.5 text-xs text-slate-600">
        <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
        <span>
          <strong className="text-slate-800">Lưu ý:</strong> Tạo thực đơn chỉ lưu kế hoạch dự kiến,{' '}
          <strong className="text-slate-800">không</strong> tự động đưa món vào Nhật ký ăn uống. Bạn chỉ ghi nhận vào nhật ký khi bấm xác nhận <strong className="text-slate-800">Đã ăn</strong>. Dữ liệu sử dụng thư viện thực phẩm Việt Nam hiện có (không tự tạo dữ liệu giả).
        </span>
      </div>

      {errorMsg && (
        <div className="rounded-xl border border-[#C76C58]/50 bg-[#C76C58]/10 px-4 py-3 text-xs text-[#9a4635] font-medium">
          {errorMsg}
        </div>
      )}

      <div className="flex justify-end">
        <button
          type="submit"
          disabled={isInvalidOrBlocked}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] disabled:opacity-45 disabled:cursor-not-allowed text-white text-sm font-semibold transition-colors"
        >
          <Sparkles className="w-4 h-4" />
          {hasExistingPlan
            ? `Tạo thực đơn ${durationDays} ngày mới`
            : `Tạo thực đơn ${durationDays} ngày`}
        </button>
      </div>
    </form>
  );
};
