import React from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Flame,
  Info,
  Scale,
  Sparkles,
  Utensils,
  X,
} from 'lucide-react';
import {
  ExplorerNutrientRow,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
  FoodNutritionDetail,
} from '../../lib/explorer/foodNutritionExplorer';

interface FoodNutritionDetailPanelProps {
  detail: FoodNutritionDetail | null;
  /** Shown on mobile slide-over view to return cleanly to the food list */
  onCloseMobile?: () => void;
}

const MACRO_ACCENTS: Record<string, { text: string; bg: string; border: string }> = {
  proteinG: {
    text: 'text-[#376ba6]',
    bg: 'bg-[#4D86C5]/10',
    border: 'border-[#4D86C5]/25',
  },
  carbohydrateG: {
    text: 'text-[#176B57]',
    bg: 'bg-[#54A987]/10',
    border: 'border-[#54A987]/25',
  },
  fatG: {
    text: 'text-[#8c5d12]',
    bg: 'bg-[#DDA649]/15',
    border: 'border-[#DDA649]/30',
  },
  fiberG: {
    text: 'text-slate-700',
    bg: 'bg-[#F3F6F5]',
    border: 'border-slate-200/80',
  },
};

export const FoodNutritionDetailPanel: React.FC<FoodNutritionDetailPanelProps> = ({
  detail,
  onCloseMobile,
}) => {
  if (!detail) {
    return (
      <div
        data-testid="explorer-detail-empty"
        className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 sm:p-10 text-center flex flex-col items-center justify-center min-h-[340px]"
      >
        <div className="w-12 h-12 rounded-2xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center mb-3">
          <Utensils className="w-5 h-5" />
        </div>
        <h3 className="text-sm sm:text-base font-bold text-slate-900">
          Chọn một thực phẩm hoặc món ăn để xem chi tiết
        </h3>
        <p className="text-xs text-slate-500 mt-1.5 max-w-sm leading-relaxed">
          Bấm vào bất kỳ thực phẩm nào ở danh sách bên trái để xem đầy đủ năng lượng, nhóm chất dinh dưỡng chính, vitamin, khoáng chất và nguồn dữ liệu.
        </p>
      </div>
    );
  }

  const {
    food,
    categoryLabel,
    preparationStateLabel,
    basisFullLabel,
    basisFootnote,
    energy,
    primaryMacros,
    optionalGroups,
    hasAnyDetailedNutrients,
    missingCoreNutrients,
    hasMissingCoreNutrients,
    estimatedMicronutrientCount,
    hasEstimatedMicronutrients,
    foodSourceCitation,
    micronutrientSourceCitations,
    profileNote,
    limitNote,
    verificationBadge,
    referencePortions,
    lynaProduct,
  } = detail;

  const renderMacroValue = (row: ExplorerNutrientRow) => {
    if (row.value === null) return '—';
    return `${row.formattedValue} ${row.unit}`;
  };

  return (
    <div
      data-testid="explorer-detail-panel"
      data-food-id={food.id}
      className={`bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col ${
        onCloseMobile ? 'h-full min-h-0' : ''
      }`}
    >
      {/* Mobile always-on-top fixed navigation header (stays pinned above scrollable body) */}
      {onCloseMobile && (
        <div
          data-testid="explorer-mobile-sticky-header"
          className="lg:hidden shrink-0 z-20 bg-white border-b border-slate-200 px-4 py-3 flex items-center justify-between gap-2 shadow-[0_1px_4px_rgba(15,23,42,0.06)]"
        >
          <button
            type="button"
            data-testid="explorer-mobile-back-btn"
            onClick={onCloseMobile}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-slate-200/70 text-xs font-semibold text-slate-800"
          >
            <ArrowLeft className="w-4 h-4" />
            Quay lại danh sách
          </button>
          <button
            type="button"
            data-testid="explorer-mobile-close-btn"
            onClick={onCloseMobile}
            aria-label="Đóng bảng chi tiết dinh dưỡng"
            className="p-2 rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <div
        data-testid="explorer-detail-scroll-body"
        className={`p-4 sm:p-6 space-y-5 ${onCloseMobile ? 'flex-1 min-h-0 overflow-y-auto' : ''}`}
      >
        {/* Header: Food title, English name, tags */}
        <div className="space-y-2 pb-4 border-b border-slate-100">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="px-2 py-0.5 rounded-md bg-[#176B57]/10 text-[#176B57] text-[11px] font-semibold">
              {categoryLabel}
            </span>
            <span
              data-testid="explorer-detail-state"
              className="px-2 py-0.5 rounded-md text-[11px] font-semibold"
              style={{
                color: FOOD_STATE_TEXT_COLORS[food.preparationState],
                backgroundColor: FOOD_STATE_PILL_BG[food.preparationState],
              }}
            >
              Trạng thái: {preparationStateLabel}
            </span>
            <span
              data-testid="explorer-detail-basis"
              className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                food.servingOnly
                  ? 'bg-[#E5AD52]/20 text-[#8c5d12]'
                  : 'bg-slate-100 text-slate-700'
              }`}
            >
              Cơ sở: {basisFullLabel}
            </span>
            {verificationBadge && (
              <span
                data-testid="explorer-detail-verification-badge"
                className={`px-2 py-0.5 rounded-md text-[11px] font-semibold ${
                  verificationBadge.tone === 'warning'
                    ? 'bg-[#C76C58]/15 text-[#9a4635]'
                    : verificationBadge.tone === 'mixed'
                    ? 'bg-[#faefdc] text-[#7a500d] border border-[#E5AD52]/50'
                    : verificationBadge.tone === 'custom'
                    ? 'bg-[#4D86C5]/15 text-[#2d629b]'
                    : verificationBadge.tone === 'official'
                    ? 'bg-[#54A987]/15 text-[#156955]'
                    : 'bg-slate-100 text-slate-600'
                }`}
              >
                {verificationBadge.label}
              </span>
            )}
          </div>

          <div className="flex items-start gap-3">
            {lynaProduct?.imageUrl && (
              <img
                src={lynaProduct.imageUrl}
                alt={lynaProduct.imageCaption}
                className="w-16 h-16 rounded-xl object-cover border border-[#176B57]/25 bg-white shrink-0"
              />
            )}
            <div className="min-w-0">
              <h3
                data-testid="explorer-detail-name"
                className="text-lg sm:text-xl font-bold text-slate-900 leading-snug"
              >
                {food.name}
              </h3>
              {lynaProduct ? (
                <p className="text-xs text-[#176B57] font-medium mt-0.5">
                  {lynaProduct.brand} · {lynaProduct.productLine} · Mã: <code>{lynaProduct.id}</code>
                </p>
              ) : (
                food.englishName && (
                  <p className="text-xs text-slate-500 mt-0.5">{food.englishName}</p>
                )
              )}
              {food.cookingMethod && (
                <p className="text-xs text-slate-500 mt-0.5">
                  Cách chế biến: <span className="text-slate-700 font-medium">{food.cookingMethod}</span>
                </p>
              )}
            </div>
          </div>

          {lynaProduct && (
            <div
              data-testid="explorer-lyna-guidance"
              className="rounded-xl bg-[#176B57]/5 border border-[#176B57]/20 px-3.5 py-2.5 text-xs text-slate-700 space-y-1"
            >
              <p>
                <strong className="text-[#176B57]">Liều dùng &amp; độ tuổi áp dụng:</strong>{' '}
                {lynaProduct.dailyRecommendedText}
              </p>
              <p>
                <strong className="text-slate-800">Hướng dẫn sử dụng:</strong>{' '}
                {lynaProduct.usageInstructions.join(' ')}
              </p>
              {lynaProduct.allergenSummary && (
                <p>
                  <strong className="text-[#9a4635]">Lưu ý dị ứng:</strong>{' '}
                  {lynaProduct.allergenSummary}
                </p>
              )}
              <p className="text-[11px] text-slate-500 italic">{lynaProduct.disclaimer}</p>
            </div>
          )}

          {(basisFootnote || limitNote || hasMissingCoreNutrients || hasEstimatedMicronutrients) && (
            <div className="rounded-xl bg-[#faefdc]/60 border border-[#E5AD52]/40 px-3 py-2 text-[11.5px] text-[#7a500d] flex items-start gap-2">
              <AlertTriangle className="w-3.5 h-3.5 mt-0.5 shrink-0" />
              <div className="space-y-0.5">
                {basisFootnote && <p>{basisFootnote}</p>}
                {limitNote && limitNote !== basisFootnote && <p>{limitNote}</p>}
                {hasMissingCoreNutrients && (
                  <p data-testid="explorer-missing-core-notice">
                    Thiếu dữ liệu: <strong>{missingCoreNutrients.join(', ')}</strong> (hiển thị dấu —, không tự suy ra 0).
                  </p>
                )}
                {hasEstimatedMicronutrients && (
                  <p data-testid="explorer-estimated-micro-notice">
                    Có <strong>{estimatedMicronutrientCount}</strong> chỉ tiêu vi chất được đối chiếu ước tính từ thực phẩm tương đương (đánh dấu <strong>Ước tính</strong> ở từng dòng bên dưới).
                  </p>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Group 1: Energy & Primary Macros (Always rendered) */}
        <section className="space-y-3" data-testid="explorer-group-primary">
          <div className="flex items-center justify-between gap-2">
            <h4 className="text-xs font-bold uppercase tracking-wider text-[#176B57] flex items-center gap-1.5">
              <Flame className="w-3.5 h-3.5" />
              Năng lượng và các chất dinh dưỡng chính
            </h4>
            <span className="text-[11px] text-slate-500">Tính trên {basisFullLabel}</span>
          </div>

          {/* Energy Summary Strip */}
          <div
            data-testid="explorer-detail-energy"
            className="rounded-xl bg-[#176B57]/5 border border-[#176B57]/20 px-4 py-3 flex items-center justify-between gap-3"
          >
            <div>
              <span className="text-xs font-semibold text-slate-600 block">Năng lượng</span>
              <span className="text-[11px] text-slate-500">Giá trị năng lượng trên {basisFullLabel}</span>
            </div>
            <div className="text-right">
              <strong className="text-xl sm:text-2xl font-extrabold text-[#176B57]">
                {energy.value === null ? '—' : energy.formattedValue}
              </strong>
              {energy.value !== null && (
                <span className="text-xs font-semibold text-slate-500 ml-1">{energy.unit}</span>
              )}
            </div>
          </div>

          {/* 4 Required Primary Nutrients */}
          <div className="grid grid-cols-2 gap-2.5">
            {primaryMacros.map((macro) => {
              const style = MACRO_ACCENTS[macro.id] ?? MACRO_ACCENTS.fiberG;
              return (
                <div
                  key={macro.id}
                  data-testid={`explorer-macro-${macro.id}`}
                  className={`rounded-xl border p-3 ${style.bg} ${style.border}`}
                >
                  <span className="text-[11px] font-medium text-slate-600 block">
                    {macro.label}
                  </span>
                  <strong
                    className={`text-base sm:text-lg font-bold block mt-1 ${
                      macro.value === null ? 'text-slate-400' : style.text
                    }`}
                  >
                    {renderMacroValue(macro)}
                  </strong>
                  <span className="text-[10px] text-slate-400 block mt-0.5">
                    {macro.value === null ? 'Chưa có dữ liệu' : macro.sourceLabel ?? foodSourceCitation}
                  </span>
                </div>
              );
            })}
          </div>
        </section>

        {/* Optional Groups: Vitamins, Minerals, Other (Hidden completely when empty) */}
        {optionalGroups.map((group) => (
          <section
            key={group.id}
            data-testid={`explorer-group-${group.id}`}
            className="space-y-2.5 pt-2 border-t border-slate-100"
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-[#176B57] flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5" />
                {group.title}
              </h4>
              <span className="text-[11px] text-slate-400">{group.items.length} chỉ tiêu có dữ liệu</span>
            </div>

            <div className="rounded-xl border border-slate-200/80 divide-y divide-slate-100 overflow-hidden">
              {group.items.map((item) => (
                <div
                  key={item.id}
                  data-testid={`explorer-nutrient-${item.id}`}
                  className="px-3.5 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70"
                >
                  <div className="min-w-0 flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-slate-800">{item.label}</span>
                    {item.isEstimated && (
                      <span
                        data-testid={`explorer-nutrient-estimated-${item.id}`}
                        className="px-1.5 py-0.5 rounded bg-[#faefdc] text-[#7a500d] border border-[#E5AD52]/50 text-[10px] font-semibold"
                      >
                        Ước tính
                      </span>
                    )}
                    {item.dataOriginKind === 'user_custom' && (
                      <span className="px-1.5 py-0.5 rounded bg-[#4D86C5]/15 text-[#2d629b] text-[10px] font-semibold">
                        Tự nhập
                      </span>
                    )}
                    {item.sourceLabel && item.dataOriginKind !== 'user_custom' && (
                      <span
                        data-testid={`explorer-nutrient-source-${item.id}`}
                        className="text-[10px] text-slate-500"
                      >
                        · {item.sourceLabel}
                      </span>
                    )}
                  </div>
                  <div className="text-right shrink-0 whitespace-nowrap font-semibold text-slate-900">
                    {item.formattedValue}{' '}
                    <span className="text-[11px] font-normal text-slate-500">{item.unit}</span>
                  </div>
                </div>
              ))}
            </div>
          </section>
        ))}

        {!hasAnyDetailedNutrients && (
          <div
            data-testid="explorer-no-detailed-nutrients"
            className="rounded-xl bg-[#F3F6F5] px-3.5 py-3 text-xs text-slate-600 flex items-start gap-2"
          >
            <Info className="w-4 h-4 text-slate-400 shrink-0 mt-0.5" />
            <span>
              Bản ghi này hiện chưa có dữ liệu vitamin, khoáng chất hoặc thành phần khác được công bố trong thư viện.
            </span>
          </div>
        )}

        {/* Reference Household Portions (only for 100g foods that declare household portions) */}
        {referencePortions.length > 0 && (
          <section className="space-y-2 pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
              <Scale className="w-3.5 h-3.5" />
              Khẩu phần tham khảo phổ biến
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {referencePortions.map((portion) => (
                <span
                  key={portion.id}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F3F6F5] text-[11px] text-slate-700"
                >
                  <span className="font-medium">{portion.label}</span>
                  <span className="text-slate-500">≈ {portion.weightG} g</span>
                </span>
              ))}
            </div>
          </section>
        )}

        {/* Source & Calculation Basis Footer */}
        <footer
          data-testid="explorer-detail-source"
          className="pt-3 border-t border-slate-100 text-[11px] text-slate-500 space-y-1"
        >
          <p>
            <strong className="text-slate-700">Cơ sở tính:</strong> {basisFullLabel}
          </p>
          <p>
            <strong className="text-slate-700">Nguồn thành phần chính:</strong> {foodSourceCitation}
          </p>
          {micronutrientSourceCitations.length > 0 && (
            <p>
              <strong className="text-slate-700">Nguồn vi chất &amp; độ ẩm:</strong>{' '}
              {micronutrientSourceCitations.join(' · ')}
            </p>
          )}
          {profileNote && <p className="text-slate-500 italic">{profileNote}</p>}
        </footer>
      </div>
    </div>
  );
};
