import React from 'react';
import { NutritionStatusId } from '../../types/diary';
import { formatNumber } from '../../utils/format';

interface CalorieProgressRingProps {
  targetKcal: number;
  consumedKcal: number;
  tdeeKcal: number;
  remainingKcal: number;
  completionPct: number;
  status: NutritionStatusId;
  statusLabel: string;
}

export const CalorieProgressRing: React.FC<CalorieProgressRingProps> = ({
  targetKcal,
  consumedKcal,
  tdeeKcal,
  remainingKcal,
  completionPct,
  status,
  statusLabel,
}) => {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const clampedPct = Math.min(100, Math.max(0, completionPct));
  const strokeDashoffset = circumference - (clampedPct / 100) * circumference;

  const ringColor =
    status === 'above_target' ? '#E5AD52' : '#176B57';

  const statusTone: Record<NutritionStatusId, string> = {
    no_data: 'bg-slate-100 text-slate-600',
    tracking: 'bg-[#4D86C5]/15 text-[#376ba6]',
    below_target: 'bg-[#E5AD52]/20 text-[#9c6d1b]',
    on_target: 'bg-[#54A987]/20 text-[#176B57]',
    above_target: 'bg-[#C76C58]/15 text-[#a84d3a]',
    insufficient_data: 'bg-slate-100 text-slate-600',
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-slate-900">Năng lượng hôm nay</h3>
        <span className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${statusTone[status]}`}>
          {statusLabel}
        </span>
      </div>

      <div className="flex flex-col sm:flex-row items-center gap-5 my-4">
        <div className="relative w-32 h-32 shrink-0 flex items-center justify-center">
          <svg className="w-32 h-32 -rotate-90" viewBox="0 0 128 128">
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke="#F3F6F5"
              strokeWidth="12"
            />
            <circle
              cx="64"
              cy="64"
              r={radius}
              fill="none"
              stroke={ringColor}
              strokeWidth="12"
              strokeLinecap="round"
              strokeDasharray={circumference}
              strokeDashoffset={strokeDashoffset}
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
            <span className="text-lg font-bold text-slate-900">
              {formatNumber(consumedKcal)}
            </span>
            <span className="text-[11px] text-slate-500">
              / {formatNumber(targetKcal)} kcal
            </span>
            <span className="text-[10px] font-semibold text-[#176B57] mt-0.5">
              {completionPct}%
            </span>
          </div>
        </div>

        <div className="flex-1 w-full grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl bg-[#F3F6F5] p-3">
            <span className="text-slate-500 block">Mục tiêu ngày</span>
            <span className="text-sm font-bold text-slate-900 mt-0.5 block">
              {formatNumber(targetKcal)} kcal
            </span>
          </div>
          <div className="rounded-xl bg-[#F3F6F5] p-3">
            <span className="text-slate-500 block">
              {remainingKcal >= 0 ? 'Còn lại' : 'Đã vượt'}
            </span>
            <span
              className={`text-sm font-bold mt-0.5 block ${
                remainingKcal >= 0 ? 'text-[#176B57]' : 'text-[#C76C58]'
              }`}
            >
              {formatNumber(Math.abs(remainingKcal))} kcal
            </span>
          </div>
          <div className="rounded-xl bg-[#F3F6F5] p-3 col-span-2 flex items-center justify-between">
            <span className="text-slate-500">TDEE duy trì (tham chiếu):</span>
            <span className="font-semibold text-slate-700">{formatNumber(tdeeKcal)} kcal</span>
          </div>
        </div>
      </div>
    </div>
  );
};
