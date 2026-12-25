import React from 'react';
import { Activity, ArrowRight, Droplets, FileDown, Flame, Scale, Sparkles, Target } from 'lucide-react';
import { NUTRITION_GOALS } from '../data/goals';
import { DailyDiarySummary } from '../lib/diary/diaryEngine';
import { sumNutrients } from '../lib/diary/portionMath';
import { formatMicronutrientAmount } from '../lib/micronutrients/micronutrientEngine';
import { summarizeDailyFattyAcidsFromDiary } from '../lib/lyna/lynaProductEngine';
import { evaluateEssentialFattyAcidDailyStatus } from '../lib/micronutrients/intakeColorScale';
import {
  buildNasemEssentialFattyAcidTargets,
  buildVdd2025ProfileRecommendations,
  Vdd2025EssentialFattyAcidId,
  Vdd2025IronBioavailability,
  Vdd2025ZincAbsorption,
} from '../lib/vdd2025/vdd2025Engine';
import { ALL_ESSENTIAL_FATTY_ACID_IDS } from '../services/storageV2';
import { DailyDiary, UserFoodPreferences } from '../types/diary';
import { DailyPortionPlan, Food } from '../types/food';
import { DailyHydrationSummary } from '../types/hydration';
import { MealDistributionResult } from '../types/meal';
import { DailyMicronutrientSummary, MicronutrientId } from '../types/micronutrients';
import { NutritionPlanSummary } from '../types/nutrition';
import { NutritionGoalId, UserProfile, WeightChangeRateKgPerWeek } from '../types/user';
import { formatNumber, formatSignedKcal } from '../utils/format';
import { MetricCard } from '../components/common/MetricCard';
import { SafetyBanner } from '../components/common/SafetyBanner';
import { BmiScaleBar } from '../components/dashboard/BmiScaleBar';
import { EnergyComparisonChart } from '../components/dashboard/EnergyComparisonChart';
import { MacroDonutChart } from '../components/dashboard/MacroDonutChart';
import { CalorieProgressRing } from '../components/diary/CalorieProgressRing';
import { MacroProgressCard } from '../components/diary/MacroProgressCard';
import { MealDistributionPanel } from '../components/meals/MealDistributionPanel';
import { WeightChangeRateSelector } from '../components/nutrition/WeightChangeRateSelector';

const MAX_OVERVIEW_MICRONUTRIENTS = 8;

