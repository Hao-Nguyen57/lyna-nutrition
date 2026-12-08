import React, { useMemo, useState } from 'react';
import { AlertCircle, ArrowRight, Scale, Sliders, Sparkles, X } from 'lucide-react';
import { MEAL_TYPE_LABELS } from '../../lib/diary/diaryEngine';
import { sumNutrients } from '../../lib/diary/portionMath';
import { Meal, MealRedistribution, MealTypeId, RedistributionMode } from '../../types/diary';

interface SkipMealModalProps {
  meal: Meal | null;
  onClose: () => void;
  onPreview: (mealType: MealTypeId, mode: RedistributionMode) => MealRedistribution;
  onConfirmSkip: (
    mealType: MealTypeId,
    mode: RedistributionMode,
    skipReason?: string
  ) => void;
}

const MODE_OPTIONS: Array<{
  id: RedistributionMode;
  label: string;
  desc: string;
  icon: React.FC<{ className?: string }>;
}> = [
  {
    id: 'SMART_BALANCE',
    label: 'Tự động cân bằng',
    desc: 'Phân bổ lại theo tỷ trọng các bữa còn lại và giới hạn khẩu phần hợp lý (Mặc định).',
    icon: Sparkles,
  },
  {
    id: 'MAIN_MEAL_PRIORITY',
    label: 'Ưu tiên bữa chính',
    desc: 'Ưu tiên bổ sung vào bữa trưa và bữa tối; bữa phụ giữ khẩu phần gọn nhẹ.',
    icon: Scale,
  },
  {
    id: 'CUSTOM_DISTRIBUTION',
    label: 'Phân bổ thủ công',
    desc: 'Tự kéo thanh tỷ lệ phần trăm giữa các bữa còn lại (tổng bằng 100%).',
    icon: Sliders,
  },
];

export const SkipMealModal: React.FC<SkipMealModalProps> = ({
  meal,
  onClose,
  onPreview,
  onConfirmSkip,
}) => {
  const [selectedMode, setSelectedMode] = useState<RedistributionMode>('SMART_BALANCE');
  const [skipReason, setSkipReason] = useState('');

  const preview = useMemo(() => {
    if (!meal) return null;
    return onPreview(meal.mealType, selectedMode);
  }, [meal, selectedMode, onPreview]);

  if (!meal || !preview) return null;

  const existingConsumed = sumNutrients(meal.items.map((it) => it.nutrientsSnapshot)).totals;
  const hasLoggedItems = meal.items.length > 0;

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-xl rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Xác nhận bỏ {meal.label}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Xem trước phương án điều chỉnh trước khi áp dụng
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          <p className="text-xs sm:text-sm text-slate-700 leading-relaxed bg-[#F3F6F5] rounded-xl p-3.5">
            Bữa ăn này sẽ được bỏ qua. LYNA NUTRITION sẽ tính toán lại nhu cầu dinh dưỡng và đề xuất phương án phân bổ phù hợp cho các bữa ăn còn lại.
          </p>

          {hasLoggedItems && (
            <div className="rounded-xl border border-[#E5AD52]/50 bg-[#E5AD52]/10 p-3.5 flex items-start gap-2.5 text-xs text-[#8c5d12]">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold">
                  Bữa này đang có {meal.items.length} món đã ghi nhận ({existingConsumed.energyKcal} kcal)
                </p>
                <p className="mt-0.5 leading-relaxed">
                  Vui lòng kiểm tra trước khi xác nhận. Dữ liệu món bạn đã ăn sẽ không bị xóa và vẫn được tính vào tổng thực tế đã tiêu thụ trong ngày.
                </p>
              </div>
            </div>
          )}

          {/* Mode Selection */}
          <div className="space-y-2">
            <label className="block text-xs font-semibold text-slate-700">
              Chọn chế độ phân bổ lại
            </label>
            <div className="grid grid-cols-1 gap-2">
              {MODE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const active = selectedMode === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedMode(opt.id)}
                    className={`text-left rounded-xl border p-3 flex items-start gap-3 transition-colors ${
                      active
                        ? 'border-[#176B57] bg-[#176B57]/5 ring-1 ring-[#176B57]'
                        : 'border-slate-200 hover:border-[#72B5A0]'
                    }`}
                  >
                    <div
                      className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        active ? 'bg-[#176B57] text-white' : 'bg-[#F3F6F5] text-slate-600'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                    </div>
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-slate-900">
                        {opt.label}
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">{opt.desc}</p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Preview Before vs After */}
          <div className="rounded-xl border border-slate-200/80 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800">
                Xem trước phân bổ ({preview.eligibleMealIds.length} bữa còn lại)
              </span>
              <span className="text-slate-500">
                Còn lại: <strong>{preview.remainingNutrients.energyKcal} kcal</strong>
              </span>
            </div>

            {preview.isDayEndedNoMealsLeft ? (
              <p className="text-xs text-slate-600 bg-[#F3F6F5] rounded-lg p-2.5">
                Không còn bữa ăn nào trong ngày. Hệ thống sẽ hiển thị tổng kết ngày thay vì dồn calo sang ngày tiếp theo.
              </p>
            ) : (
              <div className="space-y-1.5">
                {preview.eligibleMealIds.map((mt) => {
                  const mealType = mt as MealTypeId;
                  const orig = preview.originalDistribution[mealType];
                  const adj = preview.adjustedDistribution[mealType];
                  return (
                    <div
                      key={mealType}
                      className="flex items-center justify-between text-xs bg-[#F3F6F5] rounded-lg px-3 py-2"
                    >
                      <span className="font-medium text-slate-800">
                        {MEAL_TYPE_LABELS[mealType]}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="text-slate-500">{orig?.targetEnergyKcal ?? 0} kcal</span>
                        <ArrowRight className="w-3 h-3 text-slate-400" />
                        <span className="font-bold text-[#176B57]">
                          {adj?.targetEnergyKcal ?? 0} kcal
                        </span>
                        <span className="text-[11px] text-slate-500">
                          (P {adj?.proteinTargetG ?? 0}g)
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            {preview.unallocatedNutrients.energyKcal > 0 && (
              <p className="text-[11px] text-slate-600 bg-slate-100 rounded-lg px-2.5 py-2">
                Chưa thể phân bổ hết: <strong>{preview.unallocatedNutrients.energyKcal} kcal</strong> (P{' '}
                {preview.unallocatedNutrients.proteinG}g · C{' '}
                {preview.unallocatedNutrients.carbohydrateG}g · L{' '}
                {preview.unallocatedNutrients.fatG}g) để tránh khẩu phần quá lớn trong một bữa.
              </p>
            )}
          </div>

          {/* Optional skip reason */}
          <div>
            <label className="block text-xs font-medium text-slate-600 mb-1">
              Lý do bỏ bữa (không bắt buộc)
            </label>
            <input
              type="text"
              value={skipReason}
              onChange={(e) => setSkipReason(e.target.value)}
              placeholder="Ví dụ: Dậy muộn, bận họp, không thấy đói..."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#176B57]"
            />
          </div>
        </div>

        {/* Footer actions */}
        <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-white">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={() => {
              onConfirmSkip(meal.mealType, selectedMode, skipReason);
              setSkipReason('');
              onClose();
            }}
            className="px-4 py-2 rounded-xl bg-[#176B57] text-white text-xs font-semibold hover:bg-[#135948]"
          >
            Xác nhận bỏ bữa & Phân bổ lại
          </button>
        </div>
      </div>
    </div>
  );
};
