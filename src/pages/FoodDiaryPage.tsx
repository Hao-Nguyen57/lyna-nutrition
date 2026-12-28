import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeftRight,
  CalendarRange,
  Check,
  ChevronDown,
  ChevronUp,
  Coffee,
  Plus,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Utensils,
} from 'lucide-react';
import { shiftDateString } from '../lib/diary/dateUtils';
import { DailyDiarySummary, MEAL_TYPE_LABELS } from '../lib/diary/diaryEngine';
import {
  rebalanceMealPercentages,
  resolveMealTypesForProfile,
  resolvePreferredSnacksForCount,
  SNACK_MEAL_SLOT_OPTIONS,
} from '../lib/nutrition/mealDistribution';
import { sumNutrients } from '../lib/diary/portionMath';
import {
  countCombinedDailyLynaServings,
  detectLynaAgeLimitExceedances,
  getCombinedUsedInMealByProductId,
  getCombinedUsedTodayByProductId,
  resolveDailyLynaAllowance,
  summarizeDailyFattyAcidsFromDiary,
} from '../lib/lyna/lynaProductEngine';
import {
  evaluateLowCalorieSnackPrompt,
  RecommendationOutput,
} from '../lib/diary/recommendationEngine';
import {
  CustomRecipe,
  DailyDiary,
  DailyInsightItem,
  EntryMethod,
  Meal,
  MealRedistribution,
  MealTypeId,
  RedistributionMode,
  UserFoodPreferences,
} from '../types/diary';
import { Food } from '../types/food';
import { LynaProduct } from '../types/lynaProduct';
import { MealPlan } from '../types/mealPlan';
import { MealDistributionResult } from '../types/meal';
import { SnackMealTypeId, UserProfile } from '../types/user';
import {
  BeverageTypeId,
  DailyHydrationLog,
  DailyHydrationSummary,
  HydrationGoalSettings,
} from '../types/hydration';
import { CalorieProgressRing } from '../components/diary/CalorieProgressRing';
import { DailyNutritionInsight } from '../components/diary/DailyNutritionInsight';
import { DateNavigator } from '../components/diary/DateNavigator';
import { FoodRecommendationCard } from '../components/diary/FoodRecommendationCard';
import { FoodSearchDialog } from '../components/diary/FoodSearchDialog';
import { MacroProgressCard } from '../components/diary/MacroProgressCard';
import { MealDiaryCard } from '../components/diary/MealDiaryCard';
import { MealRedistributionSummary } from '../components/diary/MealRedistributionSummary';
import { SkipMealModal } from '../components/diary/SkipMealModal';
import { HydrationTrackerCard } from '../components/hydration/HydrationTrackerCard';
import { LynaProductDetailModal } from '../components/lyna/LynaProductDetailModal';
import {
  ActiveMealOption,
  LynaProductPreviewModal,
} from '../components/lyna/LynaProductPreviewModal';
import { LYNA_PRODUCTS } from '../data/lynaProducts';

interface FoodDiaryPageProps {
  profile: UserProfile;
  todayStr: string;
  selectedDate: string;
  isSelectedDateFuture: boolean;
  diaries: Record<string, DailyDiary>;
  activeDiary: DailyDiary;
  activeRedistribution: MealRedistribution;
  activeSummary: DailyDiarySummary;
  activeInsights: DailyInsightItem[];
  activeRecommendations: RecommendationOutput;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences: UserFoodPreferences;
  macroDisplayMode: 'grams' | 'kcal' | 'percent';
  storageWarning: string | null;
  onSelectDate: (date: string) => void;
  onToggleComplete: () => void;
  onChangeMacroDisplayMode: (mode: 'grams' | 'kcal' | 'percent') => void;
  onOpenMacroAdjust?: () => void;
  hasMealPlan?: boolean;
  mealPlan?: MealPlan | null;
  mealPlanDurationDays?: number | null;
  onOpenMealPlanner?: (date?: string) => void;
  mealDistribution?: MealDistributionResult;
  onUpdateProfile?: (patch: Partial<UserProfile>) => void;
  autoExpandMealRatios?: boolean;
  onConsumeAutoExpandMealRatios?: () => void;
  onAddFood: (params: {
    mealType: MealTypeId;
    food: Food;
    weightG: number;
    quantity: number;
    portionId: string | null;
    portionLabel?: string;
    entryMethod: EntryMethod;
  }) => { ok: boolean; error?: string } | void;
  onAddLynaProduct: (params: {
    mealType: MealTypeId;
    product: LynaProduct;
    servings: number;
    mixingWaterMl?: number | null;
  }) => { ok: boolean; error?: string };
  onUpdateItemWeight: (
    mealType: MealTypeId,
    itemId: string,
    newWeightG: number,
    foodId: string
  ) => void;
  onUpdateLynaServings: (
    mealType: MealTypeId,
    itemId: string,
    newServings: number
  ) => { ok: boolean; error?: string } | void;
  onHideLynaProduct?: (productId: string) => void;
  onToggleHideLynaSuggestions?: () => void;
  onResetHiddenLynaProducts?: () => void;
  onRemoveItem: (mealType: MealTypeId, itemId: string) => void;
  onDuplicateItem?: (mealType: MealTypeId, itemId: string) => void;
  onCopyMealPrevDay: (mealType: MealTypeId) => boolean;
  onSkipMeal: (
    mealType: MealTypeId,
    mode: RedistributionMode,
    skipReason?: string,
    customPercentages?: Record<string, number> | null
  ) => void;
  onRestoreMeal: (mealType: MealTypeId) => void;
  onCompleteMeal: (mealType: MealTypeId) => void;
  onChangeRedistributionMode: (
    mode: RedistributionMode,
    customPercentages?: Record<string, number> | null
  ) => void;
  onAddSnackMeal: (snackType: MealTypeId) => void;
  onApplyRecommendationToPlan: (params: {
    mealType: MealTypeId;
    foodId: string;
    weightG: number;
  }) => void;
  onRemovePlannedItem: (mealType: MealTypeId, itemId: string) => void;
  onConfirmPlannedItem: (mealType: MealTypeId, itemId: string) => void;
  onPreviewSkipMeal: (
    mealType: MealTypeId,
    mode: RedistributionMode,
    customPercentages?: Record<string, number> | null
  ) => MealRedistribution;
  onToggleFavorite: (foodId: string) => void;
  onSaveCustomFood: (food: Food) => void;
  onSaveRecipe: (recipe: CustomRecipe) => void;
  onDeleteRecipe: (recipeId: string) => void;
  // v0.3 Hydration props
  timezone: string;
  hydrationLogs: Record<string, DailyHydrationLog>;
  activeHydrationLog: DailyHydrationLog;
  activeHydrationSummary: DailyHydrationSummary;
  hydrationSettings: HydrationGoalSettings;
  onUpdateHydrationSettings: (next: HydrationGoalSettings) => void;
  onAddHydrationEntry: (params: {
    volumeMl: number;
    time?: string;
    beverageType: BeverageTypeId;
    label?: string;
    notes?: string;
    alsoLogToMealType?: MealTypeId | null;
    allowRapidDuplicate?: boolean;
  }) => { ok: boolean; error?: string };
  onUpdateHydrationEntry: (
    entryId: string,
    patch: {
      volumeMl?: number;
      time?: string;
      beverageType?: BeverageTypeId;
      label?: string;
      notes?: string;
    }
  ) => { ok: boolean; error?: string };
  onRemoveHydrationEntry: (entryId: string, alsoRemoveLinkedMealItem?: boolean) => void;
  onLinkExistingMealItemToHydration: (
    mealType: MealTypeId,
    itemId: string
  ) => { ok: boolean; error?: string };
}

