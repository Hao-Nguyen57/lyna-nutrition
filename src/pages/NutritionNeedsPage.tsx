import React from 'react';
import { NutritionPlanSummary } from '../types/nutrition';
import { MacroRatioOverride, UserProfile } from '../types/user';
import { formatNumber, formatSignedKcal } from '../utils/format';
import { SafetyBanner } from '../components/common/SafetyBanner';
import { MacroDonutChart } from '../components/dashboard/MacroDonutChart';
import { MacroAdjuster } from '../components/nutrition/MacroAdjuster';
import { MicronutrientLimits } from '../components/nutrition/MicronutrientLimits';

interface NutritionNeedsPageProps {
  profile: UserProfile;
  plan: NutritionPlanSummary;
  onChangeMacroOverride: (override: MacroRatioOverride | null) => void;
  onOpenMacroProgress?: () => void;
}

export const NutritionNeedsPage: React.FC<NutritionNeedsPageProps> = ({
  profile,
  plan,
  onChangeMacroOverride,
  onOpenMacroProgress,
}) => {
  return (
    <div className="space-y-6">
      <SafetyBanner safety={plan.safety} />

      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">
          Tổng hợp nhu cầu năng lượng cá nhân
        </h2>
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="rounded-xl bg-[#F3F6F5] p-3.5">
            <span className="text-xs text-slate-500">REE (Mifflin–St Jeor)</span>
            <p className="text-xl font-bold text-slate-900 mt-1">
              {formatNumber(plan.ree.kcal)} kcal
            </p>
          </div>
          <div className="rounded-xl bg-[#F3F6F5] p-3.5">
            <span className="text-xs text-slate-500">TDEE (Duy trì)</span>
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
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        <div id="macro-adjuster-section" className="lg:col-span-3">
          <MacroAdjuster
            macros={plan.macros}
            hasOverride={Boolean(profile.macroOverride)}
            onChangeOverride={onChangeMacroOverride}
            onOpenMacroProgress={onOpenMacroProgress}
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
    </div>
  );
};
