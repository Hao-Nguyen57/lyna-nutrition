import React from 'react';
import { Calendar, CheckCircle2, ChevronLeft, ChevronRight, LockOpen, RotateCcw } from 'lucide-react';
import { formatVietnameseDate, shiftDateString } from '../../lib/diary/dateUtils';

interface DateNavigatorProps {
  selectedDate: string;
  todayStr: string;
  isComplete: boolean;
  isFuture: boolean;
  onSelectDate: (date: string) => void;
  onToggleComplete: () => void;
}

export const DateNavigator: React.FC<DateNavigatorProps> = ({
  selectedDate,
  todayStr,
  isComplete,
  isFuture,
  onSelectDate,
  onToggleComplete,
}) => {
  const isToday = selectedDate === todayStr;

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => onSelectDate(shiftDateString(selectedDate, -1))}
          className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600"
          aria-label="Ngày hôm trước"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>

        <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-[#F3F6F5]">
          <Calendar className="w-4 h-4 text-[#176B57] shrink-0" />
          <input
            type="date"
            value={selectedDate}
            max={todayStr}
            onChange={(e) => {
              if (e.target.value) onSelectDate(e.target.value);
            }}
            className="bg-transparent text-xs sm:text-sm font-semibold text-slate-800 focus:outline-none cursor-pointer"
            aria-label="Chọn ngày nhật ký"
          />
        </div>

        <button
          type="button"
          onClick={() => onSelectDate(shiftDateString(selectedDate, 1))}
          disabled={selectedDate >= todayStr}
          className="p-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-600 disabled:opacity-40 disabled:cursor-not-allowed"
          aria-label="Ngày hôm sau"
        >
          <ChevronRight className="w-4 h-4" />
        </button>

        {!isToday && (
          <button
            type="button"
            onClick={() => onSelectDate(todayStr)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#176B57]/10 text-[#176B57] text-xs font-semibold hover:bg-[#176B57]/15"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Hôm nay
          </button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between sm:justify-end gap-2">
        <span className="text-xs text-slate-500 font-medium">
          {formatVietnameseDate(selectedDate)}
        </span>

        {!isFuture && (
          <button
            type="button"
            onClick={onToggleComplete}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
              isComplete
                ? 'bg-[#176B57] text-white border-[#176B57]'
                : 'bg-white text-slate-700 border-slate-200 hover:border-[#176B57]'
            }`}
          >
            {isComplete ? (
              <>
                <LockOpen className="w-3.5 h-3.5" />
                Đã hoàn thành (Mở lại)
              </>
            ) : (
              <>
                <CheckCircle2 className="w-3.5 h-3.5 text-[#176B57]" />
                Đánh dấu hoàn thành ngày
              </>
            )}
          </button>
        )}
      </div>
    </div>
  );
};
