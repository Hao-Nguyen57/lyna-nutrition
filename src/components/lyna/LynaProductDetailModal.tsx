import React, { useEffect } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  FileText,
  Info,
  Package,
  Plus,
  ShieldAlert,
  Sparkles,
  X,
} from 'lucide-react';
import {
  calculateLynaProductForServings,
  evaluateLynaProductSuitability,
  getAgeBasedLynaDoseRule,
  getLynaMicronutrientHighlights,
} from '../../lib/lyna/lynaProductEngine';
import { formatMicronutrientAmount } from '../../lib/micronutrients/micronutrientEngine';
import { UserFoodPreferences } from '../../types/diary';
import { LynaProduct } from '../../types/lynaProduct';
import { UserProfile } from '../../types/user';

interface LynaProductDetailModalProps {
  product: LynaProduct | null;
  profile: UserProfile;
  preferences: UserFoodPreferences;
  canAddToMeal?: boolean;
  addButtonLabel?: string;
  onClose: () => void;
  onRequestAdd?: (product: LynaProduct) => void;
}

export const LynaProductDetailModal: React.FC<LynaProductDetailModalProps> = ({
  product,
  profile,
  preferences,
  canAddToMeal = false,
  addButtonLabel = 'Thêm vào bữa',
  onClose,
  onRequestAdd,
}) => {
  useEffect(() => {
    if (!product) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [product, onClose]);

  if (!product) return null;

  const suitability = evaluateLynaProductSuitability(product, profile, preferences);
  const ageRule = getAgeBasedLynaDoseRule(product, profile.age);
  const displayServings =
    ageRule.eligibleByAge && ageRule.perDoseServings > 0
      ? ageRule.perDoseServings
      : product.defaultServings;
  const calcDefault = calculateLynaProductForServings(product, displayServings);
  const microList = getLynaMicronutrientHighlights(product, displayServings);

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Chi tiết sản phẩm ${product.name}`}
    >
      <div
        className="w-full sm:max-w-2xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={product.imageCaption}
                className="w-14 h-14 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
              />
            ) : (
              <div className="w-12 h-12 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
                <Package className="w-5 h-5" />
              </div>
            )}
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="px-2 py-0.5 rounded-full bg-[#176B57] text-white text-[10px] font-semibold">
                  Sản phẩm Lyna
                </span>
                {product.productRole === 'omega3_supplement' && (
                  <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 text-[10px] font-semibold">
                    Bổ sung kèm bữa
                  </span>
                )}
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                    product.verificationStatus === 'verified'
                      ? 'bg-[#54A987]/15 text-[#176B57]'
                      : 'bg-[#E5AD52]/20 text-[#8c5d12]'
                  }`}
                >
                  {product.verificationStatus === 'verified' ? 'Đã xác minh' : 'Cần xác nhận'}
                </span>
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-1 leading-snug">
                {product.name}
              </h3>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {product.brand} · {product.productLine} · ID: <code>{product.id}</code>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
            aria-label="Đóng chi tiết sản phẩm"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {/* Suitability banner */}
          {suitability.status !== 'available' && (
            <div
              className={`rounded-xl border p-3 space-y-1 ${
                suitability.status === 'incompatible' || suitability.status === 'excluded'
                  ? 'bg-[#C76C58]/10 border-[#C76C58]/40 text-[#9a4635]'
                  : 'bg-[#E5AD52]/12 border-[#E5AD52]/50 text-[#8c5d12]'
              }`}
            >
              <div className="flex items-center gap-1.5 font-bold">
                <ShieldAlert className="w-4 h-4 shrink-0" />
                <span>{suitability.badgeLabel}</span>
              </div>
              <ul className="list-disc pl-5 space-y-0.5">
                {suitability.reasons.map((r, i) => (
                  <li key={i}>{r}</li>
                ))}
              </ul>
            </div>
          )}

          {/* Official product cover + label image preview */}
          {(product.imageUrl || product.labelImageUrl) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {product.imageUrl && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-600">{product.imageCaption}</p>
                  <div className="flex justify-center bg-white rounded-lg border border-slate-200/60 p-2">
                    <img
                      src={product.imageUrl}
                      alt={product.imageCaption}
                      className="max-h-52 w-auto object-contain rounded"
                    />
                  </div>
                </div>
              )}
              {product.labelImageUrl && (
                <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3 space-y-2">
                  <p className="text-[11px] font-semibold text-slate-600">
                    {product.labelImageCaption ?? 'Nhãn dinh dưỡng chính thức'}
                  </p>
                  <div className="flex justify-center bg-white rounded-lg border border-slate-200/60 p-2">
                    <img
                      src={product.labelImageUrl}
                      alt={product.labelImageCaption ?? 'Nhãn dinh dưỡng chính thức'}
                      className="max-h-52 w-auto object-contain rounded"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Serving & Usage */}
          <div className="rounded-xl bg-[#F3F6F5] p-3.5 space-y-2">
            <h4 className="font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#176B57]" />
              Khẩu phần &amp; Hướng dẫn sử dụng
            </h4>

            {/* Active profile age-based dose box */}
            <div
              data-testid="lyna-detail-age-rule"
              className={`rounded-lg border px-3 py-2 space-y-1 ${
                !ageRule.eligibleByAge
                  ? 'bg-[#C76C58]/10 border-[#C76C58]/40 text-[#9a4635]'
                  : product.productRole === 'omega3_supplement' && profile.age < 18
                  ? 'bg-[#faefdc] border-[#E5AD52]/60 text-[#7a500d]'
                  : 'bg-white border-[#176B57]/30 text-slate-800'
              }`}
            >
              <p className="font-bold">
                Định mức áp dụng cho hồ sơ hiện tại ({profile.age} tuổi):{' '}
                <span className="text-[#176B57]">
                  {ageRule.eligibleByAge
                    ? `${ageRule.perDoseServings.toLocaleString('vi-VN')} ${product.servingUnitShort}/lần · tối đa ${ageRule.maxDailyServings.toLocaleString('vi-VN')} ${product.servingUnitShort}/ngày`
                    : 'Không đề xuất / Chặn thêm'}
                </span>
              </p>
              <p className="text-[11px]">{ageRule.doseDescription}</p>
              {product.productRole === 'omega3_supplement' && profile.age >= 12 && profile.age < 18 && (
                <p className="text-[11px] font-medium">
                  Trạng thái đối chiếu nhóm 12–17 tuổi: <strong>Cần xác minh chuyên môn</strong> — quy tắc bổ sung 1 viên/ngày của dự án chưa được thể hiện trên nhãn gốc hiện có (nhãn gốc Norsel Pharma ghi dành cho người trưởng thành từ 18 tuổi trở lên, 2 viên/ngày).
                </p>
              )}
            </div>

            <p className="text-slate-700">
              <strong>Cơ sở khẩu phần trên nhãn gốc:</strong> {product.servingBasisLabel}
            </p>
            <p className="text-slate-700">
              <strong>Đối tượng sử dụng:</strong> {product.targetAudience}
            </p>
            <ul className="list-disc pl-5 space-y-1 text-slate-700">
              {product.usageInstructions.map((u, idx) => (
                <li key={idx}>{u}</li>
              ))}
            </ul>
            {product.dosageByGroup && product.dosageByGroup.length > 0 && (
              <div className="pt-1 space-y-1">
                <span className="font-semibold text-slate-800 block">
                  Định lượng theo nhóm đối tượng:
                </span>
                {product.dosageByGroup.map((d) => (
                  <div
                    key={d.group}
                    className="rounded-lg bg-white border border-slate-200/70 px-2.5 py-1.5"
                  >
                    <strong className="text-slate-800">{d.group}:</strong>{' '}
                    <span className="text-slate-600">{d.instruction}</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ultra Colostrum hydration note */}
          {product.hydrationSpec && (
            <div className="rounded-xl border border-[#4D86C5]/35 bg-[#4D86C5]/8 p-3.5 space-y-1.5 text-slate-700">
              <h4 className="font-bold text-[#2d629b] flex items-center gap-1.5">
                <Droplets className="w-3.5 h-3.5" />
                Lưu ý pha uống &amp; tách biệt Nước uống
              </h4>
              <p>{product.hydrationSpec.waterTemperatureWarning}</p>
              <p>{product.hydrationSpec.scoopGramConfirmationNote}</p>
              <p className="text-[11px] text-slate-600">
                {product.hydrationSpec.beverageVolumeSeparationNote}
              </p>
            </div>
          )}

          {/* Verified Nutrition Table */}
          <div className="rounded-xl border border-slate-200/80 overflow-hidden">
            <div className="bg-[#F3F6F5] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
              <h4 className="font-bold text-slate-900">
                Thành phần dinh dưỡng theo khẩu phần hồ sơ ({calcDefault.servingDisplayLabel})
              </h4>
              <span className="text-[11px] text-slate-500">Trường thiếu giữ Chưa có dữ liệu</span>
            </div>
            <div className="p-3.5 space-y-3">
              {/* Energy & Macros */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <span className="text-[10px] text-slate-500 block">Năng lượng</span>
                  <strong className="text-slate-900">
                    {calcDefault.energyDeclared
                      ? `~${calcDefault.nutrients.energyKcal} kcal`
                      : 'Chưa có dữ liệu'}
                  </strong>
                  {calcDefault.energyKj !== null && (
                    <span className="block text-[10px] text-slate-500">
                      ({calcDefault.energyKj} kJ theo nhãn)
                    </span>
                  )}
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <span className="text-[10px] text-slate-500 block">Protein</span>
                  <strong className="text-[#4D86C5]">
                    {calcDefault.nutrients.proteinG !== null
                      ? `${calcDefault.nutrients.proteinG} g`
                      : 'Chưa có dữ liệu'}
                  </strong>
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <span className="text-[10px] text-slate-500 block">Carbohydrate</span>
                  <strong className="text-[#176B57]">
                    {calcDefault.nutrients.carbohydrateG !== null
                      ? `${calcDefault.nutrients.carbohydrateG} g`
                      : 'Chưa có dữ liệu'}
                  </strong>
                  {calcDefault.nutrients.totalSugarG !== null && (
                    <span className="block text-[10px] text-slate-500">
                      Đường: {calcDefault.nutrients.totalSugarG} g
                    </span>
                  )}
                </div>
                <div className="rounded-lg bg-slate-50 p-2.5">
                  <span className="text-[10px] text-slate-500 block">Chất béo (Lipid)</span>
                  <strong className="text-[#9c6d1b]">
                    {calcDefault.nutrients.fatG !== null
                      ? `${calcDefault.nutrients.fatG} g`
                      : 'Chưa có dữ liệu'}
                  </strong>
                </div>
              </div>

              {product.perServingUnit.energyConversionNote && (
                <p className="text-[11px] text-slate-500">
                  {product.perServingUnit.energyConversionNote}
                </p>
              )}

              {/* Fatty acids block */}
              {(calcDefault.fattyAcids.dhaMg !== null ||
                calcDefault.fattyAcids.epaMg !== null ||
                calcDefault.fattyAcids.totalOmega3Mg !== null) && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="font-semibold text-slate-800 block">
                    Axit béo Omega-3 đã xác minh ({calcDefault.servingDisplayLabel}):
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                    <div className="rounded-lg bg-[#176B57]/8 p-2">
                      <span className="text-[10px] text-slate-600 block">Tổng Omega-3</span>
                      <strong className="text-[#176B57]">
                        {calcDefault.fattyAcids.totalOmega3Mg !== null
                          ? `${calcDefault.fattyAcids.totalOmega3Mg.toLocaleString('vi-VN')} mg`
                          : 'Chưa có dữ liệu'}
                      </strong>
                    </div>
                    <div className="rounded-lg bg-[#176B57]/8 p-2">
                      <span className="text-[10px] text-slate-600 block">DHA</span>
                      <strong className="text-[#176B57]">
                        {calcDefault.fattyAcids.dhaMg !== null
                          ? `${calcDefault.fattyAcids.dhaMg.toLocaleString('vi-VN')} mg`
                          : 'Chưa có dữ liệu'}
                      </strong>
                    </div>
                    <div className="rounded-lg bg-[#176B57]/8 p-2">
                      <span className="text-[10px] text-slate-600 block">EPA</span>
                      <strong className="text-[#176B57]">
                        {calcDefault.fattyAcids.epaMg !== null
                          ? `${calcDefault.fattyAcids.epaMg.toLocaleString('vi-VN')} mg`
                          : 'Chưa có dữ liệu'}
                      </strong>
                    </div>
                    <div className="rounded-lg bg-[#176B57]/8 p-2">
                      <span className="text-[10px] text-slate-600 block">DHA + EPA</span>
                      <strong className="text-[#176B57]">
                        {calcDefault.fattyAcids.dhaPlusEpaMg !== null
                          ? `${calcDefault.fattyAcids.dhaPlusEpaMg.toLocaleString('vi-VN')} mg`
                          : 'Chưa có dữ liệu'}
                      </strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    ALA: <strong>Chưa có dữ liệu</strong> · Omega-6:{' '}
                    <strong>Chưa có dữ liệu</strong> (không cộng DHA/EPA vào ALA và không suy ra
                    Omega-6).
                  </p>
                </div>
              )}

              {/* Verified Vitamins & Minerals */}
              {microList.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="font-semibold text-slate-800 block">
                    Vitamin &amp; Khoáng chất đã xác minh ({microList.length} vi chất):
                  </span>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                    {microList.map((m) => (
                      <div
                        key={m.nutrientId}
                        className="rounded-lg bg-[#F3F6F5] px-2.5 py-1.5 flex items-center justify-between gap-1"
                      >
                        <span className="text-slate-700 truncate">{m.shortLabel}</span>
                        <strong className="text-slate-900 shrink-0">
                          {formatMicronutrientAmount(m.amount, m.unit)}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Bioactive / other components */}
              {calcDefault.bioactiveHighlights.length > 0 && (
                <div className="space-y-1.5 pt-2 border-t border-slate-100">
                  <span className="font-semibold text-slate-800 block">
                    Thành phần hoạt tính / công bố khác ({calcDefault.servingDisplayLabel}):
                  </span>
                  <div className="space-y-1">
                    {calcDefault.bioactiveHighlights.map((b) => (
                      <div
                        key={b.name}
                        className="flex items-center justify-between gap-2 bg-slate-50 rounded-lg px-2.5 py-1.5"
                      >
                        <span className="text-slate-700">{b.name}</span>
                        <strong className="text-slate-900 shrink-0">
                          {b.amount.toLocaleString('vi-VN')} {b.unit}
                        </strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Unconfirmed / Discrepancy fields */}
          {product.unconfirmedNutrients.length > 0 && (
            <div className="rounded-xl border border-[#E5AD52]/50 bg-[#E5AD52]/10 p-3.5 space-y-2">
              <h4 className="font-bold text-[#8c5d12] flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Chỉ tiêu đang đánh dấu &ldquo;Cần xác nhận&rdquo; (chưa cộng vào tổng ngày)
              </h4>
              <div className="space-y-1.5">
                {product.unconfirmedNutrients.map((u) => (
                  <div
                    key={u.label}
                    className="rounded-lg bg-white/90 border border-[#E5AD52]/40 p-2.5 space-y-0.5 text-[#7a5010]"
                  >
                    <p className="font-semibold">
                      {u.label}: {u.labelValue}
                      {u.documentValue ? ` · ${u.documentValue}` : ''}
                    </p>
                    <p className="text-[11px]">{u.reason}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Missing data fields */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5 space-y-1.5">
            <h4 className="font-bold text-slate-800 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-slate-500" />
              Các chỉ tiêu &ldquo;Chưa có dữ liệu&rdquo; (không tự điền 0)
            </h4>
            <ul className="list-disc pl-5 space-y-0.5 text-slate-600">
              {product.missingDataFields.map((m, i) => (
                <li key={i}>{m}</li>
              ))}
            </ul>
          </div>

          {/* Ingredients, Allergens, Warnings & Storage */}
          <div className="rounded-xl border border-slate-200/80 p-3.5 space-y-2.5">
            <div>
              <h4 className="font-bold text-slate-900">Thành phần &amp; Dị ứng đã xác minh</h4>
              <p className="text-slate-700 mt-1">
                <strong>Dị nguyên đã xác minh:</strong> {product.allergenSummary}
              </p>
              <p className="text-slate-600 mt-1">
                <strong>Thành phần:</strong> {product.ingredients.join('; ')}.
              </p>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <h4 className="font-bold text-slate-900">Lưu ý &amp; Cảnh báo</h4>
              <ul className="list-disc pl-5 space-y-1 text-slate-700 mt-1">
                {product.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            </div>

            <div className="pt-2 border-t border-slate-100">
              <h4 className="font-bold text-slate-900">Bảo quản</h4>
              <ul className="list-disc pl-5 space-y-0.5 text-slate-600 mt-1">
                {product.storageInstructions.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Source & Pending Confirmations */}
          <div className="rounded-xl border border-slate-200/80 bg-[#F3F6F5]/60 p-3.5 space-y-2 text-[11px] text-slate-600">
            <h4 className="font-bold text-slate-800 flex items-center gap-1.5 text-xs">
              <FileText className="w-3.5 h-3.5 text-[#176B57]" />
              Nguồn thông tin &amp; Trạng thái đối chiếu
            </h4>
            <p>
              <strong>Phiên bản dữ liệu:</strong> {product.dataVersion} ·{' '}
              <strong>Cập nhật:</strong> {product.updatedAt} ·{' '}
              <strong>Trạng thái:</strong>{' '}
              <span className="font-semibold text-slate-900">
                {product.verificationStatus === 'verified' ? 'Đã xác minh' : 'Cần xác nhận'}
              </span>
            </p>
            <p>{product.verificationSummary}</p>
            <ul className="list-disc pl-5 space-y-0.5">
              {product.sourceDocuments.map((src, i) => (
                <li key={i}>{src}</li>
              ))}
            </ul>
          </div>
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500 inline-flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5 text-[#176B57]" />
            Khách hàng chủ động chọn — không tự thêm vào thực đơn/nhật ký.
          </span>
          <div className="flex items-center gap-2 ml-auto">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Đóng
            </button>
            {canAddToMeal && onRequestAdd && !suitability.blockedByVerifiedAllergy && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onRequestAdd(product);
                }}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold"
              >
                <Plus className="w-4 h-4" />
                {addButtonLabel}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
