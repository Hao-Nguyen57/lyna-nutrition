import React from 'react';
import { AlertCircle, ArrowLeftRight } from 'lucide-react';
import { FOOD_GROUPS, getFoodsByGroup } from '../../data/foods';
import {
  FOOD_STATE_LABELS,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
} from '../../lib/explorer/foodNutritionExplorer';
import { DailyPortionPlan, FoodGroupId } from '../../types/food';

interface FoodPortionTableProps {
  portions: DailyPortionPlan;
  allowSubstitute?: boolean;
  onSubstituteFood?: (group: FoodGroupId, oldFoodId: string, newFoodId: string) => void;
}

const STATE_LABELS: Record<string, string> = {
  raw: 'Sống',
  cooked: 'Chín',
  ready: 'Ăn liền',
};

export const FoodPortionTable: React.FC<FoodPortionTableProps> = ({
  portions,
  allowSubstitute = false,
  onSubstituteFood,
}) => {
  const getGroupLabel = (groupId: string) =>
    FOOD_GROUPS.find((g) => g.id === groupId)?.shortLabel ?? groupId;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 overflow-hidden print-break-inside-avoid">
      <div className="p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            Bảng khẩu phần thực phẩm gợi ý hằng ngày
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Tổng khẩu phần: <strong>{portions.totals.kcal} kcal</strong> (P{' '}
            <strong className="text-[#4D86C5]">{portions.totals.proteinGrams}g</strong>
            {portions.targetMacros ? `/${portions.targetMacros.proteinGrams}g` : ''} · C{' '}
            <strong className="text-[#54A987]">{portions.totals.carbGrams}g</strong>
            {portions.targetMacros ? `/${portions.targetMacros.carbGrams}g` : ''} · L{' '}
            <strong className="text-[#DDA649]">{portions.totals.lipidGrams}g</strong>
            {portions.targetMacros ? `/${portions.targetMacros.lipidGrams}g` : ''} · Xơ đã biết{' '}
            {portions.totals.fiberGrams}g)
          </p>
        </div>
        <span
          className={`text-xs px-2.5 py-1 rounded-full font-medium ${
            Math.abs(portions.varianceKcal) > 50
              ? 'bg-[#E5AD52]/20 text-[#8c5d12]'
              : 'bg-[#176B57]/10 text-[#176B57]'
          }`}
        >
          Mục tiêu: {portions.targetKcal} kcal (
          {portions.varianceKcal >= 0 ? `+${portions.varianceKcal}` : portions.varianceKcal} kcal)
        </span>
      </div>

      {portions.deviationNotices && portions.deviationNotices.length > 0 && (
        <div className="px-5 py-3 bg-[#E5AD52]/10 border-b border-[#E5AD52]/30 text-xs text-[#8c5d12] space-y-1">
          <div className="flex items-center gap-1.5 font-semibold">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>Lưu ý độ lệch so với mục tiêu Macro do tổ hợp thực phẩm hiện tại:</span>
          </div>
          <ul className="list-disc pl-5 space-y-0.5">
            {portions.deviationNotices.map((msg, i) => (
              <li key={i}>{msg}</li>
            ))}
          </ul>
        </div>
      )}

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-[#F3F6F5] text-[11px] font-semibold uppercase tracking-wider text-slate-500">
              <th className="py-2.5 px-3">Nhóm</th>
              <th className="py-2.5 px-3">Thực phẩm {allowSubstitute && '(Thay thế)'}</th>
              <th className="py-2.5 px-3">Loại</th>
              <th className="py-2.5 px-3 text-right">Khối lượng</th>
              <th className="py-2.5 px-3 text-right">Năng lượng</th>
              <th className="py-2.5 px-3 text-right">P / C / L (g)</th>
              <th className="py-2.5 px-3 text-right">Xơ (g)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 text-xs">
            {portions.items.map((item, idx) => {
              const groupFoods = getFoodsByGroup(item.food.group);
              return (
                <tr key={`${item.food.id}-${idx}`} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-3 text-xs font-medium text-[#176B57] whitespace-nowrap">
                    {getGroupLabel(item.food.group)}
                  </td>
                  <td className="py-2.5 px-3">
                    {allowSubstitute && onSubstituteFood && groupFoods.length > 1 ? (
                      <div className="flex items-center gap-1.5">
                        <ArrowLeftRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                        <select
                          value={item.food.id}
                          onChange={(e) =>
                            onSubstituteFood(item.food.group, item.food.id, e.target.value)
                          }
                          className="max-w-[210px] rounded-lg border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-800 focus:outline-none focus:border-[#176B57]"
                          aria-label={`Thay thế ${item.food.name}`}
                        >
                          {groupFoods.map((opt) => (
                            <option key={opt.id} value={opt.id}>
                              {opt.name}
                            </option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div>
                        <p className="font-medium text-slate-800">{item.food.name}</p>
                        <p className="text-[11px] text-slate-400">{item.food.source}</p>
                      </div>
                    )}
                  </td>
                  <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                    <span
                      className="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold"
                      style={{
                        color: FOOD_STATE_TEXT_COLORS[item.food.state],
                        backgroundColor: FOOD_STATE_PILL_BG[item.food.state],
                      }}
                    >
                      {FOOD_STATE_LABELS[item.food.state] ?? STATE_LABELS[item.food.state]}
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                    {item.grams} {item.food.group === 'beverages' ? 'ml' : 'g'}
                  </td>
                  <td className="py-2.5 px-3 text-right font-medium text-slate-800 whitespace-nowrap">
                    {item.kcal} kcal
                  </td>
                  <td className="py-2.5 px-3 text-right text-xs text-slate-600 whitespace-nowrap">
                    <span className="text-[#4D86C5] font-medium">{item.proteinGrams}</span> /{' '}
                    <span className="text-[#54A987] font-medium">{item.carbGrams}</span> /{' '}
                    <span className="text-[#DDA649] font-medium">{item.lipidGrams}</span>
                  </td>
                  <td className="py-2.5 px-3 text-right text-xs text-slate-500 whitespace-nowrap">
                    {item.fiberGrams !== null ? item.fiberGrams : 'Chưa có DL'}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
