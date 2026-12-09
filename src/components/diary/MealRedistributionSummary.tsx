import React, { useState } from 'react';
import {
  ArrowLeftRight,
  ArrowRight,
  BookmarkPlus,
  Check,
  Eye,
  Info,
  Plus,
  Sliders,
  Sparkles,
} from 'lucide-react';
import { MEAL_TYPE_LABELS } from '../../lib/diary/diaryEngine';
import { sumNutrients } from '../../lib/diary/portionMath';
import {
  getMealMaxKcalCap,
  normalizeCustomPercentages,
  rebalanceCustomRedistributionPercentages,
  SNACK_MEAL_TYPES,
} from '../../lib/diary/redistributionEngine';
import {
  DailyDiary,
  MealRedistribution,
  MealTypeId,
  RedistributionMode,
} from '../../types/diary';

interface MealRedistributionSummaryProps {
  diary: DailyDiary;
  redistribution: MealRedistribution;
  isLocked: boolean;
  onChangeMode: (
    mode: RedistributionMode,
    customPercentages?: Record<string, number> | null
  ) => void;
  onAddSnackMeal: (snackType: MealTypeId) => void;
  onApplyToPlan: (params: { mealType: MealTypeId; foodId: string; weightG: number }) => void;
  onConfirmEaten: (params: { mealType: MealTypeId; foodId: string; weightG: number }) => void;
}

const MODE_LABELS: Record<RedistributionMode, string> = {
  SMART_BALANCE: 'Tự động cân bằng',
  MAIN_MEAL_PRIORITY: 'Ưu tiên bữa chính',
  CUSTOM_DISTRIBUTION: 'Phân bổ thủ công',
};