export const FoodDiaryPage: React.FC<FoodDiaryPageProps> = ({
  profile,
  todayStr,
  selectedDate,
  isSelectedDateFuture,
  diaries,
  activeDiary,
  activeRedistribution,
  activeSummary,
  activeInsights,
  activeRecommendations,
  allFoods,
  customRecipes,
  preferences,
  macroDisplayMode,
  storageWarning,
  onSelectDate,
  onToggleComplete,
  onChangeMacroDisplayMode,
  onOpenMacroAdjust,
  hasMealPlan = false,
  mealPlan = null,
  mealPlanDurationDays = null,
  onOpenMealPlanner,
  mealDistribution,
  onUpdateProfile,
  autoExpandMealRatios = false,
  onConsumeAutoExpandMealRatios,
  onAddFood,
  onAddLynaProduct,
  onUpdateItemWeight,
  onUpdateLynaServings,
  onHideLynaProduct,
  onToggleHideLynaSuggestions,
  onResetHiddenLynaProducts,
  onRemoveItem,
  onDuplicateItem,
  onCopyMealPrevDay,
  onSkipMeal,
  onRestoreMeal,
  onCompleteMeal,
  onChangeRedistributionMode,
  onAddSnackMeal,
  onApplyRecommendationToPlan,
  onRemovePlannedItem,
  onConfirmPlannedItem,
  onPreviewSkipMeal,
  onToggleFavorite,
  onSaveCustomFood,
  onSaveRecipe,
  onDeleteRecipe,
  timezone,
  hydrationLogs,
  activeHydrationLog,
  activeHydrationSummary,
  hydrationSettings,
  onUpdateHydrationSettings,
  onAddHydrationEntry,
  onUpdateHydrationEntry,
  onRemoveHydrationEntry,
  onLinkExistingMealItemToHydration,
}) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const [targetMeal, setTargetMeal] = useState<MealTypeId>('breakfast');
  const [skippingMeal, setSkippingMeal] = useState<Meal | null>(null);
  const [showSnackSuggestions, setShowSnackSuggestions] = useState(false);
  const [snackBatchIndex, setSnackBatchIndex] = useState(0);
  const [snackAddedId, setSnackAddedId] = useState<string | null>(null);
  const [lynaPickerMeal, setLynaPickerMeal] = useState<MealTypeId | null>(null);
  const [lynaDetailTarget, setLynaDetailTarget] = useState<{
    product: LynaProduct;
    mealType: MealTypeId | null;
  } | null>(null);
  const [lynaPreviewTarget, setLynaPreviewTarget] = useState<{
    product: LynaProduct;
    mealType: MealTypeId;
    initialServings?: number;
  } | null>(null);
  const [lynaToast, setLynaToast] = useState<string | null>(null);
  const [showMealRatioSliders, setShowMealRatioSliders] = useState<boolean>(autoExpandMealRatios);

  React.useEffect(() => {
    if (autoExpandMealRatios) {
      setShowMealRatioSliders(true);
      onConsumeAutoExpandMealRatios?.();
    }
  }, [autoExpandMealRatios, onConsumeAutoExpandMealRatios]);

  const prevDateStr = shiftDateString(selectedDate, -1);
  const prevDiary = diaries[prevDateStr];

  const lowCalorieSnackPrompt = useMemo(
    () =>
      evaluateLowCalorieSnackPrompt({
        diary: activeDiary,
        summary: activeSummary,
        allFoods,
        preferences,
        batchIndex: snackBatchIndex,
      }),
    [activeDiary, activeSummary, allFoods, preferences, snackBatchIndex]
  );

  const handleOpenAdd = (mealType: MealTypeId) => {
    if (isSelectedDateFuture) return;
    setTargetMeal(mealType);
    setDialogOpen(true);
  };

  const handleConfirmRecommendation = (params: {
    mealType: MealTypeId;
    foodId: string;
    weightG: number;
  }): { ok: boolean; error?: string } => {
    const food = allFoods.find((f) => f.id === params.foodId);
    if (!food) return { ok: false, error: 'Không tìm thấy thực phẩm.' };
    const res = onAddFood({
      mealType: params.mealType,
      food,
      weightG: params.weightG,
      quantity: params.weightG,
      portionId: null,
      entryMethod: 'recommendation',
    });
    return res ?? { ok: true };
  };

  const target = activeDiary.nutritionTargetSnapshot;
  const isDayLocked = isSelectedDateFuture || activeDiary.isComplete;

  const diaryMealOptions: ActiveMealOption[] = useMemo(
    () =>
      activeDiary.meals
        .filter((m) => !m.archivedFromSchedule)
        .map((m) => ({
          mealType: m.mealType,
          label: m.label,
          isSkipped: m.status === 'SKIPPED',
          isCompleted: m.status === 'COMPLETED',
          currentTotals: sumNutrients(m.items.map((it) => it.nutrientsSnapshot)).totals,
        })),
    [activeDiary.meals]
  );

  const diaryFattyAcids = useMemo(
    () => summarizeDailyFattyAcidsFromDiary(activeDiary),
    [activeDiary]
  );

  const mealPlanDayForDate = useMemo(
    () => mealPlan?.days.find((d) => d.date === selectedDate) ?? null,
    [mealPlan, selectedDate]
  );

  const combinedUsedTodayByProductId = useMemo(
    () =>
      getCombinedUsedTodayByProductId({
        date: selectedDate,
        diary: activeDiary,
        mealPlanDay: mealPlanDayForDate,
      }),
    [selectedDate, activeDiary, mealPlanDayForDate]
  );

  const lynaSameDayUsage = lynaPreviewTarget
    ? countCombinedDailyLynaServings({
        date: selectedDate,
        productId: lynaPreviewTarget.product.id,
        diary: activeDiary,
        mealPlanDay: mealPlanDayForDate,
      })
    : {
        totalServings: 0,
        diaryLoggedServings: 0,
        unlinkedPlannedServings: 0,
        mealLabels: [],
        byMealType: {},
      };

  const combinedUsedInPickerMeal = useMemo(
    () =>
      lynaPickerMeal
        ? getCombinedUsedInMealByProductId({
            date: selectedDate,
            mealType: lynaPickerMeal,
            diary: activeDiary,
            mealPlanDay: mealPlanDayForDate,
          })
        : null,
    [lynaPickerMeal, selectedDate, activeDiary, mealPlanDayForDate]
  );

  const combinedUsedInDialogMeal = useMemo(
    () =>
      dialogOpen
        ? getCombinedUsedInMealByProductId({
            date: selectedDate,
            mealType: targetMeal,
            diary: activeDiary,
            mealPlanDay: mealPlanDayForDate,
          })
        : null,
    [dialogOpen, targetMeal, selectedDate, activeDiary, mealPlanDayForDate]
  );

  const lynaAgeExceedances = useMemo(
    () =>
      detectLynaAgeLimitExceedances({
        age: profile.age,
        diary: activeDiary,
        mealPlanDay: mealPlanDayForDate,
      }),
    [profile.age, activeDiary, mealPlanDayForDate]
  );

  return (
    <div className="space-y-6 pb-14 lg:pb-0">
      {lynaAgeExceedances.length > 0 && (
        <div
          data-testid="lyna-age-exceedance-warning"
          className="rounded-2xl border border-[#C76C58]/50 bg-[#C76C58]/10 p-4 flex items-start gap-2.5 text-xs text-[#9a4635]"
        >
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="font-bold">
              Cảnh báo sản phẩm Lyna vượt giới hạn theo độ tuổi hồ sơ hiện tại ({profile.age} tuổi):
            </p>
            {lynaAgeExceedances.map((ex) => (
              <p key={ex.product.id}>{ex.message}</p>
            ))}
          </div>
        </div>
      )}

      {storageWarning && (
        <div className="rounded-2xl border border-[#C76C58]/40 bg-[#C76C58]/10 p-4 flex items-center gap-2.5 text-xs text-[#9a4635]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{storageWarning}</span>
        </div>
      )}

      {lynaToast && (
        <div
          role="status"
          className="rounded-2xl border border-[#54A987]/40 bg-[#54A987]/15 px-4 py-3 text-xs font-semibold text-[#176B57] flex items-center justify-between gap-2"
        >
          <span className="inline-flex items-center gap-2">
            <Check className="w-4 h-4 shrink-0" />
            {lynaToast}
          </span>
          <button
            type="button"
            onClick={() => setLynaToast(null)}
            className="text-[11px] underline"
          >
            Đóng
          </button>
        </div>
      )}

      <DateNavigator
        selectedDate={selectedDate}
        todayStr={todayStr}
        isComplete={activeDiary.isComplete}
        isFuture={isSelectedDateFuture}
        onSelectDate={onSelectDate}
        onToggleComplete={onToggleComplete}
      />

      {/* Meal Count & Snack Time-Slot Selector + Ratio Customizer */}
      {onUpdateProfile && (
        <div
          id="diary-meal-settings-section"
          className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3.5 no-print scroll-mt-20"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
                <Utensils className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Chọn số lượng bữa ăn &amp; Bữa phụ
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Chọn 3–6 bữa/ngày và buổi ăn phụ (Áp dụng ngay cho Nhật ký hôm nay).
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {([3, 4, 5, 6] as const).map((cnt) => {
                const active = profile.mealsPerDay === cnt;
                return (
                  <button
                    key={cnt}
                    type="button"
                    disabled={isDayLocked}
                    onClick={() => {
                      if (cnt === profile.mealsPerDay) return;
                      const nextSnacks = resolvePreferredSnacksForCount(
                        cnt,
                        profile.preferredSnackMealTypes
                      );
                      onUpdateProfile({
                        mealsPerDay: cnt,
                        preferredSnackMealTypes: nextSnacks,
                        mealEnergyPercentages: null,
                      });
                    }}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors disabled:opacity-50 ${
                      active
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-[#F3F6F5] text-slate-700 border-transparent hover:border-[#72B5A0]'
                    }`}
                  >
                    {cnt} bữa
                  </button>
                );
              })}

              {mealDistribution && (
                <button
                  type="button"
                  onClick={() => setShowMealRatioSliders((v) => !v)}
                  aria-expanded={showMealRatioSliders}
                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-[#F3F6F5] text-xs font-semibold text-[#176B57] transition-colors ml-1"
                >
                  <SlidersHorizontal className="w-3.5 h-3.5" />
                  <span>Tùy chỉnh tỷ lệ</span>
                  {showMealRatioSliders ? (
                    <ChevronUp className="w-3.5 h-3.5" />
                  ) : (
                    <ChevronDown className="w-3.5 h-3.5" />
                  )}
                </button>
              )}
            </div>
          </div>

          {/* Snack time-slot selector when mealsPerDay >= 4 */}
          {profile.mealsPerDay >= 4 && (() => {
            const neededSnacks = profile.mealsPerDay - 3;
            const activeSnacks = resolvePreferredSnacksForCount(
              profile.mealsPerDay,
              profile.preferredSnackMealTypes
            );
            const handleSelectSnack = (snackId: SnackMealTypeId) => {
              if (isDayLocked) return;
              if (neededSnacks === 3) return;
              if (activeSnacks.includes(snackId)) return;
              if (neededSnacks === 1) {
                onUpdateProfile({
                  preferredSnackMealTypes: [snackId],
                  mealEnergyPercentages: null,
                });
                return;
              }
              // neededSnacks === 2: keep 2 chosen snacks seamlessly
              const nextSnacks = [...activeSnacks.slice(-(neededSnacks - 1)), snackId];
              onUpdateProfile({
                preferredSnackMealTypes: nextSnacks,
                mealEnergyPercentages: null,
              });
            };

            return (
              <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2.5">
                <span className="text-xs font-medium text-slate-600">
                  {neededSnacks === 3
                    ? 'Buổi ăn phụ (đang bật cả 3 buổi):'
                    : `Tùy chọn buổi ăn phụ (chọn ${neededSnacks} buổi):`}
                </span>
                <div className="flex flex-wrap items-center gap-1.5">
                  {SNACK_MEAL_SLOT_OPTIONS.map((opt) => {
                    const selected = activeSnacks.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isDayLocked || neededSnacks === 3}
                        aria-pressed={selected}
                        onClick={() => handleSelectSnack(opt.id)}
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors disabled:opacity-70 ${
                          selected
                            ? 'bg-[#176B57]/12 text-[#176B57] border-[#176B57]/40'
                            : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                        }`}
                      >
                        {selected && <Check className="w-3 h-3 shrink-0" />}
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })()}

          {/* Optional meal energy percentage sliders */}
          {showMealRatioSliders && mealDistribution && (
            <div className="pt-3 border-t border-slate-100 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs text-slate-500">
                  Tổng tỷ lệ các bữa luôn cân bằng 100% ({mealDistribution.totalKcal} kcal/ngày).
                  {resolveMealTypesForProfile(profile.mealsPerDay, profile.preferredSnackMealTypes).length} bữa đang bật.
                </span>
                <button
                  type="button"
                  disabled={isDayLocked}
                  onClick={() => onUpdateProfile({ mealEnergyPercentages: null })}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                  title="Đặt lại tỷ lệ bữa mặc định"
                >
                  <RotateCcw className="w-3 h-3" />
                  Đặt lại mặc định
                </button>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {mealDistribution.meals.map((m, idx) => (
                  <div key={m.id} className="rounded-xl bg-[#F3F6F5] p-3">
                    <div className="flex items-center justify-between text-xs font-semibold text-slate-800 mb-1.5">
                      <span>{m.label}</span>
                      <span className="text-[#176B57]">
                        {m.percentage}% ({m.targetKcal} kcal)
                      </span>
                    </div>
                    <input
                      type="range"
                      min={5}
                      max={60}
                      disabled={isDayLocked}
                      value={m.percentage}
                      onChange={(e) => {
                        const cur = mealDistribution.meals.map((x) => x.percentage);
                        onUpdateProfile({
                          mealEnergyPercentages: rebalanceMealPercentages(
                            cur,
                            idx,
                            Number(e.target.value)
                          ),
                        });
                      }}
                      className="w-full h-1.5 rounded-lg cursor-pointer disabled:opacity-50"
                      aria-label={`Tỷ lệ năng lượng ${m.label}`}
                    />
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {onOpenMealPlanner && (
        <div className="bg-white rounded-2xl border border-slate-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2.5 no-print">
          <div className="flex items-center gap-2 text-xs text-slate-600">
            <CalendarRange className="w-4 h-4 text-[#176B57] shrink-0" />
            <span>
              {hasMealPlan
                ? `Đang có thực đơn ${mealPlanDurationDays ?? 7} ngày. Bạn có thể chuyển nhanh để xem kế hoạch bữa ăn hoặc xác nhận món đã ăn.`
                : 'Chưa có thực đơn? Tạo kế hoạch ăn uống 7, 14 hoặc 30 ngày cá nhân hóa theo mục tiêu calo & Macro hiện tại.'}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onOpenMealPlanner(selectedDate)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B57]/10 hover:bg-[#176B57]/15 border border-[#176B57]/25 text-xs font-semibold text-[#176B57] transition-colors shrink-0"
          >
            <CalendarRange className="w-3.5 h-3.5" />
            {hasMealPlan
              ? `Mở Thực đơn ${mealPlanDurationDays ?? 7} ngày →`
              : 'Tạo Thực đơn (7/14/30 ngày) →'}
          </button>
        </div>
      )}

      {isSelectedDateFuture && (
        <div className="rounded-2xl border border-[#E5AD52]/50 bg-[#E5AD52]/10 p-4 text-xs sm:text-sm text-[#8c5d12]">
          Không hỗ trợ nhập món ăn thực tế cho ngày tương lai. Vui lòng chọn ngày hôm nay hoặc các ngày trước đó.
        </div>
      )}

      {/* Requirement 5: Low-calorie 20–30% daily deficit snack suggestion or manual food pick */}
      {!isDayLocked && lowCalorieSnackPrompt.shouldSuggest && (
        <div className="rounded-2xl border border-[#E5AD52]/60 bg-white p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[#E5AD52]/20 text-[#9c6d1b] flex items-center justify-center shrink-0">
                <Coffee className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-slate-900">
                  Tổng calo hôm nay đang thấp hơn mục tiêu {lowCalorieSnackPrompt.deficitPct}% (còn thiếu{' '}
                  {lowCalorieSnackPrompt.deficitKcal} kcal)
                </h3>
                {lowCalorieSnackPrompt.snackAvailability === 'all_snacks_closed' ? (
                  <p className="text-xs text-slate-600 mt-0.5">
                    Tất cả các bữa phụ trong ngày đều đang ở trạng thái <strong>đã bỏ</strong> hoặc{' '}
                    <strong>đã hoàn thành</strong>. Hãy mở lại một bữa phụ bên dưới nếu bạn muốn bổ sung món nhẹ.
                  </p>
                ) : lowCalorieSnackPrompt.snackAvailability === 'open_snack' &&
                  lowCalorieSnackPrompt.snackBudgetKcal <= 0 ? (
                  <p className="text-xs text-slate-600 mt-0.5">
                    <strong>{lowCalorieSnackPrompt.recommendedSnackMealLabel}</strong> đã đạt mục tiêu kcal đang áp dụng (
                    {lowCalorieSnackPrompt.snackMealConsumedKcal ?? 0} /{' '}
                    {lowCalorieSnackPrompt.snackMealTargetKcal ?? 0} kcal, còn 0 kcal), không gợi ý thêm món vào bữa này.
                  </p>
                ) : (
                  <p className="text-xs text-slate-600 mt-0.5">
                    Bạn có thể bổ sung một{' '}
                    <strong>{lowCalorieSnackPrompt.recommendedSnackMealLabel}</strong>{' '}
                    {lowCalorieSnackPrompt.snackAvailability === 'creatable_snack'
                      ? '(sẽ tự tạo bữa phụ mới khi thêm món) '
                      : `(ngân sách còn ${lowCalorieSnackPrompt.snackBudgetKcal} kcal theo phân bổ bữa) `}
                    nhẹ phù hợp với phần năng lượng còn lại, hoặc tự chọn món ăn theo ý muốn.
                  </p>
                )}
              </div>
            </div>

            {lowCalorieSnackPrompt.snackAvailability === 'all_snacks_closed' ? (
              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                {lowCalorieSnackPrompt.closedSnackMeals.map((cm) => (
                  <button
                    key={cm.mealType}
                    type="button"
                    onClick={() => onRestoreMeal(cm.mealType)}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 border border-slate-200 text-xs font-semibold text-[#176B57] transition-colors"
                  >
                    Mở lại {cm.label}
                  </button>
                ))}
              </div>
            ) : (
              lowCalorieSnackPrompt.recommendedSnackMealType &&
              lowCalorieSnackPrompt.snackBudgetKcal > 0 && (
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setShowSnackSuggestions((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {showSnackSuggestions ? 'Ẩn đề xuất bữa phụ' : 'Đề xuất bữa phụ phù hợp'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      lowCalorieSnackPrompt.recommendedSnackMealType &&
                      handleOpenAdd(lowCalorieSnackPrompt.recommendedSnackMealType)
                    }
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 border border-slate-200 text-xs font-semibold text-[#176B57] transition-colors"
                  >
                    <Search className="w-3.5 h-3.5" />
                    Tự chọn món
                  </button>
                </div>
              )
            )}
          </div>

          {showSnackSuggestions &&
            lowCalorieSnackPrompt.snackAvailability !== 'all_snacks_closed' &&
            lowCalorieSnackPrompt.recommendedSnackMealType &&
            lowCalorieSnackPrompt.snackBudgetKcal > 0 &&
            lowCalorieSnackPrompt.snackOutput && (
            <div className="pt-3 border-t border-slate-100 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-slate-600">
                  Gợi ý món nhẹ phù hợp cho{' '}
                  <strong className="text-[#176B57]">
                    {lowCalorieSnackPrompt.recommendedSnackMealLabel}
                  </strong>{' '}
                  (ngân sách <strong>{lowCalorieSnackPrompt.snackBudgetKcal} kcal</strong>
                  {lowCalorieSnackPrompt.snackAvailability === 'open_snack' &&
                  lowCalorieSnackPrompt.snackBudgetKcal !== lowCalorieSnackPrompt.deficitKcal
                    ? ` · cả ngày còn ${lowCalorieSnackPrompt.deficitKcal} kcal`
                    : ''}
                  ):
                </span>
                {lowCalorieSnackPrompt.snackOutput.totalBatches > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      setSnackBatchIndex(
                        (prev) =>
                          (prev + 1) % (lowCalorieSnackPrompt.snackOutput?.totalBatches ?? 1)
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 border border-slate-200 text-xs font-semibold text-[#176B57]"
                  >
                    <ArrowLeftRight className="w-3.5 h-3.5" />
                    Đổi món ({lowCalorieSnackPrompt.snackOutput.batchIndex + 1}/
                    {lowCalorieSnackPrompt.snackOutput.totalBatches})
                  </button>
                )}
              </div>

              {lowCalorieSnackPrompt.snackOutput.recommendations.length === 0 ? (
                <p className="text-xs text-slate-500">
                  {lowCalorieSnackPrompt.snackOutput.limitNotice ??
                    'Chưa tìm thấy món bữa phụ phù hợp với ràng buộc hiện tại. Bạn có thể bấm "Tự chọn món".'}
                </p>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {lowCalorieSnackPrompt.snackOutput.recommendations.map((rec) => {
                    const justAdded = snackAddedId === rec.foodId;
                    return (
                      <div
                        key={`snack-${lowCalorieSnackPrompt.snackOutput?.batchIndex}-${rec.foodId}`}
                        className="rounded-xl border border-slate-200/80 bg-[#F3F6F5]/60 p-3 flex flex-col justify-between gap-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="text-[10px] font-semibold uppercase tracking-wider text-[#176B57]">
                              {rec.categoryLabel}
                            </span>
                            <h4 className="text-xs sm:text-sm font-semibold text-slate-900">
                              {rec.foodName}
                            </h4>
                            <p className="text-[11px] text-slate-600 mt-0.5">{rec.reason}</p>
                          </div>
                          <div className="text-right shrink-0">
                            <span className="text-xs font-bold text-[#176B57] block">
                              {rec.suggestedWeightG} g
                            </span>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60">
                          <span className="text-[11px] text-slate-700">
                            <strong>{rec.nutrients.energyKcal} kcal</strong> · P{' '}
                            {rec.nutrients.proteinG ?? 0}g · C {rec.nutrients.carbohydrateG ?? 0}g · L{' '}
                            {rec.nutrients.fatG ?? 0}g
                          </span>
                          <button
                            type="button"
                            onClick={() => {
                              if (!lowCalorieSnackPrompt.recommendedSnackMealType) return;
                              const res = handleConfirmRecommendation({
                                mealType: lowCalorieSnackPrompt.recommendedSnackMealType,
                                foodId: rec.foodId,
                                weightG: rec.suggestedWeightG,
                              });
                              if (res.ok) {
                                setSnackAddedId(rec.foodId);
                                setTimeout(() => setSnackAddedId(null), 1500);
                              }
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#176B57] hover:bg-[#135948] text-white text-[11px] font-semibold"
                          >
                            {justAdded ? (
                              <>
                                <Check className="w-3 h-3" />
                                Đã thêm
                              </>
                            ) : (
                              <>
                                <Plus className="w-3 h-3" />
                                Thêm vào {lowCalorieSnackPrompt.recommendedSnackMealLabel}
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
          )}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left column: Calorie Ring, Macro Progress, Insights */}
        <div className="lg:col-span-5 space-y-4">
          <CalorieProgressRing
            targetKcal={target.targetEnergy}
            consumedKcal={activeSummary.consumed.energyKcal}
            tdeeKcal={target.tdee}
            remainingKcal={activeSummary.remainingKcal}
            completionPct={activeSummary.energyCompletionPct}
            status={activeSummary.status}
            statusLabel={activeSummary.statusLabel}
          />

          <div id="macro-progress-section" className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div className="flex items-center gap-2">
              <span className="text-xs font-semibold text-slate-700">Tiến độ Macro</span>
              {onOpenMacroAdjust && (
                <button
                  type="button"
                  onClick={onOpenMacroAdjust}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:border-[#176B57] text-[11px] font-semibold text-[#176B57] transition-colors"
                  title="Chuyển sang Điều chỉnh tỷ lệ Macro"
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  Điều chỉnh tỷ lệ Macro
                </button>
              )}
            </div>
            <div className="inline-flex rounded-xl bg-white border border-slate-200 p-0.5 text-[11px]">
              {(
                [
                  { id: 'grams', label: 'Gram' },
                  { id: 'kcal', label: 'Kcal' },
                  { id: 'percent', label: '%' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => onChangeMacroDisplayMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-medium ${
                    macroDisplayMode === m.id
                      ? 'bg-[#176B57] text-white'
                      : 'text-slate-600'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-3">
            <MacroProgressCard
              title="Protein (Chất đạm)"
              color="#4D86C5"
              targetG={target.proteinTarget}
              consumedG={activeSummary.consumed.proteinG}
              kcalPerGram={4}
              displayMode={macroDisplayMode}
              totalTargetKcal={target.targetEnergy}
              isApproximate={activeSummary.incompleteMacroFields.protein}
            />
            <MacroProgressCard
              title="Carbohydrate (Tinh bột)"
              color="#54A987"
              targetG={target.carbohydrateTarget}
              consumedG={activeSummary.consumed.carbohydrateG}
              kcalPerGram={4}
              displayMode={macroDisplayMode}
              totalTargetKcal={target.targetEnergy}
              isApproximate={activeSummary.incompleteMacroFields.carbohydrate}
            />
            <MacroProgressCard
              title="Lipid (Chất béo)"
              color="#DDA649"
              targetG={target.fatTarget}
              consumedG={activeSummary.consumed.fatG}
              kcalPerGram={9}
              displayMode={macroDisplayMode}
              totalTargetKcal={target.targetEnergy}
              isApproximate={activeSummary.incompleteMacroFields.fat}
            />
          </div>

          <DailyNutritionInsight insights={activeInsights} />
        </div>

        {/* Right column: Meals */}
        <div className="lg:col-span-7 space-y-4">
          {activeDiary.meals.map((meal) => {
            const hasPrevItems = Boolean(
              prevDiary?.meals.find((m) => m.mealType === meal.mealType)?.items.length
            );
            return (
              <MealDiaryCard
                key={meal.mealType}
                meal={meal}
                isLocked={isDayLocked}
                canCopyPrevDay={hasPrevItems}
                onAddFood={handleOpenAdd}
                onAddLynaProduct={(mt) => {
                  if (!isDayLocked) setLynaPickerMeal(mt);
                }}
                onUpdateWeight={onUpdateItemWeight}
                onUpdateLynaServings={onUpdateLynaServings}
                onRemoveItem={onRemoveItem}
                onDuplicateItem={onDuplicateItem}
                onCopyPrevDay={onCopyMealPrevDay}
                onRequestSkip={(m) => setSkippingMeal(m)}
                onRestoreMeal={onRestoreMeal}
                onCompleteMeal={onCompleteMeal}
                onConfirmPlannedItem={onConfirmPlannedItem}
                onRemovePlannedItem={onRemovePlannedItem}
              />
            );
          })}
        </div>
      </div>

      {/* Smart Meal Redistribution Summary & Per-Meal Smart Recommendations */}
      <MealRedistributionSummary
        diary={activeDiary}
        redistribution={activeRedistribution}
        isLocked={isDayLocked}
        onChangeMode={onChangeRedistributionMode}
        onAddSnackMeal={onAddSnackMeal}
        onApplyToPlan={onApplyRecommendationToPlan}
        onConfirmEaten={handleConfirmRecommendation}
      />

      {/* Overall Smart Food Recommendation (Lyna products prioritized first + open meals ONLY) */}
      <FoodRecommendationCard
        output={activeRecommendations}
        profile={profile}
        diary={activeDiary}
        mealPlanDay={mealPlanDayForDate}
        summary={activeSummary}
        allFoods={allFoods}
        preferences={preferences}
        meals={activeDiary.meals.filter(
          (m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS'
        )}
        isLocked={isDayLocked || activeRedistribution.isDayEndedNoMealsLeft}
        onConfirmAdd={handleConfirmRecommendation}
        onSelectLynaAdd={(product, mealType, initialServings) =>
          setLynaPreviewTarget({ product, mealType, initialServings })
        }
        onSelectLynaDetail={(product, mealType) => setLynaDetailTarget({ product, mealType })}
        onHideLynaProduct={onHideLynaProduct}
        onToggleHideLynaSuggestions={onToggleHideLynaSuggestions}
        onResetHiddenLynaProducts={onResetHiddenLynaProducts}
      />

      {/* v0.3 Hydration Diary & Drink Linking (moved to bottom below Food Recommendations) */}
      <HydrationTrackerCard
        log={activeHydrationLog}
        summary={activeHydrationSummary}
        diary={activeDiary}
        allFoods={allFoods}
        hydrationLogs={hydrationLogs}
        settings={hydrationSettings}
        isLocked={isDayLocked}
        isToday={selectedDate === todayStr}
        timezone={timezone}
        onUpdateSettings={onUpdateHydrationSettings}
        onAddEntry={onAddHydrationEntry}
        onUpdateEntry={onUpdateHydrationEntry}
        onRemoveEntry={onRemoveHydrationEntry}
        onLinkExistingMealItem={onLinkExistingMealItemToHydration}
      />

      {/* Mobile Floating Quick-Add Button */}
      {!isDayLocked && !activeRedistribution.isDayEndedNoMealsLeft && (
        <button
          type="button"
          onClick={() => {
            const nextEligible =
              activeDiary.meals.find(
                (m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS'
              )?.mealType ?? 'breakfast';
            handleOpenAdd(nextEligible);
          }}
          className="lg:hidden fixed right-3 bottom-16 z-20 inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-full bg-[#176B57] text-white text-xs font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Thêm món
        </button>
      )}

      <SkipMealModal
        meal={skippingMeal}
        onClose={() => setSkippingMeal(null)}
        onPreview={onPreviewSkipMeal}
        onConfirmSkip={onSkipMeal}
      />

      <FoodSearchDialog
        isOpen={dialogOpen}
        targetMealType={targetMeal}
        allFoods={allFoods}
        customRecipes={customRecipes}
        favoriteFoodIds={preferences.favoriteFoodIds}
        recentFoodIds={preferences.recentFoodIds}
        preferences={preferences}
        lynaProducts={LYNA_PRODUCTS}
        profile={profile}
        combinedUsedTodayByProductId={combinedUsedTodayByProductId}
        combinedUsedInMealByProductId={combinedUsedInDialogMeal}
        onSelectLynaProduct={(prod, mealType) => {
          setDialogOpen(false);
          const usedToday = combinedUsedTodayByProductId[prod.id] ?? 0;
          const usedInMeal = combinedUsedInDialogMeal?.[prod.id] ?? 0;
          const allowance = resolveDailyLynaAllowance(
            prod,
            profile.age,
            usedToday,
            usedInMeal
          );
          setLynaPreviewTarget({
            product: prod,
            mealType,
            initialServings: allowance.suggestedServingsForNextMeal,
          });
        }}
        onClose={() => setDialogOpen(false)}
        onToggleFavorite={onToggleFavorite}
        onAddFood={onAddFood}
        onSaveCustomFood={onSaveCustomFood}
        onSaveRecipe={onSaveRecipe}
        onDeleteRecipe={onDeleteRecipe}
      />

      {/* Quick picker modal when user clicks "+ Thêm sản phẩm Lyna" on a specific diary meal */}
      {lynaPickerMeal && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          onClick={() => setLynaPickerMeal(null)}
          role="dialog"
          aria-modal="true"
          aria-label="Chọn sản phẩm Lyna để thêm vào bữa"
        >
          <div
            className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-2xl shadow-xl p-4 sm:p-5 space-y-3"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Chọn sản phẩm Lyna — {MEAL_TYPE_LABELS[lynaPickerMeal]}
                </h3>
                <p className="text-xs text-slate-500">
                  Xem trước dinh dưỡng, hướng dẫn dùng và xác nhận trước khi ghi vào nhật ký.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLynaPickerMeal(null)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 text-xs font-semibold text-slate-600"
              >
                Đóng
              </button>
            </div>
            <div className="space-y-2">
              {LYNA_PRODUCTS.map((prod) => {
                const usedToday = combinedUsedTodayByProductId[prod.id] ?? 0;
                const usedInMeal = combinedUsedInPickerMeal?.[prod.id] ?? 0;
                const allowance = resolveDailyLynaAllowance(
                  prod,
                  profile.age,
                  usedToday,
                  usedInMeal
                );
                const blockedByLimit =
                  !allowance.eligibleByAge ||
                  allowance.isDailyMaxReached ||
                  allowance.isMealMaxReached;
                return (
                  <div
                    key={prod.id}
                    className="rounded-xl border border-slate-200/80 bg-[#F3F8F6]/60 p-3 flex items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {prod.imageUrl && (
                        <img
                          src={prod.imageUrl}
                          alt={prod.imageCaption}
                          className="w-10 h-10 rounded-lg object-cover border border-slate-200 bg-white shrink-0"
                        />
                      )}
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 truncate">
                          {prod.name}
                        </p>
                        <p className="text-[11px] text-slate-600 truncate">
                          {!allowance.eligibleByAge
                            ? allowance.doseDescription
                            : allowance.isDailyMaxReached
                            ? `Đã đủ ${allowance.usedTodayServings.toLocaleString('vi-VN')}/${allowance.maxDailyServings.toLocaleString('vi-VN')} ${prod.servingUnitShort}/ngày`
                            : allowance.isMealMaxReached
                            ? `Đã đủ ${allowance.usedInMealServings.toLocaleString('vi-VN')}/${allowance.perDoseServings.toLocaleString('vi-VN')} ${prod.servingUnitShort} cho ${MEAL_TYPE_LABELS[lynaPickerMeal]} · Còn ${allowance.remainingServings.toLocaleString('vi-VN')}/${allowance.maxDailyServings.toLocaleString('vi-VN')} ${prod.servingUnitShort} cho bữa khác`
                            : `Còn ${allowance.remainingInMealServings.toLocaleString('vi-VN')}/${allowance.perDoseServings.toLocaleString('vi-VN')} ${prod.servingUnitShort} cho bữa này · Còn ${allowance.remainingServings.toLocaleString('vi-VN')}/${allowance.maxDailyServings.toLocaleString('vi-VN')} ${prod.servingUnitShort}/ngày`}
                        </p>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          const mt = lynaPickerMeal;
                          setLynaPickerMeal(null);
                          setLynaDetailTarget({ product: prod, mealType: mt });
                        }}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white text-[11px] font-semibold text-slate-700"
                      >
                        Chi tiết
                      </button>
                      <button
                        type="button"
                        disabled={blockedByLimit}
                        onClick={() => {
                          const mt = lynaPickerMeal;
                          setLynaPickerMeal(null);
                          setLynaPreviewTarget({
                            product: prod,
                            mealType: mt,
                            initialServings: allowance.suggestedServingsForNextMeal,
                          });
                        }}
                        className="px-3 py-1.5 rounded-lg bg-[#176B57] text-white text-[11px] font-semibold disabled:opacity-40 disabled:cursor-not-allowed"
                      >
                        {!allowance.eligibleByAge
                          ? 'Chưa phù hợp tuổi'
                          : allowance.isDailyMaxReached
                          ? 'Đã đủ ngày'
                          : allowance.isMealMaxReached
                          ? 'Đã đủ bữa này'
                          : 'Chọn'}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      <LynaProductDetailModal
        product={lynaDetailTarget?.product ?? null}
        profile={profile}
        preferences={preferences}
        canAddToMeal={!isDayLocked && Boolean(lynaDetailTarget?.mealType)}
        addButtonLabel="Thêm vào bữa"
        onClose={() => setLynaDetailTarget(null)}
        onRequestAdd={(prod) => {
          const mt =
            lynaDetailTarget?.mealType ??
            activeDiary.meals.find((m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS')
              ?.mealType ??
            'breakfast';
          setLynaPreviewTarget({ product: prod, mealType: mt });
        }}
      />

      <LynaProductPreviewModal
        isOpen={Boolean(lynaPreviewTarget)}
        mode="diary_add"
        date={selectedDate}
        product={lynaPreviewTarget?.product ?? null}
        initialMealType={lynaPreviewTarget?.mealType ?? 'breakfast'}
        initialServings={lynaPreviewTarget?.initialServings}
        mealOptions={diaryMealOptions}
        currentDayTotals={activeSummary.consumed}
        currentDayFattyAcids={diaryFattyAcids}
        existingSameDayServings={lynaSameDayUsage.totalServings}
        existingSameDayMealLabels={lynaSameDayUsage.mealLabels}
        existingUsedByMealType={lynaSameDayUsage.byMealType}
        profile={profile}
        preferences={preferences}
        isDateFuture={isSelectedDateFuture}
        onClose={() => setLynaPreviewTarget(null)}
        onOpenDetail={(prod) =>
          setLynaDetailTarget({
            product: prod,
            mealType: lynaPreviewTarget?.mealType ?? null,
          })
        }
        onConfirm={({ mealType, product, servings, mixingWaterMl }) => {
          const res = onAddLynaProduct({
            mealType,
            product,
            servings,
            mixingWaterMl,
          });
          if (res.ok) {
            setLynaToast(
              `Đã ghi ${product.name} vào ${MEAL_TYPE_LABELS[mealType]} ngày ${selectedDate}${
                mixingWaterMl ? ` (kèm ${mixingWaterMl} mL nước nguội pha liên kết 1:1)` : ''
              }.`
            );
          }
          return res;
        }}
      />
    </div>
  );
};
