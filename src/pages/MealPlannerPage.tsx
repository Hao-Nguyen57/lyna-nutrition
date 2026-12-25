import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  ArrowRight,
  BookOpen,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Edit3,
  FileDown,
  Info,
  Lock,
  PackagePlus,
  Plus,
  RefreshCw,
  RotateCcw,
  SkipForward,
  Sliders,
  Sparkles,
  Trash2,
  Unlock,
  Utensils,
} from 'lucide-react';
import { FoodSearchDialog } from '../components/diary/FoodSearchDialog';
import { LynaProductDetailModal } from '../components/lyna/LynaProductDetailModal';
import {
  ActiveMealOption,
  LynaProductPreviewModal,
} from '../components/lyna/LynaProductPreviewModal';
import { LynaProductSuggestionSection } from '../components/lyna/LynaProductSuggestionSection';
import { ConfirmEatenModal } from '../components/planner/ConfirmEatenModal';
import { MealPlanPdfPreviewModal } from '../components/planner/MealPlanPdfPreviewModal';
import { MealPlannerSetupCard } from '../components/planner/MealPlannerSetupCard';
import { SkipPlannedMealModal } from '../components/planner/SkipPlannedMealModal';
import { SwapPlannedItemModal } from '../components/planner/SwapPlannedItemModal';
import { getLynaProductById } from '../data/lynaProducts';
import {
  FOOD_STATE_LABELS,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
} from '../lib/explorer/foodNutritionExplorer';
import { isFutureDateString } from '../lib/diary/dateUtils';
import { MEAL_TYPE_LABELS } from '../lib/diary/diaryEngine';
import {
  countCombinedDailyLynaServings,
  detectLynaAgeLimitExceedances,
  getAgeBasedLynaDoseRule,
  getCombinedUsedInMealByProductId,
  getCombinedUsedTodayByProductId,
  getEligibleLynaProductsForRecommendation,
  resolveDailyLynaAllowance,
} from '../lib/lyna/lynaProductEngine';
import {
  normalizeCustomPercentages,
  rebalanceCustomRedistributionPercentages,
} from '../lib/diary/redistributionEngine';
import { formatMicronutrientAmount } from '../lib/micronutrients/micronutrientEngine';
import {
  formatRemovedLockedItemsMessage,
  formatRemovedRestoredItemsMessage,
  getSwapCandidatesForPlannedItem,
  isMealPlanOutdatedVsProfile,
  MealRegenerationFeedback,
  RemovedLockedItemNotice,
  RemovedRestoredItemNotice,
  resolveMealPlanMicronutrientReferenceSnapshot,
  summarizeMealPlanDay,
  sumPlannedMealNutrients,
} from '../lib/planner/mealPlannerEngine';
import {
  CustomRecipe,
  DailyDiary,
  MealTypeId,
  RedistributionMode,
  UserFoodPreferences,
} from '../types/diary';
import { Food } from '../types/food';
import { LynaProduct } from '../types/lynaProduct';
import {
  MealPlan,
  MealPlanDurationDays,
  MealPlanRepetitionMode,
  PlannedMeal,
  PlannedMealItem,
  SwapCandidatePreview,
} from '../types/mealPlan';
import { MicronutrientId } from '../types/micronutrients';
import {
  Vdd2025IronBioavailability,
  Vdd2025ZincAbsorption,
} from '../lib/vdd2025/vdd2025Engine';
import { NutritionPlanSummary } from '../types/nutrition';
import { UserProfile } from '../types/user';
import { formatNumber } from '../utils/format';

interface MealPlannerPageProps {
  profile: UserProfile;
  planSummary: NutritionPlanSummary;
  todayStr: string;
  timezone: string;
  mealPlan: MealPlan | null;
  diaries: Record<string, DailyDiary>;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences: UserFoodPreferences;
  trackedMicronutrientIds: MicronutrientId[];
  referenceStandard?: 'vdd2025' | 'nasem_v3';
  ironBioavailability?: Vdd2025IronBioavailability;
  zincAbsorption?: Vdd2025ZincAbsorption;
  storageWarning: string | null;
  onCreatePlan: (params: {
    startDate: string;
    durationDays?: MealPlanDurationDays;
    repetitionMode: MealPlanRepetitionMode;
    preserveLockedFromCurrent?: boolean;
  }) => { ok: boolean; error?: string; removedLockedItems?: RemovedLockedItemNotice[] };
  onRegenerateAll: () => {
    ok: boolean;
    error?: string;
    removedLockedItems?: RemovedLockedItemNotice[];
  };
  onRegenerateDay: (date: string) => {
    ok: boolean;
    error?: string;
    removedLockedItems: RemovedLockedItemNotice[];
  };
  onRegenerateMeal: (date: string, mealType: MealTypeId) => MealRegenerationFeedback | null;
  onSwapItem: (params: {
    date: string;
    mealType: MealTypeId;
    stableItemId: string;
    newFoodId: string;
    newWeightG: number;
    forceUnlock?: boolean;
  }) => { ok: boolean; error?: string };
  onToggleLockItem: (date: string, mealType: MealTypeId, stableItemId: string) => void;
  onAddFoodToPlanMeal: (params: {
    date: string;
    mealType: MealTypeId;
    food: Food;
    weightG: number;
    portionLabel?: string;
  }) => { ok: boolean; error?: string };
  onAddLynaProductToPlanMeal: (params: {
    date: string;
    mealType: MealTypeId;
    product: LynaProduct;
    servings: number;
  }) => { ok: boolean; error?: string };
  onUpdateLynaPlanItemServings: (params: {
    date: string;
    mealType: MealTypeId;
    stableItemId: string;
    newServings: number;
  }) => { ok: boolean; error?: string };
  onHideLynaProduct?: (productId: string) => void;
  onToggleHideLynaSuggestions?: () => void;
  onResetHiddenLynaProducts?: () => void;
  onRemoveItemFromPlan: (params: {
    date: string;
    mealType: MealTypeId;
    stableItemId: string;
    forceUnlock?: boolean;
  }) => { ok: boolean; error?: string };
  onSkipMeal: (
    date: string,
    mealType: MealTypeId,
    mode?: RedistributionMode,
    customPercentages?: Record<string, number> | null
  ) => void;
  onRestoreMeal: (
    date: string,
    mealType: MealTypeId
  ) => {
    ok?: boolean;
    error?: string;
    removedItems: RemovedRestoredItemNotice[];
    remainingCount: number;
  };
  onChangeDayRedistribution: (
    date: string,
    mode: RedistributionMode,
    customPercentages?: Record<string, number> | null
  ) => void;
  onDeletePlan: () => void;
  onConfirmItemsToDiary: (params: {
    date: string;
    mealType: MealTypeId;
    items: Array<{
      stableItemId: string;
      foodName: string;
      actualWeightG: number;
      actualServings?: number;
      mixingWaterMl?: number | null;
      linkExistingMealItemId?: string | null;
    }>;
  }) => {
    ok: boolean;
    succeededIds: string[];
    failedItems: Array<{ stableItemId: string; foodName: string; error: string }>;
  };
  onToggleFavorite: (foodId: string) => void;
  onSaveCustomFood: (food: Food) => void;
  onSaveRecipe: (recipe: CustomRecipe) => void;
  onDeleteRecipe: (recipeId: string) => void;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
  initialFocusDate?: string | null;
  onConsumeFocusDate?: () => void;
  onOpenDiaryDate: (date: string) => void;
  onNavigateProfile: () => void;
  onNavigateMacroAdjust: () => void;
  onNavigateMealDistribution: () => void;
}

const WEEKDAY_VI = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7'];
const KIND_BADGE: Record<string, string> = {
  vietnamese_dish: 'Món Việt',
  single_food: 'Thực phẩm',
  custom_recipe: 'Công thức',
  lyna_product: 'Sản phẩm Lyna',
};

function formatShortDay(dateStr: string): { weekday: string; ddmm: string } {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, (m || 1) - 1, d || 1);
  return {
    weekday: WEEKDAY_VI[dt.getDay()] ?? '',
    ddmm: `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`,
  };
}

function fmtDiff(val: number, unit: string): string {
  const r = Math.round(val * 10) / 10;
  return `${r >= 0 ? `+${r}` : r} ${unit}`;
}

