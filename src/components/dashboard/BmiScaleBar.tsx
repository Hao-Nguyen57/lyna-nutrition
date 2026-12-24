import React from 'react';
import { BmiResult } from '../../types/nutrition';

interface BmiScaleBarProps {
  bmi: BmiResult;
  /** Mặc định false (chỉ hiển thị Chuẩn châu Á WHO 2004); bật true để hiển thị thêm Chuẩn quốc tế WHO */
  showInternational?: boolean;
  onToggleShowInternational?: (show: boolean) => void;
}

export const BmiScaleBar: React.FC<BmiScaleBarProps> = ({
  bmi,
  showInternational = false,
  onToggleShowInternational,
}) => {
  // Clamp position between 14 and 34 for visual scale
  const minScale = 14;
  const maxScale = 34;
  const clamped = Math.max(minScale, Math.min(maxScale, bmi.value));
  const markerPct = ((clamped - minScale) / (maxScale - minScale)) * 100;

  return (
    <div
      data-testid="bmi-scale-bar"
      className="bg-white rounded-2xl border border-slate-200/80 p-5 print-break-inside-avoid"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {showInternational
              ? 'Thanh phân loại BMI (Chuẩn châu Á & Quốc tế)'
              : 'Thanh phân loại BMI (Chuẩn châu Á)'}
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Khoảng cân nặng tham chiếu (BMI 18.5–22.9 châu Á):{' '}
            <strong className="text-slate-700">
              {bmi.healthyWeightRangeAsianKg.min}–{bmi.healthyWeightRangeAsianKg.max} kg
            </strong>
            {showInternational && (
              <>
                {' '}
                | Quốc tế (18.5–24.9):{' '}
                <strong className="text-slate-700">
                  {bmi.healthyWeightRangeGlobalKg.min}–{bmi.healthyWeightRangeGlobalKg.max} kg
                </strong>
              </>
            )}
          </p>
        </div>

        <div className="flex flex-col items-end gap-1.5">
          <div className="text-right">
            <span className="text-xl font-bold text-[#176B57]">{bmi.value}</span>
            <span className="text-xs text-slate-500 ml-1">kg/m²</span>
          </div>
          {onToggleShowInternational && (
            <label className="inline-flex items-center gap-1.5 text-[11px] font-medium text-slate-600 cursor-pointer select-none no-print">
              <input
                type="checkbox"
                data-testid="toggle-international-bmi"
                checked={showInternational}
                onChange={(e) => onToggleShowInternational(e.target.checked)}
                className="rounded border-slate-300 text-[#176B57] focus:ring-[#176B57]"
              />
              <span>Hiển thị thêm chuẩn Quốc tế (WHO)</span>
            </label>
          )}
        </div>
      </div>

      {/* Visual scale bar (14 -> 34) */}
      <div className="relative pt-7 pb-2">
        {/* Marker */}
        <div
          className="absolute top-0 -translate-x-1/2 flex flex-col items-center transition-all duration-300"
          style={{ left: `${markerPct}%` }}
        >
          <span className="px-2 py-0.5 rounded-md bg-[#176B57] text-white text-[11px] font-semibold whitespace-nowrap">
            {bmi.value}
          </span>
          <div className="w-0.5 h-3 bg-[#176B57]" />
        </div>

        {/* Segments proportional to 14-18.5 (22.5%), 18.5-23 (22.5%), 23-27.5 (22.5%), 27.5-34 (32.5%) */}
        <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100">
          <div className="h-full bg-[#4D86C5]" style={{ width: '22.5%' }} title="Thiếu cân (<18.5)" />
          <div className="h-full bg-[#54A987]" style={{ width: '22.5%' }} title="Bình thường (18.5–22.9)" />
          <div className="h-full bg-[#DDA649]" style={{ width: '22.5%' }} title="Tăng nguy cơ châu Á (23.0–27.4)" />
          <div className="h-full bg-[#C76C58]" style={{ width: '32.5%' }} title="Nguy cơ cao (>=27.5)" />
        </div>

        <div className="flex justify-between text-[11px] text-slate-500 mt-2">
          <span>14</span>
          <span>18.5</span>
          <span>23.0</span>
          <span>27.5</span>
          <span>34+</span>
        </div>
      </div>

      <div
        className={`mt-3 grid grid-cols-1 ${showInternational ? 'sm:grid-cols-2' : ''} gap-2 text-xs`}
      >
        <div
          data-testid="bmi-asian-classification"
          className="rounded-xl bg-[#F3F6F5] px-3 py-2"
        >
          <span className="text-slate-500">Ngưỡng châu Á (WHO 2004): </span>
          <span className="font-semibold text-slate-800">{bmi.asianLabel}</span>
        </div>
        {showInternational && (
          <div
            data-testid="bmi-international-classification"
            className="rounded-xl bg-[#F3F6F5] px-3 py-2"
          >
            <span className="text-slate-500">Ngưỡng quốc tế (WHO): </span>
            <span className="font-semibold text-slate-800">{bmi.globalLabel}</span>
          </div>
        )}
      </div>
    </div>
  );
};
