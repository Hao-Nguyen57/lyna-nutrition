import React from 'react';
import { Activity, ArrowRight, Flame, Scale, Target } from 'lucide-react';
import { NUTRITION_GOALS } from '../data/goals';
import { DailyDiarySummary } from '../lib/diary/diaryEngine';
import { sumNutrients } from '../lib/diary/portionMath';
import { DailyDiary } from '../types/diary';
import { DailyPortionPlan } from '../types/food';
import { MealDistributionResult } from '../types/meal';
import { NutritionPlanSummary } from '../types/nutrition';
import { NutritionGoalId, UserProfile } from '../types/user';
import { formatNumber, formatSignedKcal } from '../utils/format';
import { MetricCard } from '../components/common/MetricCard';
import { SafetyBanner } from '../components/common/SafetyBanner';
import { BmiScaleBar } from '../components/dashboard/BmiScaleBar';
import { EnergyComparisonChart } from '../components/dashboard/EnergyComparisonChart';
import { MacroDonutChart } from '../components/dashboard/MacroDonutChart';
import { CalorieProgressRing } from '../components/diary/CalorieProgressRing';
import { MacroProgressCard } from '../components/diary/MacroProgressCard';
import { FoodPortionTable } from '../components/food/FoodPortionTable';
import { MealDistributionPanel } from '../components/meals/MealDistributionPanel';

interface OverviewPageProps {
  profile: UserProfile;
  plan: NutritionPlanSummary;
  portions: DailyPortionPlan;
  mealDistribution: MealDistributionResult;
  todayDiary?: DailyDiary;
  todaySummary?: DailyDiarySummary;
  onChangeGoal: (goal: NutritionGoalId) => void;
  onNavigate: (tab: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  profile,
  plan,
  portions,
  mealDistribution,
  todayDiary,
  todaySummary,
  onChangeGoal,
  onNavigate,
}) => {
  const effectiveGoalMeta = NUTRITION_GOALS.find((g) => g.id === plan.energy.effectiveGoal);

  return (
    <div className="space-y-6">
      <SafetyBanner safety={plan.safety} />

      {/* Quick Goal Switcher & Overview Summary */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <span className="text-xs font-semibold uppercase tracking-wider text-[#176B57]">
            Nhận xét tổng quan mục tiêu
          </span>
          <h2 className="text-lg font-bold text-slate-900 mt-0.5">
            {profile.name || 'Khách hàng'} · {effectiveGoalMeta?.label}
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-2xl">
            Với cân nặng <strong>{profile.weightKg} kg</strong>, chiều cao{' '}
            <strong>{profile.heightCm} cm</strong>, mức năng lượng duy trì ước tính là{' '}
            <strong>{formatNumber(plan.tdee.kcal)} kcal/ngày</strong>. Mục tiêu đề xuất hiện tại:{' '}
            <strong className="text-[#176B57]">{formatNumber(plan.energy.targetKcal)} kcal/ngày</strong>{' '}
            ({formatSignedKcal(plan.energy.deltaKcal)}).
          </p>
        </div>

        <div className="flex flex-wrap gap-1.5 no-print">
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

      {/* 4 Key Metric Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <MetricCard
          title="Chỉ số BMI"
          value={String(plan.bmi.value)}
          unit="kg/m²"
          icon={Scale}
          accentColor="#176B57"
          subtitle={`Quốc tế: ${plan.bmi.globalLabel}`}
          badgeText={plan.bmi.asianCategory === 'normal' ? 'Chuẩn châu Á' : 'Lưu ý châu Á'}
          badgeTone={plan.bmi.asianCategory === 'normal' ? 'secondary' : 'accent'}
        />
        <MetricCard
          title="REE (Nghỉ ngơi)"
          value={formatNumber(plan.ree.kcal)}
          unit="kcal/ngày"
          icon={Activity}
          accentColor="#72B5A0"
          subtitle="Công thức Mifflin–St Jeor (1990)"
        />
        <MetricCard
          title="TDEE (Duy trì)"
          value={formatNumber(plan.tdee.kcal)}
          unit="kcal/ngày"
          icon={Flame}
          accentColor="#4D86C5"
          subtitle={`Hệ số vận động x${plan.tdee.activityFactor}`}
        />
        <MetricCard
          title="Năng lượng mục tiêu"
          value={formatNumber(plan.energy.targetKcal)}
          unit="kcal/ngày"
          icon={Target}
          accentColor="#176B57"
          subtitle={`Chênh lệch: ${formatSignedKcal(plan.energy.deltaKcal)} (${plan.energy.deltaPercent}%)`}
          badgeText={effectiveGoalMeta?.label}
          badgeTone={plan.energy.isRestrictedBySafety ? 'warning' : 'primary'}
        />
      </div>

      {/* BMI Scale */}
      <BmiScaleBar bmi={plan.bmi} />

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
              onClick={() => onNavigate('diary')}
              className="inline-flex items-center gap-1 text-xs font-semibold text-[#176B57] hover:underline no-print"
            >
              Mở nhật ký hôm nay
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>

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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            {todayDiary.meals.map((meal) => {
              const mealAgg = sumNutrients(meal.items.map((i) => i.nutrientsSnapshot));
              const isSkipped = meal.status === 'SKIPPED';
              const activeMealTarget = meal.adjustedTarget ?? meal.originalTarget ?? meal.targetSnapshot;
              return (
                <button
                  key={meal.mealType}
                  type="button"
                  onClick={() => onNavigate('diary')}
                  className={`text-left rounded-xl border p-3 transition-colors ${
                    isSkipped
                      ? 'bg-slate-50 border-slate-200 text-slate-500'
                      : 'bg-white border-slate-200/80 hover:border-[#176B57]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <p className="text-xs font-semibold text-slate-900">{meal.label}</p>
                    {isSkipped && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-slate-200 text-slate-600 font-medium">
                        Đã bỏ
                      </span>
                    )}
                    {meal.status === 'COMPLETED' && (
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#54A987]/20 text-[#176B57] font-medium">
                        Xong
                      </span>
                    )}
                  </div>
                  <p className="text-sm font-bold text-[#176B57] mt-1">
                    {isSkipped
                      ? mealAgg.totals.energyKcal > 0
                        ? `${mealAgg.totals.energyKcal} kcal (Đã ăn)`
                        : 'Đã bỏ bữa'
                      : `${mealAgg.totals.energyKcal} / ${activeMealTarget.targetEnergyKcal} kcal`}
                  </p>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    {meal.items.length} món đã ghi nhận
                    {meal.adjustedTarget && !isSkipped ? ' · Đã điều chỉnh' : ''}
                  </p>
                </button>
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
            onClick={() => onNavigate('meals')}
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

      {/* Food Portions Preview */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-xs text-slate-500">
            Gợi ý quy đổi khẩu phần thực tế từ {portions.items.length} thực phẩm đại diện
          </span>
          <button
            type="button"
            onClick={() => onNavigate('portions')}
            className="text-xs font-semibold text-[#176B57] hover:underline no-print"
          >
            Thay thế thực phẩm →
          </button>
        </div>
        <FoodPortionTable portions={portions} />
      </div>
    </div>
  );
};
