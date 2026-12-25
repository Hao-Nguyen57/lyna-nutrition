import React, { useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Copy,
  Edit3,
  PackagePlus,
  Plus,
  RotateCcw,
  SkipForward,
  Trash2,
  Utensils,
} from 'lucide-react';
import {
  FOOD_STATE_LABELS,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
} from '../../lib/explorer/foodNutritionExplorer';
import { getLynaProductById } from '../../data/lynaProducts';
import { MEAL_STATUS_LABELS } from '../../lib/diary/diaryEngine';
import { sumNutrients } from '../../lib/diary/portionMath';
import { Meal, MealTypeId } from '../../types/diary';

interface MealDiaryCardProps {
  meal: Meal;
  isLocked: boolean;
  canCopyPrevDay: boolean;
  onAddFood: (mealType: MealTypeId) => void;
  onAddLynaProduct?: (mealType: MealTypeId) => void;
  onUpdateWeight: (
    mealType: MealTypeId,
    itemId: string,
    newWeightG: number,
    foodId: string
  ) => void;
  onUpdateLynaServings?: (
    mealType: MealTypeId,
    itemId: string,
    newServings: number
  ) => { ok: boolean; error?: string } | void;
  onRemoveItem: (mealType: MealTypeId, itemId: string) => void;
  onDuplicateItem?: (mealType: MealTypeId, itemId: string) => void;
  onCopyPrevDay: (mealType: MealTypeId) => void;
  onRequestSkip: (meal: Meal) => void;
  onRestoreMeal: (mealType: MealTypeId) => void;
  onCompleteMeal: (mealType: MealTypeId) => void;
  onConfirmPlannedItem: (mealType: MealTypeId, itemId: string) => void;
  onRemovePlannedItem: (mealType: MealTypeId, itemId: string) => void;
}

