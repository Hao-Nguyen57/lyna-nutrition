import React, { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, Check, Eye, Plus, Sparkles } from 'lucide-react';
import { DailyDiarySummary } from '../../lib/diary/diaryEngine';
import { sumNutrients } from '../../lib/diary/portionMath';
import {
  generateRecommendationsForMeal,
  RecommendationOutput,
} from '../../lib/diary/recommendationEngine';
import {
  DailyDiary,
  Meal,
  MealTypeId,
  UserFoodPreferences,
} from '../../types/diary';
import { Food } from '../../types/food';
import { LynaProduct } from '../../types/lynaProduct';
import { MealPlanDay } from '../../types/mealPlan';
import { UserProfile } from '../../types/user';
import {
  getCombinedUsedInMealByProductId,
  getCombinedUsedTodayByProductId,
} from '../../lib/lyna/lynaProductEngine';
import {
  FOOD_STATE_LABELS,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
} from '../../lib/explorer/foodNutritionExplorer';
import { getFoodV2ById } from '../../data/foodsV2';
import { LynaProductSuggestionSection } from '../lyna/LynaProductSuggestionSection';

interface FoodRecommendationCardProps {
  /** Fallback overall output (used when diary/foods are not provided) */
  output: RecommendationOutput;
  profile?: UserProfile;
  diary?: DailyDiary;
  mealPlanDay?: MealPlanDay | null;
  summary?: DailyDiarySummary;
  allFoods?: Food[];
  preferences?: UserFoodPreferences;
  meals: Meal[];
  isLocked: boolean;
  onConfirmAdd: (params: {
    mealType: MealTypeId;
    foodId: string;
    weightG: number;
  }) => { ok: boolean; error?: string } | void;
  onSelectLynaAdd?: (
    product: LynaProduct,
    mealType: MealTypeId,
    suggestedServings?: number
  ) => void;
  onSelectLynaDetail?: (product: LynaProduct, mealType: MealTypeId | null) => void;
  onHideLynaProduct?: (productId: string) => void;
  onToggleHideLynaSuggestions?: () => void;
  onResetHiddenLynaProducts?: () => void;
}

