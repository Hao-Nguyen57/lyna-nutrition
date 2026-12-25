import React, { useMemo } from 'react';
import { FileDown, Printer, X } from 'lucide-react';
import {
  buildOverviewPdfModel,
  OverviewPdfBuildInput,
  printOverviewPdf,
} from '../../services/overviewPdfExport';
import { formatNumber } from '../../utils/format';

interface OverviewPdfPreviewModalProps extends Omit<OverviewPdfBuildInput, 'exportedAt'> {
  onToggleShowInternationalBmi?: (show: boolean) => void;
  onClose: () => void;
}

export const OverviewPdfPreviewModal: React.FC<OverviewPdfPreviewModalProps> = ({
  profile,
  plan,
  preferences,
  allFoods,
  todayDiary,
  todayMicronutrientSummary,
  trackedMicronutrientIds,
  trackedFattyAcidIds,
  referenceStandard,
  ironBioavailability,
  zincAbsorption,
  showInternationalBmi = false,
  onToggleShowInternationalBmi,
  onClose,
}) => {
  const model = useMemo(
    () =>
      buildOverviewPdfModel({
        profile,
        plan,
        preferences,
        allFoods,
        todayDiary,
        todayMicronutrientSummary,
        trackedMicronutrientIds,
        trackedFattyAcidIds,
        referenceStandard,
        ironBioavailability,
        zincAbsorption,
        showInternationalBmi,
      }),
    [
      profile,
      plan,
      preferences,
      allFoods,
      todayDiary,
      todayMicronutrientSummary,
      trackedMicronutrientIds,
      trackedFattyAcidIds,
      referenceStandard,
      ironBioavailability,
      zincAbsorption,
      showInternationalBmi,
    ]
  );

  const p = model.profileBlock;
  const e = model.energyAndBmiBlock;
  const m = model.macroBlock;
  const micro = model.micronutrientBlock;

  const profileRows: Array<{ label: string; value: string }> = [
    { label: 'Họ tên', value: p.name },
    { label: 'Tuổi & Giới tính', value: `${p.ageText} · ${p.sexText}` },
    { label: 'Chiều cao', value: p.heightText },
    { label: 'Cân nặng hiện tại', value: p.currentWeightText },
    { label: 'Cân nặng mong muốn', value: p.targetWeightText },
  ];
  if (p.bodyFatText) profileRows.push({ label: 'Tỷ lệ mỡ cơ thể', value: p.bodyFatText });
  if (p.waistText) profileRows.push({ label: 'Vòng eo', value: p.waistText });
  profileRows.push({ label: 'Tình trạng sức khỏe', value: p.healthStatusText });
  profileRows.push({ label: 'Mức độ vận động', value: p.activityText });
  profileRows.push({ label: 'Mục tiêu dinh dưỡng', value: p.goalText });

  const hasAllergyOrExclusions = p.allergyLabels.length > 0 || p.excludedFoodNames.length > 0;
  if (hasAllergyOrExclusions) {
    const parts: string[] = [];
    if (p.allergyLabels.length > 0) parts.push(p.allergyLabels.join(', '));
    if (p.excludedFoodNames.length > 0) {
      parts.push(`Loại trừ: ${p.excludedFoodNames.join(', ')}`);
    }
    profileRows.push({ label: 'Dị ứng & Chế độ ăn', value: parts.join(' · ') });
  }

  return (
    <div
      data-testid="overview-pdf-preview-modal"
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-[1px] flex items-center justify-center p-3 sm:p-5 no-print"
      role="dialog"
      aria-modal="true"
      aria-label="Xem trước và xuất PDF Tổng quan Dinh dưỡng"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-2xl border border-slate-200 w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-4 sm:px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
              <FileDown className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Xem trước &amp; Xuất PDF Tổng quan Dinh dưỡng
              </h3>
              <p className="text-xs text-slate-500">
                Khổ A4 dọc gồm Hồ sơ cá nhân, Chỉ số BMI &amp; Năng lượng, Macro mục tiêu và {micro.cards.length} chỉ tiêu Vitamin/Khoáng chất/Axit béo đang lọc.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {onToggleShowInternationalBmi && !e.isPediatricBmi && (
              <label className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 cursor-pointer select-none px-2.5 py-1.5 rounded-xl bg-[#F3F6F5]">
                <input
                  type="checkbox"
                  data-testid="pdf-toggle-international-bmi"
                  checked={showInternationalBmi}
                  onChange={(ev) => onToggleShowInternationalBmi(ev.target.checked)}
                  className="rounded border-slate-300 text-[#176B57] focus:ring-[#176B57]"
                />
                <span>Hiện thêm BMI Quốc tế</span>
              </label>
            )}
            <button
              type="button"
              data-testid="overview-pdf-print-btn"
              onClick={() => printOverviewPdf(model)}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold transition-colors"
            >
              <Printer className="w-4 h-4" />
              In / Lưu PDF
            </button>
            <button
              type="button"
              data-testid="overview-pdf-close-btn"
              onClick={onClose}
              className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
              aria-label="Đóng cửa sổ xuất PDF"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Printable Document Preview */}
        <div className="flex-1 overflow-auto p-4 sm:p-6 bg-[#F3F6F5]/70">
          <div className="max-w-[820px] mx-auto bg-white rounded-xl border border-slate-200 shadow-sm p-5 sm:p-7 space-y-6">
            {/* Document Header with Lyna Pharmtech Logo */}
            <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b-2 border-[#176B57]">
              <div className="flex items-center gap-3.5">
                <img
                  src={model.header.logoPath}
                  alt="Lyna Pharmtech"
                  data-testid="overview-pdf-logo"
                  className="w-16 h-12 object-contain shrink-0"
                />
                <div>
                  <h4 className="text-base sm:text-lg font-extrabold text-[#176B57] tracking-tight">
                    {model.header.title}
                  </h4>
                  <p className="text-xs font-semibold text-slate-500 mt-0.5">
                    {model.header.subtitle}
                  </p>
                </div>
              </div>
              <div className="text-right text-xs text-slate-500 space-y-0.5">
                <p>
                  Ngày xuất: <strong className="text-slate-800">{model.header.exportedAtLabel}</strong>
                </p>
                {model.header.diaryDateLabel && (
                  <p>
                    Nhật ký đối chiếu:{' '}
                    <strong className="text-slate-800">{model.header.diaryDateLabel}</strong>
                  </p>
                )}
              </div>
            </div>

            {/* Block 1: Profile */}
            <section className="space-y-2.5" data-testid="overview-pdf-block-profile">
              <h5 className="text-xs font-bold uppercase tracking-wider text-[#176B57] pl-2.5 border-l-[3px] border-[#176B57]">
                1. Thông tin hồ sơ cá nhân
              </h5>
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 rounded-xl bg-slate-50 border border-slate-200/80 p-3.5">
                {profileRows.map((row) => (
                  <div key={row.label} className="space-y-0.5">
                    <span className="text-[10px] font-semibold uppercase text-slate-500 block">
                      {row.label}
                    </span>
                    <span className="text-xs font-bold text-slate-900 block">{row.value}</span>
                  </div>
                ))}
              </div>
            </section>

            {/* Block 2: BMI & Energy Targets + BMI Bar */}
            <section className="space-y-3" data-testid="overview-pdf-block-bmi-energy">
              <h5 className="text-xs font-bold uppercase tracking-wider text-[#176B57] pl-2.5 border-l-[3px] border-[#176B57]">
                2. Chỉ số BMI &amp; Năng lượng mục tiêu
              </h5>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-xl border border-slate-200/80 p-3 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    {e.bmiCard.title}
                  </p>
                  <p className="text-lg font-extrabold text-slate-900">
                    {e.bmiCard.value}{' '}
                    <span className="text-xs font-medium text-slate-500">{e.bmiCard.unit}</span>
                  </p>
                  <p className="text-[11px] text-slate-600">
                    {e.isPediatricBmi ? (
                      e.bmiCard.pediatricSubtitle ?? e.bmiCard.asianLabel
                    ) : (
                      <>
                        Chuẩn châu Á: {e.bmiCard.asianLabel}
                        {e.showInternationalBmi && (
                          <>
                            <br />
                            Quốc tế: {e.bmiCard.globalLabel}
                          </>
                        )}
                      </>
                    )}
                  </p>
                  <span
                    className={`inline-block text-[10px] font-bold px-2 py-0.5 rounded-full ${
                      e.bmiCard.isNormalAsian
                        ? 'bg-[#176B57]/10 text-[#176B57]'
                        : 'bg-[#faefdc] text-[#8c5d12]'
                    }`}
                  >
                    {e.bmiCard.badgeText}
                  </span>
                </div>

                <div className="rounded-xl border border-slate-200/80 p-3 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    {e.restingEnergyCard.title}
                  </p>
                  <p
                    className={
                      e.restingEnergyCard.unit
                        ? 'text-lg font-extrabold text-slate-900'
                        : 'text-xs font-extrabold text-slate-900 leading-snug'
                    }
                  >
                    {e.restingEnergyCard.value}
                    {e.restingEnergyCard.unit && (
                      <span className="text-xs font-medium text-slate-500 ml-1">
                        {e.restingEnergyCard.unit}
                      </span>
                    )}
                  </p>
                  <p className="text-[11px] text-slate-600">{e.restingEnergyCard.subtitle}</p>
                </div>

                <div className="rounded-xl border border-slate-200/80 p-3 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    {e.dailyExpenditureCard.title}
                  </p>
                  <p className="text-lg font-extrabold text-slate-900">
                    {e.dailyExpenditureCard.value}{' '}
                    <span className="text-xs font-medium text-slate-500">
                      {e.dailyExpenditureCard.unit}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-600">{e.dailyExpenditureCard.subtitle}</p>
                </div>

                <div className="rounded-xl border border-[#176B57]/25 bg-[#F3F8F6]/60 p-3 space-y-1.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">
                    {e.targetEnergyCard.title}
                  </p>
                  <p className="text-lg font-extrabold text-[#176B57]">
                    {e.targetEnergyCard.value}{' '}
                    <span className="text-xs font-medium text-slate-500">
                      {e.targetEnergyCard.unit}
                    </span>
                  </p>
                  <p className="text-[11px] text-slate-600">{e.targetEnergyCard.subtitle}</p>
                  <span className="inline-block text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57]">
                    {e.targetEnergyCard.badgeText}
                  </span>
                </div>
              </div>

              {/* BMI Scale Bar */}
              {e.bmiBar.isPediatric ? (
                e.bmiBar.pediatricStatus === 'evaluated' ? (
                  <div className="rounded-xl border border-slate-200/80 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{e.bmiBar.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">{e.bmiBar.pediatricMetaLine}</p>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-extrabold text-[#176B57]">{e.bmiBar.value}</span>
                        <span className="text-xs text-slate-500 ml-1">kg/m²</span>
                      </div>
                    </div>

                    <div className="relative pt-7 pb-1">
                      <div
                        className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
                        style={{ left: `${e.bmiBar.markerPct}%` }}
                      >
                        <span className="px-2 py-0.5 rounded bg-[#176B57] text-white text-[10px] font-bold whitespace-nowrap">
                          {e.bmiBar.markerLabel ?? e.bmiBar.value}
                        </span>
                        <div className="w-0.5 h-2.5 bg-[#176B57]" />
                      </div>
                      <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100">
                        {e.bmiBar.isUnder5 ? (
                          <>
                            <div className="h-full bg-[#C76C58]" style={{ width: '7.14%' }} />
                            <div className="h-full bg-[#E5AD52]" style={{ width: '14.29%' }} />
                            <div className="h-full bg-[#54A987]" style={{ width: '42.86%' }} />
                            <div className="h-full bg-[#DDA649]" style={{ width: '14.29%' }} />
                            <div className="h-full bg-[#E0864B]" style={{ width: '14.29%' }} />
                            <div className="h-full bg-[#C76C58]" style={{ width: '7.14%' }} />
                          </>
                        ) : (
                          <>
                            <div className="h-full bg-[#C76C58]" style={{ width: '7.14%' }} />
                            <div className="h-full bg-[#E5AD52]" style={{ width: '14.29%' }} />
                            <div className="h-full bg-[#54A987]" style={{ width: '42.86%' }} />
                            <div className="h-full bg-[#DDA649]" style={{ width: '14.29%' }} />
                            <div className="h-full bg-[#C76C58]" style={{ width: '21.43%' }} />
                          </>
                        )}
                      </div>
                      {e.bmiBar.pediatricSdTicks && (
                        <div className="grid grid-cols-7 gap-1 text-center text-[10px] mt-1.5">
                          {e.bmiBar.pediatricSdTicks.map((t) => (
                            <div key={t.sd} className="leading-tight">
                              <span className="block font-semibold text-slate-600">{t.sd}</span>
                              <span className="block text-slate-400">{t.val}</span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-[#F3F6F5] px-3 py-1.5">
                        <span className="text-slate-500">Đánh giá: </span>
                        <strong className="text-slate-800">{e.bmiBar.pediatricClassification}</strong>
                      </div>
                      <div className="rounded-lg bg-[#F3F6F5] px-3 py-1.5">
                        <span className="text-slate-500">Khoảng Z-score: </span>
                        <strong className="text-slate-800">{e.bmiBar.pediatricZBand}</strong>
                      </div>
                    </div>
                    {e.bmiBar.pediatricReferenceSource ? (
                      <div className="text-[11px] text-slate-500 leading-relaxed space-y-0.5">
                        <p>
                          <strong>Hướng dẫn đánh giá:</strong>{' '}
                          {e.bmiBar.pediatricReferenceSource.assessmentGuideline}
                        </p>
                        <p>
                          <strong>Bảng tham chiếu:</strong>{' '}
                          {e.bmiBar.pediatricReferenceSource.referenceTable}
                        </p>
                        <p>
                          <strong>Tham số tính Z-score:</strong>{' '}
                          {e.bmiBar.pediatricReferenceSource.calculationDataset}
                        </p>
                      </div>
                    ) : e.bmiBar.pediatricSource ? (
                      <p className="text-[11px] text-slate-500">
                        <strong>Nguồn:</strong> {e.bmiBar.pediatricSource}
                      </p>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-xl border border-[#E5AD52]/60 p-4 space-y-2">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-slate-900">{e.bmiBar.title}</p>
                        <p className="text-xs text-slate-500 mt-0.5">
                          Không áp dụng ngưỡng BMI người trưởng thành (18,5 / 23 / 27,5).
                        </p>
                      </div>
                      <div className="text-right">
                        <span className="text-lg font-extrabold text-[#176B57]">{e.bmiBar.value}</span>
                        <span className="text-xs text-slate-500 ml-1">kg/m²</span>
                      </div>
                    </div>
                    <div className="rounded-lg bg-[#faefdc] border border-[#E5AD52]/60 px-3 py-2 text-xs text-[#7a500d]">
                      {e.bmiBar.pediatricMissingMessage}
                    </div>
                    {e.bmiBar.pediatricSource && (
                      <p className="text-[11px] text-slate-500">
                        <strong>Nguồn chuẩn dự kiến:</strong> {e.bmiBar.pediatricSource}
                      </p>
                    )}
                  </div>
                )
              ) : (
                <div className="rounded-xl border border-slate-200/80 p-4 space-y-2.5">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{e.bmiBar.title}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Khoảng cân nặng tham chiếu (BMI 18.5–22.9 châu Á):{' '}
                        <strong className="text-slate-700">{e.bmiBar.asianRangeText}</strong>
                        {e.showInternationalBmi && (
                          <>
                            {' '}
                            | Quốc tế (18.5–24.9):{' '}
                            <strong className="text-slate-700">{e.bmiBar.globalRangeText}</strong>
                          </>
                        )}
                      </p>
                    </div>
                    <div className="text-right">
                      <span className="text-lg font-extrabold text-[#176B57]">{e.bmiBar.value}</span>
                      <span className="text-xs text-slate-500 ml-1">kg/m²</span>
                    </div>
                  </div>

                  <div className="relative pt-7 pb-1">
                    <div
                      className="absolute top-0 -translate-x-1/2 flex flex-col items-center"
                      style={{ left: `${e.bmiBar.markerPct}%` }}
                    >
                      <span className="px-2 py-0.5 rounded bg-[#176B57] text-white text-[10px] font-bold whitespace-nowrap">
                        {e.bmiBar.value}
                      </span>
                      <div className="w-0.5 h-2.5 bg-[#176B57]" />
                    </div>
                    <div className="h-3 w-full rounded-full overflow-hidden flex bg-slate-100">
                      <div className="h-full bg-[#4D86C5]" style={{ width: '22.5%' }} />
                      <div className="h-full bg-[#54A987]" style={{ width: '22.5%' }} />
                      <div className="h-full bg-[#DDA649]" style={{ width: '22.5%' }} />
                      <div className="h-full bg-[#C76C58]" style={{ width: '32.5%' }} />
                    </div>
                    <div className="flex justify-between text-[10px] text-slate-500 mt-1.5">
                      <span>14</span>
                      <span>18.5</span>
                      <span>23.0</span>
                      <span>27.5</span>
                      <span>34+</span>
                    </div>
                  </div>

                  <div
                    className={`grid grid-cols-1 ${e.showInternationalBmi ? 'sm:grid-cols-2' : ''} gap-2 text-xs`}
                  >
                    <div className="rounded-lg bg-[#F3F6F5] px-3 py-1.5">
                      <span className="text-slate-500">Ngưỡng châu Á (WHO 2004): </span>
                      <strong className="text-slate-800">{e.bmiBar.asianLabel}</strong>
                    </div>
                    {e.showInternationalBmi && (
                      <div className="rounded-lg bg-[#F3F6F5] px-3 py-1.5">
                        <span className="text-slate-500">Ngưỡng quốc tế (WHO): </span>
                        <strong className="text-slate-800">{e.bmiBar.globalLabel}</strong>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </section>

            {/* Block 3: Macro Targets Only */}
            <section className="space-y-2.5" data-testid="overview-pdf-block-macros">
              <h5 className="text-xs font-bold uppercase tracking-wider text-[#176B57] pl-2.5 border-l-[3px] border-[#176B57]">
                3. Lượng Đạm – Đường – Béo mục tiêu ({formatNumber(m.totalTargetKcal)} kcal/ngày)
              </h5>
              <div className="h-2.5 w-full rounded-full overflow-hidden flex bg-slate-100">
                {m.items.map((item) => (
                  <div
                    key={item.id}
                    style={{ width: `${item.percent}%`, backgroundColor: item.color }}
                  />
                ))}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {m.items.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-xl border p-3.5 space-y-1"
                    style={{
                      backgroundColor: item.softBg,
                      borderColor: `${item.color}33`,
                    }}
                  >
                    <p
                      className="text-[11px] font-bold uppercase tracking-wide"
                      style={{ color: item.color }}
                    >
                      {item.label}
                    </p>
                    <p className="text-xl font-extrabold text-slate-900">
                      {item.grams}{' '}
                      <span className="text-xs font-semibold text-slate-600">g/ngày</span>
                    </p>
                    <p className="text-xs font-semibold text-slate-700">
                      {formatNumber(item.kcal)} kcal/ngày · {item.percent}%
                    </p>
                    <p className="text-[11px] text-slate-500">{item.note}</p>
                  </div>
                ))}
              </div>
            </section>

            {/* Block 4: Filtered Vitamins, Minerals & Essential Fatty Acids (Hình 1 clean card layout, no per-meal strip) */}
            <section className="space-y-2.5" data-testid="overview-pdf-block-micronutrients">
              <h5 className="text-xs font-bold uppercase tracking-wider text-[#176B57] pl-2.5 border-l-[3px] border-[#176B57]">
                4. Vitamin, Khoáng chất &amp; Axit béo theo bộ lọc ({micro.cards.length} chỉ tiêu)
              </h5>
              <p className="text-xs text-slate-500" data-testid="overview-pdf-micro-meta-note">
                Chuẩn đối chiếu:{' '}
                <strong className="text-slate-700">{micro.referenceStandardLabel}</strong>
                {!micro.eligibleForReferences && micro.ineligibleReason
                  ? ` · ${micro.ineligibleReason}`
                  : !micro.hasDiaryEntriesToday
                  ? ' · Ngày hôm nay chưa có ghi chép món ăn (không quy đổi ngày trống thành 0).'
                  : ''}
              </p>

              {micro.cards.length === 0 ? (
                <div className="rounded-xl border border-dashed border-slate-300 p-4 text-center text-xs text-slate-500">
                  Chưa chọn Vitamin, Khoáng chất hoặc Axit béo nào trong bộ lọc hiện tại.
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {micro.cards.map((card) => (
                    <div
                      key={card.id}
                      data-testid={`pdf-nutrient-card-${card.id}`}
                      className="rounded-xl border border-slate-200/80 bg-white p-3.5 space-y-2"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-sm font-bold text-slate-900">{card.name}</span>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F3F6F5] text-slate-600">
                              {card.unit}
                            </span>
                            {card.hasUserEnteredData && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#4D86C5]/15 text-[#376ba6]">
                                Người dùng nhập
                              </span>
                            )}
                            {card.hasEstimatedData && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#faefdc] text-[#8c5d12]">
                                Có ước tính
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">{card.subtitleLine}</p>
                          {card.coverageText && (
                            <span
                              data-testid={`pdf-nutrient-coverage-${card.id}`}
                              className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                card.coverageState === 'full'
                                  ? 'bg-[#EDF7F2] text-[#156955]'
                                  : card.coverageState === 'partial'
                                  ? 'bg-[#faefdc] text-[#8c5d12]'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {card.coverageText}
                            </span>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <strong
                            className="inline-block text-sm font-bold rounded-lg px-2 py-0.5"
                            style={{
                              backgroundColor: card.visualStyle.valueBg,
                              color: card.visualStyle.valueText,
                            }}
                          >
                            {card.valueDisplay}
                          </strong>
                          {card.percentDisplay && (
                            <span
                              className="text-[11px] font-semibold block mt-0.5"
                              style={{ color: card.visualStyle.percentText }}
                            >
                              {card.percentDisplay}
                            </span>
                          )}
                        </div>
                      </div>

                      <div
                        className="h-2 rounded-full overflow-hidden"
                        style={{
                          backgroundColor:
                            card.barFillPct !== null ? card.visualStyle.barTrackBg : '#f1f5f9',
                        }}
                      >
                        {card.barFillPct !== null && (
                          <div
                            className="h-full rounded-full"
                            style={{
                              width: `${card.barFillPct}%`,
                              background: card.visualStyle.barFillBackground,
                            }}
                          />
                        )}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[10.5px] text-slate-500">
                        <span>{card.bottomLeftText}</span>
                        <span className="text-right">{card.sourceText}</span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Footer */}
            <div className="pt-3 border-t border-slate-200 text-center text-[11px] text-slate-400">
              LYNA NUTRITION · Lyna Pharmtech — Báo cáo chỉ mang tính tham khảo dinh dưỡng cá nhân, không thay thế chẩn đoán hay chỉ định y khoa.
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
