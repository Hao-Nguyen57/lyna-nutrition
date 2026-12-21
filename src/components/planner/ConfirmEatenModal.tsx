import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Droplets,
  Info,
  Link2,
  Utensils,
  X,
} from 'lucide-react';
import { getLynaProductById } from '../../data/lynaProducts';
import { calculateNutrientsForWeight } from '../../lib/diary/portionMath';
import {
  calculateLynaMixingWaterMl,
  calculateLynaProductForServings,
  countCombinedDailyLynaServings,
  resolveLynaModalMixingWaterMl,
  validateLynaServingLimit,
} from '../../lib/lyna/lynaProductEngine';
import { findMatchingManualDiaryItems } from '../../lib/planner/mealPlannerEngine';
import { DailyDiary, MealTypeId } from '../../types/diary';
import { MealPlanDay, PlannedMealItem } from '../../types/mealPlan';

interface ConfirmEatenModalProps {
  isOpen: boolean;
  date: string;
  mealType: MealTypeId;
  mealLabel: string;
  items: PlannedMealItem[];
  diaryForDate?: DailyDiary;
  mealPlanDay?: MealPlanDay | null;
  profileAge?: number;
  isFutureDate: boolean;
  onClose: () => void;
  onConfirmItems: (
    entries: Array<{
      stableItemId: string;
      foodName: string;
      actualWeightG: number;
      actualServings?: number;
      mixingWaterMl?: number | null;
      linkExistingMealItemId?: string | null;
    }>
  ) => {
    ok: boolean;
    succeededIds: string[];
    failedItems: Array<{ stableItemId: string; foodName: string; error: string }>;
  };
}