export const MealPlannerPage: React.FC<MealPlannerPageProps> = ({
  profile,
  planSummary,
  todayStr,
  timezone,
  mealPlan,
  diaries,
  allFoods,
  customRecipes,
  preferences,
  trackedMicronutrientIds,
  referenceStandard = 'vdd2025',
  ironBioavailability = '10',
  zincAbsorption = 'medium',
  storageWarning,
  onCreatePlan,
  onRegenerateAll,
  onRegenerateDay,
  onRegenerateMeal,
  onSwapItem,
  onToggleLockItem,
  onAddFoodToPlanMeal,
  onAddLynaProductToPlanMeal,
  onUpdateLynaPlanItemServings,
  onHideLynaProduct,
  onToggleHideLynaSuggestions,
  onResetHiddenLynaProducts,
  onRemoveItemFromPlan,
  onSkipMeal,
  onRestoreMeal,
  onChangeDayRedistribution,
  onDeletePlan,
  onConfirmItemsToDiary,
  onToggleFavorite,
  onSaveCustomFood,
  onSaveRecipe,
  onDeleteRecipe,
  onUpdateProfile,
  initialFocusDate,
  onConsumeFocusDate,
  onOpenDiaryDate,
  onNavigateProfile,
  onNavigateMacroAdjust,
  onNavigateMealDistribution,
}) => {
  const [showSetup, setShowSetup] = useState<boolean>(!mealPlan);
  const [selectedDayIdx, setSelectedDayIdx] = useState<number>(() => {
    if (mealPlan && initialFocusDate) {
      const idx = mealPlan.days.findIndex((d) => d.date === initialFocusDate);
      if (idx >= 0) return idx;
    }
    return 0;
  });
  const lastConsumedFocusRef = useRef<string | null>(null);
  const [showPdfPreview, setShowPdfPreview] = useState<boolean>(false);

  // Consume initialFocusDate strictly ONCE when explicitly navigated from Diary (NEVER reset on mealPlan edits!)
  useEffect(() => {
    if (!initialFocusDate || !mealPlan) return;
    if (lastConsumedFocusRef.current === initialFocusDate) return;
    const idx = mealPlan.days.findIndex((d) => d.date === initialFocusDate);
    lastConsumedFocusRef.current = initialFocusDate;
    if (idx >= 0) {
      setSelectedDayIdx(idx);
      setShowSetup(false);
    }
    onConsumeFocusDate?.();
  }, [initialFocusDate, mealPlan, onConsumeFocusDate]);
  const [showMicroDetails, setShowMicroDetails] = useState<boolean>(false);
  const [toast, setToast] = useState<{ tone: 'ok' | 'warn' | 'err'; text: string } | null>(null);
  const toastTimerRef = useRef<number | null>(null);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Swap modal state
  const [swapTarget, setSwapTarget] = useState<{
    date: string;
    mealType: MealTypeId;
    mealLabel: string;
    mealTargetKcal: number;
    item: PlannedMealItem;
  } | null>(null);

  // Skip meal modal state
  const [skippingMeal, setSkippingMeal] = useState<PlannedMeal | null>(null);

  // Confirm eaten modal state (works for 1 item OR whole meal)
  const [confirmEatenTarget, setConfirmEatenTarget] = useState<{
    date: string;
    mealType: MealTypeId;
    mealLabel: string;
    items: PlannedMealItem[];
  } | null>(null);

  // Add food from library modal (reusing existing FoodSearchDialog!)
  const [addFoodMealType, setAddFoodMealType] = useState<MealTypeId | null>(null);
  const [removedLockedNotice, setRemovedLockedNotice] = useState<string | null>(null);
  const [restoreMealError, setRestoreMealError] = useState<{
    date: string;
    mealType: MealTypeId;
    message: string;
  } | null>(null);

  // v0.5 Lyna product preview, detail & per-meal quick-picker state
  const [lynaDetailTarget, setLynaDetailTarget] = useState<{
    product: LynaProduct;
    mealType: MealTypeId | null;
  } | null>(null);
  const [lynaPreviewState, setLynaPreviewState] = useState<{
    mode: 'planner_add' | 'planner_edit';
    product: LynaProduct;
    mealType: MealTypeId;
    initialServings?: number;
    editStableItemId?: string;
  } | null>(null);
  const [openLynaPickerMeal, setOpenLynaPickerMeal] = useState<MealTypeId | null>(null);

  // Sync setup screen visibility when mealPlan changes (e.g. after backup import or delete)
  useEffect(() => {
    if (!mealPlan) {
      setShowSetup(true);
    }
  }, [mealPlan]);

  // Keep selectedDayIdx strictly within valid bounds (never snapping back to today during edits!)
  useEffect(() => {
    if (!mealPlan) return;
    if (selectedDayIdx >= mealPlan.days.length) {
      setSelectedDayIdx(0);
    }
  }, [mealPlan, selectedDayIdx]);

  const showToastMsg = (tone: 'ok' | 'warn' | 'err', text: string, durationMs = 4500) => {
    setToast({ tone, text });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
      toastTimerRef.current = null;
    }, durationMs);
  };

  const selectedDay = mealPlan?.days[selectedDayIdx] ?? mealPlan?.days[0] ?? null;

  const isEnergyBlockedBySafetyFloor = Boolean(planSummary.energy.isBlockedBySafetyFloor);

  const restrictionOverrideMicroSnap = useMemo(
    () =>
      profile.fluidOrElectrolyteRestriction
        ? resolveMealPlanMicronutrientReferenceSnapshot(profile, {
            standard: referenceStandard,
            vddOptions: {
              ironBioavailability,
              zincAbsorption,
            },
          })
        : undefined,
    [profile, referenceStandard, ironBioavailability, zincAbsorption]
  );

  const daySummary = useMemo(
    () =>
      selectedDay
        ? summarizeMealPlanDay(
            selectedDay,
            trackedMicronutrientIds,
            restrictionOverrideMicroSnap
          )
        : null,
    [selectedDay, trackedMicronutrientIds, restrictionOverrideMicroSnap]
  );

  const outdatedStatus = useMemo(
    () =>
      isMealPlanOutdatedVsProfile(mealPlan, planSummary, profile, preferences, {
        standard: referenceStandard,
        vddOptions: {
          ironBioavailability,
          zincAbsorption,
        },
      }),
    [
      mealPlan,
      planSummary,
      profile,
      preferences,
      referenceStandard,
      ironBioavailability,
      zincAbsorption,
    ]
  );

  const swapData = useMemo(() => {
    if (!mealPlan || !swapTarget) return { candidates: [], emptyReason: null };
    return getSwapCandidatesForPlannedItem({
      mealPlan,
      date: swapTarget.date,
      mealType: swapTarget.mealType,
      stableItemId: swapTarget.item.stableItemId,
      allFoods,
      customRecipes,
      preferences,
      trackedMicronutrientIds,
      limit: 8,
    });
  }, [mealPlan, swapTarget, allFoods, customRecipes, preferences, trackedMicronutrientIds]);

  const handleGenerate = (params: {
    startDate: string;
    durationDays: MealPlanDurationDays;
    repetitionMode: MealPlanRepetitionMode;
  }) => {
    const res = onCreatePlan({ ...params, preserveLockedFromCurrent: false });
    if (res.ok) {
      lastConsumedFocusRef.current = null;
      onConsumeFocusDate?.();
      setShowSetup(false);
      setSelectedDayIdx(0);
      showToastMsg(
        'ok',
        `Đã tạo thực đơn ${params.durationDays} ngày thành công (chưa ghi vào nhật ký).`
      );
    }
    return res;
  };

  const currentPlanDuration: MealPlanDurationDays =
    mealPlan?.durationDays === 30 ? 30 : mealPlan?.durationDays === 14 ? 14 : 7;

  if (showSetup || !mealPlan || !selectedDay || !daySummary) {
    return (
      <div className="space-y-5">
        {storageWarning && (
          <div className="rounded-2xl border border-[#C76C58]/40 bg-[#C76C58]/10 p-4 flex items-center gap-2.5 text-xs text-[#9a4635]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>{storageWarning}</span>
          </div>
        )}
        <MealPlannerSetupCard
          profile={profile}
          planSummary={planSummary}
          preferences={preferences}
          todayStr={todayStr}
          initialStartDate={mealPlan?.startDate ?? todayStr}
          initialDurationDays={currentPlanDuration}
          initialRepetitionMode={mealPlan?.preferencesSnapshot.repetitionMode ?? 'variety'}
          hasExistingPlan={Boolean(mealPlan)}
          onGenerate={handleGenerate}
          onUpdateProfile={onUpdateProfile}
          onCancel={mealPlan ? () => setShowSetup(false) : undefined}
          onNavigateProfile={onNavigateProfile}
          onNavigateMacroAdjust={onNavigateMacroAdjust}
          onNavigateMealDistribution={onNavigateMealDistribution}
          onNavigateDiary={() => onOpenDiaryDate(todayStr)}
        />
      </div>
    );
  }

  const diaryForSelectedDate = diaries[selectedDay.date];
  const isSelectedDayFuture = isFutureDateString(selectedDay.date, timezone);
  const activeMealTypes = selectedDay.meals
    .filter((m) => m.status === 'active')
    .map((m) => m.mealType);
  const currentCustomPcts = normalizeCustomPercentages(
    activeMealTypes,
    selectedDay.customRedistributionPercentages
  );
  const u = selectedDay.unallocatedNutrients;
  const hasUnallocated =
    u.energyKcal >= 1 || u.proteinG >= 0.5 || u.carbohydrateG >= 0.5 || u.fatG >= 0.5;

  const findLinkedDiaryItem = (diaryEntryId: string | null) => {
    if (!diaryEntryId || !diaryForSelectedDate) return null;
    for (const m of diaryForSelectedDate.meals) {
      const found = m.items.find((it) => it.id === diaryEntryId);
      if (found) return found;
    }
    return null;
  };

  const plannerMealOptions: ActiveMealOption[] = selectedDay.meals.map((m) => ({
    mealType: m.mealType,
    label: m.label,
    isSkipped: m.status === 'skipped',
    currentTotals: sumPlannedMealNutrients(m.items).totals,
  }));

  const lynaSameDayUsage = lynaPreviewState
    ? countCombinedDailyLynaServings({
        date: selectedDay.date,
        productId: lynaPreviewState.product.id,
        diary: diaryForSelectedDate,
        mealPlanDay: selectedDay,
      })
    : {
        totalServings: 0,
        diaryLoggedServings: 0,
        unlinkedPlannedServings: 0,
        mealLabels: [],
        byMealType: {},
      };

  const editingItemContribution = (() => {
    if (
      !lynaPreviewState ||
      lynaPreviewState.mode !== 'planner_edit' ||
      !lynaPreviewState.editStableItemId
    ) {
      return 0;
    }
    const m = selectedDay.meals.find((x) => x.mealType === lynaPreviewState.mealType);
    const it = m?.items.find((x) => x.stableItemId === lynaPreviewState.editStableItemId);
    if (!m || !it?.lynaProductSnapshot) return 0;
    const isLinkedInDiary =
      Boolean(it.diaryEntryId) &&
      Boolean(
        diaryForSelectedDate?.meals.some((dm) =>
          dm.items.some((di) => di.id === it.diaryEntryId || di.plannedItemId === it.stableItemId)
        )
      );
    // Unlinked active planned items contribute their current servings to combined total;
    // linked items are counted via Diary, so editing the planned copy shouldn't double-count
    return m.status !== 'skipped' && !isLinkedInDiary ? it.lynaProductSnapshot.servings : 0;
  })();

  const usedTodayByProductId = getCombinedUsedTodayByProductId({
    date: selectedDay.date,
    diary: diaryForSelectedDate,
    mealPlanDay: selectedDay,
  });

  const { eligible: eligibleLynaForProfile } = getEligibleLynaProductsForRecommendation({
    profile,
    preferences,
  });
  const remainingSuggestableLynaProducts = eligibleLynaForProfile.filter((p) => {
    const allowance = resolveDailyLynaAllowance(p, profile.age, usedTodayByProductId[p.id] ?? 0);
    return allowance.eligibleByAge && !allowance.isDailyMaxReached;
  });

  return (
    <div className="space-y-5 pb-6">
      {storageWarning && (
        <div className="rounded-2xl border border-[#C76C58]/40 bg-[#C76C58]/10 p-4 flex items-center gap-2.5 text-xs text-[#9a4635]">
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{storageWarning}</span>
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`rounded-2xl px-4 py-3 text-xs font-semibold flex items-center gap-2 ${
            toast.tone === 'ok'
              ? 'bg-[#54A987]/15 text-[#176B57] border border-[#54A987]/40'
              : toast.tone === 'warn'
              ? 'bg-[#E5AD52]/15 text-[#8c5d12] border border-[#E5AD52]/50'
              : 'bg-[#C76C58]/10 text-[#9a4635] border border-[#C76C58]/40'
          }`}
        >
          {toast.tone === 'ok' ? (
            <Check className="w-4 h-4 shrink-0" />
          ) : toast.tone === 'warn' ? (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {removedLockedNotice && (
        <div
          role="alert"
          className="rounded-2xl border border-[#E5AD52]/60 bg-[#E5AD52]/12 px-4 py-3 text-xs text-[#8c5d12] flex items-start justify-between gap-3"
        >
          <div className="flex items-start gap-2">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-[#b57c1e]" />
            <span className="leading-relaxed font-medium">{removedLockedNotice}</span>
          </div>
          <button
            type="button"
            onClick={() => setRemovedLockedNotice(null)}
            className="text-[11px] font-semibold text-[#8c5d12] hover:underline shrink-0"
          >
            Đóng
          </button>
        </div>
      )}

      {isEnergyBlockedBySafetyFloor && (
        <div
          role="alert"
          className="rounded-2xl border border-[#C76C58]/50 bg-[#C76C58]/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#9a4635]"
        >
          <div className="space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0 text-[#C76C58]" />
              Tạm chặn tạo mới / tạo lại / cập nhật thực đơn do tốc độ giảm thấp hơn ngưỡng an toàn
            </p>
            <p>
              {planSummary.energy.safetyAdjustmentReason}
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              onUpdateProfile({
                goal: 'maintain',
                weightChangeRateKgPerWeek: null,
              })
            }
            className="px-3.5 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white font-semibold shrink-0"
          >
            Chuyển về Duy trì ({formatNumber(planSummary.tdee.kcal)} kcal)
          </button>
        </div>
      )}

      {/* Outdated profile target notification */}
      {outdatedStatus.isOutdated && (
        <div className="rounded-2xl border border-[#E5AD52]/60 bg-[#E5AD52]/10 p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs text-[#8c5d12]">
          <div className="space-y-1">
            <p className="font-bold flex items-center gap-1.5">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Thực đơn {mealPlan.durationDays} ngày đang dùng snapshot mục tiêu hoặc bộ lọc cũ
            </p>
            <p>
              {outdatedStatus.reasons.join(' · ')}. Hệ thống giữ nguyên kế hoạch đã tạo và nhật ký lịch sử; bạn có thể chủ động cập nhật thực đơn theo thiết lập mới.
            </p>
          </div>
          <button
            type="button"
            disabled={isEnergyBlockedBySafetyFloor}
            onClick={() => {
              const res = onCreatePlan({
                startDate: mealPlan.startDate,
                durationDays: currentPlanDuration,
                repetitionMode: mealPlan.preferencesSnapshot.repetitionMode,
                preserveLockedFromCurrent: true,
              });
              if (res.ok) {
                const removedMsg = formatRemovedLockedItemsMessage(res.removedLockedItems ?? []);
                setRemovedLockedNotice(removedMsg);
                showToastMsg(
                  removedMsg ? 'warn' : 'ok',
                  removedMsg
                    ? `Đã cập nhật thực đơn theo mục tiêu mới. ${removedMsg}`
                    : 'Đã cập nhật thực đơn theo mục tiêu mới (giữ nguyên các món đã khóa phù hợp và đã ghi Nhật ký).',
                  removedMsg ? 7000 : 4500
                );
              } else if (res.error) {
                showToastMsg('err', res.error);
              }
            }}
            className="px-3.5 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white font-semibold shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Cập nhật theo mục tiêu mới
          </button>
        </div>
      )}

      {/* Top Plan Header & Actions */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3.5">
        <div className="flex items-start gap-3">
          <div className="w-9 h-9 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
            <CalendarRange className="w-5 h-5" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-bold text-slate-900">
                Thực đơn {mealPlan.durationDays} ngày ({mealPlan.startDate} → {mealPlan.endDate})
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#F3F6F5] text-slate-700 text-[11px] font-semibold">
                {mealPlan.preferencesSnapshot.repetitionMode === 'variety'
                  ? 'Ưu tiên đa dạng'
                  : 'Cho phép lặp món'}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Mục tiêu kế hoạch: <strong>{formatNumber(mealPlan.targetSnapshot.targetEnergy)} kcal/ngày</strong> · P{' '}
              {mealPlan.targetSnapshot.proteinTarget}g · C {mealPlan.targetSnapshot.carbohydrateTarget}g · L{' '}
              {mealPlan.targetSnapshot.fatTarget}g
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 no-print">
          <button
            type="button"
            onClick={() => setShowPdfPreview(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-xs font-semibold text-white transition-colors"
            title={`Xem trước và xuất PDF bảng thực đơn ${mealPlan.durationDays} ngày`}
          >
            <FileDown className="w-3.5 h-3.5" />
            Xuất PDF {mealPlan.durationDays} ngày
          </button>
          <button
            type="button"
            onClick={() =>
              onOpenDiaryDate(isSelectedDayFuture ? todayStr : selectedDay.date)
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#176B57]/10 hover:bg-[#176B57]/15 border border-[#176B57]/25 text-xs font-semibold text-[#176B57]"
            title="Chuyển sang Nhật ký ăn uống"
          >
            <BookOpen className="w-3.5 h-3.5" />
            Nhật ký ăn uống →
          </button>
          <button
            type="button"
            disabled={isEnergyBlockedBySafetyFloor}
            onClick={() => {
              const res = onRegenerateAll();
              if (res.ok) {
                const removedMsg = formatRemovedLockedItemsMessage(res.removedLockedItems ?? []);
                setRemovedLockedNotice(removedMsg);
                showToastMsg(
                  removedMsg ? 'warn' : 'ok',
                  removedMsg
                    ? `Đã tạo lại thực đơn ${mealPlan.durationDays} ngày. ${removedMsg}`
                    : `Đã tạo lại thực đơn ${mealPlan.durationDays} ngày (đã giữ nguyên các món đã khóa phù hợp và đã ghi Nhật ký).`,
                  removedMsg ? 7000 : 4500
                );
              } else if (res.error) {
                showToastMsg('err', res.error);
              }
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 text-xs font-semibold text-[#176B57] disabled:opacity-40 disabled:cursor-not-allowed"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            Tạo lại {mealPlan.durationDays} ngày
          </button>
          <button
            type="button"
            onClick={() => setShowSetup(true)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Thiết lập mới
          </button>
          {!confirmDeleteOpen ? (
            <button
              type="button"
              onClick={() => setConfirmDeleteOpen(true)}
              className="inline-flex items-center gap-1 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-[#C76C58]/10 text-xs font-medium text-[#9a4635]"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Xóa kế hoạch
            </button>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-xl border border-[#C76C58]/40 bg-[#C76C58]/10 px-2.5 py-1 text-xs">
              <span className="text-[#9a4635] font-medium">Xóa kế hoạch? (Giữ nhật ký)</span>
              <button
                type="button"
                onClick={() => {
                  onDeletePlan();
                  setConfirmDeleteOpen(false);
                }}
                className="px-2 py-1 rounded-lg bg-[#C76C58] text-white font-semibold"
              >
                Xóa
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="px-2 py-1 rounded-lg bg-white text-slate-600 font-medium"
              >
                Hủy
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Week Switcher (for 14-day & 30-day plans) + Day Selector Bar */}
      {(() => {
        const totalWeeks = Math.ceil(mealPlan.days.length / 7);
        const activeWeekIdx = Math.floor(selectedDayIdx / 7);
        const weekStartIdx = activeWeekIdx * 7;
        const visibleDays = mealPlan.days.slice(weekStartIdx, weekStartIdx + 7);
        const todayIdx = mealPlan.days.findIndex((d) => d.date === todayStr);

        return (
          <div className="space-y-2.5">
            {totalWeeks > 1 && (
              <div className="bg-white rounded-2xl border border-slate-200/80 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    disabled={activeWeekIdx === 0}
                    onClick={() => setSelectedDayIdx(Math.max(0, (activeWeekIdx - 1) * 7))}
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                    aria-label="Tuần trước"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  {Array.from({ length: totalWeeks }, (_, wIdx) => {
                    const wStart = mealPlan.days[wIdx * 7];
                    const wEnd = mealPlan.days[Math.min(mealPlan.days.length - 1, wIdx * 7 + 6)];
                    const isCurrentW = wIdx === activeWeekIdx;
                    return (
                      <button
                        key={wIdx}
                        type="button"
                        onClick={() => setSelectedDayIdx(wIdx * 7)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                          isCurrentW
                            ? 'bg-[#176B57] text-white border-[#176B57]'
                            : 'bg-[#F3F6F5] text-slate-700 border-transparent hover:border-[#72B5A0]'
                        }`}
                      >
                        Tuần {wIdx + 1}{' '}
                        <span className={isCurrentW ? 'text-white/80 font-normal' : 'text-slate-500 font-normal'}>
                          ({formatShortDay(wStart.date).ddmm}–{formatShortDay(wEnd.date).ddmm})
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    disabled={activeWeekIdx >= totalWeeks - 1}
                    onClick={() =>
                      setSelectedDayIdx(
                        Math.min(mealPlan.days.length - 1, (activeWeekIdx + 1) * 7)
                      )
                    }
                    className="p-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-50 disabled:opacity-35"
                    aria-label="Tuần sau"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>

                {todayIdx >= 0 && selectedDayIdx !== todayIdx && (
                  <button
                    type="button"
                    onClick={() => setSelectedDayIdx(todayIdx)}
                    className="px-2.5 py-1 rounded-lg bg-[#176B57]/10 text-[#176B57] text-[11px] font-semibold hover:bg-[#176B57]/15"
                  >
                    Về hôm nay
                  </button>
                )}
              </div>
            )}

            <div
              role="tablist"
              aria-label={`Chọn ngày trong thực đơn ${mealPlan.durationDays} ngày`}
              className="flex lg:grid lg:grid-cols-7 gap-2 overflow-x-auto pb-1"
            >
              {visibleDays.map((day, offset) => {
                const idx = weekStartIdx + offset;
                const active = idx === selectedDayIdx;
                const { weekday, ddmm } = formatShortDay(day.date);
                const dSum = summarizeMealPlanDay(day, trackedMicronutrientIds);
                const isToday = day.date === todayStr;

                return (
                  <button
                    key={day.date}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setSelectedDayIdx(idx)}
                    className={`min-w-[104px] lg:min-w-0 flex-shrink-0 text-left rounded-2xl border p-3 transition-colors ${
                      active
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-white text-slate-800 border-slate-200/80 hover:border-[#72B5A0]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`text-xs font-bold ${active ? 'text-white' : 'text-slate-900'}`}>
                        {weekday} · {ddmm}
                      </span>
                      {isToday && (
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-semibold ${
                            active ? 'bg-white/20 text-white' : 'bg-[#176B57]/10 text-[#176B57]'
                          }`}
                        >
                          Hôm nay
                        </span>
                      )}
                    </div>
                    <p
                      className={`text-xs font-semibold mt-1 ${
                        active ? 'text-white/95' : 'text-[#176B57]'
                      }`}
                    >
                      {formatNumber(dSum.plannedTotals.energyKcal)} kcal
                    </p>
                    <p className={`text-[10px] mt-0.5 ${active ? 'text-white/80' : 'text-slate-500'}`}>
                      {dSum.loggedItemsCount > 0 ? `Đã ghi ${dSum.loggedItemsCount} món` : `${dSum.activeMealCount} bữa`}
                      {dSum.skippedMealCount > 0 ? ` · Bỏ ${dSum.skippedMealCount}` : ''}
                    </p>
                  </button>
                );
              })}
            </div>
          </div>
        );
      })()}

      {/* Selected Day Nutrition Overview Card */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-base font-bold text-slate-900">
                Ngày {selectedDay.dayIndex + 1} · {selectedDay.date}
              </h3>
              {selectedDay.date === todayStr && (
                <span className="px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57] text-[11px] font-semibold">
                  Hôm nay
                </span>
              )}
              {isSelectedDayFuture && (
                <span className="px-2 py-0.5 rounded-full bg-slate-100 text-slate-600 text-[11px] font-medium">
                  Kế hoạch tương lai
                </span>
              )}
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Tổng dự kiến tính trên {daySummary.activeMealCount} bữa đang hoạt động (không gồm bữa đã bỏ).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 no-print">
            <button
              type="button"
              disabled={isEnergyBlockedBySafetyFloor}
              onClick={() => {
                const res = onRegenerateDay(selectedDay.date);
                if (!res.ok) {
                  if (res.error) showToastMsg('err', res.error, 7000);
                  return;
                }
                const removedMsg = formatRemovedLockedItemsMessage(res.removedLockedItems);
                setRemovedLockedNotice(removedMsg);
                showToastMsg(
                  removedMsg ? 'warn' : 'ok',
                  removedMsg
                    ? `Đã tạo lại thực đơn ngày ${selectedDay.date}. ${removedMsg}`
                    : `Đã tạo lại thực đơn ngày ${selectedDay.date} (giữ nguyên các món đã khóa phù hợp).`,
                  removedMsg ? 7000 : 4500
                );
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 text-xs font-semibold text-[#176B57] disabled:opacity-40 disabled:cursor-not-allowed"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              Tạo lại ngày này
            </button>
            {!isSelectedDayFuture && (
              <button
                type="button"
                onClick={() => onOpenDiaryDate(selectedDay.date)}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 hover:border-[#176B57] text-xs font-semibold text-slate-700 hover:text-[#176B57]"
              >
                Mở trong Nhật ký
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        </div>

        {/* Daily Planned vs Target Grid */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-[#F3F6F5] p-3">
            <span className="text-slate-500 block">Năng lượng dự kiến</span>
            <strong className="text-base text-[#176B57] block mt-0.5">
              {formatNumber(daySummary.plannedTotals.energyKcal)} kcal
            </strong>
            <span className="text-[11px] text-slate-600">
              Mục tiêu: {formatNumber(selectedDay.targetSnapshot.targetEnergy)} kcal (
              {fmtDiff(daySummary.variance.energyKcal, 'kcal')})
            </span>
          </div>
          <div className="rounded-xl bg-[#4D86C5]/10 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-600">Protein dự kiến</span>
              {daySummary.incompleteMacroFields?.protein && (
                <span className="px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12] text-[10px] font-semibold">
                  Chưa đủ DL
                </span>
              )}
            </div>
            <strong className="text-base text-[#376ba6] block mt-0.5">
              {daySummary.plannedTotals.proteinG !== null
                ? `${daySummary.incompleteMacroFields?.protein ? '~' : ''}${daySummary.plannedTotals.proteinG} g`
                : 'Chưa có DL'}
            </strong>
            <span className="text-[11px] text-slate-600">
              Mục tiêu: {selectedDay.targetSnapshot.proteinTarget} g
              {daySummary.variance.proteinG !== null
                ? ` (${fmtDiff(daySummary.variance.proteinG, 'g')}${daySummary.incompleteMacroFields?.protein ? ' · trên DL đã biết' : ''})`
                : ''}
            </span>
          </div>
          <div className="rounded-xl bg-[#54A987]/10 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-600">Carbohydrate dự kiến</span>
              {daySummary.incompleteMacroFields?.carbohydrate && (
                <span className="px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12] text-[10px] font-semibold">
                  Chưa đủ DL
                </span>
              )}
            </div>
            <strong className="text-base text-[#176B57] block mt-0.5">
              {daySummary.plannedTotals.carbohydrateG !== null
                ? `${daySummary.incompleteMacroFields?.carbohydrate ? '~' : ''}${daySummary.plannedTotals.carbohydrateG} g`
                : 'Chưa có DL'}
            </strong>
            <span className="text-[11px] text-slate-600">
              Mục tiêu: {selectedDay.targetSnapshot.carbohydrateTarget} g
              {daySummary.variance.carbohydrateG !== null
                ? ` (${fmtDiff(daySummary.variance.carbohydrateG, 'g')}${daySummary.incompleteMacroFields?.carbohydrate ? ' · trên DL đã biết' : ''})`
                : ''}
            </span>
          </div>
          <div className="rounded-xl bg-[#DDA649]/15 p-3">
            <div className="flex items-center justify-between gap-1">
              <span className="text-slate-600">Lipid dự kiến</span>
              {daySummary.incompleteMacroFields?.fat && (
                <span className="px-1.5 py-0.5 rounded bg-[#E5AD52]/25 text-[#8c5d12] text-[10px] font-semibold">
                  Chưa đủ DL
                </span>
              )}
            </div>
            <strong className="text-base text-[#9c6d1b] block mt-0.5">
              {daySummary.plannedTotals.fatG !== null
                ? `${daySummary.incompleteMacroFields?.fat ? '~' : ''}${daySummary.plannedTotals.fatG} g`
                : 'Chưa có DL'}
            </strong>
            <span className="text-[11px] text-slate-600">
              Mục tiêu: {selectedDay.targetSnapshot.fatTarget} g
              {daySummary.variance.fatG !== null
                ? ` (${fmtDiff(daySummary.variance.fatG, 'g')}${daySummary.incompleteMacroFields?.fat ? ' · trên DL đã biết' : ''})`
                : ''}
            </span>
          </div>
        </div>

        {/* Incomplete/Missing Foods or Macro Notices */}
        {daySummary.hasIncompleteMacros && (
          <div
            data-testid="planner-incomplete-macros-warning"
            className="rounded-xl bg-[#E5AD52]/12 border border-[#E5AD52]/50 px-3.5 py-2 text-[11px] text-[#8c5d12] flex items-start gap-2"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>
              {(() => {
                const missingNames = [
                  daySummary.incompleteMacroFields?.protein ? 'Protein' : null,
                  daySummary.incompleteMacroFields?.carbohydrate ? 'Carbohydrate' : null,
                  daySummary.incompleteMacroFields?.fat ? 'Lipid' : null,
                ].filter(Boolean);
                const label = missingNames.length > 0 ? missingNames.join(', ') : 'Macro';
                return (
                  <>
                    <strong>Dữ liệu {label} chưa đầy đủ:</strong> Một số món/sản phẩm trong thực đơn
                    chưa công bố đủ {label} (giữ nguyên Chưa có dữ liệu, không quy đổi thành 0). Tổng{' '}
                    {label} dự kiến và chênh lệch so với mục tiêu chỉ tính trên phần dữ liệu đã biết.
                  </>
                );
              })()}
            </span>
          </div>
        )}
        {daySummary.hasIncompleteEnergy && (
          <div className="rounded-xl bg-[#F3F6F5] border border-slate-200 px-3.5 py-2 text-[11px] text-slate-600 flex items-start gap-2">
            <Info className="w-3.5 h-3.5 text-[#176B57] shrink-0 mt-0.5" />
            <span>
              Tổng năng lượng dự kiến chỉ tính trên các món/sản phẩm có công bố kcal (sản phẩm bổ
              sung như Omega-3 S2/S3 chưa công bố năng lượng trên nhãn nên giữ Chưa có dữ liệu).
            </span>
          </div>
        )}

        {daySummary.fattyAcids &&
          (daySummary.fattyAcids.dhaPlusEpaMg !== null ||
            daySummary.fattyAcids.totalOmega3Mg !== null) && (
            <div className="rounded-xl bg-[#176B57]/8 border border-[#176B57]/25 px-3.5 py-2.5 text-xs text-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="space-y-0.5">
                <span className="font-bold text-[#176B57] block">
                  Axit béo Omega-3 dự kiến từ sản phẩm Lyna trong ngày ({daySummary.fattyAcids.dhaPlusEpaCoveredCount}/{daySummary.fattyAcids.totalItemsCount} món có dữ liệu):
                </span>
                <p className="text-[11px] text-slate-700">
                  {daySummary.fattyAcids.totalOmega3Mg !== null && (
                    <>
                      Tổng Omega-3:{' '}
                      <strong>
                        {daySummary.fattyAcids.totalOmega3Mg.toLocaleString('vi-VN')} mg
                      </strong>{' '}
                      ·{' '}
                    </>
                  )}
                  {daySummary.fattyAcids.dhaMg !== null && (
                    <>
                      DHA <strong>{daySummary.fattyAcids.dhaMg.toLocaleString('vi-VN')} mg</strong> ·{' '}
                    </>
                  )}
                  {daySummary.fattyAcids.epaMg !== null && (
                    <>
                      EPA <strong>{daySummary.fattyAcids.epaMg.toLocaleString('vi-VN')} mg</strong> ·{' '}
                    </>
                  )}
                  {daySummary.fattyAcids.dhaPlusEpaMg !== null && (
                    <>
                      DHA+EPA:{' '}
                      <strong>
                        {daySummary.fattyAcids.dhaPlusEpaMg.toLocaleString('vi-VN')} mg
                      </strong>
                    </>
                  )}
                </p>
              </div>
              <span className="text-[10px] text-slate-500">
                Món ăn thường chưa có dữ liệu axit béo (không tính là 0).
              </span>
            </div>
          )}

        {selectedDay && (() => {
          const dayExceedances = detectLynaAgeLimitExceedances({
            age: profile.age,
            diary: diaries[selectedDay.date] ?? null,
            mealPlanDay: selectedDay,
          });
          if (dayExceedances.length === 0) return null;
          return (
            <div
              data-testid="lyna-age-exceedance-warning"
              className="rounded-xl border border-[#C76C58]/50 bg-[#C76C58]/10 px-3.5 py-2.5 text-xs text-[#9a4635] flex items-start gap-2"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="space-y-0.5">
                <p className="font-bold">
                  Cảnh báo sản phẩm Lyna vượt giới hạn độ tuổi hồ sơ ({profile.age} tuổi):
                </p>
                {dayExceedances.map((ex) => (
                  <p key={ex.product.id}>{ex.message}</p>
                ))}
              </div>
            </div>
          );
        })()}

        {daySummary.mealsNeedingFoods.length > 0 && (
          <div className="rounded-xl bg-[#E5AD52]/15 border border-[#E5AD52]/50 px-3.5 py-2.5 text-xs text-[#8c5d12] flex items-start gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>
              <strong>Chưa đủ món phù hợp ở:</strong>{' '}
              {daySummary.mealsNeedingFoods.map((mt) => MEAL_TYPE_LABELS[mt]).join(', ')}. Bạn có thể bấm <strong>Thêm món</strong> trong từng bữa để chủ động bổ sung từ thư viện thực phẩm.
            </span>
          </div>
        )}

        {/* Redistribution Controls & Unallocated Summary when meals are skipped or custom split active */}
        {(daySummary.skippedMealCount > 0 ||
          selectedDay.redistributionMode !== 'SMART_BALANCE' ||
          hasUnallocated ||
          selectedDay.redistributionWarnings.length > 0) && (
          <div className="rounded-xl border border-slate-200 bg-[#F3F6F5]/70 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-slate-800 inline-flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-[#176B57]" />
                Phân bổ lại kế hoạch ({daySummary.skippedMealCount} bữa đã bỏ ·{' '}
                {daySummary.activeMealCount} bữa hoạt động)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { id: 'SMART_BALANCE', label: 'Tự động cân bằng' },
                    { id: 'MAIN_MEAL_PRIORITY', label: 'Ưu tiên bữa chính' },
                    { id: 'CUSTOM_DISTRIBUTION', label: 'Phân bổ thủ công' },
                  ] as const
                ).map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() =>
                      onChangeDayRedistribution(
                        selectedDay.date,
                        m.id,
                        m.id === 'CUSTOM_DISTRIBUTION' ? currentCustomPcts : null
                      )
                    }
                    className={`px-2.5 py-1 rounded-lg font-semibold border transition-colors ${
                      selectedDay.redistributionMode === m.id
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            {selectedDay.redistributionMode === 'CUSTOM_DISTRIBUTION' &&
              activeMealTypes.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {activeMealTypes.map((mt) => {
                    const pct = currentCustomPcts[mt] ?? 0;
                    const mealObj = selectedDay.meals.find((m) => m.mealType === mt);
                    return (
                      <div key={mt} className="bg-white rounded-xl p-2.5 border border-slate-200/80 space-y-1">
                        <div className="flex items-center justify-between font-semibold">
                          <span>{MEAL_TYPE_LABELS[mt]}</span>
                          <span className="text-[#176B57]">
                            {pct}% ({mealObj?.targetSnapshot.targetEnergyKcal ?? 0} kcal)
                          </span>
                        </div>
                        <input
                          type="range"
                          min={0}
                          max={100}
                          disabled={activeMealTypes.length === 1}
                          value={pct}
                          onChange={(e) => {
                            const next = rebalanceCustomRedistributionPercentages(
                              activeMealTypes,
                              currentCustomPcts,
                              mt,
                              Number(e.target.value)
                            );
                            onChangeDayRedistribution(
                              selectedDay.date,
                              'CUSTOM_DISTRIBUTION',
                              next
                            );
                          }}
                          className="w-full h-1.5 rounded-lg cursor-pointer"
                          aria-label={`Tỷ lệ phân bổ ${MEAL_TYPE_LABELS[mt]}`}
                        />
                      </div>
                    );
                  })}
                </div>
              )}

            {hasUnallocated && (
              <div className="rounded-xl bg-white border border-slate-200 p-3 text-slate-700">
                <span className="font-semibold text-slate-900 block">
                  Phần calo/macro chưa thể phân bổ hết trong giới hạn khẩu phần an toàn:
                </span>
                <p className="mt-0.5">
                  <strong>{u.energyKcal} kcal</strong> · Protein{' '}
                  <strong className="text-[#4D86C5]">{u.proteinG} g</strong> · Carb{' '}
                  <strong className="text-[#54A987]">{u.carbohydrateG} g</strong> · Lipid{' '}
                  <strong className="text-[#DDA649]">{u.fatG} g</strong>
                </p>
              </div>
            )}

            {selectedDay.redistributionWarnings.map((w, idx) => (
              <div key={idx} className="flex items-start gap-1.5 text-slate-600">
                <Info className="w-3.5 h-3.5 text-[#176B57] shrink-0 mt-0.5" />
                <span>{w}</span>
              </div>
            ))}
          </div>
        )}

        {/* Expandable Micronutrients Overview (compact on mobile, honest about missing data!) */}
        <div className="border-t border-slate-100 pt-3">
          <button
            type="button"
            onClick={() => setShowMicroDetails((v) => !v)}
            aria-expanded={showMicroDetails}
            className="w-full flex items-center justify-between gap-2 text-xs font-semibold text-slate-700 hover:text-[#176B57]"
          >
            <span className="inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#176B57]" />
              Vi chất dự kiến trong ngày ({daySummary.micronutrients.coveredNutrientsCount}/
              {daySummary.micronutrients.totalNutrientsCount} vi chất có dữ liệu)
            </span>
            <span className="inline-flex items-center gap-1 text-[#176B57]">
              {showMicroDetails ? 'Thu gọn' : 'Mở chi tiết'}
              {showMicroDetails ? (
                <ChevronUp className="w-4 h-4" />
              ) : (
                <ChevronDown className="w-4 h-4" />
              )}
            </span>
          </button>

          {showMicroDetails && (
            <div className="mt-3 space-y-2.5">
              {daySummary.micronutrients.referenceSourceLabel && (
                <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px] text-slate-600">
                  <span>
                    Nguồn mốc đối chiếu:{' '}
                    <strong className="text-[#176B57]">
                      {daySummary.micronutrients.referenceSourceLabel}
                    </strong>
                  </span>
                </div>
              )}
              {daySummary.micronutrients.hasIncompleteMicronutrientData && (
                <div className="rounded-xl bg-[#E5AD52]/10 border border-[#E5AD52]/40 px-3 py-2 text-[11px] text-[#8c5d12]">
                  <strong>Dữ liệu vi chất chưa đầy đủ:</strong> Một số món chưa có dữ liệu đầy đủ cho toàn bộ 24 vi chất (ví dụ Biotin, Iốt không có trong USDA SR Legacy 2018-04). Không coi dữ liệu thiếu là 0 và không kết luận thực đơn &ldquo;đủ dinh dưỡng&rdquo; toàn diện.
                </div>
              )}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                {daySummary.micronutrients.highlights.map((mh) => (
                  <div
                    key={mh.nutrientId}
                    className="rounded-xl bg-[#F3F6F5] p-2.5 space-y-0.5"
                  >
                    <span className="text-[10px] text-slate-500 block truncate">
                      {mh.shortLabel} ({mh.coveredItemCount}/{mh.totalItemCount} món)
                    </span>
                    <strong className="text-xs text-slate-900 block">
                      {mh.totalKnown !== null
                        ? formatMicronutrientAmount(mh.totalKnown, mh.unit)
                        : 'Chưa có dữ liệu'}
                    </strong>
                    {mh.percentOfRef !== null && mh.refKind && (
                      <span className="text-[10px] text-[#176B57] font-semibold block">
                        ~{mh.percentOfRef}% {mh.refKind}
                      </span>
                    )}
                    {mh.refValue !== null && (
                      <span
                        className={`text-[10px] block ${
                          mh.isFallbackSource ? 'text-[#8c5d12] font-medium' : 'text-slate-500'
                        }`}
                      >
                        {mh.nutrientId === 'sodium' ? 'Giới hạn: < ' : 'Mốc: '}
                        {mh.refValue.toLocaleString('vi-VN')} {mh.unit}
                        {mh.refSourceLabel ? ` · ${mh.refSourceLabel}` : ''}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Planned Meals List */}
      <div className="space-y-4">
        {selectedDay.meals.map((meal) => {
          const isSkipped = meal.status === 'skipped';
          const mealSum = sumPlannedMealNutrients(meal.items);
          const activeTarget = meal.targetSnapshot;
          const kcalDiff = Math.round(mealSum.totals.energyKcal - activeTarget.targetEnergyKcal);
          const unloggedItems = meal.items.filter((it) => !it.diaryEntryId);

          return (
            <div
              key={meal.mealId}
              className={`rounded-2xl border p-4 sm:p-5 space-y-3.5 transition-colors ${
                isSkipped
                  ? 'bg-slate-50/90 border-slate-200/80'
                  : 'bg-white border-slate-200/80'
              }`}
            >
              {/* Meal Header */}
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2.5 pb-3 border-b border-slate-100">
                <div className="flex items-start gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                      isSkipped
                        ? 'bg-slate-200 text-slate-500'
                        : 'bg-[#176B57]/10 text-[#176B57]'
                    }`}
                  >
                    <Utensils className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h4
                        className={`text-sm sm:text-base font-bold ${
                          isSkipped ? 'text-slate-500' : 'text-slate-900'
                        }`}
                      >
                        {meal.label}
                      </h4>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          isSkipped
                            ? 'bg-slate-200 text-slate-600'
                            : 'bg-[#54A987]/15 text-[#176B57]'
                        }`}
                      >
                        {isSkipped ? 'Đã bỏ trong kế hoạch' : 'Đang hoạt động'}
                      </span>
                      {meal.adjustedTarget && !isSkipped && (
                        <span className="px-2 py-0.5 rounded-full bg-[#4D86C5]/15 text-[#376ba6] text-[10px] font-semibold">
                          Đã phân bổ lại
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-slate-500 mt-0.5">
                      {isSkipped ? (
                        <>
                          Mục tiêu gốc: {meal.originalTarget.targetEnergyKcal} kcal (đang bảo lưu{' '}
                          {meal.items.length} món để khôi phục)
                        </>
                      ) : (
                        <>
                          Dự kiến: <strong className="text-slate-900">{mealSum.totals.energyKcal} kcal</strong> · Mục tiêu:{' '}
                          <strong>{activeTarget.targetEnergyKcal} kcal</strong> (
                          <span className={Math.abs(kcalDiff) > 80 ? 'text-[#8c5d12] font-semibold' : ''}>
                            {fmtDiff(kcalDiff, 'kcal')}
                          </span>
                          ) · P {mealSum.incompleteMacroFields.protein && mealSum.totals.proteinG !== null ? '~' : ''}
                          {mealSum.totals.proteinG ?? '—'}g / C{' '}
                          {mealSum.incompleteMacroFields.carbohydrate && mealSum.totals.carbohydrateG !== null ? '~' : ''}
                          {mealSum.totals.carbohydrateG ?? '—'}g / L{' '}
                          {mealSum.incompleteMacroFields.fat && mealSum.totals.fatG !== null ? '~' : ''}
                          {mealSum.totals.fatG ?? '—'}g
                          {mealSum.hasIncompleteMacros && (
                            <span className="inline-flex items-center gap-1 ml-1.5 px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12] text-[10px] font-semibold">
                              Chưa đủ DL{' '}
                              {[
                                mealSum.incompleteMacroFields.protein ? 'Protein' : null,
                                mealSum.incompleteMacroFields.carbohydrate ? 'Carb' : null,
                                mealSum.incompleteMacroFields.fat ? 'Lipid' : null,
                              ]
                                .filter(Boolean)
                                .join(', ') || 'Macro'}{' '}
                              (trên DL đã biết)
                            </span>
                          )}
                          {meal.adjustedTarget && (
                            <span className="block text-[11px] text-[#376ba6] mt-0.5">
                              Mục tiêu sau phân bổ: <strong>{activeTarget.targetEnergyKcal} kcal</strong> · P{' '}
                              {activeTarget.proteinTargetG}g / C {activeTarget.carbohydrateTargetG}g / L{' '}
                              {activeTarget.fatTargetG}g
                            </span>
                          )}
                        </>
                      )}
                    </p>
                  </div>
                </div>

                {/* Meal Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5 no-print">
                  {isSkipped ? (
                    <button
                      type="button"
                      onClick={() => {
                        const res = onRestoreMeal(selectedDay.date, meal.mealType);
                        if (res.ok === false) {
                          const errText =
                            res.error ??
                            `Không thể khôi phục ${meal.label} do vượt giới hạn sản phẩm Lyna trong ngày.`;
                          setRestoreMealError({
                            date: selectedDay.date,
                            mealType: meal.mealType,
                            message: errText,
                          });
                          showToastMsg('err', errText, 8500);
                          return;
                        }
                        setRestoreMealError(null);
                        const removedMsg = formatRemovedRestoredItemsMessage(res.removedItems);
                        if (removedMsg) {
                          setRemovedLockedNotice(removedMsg);
                          showToastMsg(
                            'warn',
                            `Đã khôi phục ${meal.label} và tính lại mục tiêu. ${removedMsg}${
                              res.remainingCount === 0
                                ? ' Bữa hiện không còn món phù hợp — bạn có thể bấm Tạo lại bữa hoặc Thêm món.'
                                : ''
                            }`,
                            7500
                          );
                        } else {
                          showToastMsg('ok', `Đã khôi phục ${meal.label} và tính lại mục tiêu.`);
                        }
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      Khôi phục bữa
                    </button>
                  ) : (
                    <>
                      {(Boolean(meal.adjustedTarget) || Math.abs(kcalDiff) >= 60) && (
                        <button
                          type="button"
                          disabled={isEnergyBlockedBySafetyFloor}
                          onClick={() => {
                            const fb = onRegenerateMeal(selectedDay.date, meal.mealType);
                            if (!fb) return;
                            const removedMsg = formatRemovedLockedItemsMessage(
                              fb.removedLockedItems ?? []
                            );
                            if (removedMsg) setRemovedLockedNotice(removedMsg);
                            const tone =
                              fb.status === 'matched' && !removedMsg
                                ? 'ok'
                                : fb.status === 'no_suitable_foods'
                                ? 'err'
                                : 'warn';
                            showToastMsg(tone, fb.message, tone === 'ok' ? 4500 : 7000);
                          }}
                          title="Cập nhật món ăn và khẩu phần bữa này theo mục tiêu kcal & Macro hiện tại"
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#4D86C5]/15 hover:bg-[#4D86C5]/25 border border-[#4D86C5]/35 text-[#2d629b] text-xs font-semibold transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                          Cập nhật món ăn
                        </button>
                      )}
                      {unloggedItems.length > 0 && (
                        <button
                          type="button"
                          disabled={isSelectedDayFuture}
                          onClick={() =>
                            setConfirmEatenTarget({
                              date: selectedDay.date,
                              mealType: meal.mealType,
                              mealLabel: meal.label,
                              items: unloggedItems,
                            })
                          }
                          title={
                            isSelectedDayFuture
                              ? 'Chỉ xác nhận đã ăn cho hôm nay hoặc ngày đã qua'
                              : 'Xác nhận đã ăn toàn bộ các món chưa ghi của bữa này'
                          }
                          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Đã ăn cả bữa
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          setOpenLynaPickerMeal((prev) =>
                            prev === meal.mealType ? null : meal.mealType
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#176B57]/10 hover:bg-[#176B57]/20 border border-[#176B57]/25 text-xs font-semibold text-[#176B57]"
                        title={`Chọn và thêm sản phẩm Lyna vào ${meal.label}`}
                      >
                        <PackagePlus className="w-3.5 h-3.5" />
                        + Thêm sản phẩm Lyna
                      </button>
                      <button
                        type="button"
                        onClick={() => setAddFoodMealType(meal.mealType)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 text-xs font-semibold text-[#176B57]"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Thêm món
                      </button>
                      <button
                        type="button"
                        onClick={() => setSkippingMeal(meal)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-medium text-slate-600"
                      >
                        <SkipForward className="w-3.5 h-3.5" />
                        Bỏ bữa
                      </button>
                    </>
                  )}
                </div>
              </div>

              {/* Skipped meal body note */}
              {isSkipped ? (
                <div className="space-y-2">
                  <p className="text-xs text-slate-500">
                    Bữa này đang bị bỏ trong kế hoạch thực đơn (không tính vào tổng ngày và không thêm
                    sản phẩm Lyna vào bữa đang bỏ). Bấm <strong>Khôi phục bữa</strong> để lấy lại danh
                    sách {meal.items.length} món đã lưu hoặc chọn bữa đang hoạt động khác.
                  </p>
                  {restoreMealError &&
                    restoreMealError.date === selectedDay.date &&
                    restoreMealError.mealType === meal.mealType && (
                      <div
                        data-testid="restore-meal-error"
                        role="alert"
                        className="rounded-xl border border-[#C76C58]/50 bg-[#C76C58]/10 px-3.5 py-2.5 text-xs font-semibold text-[#9a4635] flex items-start gap-2"
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                        <span>{restoreMealError.message}</span>
                      </div>
                    )}
                </div>
              ) : (
                <>
                  {/* Priority Lyna Product Suggestion Area at top of active meal suggestion section */}
                  {(() => {
                    const usedInMealByProductId = getCombinedUsedInMealByProductId({
                      date: selectedDay.date,
                      mealType: meal.mealType,
                      diary: diaryForSelectedDate,
                      mealPlanDay: selectedDay,
                    });
                    const remainingSuggestableForMeal = remainingSuggestableLynaProducts.filter(
                      (p) => {
                        const a = resolveDailyLynaAllowance(
                          p,
                          profile.age,
                          usedTodayByProductId[p.id] ?? 0,
                          usedInMealByProductId[p.id] ?? 0
                        );
                        return a.eligibleByAge && !a.isDailyMaxReached && !a.isMealMaxReached;
                      }
                    );
                    return (
                      <div className="no-print">
                        {openLynaPickerMeal === meal.mealType ||
                        (!preferences.hideLynaSuggestions && meal.mealType === activeMealTypes[0]) ? (
                          <LynaProductSuggestionSection
                            profile={profile}
                            preferences={preferences}
                            mealLabel={meal.label}
                            usedTodayByProductId={usedTodayByProductId}
                            usedInMealByProductId={usedInMealByProductId}
                            compact
                            onSelectDetail={(prod) =>
                              setLynaDetailTarget({ product: prod, mealType: meal.mealType })
                            }
                            onSelectAdd={(prod, suggestedServings) =>
                              setLynaPreviewState({
                                mode: 'planner_add',
                                product: prod,
                                mealType: meal.mealType,
                                initialServings: suggestedServings,
                              })
                            }
                            onHideProduct={onHideLynaProduct}
                            onToggleCollapseGlobal={onToggleHideLynaSuggestions}
                            onResetHidden={onResetHiddenLynaProducts}
                          />
                        ) : remainingSuggestableForMeal.length > 0 ? (
                          <div className="rounded-xl border border-[#176B57]/20 bg-[#F3F8F6] px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs">
                            <div className="flex flex-wrap items-center gap-1.5 min-w-0">
                              <span className="px-2 py-0.5 rounded-full bg-[#176B57] text-white text-[10px] font-semibold">
                                Gợi ý sản phẩm Lyna
                              </span>
                              <span className="text-[11px] text-slate-600 truncate">
                                {remainingSuggestableForMeal.map((p) => p.shortName).join(' · ')}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setOpenLynaPickerMeal(meal.mealType)}
                              className="text-[11px] font-semibold text-[#176B57] hover:underline shrink-0"
                            >
                              Mở gợi ý Lyna →
                            </button>
                          </div>
                        ) : null}
                      </div>
                    );
                  })()}

                  {meal.emptyReason && (
                    <div className="rounded-xl bg-[#E5AD52]/10 border border-[#E5AD52]/40 px-3 py-2 text-xs text-[#8c5d12]">
                      {meal.emptyReason}
                    </div>
                  )}

                  {meal.items.length === 0 ? (
                    <div className="rounded-xl bg-[#F3F6F5] p-4 text-center space-y-2">
                      <p className="text-xs text-slate-600">
                        {meal.label} hiện chưa có món nào.
                      </p>
                      <button
                        type="button"
                        onClick={() => setAddFoodMealType(meal.mealType)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B57] text-white text-xs font-semibold"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Chọn món từ thư viện
                      </button>
                    </div>
                  ) : (
                    <div className="divide-y divide-slate-100">
                      {meal.items.map((item) => {
                        const linkedDiaryItem = findLinkedDiaryItem(item.diaryEntryId);
                        const isLogged = Boolean(item.diaryEntryId && linkedDiaryItem);
                        const isLynaItem = Boolean(item.lynaProductSnapshot);
                        const lynaProd = isLynaItem ? getLynaProductById(item.foodId) : null;
                        const lynaDailyInfo =
                          isLynaItem && lynaProd
                            ? countCombinedDailyLynaServings({
                                date: selectedDay.date,
                                productId: lynaProd.id,
                                diary: diaryForSelectedDate,
                                mealPlanDay: selectedDay,
                              })
                            : null;

                        return (
                          <div
                            key={item.stableItemId}
                            className={`py-3 first:pt-0 last:pb-0 flex flex-col md:flex-row md:items-center md:justify-between gap-2.5 ${
                              isLynaItem ? 'bg-[#F3F8F6]/60 -mx-2 px-2 rounded-xl my-1' : ''
                            }`}
                          >
                            <div className="min-w-0 space-y-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-sm font-semibold text-slate-900">
                                  {item.foodSnapshot.name}
                                </span>
                                <span
                                  className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    isLynaItem
                                      ? 'bg-[#176B57] text-white'
                                      : 'bg-slate-100 text-slate-600 font-medium'
                                  }`}
                                >
                                  {KIND_BADGE[item.foodSnapshot.kind] ?? item.foodSnapshot.categoryLabel}
                                </span>
                                {!isLynaItem && item.foodSnapshot.preparationState && (
                                  <span
                                    className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                                    style={{
                                      color: FOOD_STATE_TEXT_COLORS[item.foodSnapshot.preparationState],
                                      backgroundColor:
                                        FOOD_STATE_PILL_BG[item.foodSnapshot.preparationState],
                                    }}
                                  >
                                    {FOOD_STATE_LABELS[item.foodSnapshot.preparationState]}
                                  </span>
                                )}
                                {item.lynaProductSnapshot?.productRole === 'omega3_supplement' && (
                                  <span className="px-1.5 py-0.5 rounded bg-slate-200/80 text-slate-700 text-[10px] font-semibold">
                                    Bổ sung kèm bữa
                                  </span>
                                )}
                                {item.locked && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#E5AD52]/20 text-[#8c5d12] text-[10px] font-semibold">
                                    <Lock className="w-3 h-3" />
                                    Đã khóa
                                  </span>
                                )}
                                {isLogged && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[#54A987]/20 text-[#176B57] text-[10px] font-semibold">
                                    <Check className="w-3 h-3" />
                                    Đã ghi vào nhật ký
                                  </span>
                                )}
                              </div>

                              <p className="text-xs text-slate-600">
                                <strong>
                                  {item.lynaProductSnapshot
                                    ? item.lynaProductSnapshot.servingDisplayLabel
                                    : item.portion.portionId === 'vdd-serving-1'
                                    ? `${Math.round((item.portion.weightG / 100) * 10) / 10} suất`
                                    : `${item.portion.weightG} g`}
                                </strong>{' '}
                                ·{' '}
                                <strong className="text-slate-900">
                                  {item.incompleteEnergy
                                    ? 'Chưa có dữ liệu kcal'
                                    : `${item.nutritionSnapshot.energyKcal} kcal`}
                                </strong>{' '}
                                · <span className="text-[#4D86C5]">P {item.nutritionSnapshot.proteinG ?? '—'}g</span> ·{' '}
                                <span className="text-[#54A987]">C {item.nutritionSnapshot.carbohydrateG ?? '—'}g</span> ·{' '}
                                <span className="text-[#DDA649]">L {item.nutritionSnapshot.fatG ?? '—'}g</span>
                              </p>

                              {item.fattyAcidsSnapshot &&
                                (item.fattyAcidsSnapshot.dhaPlusEpaMg !== null ||
                                  item.fattyAcidsSnapshot.totalOmega3Mg !== null) && (
                                  <p className="text-[11px] text-[#176B57] font-medium">
                                    Tổng Omega-3:{' '}
                                    <strong>
                                      {item.fattyAcidsSnapshot.totalOmega3Mg?.toLocaleString('vi-VN')} mg
                                    </strong>{' '}
                                    · DHA{' '}
                                    <strong>
                                      {item.fattyAcidsSnapshot.dhaMg?.toLocaleString('vi-VN')} mg
                                    </strong>{' '}
                                    · EPA{' '}
                                    <strong>
                                      {item.fattyAcidsSnapshot.epaMg?.toLocaleString('vi-VN')} mg
                                    </strong>
                                  </p>
                                )}

                              {(() => {
                                if (!lynaProd || !lynaDailyInfo) return null;
                                const ageRule = getAgeBasedLynaDoseRule(lynaProd, profile.age);
                                const maxForAge =
                                  ageRule.eligibleByAge && ageRule.maxDailyServings > 0
                                    ? ageRule.maxDailyServings
                                    : lynaProd.maxDailyRecommendedServings;
                                if (lynaDailyInfo.totalServings <= maxForAge) return null;
                                return (
                                  <p className="text-[11px] text-[#8c5d12] font-medium">
                                    Tổng dự kiến trong ngày: {lynaDailyInfo.totalServings}{' '}
                                    {lynaProd.servingUnitShort} (vượt mức tối đa theo độ tuổi{' '}
                                    {maxForAge} {lynaProd.servingUnitShort}/ngày — hãy kiểm tra lại).
                                  </p>
                                );
                              })()}

                              {isLogged && linkedDiaryItem && (
                                <p className="text-[11px] text-[#176B57]">
                                  Thực tế đã ghi trong Nhật ký:{' '}
                                  <strong>
                                    {linkedDiaryItem.lynaProductSnapshot
                                      ? linkedDiaryItem.lynaProductSnapshot.servingDisplayLabel
                                      : linkedDiaryItem.portionId === 'vdd-serving-1'
                                      ? `${Math.round((linkedDiaryItem.weightG / 100) * 10) / 10} suất`
                                      : `${linkedDiaryItem.weightG} g`}
                                  </strong>{' '}
                                  (
                                  <strong>
                                    {linkedDiaryItem.incompleteEnergy
                                      ? 'Chưa có DL kcal'
                                      : `${linkedDiaryItem.nutrientsSnapshot.energyKcal} kcal`}
                                  </strong>
                                  ).{' '}
                                  <button
                                    type="button"
                                    onClick={() => onOpenDiaryDate(selectedDay.date)}
                                    className="font-semibold underline hover:text-[#135948]"
                                  >
                                    Mở trong Nhật ký →
                                  </button>
                                </p>
                              )}
                            </div>

                            {/* Item Actions */}
                            <div className="flex flex-wrap items-center gap-1.5 shrink-0 no-print">
                              <button
                                type="button"
                                onClick={() =>
                                  onToggleLockItem(selectedDay.date, meal.mealType, item.stableItemId)
                                }
                                aria-pressed={item.locked}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl border text-xs font-medium transition-colors ${
                                  item.locked
                                    ? 'bg-[#E5AD52]/15 border-[#E5AD52]/60 text-[#8c5d12]'
                                    : 'bg-white border-slate-200 text-slate-600 hover:bg-slate-50'
                                }`}
                                title={item.locked ? 'Mở khóa mục này' : 'Khóa mục để giữ khi tạo lại'}
                              >
                                {item.locked ? (
                                  <>
                                    <Unlock className="w-3.5 h-3.5" />
                                    Mở khóa
                                  </>
                                ) : (
                                  <>
                                    <Lock className="w-3.5 h-3.5" />
                                    Khóa
                                  </>
                                )}
                              </button>

                              {isLynaItem && lynaProd ? (
                                <>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setLynaPreviewState({
                                        mode: 'planner_edit',
                                        product: lynaProd,
                                        mealType: meal.mealType,
                                        initialServings: item.lynaProductSnapshot?.servings,
                                        editStableItemId: item.stableItemId,
                                      })
                                    }
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#176B57] text-xs font-medium text-slate-700 hover:text-[#176B57]"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Sửa khẩu phần
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      const otherMeal =
                                        activeMealTypes.find((mt) => mt !== meal.mealType) ??
                                        meal.mealType;
                                      setLynaPreviewState({
                                        mode: 'planner_add',
                                        product: lynaProd,
                                        mealType: otherMeal,
                                      });
                                    }}
                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#176B57] text-xs font-medium text-slate-700 hover:text-[#176B57]"
                                    title="Chủ động thêm sản phẩm này vào bữa khác"
                                  >
                                    <Plus className="w-3.5 h-3.5" />
                                    Bữa khác
                                  </button>
                                </>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setSwapTarget({
                                      date: selectedDay.date,
                                      mealType: meal.mealType,
                                      mealLabel: meal.label,
                                      mealTargetKcal: meal.targetSnapshot.targetEnergyKcal,
                                      item,
                                    })
                                  }
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 hover:border-[#176B57] text-xs font-medium text-slate-700 hover:text-[#176B57]"
                                >
                                  <ArrowLeftRight className="w-3.5 h-3.5" />
                                  Đổi món
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  const res = onRemoveItemFromPlan({
                                    date: selectedDay.date,
                                    mealType: meal.mealType,
                                    stableItemId: item.stableItemId,
                                  });
                                  if (!res.ok && res.error) {
                                    showToastMsg('err', res.error);
                                  }
                                }}
                                className="p-1.5 rounded-xl border border-slate-200 bg-white text-[#C76C58] hover:bg-[#C76C58]/10"
                                title="Xóa khỏi kế hoạch"
                                aria-label={`Xóa ${item.foodSnapshot.name}`}
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>

                              {!isLogged && (
                                <button
                                  type="button"
                                  disabled={isSelectedDayFuture}
                                  onClick={() =>
                                    setConfirmEatenTarget({
                                      date: selectedDay.date,
                                      mealType: meal.mealType,
                                      mealLabel: meal.label,
                                      items: [item],
                                    })
                                  }
                                  title={
                                    isSelectedDayFuture
                                      ? 'Không xác nhận đã dùng cho ngày tương lai'
                                      : isLynaItem
                                      ? 'Xác nhận đã dùng sản phẩm này và ghi vào nhật ký'
                                      : 'Xác nhận đã ăn món này và ghi vào nhật ký'
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                  {isLynaItem ? 'Đã dùng' : 'Đã ăn'}
                                </button>
                              )}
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
        })}
      </div>

      {/* Modals */}
      <SwapPlannedItemModal
        isOpen={Boolean(swapTarget)}
        mealLabel={swapTarget?.mealLabel ?? ''}
        mealTargetKcal={swapTarget?.mealTargetKcal ?? 0}
        dayTargetKcal={selectedDay.targetSnapshot.targetEnergy}
        oldItem={swapTarget?.item ?? null}
        candidates={swapData.candidates}
        emptyReason={swapData.emptyReason}
        onClose={() => setSwapTarget(null)}
        onConfirmSwap={(cand: SwapCandidatePreview, forceUnlock: boolean) => {
          if (!swapTarget) return;
          const res = onSwapItem({
            date: swapTarget.date,
            mealType: swapTarget.mealType,
            stableItemId: swapTarget.item.stableItemId,
            newFoodId: cand.foodId,
            newWeightG: cand.suggestedPortion.weightG,
            forceUnlock,
          });
          if (res.ok) {
            setSwapTarget(null);
            const qtyText =
              cand.suggestedPortion.portionId === 'vdd-serving-1'
                ? `${Math.round((cand.suggestedPortion.weightG / 100) * 10) / 10} suất`
                : `${cand.suggestedPortion.weightG} g`;
            showToastMsg('ok', `Đã đổi sang ${cand.foodName} (${qtyText}).`);
          } else if (res.error) {
            showToastMsg('err', res.error);
          }
        }}
      />

      <SkipPlannedMealModal
        meal={skippingMeal}
        currentMode={selectedDay.redistributionMode}
        onClose={() => setSkippingMeal(null)}
        onConfirmSkip={(mode) => {
          if (!skippingMeal) return;
          onSkipMeal(selectedDay.date, skippingMeal.mealType, mode);
          showToastMsg(
            'ok',
            `Đã bỏ ${skippingMeal.label} trong kế hoạch và phân bổ lại cho các bữa còn lại.`
          );
          setSkippingMeal(null);
        }}
      />

      <ConfirmEatenModal
        isOpen={Boolean(confirmEatenTarget)}
        date={confirmEatenTarget?.date ?? selectedDay.date}
        mealType={confirmEatenTarget?.mealType ?? 'breakfast'}
        mealLabel={confirmEatenTarget?.mealLabel ?? ''}
        items={confirmEatenTarget?.items ?? []}
        diaryForDate={diaryForSelectedDate}
        mealPlanDay={selectedDay}
        profileAge={profile.age}
        isFutureDate={isSelectedDayFuture}
        onClose={() => setConfirmEatenTarget(null)}
        onConfirmItems={(entries) => {
          if (!confirmEatenTarget) {
            return { ok: false, succeededIds: [], failedItems: [] };
          }
          const res = onConfirmItemsToDiary({
            date: confirmEatenTarget.date,
            mealType: confirmEatenTarget.mealType,
            items: entries,
          });
          if (res.ok) {
            showToastMsg(
              'ok',
              `Đã ghi ${res.succeededIds.length} món vào ${confirmEatenTarget.mealLabel} ngày ${confirmEatenTarget.date} trong Nhật ký.`
            );
          }
          return res;
        }}
      />

      {showPdfPreview && (
        <MealPlanPdfPreviewModal
          mealPlan={mealPlan}
          profile={profile}
          onClose={() => setShowPdfPreview(false)}
        />
      )}

      {/* v0.5 Lyna Product Detail & Preview Modals */}
      <LynaProductDetailModal
        product={lynaDetailTarget?.product ?? null}
        profile={profile}
        preferences={preferences}
        canAddToMeal={Boolean(lynaDetailTarget?.mealType)}
        onClose={() => setLynaDetailTarget(null)}
        onRequestAdd={(prod) => {
          const mt = lynaDetailTarget?.mealType ?? activeMealTypes[0] ?? 'breakfast';
          setLynaPreviewState({
            mode: 'planner_add',
            product: prod,
            mealType: mt,
          });
        }}
      />

      <LynaProductPreviewModal
        isOpen={Boolean(lynaPreviewState)}
        mode={lynaPreviewState?.mode ?? 'planner_add'}
        date={selectedDay.date}
        product={lynaPreviewState?.product ?? null}
        initialMealType={lynaPreviewState?.mealType ?? activeMealTypes[0] ?? 'breakfast'}
        initialServings={lynaPreviewState?.initialServings}
        mealOptions={plannerMealOptions}
        currentDayTotals={daySummary.plannedTotals}
        currentDayFattyAcids={daySummary.fattyAcids}
        existingSameDayServings={lynaSameDayUsage.totalServings}
        existingSameDayMealLabels={lynaSameDayUsage.mealLabels}
        existingUsedByMealType={lynaSameDayUsage.byMealType}
        existingItemContributionInCombined={editingItemContribution}
        profile={profile}
        preferences={preferences}
        onClose={() => setLynaPreviewState(null)}
        onOpenDetail={(prod) => {
          setLynaDetailTarget({
            product: prod,
            mealType: lynaPreviewState?.mealType ?? null,
          });
        }}
        onConfirm={({ mealType, product, servings }) => {
          if (lynaPreviewState?.mode === 'planner_edit' && lynaPreviewState.editStableItemId) {
            const res = onUpdateLynaPlanItemServings({
              date: selectedDay.date,
              mealType,
              stableItemId: lynaPreviewState.editStableItemId,
              newServings: servings,
            });
            if (res.ok) {
              showToastMsg(
                'ok',
                `Đã cập nhật khẩu phần ${product.name} trong kế hoạch ${MEAL_TYPE_LABELS[mealType]}.`
              );
            }
            return res;
          }
          const res = onAddLynaProductToPlanMeal({
            date: selectedDay.date,
            mealType,
            product,
            servings,
          });
          if (res.ok) {
            showToastMsg(
              'ok',
              `Đã thêm ${product.name} vào kế hoạch ${MEAL_TYPE_LABELS[mealType]} (chưa ghi vào nhật ký).`
            );
          }
          return res;
        }}
      />

      {addFoodMealType && (
        <FoodSearchDialog
          isOpen={Boolean(addFoodMealType)}
          targetMealType={addFoodMealType}
          allFoods={allFoods}
          customRecipes={customRecipes}
          favoriteFoodIds={preferences.favoriteFoodIds}
          recentFoodIds={preferences.recentFoodIds}
          preferences={preferences}
          onClose={() => setAddFoodMealType(null)}
          onToggleFavorite={onToggleFavorite}
          onAddFood={({ mealType, food, weightG, portionLabel }) => {
            const res = onAddFoodToPlanMeal({
              date: selectedDay.date,
              mealType,
              food,
              weightG,
              portionLabel,
            });
            if (res.ok) {
              const displayQty = food.servingOnly
                ? `${Math.round((weightG / 100) * 10) / 10} suất`
                : `${weightG} g`;
              showToastMsg('ok', `Đã thêm ${food.name} (${displayQty}) vào kế hoạch ${MEAL_TYPE_LABELS[mealType]}.`);
              setAddFoodMealType(null);
            } else if (res.error) {
              showToastMsg('err', res.error);
            }
          }}
          onSaveCustomFood={onSaveCustomFood}
          onSaveRecipe={onSaveRecipe}
          onDeleteRecipe={onDeleteRecipe}
        />
      )}
    </div>
  );
};
