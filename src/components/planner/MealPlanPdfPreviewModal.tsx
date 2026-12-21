import React from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import { MEAL_TYPE_LABELS } from '../../lib/diary/diaryEngine';
import {
  chunkMealPlanByWeeks,
  formatMissingMacroFooterText,
  formatVietnameseDayLabel,
  getOrderedMealColumns,
  getWeekMissingMacros,
  MEAL_COLUMN_BG,
  printMealPlanPdf,
  resolveMealPdfCell,
} from '../../services/mealPlanPdfExport';
import { MealPlan } from '../../types/mealPlan';
import { UserProfile } from '../../types/user';

interface MealPlanPdfPreviewModalProps {
  mealPlan: MealPlan;
  profile: UserProfile;
  onClose: () => void;
}

export const MealPlanPdfPreviewModal: React.FC<MealPlanPdfPreviewModalProps> = ({
  mealPlan,
  profile,
  onClose,
}) => {
  const columns = getOrderedMealColumns(mealPlan);
  const weeks = chunkMealPlanByWeeks(mealPlan);
  const startFmt = formatVietnameseDayLabel(mealPlan.startDate).dateFormatted;
  const endFmt = formatVietnameseDayLabel(mealPlan.endDate).dateFormatted;

  const handlePrintPdf = () => {
    printMealPlanPdf(mealPlan, profile);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={`Xem trước và xuất PDF thực đơn ${mealPlan.durationDays} ngày`}
    >
      <div className="bg-white rounded-2xl border border-slate-200 w-full max-w-6xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl">
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
              <FileDown className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Xem trước & Xuất PDF Thực đơn {mealPlan.durationDays} ngày
              </h3>
              <p className="text-xs text-slate-500">
                Mẫu bảng ngang A4 ({weeks.length} trang theo tuần) gồm Ngày, Bữa ăn và Thực phẩm + Khẩu phần ({startFmt} – {endFmt}).
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handlePrintPdf}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold transition-colors"
            >
              <Printer className="w-4 h-4" />
              In / Lưu PDF
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
              aria-label="Đóng cửa sổ xuất PDF"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Table Preview (grouped cleanly by week for 7 / 14 / 30 days) */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-[#F3F6F5]/60 space-y-5">
          {weeks.map((week) => {
            const weekStartFmt = formatVietnameseDayLabel(week.startDate).dateFormatted;
            const weekEndFmt = formatVietnameseDayLabel(week.endDate).dateFormatted;
            const weekMissingMacros = getWeekMissingMacros(week.days);
            const missingMacroNote = formatMissingMacroFooterText(weekMissingMacros);
            return (
              <div
                key={week.weekNumber}
                className="bg-white rounded-xl border border-slate-200 p-4 sm:p-6 space-y-4"
              >
                <div className="text-center">
                  <h4 className="text-lg sm:text-xl font-bold text-[#176B57] uppercase tracking-wide">
                    {weeks.length > 1
                      ? `THỰC ĐƠN ${mealPlan.durationDays} NGÀY — TUẦN ${week.weekNumber}/${weeks.length}`
                      : `THỰC ĐƠN ${mealPlan.durationDays} NGÀY`}
                  </h4>
                  <p className="text-xs text-slate-500 mt-1">
                    {profile.name ? `${profile.name} · ` : ''}
                    {weeks.length > 1
                      ? `Tuần ${week.weekNumber} (${weekStartFmt} – ${weekEndFmt}) · `
                      : ''}
                    Thời gian áp dụng: {startFmt} – {endFmt} · LYNA NUTRITION
                  </p>
                </div>

                <div className="overflow-x-auto">
                  <table className="w-full border-collapse text-xs min-w-[680px]">
                    <thead>
                      <tr>
                        <th className="bg-[#176B57] text-white font-bold text-center py-2.5 px-2.5 border border-slate-300 w-24">
                          NGÀY
                        </th>
                        {columns.map((mt) => (
                          <th
                            key={mt}
                            className="bg-[#176B57] text-white font-bold text-center py-2.5 px-2.5 border border-slate-300 uppercase"
                          >
                            {MEAL_TYPE_LABELS[mt]}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {week.days.map((day) => {
                        const { weekday, dateFormatted } = formatVietnameseDayLabel(day.date);
                        return (
                          <tr key={day.date}>
                            <td className="bg-slate-50 text-center align-middle py-2.5 px-2 border border-slate-300">
                              <div className="font-bold text-slate-900">{weekday}</div>
                              <div className="text-[11px] text-slate-500 mt-0.5">{dateFormatted}</div>
                            </td>
                            {columns.map((mt) => {
                              const meal = day.meals.find((m) => m.mealType === mt);
                              const bg = MEAL_COLUMN_BG[mt] ?? '#FFFFFF';
                              const cell = resolveMealPdfCell(meal);
                              if (cell.kind === 'skipped') {
                                return (
                                  <td
                                    key={mt}
                                    className="bg-slate-50 align-top py-2.5 px-3 border border-slate-300 text-slate-400 italic"
                                  >
                                    {cell.label}
                                  </td>
                                );
                              }
                              if (cell.kind === 'empty') {
                                return (
                                  <td
                                    key={mt}
                                    style={{ backgroundColor: bg }}
                                    className="align-top py-2.5 px-3 border border-slate-300 text-slate-400 italic"
                                  >
                                    {cell.label}
                                  </td>
                                );
                              }
                              return (
                                <td
                                  key={mt}
                                  style={{ backgroundColor: bg }}
                                  className="align-top py-2.5 px-3 border border-slate-300 space-y-1 text-slate-800"
                                >
                                  {cell.items.map((it) => (
                                    <div key={it.id} className="leading-snug">
                                      {it.name}{' '}
                                      <strong className="text-slate-900">
                                        {it.servingText ? it.servingText : `${it.weightG}g`}
                                      </strong>
                                      {it.isLynaProduct && (
                                        <span className="ml-1 text-[10px] font-semibold text-[#176B57]">
                                          [SP Lyna]
                                        </span>
                                      )}
                                      {it.hasIncompleteMacros && (
                                        <sup
                                          className="ml-0.5 font-bold text-[#8c5d12]"
                                          title="Thiếu dữ liệu Macro"
                                        >
                                          *
                                        </sup>
                                      )}
                                    </div>
                                  ))}
                                </td>
                              );
                            })}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                <div className="space-y-1 pt-1">
                  {missingMacroNote && (
                    <p
                      data-testid={`pdf-preview-missing-macros-week-${week.weekNumber}`}
                      className="text-[11px] text-[#8c5d12] leading-snug"
                    >
                      <strong>* Lưu ý dữ liệu chưa đầy đủ:</strong> {missingMacroNote}
                    </p>
                  )}
                  <p className="text-[10px] text-slate-400">
                    Khẩu phần tính theo gram thực phẩm theo trạng thái hiển thị trong thực đơn · Xuất từ LYNA NUTRITION (Lyna Pharmtech).
                  </p>
                </div>
              </div>
            );
          })}
        </div>

        {/* Modal Footer */}
        <div className="px-4 sm:px-6 py-3 border-t border-slate-200 bg-white flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
          <span>
            Mẹo: Khi cửa sổ in mở ra, chọn <strong>Lưu dưới dạng PDF (Save as PDF)</strong> · Khổ giấy <strong>A4 ngang</strong> và bật <strong>Đồ họa nền (Background graphics)</strong> để giữ màu từng cột bữa ăn.
          </span>
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-xl border border-slate-200 text-slate-700 font-semibold hover:bg-slate-50"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};
