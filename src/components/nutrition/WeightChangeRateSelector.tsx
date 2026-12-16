import React from 'react';
import { Gauge, ShieldAlert } from 'lucide-react';
import { getWeightChangeRateOptions, isLossGoal } from '../../data/goals';
import { EnergyGoalResult } from '../../types/nutrition';
import { NutritionGoalId, WeightChangeRateKgPerWeek } from '../../types/user';
import { formatNumber } from '../../utils/format';

interface WeightChangeRateSelectorProps {
  goal: NutritionGoalId;
  selectedRate: WeightChangeRateKgPerWeek | null | undefined;
  tdeeKcal: number;
  energyResult?: EnergyGoalResult;
  onChangeRate: (rate: WeightChangeRateKgPerWeek | null) => void;
  compact?: boolean;
}

export const WeightChangeRateSelector: React.FC<WeightChangeRateSelectorProps> = ({
  goal,
  selectedRate,
  tdeeKcal,
  energyResult,
  onChangeRate,
  compact = false,
}) => {
  const options = getWeightChangeRateOptions(goal);
  if (options.length === 0) return null;

  const isLoss = isLossGoal(goal);
  const effectiveSelected = selectedRate ?? null;

  if (compact) {
    return (
      <div className="space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 mr-1">
            <Gauge className="w-3.5 h-3.5 text-[#176B57]" />
            Mức độ {isLoss ? 'giảm' : 'tăng'}:
          </span>
          <button
            type="button"
            onClick={() => onChangeRate(null)}
            className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
              effectiveSelected === null
                ? 'bg-[#176B57] text-white border-[#176B57]'
                : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
            }`}
          >
            Mặc định (% TDEE)
          </button>
          {options.map((opt) => {
            const active = effectiveSelected === opt.rateKgPerWeek;
            const sign = opt.deltaKcalPerDay > 0 ? '+' : '';
            return (
              <button
                key={opt.rateKgPerWeek}
                type="button"
                onClick={() => onChangeRate(opt.rateKgPerWeek)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                  active
                    ? 'bg-[#176B57] text-white border-[#176B57]'
                    : 'bg-white text-slate-700 border-slate-200 hover:border-[#72B5A0]'
                }`}
                title={opt.description}
              >
                {opt.shortLabel} ({sign}
                {opt.deltaKcalPerDay} kcal)
              </button>
            );
          })}
        </div>

        {(energyResult?.isBelowSafetyFloor || energyResult?.isClampedBySafetyFloor) &&
        energyResult.safetyAdjustmentReason && (
          <div className="rounded-lg border border-[#E5AD52]/60 bg-[#E5AD52]/10 px-3 py-2 text-[11px] text-[#8c5d12] flex items-start gap-1.5">
            <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>{energyResult.safetyAdjustmentReason}</span>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="mt-4 pt-4 border-t border-slate-100 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900 flex items-center gap-1.5">
            <Gauge className="w-4 h-4 text-[#176B57]" />
            Tùy chọn tốc độ {isLoss ? 'giảm cân' : 'tăng cân'} (0,25 – 0,5 – 0,75 kg/tuần)
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tham chiếu quy đổi năng lượng ước tính (~7.700 kcal/kg mô cơ thể, kiểu Calculator.net TDEE). Mang tính tham khảo, không cam kết tốc độ tuyệt đối.
          </p>
        </div>
        <button
          type="button"
          onClick={() => onChangeRate(null)}
          className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
            effectiveSelected === null
              ? 'bg-[#176B57] text-white border-[#176B57]'
              : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
          }`}
        >
          Mặc định theo % TDEE
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {options.map((opt) => {
          const active = effectiveSelected === opt.rateKgPerWeek;
          const previewKcal = Math.max(0, Math.round(tdeeKcal + opt.deltaKcalPerDay));
          const sign = opt.deltaKcalPerDay > 0 ? '+' : '';
          return (
            <button
              key={opt.rateKgPerWeek}
              type="button"
              onClick={() => onChangeRate(opt.rateKgPerWeek)}
              className={`text-left rounded-xl border p-3.5 transition-all ${
                active
                  ? 'border-[#176B57] bg-[#176B57]/5 ring-1 ring-[#176B57]'
                  : 'border-slate-200 bg-white hover:border-[#72B5A0]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs sm:text-sm font-semibold text-slate-900">
                  {opt.label}
                </span>
                <span className="px-2 py-0.5 rounded-full bg-[#F3F6F5] text-[#176B57] text-[11px] font-bold whitespace-nowrap">
                  {sign}
                  {opt.deltaKcalPerDay} kcal/ngày
                </span>
              </div>
              <p className="text-xs font-semibold text-[#176B57] mt-1">
                Dự kiến: ~{formatNumber(previewKcal)} kcal/ngày
              </p>
              <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">{opt.description}</p>
              {opt.cautionNote && (
                <p className="text-[10px] text-[#8c5d12] mt-1.5 leading-relaxed">
                  Lưu ý: {opt.cautionNote}
                </p>
              )}
            </button>
          );
        })}
      </div>

      {(energyResult?.isBelowSafetyFloor || energyResult?.isClampedBySafetyFloor) &&
        energyResult.safetyAdjustmentReason && (
        <div className="rounded-xl border border-[#E5AD52]/60 bg-[#E5AD52]/10 px-3.5 py-2.5 text-xs text-[#8c5d12] flex items-start gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{energyResult.safetyAdjustmentReason}</span>
        </div>
      )}
    </div>
  );
};
