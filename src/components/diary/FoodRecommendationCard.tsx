import React, { useState } from 'react';
import { ArrowLeftRight, Check, Eye, Plus, Sparkles } from 'lucide-react';
import { RecommendationOutput } from '../../lib/diary/recommendationEngine';
import { Meal, MealTypeId } from '../../types/diary';

interface FoodRecommendationCardProps {
  output: RecommendationOutput;
  meals: Meal[];
  isLocked: boolean;
  onConfirmAdd: (params: {
    mealType: MealTypeId;
    foodId: string;
    weightG: number;
  }) => void;
}

export const FoodRecommendationCard: React.FC<FoodRecommendationCardProps> = ({
  output,
  meals,
  isLocked,
  onConfirmAdd,
}) => {
  const defaultMeal =
    meals.find((m) => m.items.length === 0)?.mealType ?? meals[meals.length - 1]?.mealType ?? 'dinner';
  const [selectedMeal, setSelectedMeal] = useState<MealTypeId>(defaultMeal);
  const [altIndexMap, setAltIndexMap] = useState<Record<string, number>>({});
  const [previewFoodId, setPreviewFoodId] = useState<string | null>(null);
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-8 h-8 rounded-xl bg-[#E5AD52]/20 text-[#9c6d1b] flex items-center justify-center">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900">
              Gợi ý thực phẩm cho phần dinh dưỡng còn lại
            </h3>
            <p className="text-xs text-slate-500">
              Còn lại: <strong>{output.remaining.kcal} kcal</strong> · P{' '}
              <strong>
                {output.hasIncompleteMacros ? '~' : ''}
                {output.remaining.proteinG}g
              </strong>{' '}
              · C{' '}
              <strong>
                {output.hasIncompleteMacros ? '~' : ''}
                {output.remaining.carbG}g
              </strong>{' '}
              · L{' '}
              <strong>
                {output.hasIncompleteMacros ? '~' : ''}
                {output.remaining.fatG}g
              </strong>
              {output.hasIncompleteMacros && (
                <span className="ml-1 text-[#8c5d12]">
                  (Macro chỉ tính trên phần dữ liệu đã biết)
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-500">Thêm vào:</span>
          <select
            value={selectedMeal}
            onChange={(e) => setSelectedMeal(e.target.value as MealTypeId)}
            className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium bg-white"
          >
            {meals.map((m) => (
              <option key={m.mealType} value={m.mealType}>
                {m.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {output.hasIncompleteMacros && (
        <div className="rounded-xl bg-[#E5AD52]/10 border border-[#E5AD52]/40 p-3 text-xs text-[#8c5d12]">
          Lưu ý: Trong nhật ký có món ăn thiếu thông tin Macro ({output.incompleteMacroKcal} kcal chưa khai báo đạm/tinh bột/béo). Các gợi ý và lượng Macro còn lại dưới đây chỉ dựa trên phần đã biết, không phản ánh chính xác toàn bộ Macro đã tiêu thụ.
        </div>
      )}

      {output.limitNotice && (
        <div className="rounded-xl bg-[#F3F6F5] border border-slate-200 p-3.5 text-xs text-slate-700 leading-relaxed">
          {output.limitNotice}
        </div>
      )}

      {output.recommendations.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {output.recommendations.map((rec) => {
            const altIdx = altIndexMap[rec.foodId] ?? -1;
            const activeItem =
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

            const isPreviewing = previewFoodId === rec.foodId;
            const justAdded = addedFeedbackId === activeItem.foodId;

            return (
              <div
                key={rec.foodId}
                className="rounded-xl border border-slate-200/80 bg-[#F3F6F5]/60 p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#176B57]">
                        {rec.categoryLabel}
                      </span>
                      <h4 className="text-sm font-semibold text-slate-900 mt-0.5">
                        {activeItem.foodName}
                      </h4>
                    </div>
                    <span className="text-xs font-bold text-[#176B57] whitespace-nowrap">
                      {activeItem.weightG} g
                    </span>
                  </div>

                  <p className="text-xs text-slate-600 mt-1">{rec.reason}</p>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-900">
                      {activeItem.nutrients.energyKcal} kcal
                    </span>
                    <span>· P {activeItem.nutrients.proteinG ?? 0}g</span>
                    <span>· C {activeItem.nutrients.carbohydrateG ?? 0}g</span>
                    <span>· L {activeItem.nutrients.fatG ?? 0}g</span>
                    <span className="text-[#176B57] font-medium">
                      (Đáp ứng ~{rec.coveragePercent}% kcal còn lại)
                    </span>
                  </div>

                  {isPreviewing && (
                    <div className="mt-2 rounded-lg bg-white border border-slate-200 p-2 text-[11px] text-slate-600">
                      Sau khi thêm dự kiến còn lại:{' '}
                      <strong>{output.remaining.kcal - activeItem.nutrients.energyKcal} kcal</strong> · P{' '}
                      <strong>
                        {Math.round((output.remaining.proteinG - (activeItem.nutrients.proteinG ?? 0)) * 10) / 10}g
                      </strong>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                  <div className="flex items-center gap-1.5">
                    {rec.alternatives.length > 0 && (
                      <button
                        type="button"
                        onClick={() => {
                          const nextIdx =
                            altIdx + 1 >= rec.alternatives.length ? -1 : altIdx + 1;
                          setAltIndexMap((prev) => ({ ...prev, [rec.foodId]: nextIdx }));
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
                        setPreviewFoodId(isPreviewing ? null : rec.foodId)
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                    >
                      <Eye className="w-3 h-3" />
                      Xem trước
                    </button>
                  </div>

                  <button
                    type="button"
                    disabled={isLocked}
                    onClick={() => {
                      onConfirmAdd({
                        mealType: selectedMeal,
                        foodId: activeItem.foodId,
                        weightG: activeItem.weightG,
                      });
                      setAddedFeedbackId(activeItem.foodId);
                      setTimeout(() => setAddedFeedbackId(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#176B57] text-white text-[11px] font-semibold hover:bg-[#135948] disabled:opacity-40"
                  >
                    {justAdded ? (
                      <>
                        <Check className="w-3 h-3" />
                        Đã thêm
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        Đã ăn món này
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
  );
};