export const ConfirmEatenModal: React.FC<ConfirmEatenModalProps> = ({
  isOpen,
  date,
  mealType,
  mealLabel,
  items,
  diaryForDate,
  mealPlanDay,
  profileAge = 28,
  isFutureDate,
  onClose,
  onConfirmItems,
}) => {
  const [weights, setWeights] = useState<Record<string, number>>({});
  const [servingsMap, setServingsMap] = useState<Record<string, number>>({});
  const [logWaterMap, setLogWaterMap] = useState<Record<string, boolean>>({});
  const [customWaterInputMap, setCustomWaterInputMap] = useState<Record<string, string>>({});
  const [linkChoice, setLinkChoice] = useState<Record<string, string>>({});
  const [failedMap, setFailedMap] = useState<Record<string, string>>({});
  const [succeededSet, setSucceededSet] = useState<Set<string>>(new Set());

  useEffect(() => {
    if (isOpen) {
      const initW: Record<string, number> = {};
      const initS: Record<string, number> = {};
      const initLogWater: Record<string, boolean> = {};
      for (const it of items) {
        initW[it.stableItemId] = it.portion.weightG;
        if (it.lynaProductSnapshot) {
          const initServings = it.lynaProductSnapshot.servings;
          initS[it.stableItemId] = initServings;
          const prod = getLynaProductById(it.foodId);
          if (prod?.hydrationSpec?.isPowderMixDrink) {
            initLogWater[it.stableItemId] = true;
          }
        }
      }
      setWeights(initW);
      setServingsMap(initS);
      setLogWaterMap(initLogWater);
      setCustomWaterInputMap({});
      setLinkChoice({});
      setFailedMap({});
      setSucceededSet(new Set());
    }
  }, [isOpen, items]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen || items.length === 0) return null;

  const remainingToConfirm = items.filter((it) => !succeededSet.has(it.stableItemId));

  // Pre-compute Lyna limit validations across remaining unconfirmed items (accounting for cumulative deltas of same product)
  const lynaValidationById: Record<string, ReturnType<typeof validateLynaServingLimit>> = {};
  {
    const runningExtraByProduct: Record<string, number> = {};
    for (const it of remainingToConfirm) {
      if (!it.lynaProductSnapshot || linkChoice[it.stableItemId]) continue;
      const lynaProd = getLynaProductById(it.foodId);
      if (!lynaProd) continue;
      const actualServings =
        servingsMap[it.stableItemId] ?? it.lynaProductSnapshot.servings ?? 1;
      const combined = countCombinedDailyLynaServings({
        date,
        productId: lynaProd.id,
        diary: diaryForDate,
        mealPlanDay,
      });
      const prevExtra = runningExtraByProduct[lynaProd.id] ?? 0;
      const check = validateLynaServingLimit({
        product: lynaProd,
        age: profileAge,
        requestedServings: actualServings,
        combinedUsedToday: Math.round((combined.totalServings + prevExtra) * 100) / 100,
        existingItemContributionInCombined: it.lynaProductSnapshot.servings ?? 0,
        combinedUsedInMeal: Math.round(((combined.byMealType[mealType] ?? 0) + prevExtra) * 100) / 100,
        existingItemContributionInMeal: it.lynaProductSnapshot.servings ?? 0,
        mealLabel,
      });
      lynaValidationById[it.stableItemId] = check;
      const delta = actualServings - (it.lynaProductSnapshot.servings ?? 0);
      runningExtraByProduct[lynaProd.id] = Math.round((prevExtra + delta) * 100) / 100;
    }
  }
  const hasInvalidLynaLimit = Object.values(lynaValidationById).some((v) => !v.ok);

  const handleConfirm = () => {
    if (isFutureDate || remainingToConfirm.length === 0 || hasInvalidLynaLimit) return;
    const payload = remainingToConfirm.map((it) => {
      const isLyna = Boolean(it.lynaProductSnapshot);
      const lynaProd = isLyna ? getLynaProductById(it.foodId) : null;
      const actualServings = isLyna
        ? Math.max(
            lynaProd?.minServings ?? 0.5,
            Number(servingsMap[it.stableItemId] ?? it.lynaProductSnapshot?.servings ?? 1)
          )
        : undefined;
      const rawCustom = customWaterInputMap[it.stableItemId];
      const parsedCustom =
        rawCustom !== undefined &&
        rawCustom.trim() !== '' &&
        Number.isFinite(Number(rawCustom)) &&
        Number(rawCustom) > 0
          ? Number(rawCustom)
          : null;
      const mixingWaterMl =
        isLyna && lynaProd && actualServings !== undefined
          ? resolveLynaModalMixingWaterMl({
              product: lynaProd,
              servings: actualServings,
              logMixingWater: Boolean(logWaterMap[it.stableItemId]),
              customMixingWaterMl: parsedCustom,
            })
          : null;
      return {
        stableItemId: it.stableItemId,
        foodName: it.foodSnapshot.name,
        actualWeightG: isLyna
          ? it.portion.weightG
          : Math.max(1, Number(weights[it.stableItemId] ?? it.portion.weightG)),
        actualServings,
        mixingWaterMl,
        linkExistingMealItemId: linkChoice[it.stableItemId] || null,
      };
    });

    const res = onConfirmItems(payload);
    const nextSucceeded = new Set(succeededSet);
    res.succeededIds.forEach((id) => nextSucceeded.add(id));
    setSucceededSet(nextSucceeded);

    const nextFailed: Record<string, string> = {};
    res.failedItems.forEach((f) => {
      nextFailed[f.stableItemId] = f.error;
    });
    setFailedMap(nextFailed);

    if (res.ok) {
      onClose();
    }
  };

  const totalPreview = remainingToConfirm.reduce(
    (acc, it) => {
      if (it.lynaProductSnapshot) {
        const prod = getLynaProductById(it.foodId);
        if (prod) {
          const s = Math.max(
            prod.minServings,
            Number(servingsMap[it.stableItemId] ?? it.lynaProductSnapshot.servings)
          );
          const calc = calculateLynaProductForServings(prod, s);
          return {
            kcal: acc.kcal + calc.nutrients.energyKcal,
            p: Math.round((acc.p + (calc.nutrients.proteinG ?? 0)) * 10) / 10,
            c: Math.round((acc.c + (calc.nutrients.carbohydrateG ?? 0)) * 10) / 10,
            f: Math.round((acc.f + (calc.nutrients.fatG ?? 0)) * 10) / 10,
          };
        }
      }
      const w = Math.max(1, Number(weights[it.stableItemId] ?? it.portion.weightG));
      const nut = calculateNutrientsForWeight(it.foodSnapshot.nutrientsPer100g, w);
      return {
        kcal: acc.kcal + nut.energyKcal,
        p: Math.round((acc.p + (nut.proteinG ?? 0)) * 10) / 10,
        c: Math.round((acc.c + (nut.carbohydrateG ?? 0)) * 10) / 10,
        f: Math.round((acc.f + (nut.fatG ?? 0)) * 10) / 10,
      };
    },
    { kcal: 0, p: 0, c: 0, f: 0 }
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Xác nhận đã ăn và ghi vào nhật ký"
    >
      <div
        className="w-full sm:max-w-xl max-h-[90vh] bg-white rounded-t-3xl sm:rounded-2xl shadow-xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
              <Utensils className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Xác nhận đã ăn → Ghi vào Nhật ký
              </h3>
              <p className="text-xs text-slate-500">
                Ngày <strong>{date}</strong> · <strong>{mealLabel}</strong> ({items.length} món)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-3.5">
          {isFutureDate && (
            <div className="rounded-xl bg-[#E5AD52]/15 border border-[#E5AD52]/50 p-3 text-xs text-[#8c5d12] flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Ngày <strong>{date}</strong> là ngày tương lai. Nhật ký chỉ ghi nhận bữa ăn thực tế của hôm nay hoặc các ngày đã qua.
              </span>
            </div>
          )}

          {Object.keys(failedMap).length > 0 && (
            <div className="rounded-xl bg-[#C76C58]/10 border border-[#C76C58]/40 p-3 text-xs text-[#9a4635] space-y-1">
              <p className="font-semibold">
                Một số món chưa thể lưu vào nhật ký ({succeededSet.size} món đã lưu thành công,{' '}
                {Object.keys(failedMap).length} món lỗi):
              </p>
              <p>
                Các món đã lưu thành công được giữ nguyên và không bị ghi trùng khi bạn thử lại các món lỗi.
              </p>
            </div>
          )}

          {items.map((it) => {
            const isDone = succeededSet.has(it.stableItemId);
            const err = failedMap[it.stableItemId];
            const isLyna = Boolean(it.lynaProductSnapshot);
            const lynaProd = isLyna ? getLynaProductById(it.foodId) : null;
            const actualServings =
              servingsMap[it.stableItemId] ?? it.lynaProductSnapshot?.servings ?? 1;
            const lynaLimitCheck = lynaValidationById[it.stableItemId] ?? null;
            const lynaCalc =
              isLyna && lynaProd
                ? calculateLynaProductForServings(lynaProd, actualServings)
                : null;
            const actualW = weights[it.stableItemId] ?? it.portion.weightG;
            const safeW = Number.isFinite(actualW) && actualW > 0 ? actualW : 1;
            const calc = lynaCalc
              ? lynaCalc.nutrients
              : calculateNutrientsForWeight(it.foodSnapshot.nutrientsPer100g, safeW);
            const manualMatches = findMatchingManualDiaryItems(diaryForDate, mealType, it);

            return (
              <div
                key={it.stableItemId}
                className={`rounded-xl border p-3.5 space-y-2.5 ${
                  isDone
                    ? 'bg-[#54A987]/10 border-[#54A987]/40'
                    : err
                    ? 'bg-[#C76C58]/5 border-[#C76C58]/40'
                    : 'bg-[#F3F6F5]/70 border-slate-200/80'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <h4 className="text-sm font-semibold text-slate-900">
                        {it.foodSnapshot.name}
                      </h4>
                      {isLyna && (
                        <span className="px-1.5 py-0.5 rounded bg-[#176B57] text-white text-[10px] font-semibold">
                          Sản phẩm Lyna
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500">
                      Kế hoạch:{' '}
                      {it.lynaProductSnapshot
                        ? it.lynaProductSnapshot.servingDisplayLabel
                        : it.portion.portionId === 'vdd-serving-1'
                        ? `${Math.round((it.portion.weightG / 100) * 10) / 10} suất (VDD)`
                        : `${it.portion.weightG} g`}
                    </p>
                  </div>
                  {isDone && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#176B57] text-white text-[10px] font-semibold">
                      <Check className="w-3 h-3" />
                      Đã ghi
                    </span>
                  )}
                </div>

                {!isDone && (
                  <>
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      {isLyna && lynaProd ? (
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                          <span>Khẩu phần thực tế ({lynaProd.servingUnitShort}):</span>
                          <input
                            type="number"
                            min={lynaProd.minServings}
                            max={
                              lynaLimitCheck
                                ? Math.max(lynaProd.minServings, lynaLimitCheck.maxAllowedForThisAction)
                                : lynaProd.maxServings
                            }
                            step={lynaProd.servingStep}
                            disabled={isFutureDate || Boolean(linkChoice[it.stableItemId])}
                            value={actualServings}
                            onChange={(e) => {
                              const nextS = Number(e.target.value);
                              setServingsMap((prev) => ({
                                ...prev,
                                [it.stableItemId]: nextS,
                              }));
                            }}
                            className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 disabled:opacity-50"
                            aria-label={`Khẩu phần thực tế ${it.foodSnapshot.name}`}
                          />
                          {lynaCalc && (
                            <span className="text-[11px] font-semibold text-[#176B57]">
                              = {lynaCalc.servingDisplayLabel}
                            </span>
                          )}
                        </label>
                      ) : it.portion.portionId === 'vdd-serving-1' ? (
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                          <span>Khẩu phần thực tế (suất VDD):</span>
                          <input
                            type="number"
                            min={0.5}
                            step={0.5}
                            disabled={isFutureDate || Boolean(linkChoice[it.stableItemId])}
                            value={Math.max(0.5, Math.round((actualW / 100) * 10) / 10)}
                            onChange={(e) => {
                              const nextQty = Number(e.target.value);
                              if (!Number.isFinite(nextQty)) return;
                              setWeights((prev) => ({
                                ...prev,
                                [it.stableItemId]: Math.max(10, Math.round(nextQty * 100)),
                              }));
                            }}
                            className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 disabled:opacity-50"
                            aria-label={`Khẩu phần thực tế ${it.foodSnapshot.name}`}
                          />
                        </label>
                      ) : (
                        <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                          <span>Khẩu phần thực tế (g):</span>
                          <input
                            type="number"
                            min={1}
                            step={5}
                            disabled={isFutureDate || Boolean(linkChoice[it.stableItemId])}
                            value={actualW}
                            onChange={(e) =>
                              setWeights((prev) => ({
                                ...prev,
                                [it.stableItemId]: Number(e.target.value),
                              }))
                            }
                            className="w-24 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-900 disabled:opacity-50"
                            aria-label={`Khẩu phần thực tế ${it.foodSnapshot.name}`}
                          />
                        </label>
                      )}

                      <div className="text-xs text-slate-700">
                        <strong>
                          {lynaCalc && !lynaCalc.energyDeclared
                            ? 'Chưa có dữ liệu kcal'
                            : `${calc.energyKcal} kcal`}
                        </strong>{' '}
                        · <span className="text-[#4D86C5] font-medium">P {calc.proteinG ?? '—'}g</span> ·{' '}
                        <span className="text-[#54A987] font-medium">C {calc.carbohydrateG ?? '—'}g</span> ·{' '}
                        <span className="text-[#DDA649] font-medium">L {calc.fatG ?? '—'}g</span>
                        {lynaCalc && lynaCalc.fattyAcids.dhaPlusEpaMg !== null && (
                          <span className="block text-[11px] text-[#176B57] font-semibold mt-0.5">
                            DHA {lynaCalc.fattyAcids.dhaMg?.toLocaleString('vi-VN')} mg · EPA{' '}
                            {lynaCalc.fattyAcids.epaMg?.toLocaleString('vi-VN')} mg · Tổng Omega-3{' '}
                            {lynaCalc.fattyAcids.totalOmega3Mg?.toLocaleString('vi-VN')} mg
                          </span>
                        )}
                      </div>
                    </div>

                    {isLyna && lynaProd?.hydrationSpec?.isPowderMixDrink && !linkChoice[it.stableItemId] && (() => {
                      const autoItemWaterMl = calculateLynaMixingWaterMl(lynaProd, actualServings) ?? 100;
                      const rawCustomItemWater = customWaterInputMap[it.stableItemId];
                      const parsedCustomItemWater =
                        rawCustomItemWater !== undefined &&
                        rawCustomItemWater.trim() !== '' &&
                        Number.isFinite(Number(rawCustomItemWater)) &&
                        Number(rawCustomItemWater) > 0
                          ? Number(rawCustomItemWater)
                          : null;
                      const displayItemWaterMl = parsedCustomItemWater ?? autoItemWaterMl;
                      return (
                        <div className="rounded-lg border border-[#4D86C5]/35 bg-white p-2.5 space-y-2 text-[11px]">
                          <label className="flex items-start gap-2 cursor-pointer">
                            <input
                              type="checkbox"
                              checked={Boolean(logWaterMap[it.stableItemId])}
                              onChange={(e) =>
                                setLogWaterMap((prev) => ({
                                  ...prev,
                                  [it.stableItemId]: e.target.checked,
                                }))
                              }
                              className="mt-0.5 rounded border-slate-300 text-[#176B57]"
                            />
                            <span className="text-slate-700">
                              <strong className="text-[#2d629b] inline-flex items-center gap-1">
                                <Droplets className="w-3 h-3" />
                                Ghi kèm nước nguội pha (
                                {parsedCustomItemWater !== null
                                  ? `tùy chỉnh ${displayItemWaterMl} mL`
                                  : `1 muỗng = 100 mL → ${displayItemWaterMl} mL`}
                                ) vào mục Nước uống
                              </strong>{' '}
                              (tách riêng với lượng bột &amp; không cộng trùng)
                            </span>
                          </label>
                          {logWaterMap[it.stableItemId] && (
                            <div className="flex flex-wrap items-center gap-1.5 pl-5">
                              {lynaProd.hydrationSpec.mixingPresets.map((p) => (
                                <button
                                  key={p.id}
                                  type="button"
                                  onClick={() =>
                                    setCustomWaterInputMap((prev) => ({
                                      ...prev,
                                      [it.stableItemId]: String(p.waterMl),
                                    }))
                                  }
                                  className={`px-2 py-1 rounded-md text-[10px] font-semibold border ${
                                    displayItemWaterMl === p.waterMl
                                      ? 'bg-[#176B57] text-white border-[#176B57]'
                                      : 'bg-slate-50 text-slate-700 border-slate-200'
                                  }`}
                                >
                                  {p.waterMl} mL
                                </button>
                              ))}
                              <input
                                type="number"
                                min={10}
                                max={1000}
                                step={10}
                                value={
                                  rawCustomItemWater !== undefined
                                    ? rawCustomItemWater
                                    : String(autoItemWaterMl)
                                }
                                onChange={(e) =>
                                  setCustomWaterInputMap((prev) => ({
                                    ...prev,
                                    [it.stableItemId]: e.target.value,
                                  }))
                                }
                                className="w-20 rounded-md border border-slate-300 px-2 py-1 text-[11px] font-semibold"
                                aria-label="Lượng nước nguội pha (mL)"
                              />
                              <span className="text-[10px] text-slate-500">mL nước nguội (&lt;30°C)</span>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {manualMatches.length > 0 && (
                      <div className="rounded-lg bg-white border border-slate-200 p-2.5 space-y-1.5 text-[11px]">
                        <div className="flex items-center gap-1.5 font-semibold text-[#176B57]">
                          <Link2 className="w-3.5 h-3.5" />
                          <span>
                            Phát hiện món tương tự đã nhập thủ công trong {mealLabel} ngày {date}:
                          </span>
                        </div>
                        <select
                          value={linkChoice[it.stableItemId] ?? ''}
                          onChange={(e) =>
                            setLinkChoice((prev) => ({
                              ...prev,
                              [it.stableItemId]: e.target.value,
                            }))
                          }
                          className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs"
                          aria-label={`Chọn cách ghi cho ${it.foodSnapshot.name}`}
                        >
                          <option value="">Tạo bản ghi mới độc lập trong nhật ký</option>
                          {manualMatches.map((m) => (
                            <option key={m.id} value={m.id}>
                              Liên kết với bản ghi sẵn có: {m.foodNameSnapshot} ({m.weightG} g ·{' '}
                              {m.nutrientsSnapshot.energyKcal} kcal)
                            </option>
                          ))}
                        </select>
                      </div>
                    )}

                    {lynaLimitCheck && !lynaLimitCheck.ok && lynaLimitCheck.error && (
                      <p className="text-xs text-[#9a4635] font-semibold">
                        {lynaLimitCheck.error}
                      </p>
                    )}

                    {err && <p className="text-xs text-[#9a4635] font-medium">{err}</p>}
                  </>
                )}
              </div>
            );
          })}

          {remainingToConfirm.length > 0 && (
            <div className="rounded-xl bg-[#F3F6F5] px-4 py-3 text-xs text-slate-700 flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[#176B57]" />
                Tổng dự kiến ghi vào {mealLabel}:
              </span>
              <strong>
                {totalPreview.kcal} kcal · P {totalPreview.p}g · C {totalPreview.c}g · L{' '}
                {totalPreview.f}g
              </strong>
            </div>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-100 flex items-center justify-end gap-2 bg-slate-50/70">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-600 hover:bg-slate-50"
          >
            Hủy
          </button>
          <button
            type="button"
            disabled={isFutureDate || remainingToConfirm.length === 0 || hasInvalidLynaLimit}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40"
          >
            <Check className="w-3.5 h-3.5" />
            {Object.keys(failedMap).length > 0
              ? 'Thử lại các món chưa lưu'
              : 'Xác nhận ghi vào Nhật ký'}
          </button>
        </div>
      </div>
    </div>
  );
};
