import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeftRight,
  Check,
  Info,
  Lock,
  X,
} from 'lucide-react';
import { getFoodV2ById } from '../../data/foodsV2';
import {
  FOOD_STATE_LABELS,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
} from '../../lib/explorer/foodNutritionExplorer';
import { formatMicronutrientAmount } from '../../lib/micronutrients/micronutrientEngine';
import { PlannedMealItem, SwapCandidatePreview } from '../../types/mealPlan';

interface SwapPlannedItemModalProps {
  isOpen: boolean;
  mealLabel: string;
  mealTargetKcal: number;
  dayTargetKcal: number;
  oldItem: PlannedMealItem | null;
  candidates: SwapCandidatePreview[];
  emptyReason: string | null;
  onClose: () => void;
  onConfirmSwap: (candidate: SwapCandidatePreview, forceUnlock: boolean) => void;
}

const KIND_LABELS: Record<string, string> = {
  vietnamese_dish: 'Món Việt',
  single_food: 'Thực phẩm',
  custom_recipe: 'Công thức cá nhân',
};

function fmtSigned(val: number, unit: string): string {
  const rounded = Math.round(val * 10) / 10;
  return `${rounded >= 0 ? `+${rounded}` : rounded} ${unit}`;
}

export const SwapPlannedItemModal: React.FC<SwapPlannedItemModalProps> = ({
  isOpen,
  mealLabel,
  mealTargetKcal,
  dayTargetKcal,
  oldItem,
  candidates,
  emptyReason,
  onClose,
  onConfirmSwap,
}) => {
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(null);
  const [confirmUnlock, setConfirmUnlock] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setSelectedFoodId(candidates[0]?.foodId ?? null);
      setConfirmUnlock(false);
    }
  }, [isOpen, candidates]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || !oldItem) return null;

  const selectedCandidate =
    candidates.find((c) => c.foodId === selectedFoodId) ?? candidates[0] ?? null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Đổi món trong thực đơn"
    >
      <div
        className="w-full sm:max-w-2xl max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
              <ArrowLeftRight className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h3 className="text-sm sm:text-base font-bold text-slate-900 truncate">
                Đổi món trong {mealLabel}
              </h3>
              <p className="text-xs text-slate-500 truncate">
                Món hiện tại: <strong>{oldItem.foodSnapshot.name}</strong> (
                {oldItem.portion.portionId === 'vdd-serving-1'
                  ? `${Math.round((oldItem.portion.weightG / 100) * 10) / 10} suất`
                  : `${oldItem.portion.weightG} g`}{' '}
                · {oldItem.nutritionSnapshot.energyKcal} kcal)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {oldItem.diaryEntryId && (
            <div className="rounded-xl bg-[#4D86C5]/10 border border-[#4D86C5]/30 p-3 text-xs text-[#2d5b8e] flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Món hiện tại đã được ghi vào Nhật ký ăn uống. Việc đổi món trong thực đơn chỉ thay đổi kế hoạch và <strong>không</strong> sửa hay xóa bản ghi đã ăn trong nhật ký.
              </span>
            </div>
          )}

          {oldItem.locked && (
            <div className="rounded-xl bg-[#E5AD52]/15 border border-[#E5AD52]/50 p-3 text-xs text-[#8c5d12] space-y-2">
              <div className="flex items-start gap-2">
                <Lock className="w-4 h-4 shrink-0 mt-0.5" />
                <span>
                  Món này đang được <strong>Khóa</strong>. Bạn cần xác nhận mở khóa để đổi sang món thay thế (các món đã khóa khác vẫn được giữ nguyên).
                </span>
              </div>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={confirmUnlock}
                  onChange={(e) => setConfirmUnlock(e.target.checked)}
                />
                Mở khóa món này và áp dụng món mới
              </label>
            </div>
          )}

          {candidates.length === 0 ? (
            <div className="rounded-xl bg-[#F3F6F5] p-5 text-center space-y-1.5">
              <AlertCircle className="w-5 h-5 text-slate-400 mx-auto" />
              <p className="text-sm font-semibold text-slate-800">
                Không có món thay thế phù hợp
              </p>
              <p className="text-xs text-slate-500">
                {emptyReason ??
                  'Bộ lọc dị ứng/chế độ ăn hiện tại không còn lựa chọn tương đương cho bữa này.'}
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500 block">
                  Chọn món thay thế phù hợp ({candidates.length} gợi ý)
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {candidates.map((cand) => {
                    const active = selectedCandidate?.foodId === cand.foodId;
                    return (
                      <button
                        key={cand.foodId}
                        type="button"
                        onClick={() => setSelectedFoodId(cand.foodId)}
                        className={`text-left rounded-xl border p-3 transition-colors ${
                          active
                            ? 'border-[#176B57] bg-[#176B57]/5'
                            : 'border-slate-200 hover:border-[#72B5A0]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#176B57]">
                              {KIND_LABELS[cand.kind] ?? cand.categoryLabel}
                            </span>
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h4 className="text-xs sm:text-sm font-semibold text-slate-900 truncate">
                                {cand.foodName}
                              </h4>
                              {(() => {
                                const matchedFood = getFoodV2ById(cand.foodId);
                                if (!matchedFood) return null;
                                return (
                                  <span
                                    className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0"
                                    style={{
                                      color: FOOD_STATE_TEXT_COLORS[matchedFood.preparationState],
                                      backgroundColor: FOOD_STATE_PILL_BG[matchedFood.preparationState],
                                    }}
                                  >
                                    {FOOD_STATE_LABELS[matchedFood.preparationState]}
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                          <span className="text-xs font-bold text-[#176B57] whitespace-nowrap">
                            {cand.suggestedPortion.portionId === 'vdd-serving-1'
                              ? `${Math.round((cand.suggestedPortion.weightG / 100) * 10) / 10} suất`
                              : `${cand.suggestedPortion.weightG} g`}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-600 mt-1">
                          <strong>{cand.newNutrients.energyKcal} kcal</strong> · P{' '}
                          {cand.newNutrients.proteinG ?? '—'}g · C{' '}
                          {cand.newNutrients.carbohydrateG ?? '—'}g · L{' '}
                          {cand.newNutrients.fatG ?? '—'}g
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Preview Panel */}
              {selectedCandidate && (
                <div className="rounded-xl border border-[#176B57]/30 bg-[#F3F6F5]/80 p-4 space-y-3 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-[#176B57]">
                      Xem trước tác động sau khi đổi món
                    </span>
                    <span className="text-[11px] text-slate-500">
                      {selectedCandidate.reason}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="bg-white rounded-xl p-3 border border-slate-200/80 space-y-1">
                      <span className="text-[11px] font-semibold text-slate-500 block">
                        Món cũ ({oldItem.foodSnapshot.name})
                      </span>
                      <p className="font-semibold text-slate-800">
                        {oldItem.nutritionSnapshot.energyKcal} kcal · P{' '}
                        {oldItem.nutritionSnapshot.proteinG ?? '—'}g · C{' '}
                        {oldItem.nutritionSnapshot.carbohydrateG ?? '—'}g · L{' '}
                        {oldItem.nutritionSnapshot.fatG ?? '—'}g
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-[#176B57]/40 space-y-1">
                      <span className="text-[11px] font-semibold text-[#176B57] block">
                        Món mới ({selectedCandidate.foodName} ·{' '}
                        {selectedCandidate.suggestedPortion.portionId === 'vdd-serving-1'
                          ? `${Math.round((selectedCandidate.suggestedPortion.weightG / 100) * 10) / 10} suất`
                          : `${selectedCandidate.suggestedPortion.weightG} g`}
                        )
                      </span>
                      <p className="font-semibold text-slate-900">
                        {selectedCandidate.newNutrients.energyKcal} kcal · P{' '}
                        {selectedCandidate.newNutrients.proteinG ?? '—'}g · C{' '}
                        {selectedCandidate.newNutrients.carbohydrateG ?? '—'}g · L{' '}
                        {selectedCandidate.newNutrients.fatG ?? '—'}g
                      </p>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <div className="bg-white rounded-xl p-3 border border-slate-200/80 space-y-1">
                      <span className="text-[11px] text-slate-500 block">
                        Tổng {mealLabel} mới (Mục tiêu: {mealTargetKcal} kcal)
                      </span>
                      <p className="font-semibold text-slate-900">
                        {selectedCandidate.newMealTotals.energyKcal} kcal (
                        {fmtSigned(selectedCandidate.mealDelta.energyKcal, 'kcal')})
                      </p>
                      <p className="text-[11px] text-slate-600">
                        P {selectedCandidate.newMealTotals.proteinG}g (
                        {fmtSigned(selectedCandidate.mealDelta.proteinG, 'g')}) · C{' '}
                        {selectedCandidate.newMealTotals.carbohydrateG}g · L{' '}
                        {selectedCandidate.newMealTotals.fatG}g
                      </p>
                    </div>
                    <div className="bg-white rounded-xl p-3 border border-slate-200/80 space-y-1">
                      <span className="text-[11px] text-slate-500 block">
                        Tổng cả ngày mới (Mục tiêu: {dayTargetKcal} kcal)
                      </span>
                      <p className="font-semibold text-slate-900">
                        {selectedCandidate.newDayTotals.energyKcal} kcal (
                        {fmtSigned(selectedCandidate.dayDelta.energyKcal, 'kcal')})
                      </p>
                      <p className="text-[11px] text-slate-600">
                        P {selectedCandidate.newDayTotals.proteinG}g · C{' '}
                        {selectedCandidate.newDayTotals.carbohydrateG}g · L{' '}
                        {selectedCandidate.newDayTotals.fatG}g
                      </p>
                    </div>
                  </div>

                  {selectedCandidate.micronutrientHighlights.length > 0 && (
                    <div className="bg-white rounded-xl p-3 border border-slate-200/80 space-y-1.5">
                      <span className="text-[11px] font-semibold text-slate-600 block">
                        Vi chất có dữ liệu (Món cũ → Món mới):
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {selectedCandidate.micronutrientHighlights.map((mh) => (
                          <span
                            key={mh.nutrientId}
                            className="px-2 py-1 rounded-lg bg-[#F3F6F5] text-[11px] text-slate-700"
                          >
                            <strong>{mh.shortLabel}:</strong>{' '}
                            {mh.oldAmount !== null
                              ? formatMicronutrientAmount(mh.oldAmount, mh.unit)
                              : 'Chưa có DL'}{' '}
                            →{' '}
                            {mh.newAmount !== null
                              ? formatMicronutrientAmount(mh.newAmount, mh.unit)
                              : 'Chưa có DL'}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={!selectedCandidate || (oldItem.locked && !confirmUnlock)}
            onClick={() => {
              if (!selectedCandidate) return;
              onConfirmSwap(selectedCandidate, confirmUnlock);
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40"
          >
            <Check className="w-3.5 h-3.5" />
            Xác nhận đổi món
          </button>
        </div>
      </div>
    </div>
  );
};
