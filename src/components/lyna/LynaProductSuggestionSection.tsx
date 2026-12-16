import React, { useState } from 'react';
import {
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Eye,
  EyeOff,
  Package,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { LYNA_PRODUCTS } from '../../data/lynaProducts';
import {
  calculateLynaProductForServings,
  evaluateLynaProductSuitability,
  getVisibleLynaProducts,
} from '../../lib/lyna/lynaProductEngine';
import { UserFoodPreferences } from '../../types/diary';
import { LynaProduct } from '../../types/lynaProduct';
import { UserProfile } from '../../types/user';

interface LynaProductSuggestionSectionProps {
  profile: UserProfile;
  preferences: UserFoodPreferences;
  mealLabel?: string;
  compact?: boolean;
  disabled?: boolean;
  disabledReason?: string | null;
  onSelectAdd: (product: LynaProduct) => void;
  onSelectDetail: (product: LynaProduct) => void;
  onHideProduct?: (productId: string) => void;
  onToggleCollapseGlobal?: () => void;
  onResetHidden?: () => void;
}

export const LynaProductSuggestionSection: React.FC<LynaProductSuggestionSectionProps> = ({
  profile,
  preferences,
  mealLabel,
  compact = false,
  disabled = false,
  disabledReason = null,
  onSelectAdd,
  onSelectDetail,
  onHideProduct,
  onToggleCollapseGlobal,
  onResetHidden,
}) => {
  const [localCollapsed, setLocalCollapsed] = useState<boolean>(false);
  const isCollapsed = Boolean(preferences.hideLynaSuggestions) || localCollapsed;

  const visibleProducts = getVisibleLynaProducts(preferences);
  const hiddenCount = LYNA_PRODUCTS.length - visibleProducts.length;

  const handleToggleCollapse = () => {
    if (onToggleCollapseGlobal) {
      onToggleCollapseGlobal();
    } else {
      setLocalCollapsed((v) => !v);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-[#176B57]/25 bg-gradient-to-br from-[#F3F8F6] to-white ${
        compact ? 'p-3 space-y-2.5' : 'p-4 space-y-3'
      }`}
      data-testid="lyna-suggestion-section"
    >
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <div className="w-7 h-7 rounded-xl bg-[#176B57] text-white flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5">
              <h4 className="text-xs sm:text-sm font-bold text-[#176B57]">
                Gợi ý sản phẩm Lyna
              </h4>
              <span className="px-2 py-0.5 rounded-full bg-[#176B57]/12 text-[#176B57] text-[10px] font-semibold">
                Ưu tiên · Chủ động chọn
              </span>
            </div>
            {!compact && (
              <p className="text-[11px] text-slate-600 mt-0.5">
                {mealLabel
                  ? `Bổ sung tùy chọn cho ${mealLabel} — chỉ thêm khi bạn xem trước và xác nhận.`
                  : 'Sản phẩm chính thức Lyna — không tự thêm vào thực đơn hay nhật ký nếu bạn chưa xác nhận.'}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {hiddenCount > 0 && onResetHidden && (
            <button
              type="button"
              onClick={onResetHidden}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-[#176B57] hover:bg-slate-50"
            >
              <RotateCcw className="w-3 h-3" />
              Hiện lại ({hiddenCount})
            </button>
          )}
          <button
            type="button"
            onClick={handleToggleCollapse}
            aria-expanded={!isCollapsed}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-[11px] font-semibold text-slate-600 hover:text-[#176B57]"
          >
            {isCollapsed ? (
              <>
                Mở gợi ý ({visibleProducts.length})
                <ChevronDown className="w-3.5 h-3.5" />
              </>
            ) : (
              <>
                Thu gọn
                <ChevronUp className="w-3.5 h-3.5" />
              </>
            )}
          </button>
        </div>
      </div>

      {!isCollapsed && (
        <>
          {disabledReason && (
            <div className="rounded-xl bg-[#E5AD52]/12 border border-[#E5AD52]/50 px-3 py-2 text-[11px] text-[#8c5d12] flex items-center gap-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{disabledReason}</span>
            </div>
          )}

          {visibleProducts.length === 0 ? (
            <div className="rounded-xl bg-white border border-slate-200/80 p-3 text-center text-xs text-slate-500 space-y-1.5">
              <p>Bạn đã ẩn toàn bộ sản phẩm Lyna trong khu vực gợi ý.</p>
              {onResetHidden && (
                <button
                  type="button"
                  onClick={onResetHidden}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B57] text-white text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Hiện lại 3 sản phẩm Lyna
                </button>
              )}
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 ${
                compact ? 'md:grid-cols-3 gap-2.5' : 'md:grid-cols-3 gap-3'
              }`}
            >
              {visibleProducts.map((product) => {
                const calc = calculateLynaProductForServings(product, product.defaultServings);
                const suitability = evaluateLynaProductSuitability(product, profile, preferences);
                const addBlocked = disabled || suitability.blockedByVerifiedAllergy;

                return (
                  <div
                    key={product.id}
                    className="rounded-xl border border-slate-200/90 bg-white p-3 flex flex-col justify-between gap-2.5 hover:border-[#176B57]/40 transition-colors"
                  >
                    <div className="space-y-2">
                      {/* Top row: image + title + hide */}
                      <div className="flex items-start gap-2.5">
                        {product.imageUrl ? (
                          <img
                            src={product.imageUrl}
                            alt={product.imageCaption}
                            className="w-11 h-11 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                          />
                        ) : (
                          <div className="w-11 h-11 rounded-lg bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
                            <Package className="w-5 h-5" />
                          </div>
                        )}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-1">
                            <span className="px-1.5 py-0.5 rounded bg-[#176B57]/12 text-[#176B57] text-[10px] font-bold">
                              Sản phẩm Lyna
                            </span>
                            {onHideProduct && (
                              <button
                                type="button"
                                onClick={() => onHideProduct(product.id)}
                                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100"
                                title={`Ẩn gợi ý ${product.shortName}`}
                                aria-label={`Ẩn gợi ý ${product.shortName}`}
                              >
                                <EyeOff className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                          <h5 className="text-xs sm:text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                            {product.name}
                          </h5>
                        </div>
                      </div>

                      {/* Serving & verified nutrition highlights */}
                      <div className="rounded-lg bg-[#F3F6F5] px-2.5 py-2 space-y-1 text-[11px]">
                        <p className="font-semibold text-slate-800">
                          Khẩu phần chuẩn: <span className="text-[#176B57]">{calc.servingDisplayLabel}</span>
                        </p>
                        {product.productRole === 'nutrition_drink_powder' ? (
                          <p className="text-slate-700">
                            <strong>~{calc.nutrients.energyKcal} kcal</strong> ({calc.energyKj} kJ) ·
                            P {calc.nutrients.proteinG}g · C {calc.nutrients.carbohydrateG}g · Ca{' '}
                            <strong>1.000 mg</strong> · IgG 301 mg
                          </p>
                        ) : (
                          <p className="text-slate-700">
                            Tổng Omega-3:{' '}
                            <strong>
                              {calc.fattyAcids.totalOmega3Mg?.toLocaleString('vi-VN')} mg
                            </strong>{' '}
                            · DHA <strong>{calc.fattyAcids.dhaMg?.toLocaleString('vi-VN')} mg</strong>{' '}
                            · EPA <strong>{calc.fattyAcids.epaMg?.toLocaleString('vi-VN')} mg</strong>
                            <span className="block text-[10px] text-slate-500 mt-0.5">
                              Năng lượng / Macro: Chưa có dữ liệu · Bổ sung kèm bữa
                            </span>
                          </p>
                        )}
                      </div>

                      {/* Usage & verification / missing badges */}
                      <p className="text-[11px] text-slate-600 line-clamp-2 leading-relaxed">
                        {product.dailyRecommendedText}
                      </p>

                      <div className="flex flex-wrap items-center gap-1">
                        {product.verificationStatus === 'needs_confirmation' ? (
                          <span className="px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12] text-[10px] font-semibold">
                            Cần xác nhận 1 số chỉ tiêu
                          </span>
                        ) : (
                          <span className="px-1.5 py-0.5 rounded bg-[#54A987]/15 text-[#176B57] text-[10px] font-semibold">
                            Đã xác minh nhãn
                          </span>
                        )}
                        <span className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-medium">
                          Có chỉ tiêu thiếu DL
                        </span>
                      </div>

                      {/* Suitability warning if not clean available */}
                      {suitability.status !== 'available' && (
                        <div
                          className={`rounded-lg px-2 py-1.5 text-[10px] flex items-start gap-1 ${
                            suitability.blockedByVerifiedAllergy || suitability.isExcluded
                              ? 'bg-[#C76C58]/10 text-[#9a4635]'
                              : 'bg-[#E5AD52]/15 text-[#8c5d12]'
                          }`}
                        >
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span className="font-medium leading-snug">
                            {suitability.badgeLabel}
                            {suitability.reasons[0] ? ` — ${suitability.reasons[0]}` : ''}
                          </span>
                        </div>
                      )}
                    </div>

                    {/* Action buttons (large enough for mobile touch) */}
                    <div className="flex items-center gap-1.5 pt-2 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => onSelectDetail(product)}
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Xem chi tiết
                      </button>
                      <button
                        type="button"
                        disabled={addBlocked}
                        onClick={() => onSelectAdd(product)}
                        title={
                          suitability.blockedByVerifiedAllergy
                            ? suitability.reasons[0]
                            : disabledReason ?? `Thêm ${product.shortName} vào bữa`
                        }
                        className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Thêm vào bữa
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      )}
    </div>
  );
};
