import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Droplets,
  Info,
  Minus,
  Package,
  Plus,
  ShieldAlert,
  X,
} from 'lucide-react';
import { MEAL_TYPE_LABELS } from '../../lib/diary/diaryEngine';
import {
  calculateLynaMixingWaterMl,
  calculateLynaProductForServings,
  evaluateLynaProductSuitability,
  getAgeBasedLynaDoseRule,
  getLynaMicronutrientHighlights,
  resolveLynaModalMixingWaterMl,
  validateLynaServingLimit,
} from '../../lib/lyna/lynaProductEngine';
import { formatMicronutrientAmount } from '../../lib/micronutrients/micronutrientEngine';
import { MealTypeId, UserFoodPreferences } from '../../types/diary';
import { NutrientValues } from '../../types/food';
import { DailyFattyAcidsSummary, LynaProduct } from '../../types/lynaProduct';
import { UserProfile } from '../../types/user';

export interface ActiveMealOption {
  mealType: MealTypeId;
  label: string;
  isSkipped?: boolean;
  isCompleted?: boolean;
  currentTotals: NutrientValues;
}

interface LynaProductPreviewModalProps {
  isOpen: boolean;
  mode: 'planner_add' | 'planner_edit' | 'diary_add';
  date: string;
  product: LynaProduct | null;
  initialMealType: MealTypeId;
  initialServings?: number;
  mealOptions: ActiveMealOption[];
  currentDayTotals: NutrientValues;
  currentDayFattyAcids?: DailyFattyAcidsSummary | null;
  existingSameDayServings: number;
  existingSameDayMealLabels: string[];
  /** Combined already-used servings per mealType on the same date (Diary actuals + unlinked active MealPlan) */
  existingUsedByMealType?: Partial<Record<MealTypeId, number>>;
  /** When editing an existing item, pass its current contribution to combined daily total so only delta counts */
  existingItemContributionInCombined?: number;
  profile: UserProfile;
  preferences: UserFoodPreferences;
  isDateFuture?: boolean;
  onClose: () => void;
  onOpenDetail?: (product: LynaProduct) => void;
  onConfirm: (params: {
    mealType: MealTypeId;
    product: LynaProduct;
    servings: number;
    mixingWaterMl?: number | null;
  }) => { ok: boolean; error?: string } | void;
}

function r1(n: number): number {
  return Math.round(n * 10) / 10;
}

function fmtMacroVal(val: number | null): string {
  return val !== null ? `${r1(val)} g` : 'Chưa có dữ liệu';
}

