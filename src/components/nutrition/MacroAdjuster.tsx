import React from 'react';
import { ArrowLeftRight, CalendarRange, RotateCcw } from 'lucide-react';
import { rebalanceMacroPercentages } from '../../lib/nutrition';
import { MacroTargets } from '../../types/nutrition';
import { MacroRatioOverride } from '../../types/user';

interface MacroAdjusterProps {
  macros: MacroTargets;
  hasOverride: boolean;
  onChangeOverride: (override: MacroRatioOverride | null) => void;
  onOpenMacroProgress?: () => void;
  onOpenMealPlanner?: () => void;
}

export const MacroAdjuster: React.FC<MacroAdjusterProps> = ({
  macros,
  hasOverride,
  onChangeOverride,
  onOpenMacroProgress,
  onOpenMealPlanner,
}) => {
  const currentOverride: MacroRatioOverride = {
    proteinPercent: Math.round(macros.proteinPercent),
    carbPercent: Math.round(macros.carbPercent),
    lipidPercent: Math.round(macros.lipidPercent),
  };

  const handleSlide = (
    key: 'proteinPercent' | 'carbPercent' | 'lipidPercent',
    val: number
  ) => {
    const next = rebalanceMacroPercentages(key, val, currentOverride);
    onChangeOverride(next);
  };

  const rows = [
    {
      key: 'proteinPercent' as const,
      label: 'Protein (Chất đạm)',
      color: '#4D86C5',
      grams: macros.proteinGrams,
      kcal: macros.proteinKcal,
      pct: macros.proteinPercent,
      bounds: macros.safeBounds.proteinPercent,
      extra: `${macros.proteinGramsPerKg} g/kg cân nặng`,
    },
    {
      key: 'carbPercent' as const,
      label: 'Carbohydrate (Tinh bột)',
      color: '#54A987',
      grams: macros.carbGrams,
      kcal: macros.carbKcal,
      pct: macros.carbPercent,
      bounds: macros.safeBounds.carbPercent,
      extra: '4 kcal/g',
    },
    {
      key: 'lipidPercent' as const,
      label: 'Lipid (Chất béo)',
      color: '#DDA649',
      grams: macros.lipidGrams,
      kcal: macros.lipidKcal,
      pct: macros.lipidPercent,
      bounds: macros.safeBounds.lipidPercent,
      extra: '9 kcal/g',
    },
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Điều chỉnh tỷ lệ Macro trong phạm vi an toàn
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Khi thay đổi một chất, hai chất còn lại tự động cân bằng về tổng 100% (hệ số 4–4–9).
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {onOpenMacroProgress && (
            <button
              type="button"
              onClick={onOpenMacroProgress}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 border border-slate-200 text-xs font-semibold text-[#176B57] transition-colors"
              title="Chuyển sang Tiến độ Macro trong Nhật ký ăn uống"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Tiến độ Macro
            </button>
          )}
          {onOpenMealPlanner && (
            <button
              type="button"
              onClick={onOpenMealPlanner}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B57]/10 hover:bg-[#176B57]/15 border border-[#176B57]/25 text-xs font-semibold text-[#176B57] transition-colors"
              title="Mở Thực đơn thông minh (7 / 14 / 30 ngày)"
            >
              <CalendarRange className="w-3.5 h-3.5" />
              Thực đơn thông minh
            </button>
          )}
          {hasOverride && (
            <button
              type="button"
              onClick={() => onChangeOverride(null)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Khôi phục tỷ lệ đề xuất
            </button>
          )}
        </div>
      </div>

      <div className="space-y-4">
        {rows.map((row) => (
          <div key={row.key} className="rounded-xl bg-[#F3F6F5] p-4">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2">
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: row.color }}
                />
                <span className="text-sm font-semibold text-slate-800">{row.label}</span>
                <span className="text-xs text-slate-500">({row.extra})</span>
              </div>
              <div className="text-right">
                <span className="text-sm font-bold text-slate-900">{row.grams} g</span>
                <span className="text-xs text-slate-500 ml-2">
                  {row.kcal} kcal · <strong>{row.pct}%</strong>
                </span>
              </div>
            </div>

            <input
              type="range"
              min={row.bounds.min}
              max={row.bounds.max}
              value={Math.round(row.pct)}
              onChange={(e) => handleSlide(row.key, Number(e.target.value))}
              className="w-full h-2 rounded-lg cursor-pointer"
              aria-label={`Điều chỉnh ${row.label}`}
            />
            <div className="flex justify-between text-[11px] text-slate-400 mt-1">
              <span>Tối thiểu an toàn: {row.bounds.min}%</span>
              <span>Tối đa an toàn: {row.bounds.max}%</span>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
        <span>
          Tổng năng lượng từ Macro: <strong className="text-slate-800">{macros.totalMacroKcal} kcal</strong>
        </span>
        <span>
          Sai số làm tròn: <strong className="text-slate-800">{macros.roundingDiffKcal >= 0 ? `+${macros.roundingDiffKcal}` : macros.roundingDiffKcal} kcal</strong> (trong giới hạn ±4 kcal)
        </span>
      </div>
    </div>
  );
};
