import React from 'react';
import { NutritionPlanSummary } from '../types/nutrition';
import { MacroRatioOverride, UserProfile, WeightChangeRateKgPerWeek } from '../types/user';
import { formatNumber, formatSignedKcal } from '../utils/format';
import {
  Vdd2025IronBioavailability,
  Vdd2025ZincAbsorption,
} from '../lib/vdd2025/vdd2025Engine';
import { SafetyBanner } from '../components/common/SafetyBanner';
import { MacroDonutChart } from '../components/dashboard/MacroDonutChart';
import { MacroAdjuster } from '../components/nutrition/MacroAdjuster';
import { MicronutrientLimits } from '../components/nutrition/MicronutrientLimits';
import { Vdd2025PersonalizedRecommendationCard } from '../components/nutrition/Vdd2025PersonalizedRecommendationCard';
import { WeightChangeRateSelector } from '../components/nutrition/WeightChangeRateSelector';

interface NutritionNeedsPageProps {
  profile: UserProfile;
  plan: NutritionPlanSummary;
  supervisedMode?: boolean;
  ironBioavailability?: Vdd2025IronBioavailability;
  zincAbsorption?: Vdd2025ZincAbsorption;
  onChangeIronBioavailability?: (val: Vdd2025IronBioavailability) => void;
  onChangeZincAbsorption?: (val: Vdd2025ZincAbsorption) => void;
  onChangeMacroOverride: (override: MacroRatioOverride | null) => void;
  onChangeWeightRate?: (rate: WeightChangeRateKgPerWeek | null) => void;
  onOpenMacroProgress?: () => void;
  onOpenMealPlanner?: () => void;
  onOpenMicronutrients?: () => void;
}

export const NutritionNeedsPage: React.FC<NutritionNeedsPageProps> = ({
  profile,
  plan,
  supervisedMode = false,
  ironBioavailability,
  zincAbsorption,
  onChangeIronBioavailability,
  onChangeZincAbsorption,
  onChangeMacroOverride,
  onChangeWeightRate,
  onOpenMacroProgress,
  onOpenMealPlanner,
  onOpenMicronutrients,
}) => {
  return (
    <div className="space-y-6">
      <SafetyBanner safety={plan.safety} />

      {!supervisedMode && (
        <>
          <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
            <h2 className="text-base font-semibold text-slate-900 mb-4">
              Tổng hợp nhu cầu năng lượng cá nhân
            </h2>
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl bg-[#F3F6F5] p-3.5">
                <span className="text-xs text-slate-500">
                  {plan.energy.energyBasisSource === 'vdd_2025'
                    ? 'Nguồn năng lượng áp dụng'
                    : 'REE (Mifflin–St Jeor)'}
                </span>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {plan.energy.energyBasisSource === 'vdd_2025'
                    ? 'Viện Dinh dưỡng Quốc gia VN (2025)'
                    : `${formatNumber(plan.ree.kcal)} kcal`}
                </p>
              </div>
              <div className="rounded-xl bg-[#F3F6F5] p-3.5">
                <span className="text-xs text-slate-500">
                  {plan.energy.energyBasisSource === 'vdd_2025'
                    ? 'Năng lượng tham khảo VDD'
                    : 'TDEE (Duy trì)'}
                </span>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {formatNumber(plan.tdee.kcal)} kcal
                </p>
              </div>
              <div className="rounded-xl bg-[#176B57]/10 p-3.5">
                <span className="text-xs text-[#176B57] font-medium">Năng lượng mục tiêu</span>
                <p className="text-xl font-bold text-[#176B57] mt-1">
                  {formatNumber(plan.energy.targetKcal)} kcal
                </p>
              </div>
              <div className="rounded-xl bg-[#F3F6F5] p-3.5">
                <span className="text-xs text-slate-500">Thặng dư / Thâm hụt</span>
                <p className="text-xl font-bold text-slate-900 mt-1">
                  {formatSignedKcal(plan.energy.deltaKcal)}
                </p>
              </div>
            </div>

            {profile.goal !== 'maintain' && onChangeWeightRate && (
              <div className="mt-4 pt-3.5 border-t border-slate-100 no-print">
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

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
            <div id="macro-adjuster-section" className="lg:col-span-3">
              <MacroAdjuster
                macros={plan.macros}
                hasOverride={Boolean(profile.macroOverride)}
                onChangeOverride={onChangeMacroOverride}
                onOpenMacroProgress={onOpenMacroProgress}
                onOpenMealPlanner={onOpenMealPlanner}
              />
            </div>
            <div className="lg:col-span-2">
              <MacroDonutChart macros={plan.macros} />
            </div>
          </div>

          <div>
            <h3 className="text-base font-semibold text-slate-900 mb-3">
              Khuyến nghị Chất xơ, Đường tự do, Natri/Muối và Nước uống
            </h3>
            <MicronutrientLimits limits={plan.limits} />
          </div>
        </>
      )}

      <Vdd2025PersonalizedRecommendationCard
        profile={profile}
        targetKcal={supervisedMode ? null : plan.energy.targetKcal}
        ironBioavailability={ironBioavailability}
        zincAbsorption={zincAbsorption}
        onChangeIronBioavailability={onChangeIronBioavailability}
        onChangeZincAbsorption={onChangeZincAbsorption}
        onApplyVddMacroOverride={
          supervisedMode ? undefined : (override) => onChangeMacroOverride(override)
        }
        onOpenMicronutrients={onOpenMicronutrients}
        defaultExpandedTable
      />
    </div>
  );
};