export const LynaProductPreviewModal: React.FC<LynaProductPreviewModalProps> = ({
  isOpen,
  mode,
  date,
  product,
  initialMealType,
  initialServings,
  mealOptions,
  currentDayTotals,
  currentDayFattyAcids,
  existingSameDayServings,
  existingSameDayMealLabels,
  existingUsedByMealType,
  existingItemContributionInCombined = 0,
  profile,
  preferences,
  isDateFuture = false,
  onClose,
  onOpenDetail,
  onConfirm,
}) => {
  const [selectedMealType, setSelectedMealType] = useState<MealTypeId>(initialMealType);
  const [servings, setServings] = useState<number>(product?.defaultServings ?? 1);
  const [logMixingWater, setLogMixingWater] = useState<boolean>(false);
  const [customMixingWaterInput, setCustomMixingWaterInput] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const submittingRef = useRef(false);

  useEffect(() => {
    if (isOpen && product) {
      const rule = getAgeBasedLynaDoseRule(product, profile.age);
      const editContrib = mode === 'planner_edit' ? existingItemContributionInCombined : 0;
      const otherUsed = Math.max(
        0,
        Math.round((existingSameDayServings - editContrib) * 100) / 100
      );
      const usedInInitialMeal = existingUsedByMealType?.[initialMealType] ?? 0;
      const otherUsedInMeal = Math.max(
        0,
        Math.round((usedInInitialMeal - editContrib) * 100) / 100
      );
      const remainingForAction = rule.eligibleByAge
        ? Math.max(0, Math.round((rule.maxDailyServings - otherUsed) * 100) / 100)
        : 0;
      const remainingInMeal = rule.eligibleByAge
        ? Math.max(0, Math.round((rule.perDoseServings - otherUsedInMeal) * 100) / 100)
        : 0;
      const maxAllowedNow = rule.eligibleByAge
        ? Math.max(0, Math.round(Math.min(remainingInMeal, remainingForAction) * 100) / 100)
        : 0;

      const rawDefault =
        initialServings ??
        (rule.eligibleByAge && rule.perDoseServings > 0
          ? rule.perDoseServings
          : product.defaultServings);
      const clampedDefault =
        maxAllowedNow >= product.minServings
          ? Math.min(rawDefault, maxAllowedNow)
          : product.minServings;

      setSelectedMealType(initialMealType);
      setServings(clampedDefault);
      setLogMixingWater(Boolean(product.hydrationSpec?.isPowderMixDrink));
      setCustomMixingWaterInput(null);
      setErrorMsg(null);
      submittingRef.current = false;
    } else if (!isOpen) {
      submittingRef.current = false;
    }
  }, [
    isOpen,
    product,
    mode,
    initialMealType,
    initialServings,
    profile.age,
    existingSameDayServings,
    existingUsedByMealType,
    existingItemContributionInCombined,
  ]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  const suitability = useMemo(
    () => (product ? evaluateLynaProductSuitability(product, profile, preferences) : null),
    [product, profile, preferences]
  );

  const calc = useMemo(
    () => (product ? calculateLynaProductForServings(product, servings) : null),
    [product, servings]
  );

  const microHighlights = useMemo(
    () => (product ? getLynaMicronutrientHighlights(product, servings) : []),
    [product, servings]
  );

  if (!isOpen || !product || !calc || !suitability) return null;

  const autoMixingWaterMl = calculateLynaMixingWaterMl(product, calc.servings) ?? 100;
  const parsedCustomWaterMl =
    customMixingWaterInput !== null &&
    customMixingWaterInput.trim() !== '' &&
    Number.isFinite(Number(customMixingWaterInput)) &&
    Number(customMixingWaterInput) > 0
      ? Number(customMixingWaterInput)
      : null;
  const displayMixingWaterMl = parsedCustomWaterMl ?? autoMixingWaterMl;

  const selectedMealObj = mealOptions.find((m) => m.mealType === selectedMealType) ?? null;
  const isTargetSkipped = Boolean(selectedMealObj?.isSkipped);
  const isTargetCompleted = Boolean(selectedMealObj?.isCompleted);
  const activeMeals = mealOptions.filter((m) => !m.isSkipped && !m.isCompleted);

  const oldServingsForDelta = mode === 'planner_edit' ? initialServings ?? 0 : 0;
  const oldCalc =
    mode === 'planner_edit' && oldServingsForDelta > 0
      ? calculateLynaProductForServings(product, oldServingsForDelta)
      : null;

  const deltaKcal = calc.nutrients.energyKcal - (oldCalc?.nutrients.energyKcal ?? 0);
  const deltaP =
    calc.nutrients.proteinG !== null
      ? r1(calc.nutrients.proteinG - (oldCalc?.nutrients.proteinG ?? 0))
      : null;
  const deltaC =
    calc.nutrients.carbohydrateG !== null
      ? r1(calc.nutrients.carbohydrateG - (oldCalc?.nutrients.carbohydrateG ?? 0))
      : null;
  const deltaF =
    calc.nutrients.fatG !== null
      ? r1(calc.nutrients.fatG - (oldCalc?.nutrients.fatG ?? 0))
      : null;

  const baseMealTotals = selectedMealObj?.currentTotals ?? {
    energyKcal: 0,
    proteinG: null,
    carbohydrateG: null,
    fatG: null,
    fiberG: null,
    totalSugarG: null,
    sodiumMg: null,
  };

  const afterMealKcal = Math.max(0, Math.round(baseMealTotals.energyKcal + deltaKcal));
  const afterMealP =
    deltaP !== null ? r1(Math.max(0, (baseMealTotals.proteinG ?? 0) + deltaP)) : baseMealTotals.proteinG;
  const afterMealC =
    deltaC !== null
      ? r1(Math.max(0, (baseMealTotals.carbohydrateG ?? 0) + deltaC))
      : baseMealTotals.carbohydrateG;
  const afterMealF =
    deltaF !== null ? r1(Math.max(0, (baseMealTotals.fatG ?? 0) + deltaF)) : baseMealTotals.fatG;

  const afterDayKcal = Math.max(0, Math.round(currentDayTotals.energyKcal + deltaKcal));
  const afterDayP =
    deltaP !== null
      ? r1(Math.max(0, (currentDayTotals.proteinG ?? 0) + deltaP))
      : currentDayTotals.proteinG;
  const afterDayC =
    deltaC !== null
      ? r1(Math.max(0, (currentDayTotals.carbohydrateG ?? 0) + deltaC))
      : currentDayTotals.carbohydrateG;
  const afterDayF =
    deltaF !== null ? r1(Math.max(0, (currentDayTotals.fatG ?? 0) + deltaF)) : currentDayTotals.fatG;

  const ageDoseRule = getAgeBasedLynaDoseRule(product, profile.age);
  const usedInSelectedMeal = existingUsedByMealType?.[selectedMealType] ?? 0;
  const editContribDaily = mode === 'planner_edit' ? existingItemContributionInCombined : 0;
  const editContribInMeal =
    mode === 'planner_edit' && selectedMealType === initialMealType
      ? existingItemContributionInCombined
      : 0;
  const limitCheck = validateLynaServingLimit({
    product,
    age: profile.age,
    requestedServings: servings,
    combinedUsedToday: existingSameDayServings,
    existingItemContributionInCombined: editContribDaily,
    combinedUsedInMeal: usedInSelectedMeal,
    existingItemContributionInMeal: editContribInMeal,
    mealLabel: selectedMealObj?.label ?? MEAL_TYPE_LABELS[selectedMealType],
  });
  const effectiveMaxDaily = limitCheck.maxDaily;
  const maxAllowedForInput = Math.max(product.minServings, limitCheck.maxAllowedForThisAction);
  const projectedDailyServings = limitCheck.projectedDailyTotal;
  const hasMultipleSameDay = existingSameDayServings > 0 && mode !== 'planner_edit';
  const isOmegaSplitChoice =
    product.productRole === 'omega3_supplement' &&
    limitCheck.maxAllowedForThisAction >= 2 &&
    Math.abs(servings - 1) < 0.01;

  const currentDhaEpa = currentDayFattyAcids?.dhaPlusEpaMg ?? 0;
  const oldDhaEpa = oldCalc?.fattyAcids.dhaPlusEpaMg ?? 0;
  const afterDhaEpa =
    calc.fattyAcids.dhaPlusEpaMg !== null
      ? r1(Math.max(0, currentDhaEpa - oldDhaEpa + calc.fattyAcids.dhaPlusEpaMg))
      : null;

  const currentOmega3 = currentDayFattyAcids?.totalOmega3Mg ?? 0;
  const oldOmega3 = oldCalc?.fattyAcids.totalOmega3Mg ?? 0;
  const afterOmega3 =
    calc.fattyAcids.totalOmega3Mg !== null
      ? r1(Math.max(0, currentOmega3 - oldOmega3 + calc.fattyAcids.totalOmega3Mg))
      : null;

  const confirmDisabled =
    !selectedMealObj ||
    isTargetSkipped ||
    isTargetCompleted ||
    suitability.blockedByVerifiedAllergy ||
    !limitCheck.ok ||
    (mode === 'diary_add' && isDateFuture) ||
    !Number.isFinite(servings) ||
    servings <= 0;

  const handleConfirm = () => {
    if (confirmDisabled || submittingRef.current) return;
    submittingRef.current = true;
    const resolvedMixingWaterMl =
      mode === 'diary_add'
        ? resolveLynaModalMixingWaterMl({
            product,
            servings: calc.servings,
            logMixingWater,
            customMixingWaterMl: parsedCustomWaterMl,
          })
        : null;
    const res = onConfirm({
      mealType: selectedMealType,
      product,
      servings: calc.servings,
      mixingWaterMl: resolvedMixingWaterMl,
    });
    if (res && !res.ok) {
      submittingRef.current = false;
      setErrorMsg(res.error ?? 'Không thể thêm sản phẩm vào bữa ăn này.');
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-[1px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`Xem trước thêm ${product.name}`}
    >
      <div
        className="w-full sm:max-w-xl max-h-[92vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-4 sm:px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            {product.imageUrl ? (
              <img
                src={product.imageUrl}
                alt={product.imageCaption}
                className="w-12 h-12 rounded-xl object-cover border border-slate-200 bg-white shrink-0"
              />
            ) : (
              <div className="w-11 h-11 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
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
              </div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900 mt-0.5">
                {mode === 'planner_edit'
                  ? `Chỉnh khẩu phần: ${product.name}`
                  : mode === 'diary_add'
                  ? `Thêm vào Nhật ký: ${product.name}`
                  : `Xem trước thêm vào Thực đơn: ${product.name}`}
              </h3>
              <p className="text-xs text-slate-500">
                Ngày <strong>{date}</strong> ·{' '}
                <strong>{selectedMealObj?.label ?? MEAL_TYPE_LABELS[selectedMealType]}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700 shrink-0"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4 text-xs">
          {/* Future date block for diary_add */}
          {mode === 'diary_add' && isDateFuture && (
            <div className="rounded-xl border border-[#E5AD52]/50 bg-[#E5AD52]/12 p-3 text-[#8c5d12] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Không thể ghi sản phẩm đã dùng vào ngày tương lai ({date}). Hãy chọn hôm nay hoặc
                ngày đã qua.
              </span>
            </div>
          )}

          {/* Allergy / Suitability check */}
          {suitability.status !== 'available' && (
            <div
              className={`rounded-xl border p-3 space-y-1 ${
                suitability.blockedByVerifiedAllergy
                  ? 'bg-[#C76C58]/10 border-[#C76C58]/40 text-[#9a4635]'
                  : 'bg-[#E5AD52]/12 border-[#E5AD52]/50 text-[#8c5d12]'
              }`}
            >
              <div className="font-bold flex items-center gap-1.5">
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

          {/* Meal Selector */}
          {mode !== 'planner_edit' && (
            <div className="space-y-1.5">
              <label
                htmlFor="lyna-preview-meal-select"
                className="font-semibold text-slate-700 block"
              >
                Chọn bữa ăn đang hoạt động
              </label>
              <select
                id="lyna-preview-meal-select"
                value={selectedMealType}
                onChange={(e) => {
                  const nextMeal = e.target.value as MealTypeId;
                  setSelectedMealType(nextMeal);
                  setErrorMsg(null);
                  const nextMealUsed = existingUsedByMealType?.[nextMeal] ?? 0;
                  const nextCheck = validateLynaServingLimit({
                    product,
                    age: profile.age,
                    requestedServings: servings,
                    combinedUsedToday: existingSameDayServings,
                    existingItemContributionInCombined: 0,
                    combinedUsedInMeal: nextMealUsed,
                    existingItemContributionInMeal: 0,
                  });
                  if (
                    nextCheck.maxAllowedForThisAction >= product.minServings &&
                    servings > nextCheck.maxAllowedForThisAction
                  ) {
                    setServings(nextCheck.maxAllowedForThisAction);
                  }
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-medium text-slate-800"
              >
                {mealOptions.map((m) => (
                  <option key={m.mealType} value={m.mealType} disabled={m.isSkipped || m.isCompleted}>
                    {m.label}
                    {m.isSkipped
                      ? ' (Đang bị bỏ — không thể thêm)'
                      : m.isCompleted
                      ? ' (Đã hoàn thành — hãy mở lại bữa)'
                      : ''}
                  </option>
                ))}
              </select>
              {(isTargetSkipped || isTargetCompleted || activeMeals.length === 0) && (
                <div className="rounded-xl bg-[#C76C58]/10 border border-[#C76C58]/40 p-2.5 text-[#9a4635]">
                  {isTargetSkipped
                    ? 'Không thêm vào bữa đang bị bỏ. Vui lòng chọn một bữa đang hoạt động ở trên hoặc khôi phục bữa trước.'
                    : isTargetCompleted
                    ? 'Bữa này đã hoàn thành. Hãy chọn bữa đang hoạt động khác hoặc mở lại bữa.'
                    : 'Không còn bữa ăn nào đang hoạt động trong ngày này.'}
                </div>
              )}
            </div>
          )}

          {/* Serving size adjuster */}
          <div className="rounded-xl bg-[#F3F6F5] p-3.5 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="font-bold text-slate-900 block">
                  Điều chỉnh khẩu phần ({product.servingUnit})
                </span>
                <span className="text-[11px] text-slate-600">{ageDoseRule.doseDescription}</span>
              </div>
              {onOpenDetail && (
                <button
                  type="button"
                  onClick={() => onOpenDetail(product)}
                  className="text-[11px] font-semibold text-[#176B57] hover:underline"
                >
                  Xem nhãn chi tiết
                </button>
              )}
            </div>

            {product.productRole === 'omega3_supplement' &&
              profile.age >= 12 &&
              profile.age < 18 && (
                <div
                  data-testid="lyna-preview-teen-project-rule"
                  className="rounded-lg bg-[#faefdc] border border-[#E5AD52]/60 px-2.5 py-2 text-[11px] text-[#7a500d]"
                >
                  <strong>Nhóm 12–17 tuổi (Cần xác minh chuyên môn):</strong> Giới hạn tối đa{' '}
                  <strong>1 viên/ngày</strong> là quy tắc bổ sung của dự án, chưa thể hiện trên nhãn
                  gốc hiện có (nhãn gốc ghi cho người ≥ 18 tuổi, 2 viên/ngày). Hàm lượng bên dưới
                  được tính theo đúng số viên bạn chọn.
                </div>
              )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() =>
                  setServings((v) =>
                    Math.max(product.minServings, r1(v - product.servingStep))
                  )
                }
                disabled={servings <= product.minServings + 0.001}
                className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 disabled:opacity-40"
                aria-label="Giảm khẩu phần"
              >
                <Minus className="w-4 h-4" />
              </button>
              <input
                type="number"
                min={product.minServings}
                max={maxAllowedForInput}
                step={product.servingStep}
                value={servings}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  if (Number.isFinite(val)) {
                    setServings(val);
                    setErrorMsg(null);
                  }
                }}
                className="w-24 rounded-xl border border-slate-300 bg-white px-3 py-2 text-center text-sm font-bold text-slate-900"
                aria-label={`Số ${product.servingUnitShort}`}
              />
              <button
                type="button"
                disabled={servings >= limitCheck.maxAllowedForThisAction - 0.001}
                onClick={() =>
                  setServings((v) =>
                    Math.min(limitCheck.maxAllowedForThisAction, r1(v + product.servingStep))
                  )
                }
                className="w-10 h-10 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 flex items-center justify-center text-slate-700 disabled:opacity-40"
                aria-label="Tăng khẩu phần"
              >
                <Plus className="w-4 h-4" />
              </button>
              <span className="text-xs font-semibold text-[#176B57] ml-1">
                = {calc.servingDisplayLabel}
              </span>
            </div>

            {/* Explicit user choice for Omega-3 S2/S3: 2 capsules once (label default) vs 1+1 user split */}
            {product.productRole === 'omega3_supplement' && limitCheck.maxAllowedForThisAction >= 2 && (
              <div className="space-y-1.5 pt-1">
                <span className="text-[11px] font-semibold text-slate-600 block">
                  Cách dùng trong ngày:
                </span>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setServings(2)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                      Math.abs(servings - 2) < 0.01
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#176B57]'
                    }`}
                  >
                    2 viên · 1 lần/ngày (mặc định theo nhãn)
                  </button>
                  <button
                    type="button"
                    onClick={() => setServings(1)}
                    className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                      Math.abs(servings - 1) < 0.01
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-white text-slate-700 border-slate-200 hover:border-[#176B57]'
                    }`}
                  >
                    1 viên · Tự chọn chia 2 bữa
                  </button>
                </div>
                {isOmegaSplitChoice && (
                  <p className="text-[11px] text-[#176B57] font-medium">
                    Lựa chọn của bạn: chia 2 viên thành 2 bữa khác nhau (1 viên/bữa). Sau khi lưu sẽ
                    còn 1 viên để chọn cho bữa khác trong ngày.
                  </p>
                )}
              </div>
            )}

            {/* Same-day remaining allowance & strict limit feedback */}
            <div className="text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-1">
              <span>
                Tối đa cho lần này:{' '}
                <strong className="text-slate-900">
                  {limitCheck.maxAllowedForThisAction.toLocaleString('vi-VN')}{' '}
                  {product.servingUnitShort}
                </strong>{' '}
                (Còn lại trong ngày:{' '}
                <strong className="text-[#176B57]">
                  {limitCheck.remainingForThisAction.toLocaleString('vi-VN')}/
                  {effectiveMaxDaily.toLocaleString('vi-VN')} {product.servingUnitShort}
                </strong>
                )
              </span>
            </div>

            {(hasMultipleSameDay || !limitCheck.ok) && (
              <div
                className={`rounded-lg border px-3 py-2 text-[11px] space-y-0.5 ${
                  !limitCheck.ok
                    ? 'bg-[#C76C58]/10 border-[#C76C58]/50 text-[#9a4635]'
                    : 'bg-white border-slate-200 text-slate-700'
                }`}
              >
                <p className="font-semibold">
                  Tổng khẩu phần ngày {date} (Nhật ký + Thực đơn chưa ghi):{' '}
                  <strong>
                    {projectedDailyServings.toLocaleString('vi-VN')}/
                    {effectiveMaxDaily.toLocaleString('vi-VN')} {product.servingUnitShort}
                  </strong>
                  {existingSameDayMealLabels.length > 0 &&
                    ` (hiện có: ${existingSameDayMealLabels.join(', ')})`}
                </p>
                {!limitCheck.ok && limitCheck.error ? (
                  <p className="font-semibold">{limitCheck.error}</p>
                ) : (
                  <p>
                    Đề xuất theo độ tuổi ({profile.age} tuổi):{' '}
                    <strong>{ageDoseRule.doseDescription}</strong>
                  </p>
                )}
              </div>
            )}
          </div>

          {/* Calculated Nutrition for this serving */}
          <div className="rounded-xl border border-slate-200/80 p-3.5 space-y-2.5">
            <h4 className="font-bold text-slate-900">
              Dinh dưỡng tính theo khẩu phần ({calc.servingDisplayLabel})
            </h4>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              <div className="rounded-lg bg-slate-50 p-2">
                <span className="text-[10px] text-slate-500 block">Năng lượng</span>
                <strong className="text-slate-900">
                  {calc.energyDeclared ? `~${calc.nutrients.energyKcal} kcal` : 'Chưa có dữ liệu'}
                </strong>
                {calc.energyKj !== null && (
                  <span className="text-[10px] text-slate-500 block">({calc.energyKj} kJ)</span>
                )}
              </div>
              <div className="rounded-lg bg-slate-50 p-2">
                <span className="text-[10px] text-slate-500 block">Protein</span>
                <strong className="text-[#4D86C5]">{fmtMacroVal(calc.nutrients.proteinG)}</strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-2">
                <span className="text-[10px] text-slate-500 block">Carbohydrate</span>
                <strong className="text-[#176B57]">
                  {fmtMacroVal(calc.nutrients.carbohydrateG)}
                </strong>
              </div>
              <div className="rounded-lg bg-slate-50 p-2">
                <span className="text-[10px] text-slate-500 block">Chất béo</span>
                <strong className="text-[#9c6d1b]">{fmtMacroVal(calc.nutrients.fatG)}</strong>
              </div>
            </div>

            {/* Fatty acids if available */}
            {(calc.fattyAcids.dhaMg !== null || calc.fattyAcids.totalOmega3Mg !== null) && (
              <div className="rounded-lg bg-[#176B57]/8 px-3 py-2 space-y-1">
                <p className="font-semibold text-[#176B57]">
                  Axit béo Omega-3 đã xác minh:
                </p>
                <div className="flex flex-wrap gap-x-3 gap-y-1 text-slate-800">
                  <span>
                    Tổng Omega-3:{' '}
                    <strong>
                      {calc.fattyAcids.totalOmega3Mg !== null
                        ? `${calc.fattyAcids.totalOmega3Mg.toLocaleString('vi-VN')} mg`
                        : 'Chưa có dữ liệu'}
                    </strong>
                  </span>
                  <span>
                    DHA:{' '}
                    <strong>
                      {calc.fattyAcids.dhaMg !== null
                        ? `${calc.fattyAcids.dhaMg.toLocaleString('vi-VN')} mg`
                        : 'Chưa có dữ liệu'}
                    </strong>
                  </span>
                  <span>
                    EPA:{' '}
                    <strong>
                      {calc.fattyAcids.epaMg !== null
                        ? `${calc.fattyAcids.epaMg.toLocaleString('vi-VN')} mg`
                        : 'Chưa có dữ liệu'}
                    </strong>
                  </span>
                  <span>
                    DHA + EPA:{' '}
                    <strong>
                      {calc.fattyAcids.dhaPlusEpaMg !== null
                        ? `${calc.fattyAcids.dhaPlusEpaMg.toLocaleString('vi-VN')} mg`
                        : 'Chưa có dữ liệu'}
                    </strong>
                  </span>
                </div>
                <p className="text-[10px] text-slate-600">
                  ALA &amp; Omega-6: <strong>Chưa có dữ liệu</strong> (không cộng DHA/EPA vào ALA).
                </p>
              </div>
            )}

            {/* Micronutrient highlights if available */}
            {microHighlights.length > 0 && (
              <div className="space-y-1">
                <span className="text-[11px] font-semibold text-slate-700 block">
                  Vi chất đã xác minh nổi bật ({microHighlights.length} vi chất):
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {microHighlights.slice(0, 8).map((m) => (
                    <span
                      key={m.nutrientId}
                      className="px-2 py-0.5 rounded-lg bg-[#F3F6F5] text-[11px] text-slate-700"
                    >
                      {m.shortLabel}:{' '}
                      <strong>{formatMicronutrientAmount(m.amount, m.unit)}</strong>
                    </span>
                  ))}
                  {microHighlights.length > 8 && (
                    <span className="text-[11px] text-[#176B57] font-semibold">
                      +{microHighlights.length - 8} vi chất khác
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Missing summary */}
            <div className="rounded-lg bg-slate-50 px-2.5 py-2 text-[11px] text-slate-600">
              <strong>Chỉ tiêu chưa có dữ liệu:</strong>{' '}
              {product.missingDataFields.slice(0, 3).join('; ')}
              {product.missingDataFields.length > 3 ? '…' : '.'}
            </div>
          </div>

          {/* Impact Preview on Meal & Day (Section 5.2) */}
          <div className="rounded-xl border border-[#176B57]/25 bg-[#176B57]/5 p-3.5 space-y-2">
            <h4 className="font-bold text-[#176B57]">
              Tác động dự kiến tới bữa ăn &amp; cả ngày
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 block">
                  {selectedMealObj?.label ?? MEAL_TYPE_LABELS[selectedMealType]}
                </span>
                <p className="text-slate-800">
                  Calo:{' '}
                  <strong>
                    {baseMealTotals.energyKcal} → {afterMealKcal} kcal
                  </strong>
                  {!calc.energyDeclared && (
                    <span className="text-[10px] text-slate-500 block">
                      (Sản phẩm chưa công bố kcal — giữ nguyên tổng calo đã biết)
                    </span>
                  )}
                </p>
                <p className="text-[11px] text-slate-600">
                  P {afterMealP ?? '—'}g · C {afterMealC ?? '—'}g · L {afterMealF ?? '—'}g
                </p>
              </div>
              <div className="rounded-lg bg-white border border-slate-200/80 p-2.5 space-y-1">
                <span className="text-[11px] font-semibold text-slate-500 block">
                  Tổng cả ngày ({date})
                </span>
                <p className="text-slate-800">
                  Calo:{' '}
                  <strong>
                    {currentDayTotals.energyKcal} → {afterDayKcal} kcal
                  </strong>
                </p>
                <p className="text-[11px] text-slate-600">
                  P {afterDayP ?? '—'}g · C {afterDayC ?? '—'}g · L {afterDayF ?? '—'}g
                </p>
                {afterDhaEpa !== null && (
                  <p className="text-[11px] text-[#176B57] font-semibold">
                    DHA+EPA (từ SP Lyna): {currentDhaEpa.toLocaleString('vi-VN')} →{' '}
                    {afterDhaEpa.toLocaleString('vi-VN')} mg
                    {afterOmega3 !== null &&
                      ` · Tổng Omega-3: ${afterOmega3.toLocaleString('vi-VN')} mg`}
                  </p>
                )}
              </div>
            </div>
          </div>

          {/* Opt-in Mixing Water for Ultra Colostrum in Diary Mode (Section 7) */}
          {mode === 'diary_add' && product.hydrationSpec?.isPowderMixDrink && (
            <div className="rounded-xl border border-[#4D86C5]/40 bg-[#4D86C5]/8 p-3.5 space-y-2.5">
              <label className="flex items-start gap-2.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={logMixingWater}
                  onChange={(e) => setLogMixingWater(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#176B57]"
                />
                <div>
                  <span className="font-bold text-[#2d629b] flex items-center gap-1">
                    <Droplets className="w-3.5 h-3.5" />
                    Liên kết ghi nhận lượng nước pha sữa non (
                    {parsedCustomWaterMl !== null
                      ? `tùy chỉnh ${displayMixingWaterMl} mL`
                      : `1 muỗng = 100 mL → ${displayMixingWaterMl} mL`}
                    ) vào mục Nước uống
                  </span>
                  <span className="text-[11px] text-slate-600 block mt-0.5">
                    {product.hydrationSpec.beverageVolumeSeparationNote}
                  </span>
                </div>
              </label>

              {logMixingWater && (
                <div className="space-y-2 pl-6">
                  <div className="flex flex-wrap gap-1.5">
                    {product.hydrationSpec.mixingPresets.map((preset) => (
                      <button
                        key={preset.id}
                        type="button"
                        onClick={() => {
                          setCustomMixingWaterInput(String(preset.waterMl));
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold border ${
                          displayMixingWaterMl === preset.waterMl
                            ? 'bg-[#176B57] text-white border-[#176B57]'
                            : 'bg-white text-slate-700 border-slate-200 hover:border-[#176B57]'
                        }`}
                      >
                        {preset.waterMl} mL ({preset.powderInstruction})
                      </button>
                    ))}
                  </div>
                  <label className="flex items-center gap-2 text-[11px] font-medium text-slate-700">
                    <span>Lượng nước nguội pha (mL):</span>
                    <input
                      type="number"
                      min={10}
                      max={1000}
                      step={10}
                      value={
                        customMixingWaterInput !== null
                          ? customMixingWaterInput
                          : String(autoMixingWaterMl)
                      }
                      onChange={(e) => {
                        setCustomMixingWaterInput(e.target.value);
                      }}
                      className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                    />
                  </label>
                  <p className="text-[10px] text-slate-500">
                    {product.hydrationSpec.waterTemperatureWarning} Bản ghi nước pha được liên kết
                    1:1 với món trong bữa ăn để không cộng trùng và không tính vào nước lọc tinh khiết.
                  </p>
                </div>
              )}
            </div>
          )}

          {/* Usage instructions & warnings before adding */}
          <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1.5 text-[11px] text-slate-600">
            <p className="font-semibold text-slate-800 flex items-center gap-1.5">
              <Info className="w-3.5 h-3.5 text-[#176B57]" />
              Hướng dẫn dùng &amp; Lưu ý đã xác minh
            </p>
            <p>
              <strong>Cách dùng:</strong> {product.dailyRecommendedText}
            </p>
            <p>
              <strong>Dị ứng:</strong> {product.allergenSummary}
            </p>
            <p className="italic text-slate-500">{product.disclaimer}</p>
          </div>

          {errorMsg && (
            <div className="rounded-xl bg-[#C76C58]/10 border border-[#C76C58]/40 p-3 text-[#9a4635] font-medium">
              {errorMsg}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-4 sm:px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={confirmDisabled}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <Check className="w-4 h-4" />
            {mode === 'planner_edit'
              ? 'Lưu khẩu phần mới'
              : mode === 'diary_add'
              ? 'Xác nhận đã dùng & ghi Nhật ký'
              : 'Xác nhận thêm vào kế hoạch'}
          </button>
        </div>
      </div>
    </div>
  );
};
