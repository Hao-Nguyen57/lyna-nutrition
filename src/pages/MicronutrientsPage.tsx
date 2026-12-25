import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRightLeft,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  Filter,
  History,
  Info,
  Plus,
  RotateCcw,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { DateNavigator } from '../components/diary/DateNavigator';
import { LynaProductDetailModal } from '../components/lyna/LynaProductDetailModal';
import {
  ActiveMealOption,
  LynaProductPreviewModal,
} from '../components/lyna/LynaProductPreviewModal';
import { LynaProductSuggestionSection } from '../components/lyna/LynaProductSuggestionSection';
import {
  MICRONUTRIENT_DEFINITION_MAP,
  MICRONUTRIENT_DEFINITIONS,
  PRIMARY_MICRONUTRIENT_IDS,
} from '../data/micronutrientDefinitions';
import { DATA_SOURCE_MAP_V3 } from '../data/sourcesV3';
import {
  DIETARY_PREFERENCE_OPTIONS,
  filterEssentialFattyAcidFoodSources,
  matchesDietaryAndAllergyConstraints,
} from '../lib/diary/dietaryFilter';
import {
  FOOD_STATE_LABELS,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
} from '../lib/explorer/foodNutritionExplorer';
import {
  formatMicronutrientAmount,
} from '../lib/micronutrients/micronutrientEngine';
import {
  evaluateEssentialFattyAcidDailyStatus,
  formatDailyIntakeAlertLabel,
  formatExactDisplayPercent,
  resolveDailyIntakeVisualStyle,
  shouldShowOmegaLynaRecommendations,
} from '../lib/micronutrients/intakeColorScale';
import { ALL_ESSENTIAL_FATTY_ACID_IDS } from '../services/storageV2';
import {
  formatFoodSourceCitation,
  formatMicronutrientSourceLabel,
  formatShortSourceCitation,
  stripCitationLocatorsFromNote,
} from '../utils/sourceCitation';
import { calculateNutrientsForWeight, sumNutrients } from '../lib/diary/portionMath';
import {
  countCombinedDailyLynaServings,
  detectLynaAgeLimitExceedances,
  evaluateMicronutrientDeficitStatus,
  generateLynaMicronutrientRecommendations,
  getCombinedUsedInMealByProductId,
  getCombinedUsedTodayByProductId,
  getEligibleLynaProductsForRecommendation,
  getLynaMicronutrientLabelMatches,
  MicronutrientDeficitInput,
  resolveDailyLynaAllowance,
  summarizeDailyFattyAcidsFromDiary,
} from '../lib/lyna/lynaProductEngine';
import { buildMicronutrientPeriodReport } from '../lib/micronutrients/micronutrientHistoryEngine';
import {
  generateMicronutrientFoodSuggestions,
  generateMultiMicronutrientFoodSuggestions,
  getActiveMealsForSuggestion,
  MultiMicronutrientFoodSuggestion,
  pickFallbackActiveMealType,
  previewSuggestionMealDelta,
} from '../lib/micronutrients/micronutrientRecommendationEngine';
import {
  buildNasemEssentialFattyAcidTargets,
  compareDailyIntakeWithVdd2025,
  Vdd2025EssentialFattyAcidId,
  Vdd2025IronBioavailability,
  Vdd2025ZincAbsorption,
} from '../lib/vdd2025/vdd2025Engine';
import { DailyDiary, MealTypeId, UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { DailyHydrationSummary } from '../types/hydration';
import { LynaProduct, MicronutrientDeficitEvaluation } from '../types/lynaProduct';
import { MealPlan } from '../types/mealPlan';
import {
  DailyMicronutrientSummary,
  MicronutrientFoodSuggestion,
  MicronutrientId,
} from '../types/micronutrients';
import { UserProfile } from '../types/user';

interface MicronutrientsPageProps {
  profile: UserProfile;
  todayStr: string;
  selectedDate: string;
  isSelectedDateFuture: boolean;
  diaries: Record<string, DailyDiary>;
  activeDiary: DailyDiary;
  mealPlan?: MealPlan | null;
  activeSummary: DailyMicronutrientSummary;
  activeHydrationSummary: DailyHydrationSummary;
  allFoods: Food[];
  preferences: UserFoodPreferences;
  trackedMicronutrientIds: MicronutrientId[];
  trackedFattyAcidIds?: Vdd2025EssentialFattyAcidId[];
  referenceStandard?: 'vdd2025' | 'nasem_v3';
  ironBioavailability?: Vdd2025IronBioavailability;
  zincAbsorption?: Vdd2025ZincAbsorption;
  onChangeReferenceStandard?: (std: 'vdd2025' | 'nasem_v3') => void;
  onChangeIronBioavailability?: (bio: Vdd2025IronBioavailability) => void;
  onChangeZincAbsorption?: (abs: Vdd2025ZincAbsorption) => void;
  onToggleTrackedMicronutrient: (id: MicronutrientId) => void;
  onSetTrackedMicronutrients: (ids: MicronutrientId[]) => void;
  onToggleTrackedFattyAcid?: (id: Vdd2025EssentialFattyAcidId) => void;
  onSetTrackedFattyAcids?: (ids: Vdd2025EssentialFattyAcidId[]) => void;
  onResetTrackedMicronutrients: () => void;
  onSelectDate: (date: string) => void;
  onToggleComplete: () => void;
  onAddFood: (params: {
    mealType: MealTypeId;
    food: Food;
    weightG: number;
    quantity: number;
    portionId: string | null;
    entryMethod: 'recommendation';
  }) => void;
  onAddLynaProduct?: (params: {
    mealType: MealTypeId;
    product: LynaProduct;
    servings: number;
    mixingWaterMl?: number | null;
  }) => { ok: boolean; error?: string };
  onHideLynaProduct?: (productId: string) => void;
  onToggleHideLynaSuggestions?: () => void;
  onResetHiddenLynaProducts?: () => void;
  onReplaceMealItem: (params: {
    mealType: MealTypeId;
    oldItemId: string;
    food: Food;
    weightG: number;
  }) => void;
  onApplyRetrospectiveEstimate: (date: string) => void;
  onExportMicronutrientsCsv: () => string;
  onExportHydrationCsv: () => string;
}

type SubView = 'daily' | 'period' | 'suggestions';
type SuggestionSelection =
  | 'ALL_TRACKED'
  | MicronutrientId
  | 'efa:dha_epa'
  | 'efa:omega_3'
  | 'efa:omega_6';

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export const MicronutrientsPage: React.FC<MicronutrientsPageProps> = ({
  profile,
  todayStr,
  selectedDate,
  isSelectedDateFuture,
  diaries,
  activeDiary,
  mealPlan = null,
  activeSummary,
  activeHydrationSummary,
  allFoods,
  preferences,
  trackedMicronutrientIds,
  trackedFattyAcidIds: controlledTrackedFattyAcidIds,
  referenceStandard: controlledReferenceStandard,
  ironBioavailability: controlledIronBio,
  zincAbsorption: controlledZincAbs,
  onChangeReferenceStandard,
  onChangeIronBioavailability,
  onChangeZincAbsorption,
  onToggleTrackedMicronutrient,
  onSetTrackedMicronutrients,
  onToggleTrackedFattyAcid,
  onSetTrackedFattyAcids,
  onResetTrackedMicronutrients,
  onSelectDate,
  onToggleComplete,
  onAddFood,
  onAddLynaProduct,
  onHideLynaProduct,
  onToggleHideLynaSuggestions,
  onResetHiddenLynaProducts,
  onReplaceMealItem,
  onApplyRetrospectiveEstimate,
  onExportMicronutrientsCsv,
  onExportHydrationCsv,
}) => {
  const [subView, setSubView] = useState<SubView>('daily');
  const [localReferenceStandard, setLocalReferenceStandard] = useState<'vdd2025' | 'nasem_v3'>(
    'vdd2025'
  );
  const [localIronBio, setLocalIronBio] = useState<Vdd2025IronBioavailability>('10');
  const [localZincAbs, setLocalZincAbs] = useState<Vdd2025ZincAbsorption>('medium');
  const referenceStandard = controlledReferenceStandard ?? localReferenceStandard;
  const ironBioavailability = controlledIronBio ?? localIronBio;
  const zincAbsorption = controlledZincAbs ?? localZincAbs;
  const setReferenceStandard = (val: 'vdd2025' | 'nasem_v3') => {
    setLocalReferenceStandard(val);
    onChangeReferenceStandard?.(val);
  };
  const setIronBioavailability = (val: Vdd2025IronBioavailability) => {
    setLocalIronBio(val);
    onChangeIronBioavailability?.(val);
  };
  const setZincAbsorption = (val: Vdd2025ZincAbsorption) => {
    setLocalZincAbs(val);
    onChangeZincAbsorption?.(val);
  };
  const [filterPanelOpen, setFilterPanelOpen] = useState<boolean>(false);
  const [groupFilter, setGroupFilter] = useState<'all' | 'vitamin' | 'mineral' | 'fatty_acid'>(
    'all'
  );
  const [expandedNutrient, setExpandedNutrient] = useState<MicronutrientId | null>(null);
  const [expandedFattyAcid, setExpandedFattyAcid] = useState<Vdd2025EssentialFattyAcidId | null>(
    null
  );

  // Period report state (7 or 30 days)
  const [periodWindow, setPeriodWindow] = useState<7 | 30>(7);
  const [selectedDayDetail, setSelectedDayDetail] = useState<string | null>(null);

  // Suggestions are scoped to all tracked nutrients, a single micronutrient, or an essential fatty acid.
  const [selectedSuggestionNutrient, setSelectedSuggestionNutrient] =
    useState<SuggestionSelection>('ALL_TRACKED');
  const [preferredMealType, setPreferredMealType] = useState<MealTypeId>('lunch');
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [replaceItemId, setReplaceItemId] = useState<string>('');
  const [actionToast, setActionToast] = useState<string | null>(null);
  const [lynaDetailProduct, setLynaDetailProduct] = useState<LynaProduct | null>(null);
  const [lynaPreviewState, setLynaPreviewState] = useState<{
    product: LynaProduct;
    initialServings?: number;
  } | null>(null);

  const [localTrackedFattyAcidIds, setLocalTrackedFattyAcidIds] = useState<
    Vdd2025EssentialFattyAcidId[]
  >([...ALL_ESSENTIAL_FATTY_ACID_IDS]);
  const trackedFattyAcidIds = controlledTrackedFattyAcidIds ?? localTrackedFattyAcidIds;
  const handleToggleTrackedFattyAcid = (id: Vdd2025EssentialFattyAcidId) => {
    if (onToggleTrackedFattyAcid) {
      onToggleTrackedFattyAcid(id);
      return;
    }
    setLocalTrackedFattyAcidIds((prev) =>
      prev.includes(id)
        ? prev.filter((x) => x !== id)
        : ALL_ESSENTIAL_FATTY_ACID_IDS.filter((x) => x === id || prev.includes(x))
    );
  };
  const handleSetTrackedFattyAcids = (ids: Vdd2025EssentialFattyAcidId[]) => {
    if (onSetTrackedFattyAcids) {
      onSetTrackedFattyAcids(ids);
      return;
    }
    setLocalTrackedFattyAcidIds(ids);
  };

  const trackedSet = useMemo(() => new Set(trackedMicronutrientIds), [trackedMicronutrientIds]);
  const trackedFattyAcidSet = useMemo(
    () => new Set(trackedFattyAcidIds),
    [trackedFattyAcidIds]
  );
  const allVitaminIds = useMemo(
    () => MICRONUTRIENT_DEFINITIONS.filter((d) => d.group === 'vitamin').map((d) => d.id),
    []
  );
  const allMineralIds = useMemo(
    () => MICRONUTRIENT_DEFINITIONS.filter((d) => d.group === 'mineral').map((d) => d.id),
    []
  );
  const trackedVitaminCount = useMemo(
    () => allVitaminIds.filter((id) => trackedSet.has(id)).length,
    [allVitaminIds, trackedSet]
  );
  const trackedMineralCount = useMemo(
    () => allMineralIds.filter((id) => trackedSet.has(id)).length,
    [allMineralIds, trackedSet]
  );

  const isDayLocked = isSelectedDateFuture || activeDiary.isComplete;

  // Check if any logged item in activeDiary is pre-v0.3 (lacks micronutrientsSnapshot)
  const hasPreV3MissingItems = useMemo(() => {
    for (const m of activeDiary.meals) {
      for (const it of m.items) {
        const hasSnap =
          it.micronutrientsSnapshot && Object.keys(it.micronutrientsSnapshot).length > 0;
        const hasRetro = Boolean(activeDiary.retrospectiveMicronutrientEstimates?.[it.id]);
        if (!hasSnap && !hasRetro) return true;
      }
    }
    return false;
  }, [activeDiary]);

  const filteredDailyItems = useMemo(() => {
    if (groupFilter === 'fatty_acid') return [];
    return activeSummary.items.filter((it) => {
      if (!trackedSet.has(it.nutrient.id)) return false;
      if (groupFilter !== 'all' && it.nutrient.group !== groupFilter) return false;
      return true;
    });
  }, [activeSummary.items, trackedSet, groupFilter]);

  const vddComparison = useMemo(
    () =>
      compareDailyIntakeWithVdd2025(activeDiary, activeSummary, profile, allFoods, {
        ironBioavailability,
        zincAbsorption,
      }),
    [activeDiary, activeSummary, profile, allFoods, ironBioavailability, zincAbsorption]
  );

  const filteredVddItems = useMemo(() => {
    if (groupFilter === 'fatty_acid') return [];
    return vddComparison.items.filter((it) => {
      if (!trackedSet.has(it.nutrientId)) return false;
      if (groupFilter !== 'all' && it.baseSummary.nutrient.group !== groupFilter) return false;
      return true;
    });
  }, [vddComparison.items, trackedSet, groupFilter]);

  const essentialFattyAcids = useMemo(
    () =>
      referenceStandard === 'vdd2025'
        ? vddComparison.essentialFattyAcids
        : buildNasemEssentialFattyAcidTargets(profile),
    [referenceStandard, vddComparison.essentialFattyAcids, profile]
  );

  const visibleEssentialFattyAcids = useMemo(
    () => essentialFattyAcids.filter((e) => trackedFattyAcidSet.has(e.id)),
    [essentialFattyAcids, trackedFattyAcidSet]
  );

  const dailyFattyAcids = useMemo(
    () => summarizeDailyFattyAcidsFromDiary(activeDiary),
    [activeDiary]
  );

  const microMealOptions: ActiveMealOption[] = useMemo(
    () =>
      activeDiary.meals.map((m) => ({
        mealType: m.mealType,
        label: m.label,
        isSkipped: m.status === 'SKIPPED',
        isCompleted: m.status === 'COMPLETED',
        currentTotals: sumNutrients(m.items.map((it) => it.nutrientsSnapshot)).totals,
      })),
    [activeDiary.meals]
  );

  const microDayTotals = useMemo(
    () =>
      sumNutrients(activeDiary.meals.flatMap((m) => m.items.map((it) => it.nutrientsSnapshot)))
        .totals,
    [activeDiary]
  );

  const mealPlanDayForDate = useMemo(
    () => mealPlan?.days.find((d) => d.date === selectedDate) ?? null,
    [mealPlan, selectedDate]
  );

  const lynaSameDayUsage = lynaPreviewState
    ? countCombinedDailyLynaServings({
        date: selectedDate,
        productId: lynaPreviewState.product.id,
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

  const usedTodayByProductId = useMemo(
    () =>
      getCombinedUsedTodayByProductId({
        date: selectedDate,
        diary: activeDiary,
        mealPlanDay: mealPlanDayForDate,
      }),
    [selectedDate, activeDiary, mealPlanDayForDate]
  );

  const activeReferenceEligible =
    referenceStandard === 'vdd2025'
      ? vddComparison.eligibleForReferences
      : activeSummary.eligibleForReferences;
  const activeReferenceIneligibleReason =
    referenceStandard === 'vdd2025'
      ? vddComparison.ineligibleReason
      : activeSummary.ineligibleReason;

  const dailyMicronutrientDeficits = useMemo(() => {
    const map: Partial<Record<MicronutrientId, MicronutrientDeficitInput>> = {};
    if (referenceStandard === 'vdd2025') {
      for (const cmp of vddComparison.items) {
        map[cmp.nutrientId] = {
          nutrientId: cmp.nutrientId,
          targetValue: vddComparison.eligibleForReferences ? cmp.vddTarget.targetValue : null,
          totalKnown: cmp.totalKnown,
          coveredItemCount: cmp.coveredItemCount,
          totalItemCount: cmp.totalItemCount,
          eligibleForReferences: vddComparison.eligibleForReferences,
          ineligibleReason: vddComparison.ineligibleReason,
          unit: cmp.vddTarget.unit,
        };
      }
    } else {
      for (const item of activeSummary.items) {
        map[item.nutrient.id] = {
          nutrientId: item.nutrient.id,
          targetValue: item.targetRef?.value ?? null,
          totalKnown: item.totalKnown,
          coveredItemCount: item.coveredItemCount,
          totalItemCount: item.totalItemCount,
          eligibleForReferences: activeSummary.eligibleForReferences,
          ineligibleReason: activeSummary.ineligibleReason,
          unit: item.nutrient.unit,
        };
      }
    }
    return map;
  }, [referenceStandard, vddComparison, activeSummary]);

  const deficitEvaluations = useMemo(() => {
    const map = {} as Record<MicronutrientId, MicronutrientDeficitEvaluation>;
    for (const def of MICRONUTRIENT_DEFINITIONS) {
      const inp = dailyMicronutrientDeficits[def.id];
      if (inp) {
        map[def.id] = evaluateMicronutrientDeficitStatus(inp);
      }
    }
    return map;
  }, [dailyMicronutrientDeficits]);

  const periodReport = useMemo(
    () =>
      buildMicronutrientPeriodReport(diaries, selectedDate, periodWindow, allFoods, {
        referenceMode: referenceStandard === 'vdd2025' ? 'vdd2025' : 'saved_snapshot',
        profile,
        vddOptions: {
          ironBioavailability,
          zincAbsorption,
        },
      }),
    [
      diaries,
      selectedDate,
      periodWindow,
      allFoods,
      referenceStandard,
      profile,
      ironBioavailability,
      zincAbsorption,
    ]
  );

  const filteredPeriodRows = useMemo(
    () => periodReport.rows.filter((r) => trackedSet.has(r.nutrient.id)),
    [periodReport.rows, trackedSet]
  );

  // Active (non-skipped) meals for food suggestions
  const activeMeals = useMemo(() => getActiveMealsForSuggestion(activeDiary), [activeDiary]);
  const targetMealType = pickFallbackActiveMealType(activeDiary, preferredMealType);
  const targetMeal = useMemo(
    () => activeMeals.find((m) => m.mealType === targetMealType) ?? null,
    [activeMeals, targetMealType]
  );
  const usedInMealByProductId = useMemo<Record<string, number>>(
    () => targetMealType ? getCombinedUsedInMealByProductId({
      date: selectedDate,
      mealType: targetMealType,
      diary: activeDiary,
      mealPlanDay: mealPlanDayForDate,
    }) : {},
    [targetMealType, selectedDate, activeDiary, mealPlanDayForDate]
  );

  const dailySodiumConsumed = useMemo(() => {
    const na = activeSummary.items.find((i) => i.nutrient.id === 'sodium');
    return na?.totalKnown ?? null;
  }, [activeSummary.items]);

  // Selectable suggestion nutrients strictly follow the user's priority filter (excluding sodium WHO limit)
  const selectableSuggestionNutrients = useMemo(
    () =>
      MICRONUTRIENT_DEFINITIONS.filter(
        (d) => d.id !== 'sodium' && trackedSet.has(d.id)
      ),
    [trackedSet]
  );

  // Keep selectedSuggestionNutrient valid when user edits the filter
  const effectiveSuggestionSelection: SuggestionSelection | null = useMemo(() => {
    if (selectedSuggestionNutrient.startsWith('efa:')) {
      const efaId = selectedSuggestionNutrient.slice(4) as Vdd2025EssentialFattyAcidId;
      if (trackedFattyAcidSet.has(efaId)) {
        return selectedSuggestionNutrient;
      }
      if (visibleEssentialFattyAcids.length > 0) {
        return `efa:${visibleEssentialFattyAcids[0].id}` as SuggestionSelection;
      }
    }
    if (selectableSuggestionNutrients.length === 0) {
      return visibleEssentialFattyAcids.length > 0
        ? (`efa:${visibleEssentialFattyAcids[0].id}` as SuggestionSelection)
        : null;
    }
    if (selectedSuggestionNutrient === 'ALL_TRACKED') {
      return selectableSuggestionNutrients.length === 1
        ? selectableSuggestionNutrients[0].id
        : 'ALL_TRACKED';
    }
    if (selectableSuggestionNutrients.some((d) => d.id === selectedSuggestionNutrient)) {
      return selectedSuggestionNutrient;
    }
    return selectableSuggestionNutrients.length > 1
      ? 'ALL_TRACKED'
      : selectableSuggestionNutrients[0].id;
  }, [
    selectedSuggestionNutrient,
    selectableSuggestionNutrients,
    trackedFattyAcidSet,
    visibleEssentialFattyAcids,
  ]);

  const selectedEfaId: Vdd2025EssentialFattyAcidId | null =
    effectiveSuggestionSelection?.startsWith('efa:')
      ? (effectiveSuggestionSelection.slice(4) as Vdd2025EssentialFattyAcidId)
      : null;

  const selectedEfaTarget = useMemo(
    () => (selectedEfaId ? essentialFattyAcids.find((e) => e.id === selectedEfaId) ?? null : null),
    [selectedEfaId, essentialFattyAcids]
  );

  const omegaLynaEligibility = useMemo(
    () =>
      getEligibleLynaProductsForRecommendation({
        profile,
        preferences,
        productRole: 'omega3_supplement',
      }),
    [profile, preferences]
  );
  const visibleOmegaLynaProducts = omegaLynaEligibility.eligible;

  const resolveLinkedEfaFood = (linkedFoodId?: string): Food | null => {
    if (!linkedFoodId) return null;
    const found = allFoods.find((f) => f.id === linkedFoodId);
    if (!found) return null;
    // Never suggest raw meat/fish/eggs for direct meal logging
    if (
      found.preparationState === 'raw' &&
      ['meat_poultry', 'fish_seafood', 'eggs'].includes(found.category)
    ) {
      return null;
    }
    return matchesDietaryAndAllergyConstraints(found, preferences) ? found : null;
  };

  const resolveDefaultEfaWeightG = (food: Food): number =>
    food.portions[0]?.weightG ??
    (food.category === 'fats_oils' ? 10 : food.category === 'legumes_nuts' ? 20 : 100);

  const handleQuickAddEfaFood = (food: Food, sourceLabel?: string) => {
    if (isDayLocked || !targetMealType) return;
    const weightG = resolveDefaultEfaWeightG(food);
    onAddFood({
      mealType: targetMealType,
      food,
      weightG,
      quantity: weightG,
      portionId: food.portions[0]?.id ?? null,
      entryMethod: 'recommendation',
    });
    setActionToast(
      `Đã thêm ${sourceLabel ?? food.name} (${weightG} g) vào ${targetMeal?.label}.`
    );
  };

  // Nutrients trending below reference in the 7-day report (filtered to user's selected tracked group!)
  const lowTrendingNutrients = useMemo(() => {
    if (!activeSummary.eligibleForReferences) return [];
    return periodReport.rows
      .filter(
        (r) =>
          trackedSet.has(r.nutrient.id) &&
          r.nutrient.id !== 'sodium' &&
          r.trendEligible &&
          !r.referenceChangedInPeriod &&
          r.referenceGroups.length === 1 &&
          r.referenceGroups[0].kind === 'RDA' &&
          r.averageEligible !== null &&
          r.averageEligible < r.referenceGroups[0].value
      )
      .map((r) => r.nutrient.id);
  }, [periodReport.rows, activeSummary.eligibleForReferences, trackedSet]);

  const trackedSuggestionIds = useMemo(
    () => selectableSuggestionNutrients.map(({ id }) => id),
    [selectableSuggestionNutrients]
  );
  const selectedSuggestionIds = useMemo(() => {
    if (!effectiveSuggestionSelection || effectiveSuggestionSelection.startsWith('efa:')) {
      return [];
    }
    if (effectiveSuggestionSelection === 'ALL_TRACKED') return trackedSuggestionIds;
    return [effectiveSuggestionSelection as MicronutrientId];
  }, [effectiveSuggestionSelection, trackedSuggestionIds]);
  const belowTargetIds = useMemo(
    () => selectedSuggestionIds.filter((id) => deficitEvaluations[id]?.state === 'below_target'),
    [selectedSuggestionIds, deficitEvaluations]
  );
  const foodReferenceOnly = belowTargetIds.length === 0;
  const allSelectedMet = selectedSuggestionIds.length > 0 && selectedSuggestionIds.every(
    (id) => deficitEvaluations[id]?.state === 'met_or_exceeded'
  );
  const singleSuggestionEvaluation = selectedSuggestionIds.length === 1
    ? deficitEvaluations[selectedSuggestionIds[0]]
    : null;

  const lynaMicronutrientRecs = useMemo(
    () =>
      selectedEfaId
        ? []
        : generateLynaMicronutrientRecommendations({
            selectedSelection:
              effectiveSuggestionSelection && !effectiveSuggestionSelection.startsWith('efa:')
                ? (effectiveSuggestionSelection as 'ALL_TRACKED' | MicronutrientId)
                : null,
            trackedNutrientIds: trackedSuggestionIds,
            deficits: dailyMicronutrientDeficits,
            profile,
            preferences,
            usedTodayByProductId,
            usedInMealByProductId,
          }),
    [
      selectedEfaId,
      effectiveSuggestionSelection,
      trackedSuggestionIds,
      dailyMicronutrientDeficits,
      profile,
      preferences,
      usedTodayByProductId,
      usedInMealByProductId,
    ]
  );
  const lynaLabelMatches = useMemo(() => {
    if (!activeReferenceEligible || selectedEfaId || lynaMicronutrientRecs.length > 0) return [];
    const unassessedIds = selectedSuggestionIds.filter((id) => {
      const state = deficitEvaluations[id]?.state;
      return state !== 'below_target' && state !== 'met_or_exceeded';
    });
    return getLynaMicronutrientLabelMatches({ nutrientIds: unassessedIds, profile, preferences });
  }, [activeReferenceEligible, selectedEfaId, lynaMicronutrientRecs, selectedSuggestionIds, deficitEvaluations, profile, preferences]);

  const suggestions: Array<MicronutrientFoodSuggestion | MultiMicronutrientFoodSuggestion> =
    useMemo(() => {
      if (!activeReferenceEligible || !effectiveSuggestionSelection || selectedEfaId) return [];
      if (effectiveSuggestionSelection === 'ALL_TRACKED') {
        const nutrientIds = foodReferenceOnly ? selectedSuggestionIds : belowTargetIds;
        return generateMultiMicronutrientFoodSuggestions({
          nutrientIds,
          referenceByNutrient: Object.fromEntries(nutrientIds.map((id) => [id, {
            targetValue: deficitEvaluations[id]?.targetValue ?? null,
            belowTarget: deficitEvaluations[id]?.state === 'below_target',
          }])),
          allFoods,
          preferences,
          targetMeal,
          dailySodiumConsumedMg: dailySodiumConsumed,
          limit: 6,
        });
      }
      return generateMicronutrientFoodSuggestions({
        nutrientId: effectiveSuggestionSelection as MicronutrientId,
        allFoods,
        preferences,
        targetMeal,
        dailySodiumConsumedMg: dailySodiumConsumed,
        limit: 6,
      });
    }, [
      activeReferenceEligible,
      effectiveSuggestionSelection,
      selectedEfaId,
      belowTargetIds,
      selectedSuggestionIds,
      foodReferenceOnly,
      deficitEvaluations,
      allFoods,
      preferences,
      targetMeal,
      dailySodiumConsumed,
    ]);

  const openNutrientFoodSuggestions = (nutrientId: MicronutrientId) => {
    setSelectedSuggestionNutrient(nutrientId);
    setPreviewKey(null);
    setReplaceItemId('');
    setSubView('suggestions');
  };

  const openFattyAcidFoodSuggestions = (efaId: Vdd2025EssentialFattyAcidId) => {
    setSelectedSuggestionNutrient(`efa:${efaId}`);
    setPreviewKey(null);
    setReplaceItemId('');
    setSubView('suggestions');
  };

  const handleConfirmSuggestion = (
    s: MicronutrientFoodSuggestion,
    mode: 'add' | 'replace'
  ) => {
    if (isDayLocked || !targetMealType) return;
    const food = allFoods.find((f) => f.id === s.foodId);
    if (!food) return;

    if (mode === 'replace' && replaceItemId) {
      onReplaceMealItem({
        mealType: targetMealType,
        oldItemId: replaceItemId,
        food,
        weightG: s.suggestedWeightG,
      });
      setActionToast(`Đã thay món bằng ${s.foodName} (${s.suggestedWeightG} g) trong ${targetMeal?.label}.`);
      setReplaceItemId('');
    } else {
      onAddFood({
        mealType: targetMealType,
        food,
        weightG: s.suggestedWeightG,
        quantity: s.suggestedWeightG,
        portionId: null,
        entryMethod: 'recommendation',
      });
      setActionToast(`Đã thêm ${s.foodName} (${s.suggestedWeightG} g) vào ${targetMeal?.label}.`);
    }
    setPreviewKey(null);
  };

  const renderOmegaLynaPanel = (contextNote?: string) => {
    const anyOmegaHiddenByUser =
      (preferences.hiddenLynaProductIds ?? []).includes('lyna-nordic-seal-omega3-s2') ||
      (preferences.hiddenLynaProductIds ?? []).includes('lyna-nordic-seal-omega3-s3');
    const isTeenOmegaAge = profile.age >= 12 && profile.age < 18;
    const omegaExceedances = detectLynaAgeLimitExceedances({
      age: profile.age,
      diary: activeDiary,
      mealPlanDay: mealPlan?.days.find((d) => d.date === selectedDate) ?? null,
    }).filter((ex) => ex.product.productRole === 'omega3_supplement');

    const defaultPanelSubtitle =
      referenceStandard === 'nasem_v3'
        ? isTeenOmegaAge
          ? 'Nhóm 12–17 tuổi (quy tắc dự án, cần xác minh chuyên môn): tối đa 1 viên/ngày (nhãn gốc ghi cho ≥ 18 tuổi). Không cộng vào mốc ALA của NASEM.'
          : 'S2 & S3 cung cấp DHA + EPA và Tổng Omega-3 đã xác minh (không cộng vào mốc ALA của NASEM).'
        : profile.age < 12
        ? 'Nordic Seal Omega-3 S2 & S3 chưa áp dụng cho hồ sơ dưới 12 tuổi.'
        : isTeenOmegaAge
        ? 'Chọn S2 (ưu tiên DHA) hoặc S3 (ưu tiên EPA) — nhóm 12–17 tuổi áp dụng tối đa 1 viên/ngày (quy tắc dự án, cần xác minh chuyên môn; nhãn gốc ghi cho ≥ 18 tuổi).'
        : 'Chọn S2 (ưu tiên DHA) hoặc S3 (ưu tiên EPA) để thêm chủ động vào bữa ăn — mặc định 2 viên/ngày theo nhãn (có thể tự chọn chia 1 viên/bữa × 2 bữa).';

    return (
      <div className="rounded-2xl border border-[#176B57]/25 bg-[#F3F8F6] p-3.5 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#176B57] text-white">
                Sản phẩm Lyna
              </span>
              <h4 className="text-xs sm:text-sm font-bold text-[#176B57]">
                Đề xuất bổ sung DHA / EPA &amp; Omega-3 (Nordic Seal Omega-3 S2 &amp; S3)
              </h4>
              {isTeenOmegaAge && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#faefdc] text-[#7a500d] border border-[#E5AD52]/60">
                  12–17 tuổi · Cần xác minh chuyên môn
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-600 mt-0.5">
              {contextNote ?? defaultPanelSubtitle}
            </p>
          </div>
          {onToggleHideLynaSuggestions && (
            <button
              type="button"
              onClick={onToggleHideLynaSuggestions}
              className="text-[11px] font-semibold text-[#176B57] hover:underline shrink-0"
            >
              {preferences.hideLynaSuggestions ? 'Hiện sản phẩm Lyna' : 'Thu gọn gợi ý Lyna'}
            </button>
          )}
        </div>

        {omegaExceedances.length > 0 && (
          <div
            data-testid="lyna-age-exceedance-warning"
            className="rounded-xl border border-[#C76C58]/50 bg-[#C76C58]/10 px-3 py-2 text-[11px] text-[#9a4635] space-y-1"
          >
            <p className="font-bold">Cảnh báo vượt giới hạn theo độ tuổi hồ sơ ({profile.age} tuổi):</p>
            {omegaExceedances.map((ex) => (
              <p key={ex.product.id}>{ex.message}</p>
            ))}
          </div>
        )}

        {preferences.hideLynaSuggestions ? null : visibleOmegaLynaProducts.length === 0 ? (
          <div className="rounded-xl bg-white border border-slate-200/80 px-3 py-2 text-[11px] text-slate-600 flex flex-wrap items-center justify-between gap-2">
            <span>
              {omegaLynaEligibility.blockedByAllergy.length > 0
                ? 'Nordic Seal Omega-3 S2 & S3 chứa dầu cá/hải cẩu nên đã bị loại khỏi danh sách đề xuất theo bộ lọc dị ứng/chế độ ăn trong Hồ sơ.'
                : omegaLynaEligibility.blockedByAge.length > 0
                ? `Nordic Seal Omega-3 S2 & S3 khuyến nghị cho người từ 12 tuổi trở lên — hồ sơ hiện ${profile.age} tuổi nên không đề xuất.`
                : 'Nordic Seal Omega-3 S2 & S3 hiện đã được bạn ẩn thủ công khỏi danh sách đề xuất.'}
            </span>
            {anyOmegaHiddenByUser && onResetHiddenLynaProducts && (
              <button
                type="button"
                onClick={onResetHiddenLynaProducts}
                className="font-semibold text-[#176B57] hover:underline"
              >
                Hiện lại sản phẩm đã ẩn
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {visibleOmegaLynaProducts.map((product) => {
              const allowance = resolveDailyLynaAllowance(
                product,
                profile.age,
                usedTodayByProductId[product.id] ?? 0,
                usedInMealByProductId[product.id] ?? 0
              );
              const fa = product.perServingFattyAcids;
              const displayDose = allowance.maxDailyServings > 0 ? allowance.maxDailyServings : 2;
              const dhaDose = fa.dhaMg !== null ? Math.round(fa.dhaMg * displayDose) : null;
              const epaDose = fa.epaMg !== null ? Math.round(fa.epaMg * displayDose) : null;
              const o3Dose = fa.totalOmega3Mg !== null ? Math.round(fa.totalOmega3Mg * displayDose) : null;
              const canQuickAdd =
                Boolean(onAddLynaProduct) &&
                !isDayLocked &&
                Boolean(targetMealType) &&
                allowance.eligibleByAge &&
                !allowance.isDailyMaxReached &&
                !allowance.isMealMaxReached;

              return (
                <div
                  key={product.id}
                  className="rounded-xl bg-white border border-slate-200/80 p-3 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start gap-2.5">
                    {product.imageUrl && (
                      <img
                        src={product.imageUrl}
                        alt={product.name}
                        className="w-12 h-12 rounded-xl object-cover border border-slate-200 shrink-0 bg-slate-50"
                      />
                    )}
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-1">
                        <h5 className="text-xs font-bold text-slate-900">{product.name}</h5>
                        <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#176B57]/10 text-[#176B57]">
                          {product.servingUnit === 'viên'
                            ? `${displayDose} viên/ngày`
                            : product.servingBasisLabel}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-700">
                        {displayDose} viên:{' '}
                        <strong>DHA {dhaDose !== null ? `${dhaDose.toLocaleString('vi-VN')} mg` : '—'}</strong> ·{' '}
                        <strong>EPA {epaDose !== null ? `${epaDose.toLocaleString('vi-VN')} mg` : '—'}</strong> ·{' '}
                        Omega-3 tổng {o3Dose !== null ? `${o3Dose.toLocaleString('vi-VN')} mg` : '—'}
                      </p>
                      <p className="text-[10px] text-slate-500">
                        {!allowance.eligibleByAge
                          ? `Đối tượng khuyến nghị: Từ ${product.minRecommendedAge ?? 12} tuổi trở lên.`
                          : allowance.isDailyMaxReached
                          ? `Đã đủ liều tối đa ${allowance.maxDailyServings} viên/ngày trong thực đơn & nhật ký.`
                          : `Còn có thể chọn ${allowance.remainingServings} ${product.servingUnit} hôm nay (${targetMeal?.label ?? 'chưa có bữa mở'}).`}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setLynaDetailProduct(product)}
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 text-[#176B57] text-xs font-semibold"
                    >
                      <Eye className="w-3.5 h-3.5" />
                      Xem chi tiết
                    </button>
                    {onAddLynaProduct && (
                      <button
                        type="button"
                        disabled={!canQuickAdd}
                        onClick={() =>
                          setLynaPreviewState({
                            product,
                            initialServings: allowance.suggestedServingsForNextMeal,
                          })
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        {!allowance.eligibleByAge
                          ? 'Từ 18+ tuổi'
                          : allowance.isDailyMaxReached
                          ? 'Đã đủ mức/ngày'
                          : 'Thêm vào bữa'}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <DateNavigator
        selectedDate={selectedDate}
        todayStr={todayStr}
        isComplete={activeDiary.isComplete}
        isFuture={isSelectedDateFuture}
        onSelectDate={onSelectDate}
        onToggleComplete={onToggleComplete}
      />

      {/* Eligibility notice if outside adult healthy reference scope (when using NASEM v0.3) */}
      {referenceStandard === 'nasem_v3' &&
        !activeSummary.eligibleForReferences &&
        activeSummary.ineligibleReason && (
          <div className="rounded-2xl border border-[#E5AD52]/60 bg-[#E5AD52]/10 p-4 flex items-start gap-2.5 text-xs sm:text-sm text-[#8c5d12]">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{activeSummary.ineligibleReason}</span>
          </div>
        )}

      {/* Reference standard switcher & VDD 2025 profile group header */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold text-slate-900">
                Chuẩn đối chiếu Vitamin &amp; Khoáng chất với lượng hấp thu qua bữa ăn
              </h3>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#176B57]/12 text-[#176B57]">
                {referenceStandard === 'vdd2025' ? 'Viện Dinh dưỡng VN 2025' : 'NASEM DRI / WHO (v0.3)'}
              </span>
            </div>
            <p className="text-xs text-slate-600 mt-0.5">
              Đối tượng áp dụng từ hồ sơ:{' '}
              <strong className="text-slate-900">{vddComparison.classification.summaryLabel}</strong>
            </p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-1.5 no-print">
            <div className="inline-flex rounded-xl bg-[#F3F6F5] p-1 gap-1 self-start lg:self-end">
              <button
                type="button"
                onClick={() => setReferenceStandard('vdd2025')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  referenceStandard === 'vdd2025'
                    ? 'bg-[#176B57] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Viện Dinh dưỡng VN 2025
              </button>
              <button
                type="button"
                onClick={() => setReferenceStandard('nasem_v3')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  referenceStandard === 'nasem_v3'
                    ? 'bg-[#176B57] text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                NASEM DRI / WHO (v0.3)
              </button>
            </div>
            <p className="text-[11px] text-slate-500 lg:text-right max-w-md">
              <strong>Phạm vi áp dụng:</strong> Bộ chọn này chỉ áp dụng cho màn{' '}
              <strong>Vitamin &amp; khoáng chất</strong> (Theo ngày, Báo cáo 7/30 ngày, CSV và thẻ
              Axit béo). Hồ sơ cá nhân &amp; Nhu cầu dinh dưỡng luôn giữ đề xuất chuẩn Viện Dinh
              dưỡng VN (VDD).
            </p>
          </div>
        </div>

        {referenceStandard === 'vdd2025' && (
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <div className="flex flex-wrap items-center gap-2 no-print">
                <span className="text-[11px] font-semibold text-slate-500">Sinh khả dụng Sắt:</span>
                {(['10', '15'] as const).map((bio) => (
                  <button
                    key={bio}
                    type="button"
                    onClick={() => setIronBioavailability(bio)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      ironBioavailability === bio
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                    }`}
                  >
                    {bio === '10' ? 'Trung bình 10%' : 'Cao 15%'}
                  </button>
                ))}
                <span className="text-[11px] font-semibold text-slate-500 ml-1">Hấp thu Kẽm:</span>
                {(
                  [
                    { id: 'medium', label: 'Vừa 30% (VN)' },
                    { id: 'high', label: 'Tốt 50%' },
                    { id: 'low', label: 'Kém 15%' },
                  ] as const
                ).map((zn) => (
                  <button
                    key={zn.id}
                    type="button"
                    onClick={() => setZincAbsorption(zn.id)}
                    className={`px-2 py-1 rounded-lg text-[11px] font-semibold border transition-colors ${
                      zincAbsorption === zn.id
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                    }`}
                  >
                    {zn.label}
                  </button>
                ))}
              </div>

              {activeSummary.totalFoodItems > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="px-2 py-0.5 rounded-full bg-[#54A987]/15 text-[#176B57] font-semibold">
                    Đạt mốc VDD: {vddComparison.stats.metCount}
                  </span>
                  <span className="px-2 py-0.5 rounded-full bg-[#E5AD52]/20 text-[#8c5d12] font-semibold">
                    Chưa đạt mốc: {vddComparison.stats.belowCount}
                  </span>
                  {vddComparison.stats.limitOrUlExceededCount > 0 && (
                    <span className="px-2 py-0.5 rounded-full bg-[#C76C58]/15 text-[#9a4635] font-semibold">
                      Chạm/Vượt giới hạn: {vddComparison.stats.limitOrUlExceededCount}
                    </span>
                  )}
                </div>
              )}
            </div>

            {vddComparison.classification.cautionMessage && (
              <div className="rounded-xl border border-[#E5AD52]/50 bg-[#E5AD52]/10 px-3 py-2 flex items-start gap-2 text-[11px] text-[#8c5d12]">
                <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                <span>{vddComparison.classification.cautionMessage}</span>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Opt-in retrospective estimate banner for pre-v0.3 historical days */}
      {hasPreV3MissingItems && !isSelectedDateFuture && (
        <div className="rounded-2xl border border-slate-200 bg-white p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 text-xs no-print">
          <div className="flex items-start gap-2 text-slate-700">
            <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
            <span>
              Ngày <strong>{selectedDate}</strong> có món ăn được ghi từ phiên bản trước chưa lưu snapshot vi chất. Hệ thống không tự ghi đè dữ liệu cũ; bạn có thể chọn ước tính hồi cứu riêng nếu muốn tham khảo.
            </span>
          </div>
          <button
            type="button"
            onClick={() => onApplyRetrospectiveEstimate(selectedDate)}
            className="px-3.5 py-2 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 text-[#176B57] font-semibold shrink-0"
          >
            Ước tính hồi cứu cho ngày này
          </button>
        </div>
      )}

      {/* Interactive Priority Micronutrient Filter Panel (applies to Daily, Period, Suggestions, and Overview; all 24 ALWAYS recorded in background) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3 no-print">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
              <Filter className="w-4 h-4" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-sm font-bold text-slate-900">
                  Bộ lọc vi chất ưu tiên theo dõi
                </h3>
                <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-[#176B57]/10 text-[#176B57]">
                  Đang hiển thị {trackedMicronutrientIds.length}/{MICRONUTRIENT_DEFINITIONS.length} vi chất ·{' '}
                  {visibleEssentialFattyAcids.length}/{essentialFattyAcids.length} axit béo
                </span>
              </div>
              <p className="text-[11px] text-slate-500 mt-0.5">
                Chọn các Vitamin, Khoáng chất và Axit béo thiết yếu bạn ưu tiên xem tại đây, mục Gợi ý thực phẩm và trang Tổng quan. Các vi chất đang ẩn vẫn được ghi nhận dữ liệu tự động đầy đủ trong nền.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setFilterPanelOpen((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 bg-[#F3F6F5] hover:bg-[#176B57]/10 text-xs font-semibold text-[#176B57]"
            aria-expanded={filterPanelOpen}
          >
            {filterPanelOpen ? 'Thu gọn bộ lọc' : 'Tùy chỉnh bộ lọc'}
            {filterPanelOpen ? (
              <ChevronUp className="w-3.5 h-3.5" />
            ) : (
              <ChevronDown className="w-3.5 h-3.5" />
            )}
          </button>
        </div>

        {/* Selected chips preview when collapsed */}
        {!filterPanelOpen && (trackedMicronutrientIds.length > 0 || visibleEssentialFattyAcids.length > 0) && (
          <div className="flex flex-wrap items-center gap-1.5">
            {visibleEssentialFattyAcids.map((efa) => (
              <span
                key={`chip-efa-${efa.id}`}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#176B57]/10 text-[11px] font-semibold text-[#176B57]"
              >
                {efa.shortLabel}
              </span>
            ))}
            {trackedMicronutrientIds.slice(0, 12).map((id) => {
              const def = MICRONUTRIENT_DEFINITION_MAP[id];
              return (
                <span
                  key={id}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-[#F3F6F5] text-[11px] font-medium text-slate-700"
                >
                  {def.shortLabel}
                </span>
              );
            })}
            {trackedMicronutrientIds.length > 12 && (
              <span className="text-[11px] font-semibold text-[#176B57]">
                +{trackedMicronutrientIds.length - 12} chất khác
              </span>
            )}
          </div>
        )}

        {filterPanelOpen && (
          <div className="pt-2 border-t border-slate-100 space-y-3">
            {/* Quick presets */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-500 mr-1">Chọn nhanh:</span>
              <button
                type="button"
                onClick={onResetTrackedMicronutrients}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#F3F6F5] hover:bg-[#176B57]/10 text-[11px] font-semibold text-slate-700"
              >
                <RotateCcw className="w-3 h-3" />
                Mặc định (11 vi chất + 3 axit béo)
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetTrackedMicronutrients(MICRONUTRIENT_DEFINITIONS.map((d) => d.id));
                  handleSetTrackedFattyAcids([...ALL_ESSENTIAL_FATTY_ACID_IDS]);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#F3F6F5] hover:bg-[#176B57]/10 text-[11px] font-semibold text-slate-700"
              >
                Tất cả (24 + 3)
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetTrackedMicronutrients(allVitaminIds);
                  handleSetTrackedFattyAcids([]);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#F3F6F5] hover:bg-[#176B57]/10 text-[11px] font-semibold text-slate-700"
              >
                Chỉ Vitamin (13)
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetTrackedMicronutrients(allMineralIds);
                  handleSetTrackedFattyAcids([]);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#F3F6F5] hover:bg-[#176B57]/10 text-[11px] font-semibold text-slate-700"
              >
                Chỉ Khoáng chất (11)
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetTrackedMicronutrients([]);
                  handleSetTrackedFattyAcids([...ALL_ESSENTIAL_FATTY_ACID_IDS]);
                }}
                className="px-2.5 py-1 rounded-lg bg-[#F3F6F5] hover:bg-[#176B57]/10 text-[11px] font-semibold text-slate-700"
              >
                Chỉ Axit béo (3)
              </button>
              <button
                type="button"
                onClick={() => {
                  onSetTrackedMicronutrients([]);
                  handleSetTrackedFattyAcids([]);
                }}
                className="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-[11px] font-medium text-slate-600"
              >
                Bỏ chọn hết
              </button>
            </div>

            {/* Essential Fatty Acids multi-select with quick section toggle */}
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Axit béo thiết yếu ({visibleEssentialFattyAcids.length}/{essentialFattyAcids.length})
                </span>
                <button
                  type="button"
                  data-testid="toggle-all-fatty-acids-btn"
                  onClick={() =>
                    handleSetTrackedFattyAcids(
                      visibleEssentialFattyAcids.length > 0 ? [] : [...ALL_ESSENTIAL_FATTY_ACID_IDS]
                    )
                  }
                  className={`px-2.5 py-0.5 rounded-lg text-[11px] font-semibold border transition-colors ${
                    visibleEssentialFattyAcids.length > 0
                      ? 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                      : 'bg-[#176B57]/10 text-[#176B57] border-[#176B57]/30 hover:bg-[#176B57]/15'
                  }`}
                >
                  {visibleEssentialFattyAcids.length > 0
                    ? 'Tắt mục axit béo'
                    : 'Bật tất cả axit béo'}
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {essentialFattyAcids.map((efa) => {
                  const selected = trackedFattyAcidSet.has(efa.id);
                  return (
                    <button
                      key={efa.id}
                      type="button"
                      data-testid={`filter-efa-${efa.id}`}
                      onClick={() => handleToggleTrackedFattyAcid(efa.id)}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-[#176B57] text-white border-[#176B57]'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                      {efa.labelVi}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Vitamins multi-select */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                Vitamin ({trackedVitaminCount}/{allVitaminIds.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MICRONUTRIENT_DEFINITIONS.filter((d) => d.group === 'vitamin').map((d) => {
                  const selected = trackedSet.has(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onToggleTrackedMicronutrient(d.id)}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-[#176B57] text-white border-[#176B57]'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                      {d.labelVi}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Minerals multi-select */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 block">
                Khoáng chất ({trackedMineralCount}/{allMineralIds.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {MICRONUTRIENT_DEFINITIONS.filter((d) => d.group === 'mineral').map((d) => {
                  const selected = trackedSet.has(d.id);
                  return (
                    <button
                      key={d.id}
                      type="button"
                      onClick={() => onToggleTrackedMicronutrient(d.id)}
                      aria-pressed={selected}
                      className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                        selected
                          ? 'bg-[#176B57] text-white border-[#176B57]'
                          : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                      }`}
                    >
                      {selected && <Check className="w-3 h-3" />}
                      {d.labelVi}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Sub-navigation & CSV export buttons */}
      <div className="flex flex-wrap items-center justify-between gap-3 no-print">
        <div className="inline-flex rounded-2xl bg-white border border-slate-200/80 p-1 gap-1">
          {(
            [
              { id: 'daily', label: 'Theo ngày', icon: CalendarDays },
              { id: 'period', label: 'Báo cáo 7 & 30 ngày', icon: History },
              { id: 'suggestions', label: 'Gợi ý thực phẩm', icon: Sparkles },
            ] as const
          ).map((tab) => {
            const Icon = tab.icon;
            const active = subView === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubView(tab.id)}
                className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                  active
                    ? 'bg-[#176B57] text-white'
                    : 'text-slate-600 hover:bg-[#F3F6F5] hover:text-slate-900'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {tab.label}
              </button>
            );
          })}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadCsv(
                `lyna-micronutrients-${selectedDate}.csv`,
                onExportMicronutrientsCsv()
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất CSV Vi chất
          </button>
          <button
            type="button"
            onClick={() =>
              downloadCsv(`lyna-hydration-${selectedDate}.csv`, onExportHydrationCsv())
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          >
            <Download className="w-3.5 h-3.5" />
            Xuất CSV Nước uống
          </button>
        </div>
      </div>

      {/* ===== SUBVIEW 1: DAILY MICRONUTRIENT ANALYSIS ===== */}
      {subView === 'daily' && (
        <div className="space-y-4">
          {/* Compact Hydration Recap Strip (linked to same day) */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
            <div>
              <span className="text-slate-500 block">Nước lọc đã uống ({selectedDate})</span>
              <strong className="text-base text-[#376ba6]">
                {activeHydrationSummary.plainWaterMl.toLocaleString('vi-VN')} mL
              </strong>
            </div>
            <div>
              <span className="text-slate-500 block">Tổng thể tích đồ uống đã ghi</span>
              <strong className="text-base text-slate-900">
                {activeHydrationSummary.totalBeverageVolumeMl.toLocaleString('vi-VN')} mL
              </strong>
              {activeHydrationSummary.customBeverageGoalMl && (
                <span className="text-[11px] text-[#176B57] ml-1.5">
                  ({activeHydrationSummary.customGoalCompletionPct}% mục tiêu cá nhân)
                </span>
              )}
            </div>
            <div>
              <span className="text-slate-500 block">Tổng nước ước tính (đồ uống + thực phẩm)</span>
              <strong className="text-base text-[#176B57]">
                {activeHydrationSummary.estimatedTotalWaterMl !== null
                  ? `${activeHydrationSummary.estimatedTotalWaterMl.toLocaleString('vi-VN')} mL`
                  : 'Chưa có DL'}
              </strong>
              {activeHydrationSummary.scientificTotalWaterRefMl && (
                <span className="text-[11px] text-slate-500 ml-1.5">
                  / EFSA AI {activeHydrationSummary.scientificTotalWaterRefMl.toLocaleString('vi-VN')} mL
                </span>
              )}
            </div>
          </div>

          {/* Group Filter bar (operates within user's selected priority micronutrients) */}
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  {
                    id: 'all',
                    label: `Tất cả (${trackedMicronutrientIds.length} vi chất + ${visibleEssentialFattyAcids.length} axit béo)`,
                  },
                  { id: 'vitamin', label: `Vitamin (${trackedVitaminCount})` },
                  { id: 'mineral', label: `Khoáng chất (${trackedMineralCount})` },
                  {
                    id: 'fatty_acid',
                    label: `Axit béo thiết yếu (${visibleEssentialFattyAcids.length})`,
                  },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGroupFilter(g.id)}
                  className={`px-3 py-1.5 rounded-xl text-xs font-semibold border transition-colors ${
                    groupFilter === g.id
                      ? 'bg-[#176B57] text-white border-[#176B57]'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-[#72B5A0]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>

            {trackedMicronutrientIds.length < MICRONUTRIENT_DEFINITIONS.length ? (
              <button
                type="button"
                onClick={() =>
                  onSetTrackedMicronutrients(MICRONUTRIENT_DEFINITIONS.map((d) => d.id))
                }
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hiện đủ 24 vi chất
              </button>
            ) : (
              <button
                type="button"
                onClick={onResetTrackedMicronutrients}
                className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Thu gọn về {PRIMARY_MICRONUTRIENT_IDS.length} vi chất ưu tiên
              </button>
            )}
          </div>

          {/* Color Scale Legend for Daily Intake Tracking */}
          <div
            data-testid="daily-intake-color-legend"
            className="flex flex-wrap items-center gap-x-4 gap-y-1.5 rounded-xl bg-white border border-slate-200/80 px-3.5 py-2 text-[11px] text-slate-600 no-print"
          >
            <span className="font-semibold text-slate-700">Thang màu mức ghi nhận/ngày:</span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-3 h-3 rounded-full border"
                style={{ backgroundColor: '#faefdc', borderColor: 'rgba(229, 173, 82, 0.7)' }}
              />
              <span>Dưới 30% mốc</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-6 h-3 rounded-full"
                style={{ background: 'linear-gradient(90deg, #25b694 0%, #156955 100%)' }}
              />
              <span>30% – 200% ngưỡng khuyến cáo</span>
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span
                className="inline-block w-3 h-3 rounded-full"
                style={{ backgroundColor: '#C76C58' }}
              />
              <span>Trên 200% / Vượt giới hạn (trừ DHA + EPA)</span>
            </span>
          </div>

          {/* Essential Fatty Acids Recommended Intake & Daily Tracking (DHA+EPA, Omega-3, Omega-6) */}
          {(groupFilter === 'all' || groupFilter === 'fatty_acid') &&
            visibleEssentialFattyAcids.length === 0 &&
            groupFilter === 'fatty_acid' && (
              <div
                data-testid="efa-filtered-empty-state"
                className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center space-y-2"
              >
                <p className="text-sm font-semibold text-slate-800">
                  Mục Axit béo thiết yếu đang tắt trong bộ lọc
                </p>
                <p className="text-xs text-slate-500">
                  Dữ liệu axit béo từ các sản phẩm Lyna đã ghi trong ngày {selectedDate} vẫn được lưu đầy đủ. Bạn có thể bật lại bất cứ lúc nào.
                </p>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleSetTrackedFattyAcids([...ALL_ESSENTIAL_FATTY_ACID_IDS])}
                    className="px-3.5 py-1.5 rounded-xl bg-[#176B57] text-white text-xs font-semibold"
                  >
                    Bật lại 3 axit béo thiết yếu
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterPanelOpen(true)}
                    className="px-3.5 py-1.5 rounded-xl bg-white border border-slate-200 text-slate-700 text-xs font-semibold"
                  >
                    Mở bộ lọc vi chất
                  </button>
                </div>
              </div>
            )}

          {(groupFilter === 'all' || groupFilter === 'fatty_acid') &&
            visibleEssentialFattyAcids.length > 0 && (
              <div
                data-testid="essential-fatty-acids-section"
                className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-3.5"
              >
                <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900">
                        Theo dõi axit béo thiết yếu ({visibleEssentialFattyAcids.length}/3)
                      </h3>
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#176B57]/12 text-[#176B57]">
                        {referenceStandard === 'vdd2025'
                          ? 'Viện Dinh dưỡng Quốc gia VN (2025)'
                          : 'NASEM DRI (2002–2005) / FAO-WHO (2010)'}
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-600 mt-0.5">
                      Cá nhân hóa cho{' '}
                      <strong className="text-slate-900">
                        {vddComparison.classification.summaryLabel}
                      </strong>{' '}
                      · Chất lượng lipid khẩu phần (VDD): axit béo không no <strong>11–15%</strong>{' '}
                      kcal, axit béo no <strong>7–10%</strong> kcal, trans <strong>0–1%</strong> kcal,
                      lipid động vật <strong>≤ 60%</strong>.
                    </p>
                  </div>
                  {activeMeals.length > 0 && (
                    <div className="flex items-center gap-2 shrink-0 no-print">
                      <label
                        htmlFor="efa-target-meal"
                        className="text-[11px] font-semibold text-slate-600 whitespace-nowrap"
                      >
                        Bữa áp dụng:
                      </label>
                      <select
                        id="efa-target-meal"
                        value={targetMealType ?? ''}
                        onChange={(e) => {
                          setPreferredMealType(e.target.value as MealTypeId);
                          setReplaceItemId('');
                        }}
                        className="rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800"
                      >
                        {activeMeals.map((m) => (
                          <option key={m.mealType} value={m.mealType}>
                            {m.label} ({m.items.length} món)
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {actionToast && (
                  <div className="rounded-xl bg-[#54A987]/15 text-[#176B57] px-3.5 py-2 text-xs font-medium flex items-center gap-2 no-print">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{actionToast}</span>
                  </div>
                )}

                {/* Prioritized Omega-3 S2 & S3 Lyna Supplement Section — strictly scoped to eligible tracked EFAs & clinical restrictions */}
                {!activeReferenceEligible ? (
                  <div
                    data-testid="efa-restriction-notice"
                    className="rounded-xl border border-[#E5AD52]/60 bg-[#faefdc] px-3.5 py-2.5 flex items-start gap-2 text-xs text-[#8c5d12]"
                  >
                    <ShieldAlert className="w-4 h-4 text-[#8c5d12] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">
                      <strong>Đã tắt mốc đối chiếu và gợi ý bổ sung tự động:</strong>{' '}
                      {activeReferenceIneligibleReason ??
                        'Hồ sơ đang bật chỉ định y tế hạn chế nước hoặc điện giải. Hệ thống vẫn hiển thị lượng axit béo thực tế đã ghi nhận theo ngày và theo bữa, nhưng tắt đối chiếu %, chênh lệch và gợi ý bổ sung.'}
                    </span>
                  </div>
                ) : shouldShowOmegaLynaRecommendations({
                    visibleFattyAcidIds: visibleEssentialFattyAcids.map((e) => e.id),
                    referenceStandard,
                    eligibleForReferences: activeReferenceEligible,
                  }) ? (
                  renderOmegaLynaPanel()
                ) : (
                  <div
                    data-testid="efa-lyna-ineligible-notice"
                    className="rounded-xl border border-slate-200 bg-[#F3F6F5] px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-600"
                  >
                    <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
                    <span className="leading-relaxed">
                      {referenceStandard === 'nasem_v3' &&
                      visibleEssentialFattyAcids.some((e) => e.id === 'omega_3')
                        ? 'Sản phẩm Lyna (Nordic Seal Omega-3 S2 & S3) hiện chưa công bố hàm lượng ALA (NASEM) và Omega-6 nên không đề xuất bổ sung cho các chỉ tiêu đang lọc; hãy ưu tiên thực phẩm phù hợp bên dưới.'
                        : 'Sản phẩm Lyna (Ultra Colostrum, Nordic Seal Omega-3 S2 & S3) hiện chưa công bố hàm lượng Omega-6 trên nhãn nên không đề xuất bổ sung cho chỉ tiêu này; hãy ưu tiên các thực phẩm giàu Omega-6 bên dưới.'}
                    </span>
                  </div>
                )}

                {/* Upfront data-coverage notice (honest about regular foods lacking fatty acid data) */}
                <div className="rounded-xl border border-slate-200 bg-[#F3F6F5] px-3.5 py-2.5 flex items-start gap-2 text-xs text-slate-700">
                  <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
                  <span className="leading-relaxed">
                    <strong>Đối chiếu theo dữ liệu đã xác minh.</strong> Lượng ghi nhận hằng ngày
                    tính từ các mục có công bố axit béo (sản phẩm Lyna đã xác minh nhãn); các món ăn
                    thường chưa có dữ liệu axit béo sẽ không bị quy đổi thành <strong>0</strong> hay{' '}
                    <strong>0%</strong>.{' '}
                    {activeSummary.totalFoodItems > 0 ? (
                      <span className="text-slate-600">
                        Ngày {selectedDate} có {activeSummary.totalFoodItems} mục
                        {dailyFattyAcids.contributors.length > 0
                          ? ` (${dailyFattyAcids.contributors.length} mục có dữ liệu axit béo đã xác minh).`
                          : ', chưa có mục nào công bố dữ liệu axit béo.'}
                      </span>
                    ) : (
                      <span className="text-slate-600">
                        Ngày {selectedDate} chưa ghi nhận món ăn nào.
                      </span>
                    )}
                  </span>
                </div>

                {/* Active dietary / allergy filter notice applied to food source chips */}
                {preferences.dietaryPreferences.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500 font-medium">
                      Danh sách thực phẩm tham khảo đang lọc theo Hồ sơ:
                    </span>
                    {preferences.dietaryPreferences.map((prefId) => {
                      const opt = DIETARY_PREFERENCE_OPTIONS.find((o) => o.id === prefId);
                      return (
                        <span
                          key={prefId}
                          className="px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57] font-semibold"
                        >
                          {opt?.label ?? prefId}
                        </span>
                      );
                    })}
                  </div>
                )}

                <div
                  className={`grid grid-cols-1 gap-3.5 ${
                    visibleEssentialFattyAcids.length === 1
                      ? 'md:grid-cols-1'
                      : visibleEssentialFattyAcids.length === 2
                      ? 'md:grid-cols-2'
                      : 'md:grid-cols-2 xl:grid-cols-3'
                  }`}
                >
                  {visibleEssentialFattyAcids.map((efa) => {
                    const isExpanded = expandedFattyAcid === efa.id;
                    const { allowed: allowedFoods, excluded: excludedFoods } =
                      filterEssentialFattyAcidFoodSources(efa.foodSources, preferences);
                    const efaDisabledSubtitle = profile.fluidOrElectrolyteRestriction
                      ? 'Tắt mốc tự động (chỉ định hạn chế nước/điện giải)'
                      : referenceStandard === 'nasem_v3' && profile.age < 19
                      ? 'Tắt mốc tự động (ngoài phạm vi mốc người trưởng thành)'
                      : 'Tắt mốc tự động (nhóm đối tượng đặc biệt)';
                    const efaEval = evaluateEssentialFattyAcidDailyStatus({
                      efa,
                      dailyFattyAcids,
                      referenceStandard,
                      eligibleForReferences: activeReferenceEligible,
                      ineligibleReason: activeReferenceIneligibleReason,
                    });
                    const vs = efaEval.visualStyle;
                    const srcTag = efaEval.sourceShortTag;

                    const isDhaEpa = efa.id === 'dha_epa';
                    const efaCoverage =
                      efaEval.totalItemsCount <= 0
                        ? null
                        : efaEval.coveredCount <= 0
                        ? { state: 'none' as const, label: `0/${efaEval.totalItemsCount} món có dữ liệu` }
                        : efaEval.coveredCount < efaEval.totalItemsCount
                        ? {
                            state: 'partial' as const,
                            label: `Tổng đã biết: ${efaEval.coveredCount}/${efaEval.totalItemsCount} món có dữ liệu`,
                          }
                        : {
                            state: 'full' as const,
                            label: `Đủ dữ liệu (${efaEval.coveredCount}/${efaEval.totalItemsCount} món)`,
                          };
                    const isEfaPartial = efaCoverage?.state === 'partial';

                    return (
                      <div
                        key={efa.id}
                        data-testid={`efa-tracking-card-${efa.id}`}
                        className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 break-inside-avoid flex flex-col justify-between shadow-[0_1px_2px_rgba(15,23,42,0.03)]"
                      >
                        <div className="space-y-2.5">
                          {/* Header row unified with Hình 4 (Overview PDF card layout) */}
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h4 className="text-sm font-bold text-slate-900">{efa.labelVi}</h4>
                                <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F3F6F5] text-slate-600">
                                  {efaEval.unitShort}
                                </span>
                                {efa.isFallbackSource && (
                                  <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#faefdc] text-[#8c5d12]">
                                    {srcTag} (nguồn thay thế)
                                  </span>
                                )}
                              </div>
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {!activeReferenceEligible
                                  ? efaDisabledSubtitle
                                  : `Nhu cầu khuyến nghị: ${efa.targetDisplay}`}
                              </p>
                              {efaCoverage && (
                                <span
                                  className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                    efaCoverage.state === 'full'
                                      ? 'bg-[#EDF7F2] text-[#156955]'
                                      : efaCoverage.state === 'partial'
                                      ? 'bg-[#faefdc] text-[#8c5d12]'
                                      : 'bg-slate-100 text-slate-600'
                                  }`}
                                >
                                  {efaCoverage.label}
                                </span>
                              )}
                            </div>

                            <div className="text-right shrink-0">
                              <strong
                                className="inline-block text-sm sm:text-base font-bold rounded-lg px-2 py-0.5"
                                style={{
                                  backgroundColor: vs.valueBg,
                                  color: vs.valueText,
                                }}
                              >
                                {efaEval.totalDisplay}
                              </strong>
                              {!isDhaEpa &&
                                activeReferenceEligible &&
                                efaEval.displayPercentText !== null && (
                                  <span
                                    className="text-[11px] font-semibold block mt-0.5"
                                    style={{ color: vs.percentText }}
                                  >
                                    {efaEval.displayPercentText}%
                                  </span>
                                )}
                            </div>
                          </div>

                          {/* Progress bar + delta/source row (hidden when reference_disabled) */}
                          {activeReferenceEligible && efaEval.exactPercentOfTarget !== null ? (
                            <div className="space-y-1">
                              <div
                                className="h-2.5 rounded-full overflow-hidden"
                                style={{ backgroundColor: vs.barTrackBg }}
                              >
                                <div
                                  className="h-full rounded-full transition-all"
                                  style={{
                                    background: vs.barFillBackground,
                                    width: `${
                                      efaEval.exactPercentOfTarget > 0
                                        ? Math.max(4, Math.min(100, efaEval.exactPercentOfTarget))
                                        : 0
                                    }%`,
                                  }}
                                />
                              </div>
                              <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-slate-500">
                                <span>
                                  {efaEval.deltaToTarget !== null && efaEval.deltaToTarget < 0
                                    ? `${isEfaPartial ? 'Còn thiếu (trên DL đã biết): ' : 'Còn thiếu: '}${formatMicronutrientAmount(
                                        Math.abs(efaEval.deltaToTarget),
                                        efaEval.unitShort
                                      )}`
                                    : isDhaEpa || (efaEval.deltaToTarget !== null && efaEval.deltaToTarget === 0)
                                    ? isEfaPartial
                                      ? 'Đạt nhu cầu khuyến nghị (trên DL đã biết)'
                                      : 'Đạt nhu cầu khuyến nghị'
                                    : efaEval.deltaToTarget !== null && efaEval.deltaToTarget > 0
                                    ? `${isEfaPartial ? 'Vượt mốc (trên DL đã biết): +' : 'Vượt mốc: +'}${formatMicronutrientAmount(
                                        efaEval.deltaToTarget,
                                        efaEval.unitShort
                                      )}`
                                    : 'Đạt nhu cầu khuyến nghị'}
                                </span>
                                <span>Nguồn: {formatShortSourceCitation(efa.sourceLabel)}</span>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-1">
                              <div className="h-2 rounded-full overflow-hidden bg-slate-100" />
                              <div className="flex items-center justify-between text-[10px] text-slate-500">
                                <span>
                                  {efaEval.attainmentState === 'reference_disabled'
                                    ? efaEval.totalKnown !== null
                                      ? 'Đã ghi nhận (tắt mốc tự động)'
                                      : 'Không có dữ liệu công bố (tắt mốc tự động)'
                                    : efaEval.attainmentState === 'no_entries'
                                    ? 'Chưa có dữ liệu hôm nay'
                                    : efa.id === 'omega_3' && referenceStandard === 'nasem_v3'
                                    ? 'Không cộng DHA/EPA vào mốc ALA'
                                    : 'Không có dữ liệu công bố'}
                                </span>
                                <span>Nguồn: {formatShortSourceCitation(efa.sourceLabel)}</span>
                              </div>
                            </div>
                          )}

                          {efaEval.subBreakdownText && (
                            <p className="text-[10px] text-slate-600 bg-[#F3F6F5] rounded-lg px-2.5 py-1">
                              {efaEval.subBreakdownText}
                            </p>
                          )}

                          {/* Per-meal breakdown strip matching Vitamin & Mineral cards */}
                          {efaEval.mealContributions.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1 pt-0.5">
                              <span className="text-[10px] font-semibold text-slate-500 mr-0.5">
                                Theo bữa:
                              </span>
                              {efaEval.mealContributions.map((mc) => (
                                <span
                                  key={mc.mealType}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#F3F6F5] text-[10px] text-slate-700"
                                >
                                  <span>
                                    {mc.mealLabel}:{' '}
                                    <strong>
                                      {formatMicronutrientAmount(mc.amount, efaEval.unitShort)}
                                    </strong>
                                  </span>
                                  {mc.coveredCount < mc.totalCount && (
                                    <span className="text-slate-500">
                                      ({mc.coveredCount}/{mc.totalCount} mục)
                                    </span>
                                  )}
                                </span>
                              ))}
                            </div>
                          )}

                          {/* Allergy-filtered individual food sources with quick add (hidden when automatic suggestions are disabled) */}
                          {activeReferenceEligible && (
                            <div className="space-y-1.5 pt-0.5">
                              {allowedFoods.length > 0 ? (
                                <>
                                  <div className="flex flex-wrap gap-1.5">
                                    {allowedFoods.map((src) => {
                                      const linkedFood = resolveLinkedEfaFood(src.linkedFoodId);
                                      if (linkedFood) {
                                        const weightG = resolveDefaultEfaWeightG(linkedFood);
                                        const calc = calculateNutrientsForWeight(
                                          linkedFood.nutrientsPer100g,
                                          weightG
                                        );
                                        return (
                                          <button
                                            key={src.id}
                                            type="button"
                                            disabled={isDayLocked || !targetMealType}
                                            onClick={() => handleQuickAddEfaFood(linkedFood, src.label)}
                                            title={`Thêm ${linkedFood.name} (${weightG} g · ${Math.round(calc.energyKcal)} kcal) vào ${targetMeal?.label ?? 'bữa ăn'}`}
                                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-[#F9FBFA] hover:bg-[#176B57] text-slate-800 hover:text-white border border-[#176B57]/35 text-[10px] font-medium transition-colors disabled:opacity-40"
                                          >
                                            <span>{src.label}</span>
                                            <Plus className="w-2.5 h-2.5" />
                                          </button>
                                        );
                                      }
                                      return (
                                        <span
                                          key={src.id}
                                          className="px-2 py-0.5 rounded-md bg-[#F9FBFA] border border-slate-200/70 text-[10px] text-slate-600"
                                        >
                                          {src.label}
                                        </span>
                                      );
                                    })}
                                  </div>
                                  {allowedFoods.some((src) =>
                                    Boolean(resolveLinkedEfaFood(src.linkedFoodId))
                                  ) && (
                                    <p className="text-[10px] text-[#176B57]">
                                      Bấm thực phẩm có dấu + để thêm nhanh vào{' '}
                                      {targetMeal?.label ?? 'bữa đang chọn'}.
                                    </p>
                                  )}
                                </>
                              ) : (
                                <p className="text-[10px] text-[#8c5d12] bg-[#faefdc] rounded-lg px-2 py-1">
                                  Các thực phẩm gợi ý mặc định đã bị ẩn do bộ lọc dị ứng/chế độ ăn hiện
                                  tại.
                                </p>
                              )}
                              {excludedFoods.length > 0 && (
                                <p className="text-[10px] text-slate-500">
                                  Đã ẩn {excludedFoods.length} thực phẩm theo bộ lọc dị ứng/chế độ ăn
                                  trong Hồ sơ.
                                </p>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Bottom status pill (matching Vitamin & Mineral / Image 2 alert style) + actions */}
                        <div className="space-y-2 pt-1">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span
                              data-testid={`efa-status-badge-${efa.id}`}
                              data-tone={vs.tone}
                              className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
                              style={{
                                backgroundColor: vs.badgeBg,
                                color: vs.badgeText,
                                borderColor: vs.badgeBorder,
                              }}
                            >
                              {efaEval.statusLabel}
                            </span>

                            <div className="flex items-center gap-2 no-print shrink-0">
                              {activeReferenceEligible && (
                                <button
                                  type="button"
                                  onClick={() => openFattyAcidFoodSuggestions(efa.id)}
                                  className="text-[11px] font-semibold text-[#176B57] hover:underline"
                                >
                                  Gợi ý món
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => setExpandedFattyAcid(isExpanded ? null : efa.id)}
                                className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                                aria-expanded={isExpanded}
                              >
                                Chi tiết
                                {isExpanded ? (
                                  <ChevronUp className="w-3.5 h-3.5" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="pt-2.5 mt-1 border-t border-slate-100 space-y-2 text-[11px] text-slate-600 leading-relaxed">
                              <p>{efaEval.statusDetail}</p>
                              <p>
                                <strong className="text-slate-800">Nhóm đối tượng:</strong>{' '}
                                {efa.sourceScope}
                              </p>
                              <p>
                                <strong className="text-slate-800">Vai trò:</strong> {efa.roleSummary}
                              </p>
                              <p className="bg-[#F3F6F5] rounded-lg px-2.5 py-1.5 text-slate-700">
                                <strong>
                                  {efa.isFallbackSource
                                    ? `Nguồn thay thế (${formatShortSourceCitation(efa.sourceLabel)}):`
                                    : `Nguồn (${formatShortSourceCitation(efa.sourceLabel)}):`}
                                </strong>{' '}
                                {stripCitationLocatorsFromNote(efa.note)}
                              </p>
                              {efaEval.contributors.length > 0 && (
                                <div className="space-y-1">
                                  <p className="font-semibold text-slate-800">
                                    Đóng góp từ từng mục trong ngày:
                                  </p>
                                  {efaEval.contributors.map((c) => (
                                    <div
                                      key={c.itemId}
                                      className="flex items-center justify-between gap-2 bg-slate-50 rounded-lg px-2.5 py-1"
                                    >
                                      <span className="truncate pr-2">
                                        {c.name} ({c.servingLabel} · {c.mealLabel})
                                      </span>
                                      <span className="font-semibold text-slate-800 shrink-0">
                                        {formatMicronutrientAmount(c.amount, efaEval.unitShort)} (
                                        {c.sharePct}%)
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

          {groupFilter === 'fatty_acid' ? null : activeSummary.totalFoodItems === 0 &&
            referenceStandard === 'nasem_v3' ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-800">Chưa có ghi chép</p>
              <p className="text-xs text-slate-500">
                Ngày {selectedDate} chưa ghi nhận món ăn nào (hệ thống không quy đổi ngày trống thành 0).
              </p>
            </div>
          ) : filteredDailyItems.length === 0 ? (
            groupFilter === 'all' && visibleEssentialFattyAcids.length > 0 ? null : (
              <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center space-y-2">
                <p className="text-sm font-semibold text-slate-800">
                  Không có vi chất nào đang được hiển thị theo bộ lọc
                </p>
                <p className="text-xs text-slate-500">
                  Dữ liệu của tất cả 24 vi chất trong ngày {selectedDate} vẫn được lưu đầy đủ. Mở bộ lọc phía trên để chọn thêm vi chất muốn xem.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setGroupFilter('all');
                    setFilterPanelOpen(true);
                  }}
                  className="px-3.5 py-1.5 rounded-xl bg-[#176B57] text-white text-xs font-semibold"
                >
                  Mở bộ lọc vi chất
                </button>
              </div>
            )
          ) : referenceStandard === 'vdd2025' ? (
            <div className="space-y-3.5">
              {!vddComparison.eligibleForReferences && (
                <div className="rounded-2xl border border-[#E5AD52]/60 bg-[#E5AD52]/10 px-4 py-3 text-xs text-[#8c5d12] flex items-start gap-2">
                  <ShieldAlert className="w-4 h-4 text-[#b57c1e] shrink-0 mt-0.5" />
                  <span>
                    <strong>Đã tắt mốc đối chiếu tự động:</strong>{' '}
                    {vddComparison.ineligibleReason ??
                      'Hồ sơ có chỉ định y tế hạn chế nước hoặc điện giải (natri/kali). Hệ thống vẫn hiển thị lượng thực tế đã ghi theo ngày và theo bữa, nhưng ẩn tỷ lệ %, chênh lệch và kết luận đạt/vượt mốc dân số chung.'}
                  </span>
                </div>
              )}

              {activeSummary.totalFoodItems === 0 && (
                <div className="rounded-2xl border border-slate-200/80 bg-[#F3F6F5] px-4 py-3 text-xs text-slate-700 flex items-start gap-2">
                  <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
                  <span>
                    Ngày <strong>{selectedDate}</strong> chưa có món ăn nào trong Nhật ký (không quy đổi ngày trống thành 0).
                    {vddComparison.eligibleForReferences
                      ? ' Bên dưới là mốc khuyến nghị Viện Dinh dưỡng Quốc gia VN (2025) cho đối tượng của bạn; khi bạn ghi nhận bữa ăn, hệ thống sẽ tự động đối chiếu lượng hấp thu theo từng bữa.'
                      : ' Do hồ sơ đang bật chỉ định hạn chế dịch/điện giải, hệ thống chỉ tổng hợp lượng thực tế đã ghi và tắt mốc đối chiếu tự động.'}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {filteredVddItems.map((cmp) => {
                  const item = cmp.baseSummary;
                  const target = cmp.vddTarget;
                  const isExpanded = expandedNutrient === cmp.nutrientId;
                  const isSodium = cmp.nutrientId === 'sodium';

                  const exactVddPct =
                    vddComparison.eligibleForReferences &&
                    cmp.totalKnown !== null &&
                    target.targetValue > 0
                      ? cmp.exactPercentOfVdd ?? (cmp.totalKnown / target.targetValue) * 100
                      : null;
                  const displayVddPctText =
                    exactVddPct !== null ? formatExactDisplayPercent(exactVddPct) : null;

                  const vs = resolveDailyIntakeVisualStyle({
                    percentOfTarget: exactVddPct,
                    status: cmp.status,
                    isLimitNutrient: isSodium,
                    totalKnown: cmp.totalKnown,
                    targetValue: vddComparison.eligibleForReferences ? target.targetValue : null,
                  });
                  const alertStatusLabel = formatDailyIntakeAlertLabel({
                    percentOfTarget: exactVddPct,
                    status: cmp.status,
                    fallbackLabel: cmp.statusLabel,
                    coveredItemCount: cmp.coveredItemCount,
                    totalItemCount: cmp.totalItemCount,
                    standardLabel: 'VDD',
                    isLimitNutrient: isSodium,
                    totalKnown: cmp.totalKnown,
                    targetValue: vddComparison.eligibleForReferences ? target.targetValue : null,
                    unit: target.unit,
                    isDayComplete: activeDiary.isComplete,
                  });

                  const vddCoverage =
                    cmp.totalItemCount <= 0
                      ? null
                      : cmp.coveredItemCount <= 0
                      ? { state: 'none' as const, label: `0/${cmp.totalItemCount} món có dữ liệu` }
                      : cmp.coveredItemCount < cmp.totalItemCount
                      ? {
                          state: 'partial' as const,
                          label: `Tổng đã biết: ${cmp.coveredItemCount}/${cmp.totalItemCount} món có dữ liệu`,
                        }
                      : {
                          state: 'full' as const,
                          label: `Đủ dữ liệu (${cmp.coveredItemCount}/${cmp.totalItemCount} món)`,
                        };
                  const isVddPartial = vddCoverage?.state === 'partial';
                  const vddSourceCitation = formatShortSourceCitation(
                    target.sourceLabel ?? target.tableRef
                  );

                  return (
                    <div
                      key={cmp.nutrientId}
                      data-testid={`micro-card-${cmp.nutrientId}`}
                      className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 break-inside-avoid"
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <h4 className="text-sm font-bold text-slate-900">
                              {item.nutrient.labelVi}
                            </h4>
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F3F6F5] text-slate-600">
                              {target.unit}
                            </span>
                            {item.hasUserEnteredData && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#4D86C5]/15 text-[#376ba6]">
                                Người dùng nhập
                              </span>
                            )}
                            {item.hasEstimatedData && (
                              <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12]">
                                Có ước tính
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 mt-0.5">
                            {!vddComparison.eligibleForReferences
                              ? 'Tắt mốc tự động (chỉ định hạn chế nước/điện giải)'
                              : isSodium
                              ? `Giới hạn khuyến nghị: < ${target.targetValue.toLocaleString('vi-VN')} ${target.unit}`
                              : `Nhu cầu khuyến nghị: ${target.targetValue.toLocaleString('vi-VN')} ${target.unit}`}
                          </p>
                          {vddCoverage && (
                            <span
                              className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                                vddCoverage.state === 'full'
                                  ? 'bg-[#EDF7F2] text-[#156955]'
                                  : vddCoverage.state === 'partial'
                                  ? 'bg-[#faefdc] text-[#8c5d12]'
                                  : 'bg-slate-100 text-slate-600'
                              }`}
                            >
                              {vddCoverage.label}
                            </span>
                          )}
                        </div>

                        <div className="text-right shrink-0">
                          <strong
                            className="inline-block text-sm sm:text-base font-bold rounded-lg px-2 py-0.5"
                            style={{
                              backgroundColor: vs.valueBg,
                              color: vs.valueText,
                            }}
                          >
                            {cmp.totalKnown !== null
                              ? formatMicronutrientAmount(cmp.totalKnown, target.unit)
                              : cmp.totalItemCount === 0
                              ? '—'
                              : 'Chưa có DL'}
                          </strong>
                          {vddComparison.eligibleForReferences &&
                            displayVddPctText !== null &&
                            !isSodium && (
                              <span
                                className="text-[11px] font-semibold block mt-0.5"
                                style={{ color: vs.percentText }}
                              >
                                {displayVddPctText}%
                              </span>
                            )}
                        </div>
                      </div>

                      {/* Progress / Limit bar (unified with Hình 4) */}
                      {!vddComparison.eligibleForReferences ? (
                        <div className="space-y-1">
                          <div className="h-2 rounded-full overflow-hidden bg-slate-100" />
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>
                              {cmp.totalKnown !== null
                                ? 'Đã ghi nhận (tắt mốc tự động)'
                                : cmp.totalItemCount === 0
                                ? 'Chưa có dữ liệu hôm nay'
                                : 'Không có dữ liệu công bố (tắt mốc tự động)'}
                            </span>
                            <span>Nguồn: {vddSourceCitation}</span>
                          </div>
                        </div>
                      ) : isSodium && cmp.totalKnown !== null ? (
                        <div className="space-y-1">
                          <div
                            className="h-2.5 rounded-full overflow-hidden relative"
                            style={{ backgroundColor: vs.barTrackBg }}
                          >
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                background: vs.barFillBackground,
                                width: `${Math.min(100, (cmp.totalKnown / target.targetValue) * 100)}%`,
                              }}
                            />
                          </div>
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>
                              {cmp.status === 'above_guideline_limit' ||
                              cmp.totalKnown > target.targetValue + 0.05
                                ? `${isVddPartial ? 'Tổng đã biết vượt giới hạn' : 'Vượt giới hạn'} (+${formatMicronutrientAmount(
                                    cmp.totalKnown - target.targetValue,
                                    target.unit
                                  )})`
                                : cmp.status === 'at_guideline_limit' ||
                                  Math.abs(cmp.totalKnown - target.targetValue) < 0.05
                                ? `${
                                    isVddPartial
                                      ? 'Tổng đã biết chạm mốc giới hạn'
                                      : 'Đã chạm mốc giới hạn'
                                  } ${target.targetValue.toLocaleString('vi-VN')} ${target.unit}`
                                : isVddPartial
                                ? `Dưới giới hạn (trên DL đã biết · thiếu ${Math.max(
                                    1,
                                    cmp.totalItemCount - cmp.coveredItemCount
                                  )} món)`
                                : `Trong giới hạn (< ${target.targetValue.toLocaleString('vi-VN')} ${target.unit})`}
                            </span>
                            <span>Nguồn: {vddSourceCitation}</span>
                          </div>
                        </div>
                      ) : exactVddPct !== null ? (
                        <div className="space-y-1">
                          <div
                            className="h-2.5 rounded-full overflow-hidden"
                            style={{ backgroundColor: vs.barTrackBg }}
                          >
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                background: vs.barFillBackground,
                                width: `${
                                  exactVddPct > 0
                                    ? Math.max(4, Math.min(100, exactVddPct))
                                    : 0
                                }%`,
                              }}
                            />
                          </div>
                          {cmp.deltaToTarget !== null && (
                            <div className="flex items-center justify-between text-[10px] text-slate-500">
                              <span>
                                {cmp.deltaToTarget < 0
                                  ? `${isVddPartial ? 'Còn thiếu (trên DL đã biết): ' : 'Còn thiếu: '}${formatMicronutrientAmount(
                                      Math.abs(cmp.deltaToTarget),
                                      target.unit
                                    )}`
                                  : cmp.deltaToTarget === 0
                                  ? isVddPartial
                                    ? 'Đạt nhu cầu khuyến nghị (trên DL đã biết)'
                                    : 'Đạt nhu cầu khuyến nghị'
                                  : `${isVddPartial ? 'Vượt mốc (trên DL đã biết): +' : 'Vượt mốc: +'}${formatMicronutrientAmount(
                                      cmp.deltaToTarget,
                                      target.unit
                                    )}`}
                              </span>
                              <span>Nguồn: {vddSourceCitation}</span>
                            </div>
                          )}
                        </div>
                      ) : (
                        <div className="space-y-1">
                          <div className="h-2 rounded-full overflow-hidden bg-slate-100" />
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>
                              {cmp.totalItemCount === 0
                                ? 'Chưa có dữ liệu hôm nay'
                                : 'Không có dữ liệu công bố'}
                            </span>
                            <span>Nguồn: {vddSourceCitation}</span>
                          </div>
                        </div>
                      )}

                      {/* Per-meal absorbed contribution strip (strictly synchronized with daily summary) */}
                      {cmp.mealContributions.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1 pt-0.5">
                          <span className="text-[10px] font-semibold text-slate-500 mr-0.5">
                            Theo bữa:
                          </span>
                          {cmp.mealContributions.map((mc) => (
                            <span
                              key={mc.mealType}
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md bg-[#F3F6F5] text-[10px] text-slate-700"
                            >
                              <span>
                                {mc.mealLabel}:{' '}
                                <strong>{formatMicronutrientAmount(mc.amount, target.unit)}</strong>
                              </span>
                              {mc.hasRetrospectiveData && (
                                <span className="px-1 py-0.2 rounded bg-[#E5AD52]/25 text-[#8c5d12] font-semibold">
                                  Hồi cứu
                                </span>
                              )}
                              {!mc.hasRetrospectiveData && mc.hasEstimatedData && (
                                <span className="px-1 py-0.2 rounded bg-[#E5AD52]/20 text-[#8c5d12] font-semibold">
                                  Ước tính
                                </span>
                              )}
                              {mc.missingItemCount > 0 && (
                                <span className="text-slate-500">
                                  ({mc.coveredItemCount}/{mc.totalItemCount} món)
                                </span>
                              )}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Status label & expand toggle */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                        <span
                          data-testid={`micro-status-badge-${cmp.nutrientId}`}
                          data-tone={vs.tone}
                          className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
                          style={{
                            backgroundColor: vs.badgeBg,
                            color: vs.badgeText,
                            borderColor: vs.badgeBorder,
                          }}
                        >
                          {alertStatusLabel}
                        </span>

                        <div className="flex items-center gap-2 no-print">
                          {vddComparison.eligibleForReferences && !isSodium && (
                            <button
                              type="button"
                              onClick={() => openNutrientFoodSuggestions(cmp.nutrientId)}
                              className="text-[11px] font-semibold text-[#176B57] hover:underline"
                            >
                              Gợi ý món
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedNutrient(isExpanded ? null : cmp.nutrientId)
                            }
                            className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                            aria-expanded={isExpanded}
                          >
                            Chi tiết
                            {isExpanded ? (
                              <ChevronUp className="w-3.5 h-3.5" />
                            ) : (
                              <ChevronDown className="w-3.5 h-3.5" />
                            )}
                          </button>
                        </div>
                      </div>

                      {isExpanded && (
                        <div className="pt-2.5 mt-1 border-t border-slate-100 space-y-2 text-[11px] text-slate-600">
                          <p>{cmp.statusDetail}</p>
                          <p className="bg-[#F3F6F5] rounded-lg px-2.5 py-1.5 text-slate-700">
                            <strong>
                              {target.isFallbackSource
                                ? `Nguồn thay thế (${formatShortSourceCitation(target.sourceLabel ?? target.tableRef)}):`
                                : `Nguồn (${formatShortSourceCitation(target.sourceLabel ?? target.tableRef)}):`}
                            </strong>{' '}
                            {stripCitationLocatorsFromNote(target.note)}{' '}
                            {target.codexNrv !== '—' && `(Codex NRV nhãn: ${target.codexNrv}).`}
                          </p>
                          {target.ulValue !== null && (
                            <p>
                              <strong>
                                {target.isUlFallbackSource
                                  ? 'Ngưỡng tối đa (UL — nguồn thay thế):'
                                  : 'Ngưỡng tối đa (UL) VDD 2025:'}
                              </strong>{' '}
                              {target.ulValue.toLocaleString('vi-VN')} {target.unit} —{' '}
                              {target.isUlFallbackSource
                                ? `${target.ulSourceLabel} (${target.ulSourceVersion}; ${target.ulSourceScope}).`
                                : target.ulApplicableToTotalDiet
                                ? 'áp dụng cho tổng khẩu phần.'
                                : 'chỉ áp dụng cho nguồn bổ sung/tăng cường hoặc dạng tiền chất riêng, KHÔNG so với tổng thực phẩm thông thường.'}
                            </p>
                          )}
                          {item.contributors.length > 0 && (
                            <div className="space-y-1">
                              <p className="font-semibold text-slate-800">
                                Đóng góp từ từng món ăn trong ngày:
                              </p>
                              {item.contributors.map((c, idx) => (
                                <div
                                  key={`${c.foodId}-${idx}`}
                                  className="flex items-center justify-between gap-2 bg-slate-50 rounded-lg px-2.5 py-1"
                                >
                                  <span className="truncate pr-2 flex flex-wrap items-center gap-1.5">
                                    <span>
                                      {c.foodName} ({c.categoryLabel} · {c.mealLabel})
                                    </span>
                                    {c.sourceId && (
                                      <span className="text-[10px] text-slate-500 shrink-0">
                                        · {formatMicronutrientSourceLabel(c.sourceId)}
                                        {c.recordId ? ` (${c.recordId})` : ''}
                                      </span>
                                    )}
                                    {c.isRetrospective ? (
                                      <span className="px-1.5 py-0.5 rounded bg-[#E5AD52]/25 text-[#8c5d12] text-[10px] font-semibold shrink-0">
                                        Ước tính hồi cứu
                                      </span>
                                    ) : c.status === 'estimated' ? (
                                      <span className="px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12] text-[10px] font-semibold shrink-0">
                                        Ước tính
                                      </span>
                                    ) : null}
                                  </span>
                                  <span className="font-semibold text-slate-800 shrink-0">
                                    {formatMicronutrientAmount(c.amount, target.unit)} ({c.sharePct}%)
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredDailyItems.map((item) => {
                const isExpanded = expandedNutrient === item.nutrient.id;
                const isSodium = item.nutrient.id === 'sodium';
                const sourceObj = item.targetRef
                  ? DATA_SOURCE_MAP_V3[item.targetRef.sourceId]
                  : null;

                const exactNasemPct =
                  !isSodium &&
                  activeSummary.eligibleForReferences &&
                  item.totalKnown !== null &&
                  item.targetRef &&
                  item.targetRef.value > 0
                    ? (item.totalKnown / item.targetRef.value) * 100
                    : null;
                const displayNasemPctText =
                  exactNasemPct !== null ? formatExactDisplayPercent(exactNasemPct) : null;

                const vs = resolveDailyIntakeVisualStyle({
                  percentOfTarget: exactNasemPct,
                  status: item.status,
                  isLimitNutrient: isSodium,
                  totalKnown: item.totalKnown,
                  targetValue: item.targetRef?.value ?? null,
                });
                const alertStatusLabel = formatDailyIntakeAlertLabel({
                  percentOfTarget: exactNasemPct,
                  status: item.status,
                  fallbackLabel: item.statusLabel,
                  coveredItemCount: item.coveredItemCount,
                  totalItemCount: item.totalItemCount,
                  standardLabel: 'NASEM',
                  isLimitNutrient: isSodium,
                  totalKnown: item.totalKnown,
                  targetValue: item.targetRef?.value ?? null,
                  unit: item.nutrient.unit,
                  isDayComplete: activeDiary.isComplete,
                });

                const nasemCoverage =
                  item.totalItemCount <= 0
                    ? null
                    : item.coveredItemCount <= 0
                    ? { state: 'none' as const, label: `0/${item.totalItemCount} món có dữ liệu` }
                    : item.coveredItemCount < item.totalItemCount
                    ? {
                        state: 'partial' as const,
                        label: `Tổng đã biết: ${item.coveredItemCount}/${item.totalItemCount} món có dữ liệu`,
                      }
                    : {
                        state: 'full' as const,
                        label: `Đủ dữ liệu (${item.coveredItemCount}/${item.totalItemCount} món)`,
                      };
                const isNasemPartial = nasemCoverage?.state === 'partial';
                const nasemDisabledSubtitle = profile.fluidOrElectrolyteRestriction
                  ? 'Tắt mốc tự động (chỉ định hạn chế nước/điện giải)'
                  : profile.age < 19
                  ? 'Tắt mốc tự động (ngoài phạm vi mốc người trưởng thành)'
                  : 'Tắt mốc tự động (nhóm đối tượng đặc biệt)';
                const nasemSourceCitation = formatShortSourceCitation(
                  sourceObj?.title ?? 'NASEM DRI (2019)'
                );
                const nasemDelta =
                  item.totalKnown !== null && item.targetRef
                    ? Math.round((item.totalKnown - item.targetRef.value) * 100) / 100
                    : null;

                return (
                  <div
                    key={item.nutrient.id}
                    data-testid={`micro-card-${item.nutrient.id}`}
                    className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 break-inside-avoid"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <h4 className="text-sm font-bold text-slate-900">
                            {item.nutrient.labelVi}
                          </h4>
                          <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#F3F6F5] text-slate-600">
                            {item.nutrient.unit}
                          </span>
                          {item.hasUserEnteredData && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#4D86C5]/15 text-[#376ba6]">
                              Người dùng nhập
                            </span>
                          )}
                          {item.hasEstimatedData && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12]">
                              Có ước tính
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-slate-500 mt-0.5">
                          {!activeSummary.eligibleForReferences
                            ? nasemDisabledSubtitle
                            : item.targetRef
                            ? isSodium
                              ? `Giới hạn khuyến nghị: < ${item.targetRef.value.toLocaleString('vi-VN')} ${item.targetRef.unit}`
                              : `Nhu cầu khuyến nghị: ${item.targetRef.value.toLocaleString('vi-VN')} ${item.targetRef.unit}`
                            : 'Chưa có mốc tham chiếu'}
                        </p>
                        {nasemCoverage && (
                          <span
                            className={`inline-block mt-1 px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              nasemCoverage.state === 'full'
                                ? 'bg-[#EDF7F2] text-[#156955]'
                                : nasemCoverage.state === 'partial'
                                ? 'bg-[#faefdc] text-[#8c5d12]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {nasemCoverage.label}
                          </span>
                        )}
                      </div>

                      <div className="text-right shrink-0">
                        <strong
                          className="inline-block text-sm sm:text-base font-bold rounded-lg px-2 py-0.5"
                          style={{
                            backgroundColor: vs.valueBg,
                            color: vs.valueText,
                          }}
                        >
                          {item.totalKnown !== null
                            ? formatMicronutrientAmount(item.totalKnown, item.nutrient.unit)
                            : item.totalItemCount === 0
                            ? '—'
                            : 'Chưa có DL'}
                        </strong>
                        {displayNasemPctText !== null && !isSodium && (
                          <span
                            className="text-[11px] font-semibold block mt-0.5"
                            style={{ color: vs.percentText }}
                          >
                            {displayNasemPctText}%
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Visual bar (unified with Hình 4) */}
                    {!activeSummary.eligibleForReferences ? (
                      <div className="space-y-1">
                        <div className="h-2 rounded-full overflow-hidden bg-slate-100" />
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>
                            {item.totalKnown !== null
                              ? 'Đã ghi nhận (tắt mốc tự động)'
                              : item.totalItemCount === 0
                              ? 'Chưa có dữ liệu hôm nay'
                              : 'Không có dữ liệu công bố (tắt mốc tự động)'}
                          </span>
                          <span>Nguồn: {nasemSourceCitation}</span>
                        </div>
                      </div>
                    ) : isSodium && item.totalKnown !== null && item.targetRef ? (
                      <div className="space-y-1">
                        <div
                          className="h-2.5 rounded-full overflow-hidden relative"
                          style={{ backgroundColor: vs.barTrackBg }}
                        >
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              background: vs.barFillBackground,
                              width: `${Math.min(100, (item.totalKnown / item.targetRef.value) * 100)}%`,
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>
                            {item.status === 'above_guideline_limit' ||
                            item.totalKnown > item.targetRef.value + 0.05
                              ? `${isNasemPartial ? 'Tổng đã biết vượt giới hạn' : 'Vượt giới hạn'} (+${formatMicronutrientAmount(
                                  item.totalKnown - item.targetRef.value,
                                  item.nutrient.unit
                                )})`
                              : item.status === 'at_guideline_limit' ||
                                Math.abs(item.totalKnown - item.targetRef.value) < 0.05
                              ? `${
                                  isNasemPartial
                                    ? 'Tổng đã biết chạm mốc giới hạn'
                                    : 'Đã chạm mốc giới hạn'
                                } ${item.targetRef.value.toLocaleString('vi-VN')} ${item.nutrient.unit}`
                              : isNasemPartial
                              ? `Dưới giới hạn (trên DL đã biết · thiếu ${Math.max(
                                  1,
                                  item.totalItemCount - item.coveredItemCount
                                )} món)`
                              : `Trong giới hạn (< ${item.targetRef.value.toLocaleString('vi-VN')} ${item.nutrient.unit})`}
                          </span>
                          <span>Nguồn: {nasemSourceCitation}</span>
                        </div>
                      </div>
                    ) : exactNasemPct !== null ? (
                      <div className="space-y-1">
                        <div
                          className="h-2.5 rounded-full overflow-hidden"
                          style={{ backgroundColor: vs.barTrackBg }}
                        >
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              background: vs.barFillBackground,
                              width: `${
                                exactNasemPct > 0 ? Math.max(4, Math.min(100, exactNasemPct)) : 0
                              }%`,
                            }}
                          />
                        </div>
                        {nasemDelta !== null && (
                          <div className="flex items-center justify-between text-[10px] text-slate-500">
                            <span>
                              {nasemDelta < 0
                                ? `${isNasemPartial ? 'Còn thiếu (trên DL đã biết): ' : 'Còn thiếu: '}${formatMicronutrientAmount(
                                    Math.abs(nasemDelta),
                                    item.nutrient.unit
                                  )}`
                                : nasemDelta === 0
                                ? isNasemPartial
                                  ? 'Đạt nhu cầu khuyến nghị (trên DL đã biết)'
                                  : 'Đạt nhu cầu khuyến nghị'
                                : `${isNasemPartial ? 'Vượt mốc (trên DL đã biết): +' : 'Vượt mốc: +'}${formatMicronutrientAmount(
                                    nasemDelta,
                                    item.nutrient.unit
                                  )}`}
                            </span>
                            <span>Nguồn: {nasemSourceCitation}</span>
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <div className="h-2 rounded-full overflow-hidden bg-slate-100" />
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>
                            {item.totalItemCount === 0
                              ? 'Chưa có dữ liệu hôm nay'
                              : 'Không có dữ liệu công bố'}
                          </span>
                          <span>Nguồn: {nasemSourceCitation}</span>
                        </div>
                      </div>
                    )}

                    {/* Status label & expand toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span
                        data-testid={`micro-status-badge-${item.nutrient.id}`}
                        data-tone={vs.tone}
                        className="inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold border"
                        style={{
                          backgroundColor: vs.badgeBg,
                          color: vs.badgeText,
                          borderColor: vs.badgeBorder,
                        }}
                      >
                        {alertStatusLabel}
                      </span>

                      <div className="flex items-center gap-2 no-print">
                        {activeSummary.eligibleForReferences && !isSodium && (
                          <button
                            type="button"
                            onClick={() => openNutrientFoodSuggestions(item.nutrient.id)}
                            className="text-[11px] font-semibold text-[#176B57] hover:underline"
                          >
                            Gợi ý món
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedNutrient(isExpanded ? null : item.nutrient.id)
                          }
                          className="inline-flex items-center gap-0.5 text-[11px] font-medium text-slate-600 hover:text-slate-900"
                          aria-expanded={isExpanded}
                        >
                          Chi tiết
                          {isExpanded ? (
                            <ChevronUp className="w-3.5 h-3.5" />
                          ) : (
                            <ChevronDown className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="pt-2.5 mt-1 border-t border-slate-100 space-y-2 text-[11px] text-slate-600">
                        <p>{item.statusDetail}</p>
                        {item.nutrient.formNote && (
                          <p className="bg-[#F3F6F5] rounded-lg px-2.5 py-1.5 text-slate-700">
                            <strong>Dạng hóa học & phạm vi:</strong> {item.nutrient.formNote}
                          </p>
                        )}
                        {item.ulRef && (
                          <p>
                            <strong>UL tham chiếu:</strong> {item.ulRef.value.toLocaleString('vi-VN')}{' '}
                            {item.ulRef.unit} —{' '}
                            {item.ulApplicableToTotalDiet
                              ? 'áp dụng cho tổng khẩu phần.'
                              : 'chỉ áp dụng cho nguồn bổ sung/tăng cường hoặc dạng tiền chất riêng, KHÔNG so với tổng thực phẩm thông thường.'}
                          </p>
                        )}
                        {sourceObj && item.targetRef && (
                          <p>
                            <strong>Nguồn mốc:</strong> {formatShortSourceCitation(sourceObj.title)}.
                          </p>
                        )}
                        {item.contributors.length > 0 && (
                          <div className="space-y-1">
                            <p className="font-semibold text-slate-800">
                              Đóng góp chính trong ngày:
                            </p>
                            {item.contributors.map((c, idx) => (
                              <div
                                key={`${c.foodId}-${idx}`}
                                className="flex items-center justify-between bg-slate-50 rounded-lg px-2.5 py-1"
                              >
                                <span className="truncate pr-2 flex flex-wrap items-center gap-1.5">
                                  <span>
                                    {c.foodName} ({c.categoryLabel} · {c.mealLabel})
                                  </span>
                                  {c.sourceId && (
                                    <span className="text-[10px] text-slate-500 shrink-0">
                                      · {formatMicronutrientSourceLabel(c.sourceId)}
                                      {c.recordId ? ` (${c.recordId})` : ''}
                                    </span>
                                  )}
                                </span>
                                <span className="font-semibold text-slate-800 shrink-0">
                                  {formatMicronutrientAmount(c.amount, item.nutrient.unit)} ({c.sharePct}%)
                                </span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ===== SUBVIEW 2: 7-DAY & 30-DAY PERIOD REPORT ===== */}
      {subView === 'period' && (
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm sm:text-base font-bold text-slate-900">
                  Báo cáo vi chất {periodWindow} ngày ({periodReport.startDate} → {periodReport.endDate})
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Trung bình so với mốc chỉ tính trên các ngày <strong>đã hoàn thành</strong> và{' '}
                  <strong>đủ dữ liệu cho từng chất</strong>.{' '}
                  <strong className="text-[#176B57]">
                    {periodReport.referenceSummaryLabel}
                  </strong>
                </p>
              </div>
              <div className="inline-flex rounded-xl bg-[#F3F6F5] p-1 gap-1">
                {([7, 30] as const).map((w) => (
                  <button
                    key={w}
                    type="button"
                    onClick={() => setPeriodWindow(w)}
                    className={`px-3 py-1.5 rounded-lg text-xs font-semibold ${
                      periodWindow === w
                        ? 'bg-[#176B57] text-white'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {w} ngày
                  </button>
                ))}
              </div>
            </div>

            <div className="rounded-xl bg-[#F3F6F5] px-3.5 py-2.5 text-xs text-slate-600 flex items-start gap-2">
              <Info className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
              <span>
                <strong>Quy tắc hiển thị xu hướng:</strong> Chỉ diễn giải xu hướng khi có tối thiểu{' '}
                <strong>{periodReport.minDaysRule} ngày</strong> hoàn thành có đủ dữ liệu trong kỳ{' '}
                {periodWindow} ngày (đây là quy tắc hiển thị thống kê, không phải ngưỡng y khoa). Ngày chưa ghi không bao giờ được tính là 0.
              </span>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                    <th className="py-2.5 px-3">Vi chất</th>
                    <th className="py-2.5 px-3 text-right">TB ngày đủ ĐK</th>
                    <th className="py-2.5 px-3 text-right">Mẫu số đủ ĐK</th>
                    <th className="py-2.5 px-3 text-right">Thiếu DL / Trống</th>
                    <th className="py-2.5 px-3">Mốc theo kỳ & Nhận xét xu hướng</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredPeriodRows.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-5 px-3 text-center text-slate-500">
                        Chưa chọn vi chất nào trong bộ lọc ưu tiên. Dữ liệu cả 24 vi chất vẫn được lưu đầy đủ.
                      </td>
                    </tr>
                  ) : (
                    filteredPeriodRows.map((row) => (
                    <tr key={row.nutrient.id}>
                      <td className="py-2.5 px-3 font-semibold text-slate-800 whitespace-nowrap">
                        {row.nutrient.labelVi}
                        <span className="text-[10px] font-normal text-slate-500 ml-1">
                          ({row.nutrient.unit})
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-900 whitespace-nowrap">
                        {row.averageEligible !== null
                          ? formatMicronutrientAmount(row.averageEligible, row.nutrient.unit)
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-700">
                        {row.eligibleDaysCount}/{row.windowDays} ngày
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap text-slate-500">
                        {row.incompleteDataDaysCount} / {row.noDataDaysCount}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">
                        <p className="font-medium">{row.trendLabel}</p>
                        {row.referenceGroups.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 mt-1">
                            {row.referenceGroups.map((g, idx) => (
                              <span
                                key={idx}
                                className={`text-[10px] px-2 py-0.5 rounded ${
                                  g.isFallbackSource
                                    ? 'bg-[#E5AD52]/20 text-[#8c5d12]'
                                    : 'bg-[#F3F6F5] text-slate-600'
                                }`}
                              >
                                {g.sourceLabel ? `${formatShortSourceCitation(g.sourceLabel)} · ` : ''}
                                {g.kind} {g.value.toLocaleString('vi-VN')} {g.unit}: TB{' '}
                                {formatMicronutrientAmount(g.avgAmount, g.unit)} ({g.daysCount} ngày)
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Clickable Day Drill-down */}
          <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Mở chi tiết từng ngày trong kỳ ({periodWindow} ngày)
            </h4>
            <div className="flex flex-wrap gap-1.5">
              {periodReport.dayDetails.map((d) => {
                const active = selectedDayDetail === d.date;
                return (
                  <button
                    key={d.date}
                    type="button"
                    onClick={() => setSelectedDayDetail(active ? null : d.date)}
                    className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : d.totalItems === 0
                        ? 'bg-slate-50 text-slate-400 border-slate-200'
                        : d.isComplete
                        ? 'bg-[#54A987]/10 text-[#176B57] border-[#54A987]/30'
                        : 'bg-[#4D86C5]/10 text-[#376ba6] border-[#4D86C5]/30'
                    }`}
                  >
                    {d.shortDate} ({d.totalItems})
                  </button>
                );
              })}
            </div>

            {selectedDayDetail && (
              <div className="rounded-xl bg-[#F3F6F5] p-3.5 space-y-2 text-xs">
                {(() => {
                  const found = periodReport.dayDetails.find((x) => x.date === selectedDayDetail);
                  if (!found || found.totalItems === 0) {
                    return (
                      <p className="text-slate-600">
                        Ngày {selectedDayDetail}: Chưa có ghi chép món ăn.
                      </p>
                    );
                  }
                  return (
                    <>
                      <div className="flex items-center justify-between">
                        <strong className="text-slate-900">
                          Chi tiết ngày {found.date} ({found.totalItems} món ·{' '}
                          {found.isComplete ? 'Đã hoàn thành' : 'Chưa chốt hoàn thành'})
                        </strong>
                        <button
                          type="button"
                          onClick={() => {
                            onSelectDate(found.date);
                            setSubView('daily');
                          }}
                          className="text-[#176B57] font-semibold hover:underline"
                        >
                          Mở phân tích ngày này →
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                        {found.summary.items
                          .filter((x) => trackedSet.has(x.nutrient.id))
                          .map((x) => (
                            <div
                              key={x.nutrient.id}
                              className="bg-white rounded-lg p-2 border border-slate-200/70"
                            >
                              <span className="text-[10px] text-slate-500 block">
                                {x.nutrient.shortLabel} ({x.coveredItemCount}/{x.totalItemCount})
                              </span>
                              <strong className="text-xs text-slate-800">
                                {formatMicronutrientAmount(x.totalKnown, x.nutrient.unit)}
                              </strong>
                            </div>
                          ))}
                      </div>
                    </>
                  );
                })()}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== SUBVIEW 3: SMART MICRONUTRIENT FOOD SUGGESTIONS ===== */}
      {subView === 'suggestions' && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Gợi ý theo vitamin và khoáng chất
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Chọn vi chất và bữa ăn để xem thực phẩm phù hợp.
              </p>
            </div>

            {!activeReferenceEligible ? (
              <div className="rounded-xl bg-[#E5AD52]/10 border border-[#E5AD52]/40 p-4 text-xs text-[#8c5d12]">
                {activeReferenceIneligibleReason ??
                  'Gợi ý tự động đang tạm tắt vì hồ sơ đã tắt mốc đối chiếu tự động.'}
              </div>
            ) : (
              <>
                {/* Active Dietary / Allergy Filters */}
                {preferences.dietaryPreferences.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-slate-500 font-medium">Đang lọc theo hồ sơ:</span>
                    {preferences.dietaryPreferences.map((p) => {
                      const opt = DIETARY_PREFERENCE_OPTIONS.find((o) => o.id === p);
                      return (
                        <span
                          key={p}
                          className="px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57] font-semibold"
                        >
                          {opt?.label ?? p}
                        </span>
                      );
                    })}
                  </div>
                )}

                {/* Quick pick low-trending nutrients ONLY when sufficient data exists */}
                {lowTrendingNutrients.length > 0 && (
                  <div className="rounded-xl bg-[#F3F6F5] p-3 space-y-1.5 text-xs">
                    <span className="font-semibold text-slate-700 block">
                      Vi chất có xu hướng thấp hơn mốc trong kỳ {periodWindow} ngày đủ dữ liệu:
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {lowTrendingNutrients.map((nid) => (
                        <button
                          key={nid}
                          type="button"
                          onClick={() => openNutrientFoodSuggestions(nid)}
                          className={`px-2.5 py-1 rounded-lg text-xs font-semibold ${
                            selectedSuggestionNutrient === nid
                              ? 'bg-[#176B57] text-white'
                              : 'bg-white border border-slate-200 text-slate-700 hover:border-[#176B57]'
                          }`}
                        >
                          {MICRONUTRIENT_DEFINITION_MAP[nid].labelVi}
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Nutrient & Active Meal Picker (filtered to user's selected tracked micronutrients & fatty acids) */}
                {selectableSuggestionNutrients.length === 0 &&
                visibleEssentialFattyAcids.length === 0 ? (
                  <div className="rounded-xl bg-[#F3F6F5] p-5 text-center space-y-2">
                    <AlertCircle className="w-5 h-5 text-slate-400 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">
                      Chưa có vi chất hoặc axit béo nào phù hợp để gợi ý món trong bộ lọc hiện tại
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Hãy bật ít nhất một Vitamin, Khoáng chất (ngoài Natri) hoặc Axit béo thiết yếu trong Bộ lọc vi chất ưu tiên phía trên.
                    </p>
                    <button
                      type="button"
                      onClick={() => setFilterPanelOpen(true)}
                      className="px-3.5 py-1.5 rounded-xl bg-[#176B57] text-white text-xs font-semibold"
                    >
                      Mở bộ lọc vi chất
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Vi chất theo bộ lọc đang chọn ({selectableSuggestionNutrients.length} vi chất
                        {visibleEssentialFattyAcids.length > 0
                          ? ` · ${visibleEssentialFattyAcids.length} axit béo`
                          : ''}
                        )
                      </label>
                      <select
                        value={effectiveSuggestionSelection ?? ''}
                        onChange={(e) => {
                          setSelectedSuggestionNutrient(e.target.value as SuggestionSelection);
                          setPreviewKey(null);
                          setReplaceItemId('');
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                        aria-label="Chọn vi chất cần gợi ý thực phẩm"
                      >
                        {selectableSuggestionNutrients.length > 1 && (
                          <option value="ALL_TRACKED">
                            Tổng hợp theo nhóm đang lọc ({selectableSuggestionNutrients.length} vi chất)
                          </option>
                        )}
                        {selectableSuggestionNutrients.length > 0 && (
                          <optgroup label="Vitamin &amp; Khoáng chất">
                            {selectableSuggestionNutrients.map((d) => (
                              <option key={d.id} value={d.id}>
                                {d.labelVi} ({d.unit}){d.lowDatabaseCoverage ? ' — Chưa đủ DL nguồn' : ''}
                              </option>
                            ))}
                          </optgroup>
                        )}
                        {visibleEssentialFattyAcids.length > 0 && (
                          <optgroup label="Axit béo thiết yếu">
                            {visibleEssentialFattyAcids.map((efa) => (
                              <option key={efa.id} value={`efa:${efa.id}`}>
                                {efa.id === 'omega_3'
                                  ? referenceStandard === 'nasem_v3'
                                    ? 'Omega-3 (ALA) (g)'
                                    : 'Omega-3 tổng (g)'
                                  : efa.id === 'dha_epa'
                                  ? 'Axit béo DHA + EPA (mg)'
                                  : 'Omega-6 (g)'}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Bữa ăn áp dụng (chỉ hiển thị bữa đang hoạt động, không thêm vào bữa đã bỏ)
                      </label>
                      {activeMeals.length === 0 ? (
                        <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-500">
                          Không còn bữa ăn nào đang mở trong ngày {selectedDate}.
                        </div>
                      ) : (
                        <select
                          value={targetMealType ?? ''}
                          onChange={(e) => {
                            setPreferredMealType(e.target.value as MealTypeId);
                            setReplaceItemId('');
                          }}
                          className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                          aria-label="Chọn bữa ăn áp dụng gợi ý"
                        >
                          {activeMeals.map((m) => (
                            <option key={m.mealType} value={m.mealType}>
                              {m.label} ({m.items.length} món)
                            </option>
                          ))}
                        </select>
                      )}
                    </div>
                  </div>
                )}

                {actionToast && (
                  <div className="rounded-xl bg-[#54A987]/15 text-[#176B57] px-3.5 py-2 text-xs font-medium flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{actionToast}</span>
                  </div>
                )}

                {selectedEfaTarget ? (
                  <div className="space-y-3.5">
                    <div className="rounded-xl bg-[#F3F6F5] border border-slate-200 px-3.5 py-2.5 text-xs text-slate-700 space-y-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <strong className="text-slate-900">{selectedEfaTarget.labelVi}</strong>
                        <span className="font-bold text-[#176B57]">
                          Mốc tham khảo/ngày: {selectedEfaTarget.targetDisplay}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600">
                        {selectedEfaTarget.note} (Nguồn: {formatShortSourceCitation(selectedEfaTarget.sourceLabel)})
                      </p>
                    </div>

                    {selectedEfaTarget.id === 'omega_3' && referenceStandard === 'nasem_v3' ? (
                      <div
                        data-testid="efa-nasem-ala-lyna-notice"
                        className="rounded-xl border border-[#176B57]/25 bg-[#F3F8F6] px-3.5 py-2.5 text-[11px] text-slate-700"
                      >
                        <strong>Chuẩn NASEM đối chiếu riêng Axit alpha-linolenic (ALA):</strong>{' '}
                        Nordic Seal Omega-3 S2 &amp; S3 chưa công bố hàm lượng ALA (chỉ công bố DHA,
                        EPA và Tổng Omega-3), nên không đề xuất S2/S3 và không cộng vào mốc ALA.
                        Hãy ưu tiên thực phẩm giàu ALA (hạt óc chó, hạt chia, dầu đậu nành, đậu phụ)
                        bên dưới hoặc chuyển mục <strong>Axit béo DHA + EPA</strong> để chọn S2/S3.
                      </div>
                    ) : selectedEfaTarget.id !== 'omega_6' ? (
                      renderOmegaLynaPanel()
                    ) : (
                      <div className="rounded-xl border border-slate-200 bg-[#F3F6F5] px-3.5 py-2 text-[11px] text-slate-600">
                        Sản phẩm Lyna (Ultra Colostrum, Nordic Seal Omega-3 S2 &amp; S3) không công bố hàm lượng Omega-6 trên nhãn nên giữ Chưa có dữ liệu và không gợi ý cho chỉ tiêu này.
                      </div>
                    )}

                    <h4 className="text-sm font-bold text-slate-900">
                      Thực phẩm gợi ý giàu {selectedEfaTarget.shortLabel}
                    </h4>

                    {(() => {
                      const { allowed, excluded } = filterEssentialFattyAcidFoodSources(
                        selectedEfaTarget.foodSources,
                        preferences
                      );
                      const linkedCards = allowed
                        .map((src) => ({
                          src,
                          food: resolveLinkedEfaFood(src.linkedFoodId),
                        }))
                        .filter((entry): entry is { src: typeof allowed[number]; food: Food } =>
                          Boolean(entry.food)
                        );
                      const referenceOnlyChips = allowed.filter(
                        (src) => !resolveLinkedEfaFood(src.linkedFoodId)
                      );

                      return (
                        <div className="space-y-2.5">
                          {linkedCards.length === 0 ? (
                            <div className="rounded-xl bg-[#F3F6F5] p-4 text-xs text-slate-600">
                              Các thực phẩm gợi ý giàu {selectedEfaTarget.shortLabel} hiện đã bị ẩn theo bộ lọc dị ứng/chế độ ăn trong Hồ sơ.
                            </div>
                          ) : (
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                              {linkedCards.map(({ src, food }) => {
                                const weightG = resolveDefaultEfaWeightG(food);
                                const calc = calculateNutrientsForWeight(food.nutrientsPer100g, weightG);
                                return (
                                  <div
                                    key={src.id}
                                    className="rounded-2xl border border-slate-200/80 p-3.5 space-y-2 bg-white"
                                  >
                                    <div className="flex items-start justify-between gap-2">
                                      <div>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                          <h5 className="text-xs sm:text-sm font-bold text-slate-900">
                                            {food.name}
                                          </h5>
                                          <span
                                            className="inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-semibold shrink-0"
                                            style={{
                                              color: FOOD_STATE_TEXT_COLORS[food.preparationState],
                                              backgroundColor: FOOD_STATE_PILL_BG[food.preparationState],
                                            }}
                                          >
                                            {FOOD_STATE_LABELS[food.preparationState]}
                                          </span>
                                        </div>
                                        <p className="text-[11px] text-slate-500">
                                          Khẩu phần gợi ý: {weightG} g · Nhóm {src.label}
                                        </p>
                                      </div>
                                      <span className="px-2 py-0.5 rounded-lg bg-[#176B57]/10 text-[#176B57] text-[11px] font-semibold shrink-0">
                                        {selectedEfaTarget.shortLabel}
                                      </span>
                                    </div>
                                    <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">
                                      <span>
                                        <strong>{Math.round(calc.energyKcal)}</strong> kcal
                                      </span>
                                      <span>·</span>
                                      <span className="text-[#4D86C5]">P {calc.proteinG ?? '—'}g</span>
                                      <span className="text-[#54A987]">C {calc.carbohydrateG ?? '—'}g</span>
                                      <span className="text-[#DDA649]">L {calc.fatG ?? '—'}g</span>
                                    </div>
                                    <div className="flex items-center justify-between gap-2 pt-1">
                                      <span className="text-[10px] text-slate-500 truncate">
                                        {formatFoodSourceCitation(food)}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={isDayLocked || !targetMealType}
                                        onClick={() => handleQuickAddEfaFood(food, food.name)}
                                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40 shrink-0"
                                      >
                                        <Plus className="w-3.5 h-3.5" />
                                        Xác nhận thêm vào bữa
                                      </button>
                                    </div>
                                  </div>
                                );
                              })}
                            </div>
                          )}

                          {referenceOnlyChips.length > 0 && (
                            <p className="text-[11px] text-slate-600 bg-[#F3F6F5] rounded-xl px-3 py-2">
                              <strong>Nguồn tham khảo khác (chưa có dữ liệu định lượng trong thư viện):</strong>{' '}
                              {referenceOnlyChips.map((c) => c.label).join(', ')}.
                            </p>
                          )}

                          {excluded.length > 0 && (
                            <p className="text-[11px] text-slate-500">
                              Đã ẩn {excluded.length} nguồn thực phẩm theo bộ lọc dị ứng/chế độ ăn trong Hồ sơ.
                            </p>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                ) : (
                  <>
                {effectiveSuggestionSelection && foodReferenceOnly && (
                  <p
                    className="rounded-xl bg-[#F3F6F5] border border-slate-200 px-3 py-2 text-xs text-slate-700"
                    data-testid={allSelectedMet ? 'micronutrient-suggestion-met' : 'micronutrient-suggestion-insufficient'}
                  >
                    {allSelectedMet
                      ? 'Đã đạt mốc tham chiếu. Bạn vẫn có thể xem hoặc xác nhận thêm thực phẩm bên dưới vào bữa ăn nếu muốn.'
                      : singleSuggestionEvaluation?.state === 'reference_disabled'
                      ? 'Chưa có mốc đối chiếu áp dụng cho vi chất này. Bạn vẫn có thể tra cứu hoặc thêm thực phẩm bên dưới vào bữa ăn.'
                      : activeSummary.totalFoodItems === 0
                      ? 'Nhật ký chưa có món ăn. Bạn có thể xem trước hoặc xác nhận thêm trực tiếp thực phẩm và sản phẩm Lyna bên dưới vào bữa ăn.'
                      : 'Chưa đủ dữ liệu để xác định lượng vi chất còn thiếu. Bạn vẫn có thể xem trước hoặc xác nhận thêm thực phẩm bên dưới vào bữa ăn.'}
                  </p>
                )}

                {onAddLynaProduct && (
                  <LynaProductSuggestionSection
                    profile={profile}
                    preferences={preferences}
                    mealLabel={targetMeal?.label}
                    usedTodayByProductId={usedTodayByProductId}
                    usedInMealByProductId={usedInMealByProductId}
                    micronutrientRecommendations={lynaMicronutrientRecs}
                    sectionTitle="Gợi ý sản phẩm Lyna theo vi chất còn thiếu"
                    sectionSubtitle="Khẩu phần đề xuất dựa trên lượng còn thiếu và giới hạn theo độ tuổi, theo bữa và theo ngày."
                    disabled={isDayLocked || !targetMealType}
                    disabledReason={
                      !targetMealType
                        ? 'Không còn bữa ăn nào đang mở trong ngày này.'
                        : isDayLocked
                        ? 'Ngày này đã khóa hoàn thành hoặc là ngày tương lai.'
                        : null
                    }
                    onSelectAdd={(product, initialServings) => setLynaPreviewState({ product, initialServings })}
                    onSelectDetail={setLynaDetailProduct}
                    onHideProduct={onHideLynaProduct}
                    onToggleCollapseGlobal={onToggleHideLynaSuggestions}
                    onResetHidden={onResetHiddenLynaProducts}
                  />
                )}

                {lynaLabelMatches.length > 0 && (
                  <div className="rounded-2xl border border-[#176B57]/25 bg-[#F3F8F6] p-4 space-y-2">
                    <h4 className="text-sm font-bold text-[#176B57]">Sản phẩm Lyna có vi chất đang xem</h4>
                    <p className="text-xs text-slate-600">Thành phần công bố trên nhãn, dùng để tham khảo.</p>
                    {preferences.hideLynaSuggestions ? (
                      onToggleHideLynaSuggestions && (
                        <button type="button" onClick={onToggleHideLynaSuggestions} className="text-xs font-semibold text-[#176B57] hover:underline">
                          Hiện sản phẩm Lyna
                        </button>
                      )
                    ) : lynaLabelMatches.map(({ product, matchedNutrientIds }) => {
                      const allowance = resolveDailyLynaAllowance(
                        product,
                        profile.age,
                        usedTodayByProductId[product.id] ?? 0,
                        usedInMealByProductId[product.id] ?? 0
                      );
                      const canQuickAdd =
                        Boolean(onAddLynaProduct) &&
                        !isDayLocked &&
                        Boolean(targetMealType) &&
                        allowance.eligibleByAge &&
                        !allowance.isDailyMaxReached &&
                        !allowance.isMealMaxReached;
                      return (
                        <div key={product.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-white px-3 py-2">
                          <div>
                            <h5 className="text-xs font-bold text-slate-900">{product.name}</h5>
                            <p className="text-xs text-slate-600">
                              {matchedNutrientIds.map((id) => MICRONUTRIENT_DEFINITION_MAP[id].shortLabel).join(', ')}
                            </p>
                          </div>
                          <div className="flex items-center gap-2">
                            <button type="button" onClick={() => setLynaDetailProduct(product)} className="text-xs font-semibold text-[#176B57] hover:underline">
                              Xem chi tiết
                            </button>
                            {onAddLynaProduct && (
                              <button
                                type="button"
                                disabled={!canQuickAdd}
                                onClick={() =>
                                  setLynaPreviewState({
                                    product,
                                    initialServings: allowance.suggestedServingsForNextMeal,
                                  })
                                }
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                {allowance.isDailyMaxReached ? 'Đã đủ mức/ngày' : 'Thêm vào bữa'}
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!selectedEfaTarget && effectiveSuggestionSelection && (
                  <h4 className="text-sm font-bold text-slate-900">
                    {foodReferenceOnly ? 'Thực phẩm tham khảo theo vi chất' : 'Gợi ý món ăn giàu vi chất'}
                  </h4>
                )}
                {!selectedEfaTarget && effectiveSuggestionSelection && suggestions.length === 0 && (
                  <div className="rounded-xl bg-[#F3F6F5] p-5 text-center space-y-1">
                    <AlertCircle className="w-5 h-5 text-slate-400 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">
                      Chưa tìm thấy thực phẩm phù hợp
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Có thể vi chất này chưa có dữ liệu trong cơ sở dữ liệu offline (ví dụ Biotin, Iốt) hoặc các món phù hợp đã bị loại bởi bộ lọc dị ứng/natri.
                    </p>
                  </div>
                )}
                {suggestions.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                    {suggestions.map((s) => {
                      const isPreview = previewKey === s.foodId;
                      const replaceItem =
                        targetMeal?.items.find((it) => it.id === replaceItemId) ?? null;
                      const delta = previewSuggestionMealDelta({
                        suggestion: s,
                        replaceItem: isPreview ? replaceItem : null,
                        allFoods,
                      });

                      return (
                        <div
                          key={s.foodId}
                          className="rounded-2xl border border-slate-200/80 p-4 space-y-2.5 bg-white"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                <h4 className="text-sm font-bold text-slate-900">{s.foodName}</h4>
                                {(() => {
                                  const matchedFood = allFoods.find((f) => f.id === s.foodId);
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
                              <p className="text-[11px] text-slate-500">
                                {s.suggestedWeightG} g
                                {s.suggestedVolumeMl ? ` · ${s.suggestedVolumeMl} mL` : ''} ·{' '}
                                {s.categoryLabel}
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-xl bg-[#176B57]/10 text-[#176B57] text-xs font-bold shrink-0">
                              +{formatMicronutrientAmount(s.nutrientAmount, s.nutrientUnit)}{' '}
                              {MICRONUTRIENT_DEFINITION_MAP[s.nutrientId].shortLabel}
                            </span>
                          </div>

                          {'matchedNutrients' in s && s.matchedNutrients.length > 1 && (
                            <div className="flex flex-wrap gap-1">
                              {s.matchedNutrients.slice(0, 4).map((m) => (
                                <span
                                  key={m.nutrientId}
                                  className="px-2 py-0.5 rounded-lg bg-[#F3F6F5] text-[10px] font-semibold text-[#176B57]"
                                >
                                  {m.shortLabel}: +{formatMicronutrientAmount(m.amount, m.unit)}
                                </span>
                              ))}
                            </div>
                          )}

                          <div className="flex flex-wrap gap-2 text-[11px] text-slate-600">
                            <span>
                              <strong>{s.energyKcal}</strong> kcal
                            </span>
                            <span>·</span>
                            <span className="text-[#4D86C5]">P {s.proteinG ?? '—'}g</span>
                            <span className="text-[#54A987]">C {s.carbohydrateG ?? '—'}g</span>
                            <span className="text-[#DDA649]">L {s.fatG ?? '—'}g</span>
                            {s.sodiumMg !== null && (
                              <span>· Na {Math.round(s.sodiumMg)} mg</span>
                            )}
                          </div>

                          <p className="text-[11px] text-slate-600 bg-[#F3F6F5] rounded-lg px-2.5 py-1.5">
                            <strong>Lý do:</strong> {s.reason}.{' '}
                            <span className="text-slate-500">
                              Nguồn: {formatMicronutrientSourceLabel(s.sourceId)} · {s.recordId}
                            </span>
                          </p>

                          {isPreview && (
                            <div className="rounded-xl border border-[#176B57]/30 bg-[#176B57]/5 p-3 space-y-2 text-[11px]">
                              <div className="flex items-center justify-between gap-2">
                                <span className="font-semibold text-[#176B57]">
                                  Xem trước tác động ({targetMeal?.label ?? 'chưa chọn bữa'}):
                                </span>
                                {targetMeal && targetMeal.items.length > 0 && (
                                  <select
                                    value={replaceItemId}
                                    onChange={(e) => setReplaceItemId(e.target.value)}
                                    className="rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px]"
                                    aria-label="Chọn món để thay thế hoặc thêm mới"
                                  >
                                    <option value="">Thêm mới vào bữa</option>
                                    {targetMeal.items.map((it) => (
                                      <option key={it.id} value={it.id}>
                                        Thay cho: {it.foodNameSnapshot} ({it.weightG}g)
                                      </option>
                                    ))}
                                  </select>
                                )}
                              </div>
                              <p className="text-slate-700">
                                Chênh lệch:{' '}
                                <strong>
                                  {delta.deltaTargetNutrient >= 0 ? '+' : ''}
                                  {formatMicronutrientAmount(
                                    delta.deltaTargetNutrient,
                                    delta.targetNutrientUnit
                                  )}
                                </strong>{' '}
                                · Calo{' '}
                                <strong>
                                  {delta.deltaKcal >= 0 ? '+' : ''}
                                  {delta.deltaKcal} kcal
                                </strong>
                                {delta.deltaProteinG !== null && (
                                  <>
                                    {' '}
                                    · P {delta.deltaProteinG >= 0 ? '+' : ''}
                                    {delta.deltaProteinG}g
                                  </>
                                )}
                                {delta.deltaSodiumMg !== null && (
                                  <>
                                    {' '}
                                    · Na {delta.deltaSodiumMg >= 0 ? '+' : ''}
                                    {Math.round(delta.deltaSodiumMg)} mg
                                  </>
                                )}
                              </p>
                              <p className="text-[10px] text-slate-500">
                                Thay món có thể làm thay đổi lượng Macro bữa ăn; quy tắc phân bổ Macro v0.2 được giữ nguyên.
                              </p>
                              <div className="flex items-center justify-end gap-2 pt-1">
                                <button
                                  type="button"
                                  onClick={() => setPreviewKey(null)}
                                  className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 font-medium"
                                >
                                  Đóng
                                </button>
                                <button
                                  type="button"
                                  disabled={isDayLocked || !targetMealType}
                                  onClick={() =>
                                    handleConfirmSuggestion(s, replaceItemId ? 'replace' : 'add')
                                  }
                                  className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-[#176B57] text-white font-semibold disabled:opacity-40"
                                >
                                  {replaceItemId ? (
                                    <>
                                      <ArrowRightLeft className="w-3 h-3" />
                                      Xác nhận thay món
                                    </>
                                  ) : (
                                    <>
                                      <Plus className="w-3 h-3" />
                                      Xác nhận thêm vào bữa
                                    </>
                                  )}
                                </button>
                              </div>
                            </div>
                          )}

                          {!isPreview && (
                            <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                              <button
                                type="button"
                                disabled={isDayLocked || !targetMealType}
                                onClick={() => {
                                  setPreviewKey(s.foodId);
                                  setReplaceItemId('');
                                }}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#F3F6F5] hover:bg-[#176B57]/10 text-[#176B57] text-xs font-semibold disabled:opacity-40"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                Xem trước
                              </button>
                              <button
                                type="button"
                                disabled={isDayLocked || !targetMealType}
                                onClick={() => handleConfirmSuggestion(s, 'add')}
                                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-40"
                              >
                                <Plus className="w-3.5 h-3.5" />
                                Xác nhận thêm vào bữa
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
                  </>
                )}
              </>
            )}
        </div>
      )}

      {/* v0.5 Lyna Product Modals inside MicronutrientsPage */}
      <LynaProductDetailModal
        product={lynaDetailProduct}
        profile={profile}
        preferences={preferences}
        canAddToMeal={Boolean(onAddLynaProduct && !isDayLocked && targetMealType)}
        onClose={() => setLynaDetailProduct(null)}
        onRequestAdd={(prod) => setLynaPreviewState({ product: prod })}
      />

      {onAddLynaProduct && (
        <LynaProductPreviewModal
          isOpen={Boolean(lynaPreviewState)}
          mode="diary_add"
          date={selectedDate}
          product={lynaPreviewState?.product ?? null}
          initialMealType={targetMealType ?? 'lunch'}
          initialServings={lynaPreviewState?.initialServings}
          mealOptions={microMealOptions}
          currentDayTotals={microDayTotals}
          currentDayFattyAcids={dailyFattyAcids}
          existingSameDayServings={lynaSameDayUsage.totalServings}
          existingSameDayMealLabels={lynaSameDayUsage.mealLabels}
          existingUsedByMealType={lynaSameDayUsage.byMealType}
          profile={profile}
          preferences={preferences}
          isDateFuture={isSelectedDateFuture}
          onClose={() => setLynaPreviewState(null)}
          onOpenDetail={(prod) => setLynaDetailProduct(prod)}
          onConfirm={({ mealType, product, servings, mixingWaterMl }) => {
            const res = onAddLynaProduct({
              mealType,
              product,
              servings,
              mixingWaterMl,
            });
            if (res.ok) {
              setActionToast(
                `Đã ghi ${product.name} vào nhật ký ngày ${selectedDate}.`
              );
            }
            return res;
          }}
        />
      )}
    </div>
  );
};
