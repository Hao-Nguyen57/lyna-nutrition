import React, { useState } from 'react';
import { Copy, Edit3, Plus, Trash2, Utensils } from 'lucide-react';
import { sumNutrients } from '../../lib/diary/portionMath';
import { Meal, MealTypeId } from '../../types/diary';

interface MealDiaryCardProps {
  meal: Meal;
  isLocked: boolean;
  canCopyPrevDay: boolean;
  onAddFood: (mealType: MealTypeId) => void;
  onUpdateWeight: (mealType: MealTypeId, itemId: string, newWeightG: number, foodId: string) => void;
  onRemoveItem: (mealType: MealTypeId, itemId: string) => void;
  onCopyPrevDay: (mealType: MealTypeId) => void;
}

export const MealDiaryCard: React.FC<MealDiaryCardProps> = ({
  meal,
  isLocked,
  canCopyPrevDay,
  onAddFood,
  onUpdateWeight,
  onRemoveItem,
  onCopyPrevDay,
}) => {
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editWeight, setEditWeight] = useState<number>(100);

  const agg = sumNutrients(meal.items.map((it) => it.nutrientsSnapshot));
  const consumedKcal = agg.totals.energyKcal;
  const targetKcal = meal.targetSnapshot.targetEnergyKcal;
  const pct = targetKcal > 0 ? Math.round((consumedKcal / targetKcal) * 100) : 0;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
            <Utensils className="w-4 h-4" />
          </div>
          <div>
            <h4 className="text-sm font-semibold text-slate-900">{meal.label}</h4>
            <p className="text-[11px] text-slate-500">
              Đã ghi nhận: <strong className="text-slate-800">{consumedKcal}</strong> / {targetKcal} kcal ({pct}%)
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {canCopyPrevDay && !isLocked && (
            <button
              type="button"
              onClick={() => onCopyPrevDay(meal.mealType)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
              title="Sao chép món từ bữa tương ứng ngày hôm qua"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chép hôm qua</span>
            </button>
          )}
          <button
            type="button"
            disabled={isLocked}
            onClick={() => onAddFood(meal.mealType)}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B57] text-white text-xs font-semibold hover:bg-[#135948] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Plus className="w-3.5 h-3.5" />
            Thêm món
          </button>
        </div>
      </div>

      {/* Macro summary bar */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg bg-[#4D86C5]/10 py-1.5 px-2">
          <span className="text-[10px] text-slate-500 block">Protein</span>
          <span className="font-bold text-[#4D86C5]">
            {agg.totals.proteinG ?? 0} g
          </span>
        </div>
        <div className="rounded-lg bg-[#54A987]/10 py-1.5 px-2">
          <span className="text-[10px] text-slate-500 block">Carb</span>
          <span className="font-bold text-[#54A987]">
            {agg.totals.carbohydrateG ?? 0} g
          </span>
        </div>
        <div className="rounded-lg bg-[#DDA649]/10 py-1.5 px-2">
          <span className="text-[10px] text-slate-500 block">Lipid</span>
          <span className="font-bold text-[#DDA649]">
            {agg.totals.fatG ?? 0} g
          </span>
        </div>
      </div>

      {/* Items list */}
      {meal.items.length === 0 ? (
        <div className="rounded-xl bg-[#F3F6F5] py-4 px-3 text-center text-xs text-slate-500">
          Chưa có món ăn nào trong {meal.label.toLowerCase()}.
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {meal.items.map((item) => {
            const isEditing = editingItemId === item.id;
            return (
              <div key={item.id} className="py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs sm:text-sm font-medium text-slate-900">
                      {item.foodNameSnapshot}
                    </span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-100 text-slate-500">
                      {item.preparationStateSnapshot === 'raw'
                        ? 'Sống'
                        : item.preparationStateSnapshot === 'cooked'
                        ? 'Chín'
                        : 'Ăn liền'}
                    </span>
                    {item.incompleteMacros && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12]">
                        Thiếu Macro
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {item.weightG} g
                    {item.portionLabelSnapshot ? ` (${item.portionLabelSnapshot})` : ''} ·{' '}
                    <strong className="text-slate-700">{item.nutrientsSnapshot.energyKcal} kcal</strong> · P{' '}
                    {item.nutrientsSnapshot.proteinG ?? '—'}g / C{' '}
                    {item.nutrientsSnapshot.carbohydrateG ?? '—'}g / L{' '}
                    {item.nutrientsSnapshot.fatG ?? '—'}g
                  </p>
                </div>

                {!isLocked && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isEditing ? (
                      <>
                        <input
                          type="number"
                          min={1}
                          value={editWeight}
                          onChange={(e) => setEditWeight(Number(e.target.value))}
                          className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          aria-label="Khối lượng mới (g)"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editWeight > 0) {
                              onUpdateWeight(meal.mealType, item.id, editWeight, item.foodId);
                            }
                            setEditingItemId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#176B57] text-white text-xs font-semibold"
                        >
                          Lưu
                        </button>
                      </>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingItemId(item.id);
                            setEditWeight(item.weightG);
                          }}
                          className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                          title="Sửa khối lượng"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveItem(meal.mealType, item.id)}
                          className="p-1.5 rounded-lg text-[#C76C58] hover:bg-[#C76C58]/10"
                          title="Xóa món"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
