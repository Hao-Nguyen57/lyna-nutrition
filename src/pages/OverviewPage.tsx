import React from 'react';
import { Activity, Flame, Scale, Target } from 'lucide-react';
import { NUTRITION_GOALS } from '../data/goals';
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
import { FoodPortionTable } from '../components/food/FoodPortionTable';
import { MealDistributionPanel } from '../components/meals/MealDistributionPanel';

interface OverviewPageProps {
  profile: UserProfile;
  plan: NutritionPlanSummary;
  portions: DailyPortionPlan;
  mealDistribution: MealDistributionResult;
  onChangeGoal: (goal: NutritionGoalId) => void;
  onNavigate: (tab: string) => void;
}

export const OverviewPage: React.FC<OverviewPageProps> = ({
  profile,
  plan,
  portions,
  mealDistribution,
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
