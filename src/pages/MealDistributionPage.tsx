import React from 'react';
import { MealDistributionResult } from '../types/meal';
import { UserProfile } from '../types/user';
import { MealDistributionPanel } from '../components/meals/MealDistributionPanel';

interface MealDistributionPageProps {
  profile: UserProfile;
  mealDistribution: MealDistributionResult;
  onUpdateProfile: (patch: Partial<UserProfile>) => void;
}

export const MealDistributionPage: React.FC<MealDistributionPageProps> = ({
  profile,
  mealDistribution,
  onUpdateProfile,
}) => {
  return (
    <div className="space-y-4">
      <MealDistributionPanel
        mealsPerDay={profile.mealsPerDay}
        distribution={mealDistribution}
        onChangeMealsPerDay={(mealsPerDay) => onUpdateProfile({ mealsPerDay })}
        onChangePercentages={(mealEnergyPercentages) =>
          onUpdateProfile({ mealEnergyPercentages })
        }
      />

      <div className="rounded-xl bg-white border border-slate-200/80 px-4 py-3 text-xs text-slate-500 flex flex-wrap items-center justify-between gap-2">
        <span>
          Tổng tỷ lệ các bữa: <strong className="text-slate-800">{mealDistribution.totalPercentage}%</strong>
        </span>
        <span>
          Tổng năng lượng phân bổ: <strong className="text-slate-800">{mealDistribution.totalKcal} kcal</strong> · Mục tiêu ngày:{' '}
          <strong className="text-slate-800">{mealDistribution.dailyTargetKcal} kcal</strong> (Sai số:{' '}
          {mealDistribution.kcalToleranceDiff >= 0
            ? `+${mealDistribution.kcalToleranceDiff}`
            : mealDistribution.kcalToleranceDiff}{' '}
          kcal)
        </span>
      </div>
    </div>
  );
};
