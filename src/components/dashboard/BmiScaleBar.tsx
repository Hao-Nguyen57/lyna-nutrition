import React from 'react';
import { BmiResult } from '../../types/nutrition';

interface BmiScaleBarProps {
  bmi: BmiResult;
  /** Mặc định false (chỉ hiển thị Chuẩn châu Á WHO 2004 cho người ≥ 19 tuổi); ẩn hoàn toàn với trẻ em/vị thành niên < 19 tuổi */
  showInternational?: boolean;
  onToggleShowInternational?: (show: boolean) => void;
  onNavigateProfile?: () => void;
}

function fmtVi1(n: number): string {
  return n.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
}

export const BmiScaleBar: React.FC<BmiScaleBarProps> = ({
  bmi,
  showInternational = false,
  onToggleShowInternational,
  onNavigateProfile,
}) => {
  // 1. Pediatric / Adolescent (< 19 years) — Insufficient month data state
  if (bmi.isPediatric && bmi.pediatric?.status === 'insufficient_data') {
    const ped = bmi.pediatric;
    return (
      <div
        data-testid="bmi-scale-bar"
        data-bmi-mode="pediatric_missing_months"
        className="bg-white rounded-2xl border border-[#E5AD52]/60 p-5 print-break-inside-avoid space-y-3"
      >
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Đánh giá BMI theo tuổi và giới tính (Chưa đủ dữ liệu tháng tuổi)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Phương pháp: {ped.methodLabel} · Không áp dụng ngưỡng BMI người trưởng thành (18,5 / 23 / 27,5).
            </p>
          </div>
          <div className="text-right">
            <span className="text-xl font-bold text-[#176B57]">{fmtVi1(bmi.value)}</span>
            <span className="text-xs text-slate-500 ml-1">kg/m²</span>
          </div>
        </div>

        <div
          data-testid="bmi-pediatric-missing-months-notice"
          className="rounded-xl bg-[#faefdc] border border-[#E5AD52]/60 px-4 py-3 text-xs text-[#7a500d] flex flex-wrap items-center justify-between gap-2"
        >
          <span>{ped.missingDataMessage}</span>
          {onNavigateProfile && (
            <button
              type="button"
              onClick={onNavigateProfile}
              className="px-3 py-1.5 rounded-lg bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold shrink-0 no-print"
            >
              Bổ sung tháng tuổi →
            </button>
          )}
        </div>

        <p className="text-[11px] text-slate-500">
          Nguồn chuẩn áp dụng sau khi đủ tháng tuổi: {ped.sourceCitation}
        </p>
      </div>
    );
  }

  // 2. Pediatric / Adolescent (< 19 years) — Evaluated Z-score scale bar
  if (bmi.isPediatric && bmi.pediatric?.status === 'evaluated' && bmi.pediatric.zScore !== null) {
    const ped = bmi.pediatric;
    const isUnder5 = bmi.evaluationMode === 'pediatric_under5';
    const minZ = -3.5;
    const maxZ = 3.5;
    const clampedZ = Math.max(minZ, Math.min(maxZ, ped.zScore!));
    const markerPct = ((clampedZ - minZ) / (maxZ - minZ)) * 100;
    const markerPillPct = Math.max(14, Math.min(86, markerPct));
    const sexLabel = ped.sex === 'male' ? 'Nam' : 'Nữ';

    // Segment widths over [-3.5, +3.5] (total span = 7.0 SD):
    // Under 5y: [-3.5..-3]=7.14%, [-3..-2]=14.29%, [-2..+1]=42.86%, [+1..+2]=14.29%, [+2..+3]=14.29%, [+3..+3.5]=7.14%
    // 5-19y:    [-3.5..-3]=7.14%, [-3..-2]=14.29%, [-2..+1]=42.86%, [+1..+2]=14.29%, [+2..+3.5]=21.43%
    const segments = isUnder5
      ? [
          { width: '7.14%', color: '#C76C58', title: 'Gầy còm nặng (< −3 SD)' },
          { width: '14.29%', color: '#E5AD52', title: 'Gầy còm (−3 đến < −2 SD)' },
          { width: '42.86%', color: '#54A987', title: 'Bình thường (−2 đến +1 SD)' },
          { width: '14.29%', color: '#DDA649', title: 'Nguy cơ thừa cân (> +1 đến +2 SD)' },
          { width: '14.29%', color: '#E0864B', title: 'Thừa cân (> +2 đến +3 SD)' },
          { width: '7.14%', color: '#C76C58', title: 'Béo phì (> +3 SD)' },
        ]
      : [
          { width: '7.14%', color: '#C76C58', title: 'Gầy còm nặng (< −3 SD)' },
          { width: '14.29%', color: '#E5AD52', title: 'Gầy còm (−3 đến < −2 SD)' },
          { width: '42.86%', color: '#54A987', title: 'Bình thường (−2 đến +1 SD)' },
          { width: '14.29%', color: '#DDA649', title: 'Thừa cân (> +1 đến +2 SD)' },
          { width: '21.43%', color: '#C76C58', title: 'Béo phì (> +2 SD)' },
        ];

    const sdTicks = ped.sdCutoffs
      ? [
          { sd: '−3 SD', val: ped.sdCutoffs.sd3neg, pos: (( -3 - minZ) / 7) * 100 },
          { sd: '−2 SD', val: ped.sdCutoffs.sd2neg, pos: (( -2 - minZ) / 7) * 100 },
          { sd: '−1 SD', val: ped.sdCutoffs.sd1neg, pos: (( -1 - minZ) / 7) * 100 },
          { sd: '0 SD', val: ped.sdCutoffs.median, pos: (( 0 - minZ) / 7) * 100 },
          { sd: '+1 SD', val: ped.sdCutoffs.sd1, pos: (( 1 - minZ) / 7) * 100 },
          { sd: '+2 SD', val: ped.sdCutoffs.sd2, pos: (( 2 - minZ) / 7) * 100 },
          { sd: '+3 SD', val: ped.sdCutoffs.sd3, pos: (( 3 - minZ) / 7) * 100 },
        ]
      : [];

    const badgeColorClass =
      ped.tone === 'normal'
        ? 'bg-[#54A987]/15 text-[#156955]'
        : ped.tone === 'caution'
        ? 'bg-[#faefdc] text-[#8c5d12]'
        : 'bg-[#C76C58]/15 text-[#9a4635]';

    return (
      <div
        data-testid="bmi-scale-bar"
        data-bmi-mode={bmi.evaluationMode}
        className="bg-white rounded-2xl border border-slate-200/80 p-5 print-break-inside-avoid"
      >
        <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Thanh phân loại BMI theo tuổi và giới tính (Z-score / BAZ)
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Phương pháp: <strong className="text-slate-700">{ped.methodLabel}</strong> · Tuổi đối chiếu:{' '}
              <strong className="text-slate-700">{ped.ageMonths} tháng</strong> · Giới tính:{' '}
              <strong className="text-slate-700">{sexLabel}</strong>
            </p>
          </div>

          <div className="flex flex-col items-end gap-1">
            <div className="text-right">
              <span className="text-xl font-bold text-[#176B57]">{fmtVi1(bmi.value)}</span>
              <span className="text-xs text-slate-500 ml-1">kg/m²</span>
            </div>
            <span
              data-testid="bmi-pediatric-category-badge"
              className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeColorClass}`}
            >
              {ped.categoryLabel} · {ped.zScoreDisplay}
            </span>
          </div>
        </div>

        {/* Visual Z-score bar (-3.5 SD -> +3.5 SD) */}
        <div className="relative pt-8 pb-2 overflow-x-clip">
          <div
            data-testid="bmi-pediatric-marker-pill"
            className="absolute top-0 -translate-x-1/2 transition-all duration-300"
            style={{ left: `${markerPillPct}%` }}
          >
            <span className="inline-block px-2 py-0.5 rounded-md bg-[#176B57] text-white text-[11px] font-semibold whitespace-nowrap">
              {fmtVi1(bmi.value)} ({ped.zScoreDisplay})
            </span>
          </div>
          <div
            data-testid="bmi-pediatric-marker"
            className="absolute top-[22px] -translate-x-1/2 transition-all duration-300"
            style={{ left: `${markerPct}%` }}
          >
            <div className="w-0.5 h-3 bg-[#176B57]" />
          </div>

          <div className="h-3.5 w-full rounded-full overflow-hidden flex bg-slate-100">
            {segments.map((seg, idx) => (
              <div
                key={idx}
                className="h-full"
                style={{ width: seg.width, backgroundColor: seg.color }}
                title={seg.title}
              />
            ))}
          </div>

          {/* Exact SD & BMI cutoff ticks for this month and sex */}
          {sdTicks.length > 0 && (
            <div className="grid grid-cols-7 gap-1 text-center mt-2">
              {sdTicks.map((t) => (
                <div key={t.sd} className="leading-tight">
                  <span className="block text-[10px] font-semibold text-slate-600">{t.sd}</span>
                  <span className="block text-[10px] text-slate-400 tabular-nums">
                    {fmtVi1(t.val)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
          <div
            data-testid="bmi-pediatric-classification"
            className="rounded-xl bg-[#F3F6F5] px-3 py-2"
          >
            <span className="text-slate-500">Đánh giá: </span>
            <span className="font-semibold text-slate-800">{ped.categoryDetailLabel}</span>
          </div>
          <div
            data-testid="bmi-pediatric-zband"
            className="rounded-xl bg-[#F3F6F5] px-3 py-2"
          >
            <span className="text-slate-500">Khoảng Z-score: </span>
            <span className="font-semibold text-slate-800">
              {ped.zScoreBandLabel} ({ped.zScoreDisplay})
            </span>
          </div>
        </div>

        <div
          data-testid="bmi-pediatric-source"
          className="text-[11px] text-slate-500 mt-2.5 leading-relaxed space-y-0.5"
        >
          <p>
            <strong>Hướng dẫn đánh giá:</strong> {ped.referenceSource.assessmentGuideline}
          </p>
          <p>
            <strong>Bảng tham chiếu:</strong> {ped.referenceSource.referenceTable}
          </p>
          <p>
            <strong>Tham số tính Z-score:</strong> {ped.referenceSource.calculationDataset}
          </p>
        </div>
      </div>
    );
  }

  // 3. Adult (>= 19 years) — Standard WHO Asian (default) + optional WHO Global scale bar
  const minScale = 14;
  const maxScale = 34;
  const clamped = Math.max(minScale, Math.min(maxScale, bmi.value));
  const markerPct = ((clamped - minScale) / (maxScale - minScale)) * 100;

  return (
    <div
      data-testid="bmi-scale-bar"
      data-bmi-mode="adult"
      className="bg-white rounded-2xl border border-slate-200/80 p-5 print-break-inside-avoid"
    >
      <div className="flex flex-wrap items-start justify-between gap-2 mb-4">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            {showInternational
              ? 'Thanh phân loại BMI (Chuẩn châu Á & Quốc tế)'
              : 'Thanh phân loại BMI (Chuẩn châu Á)'}
          </h3>
          {bmi.healthyWeightRangeAsianKg && bmi.healthyWeightRangeGlobalKg && (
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
          )}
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
