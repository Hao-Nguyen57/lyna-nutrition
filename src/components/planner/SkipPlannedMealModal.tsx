import React, { useEffect, useState } from 'react';
import { Info, Lock, SkipForward, X } from 'lucide-react';
import { RedistributionMode } from '../../types/diary';
import { PlannedMeal } from '../../types/mealPlan';

interface SkipPlannedMealModalProps {
  meal: PlannedMeal | null;
  currentMode: RedistributionMode;
  onClose: () => void;
  onConfirmSkip: (mode: RedistributionMode) => void;
}

export const SkipPlannedMealModal: React.FC<SkipPlannedMealModalProps> = ({
  meal,
  currentMode,
  onClose,
  onConfirmSkip,
}) => {
  const [mode, setMode] = useState<RedistributionMode>(currentMode);

  useEffect(() => {
    if (meal) setMode(currentMode);
  }, [meal, currentMode]);

  useEffect(() => {
    if (!meal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [meal, onClose]);

  if (!meal) return null;

  const lockedItems = meal.items.filter((it) => it.locked);
  const loggedItems = meal.items.filter((it) => Boolean(it.diaryEntryId));

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Xác nhận bỏ bữa trong thực đơn"
    >
      <div
        className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SkipForward className="w-4 h-4 text-[#176B57]" />
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Bỏ {meal.label} trong thực đơn kế hoạch?
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 text-xs text-slate-600">
          <p>
            Danh sách món của <strong>{meal.label}</strong> vẫn được lưu lại để bạn có thể khôi phục bất kỳ lúc nào. Năng lượng &amp; Macro sẽ được phân bổ lại sang các bữa còn hoạt động theo quy tắc phân bổ an toàn.
          </p>

          <div className="rounded-xl bg-[#F3F6F5] p-3 flex items-start gap-2">
            <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
            <span>
              <strong>Tách biệt kế hoạch &amp; nhật ký:</strong> Bỏ bữa trong thực đơn chỉ thay đổi kế hoạch dự kiến, <strong>không</strong> xóa hay chỉnh sửa các món đã ghi trong Nhật ký ăn uống.
            </span>
          </div>

          {lockedItems.length > 0 && (
            <div className="rounded-xl bg-[#E5AD52]/15 border border-[#E5AD52]/50 p-3 text-[#8c5d12] flex items-start gap-2">
              <Lock className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Bữa này đang có <strong>{lockedItems.length} món đã khóa</strong> (
                {lockedItems.map((i) => i.foodSnapshot.name).join(', ')}). Các món này sẽ tạm không tính vào tổng kế hoạch ngày cho đến khi bạn khôi phục bữa.
              </span>
            </div>
          )}

          {loggedItems.length > 0 && (
            <div className="rounded-xl bg-[#4D86C5]/10 border border-[#4D86C5]/30 p-3 text-[#2d5b8e] flex items-start gap-2">
              <Info className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Bữa này có <strong>{loggedItems.length} món đã ghi vào Nhật ký</strong>. Bản ghi thực tế trong Nhật ký vẫn được bảo toàn nguyên vẹn.
              </span>
            </div>
          )}

          <div className="space-y-1.5 pt-1">
            <span className="font-semibold text-slate-800 block">
              Chọn chế độ phân bổ lại cho các bữa còn hoạt động:
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { id: 'SMART_BALANCE', label: 'Tự động cân bằng' },
                  { id: 'MAIN_MEAL_PRIORITY', label: 'Ưu tiên bữa chính' },
                  { id: 'CUSTOM_DISTRIBUTION', label: 'Phân bổ thủ công' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setMode(opt.id)}
                  className={`px-3 py-2 rounded-xl border text-xs font-semibold transition-colors ${
                    mode === opt.id
                      ? 'bg-[#176B57] text-white border-[#176B57]'
                      : 'bg-white text-slate-700 border-slate-200 hover:border-[#72B5A0]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>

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
            onClick={() => onConfirmSkip(mode)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold"
          >
            <SkipForward className="w-3.5 h-3.5" />
            Xác nhận bỏ bữa
          </button>
        </div>
      </div>
    </div>
  );
};