interface OverviewPageProps {
  profile: UserProfile;
  plan: NutritionPlanSummary;
  portions?: DailyPortionPlan;
  mealDistribution: MealDistributionResult;
  todayDiary?: DailyDiary;
  todaySummary?: DailyDiarySummary;
  todayHydrationSummary?: DailyHydrationSummary;
  todayMicronutrientSummary?: DailyMicronutrientSummary;
  trackedMicronutrientIds?: MicronutrientId[];
  trackedFattyAcidIds?: Vdd2025EssentialFattyAcidId[];
  referenceStandard?: 'vdd2025' | 'nasem_v3';
  ironBioavailability?: Vdd2025IronBioavailability;
  zincAbsorption?: Vdd2025ZincAbsorption;
  preferences?: UserFoodPreferences;
  allFoods?: Food[];
  showInternationalBmi?: boolean;
  onToggleShowInternationalBmi?: (show: boolean) => void;
  onOpenPdfExport?: () => void;
  onChangeGoal: (goal: NutritionGoalId) => void;
  onChangeWeightRate?: (rate: WeightChangeRateKgPerWeek | null) => void;
  onNavigate: (tab: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  profile,
  plan,
  mealDistribution,
  todayDiary,
  todaySummary,
  todayHydrationSummary,
  todayMicronutrientSummary,
  trackedMicronutrientIds,
  trackedFattyAcidIds,
  referenceStandard = 'vdd2025',
  ironBioavailability = '10',
  zincAbsorption = 'medium',
  showInternationalBmi = false,
  onToggleShowInternationalBmi,
  onOpenPdfExport,
  onChangeGoal,
  onChangeWeightRate,
  onNavigate,
}) => {
  const effectiveGoalMeta = NUTRITION_GOALS.find((g) => g.id === plan.energy.effectiveGoal);
  const overviewVddRec = React.useMemo(
    () =>
      buildVdd2025ProfileRecommendations(profile, plan.energy.targetKcal, {
        ironBioavailability,
        zincAbsorption,
      }),
    [profile, plan.energy.targetKcal, ironBioavailability, zincAbsorption]
  );
  const overviewTrackedIds: MicronutrientId[] =
    trackedMicronutrientIds !== undefined
      ? trackedMicronutrientIds
      : ['calcium', 'iron', 'vitamin_c', 'sodium'];
  const overviewTrackedFattyAcidIds: Vdd2025EssentialFattyAcidId[] =
    trackedFattyAcidIds !== undefined ? trackedFattyAcidIds : ALL_ESSENTIAL_FATTY_ACID_IDS;
  const overviewEssentialFattyAcids = React.useMemo(() => {
    const allTargets =
      referenceStandard === 'vdd2025'
        ? overviewVddRec.essentialFattyAcids
        : buildNasemEssentialFattyAcidTargets(profile);
    const activeSet = new Set(overviewTrackedFattyAcidIds);
    return allTargets.filter((e) => activeSet.has(e.id));
  }, [referenceStandard, overviewVddRec.essentialFattyAcids, profile, overviewTrackedFattyAcidIds]);
  const todayFattyAcids = React.useMemo(
    () => summarizeDailyFattyAcidsFromDiary(todayDiary),
    [todayDiary]
  );
  const overviewTotalFilteredCount =
    overviewTrackedIds.length + overviewEssentialFattyAcids.length;
  const visibleOverviewMicroIds = overviewTrackedIds.slice(0, MAX_OVERVIEW_MICRONUTRIENTS);
  const overflowOverviewMicroCount = Math.max(
    0,
    overviewTrackedIds.length - visibleOverviewMicroIds.length
  );

  return (
    <div className="space-y-6">
      <SafetyBanner safety={plan.safety} />

      {/* Quick Goal Switcher & Overview Summary */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div>
            <span className="text-xs font-semibold uppercase tracking-wider text-[#176B57]">
              Nhận xét tổng quan mục tiêu
            </span>
            <h2 className="text-lg font-bold text-slate-900 mt-0.5">
              {profile.name || 'Khách hàng'} · {effectiveGoalMeta?.label}
              {plan.energy.selectedRateKgPerWeek ? (
                <span className="ml-2 inline-flex items-center px-2 py-0.5 rounded-full text-xs font-semibold bg-[#176B57]/10 text-[#176B57] align-middle">
                  {String(plan.energy.selectedRateKgPerWeek).replace('.', ',')} kg/tuần
                </span>
              ) : null}
            </h2>
            <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
              Với cân nặng <strong>{profile.weightKg} kg</strong>, chiều cao{' '}
              <strong>{profile.heightCm} cm</strong>, mức năng lượng duy trì ước tính là{' '}
              <strong>{formatNumber(plan.tdee.kcal)} kcal/ngày</strong>. Mục tiêu đề xuất hiện tại:{' '}
              <strong className="text-[#176B57]">{formatNumber(plan.energy.targetKcal)} kcal/ngày</strong>{' '}
              ({formatSignedKcal(plan.energy.deltaKcal)}).
            </p>
          </div>

          <div className="flex flex-col items-start lg:items-end gap-2 no-print">
            {onOpenPdfExport && (
              <button
                type="button"
                data-testid="overview-export-pdf-btn"
                onClick={onOpenPdfExport}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold transition-colors shadow-sm"
              >
                <FileDown className="w-3.5 h-3.5" />
                Xuất PDF Tổng quan
              </button>
            )}
            <div className="flex flex-wrap gap-1.5">
              {NUTRITION_GOALS.map((g) => {
                const active = profile.goal === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => onChangeGoal(g.id)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition-colors ${
                      active
                        ? 'bg-[#176B57] text-white border-[#176B57]'
                        : 'bg-[#F3F6F5] text-slate-700 border-transparent hover:border-[#72B5A0]'
                    }`}
                  >
                    {g.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {profile.goal !== 'maintain' && onChangeWeightRate && (
          <div className="pt-3 border-t border-slate-100 no-print">
            <WeightChangeRateSelector
              goal={profile.goal}
              selectedRate={profile.weightChangeRateKgPerWeek}
              tdeeKcal={plan.tdee.kcal}
              energyResult={plan.energy}
              onChangeRate={onChangeWeightRate}
              compact
            />
          </div>
        )}
      </div>

      {/* 4 Key Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Chỉ số BMI"
          value={String(plan.bmi.value)}
          unit="kg/m²"
          icon={Scale}
          accentColor="#176B57"
          subtitle={
            plan.bmi.isPediatric
              ? plan.bmi.pediatric?.status === 'evaluated'
                ? `${plan.bmi.pediatric.categoryLabel} · ${plan.bmi.pediatric.zScoreDisplay} · ${plan.bmi.pediatric.zScoreBandLabel} (${plan.bmi.pediatric.ageMonths} tháng)`
                : 'Cần bổ sung tháng tuổi để phân loại BMI theo tuổi & giới tính'
              : showInternationalBmi
              ? `Chuẩn châu Á: ${plan.bmi.asianLabel} · Quốc tế: ${plan.bmi.globalLabel}`
              : `Chuẩn châu Á: ${plan.bmi.asianLabel}`
          }
          badgeText={
            plan.bmi.isPediatric
              ? plan.bmi.pediatric?.status === 'evaluated'
                ? `BMI theo tuổi · ${plan.bmi.pediatric.categoryLabel}`
                : 'Chưa đủ dữ liệu tháng tuổi'
              : plan.bmi.asianCategory === 'normal'
              ? 'Chuẩn châu Á'
              : 'Lưu ý châu Á'
          }
          badgeTone={
            plan.bmi.isPediatric
              ? plan.bmi.pediatric?.status === 'evaluated'
                ? plan.bmi.pediatric.tone === 'normal'
                  ? 'secondary'
                  : plan.bmi.pediatric.tone === 'severe' || plan.bmi.pediatric.tone === 'high'
                  ? 'warning'
                  : 'accent'
                : 'accent'
              : plan.bmi.asianCategory === 'normal'
              ? 'secondary'
              : 'accent'
          }
        />
        <MetricCard
          title="Năng lượng lúc nghỉ"
          value={formatNumber(plan.ree.kcal)}
          unit="kcal/ngày"
          icon={Activity}
          accentColor="#72B5A0"
          subtitle={`Công thức ${plan.ree.formulaName}`}
        />
        <MetricCard
          title="Năng lượng tiêu hao mỗi ngày"
          value={formatNumber(plan.tdee.kcal)}
          unit="kcal/ngày"
          icon={Flame}
          accentColor="#4D86C5"
          subtitle={
            plan.energy.energyBasisSource === 'vdd_2025'
              ? 'Năng lượng tham khảo · Nguồn: Viện Dinh dưỡng Quốc gia VN (2025)'
              : `Hệ số vận động x${plan.tdee.activityFactor}`
          }
        />
        <MetricCard
          title="Năng lượng mục tiêu"
          value={formatNumber(plan.energy.targetKcal)}
          unit="kcal/ngày"
          icon={Target}
          accentColor="#176B57"
          subtitle={`Chênh lệch: ${formatSignedKcal(plan.energy.deltaKcal)} (${plan.energy.deltaPercent}%)`}
          badgeText={effectiveGoalMeta?.label}
          badgeTone={
            plan.energy.isRestrictedBySafety || plan.energy.isBlockedBySafetyFloor
              ? 'warning'
              : 'primary'
          }
        />
      </div>

      {/* BMI Scale */}
      <BmiScaleBar
        bmi={plan.bmi}
        showInternational={showInternationalBmi}
        onToggleShowInternational={onToggleShowInternationalBmi}
        onNavigateProfile={() => onNavigate('profile')}
      />

      {/* v0.2: Dinh dưỡng hôm nay */}
      {todayDiary && todaySummary && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="text-base font-semibold text-slate-900">
                Dinh dưỡng hôm nay (Theo nhật ký thực tế)
              </h3>
              <p className="text-xs text-slate-500">
                Cập nhật trực tiếp từ các món ăn bạn đã ghi nhận trong ngày.
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('diary-today')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B57] hover:underline no-print"
            >
              Mở nhật ký hôm nay
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

          {/* v0.3 Compact Hydration & Micronutrients Snapshot Cards */}
          {(todayHydrationSummary || todayMicronutrientSummary) && (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 print-break-inside-avoid">
              {todayHydrationSummary && (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Droplets className="w-4 h-4 text-[#4D86C5]" />
                      <h4 className="text-sm font-semibold text-slate-900">Nước uống hôm nay</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('diary-hydration')}
                      className="text-xs font-semibold text-[#176B57] hover:underline no-print"
                    >
                      Ghi nước →
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="rounded-xl bg-[#4D86C5]/10 p-2.5">
                      <span className="text-[10px] text-slate-500 block">Nước lọc</span>
                      <strong className="text-sm text-[#376ba6]">
                        {todayHydrationSummary.plainWaterMl.toLocaleString('vi-VN')} mL
                      </strong>
                    </div>
                    <div className="rounded-xl bg-[#F3F6F5] p-2.5">
                      <span className="text-[10px] text-slate-500 block">Tổng đồ uống</span>
                      <strong className="text-sm text-slate-900">
                        {todayHydrationSummary.totalBeverageVolumeMl.toLocaleString('vi-VN')} mL
                      </strong>
                    </div>
                    <div className="rounded-xl bg-[#54A987]/10 p-2.5">
                      <span className="text-[10px] text-slate-500 block">Ước tính tổng nước</span>
                      <strong className="text-sm text-[#176B57]">
                        {todayHydrationSummary.estimatedTotalWaterMl !== null
                          ? `${todayHydrationSummary.estimatedTotalWaterMl.toLocaleString('vi-VN')} mL`
                          : 'Chưa có DL'}
                      </strong>
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-500">
                    {profile.fluidOrElectrolyteRestriction
                      ? 'Mốc nước tự động đang tắt theo chỉ định y tế hạn chế dịch/điện giải.'
                      : referenceStandard === 'vdd2025'
                      ? `Tham chiếu nước: ${overviewVddRec.macros.water.recommendedMl.toLocaleString('vi-VN')} mL/ngày · Nguồn: Viện Dinh dưỡng Quốc gia VN (2025).`
                      : todayHydrationSummary.scientificTotalWaterRefMl
                      ? `Tham chiếu tổng nước: AI ${todayHydrationSummary.scientificTotalWaterRefMl.toLocaleString('vi-VN')} mL/ngày · Nguồn: EFSA (2010).`
                      : 'Mốc nước tự động đang tắt theo thiết lập hồ sơ.'}
                  </p>
                </div>
              )}

              {todayMicronutrientSummary && (
                <div className="bg-white rounded-2xl border border-slate-200/80 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Sparkles className="w-4 h-4 text-[#176B57]" />
                      <h4 className="text-sm font-semibold text-slate-900" data-testid="overview-micro-heading">
                        Vi chất hôm nay (
                        {overviewTrackedIds.length > 0 && overviewEssentialFattyAcids.length > 0
                          ? `${overviewTrackedIds.length} vi chất · ${overviewEssentialFattyAcids.length} axit béo`
                          : overviewEssentialFattyAcids.length > 0
                          ? `${overviewEssentialFattyAcids.length} axit béo đang lọc`
                          : `${overviewTrackedIds.length} đang lọc`}
                        )
                      </h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => onNavigate('micronutrients')}
                      className="text-xs font-semibold text-[#176B57] hover:underline no-print"
                    >
                      Chỉnh bộ lọc & Chi tiết →
                    </button>
                  </div>
                  {overviewTotalFilteredCount === 0 ? (
                    <div className="py-2 space-y-1.5">
                      <p className="text-xs text-slate-500">
                        Chưa chọn vi chất hoặc axit béo nào trong bộ lọc ưu tiên (dữ liệu vẫn được ghi nhận đầy đủ trong nền).
                      </p>
                      <button
                        type="button"
                        onClick={() => onNavigate('micronutrients')}
                        className="text-xs font-semibold text-[#176B57] hover:underline no-print"
                      >
                        Chọn nhóm vi chất ưu tiên →
                      </button>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {overviewEssentialFattyAcids.length > 0 && (
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 text-xs">
                          {overviewEssentialFattyAcids.map((efa) => {
                            const eligible =
                              !profile.fluidOrElectrolyteRestriction &&
                              (referenceStandard === 'vdd2025'
                                ? true
                                : todayMicronutrientSummary.eligibleForReferences);
                            const efaEval = evaluateEssentialFattyAcidDailyStatus({
                              efa,
                              dailyFattyAcids: todayFattyAcids,
                              referenceStandard,
                              eligibleForReferences: eligible,
                            });
                            return (
                              <div
                                key={`overview-efa-${efa.id}`}
                                data-testid={`overview-efa-card-${efa.id}`}
                                className="rounded-xl bg-[#F3F6F5] p-2.5 space-y-1 border border-slate-200/60"
                              >
                                <span className="text-[10px] text-slate-600 font-medium block truncate">
                                  {efa.shortLabel}
                                  {efaEval.totalItemsCount > 0
                                    ? ` (${efaEval.coveredCount}/${efaEval.totalItemsCount})`
                                    : ''}
                                </span>
                                <strong
                                  className="text-xs font-bold block"
                                  style={{ color: efaEval.visualStyle.valueText }}
                                >
                                  {efaEval.totalDisplay}
                                </strong>
                                {eligible ? (
                                  <span className="text-[10px] text-[#176B57] block">
                                    / {efa.targetDisplay} ({efaEval.sourceShortTag})
                                  </span>
                                ) : (
                                  <span className="text-[10px] text-slate-500 block">
                                    Tắt mốc tự động
                                  </span>
                                )}
                                <span
                                  className="inline-block px-1.5 py-0.5 rounded-full text-[10px] font-semibold border"
                                  style={{
                                    backgroundColor: efaEval.visualStyle.badgeBg,
                                    color: efaEval.visualStyle.badgeText,
                                    borderColor: efaEval.visualStyle.badgeBorder,
                                  }}
                                >
                                  {efaEval.statusLabel}
                                </span>
                              </div>
                            );
                          })}
                        </div>
                      )}

                      {overviewTrackedIds.length > 0 &&
                        (todayMicronutrientSummary.totalFoodItems === 0 ? (
                          <p className="text-xs text-slate-500 py-1">
                            Chưa có ghi chép món ăn hôm nay.
                          </p>
                        ) : (
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
                            {visibleOverviewMicroIds.map((nid) => {
                              const it = todayMicronutrientSummary.items.find(
                                (x) => x.nutrient.id === nid
                              );
                              if (!it) return null;
                              const refVal = profile.fluidOrElectrolyteRestriction
                                ? null
                                : referenceStandard === 'vdd2025'
                                ? overviewVddRec.trackedMicronutrients[nid]?.targetValue
                                : it.targetRef?.value ?? null;
                              return (
                                <div key={nid} className="rounded-xl bg-[#F3F6F5] p-2">
                                  <span className="text-[10px] text-slate-500 block truncate">
                                    {it.nutrient.shortLabel} ({it.coveredItemCount}/{it.totalItemCount})
                                  </span>
                                  <strong className="text-xs text-slate-900 block">
                                    {it.totalKnown !== null
                                      ? formatMicronutrientAmount(it.totalKnown, it.nutrient.unit)
                                      : 'Chưa có DL'}
                                  </strong>
                                  {refVal !== null && (
                                    <span className="text-[10px] text-[#176B57] block">
                                      {nid === 'sodium' ? '< ' : '/ '}
                                      {refVal.toLocaleString('vi-VN')} {it.nutrient.unit}
                                    </span>
                                  )}
                                </div>
                              );
                            })}
                          </div>
                        ))}
                    </div>
                  )}
                  <p className="text-[11px] text-slate-500">
                    {overflowOverviewMicroCount > 0
                      ? `Hiển thị tối đa ${MAX_OVERVIEW_MICRONUTRIENTS} vi chất phù hợp giao diện (+${overflowOverviewMicroCount} vi chất khác ở mục Vitamin & khoáng chất). `
                      : ''}
                    {profile.fluidOrElectrolyteRestriction
                      ? 'Mốc vi chất tự động đang tạm tắt theo chỉ định y tế hạn chế dịch/điện giải (chỉ hiển thị tổng thực tế đã ghi).'
                      : referenceStandard === 'vdd2025'
                      ? `Nguồn: USDA SR Legacy (2018) & Viện Dinh dưỡng Quốc gia VN (2025) (Sắt SHK ${ironBioavailability}%, Kẽm ${
                          zincAbsorption === 'high'
                            ? '50%'
                            : zincAbsorption === 'low'
                            ? '15%'
                            : '30%'
                        }).`
                      : 'Nguồn: USDA SR Legacy (2018) & NASEM DRI / WHO (2012).'}
                  </p>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="lg:col-span-5">
              <CalorieProgressRing
                targetKcal={todayDiary.nutritionTargetSnapshot.targetEnergy}
                consumedKcal={todaySummary.consumed.energyKcal}
                tdeeKcal={todayDiary.nutritionTargetSnapshot.tdee}
                remainingKcal={todaySummary.remainingKcal}
                completionPct={todaySummary.energyCompletionPct}
                status={todaySummary.status}
                statusLabel={todaySummary.statusLabel}
              />
            </div>

            <div className="lg:col-span-7 grid grid-cols-1 sm:grid-cols-3 gap-3">
              <MacroProgressCard
                title="Protein"
                color="#4D86C5"
                targetG={todayDiary.nutritionTargetSnapshot.proteinTarget}
                consumedG={todaySummary.consumed.proteinG}
                kcalPerGram={4}
                displayMode="grams"
                totalTargetKcal={todayDiary.nutritionTargetSnapshot.targetEnergy}
                isApproximate={todaySummary.hasIncompleteMacros}
              />
              <MacroProgressCard
                title="Carbohydrate"
                color="#54A987"
                targetG={todayDiary.nutritionTargetSnapshot.carbohydrateTarget}
                consumedG={todaySummary.consumed.carbohydrateG}
                kcalPerGram={4}
                displayMode="grams"
                totalTargetKcal={todayDiary.nutritionTargetSnapshot.targetEnergy}
                isApproximate={todaySummary.hasIncompleteMacros}
              />
              <MacroProgressCard
                title="Lipid"
                color="#DDA649"
                targetG={todayDiary.nutritionTargetSnapshot.fatTarget}
                consumedG={todaySummary.consumed.fatG}
                kcalPerGram={9}
                displayMode="grams"
                totalTargetKcal={todayDiary.nutritionTargetSnapshot.targetEnergy}
                isApproximate={todaySummary.hasIncompleteMacros}
              />
            </div>
          </div>

          {/* 3 columns × 2 rows: Main meals prominently on row 1, corresponding snacks directly underneath on row 2 */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
            {(
              [
                { mainType: 'breakfast', snackType: 'morning_snack' },
                { mainType: 'lunch', snackType: 'afternoon_snack' },
                { mainType: 'dinner', snackType: 'evening_snack' },
              ] as const
            ).map(({ mainType, snackType }) => {
              const mainMeal = todayDiary.meals.find((m) => m.mealType === mainType);
              const snackMeal = todayDiary.meals.find((m) => m.mealType === snackType);

              const renderMealCard = (
                meal: (typeof todayDiary.meals)[number],
                isMain: boolean
              ) => {
                const mealAgg = sumNutrients(meal.items.map((i) => i.nutrientsSnapshot));
                const isSkipped = meal.status === 'SKIPPED';
                const activeMealTarget =
                  meal.adjustedTarget ?? meal.originalTarget ?? meal.targetSnapshot;
                const pct =
                  activeMealTarget.targetEnergyKcal > 0
                    ? Math.min(
                        100,
                        Math.round(
                          (mealAgg.totals.energyKcal / activeMealTarget.targetEnergyKcal) * 100
                        )
                      )
                    : 0;

                return (
                  <button
                    key={meal.mealType}
                    type="button"
                    onClick={() => onNavigate('diary-today')}
                    className={`w-full text-left rounded-xl border transition-colors ${
                      isSkipped
                        ? 'bg-slate-50 border-slate-200 text-slate-500 p-3'
                        : isMain
                        ? 'bg-white border-[#72B5A0]/80 border-l-4 border-l-[#176B57] hover:border-[#176B57] p-3.5 shadow-[0_1px_2px_rgba(23,107,87,0.06)]'
                        : 'bg-[#F3F6F5]/80 border-slate-200/80 hover:border-[#72B5A0] p-3'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1.5">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <p
                          className={`truncate ${
                            isMain
                              ? 'text-sm font-bold text-slate-900'
                              : 'text-xs font-semibold text-slate-700'
                          }`}
                        >
                          {meal.label}
                        </p>
                        <span
                          className={`text-[10px] px-1.5 py-0.5 rounded font-medium shrink-0 ${
                            isMain
                              ? 'bg-[#176B57]/10 text-[#176B57]'
                              : 'bg-slate-200/70 text-slate-600'
                          }`}
                        >
                          {isMain ? 'Bữa chính' : 'Bữa phụ'}
                        </span>
                      </div>
                      {isSkipped && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 font-medium shrink-0">
                          Đã bỏ
                        </span>
                      )}
                      {meal.status === 'COMPLETED' && (
                        <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#54A987]/20 text-[#176B57] font-medium shrink-0">
                          Xong
                        </span>
                      )}
                    </div>

                    <p
                      className={`mt-1.5 ${
                        isMain
                          ? 'text-base font-bold text-[#176B57]'
                          : 'text-sm font-semibold text-slate-800'
                      }`}
                    >
                      {isSkipped
                        ? mealAgg.totals.energyKcal > 0
                          ? `${mealAgg.totals.energyKcal} kcal (Đã ăn)`
                          : 'Đã bỏ bữa'
                        : `${mealAgg.totals.energyKcal} / ${activeMealTarget.targetEnergyKcal} kcal`}
                    </p>

                    {!isSkipped && (
                      <div className="mt-1.5 h-1.5 rounded-full bg-slate-200/70 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            isMain ? 'bg-[#176B57]' : 'bg-[#72B5A0]'
                          }`}
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    )}

                    <p className="text-[11px] text-slate-500 mt-1.5">
                      {meal.items.length} món đã ghi nhận
                      {meal.adjustedTarget && !isSkipped ? ' · Đã điều chỉnh' : ''}
                    </p>
                  </button>
                );
              };

              return (
                <div key={mainType} className="flex flex-col gap-2.5">
                  {mainMeal && renderMealCard(mainMeal, true)}
                  {snackMeal && renderMealCard(snackMeal, false)}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MacroDonutChart macros={plan.macros} />
        <EnergyComparisonChart
          reeKcal={plan.ree.kcal}
          tdeeKcal={plan.tdee.kcal}
          targetKcal={plan.energy.targetKcal}
          deltaKcal={plan.energy.deltaKcal}
          reeFormulaLabel={plan.ree.formulaName}
          isChildVdd={plan.energy.energyBasisSource === 'vdd_2025'}
        />
      </div>

      {/* Meal Distribution Preview */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-slate-900">
            Phân bổ năng lượng theo {profile.mealsPerDay} bữa ăn
          </h3>
          <button
            type="button"
            onClick={() => onNavigate('diary-meals')}
            className="text-xs font-semibold text-[#176B57] hover:underline no-print"
          >
            Tùy chỉnh tỷ lệ bữa ăn →
          </button>
        </div>
        <MealDistributionPanel
          mealsPerDay={profile.mealsPerDay}
          distribution={mealDistribution}
          onChangeMealsPerDay={() => {}}
          onChangePercentages={() => {}}
          compact
        />
      </div>

      {/* Compact link to Tra cứu thực phẩm (food reference table lives in PortionsPage) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 px-5 py-3.5 flex flex-wrap items-center justify-between gap-2 no-print">
        <p className="text-xs text-slate-600">
          Bảng giá trị dinh dưỡng thực phẩm Việt Nam nằm tại mục{' '}
          <strong>Tra cứu thực phẩm</strong>.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('portions')}
          className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B57] hover:underline"
        >
          Mở Tra cứu thực phẩm
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
      </div>
    </div>
  );
};
