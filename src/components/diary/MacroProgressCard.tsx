import React from 'react';

interface MacroProgressCardProps {
  title: string;
  color: string;
  targetG: number;
  consumedG: number | null;
  kcalPerGram: number;
  displayMode: 'grams' | 'kcal' | 'percent';
  totalTargetKcal: number;
  isApproximate?: boolean;
}

export const MacroProgressCard: React.FC<MacroProgressCardProps> = ({
  title,
  color,
  targetG,
  consumedG,
  kcalPerGram,
  displayMode,
  totalTargetKcal,
  isApproximate = false,
}) => {
  const actualG = consumedG ?? 0;
  const pctOfTarget = targetG > 0 ? Math.round((actualG / targetG) * 1000) / 10 : 0;
  const remainingG = Math.round((targetG - actualG) * 10) / 10;
  const barWidth = Math.min(100, Math.max(0, pctOfTarget));

  const formatVal = (grams: number) => {
    if (displayMode === 'kcal') {
      return `${Math.round(grams * kcalPerGram)} kcal`;
    }
    if (displayMode === 'percent') {
      const share =
        totalTargetKcal > 0 ? Math.round(((grams * kcalPerGram) / totalTargetKcal) * 1000) / 10 : 0;
      return `${share}% kcal`;
    }
    return `${Math.round(grams * 10) / 10} g`;
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col justify-between">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="w-2.5 h-2.5 rounded-full shrink-0" style={{ backgroundColor: color }} />
          <h4 className="text-sm font-semibold text-slate-900 truncate">{title}</h4>
          {isApproximate && (
            <span className="px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12] text-[10px] font-semibold shrink-0">
              Chưa đủ DL
            </span>
          )}
        </div>
        <span className="text-xs font-bold text-slate-700">{pctOfTarget}%</span>
      </div>

      <div className="mt-3">
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 text-xs mb-1.5">
          <span className="font-bold text-slate-900 text-sm whitespace-nowrap">
            {consumedG !== null ? formatVal(actualG) : 'Chưa có DL'}
          </span>
          <span className="text-slate-500 whitespace-nowrap">Mục tiêu: {formatVal(targetG)}</span>
        </div>

        <div className="h-2.5 w-full rounded-full bg-[#F3F6F5] overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{ width: `${barWidth}%`, backgroundColor: color }}
          />
        </div>
      </div>

      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-[11px] text-slate-500">
        <span className="whitespace-nowrap">
          {remainingG >= 0
            ? `${isApproximate ? 'Còn lại (DL đã biết): ~' : 'Còn lại: '}${formatVal(remainingG)}`
            : `${isApproximate ? 'Vượt (DL đã biết): ' : 'Vượt: '}${formatVal(Math.abs(remainingG))}`}
        </span>
        <span className="whitespace-nowrap">
          {consumedG !== null ? `${Math.round(actualG * kcalPerGram)} kcal` : 'Thiếu Macro'}
        </span>
      </div>
    </div>
  );
};