export const MealDiaryCard: React.FC<MealDiaryCardProps> = ({
  meal,
  isLocked,
  canCopyPrevDay,
  onAddFood,
  onAddLynaProduct,
  onUpdateWeight,
  onUpdateLynaServings,
  onRemoveItem,
  onDuplicateItem,
  onCopyPrevDay,
  onRequestSkip,
  onRestoreMeal,
  onCompleteMeal,
  onConfirmPlannedItem,
  onRemovePlannedItem,
}) => {
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editWeight, setEditWeight] = useState<number>(100);
  const [editError, setEditError] = useState<string | null>(null);

  const agg = sumNutrients(meal.items.map((it) => it.nutrientsSnapshot));
  const consumedKcal = agg.totals.energyKcal;
  const hasMealItems = meal.items.length > 0;
  const mealHasMissingP = hasMealItems && agg.knownCounts.protein < meal.items.length;
  const mealHasMissingC = hasMealItems && agg.knownCounts.carbohydrate < meal.items.length;
  const mealHasMissingF = hasMealItems && agg.knownCounts.fat < meal.items.length;
  const originalTarget = meal.originalTarget ?? meal.targetSnapshot;
  const activeTarget = meal.adjustedTarget ?? originalTarget;
  const hasAdjustedTarget = Boolean(meal.adjustedTarget);

  const isSkipped = meal.status === 'SKIPPED';
  const isCompleted = meal.status === 'COMPLETED';
  const isArchived = Boolean(meal.archivedFromSchedule);
  const mealActionsDisabled = isLocked || isSkipped;

  const pct =
    activeTarget.targetEnergyKcal > 0
      ? Math.round((consumedKcal / activeTarget.targetEnergyKcal) * 100)
      : 0;

  const statusBadgeClass: Record<Meal['status'], string> = {
    PENDING: 'bg-slate-100 text-slate-600',
    IN_PROGRESS: 'bg-[#4D86C5]/15 text-[#376ba6]',
    COMPLETED: 'bg-[#54A987]/20 text-[#176B57]',
    SKIPPED: 'bg-slate-200/80 text-slate-600', // Neutral tone, never alarming
  };

  return (
    <div
      className={`rounded-2xl border p-4 sm:p-5 space-y-3 transition-colors ${
        isSkipped
          ? 'bg-slate-50/90 border-slate-200/80'
          : 'bg-white border-slate-200/80'
      }`}
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-start gap-2.5">
          <div
            className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
              isSkipped
                ? 'bg-slate-200/80 text-slate-500'
                : 'bg-[#176B57]/10 text-[#176B57]'
            }`}
          >
            <Utensils className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h4
                className={`text-sm font-semibold ${
                  isSkipped ? 'text-slate-500' : 'text-slate-900'
                }`}
              >
                {meal.label}
              </h4>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  isArchived ? 'bg-slate-200/80 text-slate-700' : statusBadgeClass[meal.status]
                }`}
              >
                {isArchived ? 'Đã ghi · Ngoài cơ cấu bữa' : MEAL_STATUS_LABELS[meal.status]}
              </span>
            </div>

            <div className="text-[11px] text-slate-500 mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5">
              <span>
                Thực tế: <strong className="text-slate-800">{consumedKcal} kcal</strong>
              </span>
              <span>·</span>
              {isArchived ? (
                <span>Đã tính vào tổng ngày (bữa phụ trước khi đổi cơ cấu)</span>
              ) : isSkipped ? (
                <span>Mục tiêu ban đầu: {originalTarget.targetEnergyKcal} kcal</span>
              ) : hasAdjustedTarget ? (
                <span className="inline-flex items-center gap-1">
                  Ban đầu {originalTarget.targetEnergyKcal}
                  <ArrowRight className="w-3 h-3 text-slate-400" />
                  <strong className="text-[#176B57]">
                    Điều chỉnh {activeTarget.targetEnergyKcal} kcal
                  </strong>{' '}
                  ({pct}%)
                </span>
              ) : (
                <span>
                  Mục tiêu: {originalTarget.targetEnergyKcal} kcal ({pct}%)
                </span>
              )}
            </div>

            {isSkipped && meal.skipReason && (
              <p className="text-[11px] text-slate-500 mt-0.5 italic">
                Lý do: {meal.skipReason}
              </p>
            )}
          </div>
        </div>

        {/* Action buttons */}
        <div className="flex flex-wrap items-center gap-1.5">
          {!isLocked && isSkipped && (
            <button
              type="button"
              onClick={() => onRestoreMeal(meal.mealType)}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Khôi phục bữa ăn
            </button>
          )}

          {!isLocked && isCompleted && !isArchived && (
            <button
              type="button"
              onClick={() => onRestoreMeal(meal.mealType)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Mở lại bữa
            </button>
          )}

          {!isLocked && !isSkipped && !isCompleted && (
            <>
              <button
                type="button"
                onClick={() => onRequestSkip(meal)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
                title="Bỏ bữa này và phân bổ lại dinh dưỡng"
              >
                <SkipForward className="w-3.5 h-3.5" />
                <span>Bỏ bữa này</span>
              </button>

              <button
                type="button"
                onClick={() => onCompleteMeal(meal.mealType)}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-[#176B57]/30 text-xs font-medium text-[#176B57] hover:bg-[#176B57]/5"
                title="Đánh dấu đã hoàn thành bữa ăn"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Đánh dấu đã ăn</span>
              </button>
            </>
          )}

          {canCopyPrevDay && !mealActionsDisabled && !isCompleted && (
            <button
              type="button"
              onClick={() => onCopyPrevDay(meal.mealType)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
              title="Sao chép món từ bữa tương ứng ngày hôm qua"
            >
              <Copy className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Chép hôm qua</span>
            </button>
          )}

          {!isSkipped && !isCompleted && (
            <>
              {onAddLynaProduct && (
                <button
                  type="button"
                  disabled={mealActionsDisabled}
                  onClick={() => onAddLynaProduct(meal.mealType)}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#176B57]/10 hover:bg-[#176B57]/20 border border-[#176B57]/25 text-[#176B57] text-xs font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                  title={`Thêm sản phẩm Lyna vào ${meal.label}`}
                >
                  <PackagePlus className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">+ Thêm sản phẩm Lyna</span>
                  <span className="sm:hidden">SP Lyna</span>
                </button>
              )}
              <button
                type="button"
                disabled={mealActionsDisabled}
                onClick={() => onAddFood(meal.mealType)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B57] text-white text-xs font-semibold hover:bg-[#135948] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Plus className="w-3.5 h-3.5" />
                Thêm món
              </button>
            </>
          )}
        </div>
      </div>

      {/* Macro summary bar (Actual vs Original / Adjusted target) */}
      <div className="grid grid-cols-3 gap-2 text-center text-xs">
        <div className="rounded-lg bg-[#4D86C5]/10 py-1.5 px-2">
          <span className="text-[10px] text-slate-500 block">Protein</span>
          <span className="font-bold text-[#4D86C5]">
            {hasMealItems && agg.totals.proteinG === null
              ? 'Chưa có DL'
              : `${mealHasMissingP ? '~' : ''}${agg.totals.proteinG ?? 0} g`}
          </span>
          {!isSkipped && !isArchived && (
            <span className="text-[10px] text-slate-500 block">
              MT: {activeTarget.proteinTargetG}g
              {hasAdjustedTarget ? ` (gốc ${originalTarget.proteinTargetG}g)` : ''}
              {mealHasMissingP ? ' · DL chưa đủ' : ''}
            </span>
          )}
        </div>
        <div className="rounded-lg bg-[#54A987]/10 py-1.5 px-2">
          <span className="text-[10px] text-slate-500 block">Carb</span>
          <span className="font-bold text-[#54A987]">
            {hasMealItems && agg.totals.carbohydrateG === null
              ? 'Chưa có DL'
              : `${mealHasMissingC ? '~' : ''}${agg.totals.carbohydrateG ?? 0} g`}
          </span>
          {!isSkipped && !isArchived && (
            <span className="text-[10px] text-slate-500 block">
              MT: {activeTarget.carbohydrateTargetG}g
              {hasAdjustedTarget ? ` (gốc ${originalTarget.carbohydrateTargetG}g)` : ''}
              {mealHasMissingC ? ' · DL chưa đủ' : ''}
            </span>
          )}
        </div>
        <div className="rounded-lg bg-[#DDA649]/10 py-1.5 px-2">
          <span className="text-[10px] text-slate-500 block">Lipid</span>
          <span className="font-bold text-[#DDA649]">
            {hasMealItems && agg.totals.fatG === null
              ? 'Chưa có DL'
              : `${mealHasMissingF ? '~' : ''}${agg.totals.fatG ?? 0} g`}
          </span>
          {!isSkipped && !isArchived && (
            <span className="text-[10px] text-slate-500 block">
              MT: {activeTarget.fatTargetG}g
              {hasAdjustedTarget ? ` (gốc ${originalTarget.fatTargetG}g)` : ''}
              {mealHasMissingF ? ' · DL chưa đủ' : ''}
            </span>
          )}
        </div>
      </div>

      {/* Planned items section (clearly separated from Actual consumed!) */}
      {meal.plannedItems && meal.plannedItems.length > 0 && !isSkipped && (
        <div className="rounded-xl border border-dashed border-[#72B5A0] bg-[#F3F6F5]/70 p-3 space-y-2">
          <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#176B57]">
            <CalendarClock className="w-3.5 h-3.5" />
            <span>Món dự kiến trong kế hoạch (chưa cộng vào tổng đã ăn)</span>
          </div>
          <div className="divide-y divide-slate-200/70">
            {meal.plannedItems.map((pItem) => (
              <div
                key={pItem.id}
                className="py-1.5 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-medium text-slate-800">{pItem.foodNameSnapshot}</span>
                  <span className="text-[11px] text-slate-500 ml-1.5">
                    {pItem.weightG}g · {pItem.nutrientsSnapshot.energyKcal} kcal (P{' '}
                    {pItem.nutrientsSnapshot.proteinG ?? '—'}g)
                  </span>
                </div>
                {!isLocked && !isCompleted && (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onConfirmPlannedItem(meal.mealType, pItem.id)}
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[#176B57] text-white text-[11px] font-semibold hover:bg-[#135948]"
                    >
                      <Check className="w-3 h-3" />
                      Xác nhận đã ăn
                    </button>
                    <button
                      type="button"
                      onClick={() => onRemovePlannedItem(meal.mealType, pItem.id)}
                      className="p-1 rounded-lg text-slate-400 hover:text-[#C76C58]"
                      title="Xóa khỏi kế hoạch"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Actual Consumed Items list */}
      {meal.items.length === 0 ? (
        <div className="rounded-xl bg-[#F3F6F5] py-3.5 px-3 text-center text-xs text-slate-500">
          {isSkipped
            ? `${meal.label} đã được bỏ qua. Nhu cầu dinh dưỡng đã được tính toán lại cho các bữa còn lại.`
            : `Chưa có món ăn thực tế nào trong ${meal.label.toLowerCase()}.`}
        </div>
      ) : (
        <div className="divide-y divide-slate-100">
          {meal.items.map((item) => {
            const isEditing = editingItemId === item.id;
            const isLynaItem = Boolean(item.lynaProductSnapshot);
            const isServingOnlyItem =
              !isLynaItem &&
              (item.portionId === 'vdd-serving-1' ||
                Boolean(item.portionLabelSnapshot?.includes('suất (VDD')));
            const servingQtyDisplay = Math.round((item.weightG / 100) * 10) / 10;
            const lynaProd = isLynaItem ? getLynaProductById(item.foodId) : null;
            return (
              <div
                key={item.id}
                className={`py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 ${
                  isLynaItem ? 'bg-[#F3F8F6]/60 -mx-2 px-2 rounded-xl my-1' : ''
                }`}
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs sm:text-sm font-medium text-slate-900">
                      {item.foodNameSnapshot}
                    </span>
                    {isLynaItem ? (
                      <>
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#176B57] text-white font-semibold">
                          Sản phẩm Lyna
                        </span>
                        {item.lynaProductSnapshot?.productRole === 'omega3_supplement' && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 font-medium">
                            Bổ sung kèm bữa
                          </span>
                        )}
                      </>
                    ) : (
                      <span
                        className="text-[10px] px-1.5 py-0.5 rounded font-semibold"
                        style={{
                          color: FOOD_STATE_TEXT_COLORS[item.preparationStateSnapshot],
                          backgroundColor: FOOD_STATE_PILL_BG[item.preparationStateSnapshot],
                        }}
                      >
                        {FOOD_STATE_LABELS[item.preparationStateSnapshot]}
                      </span>
                    )}
                    {item.incompleteMacros && !isLynaItem && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12]">
                        Thiếu Macro
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {item.lynaProductSnapshot
                      ? item.lynaProductSnapshot.servingDisplayLabel
                      : isServingOnlyItem
                      ? `${servingQtyDisplay} suất`
                      : `${item.weightG} g`}{' '}
                    ·{' '}
                    <strong className="text-slate-700">
                      {item.incompleteEnergy
                        ? 'Chưa có DL kcal'
                        : `${item.nutrientsSnapshot.energyKcal} kcal`}
                    </strong>{' '}
                    · P {item.nutrientsSnapshot.proteinG ?? '—'}g / C{' '}
                    {item.nutrientsSnapshot.carbohydrateG ?? '—'}g / L{' '}
                    {item.nutrientsSnapshot.fatG ?? '—'}g
                  </p>
                  {item.fattyAcidsSnapshot &&
                    (item.fattyAcidsSnapshot.dhaPlusEpaMg !== null ||
                      item.fattyAcidsSnapshot.totalOmega3Mg !== null) && (
                      <p className="text-[10px] text-[#176B57] font-medium mt-0.5">
                        Tổng Omega-3:{' '}
                        {item.fattyAcidsSnapshot.totalOmega3Mg?.toLocaleString('vi-VN')} mg · DHA{' '}
                        {item.fattyAcidsSnapshot.dhaMg?.toLocaleString('vi-VN')} mg · EPA{' '}
                        {item.fattyAcidsSnapshot.epaMg?.toLocaleString('vi-VN')} mg
                      </p>
                    )}
                  {item.lynaProductSnapshot?.mixingWaterMl && (
                    <p className="text-[10px] text-[#2d629b] mt-0.5">
                      Đã ghi kèm {item.lynaProductSnapshot.mixingWaterMl} mL nước nguội pha (liên kết 1:1 mục Nước uống)
                    </p>
                  )}
                  {isEditing && editError && (
                    <p className="text-[11px] text-[#9a4635] font-semibold mt-1">{editError}</p>
                  )}
                </div>

                {!isLocked && (!isCompleted || isArchived) && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    {isEditing && !isArchived ? (
                      <>
                        <input
                          type="number"
                          min={isLynaItem ? lynaProd?.minServings ?? 0.5 : isServingOnlyItem ? 0.5 : 1}
                          step={isLynaItem ? lynaProd?.servingStep ?? 0.5 : isServingOnlyItem ? 0.5 : 1}
                          value={editWeight}
                          onChange={(e) => setEditWeight(Number(e.target.value))}
                          className="w-20 rounded-lg border border-slate-300 px-2 py-1 text-xs"
                          aria-label={
                            isLynaItem
                              ? `Số ${lynaProd?.servingUnitShort ?? 'khẩu phần'} mới`
                              : isServingOnlyItem
                              ? 'Số suất mới'
                              : 'Khối lượng mới (g)'
                          }
                        />
                        <button
                          type="button"
                          onClick={() => {
                            if (editWeight > 0) {
                              if (isLynaItem && onUpdateLynaServings) {
                                const res = onUpdateLynaServings(meal.mealType, item.id, editWeight);
                                if (res && !res.ok) {
                                  setEditError(res.error ?? 'Vượt giới hạn khẩu phần sản phẩm Lyna.');
                                  return;
                                }
                              } else if (isServingOnlyItem) {
                                onUpdateWeight(
                                  meal.mealType,
                                  item.id,
                                  Math.round(editWeight * 100),
                                  item.foodId
                                );
                              } else {
                                onUpdateWeight(meal.mealType, item.id, editWeight, item.foodId);
                              }
                            }
                            setEditError(null);
                            setEditingItemId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[#176B57] text-white text-xs font-semibold"
                        >
                          Lưu
                        </button>
                      </>
                    ) : (
                      <>
                        {!isArchived && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingItemId(item.id);
                              setEditError(null);
                              setEditWeight(
                                isLynaItem
                                  ? item.lynaProductSnapshot?.servings ?? 1
                                  : isServingOnlyItem
                                  ? servingQtyDisplay
                                  : item.weightG
                              );
                            }}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                            title="Điều chỉnh khẩu phần"
                          >
                            <Edit3 className="w-3.5 h-3.5" />
                          </button>
                        )}
                        {onDuplicateItem && !isArchived && (
                          <button
                            type="button"
                            onClick={() => onDuplicateItem(meal.mealType, item.id)}
                            className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100"
                            title="Sao chép món này"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => onRemoveItem(meal.mealType, item.id)}
                          className="p-1.5 rounded-lg text-[#C76C58] hover:bg-[#C76C58]/10"
                          title="Xóa món"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
