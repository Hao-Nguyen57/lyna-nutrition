import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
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
  getEligibleLynaProductsForRecommendation,
  getLynaMicronutrientHighlights,
  getVisibleLynaProducts,
  resolveDailyLynaAllowance,
} from '../../lib/lyna/lynaProductEngine';
import { formatMicronutrientAmount } from '../../lib/micronutrients/micronutrientEngine';
import { UserFoodPreferences } from '../../types/diary';
import {
  LynaMicronutrientRecommendation,
  LynaProduct,
  LynaProductId,
} from '../../types/lynaProduct';
import { UserProfile } from '../../types/user';

interface LynaProductSuggestionSectionProps {
  profile: UserProfile;
  preferences: UserFoodPreferences;
  mealLabel?: string;
  compact?: boolean;
  disabled?: boolean;
  disabledReason?: string | null;
  /** Daily already-added servings per product ID (used to split doses & auto-hide once daily max is reached) */
  usedTodayByProductId?: Partial<Record<LynaProductId, number>>;
  /** Already-added servings in THIS specific meal per product ID (enforces cumulative per-meal cap) */
  usedInMealByProductId?: Partial<Record<LynaProductId, number>>;
  /** Optional deficit-based micronutrient recommendations (used on MicronutrientsPage) */
  micronutrientRecommendations?: LynaMicronutrientRecommendation[] | null;
  sectionTitle?: string;
  sectionSubtitle?: string;
  onSelectAdd: (product: LynaProduct, suggestedServings: number) => void;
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
  usedTodayByProductId = {},
  usedInMealByProductId = {},
  micronutrientRecommendations = null,
  sectionTitle = 'Gợi ý sản phẩm Lyna',
  sectionSubtitle,
  onSelectAdd,
  onSelectDetail,
  onHideProduct,
  onToggleCollapseGlobal,
  onResetHidden,
}) => {
  const [localCollapsed, setLocalCollapsed] = useState<boolean>(false);
  const isCollapsed = Boolean(preferences.hideLynaSuggestions) || localCollapsed;

  const isMicroDeficitMode = micronutrientRecommendations !== null;
  const visibleCatalogProducts = getVisibleLynaProducts(preferences);
  const hiddenCount = LYNA_PRODUCTS.length - visibleCatalogProducts.length;
  const { eligible: eligibleCatalogProducts, blockedByAllergy } =
    getEligibleLynaProductsForRecommendation({ profile, preferences });

  // Build normalized card entries respecting allergy, age-based serving & daily max cap
  const cards = isMicroDeficitMode
    ? micronutrientRecommendations.map((rec) => ({
        product: rec.product,
        suggestedServings: rec.suggestedServings,
        allowance: rec.allowance,
        subtitle: rec.reason,
        priorityMicroList: rec.matchedNutrients,
      }))
    : eligibleCatalogProducts
        .map((product) => {
          const used = usedTodayByProductId[product.id] ?? 0;
          const usedInMeal = usedInMealByProductId[product.id] ?? 0;
          const allowance = resolveDailyLynaAllowance(product, profile.age, used, usedInMeal);
          if (!allowance.eligibleByAge || allowance.isDailyMaxReached || allowance.isMealMaxReached) {
            return null;
          }
          const mealRemPart =
            usedInMeal > 0
              ? ` · Còn ${allowance.remainingInMealServings.toLocaleString('vi-VN')}/${allowance.perDoseServings.toLocaleString('vi-VN')} ${product.servingUnitShort} cho ${mealLabel ?? 'bữa này'}`
              : '';
          const subtitle =
            product.productRole === 'omega3_supplement'
              ? allowance.usedTodayServings === 0
                ? allowance.maxDailyServings >= 2
                  ? `Từ 18 tuổi (theo nhãn): mặc định 2 viên/lần (có thể tự chọn chia 1 viên/bữa × 2 bữa)`
                  : `Nhóm 12–17 tuổi (quy tắc dự án, cần xác minh chuyên môn): 1 viên/lần · tối đa 1 viên/ngày`
                : `Còn ${allowance.remainingServings.toLocaleString('vi-VN')}/${allowance.maxDailyServings.toLocaleString('vi-VN')} viên trong ngày (đã có ${allowance.usedTodayServings.toLocaleString('vi-VN')} viên ở bữa khác)`
              : mealLabel
              ? `Bổ sung phù hợp cho ${mealLabel}${mealRemPart} · Còn ${allowance.remainingServings.toLocaleString('vi-VN')}/${allowance.maxDailyServings.toLocaleString('vi-VN')} ${product.servingUnitShort} trong ngày`
              : `${allowance.doseDescription} · Còn ${allowance.remainingServings.toLocaleString('vi-VN')}/${allowance.maxDailyServings.toLocaleString('vi-VN')} ${product.servingUnitShort} trong ngày`;
          return {
            product,
            suggestedServings: allowance.suggestedServingsForNextMeal,
            allowance,
            subtitle,
            priorityMicroList: null,
          };
        })
        .filter((x): x is NonNullable<typeof x> => x !== null);

  const reachedMaxCount = !isMicroDeficitMode
    ? eligibleCatalogProducts.filter((p) => {
        const a = resolveDailyLynaAllowance(
          p,
          profile.age,
          usedTodayByProductId[p.id] ?? 0,
          usedInMealByProductId[p.id] ?? 0
        );
        return a.eligibleByAge && a.isDailyMaxReached;
      }).length
    : 0;

  const reachedMealOnlyMaxCount = !isMicroDeficitMode
    ? eligibleCatalogProducts.filter((p) => {
        const a = resolveDailyLynaAllowance(
          p,
          profile.age,
          usedTodayByProductId[p.id] ?? 0,
          usedInMealByProductId[p.id] ?? 0
        );
        return a.eligibleByAge && !a.isDailyMaxReached && a.isMealMaxReached;
      }).length
    : 0;

  // If EVERY eligible product already reached THIS meal's max (while some still have daily quota for other meals)
  if (!isMicroDeficitMode && cards.length === 0 && reachedMealOnlyMaxCount > 0 && hiddenCount === 0) {
    return (
      <div
        className="rounded-xl border border-[#176B57]/20 bg-[#F3F8F6] px-3 py-2 flex items-center gap-2 text-[11px] text-[#176B57]"
        data-testid="lyna-suggestion-meal-max-reached"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>
          {mealLabel ?? 'Bữa này'} đã đạt mức tối đa mỗi bữa cho các sản phẩm Lyna phù hợp độ tuổi.
          Bạn có thể chọn bữa khác nếu vẫn còn hạn mức trong ngày.
        </span>
      </div>
    );
  }

  // If EVERY eligible product already reached daily max (and none hidden), hide cards cleanly!
  if (!isMicroDeficitMode && cards.length === 0 && reachedMaxCount > 0 && hiddenCount === 0) {
    return (
      <div
        className="rounded-xl border border-[#176B57]/20 bg-[#F3F8F6] px-3 py-2 flex items-center gap-2 text-[11px] text-[#176B57]"
        data-testid="lyna-suggestion-max-reached"
      >
        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        <span>
          Các sản phẩm Lyna phù hợp độ tuổi đã đạt khẩu phần đề xuất tối đa trong ngày hôm nay nên
          không hiển thị gợi ý lặp ở bữa này.
        </span>
      </div>
    );
  }

  // In micronutrient deficit mode, if no Lyna product matches the selected/deficient nutrient(s), render nothing
  if (isMicroDeficitMode && cards.length === 0) {
    return null;
  }

  const handleToggleCollapse = () => {
    if (onToggleCollapseGlobal) {
      onToggleCollapseGlobal();
    } else {
      setLocalCollapsed((v) => !v);
    }
  };

  return (
    <div
      className={`rounded-2xl border border-[#176B57]/25 bg-[#F3F8F6]/70 ${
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
              <h4 className="text-xs sm:text-sm font-bold text-[#176B57]">{sectionTitle}</h4>
              <span className="px-2 py-0.5 rounded-full bg-[#176B57]/12 text-[#176B57] text-[10px] font-semibold">
                Ưu tiên
              </span>
            </div>
            {!compact && (
              <p className="text-[11px] text-slate-600 mt-0.5">
                {sectionSubtitle ??
                  (mealLabel
                    ? `Đề xuất theo độ tuổi (${profile.age} tuổi) cho ${mealLabel} — chủ động chọn trước khi thêm.`
                    : `Đề xuất khẩu phần theo độ tuổi (${profile.age} tuổi) và phần còn lại trong ngày.`)}
              </p>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          {hiddenCount > 0 && onResetHidden && !isMicroDeficitMode && (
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
                Mở gợi ý ({cards.length})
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

          {cards.length === 0 ? (
            <div className="rounded-xl bg-white border border-slate-200/80 p-3 text-center text-xs text-slate-500 space-y-1.5">
              <p>
                {blockedByAllergy.length > 0
                  ? `Các sản phẩm Lyna không được đề xuất do xung đột bộ lọc dị ứng/chế độ ăn trong Hồ sơ (${blockedByAllergy.map((b) => b.product.shortName).join(', ')}).`
                  : 'Hiện không có sản phẩm Lyna nào cần đề xuất thêm cho độ tuổi / ngày này.'}
              </p>
              {hiddenCount > 0 && onResetHidden && (
                <button
                  type="button"
                  onClick={onResetHidden}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#176B57] text-white text-xs font-semibold"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Hiện lại sản phẩm đã ẩn
                </button>
              )}
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 ${
                cards.length === 1 ? 'md:grid-cols-1' : 'md:grid-cols-2'
              } gap-3`}
            >
              {cards.map(({ product, suggestedServings, subtitle, priorityMicroList }) => {
                const calc = calculateLynaProductForServings(product, suggestedServings);
                const suitability = evaluateLynaProductSuitability(product, profile, preferences);
                const addBlocked = disabled || suitability.blockedByVerifiedAllergy;
                const microHighlights =
                  priorityMicroList && priorityMicroList.length > 0
                    ? priorityMicroList
                    : getLynaMicronutrientHighlights(product, suggestedServings);

                return (
                  <div
                    key={product.id}
                    className="rounded-xl border border-slate-200/90 bg-white p-3.5 flex flex-col justify-between gap-2.5 hover:border-[#176B57]/40 transition-colors"
                  >
                    <div className="space-y-2">
                      {/* Reference-matched Header: Cover Image + Category & Title + Right-aligned Serving */}
                      <div className="flex items-start justify-between gap-2.5">
                        <div className="flex items-start gap-2.5 min-w-0">
                          {product.imageUrl ? (
                            <img
                              src={product.imageUrl}
                              alt={product.imageCaption}
                              className="w-14 h-14 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
                            />
                          ) : (
                            <div className="w-14 h-14 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
                              <Package className="w-6 h-6" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-[#176B57]">
                                SẢN PHẨM LYNA
                              </span>
                              {onHideProduct && !isMicroDeficitMode && (
                                <button
                                  type="button"
                                  onClick={() => onHideProduct(product.id)}
                                  className="p-0.5 rounded text-slate-400 hover:text-slate-600"
                                  title={`Ẩn gợi ý ${product.shortName}`}
                                  aria-label={`Ẩn gợi ý ${product.shortName}`}
                                >
                                  <EyeOff className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                            <h5 className="text-sm font-bold text-slate-900 mt-0.5 leading-snug">
                              {product.name}
                            </h5>
                            <p className="text-xs text-slate-600 mt-0.5 leading-snug">{subtitle}</p>
                          </div>
                        </div>

                        <span className="text-xs font-bold text-[#176B57] whitespace-nowrap shrink-0 text-right">
                          {calc.servingDisplayLabel}
                        </span>
                      </div>

                      {/* Macro Line (matching image.png concise inline format) */}
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-700">
                        {calc.energyDeclared ? (
                          <>
                            <strong className="text-slate-900">
                              ~{calc.nutrients.energyKcal} kcal
                            </strong>
                            <span>· P {calc.nutrients.proteinG ?? '—'}g</span>
                            <span>· C {calc.nutrients.carbohydrateG ?? '—'}g</span>
                            <span>· L {calc.nutrients.fatG ?? '—'}g</span>
                          </>
                        ) : (
                          <>
                            <strong className="text-slate-900">
                              Tổng Omega-3{' '}
                              {calc.fattyAcids.totalOmega3Mg?.toLocaleString('vi-VN')} mg
                            </strong>
                            <span className="text-[#176B57] font-medium">
                              · DHA {calc.fattyAcids.dhaMg?.toLocaleString('vi-VN')} mg
                            </span>
                            <span className="text-[#176B57] font-medium">
                              · EPA {calc.fattyAcids.epaMg?.toLocaleString('vi-VN')} mg
                            </span>
                            <span className="text-[11px] text-slate-500">
                              (Kcal/Macro: Chưa có dữ liệu)
                            </span>
                          </>
                        )}
                      </div>

                      {/* Vitamins & Minerals accompanied line */}
                      {microHighlights.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 text-[11px] text-slate-700">
                          {microHighlights.slice(0, 6).map((m) => (
                            <span
                              key={m.nutrientId}
                              className="px-2 py-0.5 rounded-md bg-[#F3F6F5] text-slate-700"
                            >
                              {m.shortLabel}{' '}
                              <strong className="text-[#176B57]">
                                {formatMicronutrientAmount(m.amount, m.unit)}
                              </strong>
                            </span>
                          ))}
                          {microHighlights.length > 6 && (
                            <span className="text-[11px] text-[#176B57] font-semibold">
                              +{microHighlights.length - 6} vi chất
                            </span>
                          )}
                        </div>
                      )}

                      {/* Only show compact allergy block if verified allergy conflicts */}
                      {suitability.blockedByVerifiedAllergy && (
                        <p className="text-[11px] text-[#9a4635] bg-[#C76C58]/10 rounded-lg px-2.5 py-1 flex items-center gap-1.5">
                          <ShieldAlert className="w-3.5 h-3.5 shrink-0" />
                          <span>{suitability.reasons[0]}</span>
                        </p>
                      )}
                    </div>

                    {/* Reference-matched Bottom Action Bar */}
                    <div className="flex items-center justify-between gap-2 pt-2.5 border-t border-slate-200/70">
                      <button
                        type="button"
                        onClick={() => onSelectDetail(product)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-700"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Xem chi tiết
                      </button>

                      <button
                        type="button"
                        disabled={addBlocked}
                        onClick={() => onSelectAdd(product, suggestedServings)}
                        title={
                          suitability.blockedByVerifiedAllergy
                            ? suitability.reasons[0]
                            : disabledReason ?? `Thêm ${product.shortName} vào bữa`
                        }
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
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
          {!isMicroDeficitMode && blockedByAllergy.length > 0 && cards.length > 0 && (
            <p className="text-[11px] text-slate-500">
              Đã loại {blockedByAllergy.map((b) => b.product.shortName).join(', ')} khỏi gợi ý ưu tiên theo bộ lọc dị ứng/chế độ ăn trong Hồ sơ.
            </p>
          )}
        </>
      )}
    </div>
  );
};
