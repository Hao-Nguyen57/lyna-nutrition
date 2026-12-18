import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import { MacroTargets } from '../../types/nutrition';
import { MacroRatioOverride } from '../../types/user';
import { MacroDonutChart } from '../dashboard/MacroDonutChart';
import { MacroAdjuster } from './MacroAdjuster';

interface MacroAdjustModalProps {
  isOpen: boolean;
  macros: MacroTargets;
  hasOverride: boolean;
  onChangeOverride: (override: MacroRatioOverride | null) => void;
  onClose: () => void;
}

export const MacroAdjustModal: React.FC<MacroAdjustModalProps> = ({
  isOpen,
  macros,
  hasOverride,
  onChangeOverride,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Điều chỉnh tỷ lệ Macro trực tiếp"
    >
      <div
        className="w-full sm:max-w-4xl max-h-[92vh] bg-[#F3F6F5] rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-4 sm:px-5 py-3.5 bg-white border-b border-slate-200 flex items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-bold text-slate-900">
              Điều chỉnh tỷ lệ Macro (P / C / L)
            </h3>
            <p className="text-xs text-slate-500">
              Thay đổi áp dụng trực tiếp cho mục tiêu ngày, nhật ký ăn uống và thực đơn thông minh.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800"
            aria-label="Đóng cửa sổ điều chỉnh Macro"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5">
          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-3">
              <MacroAdjuster
                macros={macros}
                hasOverride={hasOverride}
                onChangeOverride={onChangeOverride}
              />
            </div>
            <div className="lg:col-span-2">
              <MacroDonutChart macros={macros} />
            </div>
          </div>
        </div>

        <div className="px-4 sm:px-5 py-3 bg-white border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold"
          >
            Xong
          </button>
        </div>
      </div>
    </div>
  );
};
