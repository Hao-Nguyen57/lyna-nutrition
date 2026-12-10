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
  History,
  Info,
  Plus,
  ShieldAlert,
  Sparkles,
} from 'lucide-react';
import { DateNavigator } from '../components/diary/DateNavigator';
import {
  MICRONUTRIENT_DEFINITION_MAP,
  MICRONUTRIENT_DEFINITIONS,
} from '../data/micronutrientDefinitions';
import { DATA_SOURCE_MAP_V3 } from '../data/sourcesV3';
import { DIETARY_PREFERENCE_OPTIONS } from '../lib/diary/dietaryFilter';
import {
  formatMicronutrientAmount,
} from '../lib/micronutrients/micronutrientEngine';
import { buildMicronutrientPeriodReport } from '../lib/micronutrients/micronutrientHistoryEngine';
import {
  generateMicronutrientFoodSuggestions,
  getActiveMealsForSuggestion,
  pickFallbackActiveMealType,
  previewSuggestionMealDelta,
} from '../lib/micronutrients/micronutrientRecommendationEngine';
import { DailyDiary, MealTypeId, UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { DailyHydrationSummary } from '../types/hydration';
import {
  DailyMicronutrientSummary,
  MicronutrientFoodSuggestion,
  MicronutrientId,
} from '../types/micronutrients';

interface MicronutrientsPageProps {
  todayStr: string;
  selectedDate: string;
  isSelectedDateFuture: boolean;
  diaries: Record<string, DailyDiary>;
  activeDiary: DailyDiary;
  activeSummary: DailyMicronutrientSummary;
  activeHydrationSummary: DailyHydrationSummary;
  allFoods: Food[];
  preferences: UserFoodPreferences;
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
  todayStr,
  selectedDate,
  isSelectedDateFuture,
  diaries,
  activeDiary,
  activeSummary,
  activeHydrationSummary,
  allFoods,
  preferences,
  onSelectDate,
  onToggleComplete,
  onAddFood,
  onReplaceMealItem,
  onApplyRetrospectiveEstimate,
  onExportMicronutrientsCsv,
  onExportHydrationCsv,
}) => {
  const [subView, setSubView] = useState<SubView>('daily');
  const [showAllNutrients, setShowAllNutrients] = useState<boolean>(false);
  const [groupFilter, setGroupFilter] = useState<'all' | 'vitamin' | 'mineral'>('all');
  const [expandedNutrient, setExpandedNutrient] = useState<MicronutrientId | null>(null);

  // Period report state (7 or 30 days)
  const [periodWindow, setPeriodWindow] = useState<7 | 30>(7);
  const [selectedDayDetail, setSelectedDayDetail] = useState<string | null>(null);

  // Suggestions state
  const [selectedSuggestionNutrient, setSelectedSuggestionNutrient] =
    useState<MicronutrientId>('calcium');
  const [preferredMealType, setPreferredMealType] = useState<MealTypeId>('lunch');
  const [previewKey, setPreviewKey] = useState<string | null>(null);
  const [replaceItemId, setReplaceItemId] = useState<string>('');
  const [actionToast, setActionToast] = useState<string | null>(null);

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
    return activeSummary.items.filter((it) => {
      if (!showAllNutrients && it.nutrient.priority !== 'primary') return false;
      if (groupFilter !== 'all' && it.nutrient.group !== groupFilter) return false;
      return true;
    });
  }, [activeSummary.items, showAllNutrients, groupFilter]);

  const periodReport = useMemo(
    () => buildMicronutrientPeriodReport(diaries, selectedDate, periodWindow, allFoods),
    [diaries, selectedDate, periodWindow, allFoods]
  );

  // Active (non-skipped) meals for food suggestions
  const activeMeals = useMemo(() => getActiveMealsForSuggestion(activeDiary), [activeDiary]);
  const targetMealType = pickFallbackActiveMealType(activeDiary, preferredMealType);
  const targetMeal = useMemo(
    () => activeMeals.find((m) => m.mealType === targetMealType) ?? null,
    [activeMeals, targetMealType]
  );

  const dailySodiumConsumed = useMemo(() => {
    const na = activeSummary.items.find((i) => i.nutrient.id === 'sodium');
    return na?.totalKnown ?? null;
  }, [activeSummary.items]);

  // Nutrients trending below reference in the 7-day report (ONLY when eligible & sufficient days!)
  const lowTrendingNutrients = useMemo(() => {
    if (!activeSummary.eligibleForReferences) return [];
    return periodReport.rows
      .filter(
        (r) =>
          r.trendEligible &&
          !r.referenceChangedInPeriod &&
          r.referenceGroups.length === 1 &&
          r.referenceGroups[0].kind === 'RDA' &&
          r.averageEligible !== null &&
          r.averageEligible < r.referenceGroups[0].value
      )
      .map((r) => r.nutrient.id);
  }, [periodReport.rows, activeSummary.eligibleForReferences]);

  const suggestions = useMemo(
    () =>
      generateMicronutrientFoodSuggestions({
        nutrientId: selectedSuggestionNutrient,
        allFoods,
        preferences,
        targetMeal,
        dailySodiumConsumedMg: dailySodiumConsumed,
        limit: 6,
      }),
    [selectedSuggestionNutrient, allFoods, preferences, targetMeal, dailySodiumConsumed]
  );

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

      {/* Eligibility notice if outside adult healthy reference scope */}
      {!activeSummary.eligibleForReferences && activeSummary.ineligibleReason && (
        <div className="rounded-2xl border border-[#E5AD52]/60 bg-[#E5AD52]/10 p-4 flex items-start gap-2.5 text-xs sm:text-sm text-[#8c5d12]">
          <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
          <span>{activeSummary.ineligibleReason}</span>
        </div>
      )}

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

          {/* Filter bar */}
          <div className="flex flex-wrap items-center justify-between gap-2 no-print">
            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: 'all', label: 'Tất cả nhóm' },
                  { id: 'vitamin', label: 'Vitamin (13)' },
                  { id: 'mineral', label: 'Khoáng chất (11)' },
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

            <button
              type="button"
              onClick={() => setShowAllNutrients((v) => !v)}
              className="px-3 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              {showAllNutrients
                ? 'Thu gọn về 11 vi chất ưu tiên'
                : 'Hiển thị đầy đủ 24 vi chất'}
            </button>
          </div>

          {activeSummary.totalFoodItems === 0 ? (
            <div className="bg-white rounded-2xl border border-slate-200/80 p-6 text-center space-y-1">
              <p className="text-sm font-semibold text-slate-800">Chưa có ghi chép</p>
              <p className="text-xs text-slate-500">
                Ngày {selectedDate} chưa ghi nhận món ăn nào (hệ thống không quy đổi ngày trống thành 0).
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              {filteredDailyItems.map((item) => {
                const isExpanded = expandedNutrient === item.nutrient.id;
                const isSodium = item.nutrient.id === 'sodium';
                const sourceObj = item.targetRef
                  ? DATA_SOURCE_MAP_V3[item.targetRef.sourceId]
                  : null;

                const statusBadgeColor =
                  item.status === 'meets_reference_logged'
                    ? 'bg-[#54A987]/15 text-[#176B57]'
                    : item.status === 'above_guideline_limit' ||
                      item.status === 'above_ul_logged'
                    ? 'bg-[#C76C58]/15 text-[#9a4635]'
                    : item.status === 'at_guideline_limit' ||
                      item.status === 'below_rda_logged'
                    ? 'bg-[#E5AD52]/20 text-[#8c5d12]'
                    : 'bg-slate-100 text-slate-600';

                return (
                  <div
                    key={item.nutrient.id}
                    className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2.5 break-inside-avoid"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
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
                          {item.coveredItemCount}/{item.totalItemCount} món có dữ liệu
                          {item.targetRef
                            ? ` · ${
                                isSodium
                                  ? `Giới hạn WHO: < ${item.targetRef.value.toLocaleString('vi-VN')} ${item.targetRef.unit}`
                                  : `Mốc ${item.targetRef.kind}: ${item.targetRef.value.toLocaleString('vi-VN')} ${item.targetRef.unit}`
                              }`
                            : ' · Chưa áp dụng mốc tự động'}
                        </p>
                      </div>

                      <div className="text-right shrink-0">
                        <strong className="text-base font-bold text-slate-900 block">
                          {item.totalKnown !== null
                            ? formatMicronutrientAmount(item.totalKnown, item.nutrient.unit)
                            : 'Chưa có DL'}
                        </strong>
                        {item.percentOfRef !== null && !isSodium && (
                          <span className="text-[11px] font-semibold text-[#176B57]">
                            {item.percentOfRef}% mốc
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Visual bar: Sodium is strictly a LIMIT gauge, others are reference bars ONLY when eligible & full coverage */}
                    {isSodium && item.totalKnown !== null && item.targetRef ? (
                      <div className="space-y-1">
                        <div className="h-2 rounded-full bg-slate-100 overflow-hidden relative">
                          <div
                            className={`h-full rounded-full ${
                              item.totalKnown > item.targetRef.value
                                ? 'bg-[#C76C58]'
                                : Math.abs(item.totalKnown - item.targetRef.value) < 0.05
                                ? 'bg-[#E5AD52]'
                                : 'bg-[#72B5A0]'
                            }`}
                            style={{
                              width: `${Math.min(100, (item.totalKnown / item.targetRef.value) * 100)}%`,
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] text-slate-500">
                          <span>0 mg</span>
                          <span>Giới hạn trên WHO (&lt; 2.000 mg — không phải mục tiêu cần đạt)</span>
                        </div>
                      </div>
                    ) : item.percentOfRef !== null ? (
                      <div className="h-2 rounded-full bg-slate-100 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-[#176B57]"
                          style={{ width: `${Math.min(100, item.percentOfRef)}%` }}
                        />
                      </div>
                    ) : null}

                    {/* Status label & expand toggle */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold ${statusBadgeColor}`}
                      >
                        {item.statusLabel}
                      </span>

                      <div className="flex items-center gap-2 no-print">
                        {!isSodium && !item.nutrient.lowDatabaseCoverage && (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedSuggestionNutrient(item.nutrient.id);
                              setSubView('suggestions');
                            }}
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
                            <strong>Nguồn mốc:</strong> {sourceObj.title} ({item.targetRef.locator}).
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
                                <span className="truncate pr-2">
                                  {c.foodName} ({c.categoryLabel} · {c.mealLabel})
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
                  <strong>đủ dữ liệu cho từng chất</strong>; dùng mốc đã lưu theo từng ngày.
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
                  {periodReport.rows.map((row) => (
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
                                className="text-[10px] px-2 py-0.5 rounded bg-[#F3F6F5] text-slate-600"
                              >
                                {g.kind} {g.value} {g.unit}: TB{' '}
                                {formatMicronutrientAmount(g.avgAmount, g.unit)} ({g.daysCount} ngày)
                              </span>
                            ))}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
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
                          .filter((x) => x.nutrient.priority === 'primary')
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
        <div className="space-y-4">
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
            <div>
              <h3 className="text-sm sm:text-base font-bold text-slate-900">
                Gợi ý thực phẩm thông thường giàu vi chất
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Chỉ đề xuất thực phẩm thông thường đã lọc dị ứng/chế độ ăn và kiểm soát natri; không đề xuất thực phẩm bổ sung hay thay đổi phác đồ y tế.
              </p>
            </div>

            {!activeSummary.eligibleForReferences ? (
              <div className="rounded-xl bg-[#E5AD52]/10 border border-[#E5AD52]/40 p-4 text-xs text-[#8c5d12]">
                Gợi ý tự động đang tạm tắt vì hồ sơ nằm ngoài phạm vi người trưởng thành khỏe mạnh hoặc có chỉ định hạn chế dịch/điện giải.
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
                          onClick={() => setSelectedSuggestionNutrient(nid)}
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

                {/* Nutrient & Active Meal Picker */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Chọn vi chất muốn tham khảo thực phẩm
                    </label>
                    <select
                      value={selectedSuggestionNutrient}
                      onChange={(e) => {
                        setSelectedSuggestionNutrient(e.target.value as MicronutrientId);
                        setPreviewKey(null);
                      }}
                      className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      aria-label="Chọn vi chất cần gợi ý thực phẩm"
                    >
                      {MICRONUTRIENT_DEFINITIONS.filter((d) => d.id !== 'sodium').map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.labelVi} ({d.unit}){d.lowDatabaseCoverage ? ' — Chưa đủ DL nguồn' : ''}
                        </option>
                      ))}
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

                {actionToast && (
                  <div className="rounded-xl bg-[#54A987]/15 text-[#176B57] px-3.5 py-2 text-xs font-medium flex items-center gap-2">
                    <Check className="w-4 h-4 shrink-0" />
                    <span>{actionToast}</span>
                  </div>
                )}

                {/* Suggestions Grid */}
                {suggestions.length === 0 ? (
                  <div className="rounded-xl bg-[#F3F6F5] p-5 text-center space-y-1">
                    <AlertCircle className="w-5 h-5 text-slate-400 mx-auto" />
                    <p className="text-xs font-semibold text-slate-700">
                      Chưa tìm thấy thực phẩm phù hợp
                    </p>
                    <p className="text-[11px] text-slate-500">
                      Có thể vi chất này chưa có dữ liệu trong cơ sở dữ liệu offline (ví dụ Biotin, Iốt) hoặc các món phù hợp đã bị loại bởi bộ lọc dị ứng/natri.
                    </p>
                  </div>
                ) : (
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
                              <h4 className="text-sm font-bold text-slate-900">{s.foodName}</h4>
                              <p className="text-[11px] text-slate-500">
                                {s.portionLabel ?? `${s.suggestedWeightG} g`} ({s.suggestedWeightG} g
                                {s.suggestedVolumeMl ? ` · ~${s.suggestedVolumeMl} mL` : ''}) ·{' '}
                                {s.categoryLabel}
                              </p>
                            </div>
                            <span className="px-2.5 py-1 rounded-xl bg-[#176B57]/10 text-[#176B57] text-xs font-bold shrink-0">
                              +{formatMicronutrientAmount(s.nutrientAmount, s.nutrientUnit)}
                            </span>
                          </div>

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
                            <span className="text-slate-500">Nguồn: {s.recordId}</span>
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
                            <div className="flex items-center justify-end gap-2 pt-1">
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
                                Xem trước & Áp dụng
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
          </div>
        </div>
      )}
    </div>
  );
};