export const MealRedistributionSummary: React.FC<MealRedistributionSummaryProps> = ({
  diary,
  redistribution,
  isLocked,
  onChangeMode,
  onAddSnackMeal,
  onApplyToPlan,
  onConfirmEaten,
}) => {
  const [altIdxMap, setAltIdxMap] = useState<Record<string, number>>({});
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [feedbackKey, setFeedbackKey] = useState<string | null>(null);
  const [activeRecMeal, setActiveRecMeal] = useState<string>(
    redistribution.eligibleMealIds[0] ?? ''
  );

  const eligibleTypes = redistribution.eligibleMealIds as MealTypeId[];
  const selectedRecMeal = eligibleTypes.includes(activeRecMeal as MealTypeId)
    ? (activeRecMeal as MealTypeId)
    : eligibleTypes[0];

  const currentCustomPcts = normalizeCustomPercentages(
    eligibleTypes,
    redistribution.customPercentages
  );

  const availableSnacksToAdd = SNACK_MEAL_TYPES.filter(
    (st) => !diary.meals.some((m) => m.mealType === st)
  );

  const hasExcess =
    redistribution.excessNutrients.energyKcal > 0 ||
    redistribution.excessNutrients.proteinG > 0 ||
    redistribution.excessNutrients.carbohydrateG > 0 ||
    redistribution.excessNutrients.fatG > 0;

  const hasUnallocated = redistribution.unallocatedNutrients.energyKcal > 0;

  const activeMealRecs = selectedRecMeal
    ? redistribution.recommendedFoods[selectedRecMeal] ?? []
    : [];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-5">
      {/* Header + 3 Mode Switcher */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Phân bổ lại dinh dưỡng thông minh (Smart Redistribution)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Đã bỏ: <strong>{redistribution.skippedMealIds.length}</strong> bữa · Còn lại:{' '}
              <strong>{redistribution.eligibleMealIds.length}</strong> bữa chưa hoàn thành
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(Object.keys(MODE_LABELS) as RedistributionMode[]).map((mode) => (
            <button
              key={mode}
              type="button"
              disabled={isLocked}
              onClick={() =>
                onChangeMode(
                  mode,
                  mode === 'CUSTOM_DISTRIBUTION' ? currentCustomPcts : null
                )
              }
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors disabled:opacity-40 ${
                redistribution.redistributionMode === mode
                  ? 'bg-[#176B57] text-white border-[#176B57]'
                  : 'bg-[#F3F6F5] text-slate-700 border-transparent hover:border-[#72B5A0]'
              }`}
            >
              {MODE_LABELS[mode]}
            </button>
          ))}
        </div>
      </div>

      {/* Remaining & Excess Summary Strip */}
      <div className="space-y-1.5">
        <p className="text-[11px] text-slate-500">
          Tổng nhu cầu còn lại cả ngày (giữ nguyên khi đổi chế độ chia bữa; chỉ phân bổ lại giữa các bữa bên dưới):
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 text-xs">
          <div className="rounded-xl bg-[#F3F6F5] p-3">
            <span className="text-slate-500 block">Năng lượng còn lại</span>
            <strong className="text-sm text-[#176B57] mt-0.5 block">
              {redistribution.remainingNutrients.energyKcal} kcal
            </strong>
          </div>
          <div className="rounded-xl bg-[#F3F6F5] p-3">
            <span className="text-slate-500 block">
              Protein còn lại{redistribution.hasIncompleteData ? ' (tối đa theo DL đã biết)' : ''}
            </span>
            <strong className="text-sm text-[#4D86C5] mt-0.5 block">
              {redistribution.hasIncompleteData ? '~' : ''}
              {redistribution.remainingNutrients.proteinG} g
            </strong>
          </div>
          <div className="rounded-xl bg-[#F3F6F5] p-3">
            <span className="text-slate-500 block">
              Carb còn lại{redistribution.hasIncompleteData ? ' (tối đa theo DL đã biết)' : ''}
            </span>
            <strong className="text-sm text-[#54A987] mt-0.5 block">
              {redistribution.hasIncompleteData ? '~' : ''}
              {redistribution.remainingNutrients.carbohydrateG} g
            </strong>
          </div>
          <div className="rounded-xl bg-[#F3F6F5] p-3">
            <span className="text-slate-500 block">
              Lipid còn lại{redistribution.hasIncompleteData ? ' (tối đa theo DL đã biết)' : ''}
            </span>
            <strong className="text-sm text-[#DDA649] mt-0.5 block">
              {redistribution.hasIncompleteData ? '~' : ''}
              {redistribution.remainingNutrients.fatG} g
            </strong>
          </div>
        </div>
      </div>

      {/* Separate Excess Display (Never negative demand) */}
      {hasExcess && (
        <div className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 flex flex-wrap items-center gap-x-4 gap-y-1">
          <span className="font-semibold text-slate-800">Phần đã vượt mục tiêu ngày:</span>
          {redistribution.excessNutrients.energyKcal > 0 && (
            <span>Năng lượng +{redistribution.excessNutrients.energyKcal} kcal</span>
          )}
          {redistribution.excessNutrients.proteinG > 0 && (
            <span>Protein +{redistribution.excessNutrients.proteinG} g</span>
          )}
          {redistribution.excessNutrients.carbohydrateG > 0 && (
            <span>Carb +{redistribution.excessNutrients.carbohydrateG} g</span>
          )}
          {redistribution.excessNutrients.fatG > 0 && (
            <span>Lipid +{redistribution.excessNutrients.fatG} g</span>
          )}
        </div>
      )}

      {/* Custom Distribution Sliders */}
      {redistribution.redistributionMode === 'CUSTOM_DISTRIBUTION' &&
        eligibleTypes.length > 0 && (
          <div className="rounded-xl border border-slate-200 bg-[#F3F6F5]/60 p-4 space-y-3">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#176B57]" />
                Tỷ lệ phân bổ phần còn lại giữa {eligibleTypes.length} bữa (Tổng: 100%)
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {eligibleTypes.map((mt) => {
                const mealObj = diary.meals.find((m) => m.mealType === mt);
                const adj = redistribution.adjustedDistribution[mt];
                const pct = currentCustomPcts[mt] ?? 0;
                const capKcal = mealObj
                  ? getMealMaxKcalCap(
                      mealObj,
                      redistribution.dailyNutritionTargetSnapshot,
                      eligibleTypes.length
                    )
                  : null;
                const actualKcal = mealObj
                  ? sumNutrients(mealObj.items.map((it) => it.nutrientsSnapshot)).totals.energyKcal
                  : 0;
                const desiredTotalKcal =
                  actualKcal + (redistribution.remainingNutrients.energyKcal * pct) / 100;
                const isCapped = capKcal !== null && desiredTotalKcal > capKcal + 2;

                return (
                  <div key={mt} className="bg-white rounded-xl p-3 border border-slate-200/80 space-y-1.5">
                    <div className="flex items-center justify-between text-xs font-semibold">
                      <span className="text-slate-800">{MEAL_TYPE_LABELS[mt]}</span>
                      <span className="text-[#176B57]">{pct}%</span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      disabled={isLocked || eligibleTypes.length === 1}
                      value={pct}
                      onChange={(e) => {
                        const next = rebalanceCustomRedistributionPercentages(
                          eligibleTypes,
                          currentCustomPcts,
                          mt,
                          Number(e.target.value)
                        );
                        onChangeMode('CUSTOM_DISTRIBUTION', next);
                      }}
                      className="w-full h-1.5 rounded-lg cursor-pointer"
                      aria-label={`Tỷ lệ phân bổ thủ công ${MEAL_TYPE_LABELS[mt]}`}
                    />
                    {adj && (
                      <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] pt-0.5">
                        <span className="font-semibold text-[#176B57]">
                          {adj.targetEnergyKcal} kcal
                        </span>
                        <span className="text-slate-600">
                          <strong className="text-[#4D86C5]">P {adj.proteinTargetG}g</strong> ·{' '}
                          <strong className="text-[#54A987]">C {adj.carbohydrateTargetG}g</strong> ·{' '}
                          <strong className="text-[#DDA649]">L {adj.fatTargetG}g</strong>
                        </span>
                      </div>
                    )}
                    {isCapped && capKcal !== null && (
                      <p className="text-[10px] text-[#8c5d12] bg-[#E5AD52]/15 rounded-md px-2 py-0.5">
                        Đã chạm trần an toàn ({capKcal} kcal/bữa) — phần vượt được tách sang chưa phân bổ.
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

      {/* Before vs After Comparison Table */}
      <div className="space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            So sánh phân bổ trước & sau điều chỉnh
          </h4>
          {!isLocked && availableSnacksToAdd.length > 0 && (
            <button
              type="button"
              onClick={() => onAddSnackMeal(availableSnacksToAdd[0])}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F3F6F5] hover:bg-[#176B57]/10 text-[11px] font-semibold text-[#176B57]"
            >
              <Plus className="w-3 h-3" />
              Thêm {MEAL_TYPE_LABELS[availableSnacksToAdd[0]]}
            </button>
          )}
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F3F6F5] text-slate-500 font-semibold">
                <th className="py-2.5 px-3">Bữa ăn</th>
                <th className="py-2.5 px-3">Trạng thái</th>
                <th className="py-2.5 px-3 text-right">Mục tiêu gốc</th>
                <th className="py-2.5 px-3 text-right">Thực tế đã ăn</th>
                <th className="py-2.5 px-3 text-right">Áp dụng sau điều chỉnh</th>
                <th className="py-2.5 px-3 text-right">Macro áp dụng (P/C/L)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {diary.meals.map((meal) => {
                const orig = redistribution.originalDistribution[meal.mealType];
                const adj = redistribution.adjustedDistribution[meal.mealType];
                const actualAgg = sumNutrients(meal.items.map((it) => it.nutrientsSnapshot)).totals;
                const statusBadge =
                  meal.status === 'SKIPPED'
                    ? 'bg-slate-100 text-slate-500'
                    : meal.status === 'COMPLETED'
                    ? 'bg-[#54A987]/15 text-[#176B57]'
                    : meal.status === 'IN_PROGRESS'
                    ? 'bg-[#4D86C5]/15 text-[#376ba6]'
                    : 'bg-slate-100 text-slate-600';
                const statusText =
                  meal.status === 'SKIPPED'
                    ? 'Đã bỏ bữa'
                    : meal.status === 'COMPLETED'
                    ? 'Đã hoàn thành'
                    : meal.status === 'IN_PROGRESS'
                    ? 'Đang ghi nhận'
                    : 'Chưa ăn';

                return (
                  <tr
                    key={meal.mealType}
                    className={meal.status === 'SKIPPED' ? 'bg-slate-50/70 text-slate-400' : ''}
                  >
                    <td className="py-2.5 px-3 font-medium text-slate-800">{meal.label}</td>
                    <td className="py-2.5 px-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold ${statusBadge}`}
                      >
                        {statusText}
                      </span>
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-500">
                      {orig?.targetEnergyKcal ?? 0} kcal
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-700 font-medium">
                      {actualAgg.energyKcal} kcal
                    </td>
                    <td className="py-2.5 px-3 text-right font-semibold whitespace-nowrap">
                      {meal.status === 'SKIPPED' ? (
                        <span className="text-slate-400">
                          {actualAgg.energyKcal > 0
                            ? `${actualAgg.energyKcal} kcal (Đã ăn)`
                            : '0 kcal'}
                        </span>
                      ) : meal.status === 'COMPLETED' ? (
                        <span className="text-slate-800">
                          {actualAgg.energyKcal} kcal{' '}
                          <span className="text-[10px] font-normal text-slate-500">(Đã chốt)</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[#176B57]">
                          {orig && adj && orig.targetEnergyKcal !== adj.targetEnergyKcal && (
                            <ArrowRight className="w-3 h-3 text-slate-400" />
                          )}
                          {adj?.targetEnergyKcal ?? 0} kcal
                        </span>
                      )}
                    </td>
                    <td className="py-2.5 px-3 text-right whitespace-nowrap">
                      {meal.status === 'SKIPPED' && actualAgg.energyKcal === 0 ? (
                        <span className="text-slate-400">—</span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium">
                          <span className="text-[#4D86C5]">P {adj?.proteinTargetG ?? 0}g</span>
                          <span className="text-slate-300">/</span>
                          <span className="text-[#54A987]">C {adj?.carbohydrateTargetG ?? 0}g</span>
                          <span className="text-slate-300">/</span>
                          <span className="text-[#DDA649]">L {adj?.fatTargetG ?? 0}g</span>
                        </span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr className="bg-[#F3F6F5] font-semibold text-slate-800 border-t border-slate-200">
                <td className="py-2.5 px-3" colSpan={2}>
                  Tổng ngày (Đã chốt + Còn phân bổ)
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-600">
                  {redistribution.dailyNutritionTargetSnapshot.targetEnergy} kcal
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-800">
                  {redistribution.actualConsumedSnapshot.energyKcal} kcal
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap text-[#176B57]">
                  {diary.meals.reduce(
                    (sum, m) =>
                      sum + (redistribution.adjustedDistribution[m.mealType]?.targetEnergyKcal ?? 0),
                    0
                  )}{' '}
                  kcal
                  {redistribution.unallocatedNutrients.energyKcal > 0 && (
                    <span className="block text-[10px] font-normal text-slate-500">
                      (+ {redistribution.unallocatedNutrients.energyKcal} kcal chưa phân bổ)
                    </span>
                  )}
                </td>
                <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-600">
                  {Math.round(
                    diary.meals.reduce(
                      (s, m) =>
                        s + (redistribution.adjustedDistribution[m.mealType]?.proteinTargetG ?? 0),
                      0
                    ) * 10
                  ) / 10}
                  g /{' '}
                  {Math.round(
                    diary.meals.reduce(
                      (s, m) =>
                        s +
                        (redistribution.adjustedDistribution[m.mealType]?.carbohydrateTargetG ??
                          0),
                      0
                    ) * 10
                  ) / 10}
                  g /{' '}
                  {Math.round(
                    diary.meals.reduce(
                      (s, m) =>
                        s + (redistribution.adjustedDistribution[m.mealType]?.fatTargetG ?? 0),
                      0
                    ) * 10
                  ) / 10}
                  g
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </div>

      {/* Unallocated & Warnings */}
      {(hasUnallocated || redistribution.warnings.length > 0) && (
        <div className="space-y-2">
          {hasUnallocated && (
            <div className="rounded-xl bg-[#F3F6F5] border border-slate-200 p-3.5 text-xs text-slate-700">
              <p className="font-semibold text-slate-900">
                Lượng dinh dưỡng chưa thể phân bổ hết trong giới hạn khẩu phần hợp lý:
              </p>
              <p className="mt-1">
                <strong>{redistribution.unallocatedNutrients.energyKcal} kcal</strong> · Protein{' '}
                <strong>{redistribution.unallocatedNutrients.proteinG} g</strong> · Carb{' '}
                <strong>{redistribution.unallocatedNutrients.carbohydrateG} g</strong> · Lipid{' '}
                <strong>{redistribution.unallocatedNutrients.fatG} g</strong>
              </p>
            </div>
          )}

          {redistribution.warnings.map((w, idx) => (
            <div
              key={idx}
              className="rounded-xl bg-slate-50 border border-slate-200 px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-600"
            >
              <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
              <span>{w}</span>
            </div>
          ))}
        </div>
      )}

      {/* Per-meal Smart Recommendations */}
      {!redistribution.isDayEndedNoMealsLeft && eligibleTypes.length > 0 && (
        <div className="space-y-3 pt-2 border-t border-slate-100">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Đề xuất món ăn thay thế cho từng bữa còn lại
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {eligibleTypes.map((mt) => (
                <button
                  key={mt}
                  type="button"
                  onClick={() => setActiveRecMeal(mt)}
                  className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                    selectedRecMeal === mt
                      ? 'bg-[#176B57] text-white'
                      : 'bg-[#F3F6F5] text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {MEAL_TYPE_LABELS[mt]}
                </button>
              ))}
            </div>
          </div>

          {activeMealRecs.length === 0 ? (
            <div className="rounded-xl bg-[#F3F6F5] p-4 text-xs text-slate-600">
              Không có đề xuất thêm món cho {selectedRecMeal ? MEAL_TYPE_LABELS[selectedRecMeal] : 'bữa này'} (năng lượng còn lại quá nhỏ hoặc không có thực phẩm phù hợp với ràng buộc hiện tại).
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              {activeMealRecs.map((rec) => {
                const key = `${rec.mealType}_${rec.foodId}`;
                const altIdx = altIdxMap[key] ?? -1;
                const active =
                  altIdx >= 0 && rec.alternatives[altIdx]
                    ? {
                        foodId: rec.alternatives[altIdx].foodId,
                        foodName: rec.alternatives[altIdx].foodName,
                        weightG: rec.alternatives[altIdx].suggestedWeightG,
                        nutrients: rec.alternatives[altIdx].nutrients,
                      }
                    : {
                        foodId: rec.foodId,
                        foodName: rec.foodName,
                        weightG: rec.suggestedWeightG,
                        nutrients: rec.nutrients,
                      };

                return (
                  <div
                    key={key}
                    className="rounded-xl border border-slate-200/80 bg-[#F3F6F5]/60 p-3.5 flex flex-col justify-between gap-2.5"
                  >
                    <div>
                      <span className="inline-block text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57]">
                        {rec.actionHint}
                      </span>
                      <div className="flex items-start justify-between gap-2 mt-1.5">
                        <h5 className="text-xs sm:text-sm font-semibold text-slate-900">
                          {active.foodName}
                        </h5>
                        <span className="text-xs font-bold text-[#176B57] whitespace-nowrap">
                          {active.weightG} g
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                        {rec.reason}
                      </p>
                      <p className="text-[11px] text-slate-700 mt-1.5 font-medium">
                        {active.nutrients.energyKcal} kcal · P {active.nutrients.proteinG ?? '—'}g · C{' '}
                        {active.nutrients.carbohydrateG ?? '—'}g · L {active.nutrients.fatG ?? '—'}g
                        {active.nutrients.fiberG !== null ? ` · Xơ ${active.nutrients.fiberG}g` : ''}
                      </p>
                      <p className="text-[10px] text-slate-500 mt-0.5">
                        Đáp ứng ~{rec.coveragePercent}% nhu cầu còn lại của bữa
                      </p>

                      {previewKey === key && (
                        <div className="mt-2 rounded-lg bg-white border border-slate-200 p-2 text-[11px] text-slate-600">
                          Dự kiến sau khi ăn còn lại:{' '}
                          <strong>
                            {Math.max(
                              0,
                              redistribution.remainingNutrients.energyKcal -
                                active.nutrients.energyKcal
                            )}{' '}
                            kcal
                          </strong>{' '}
                          · P{' '}
                          <strong>
                            {Math.max(
                              0,
                              Math.round(
                                (redistribution.remainingNutrients.proteinG -
                                  (active.nutrients.proteinG ?? 0)) *
                                  10
                              ) / 10
                            )}
                            g
                          </strong>
                        </div>
                      )}
                    </div>

                    <div className="space-y-1.5 pt-2 border-t border-slate-200/70">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {rec.alternatives.length > 0 && (
                          <button
                            type="button"
                            onClick={() => {
                              const next =
                                altIdx + 1 >= rec.alternatives.length ? -1 : altIdx + 1;
                              setAltIdxMap((prev) => ({ ...prev, [key]: next }));
                            }}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                          >
                            <ArrowLeftRight className="w-3 h-3" />
                            Đổi món
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewKey(previewKey === key ? null : key)
                          }
                          className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                        >
                          <Eye className="w-3 h-3" />
                          Xem trước
                        </button>
                        <button
                          type="button"
                          disabled={isLocked}
                          onClick={() => {
                            onApplyToPlan({
                              mealType: rec.mealType,
                              foodId: active.foodId,
                              weightG: active.weightG,
                            });
                            setFeedbackKey(`plan_${key}`);
                            setTimeout(() => setFeedbackKey(null), 1400);
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1 px-2 py-1 rounded-lg bg-white border border-[#176B57]/40 text-[11px] font-semibold text-[#176B57] hover:bg-[#176B57]/5 disabled:opacity-40"
                        >
                          {feedbackKey === `plan_${key}` ? (
                            <>
                              <Check className="w-3 h-3" />
                              Đã lên kế hoạch
                            </>
                          ) : (
                            <>
                              <BookmarkPlus className="w-3 h-3" />
                              Vào kế hoạch
                            </>
                          )}
                        </button>
                      </div>

                      <button
                        type="button"
                        disabled={isLocked}
                        onClick={() => {
                          onConfirmEaten({
                            mealType: rec.mealType,
                            foodId: active.foodId,
                            weightG: active.weightG,
                          });
                          setFeedbackKey(`eat_${key}`);
                          setTimeout(() => setFeedbackKey(null), 1400);
                        }}
                        className="w-full inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-[#176B57] text-white text-[11px] font-semibold hover:bg-[#135948] disabled:opacity-40"
                      >
                        {feedbackKey === `eat_${key}` ? (
                          <>
                            <Check className="w-3 h-3" />
                            Đã ghi nhận
                          </>
                        ) : (
                          <>
                            <Plus className="w-3 h-3" />
                            Xác nhận đã ăn
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
