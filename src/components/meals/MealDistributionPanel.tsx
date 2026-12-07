import React from 'react';
import { RotateCcw, Utensils } from 'lucide-react';
import {
  getDefaultMealPercentages,
  rebalanceMealPercentages,
} from '../../lib/nutrition';
import { MealDistributionResult } from '../../types/meal';

interface MealDistributionPanelProps {
  mealsPerDay: 3 | 4 | 5 | 6;
  distribution: MealDistributionResult;
  onChangeMealsPerDay: (count: 3 | 4 | 5 | 6) => void;
  onChangePercentages: (percentages: number[] | null) => void;
  compact?: boolean;
}

export const MealDistributionPanel: React.FC<MealDistributionPanelProps> = ({
  mealsPerDay,
  distribution,
  onChangeMealsPerDay,
  onChangePercentages,
  compact = false,
}) => {
  const currentPcts = distribution.meals.map((m) => m.percentage);

  const handleSliderChange = (index: number, newPct: number) => {
    const next = rebalanceMealPercentages(currentPcts, index, newPct);
    onChangePercentages(next);
  };

  return (
    <div className="space-y-5">
      {!compact && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Thiết lập số bữa ăn & Tỷ lệ năng lượng
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Tổng tỷ lệ các bữa luôn tự động cân bằng bằng 100% ({distribution.totalKcal} kcal/ngày).
              </p>
            </div>
            <div className="flex items-center gap-2">
              {([3, 4, 5, 6] as const).map((cnt) => (
                <button
                  key={cnt}
                  type="button"
                  onClick={() => {
                    onChangeMealsPerDay(cnt);
                    onChangePercentages(getDefaultMealPercentages(cnt));
                  }}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    mealsPerDay === cnt
                      ? 'bg-[#176B57] text-white border-[#176B57]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {cnt} bữa
                </button>
              ))}
              <button
                type="button"
                onClick={() => onChangePercentages(null)}
                className="p-1.5 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
                title="Đặt lại tỷ lệ bữa mặc định"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {distribution.meals.map((meal, idx) => (
              <div key={meal.id} className="rounded-xl bg-[#F3F6F5] p-3.5">
                <div className="flex items-center justify-between text-xs font-semibold text-slate-800 mb-1.5">
                  <span>{meal.label}</span>
                  <span className="text-[#176B57]">
                    {meal.percentage}% ({meal.targetKcal} kcal)
                  </span>
                </div>
                <input
                  type="range"
                  min={5}
                  max={60}
                  value={meal.percentage}
                  onChange={(e) => handleSliderChange(idx, Number(e.target.value))}
                  className="w-full h-1.5 rounded-lg cursor-pointer"
                  aria-label={`Tỷ lệ năng lượng ${meal.label}`}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {distribution.meals.map((meal) => (
          <div
            key={meal.id}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between print-break-inside-avoid"
          >
            <div>
              <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100">
                <div className="flex items-center gap-2">
                  <div className="w-8 h-8 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center">
                    <Utensils className="w-4 h-4" />
                  </div>
                  <div>
                    <h4 className="text-sm font-semibold text-slate-900">{meal.label}</h4>
                    <p className="text-[11px] text-slate-500">Chiếm {meal.percentage}% năng lượng ngày</p>
                  </div>
                </div>
                <span className="text-right text-sm font-bold text-[#176B57]">
                  Mục tiêu {meal.targetKcal} kcal<br />
                  <span className="text-xs font-normal text-slate-600">Thực phẩm {meal.actualKcal} kcal</span>
                </span>
              </div>

              <div className="grid grid-cols-3 gap-2 my-3 text-center">
                <div className="rounded-lg bg-[#4D86C5]/10 py-1.5 px-2">
                  <span className="text-[10px] text-slate-500 block">Protein</span>
                  <span className="text-xs font-bold text-[#4D86C5]">{meal.targetProteinGrams} g</span>
                </div>
                <div className="rounded-lg bg-[#54A987]/10 py-1.5 px-2">
                  <span className="text-[10px] text-slate-500 block">Carb</span>
                  <span className="text-xs font-bold text-[#54A987]">{meal.targetCarbGrams} g</span>
                </div>
                <div className="rounded-lg bg-[#DDA649]/10 py-1.5 px-2">
                  <span className="text-[10px] text-slate-500 block">Lipid</span>
                  <span className="text-xs font-bold text-[#DDA649]">{meal.targetLipidGrams} g</span>
                </div>
              </div>

              {!compact && (
                <>
                  <div className="mb-3">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1">
                      Gợi ý món ăn
                    </p>
                    <ul className="text-xs text-slate-600 list-disc pl-4 space-y-0.5">
                      {meal.suggestedDishes.map((dish, i) => (
                        <li key={i}>{dish}</li>
                      ))}
                    </ul>
                  </div>

                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
                      Khối lượng thực phẩm phân bổ
                    </p>
                    <div className="space-y-1">
                      {meal.foods.map((f) => (
                        <div
                          key={f.foodId}
                          className="flex items-center justify-between text-xs py-1 border-b border-slate-50 last:border-0"
                        >
                          <span className="text-slate-700 truncate pr-2">{f.foodName}</span>
                          <span className="font-semibold text-slate-900 whitespace-nowrap">
                            {f.grams} g{' '}
                            {f.householdUnitText && (
                              <span className="font-normal text-slate-400">
                                ({f.householdUnitText})
                              </span>
                            )}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};