export const FoodRecommendationCard: React.FC<FoodRecommendationCardProps> = ({
  output,
  profile,
  diary,
  mealPlanDay = null,
  summary,
  allFoods,
  preferences,
  meals,
  isLocked,
  onConfirmAdd,
  onSelectLynaAdd,
  onSelectLynaDetail,
  onHideLynaProduct,
  onToggleHideLynaSuggestions,
  onResetHiddenLynaProducts,
}) => {
  const defaultMeal =
    meals.find((m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS')?.mealType ??
    meals[meals.length - 1]?.mealType ??
    'dinner';

  const [selectedMealType, setSelectedMealType] = useState<MealTypeId>(defaultMeal);
  const [batchIndex, setBatchIndex] = useState<number>(0);
  const [previewFoodId, setPreviewFoodId] = useState<string | null>(null);
  const [addedFeedbackId, setAddedFeedbackId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  // Only allow selecting open meals (never COMPLETED or SKIPPED)
  const openMeals = useMemo(
    () => meals.filter((m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS'),
    [meals]
  );

  // Keep selectedMealType valid if meals list changes (e.g., user completed or skipped the currently selected meal)
  useEffect(() => {
    if (openMeals.length > 0 && !openMeals.some((m) => m.mealType === selectedMealType)) {
      setSelectedMealType(openMeals[0].mealType);
      setBatchIndex(0);
      setPreviewFoodId(null);
      setActionError(null);
    }
  }, [openMeals, selectedMealType]);

  const activeMeal = useMemo(
    () => openMeals.find((m) => m.mealType === selectedMealType) ?? openMeals[0] ?? null,
    [openMeals, selectedMealType]
  );

  // Recompute meal-aware recommendations dynamically for the selected meal & global batchIndex
  const activeOutput = useMemo<RecommendationOutput>(() => {
    if (openMeals.length === 0) {
      return {
        ...output,
        recommendations: [],
        totalCandidateCount: 0,
        batchIndex: 0,
        totalBatches: 1,
        limitNotice:
          'Không còn bữa ăn nào đang mở (các bữa đều đã hoàn thành hoặc đã bỏ). Hãy bấm "Mở lại bữa" hoặc "Khôi phục bữa ăn" nếu bạn muốn ghi thêm món.',
      };
    }
    if (diary && summary && allFoods && preferences && activeMeal) {
      return generateRecommendationsForMeal({
        diary,
        summary,
        selectedMeal: activeMeal,
        allFoods,
        preferences,
        batchIndex,
        batchSize: 4,
      });
    }
    return output;
  }, [openMeals.length, diary, summary, allFoods, preferences, activeMeal, batchIndex, output]);

  const displayRemaining = activeOutput.mealRemaining ?? activeOutput.remaining;
  const canSwapAll = activeOutput.totalBatches > 1;

  const handleSelectMeal = (nextMeal: MealTypeId) => {
    setSelectedMealType(nextMeal);
    setBatchIndex(0);
    setPreviewFoodId(null);
  };

  const handleSwapAllRecommendations = () => {
    if (!canSwapAll) return;
    setBatchIndex((prev) => (prev + 1) % activeOutput.totalBatches);
    setPreviewFoodId(null);
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-[#E5AD52]/20 text-[#9c6d1b] flex items-center justify-center shrink-0">
            <Sparkles className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm sm:text-base font-semibold text-slate-900">
              Gợi ý thực phẩm cho phần dinh dưỡng còn lại
            </h3>
            <p className="text-xs text-slate-500">
              {activeOutput.mealRemaining ? (
                <>
                  <strong className="text-[#176B57]">{activeOutput.mealRemaining.mealLabel}</strong>{' '}
                  còn: <strong>{activeOutput.mealRemaining.kcal} kcal</strong> (Mục tiêu bữa:{' '}
                  {activeOutput.mealRemaining.targetKcal} kcal · Cả ngày còn:{' '}
                  {activeOutput.remaining.kcal} kcal)
                </>
              ) : (
                <>
                  Còn lại: <strong>{activeOutput.remaining.kcal} kcal</strong>
                </>
              )}{' '}
              · P{' '}
              <strong>
                {activeOutput.hasIncompleteMacros ? '~' : ''}
                {displayRemaining.proteinG}g
              </strong>{' '}
              · C{' '}
              <strong>
                {activeOutput.hasIncompleteMacros ? '~' : ''}
                {displayRemaining.carbG}g
              </strong>{' '}
              · L{' '}
              <strong>
                {activeOutput.hasIncompleteMacros ? '~' : ''}
                {displayRemaining.fatG}g
              </strong>
              {actionError && (
        <div className="rounded-xl bg-[#C76C58]/10 border border-[#C76C58]/40 p-3 text-xs text-[#9a4635]">
          {actionError}
        </div>
      )}

      {activeOutput.hasIncompleteMacros && (
                <span className="ml-1 text-[#8c5d12]">
                  (Macro chỉ tính trên phần dữ liệu đã biết)
                </span>
              )}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5">
            <span className="text-xs text-slate-500">Lọc theo bữa:</span>
            <select
              value={activeMeal?.mealType ?? ''}
              disabled={openMeals.length === 0}
              onChange={(e) => handleSelectMeal(e.target.value as MealTypeId)}
              className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs font-medium bg-white disabled:opacity-50"
              aria-label="Chọn bữa ăn để lọc món gợi ý"
            >
              {openMeals.length === 0 ? (
                <option value="">Không có bữa đang mở</option>
              ) : (
                openMeals.map((m) => {
                  const target = m.adjustedTarget ?? m.originalTarget;
                  const consumedKcal = sumNutrients(
                    m.items.map((it) => it.nutrientsSnapshot)
                  ).totals.energyKcal;
                  const remMealKcal = Math.max(0, target.targetEnergyKcal - consumedKcal);
                  return (
                    <option key={m.mealType} value={m.mealType}>
                      {m.label} (còn {remMealKcal} kcal)
                    </option>
                  );
                })
              )}
            </select>
          </div>

          {activeOutput.recommendations.length > 0 && (
            <button
              type="button"
              disabled={!canSwapAll}
              onClick={handleSwapAllRecommendations}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 border border-slate-200 text-xs font-semibold text-[#176B57] disabled:opacity-40 transition-colors"
              title="Đổi toàn bộ danh sách món gợi ý phía dưới"
            >
              <ArrowLeftRight className="w-3.5 h-3.5" />
              Đổi món
              {activeOutput.totalBatches > 1 && (
                <span className="text-[10px] font-medium text-slate-500">
                  ({activeOutput.batchIndex + 1}/{activeOutput.totalBatches})
                </span>
              )}
            </button>
          )}
        </div>
      </div>

      {/* v0.5 Priority Lyna Products Suggestion Group at top of recommendations */}
      {profile && preferences && onSelectLynaAdd && onSelectLynaDetail && (
        <LynaProductSuggestionSection
          profile={profile}
          preferences={preferences}
          mealLabel={activeMeal?.label}
          usedTodayByProductId={getCombinedUsedTodayByProductId({
            date: diary?.date ?? '',
            diary,
            mealPlanDay,
          })}
          usedInMealByProductId={
            activeMeal
              ? getCombinedUsedInMealByProductId({
                  date: diary?.date ?? '',
                  mealType: activeMeal.mealType,
                  diary,
                  mealPlanDay,
                })
              : undefined
          }
          disabled={isLocked || !activeMeal}
          disabledReason={
            !activeMeal
              ? 'Không còn bữa ăn nào đang mở. Hãy mở lại hoặc khôi phục một bữa để thêm sản phẩm Lyna.'
              : isLocked
              ? 'Ngày này đã khóa hoặc là ngày tương lai.'
              : null
          }
          onSelectAdd={(prod, suggestedServings) => {
            if (activeMeal) onSelectLynaAdd(prod, activeMeal.mealType, suggestedServings);
          }}
          onSelectDetail={(prod) => onSelectLynaDetail(prod, activeMeal?.mealType ?? null)}
          onHideProduct={onHideLynaProduct}
          onToggleCollapseGlobal={onToggleHideLynaSuggestions}
          onResetHidden={onResetHiddenLynaProducts}
        />
      )}

      {actionError && (
        <div className="rounded-xl bg-[#C76C58]/10 border border-[#C76C58]/40 p-3 text-xs text-[#9a4635]">
          {actionError}
        </div>
      )}

      {activeOutput.hasIncompleteMacros && (
        <div className="rounded-xl bg-[#E5AD52]/10 border border-[#E5AD52]/40 p-3 text-xs text-[#8c5d12]">
          Lưu ý: Trong nhật ký có món ăn thiếu thông tin Macro ({activeOutput.incompleteMacroKcal} kcal chưa khai báo đạm/tinh bột/béo). Các gợi ý và lượng Macro còn lại dưới đây chỉ dựa trên phần đã biết, không phản ánh chính xác toàn bộ Macro đã tiêu thụ.
        </div>
      )}

      {activeOutput.limitNotice && (
        <div className="rounded-xl bg-[#F3F6F5] border border-slate-200 p-3.5 text-xs text-slate-700 leading-relaxed">
          {activeOutput.limitNotice}
        </div>
      )}

      {activeOutput.recommendations.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {activeOutput.recommendations.map((rec) => {
            const isPreviewing = previewFoodId === rec.foodId;
            const justAdded = addedFeedbackId === rec.foodId;

            return (
              <div
                key={`${activeOutput.batchIndex}-${rec.foodId}`}
                className="rounded-xl border border-slate-200/80 bg-[#F3F6F5]/60 p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase tracking-wider text-[#176B57]">
                        {rec.categoryLabel}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                        <h4 className="text-sm font-semibold text-slate-900">
                          {rec.foodName}
                        </h4>
                        {(() => {
                          const matchedFood =
                            allFoods?.find((f) => f.id === rec.foodId) ?? getFoodV2ById(rec.foodId);
                          if (!matchedFood) return null;
                          return (
                            <span
                              className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0"
                              style={{
                                color: FOOD_STATE_TEXT_COLORS[matchedFood.preparationState],
                                backgroundColor: FOOD_STATE_PILL_BG[matchedFood.preparationState],
                              }}
                            >
                              {FOOD_STATE_LABELS[matchedFood.preparationState]}
                            </span>
                          );
                        })()}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-xs font-bold text-[#176B57] whitespace-nowrap block">
                        {rec.suggestedWeightG} g
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-600 mt-1">{rec.reason}</p>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                    <span className="font-semibold text-slate-900">
                      {rec.nutrients.energyKcal} kcal
                    </span>
                    <span>· P {rec.nutrients.proteinG ?? 0}g</span>
                    <span>· C {rec.nutrients.carbohydrateG ?? 0}g</span>
                    <span>· L {rec.nutrients.fatG ?? 0}g</span>
                    <span className="text-[#176B57] font-medium">
                      (Đáp ứng ~{rec.coveragePercent}%{' '}
                      {activeOutput.mealRemaining ? 'calo bữa' : 'kcal còn lại'})
                    </span>
                  </div>

                  {isPreviewing && (
                    <div className="mt-2 rounded-lg bg-white border border-slate-200 p-2 text-[11px] text-slate-600">
                      Sau khi thêm dự kiến cả ngày còn:{' '}
                      <strong>
                        {activeOutput.remaining.kcal - rec.nutrients.energyKcal} kcal
                      </strong>{' '}
                      · P{' '}
                      <strong>
                        {Math.round(
                          (activeOutput.remaining.proteinG - (rec.nutrients.proteinG ?? 0)) * 10
                        ) / 10}
                        g
                      </strong>
                      {activeOutput.mealRemaining && (
                        <>
                          {' '}
                          · {activeOutput.mealRemaining.mealLabel} còn:{' '}
                          <strong>
                            {Math.max(
                              0,
                              activeOutput.mealRemaining.kcal - rec.nutrients.energyKcal
                            )}{' '}
                            kcal
                          </strong>
                        </>
                      )}
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200/60">
                  <button
                    type="button"
                    onClick={() =>
                      setPreviewFoodId(isPreviewing ? null : rec.foodId)
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white border border-slate-200 text-[11px] font-medium text-slate-600 hover:bg-slate-50"
                  >
                    <Eye className="w-3 h-3" />
                    Xem trước
                  </button>

                  <button
                    type="button"
                    disabled={isLocked || !activeMeal}
                    onClick={() => {
                      if (!activeMeal) return;
                      const res = onConfirmAdd({
                        mealType: activeMeal.mealType,
                        foodId: rec.foodId,
                        weightG: rec.suggestedWeightG,
                      });
                      if (res && !res.ok) {
                        setActionError(res.error ?? 'Không thể ghi món vào bữa đã đóng.');
                        return;
                      }
                      setActionError(null);
                      setAddedFeedbackId(rec.foodId);
                      setTimeout(() => setAddedFeedbackId(null), 1500);
                    }}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#176B57] text-white text-[11px] font-semibold hover:bg-[#135948] disabled:opacity-40"
                  >
                    {justAdded ? (
                      <>
                        <Check className="w-3 h-3" />
                        Đã thêm
                      </>
                    ) : (
                      <>
                        <Plus className="w-3 h-3" />
                        Đã ăn món này
                      </>
                    )}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
