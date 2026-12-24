import React, { useMemo, useState } from 'react';
import { ShieldAlert, X } from 'lucide-react';
import { DIETARY_PREFERENCE_OPTIONS } from '../lib/diary/dietaryFilter';
import { searchFoods } from '../lib/diary/search';
import { UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { NutritionPlanSummary } from '../types/nutrition';
import { UserProfile } from '../types/user';
import {
  Vdd2025IronBioavailability,
  Vdd2025ZincAbsorption,
} from '../lib/vdd2025/vdd2025Engine';
import { SafetyBanner } from '../components/common/SafetyBanner';
import { ProfileForm } from '../components/forms/ProfileForm';
import { MicronutrientLimits } from '../components/nutrition/MicronutrientLimits';
import { Vdd2025PersonalizedRecommendationCard } from '../components/nutrition/Vdd2025PersonalizedRecommendationCard';

interface ProfilePageProps {
  profile: UserProfile;
  plan: NutritionPlanSummary;
  supervisedMode?: boolean;
  allFoods?: Food[];
  preferences?: UserFoodPreferences;
  ironBioavailability?: Vdd2025IronBioavailability;
  zincAbsorption?: Vdd2025ZincAbsorption;
  onChangeIronBioavailability?: (val: Vdd2025IronBioavailability) => void;
  onChangeZincAbsorption?: (val: Vdd2025ZincAbsorption) => void;
  onUpdate: (patch: Partial<UserProfile>) => void;
  onReset: () => void;
  onToggleDietaryPreference?: (prefId: string) => void;
  onToggleExcludedFood?: (foodId: string) => void;
  onOpenMicronutrients?: () => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  profile,
  plan,
  supervisedMode = false,
  allFoods = [],
  preferences,
  ironBioavailability,
  zincAbsorption,
  onChangeIronBioavailability,
  onChangeZincAbsorption,
  onUpdate,
  onReset,
  onToggleDietaryPreference,
  onToggleExcludedFood,
  onOpenMicronutrients,
}) => {
  const [excludeQuery, setExcludeQuery] = useState('');

  const excludeSearchResults = useMemo(() => {
    if (!excludeQuery.trim() || !allFoods.length) return [];
    const excludedSet = new Set(preferences?.excludedFoodIds ?? []);
    return searchFoods(allFoods, { query: excludeQuery })
      .filter((f) => !excludedSet.has(f.id))
      .slice(0, 6);
  }, [allFoods, excludeQuery, preferences?.excludedFoodIds]);

  const excludedFoods = useMemo(() => {
    const ids = preferences?.excludedFoodIds ?? [];
    return ids
      .map((id) => allFoods.find((f) => f.id === id))
      .filter((f): f is Food => Boolean(f));
  }, [allFoods, preferences?.excludedFoodIds]);

  const dietaryAllergyCard =
    preferences && onToggleDietaryPreference && onToggleExcludedFood ? (
      <div
        data-testid="profile-dietary-allergy-section"
        className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5"
      >
        <div className="flex items-start gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center shrink-0">
            <ShieldAlert className="w-4 h-4" />
          </div>
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Chế độ ăn & Dị ứng thực phẩm
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tự động loại trừ các thực phẩm không phù hợp khỏi toàn bộ gợi ý dinh dưỡng và phân bổ lại bữa ăn.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {DIETARY_PREFERENCE_OPTIONS.map((opt) => {
            const active = preferences.dietaryPreferences.includes(opt.id);
            return (
              <button
                key={opt.id}
                type="button"
                onClick={() => onToggleDietaryPreference(opt.id)}
                className={`text-left rounded-xl border p-3.5 transition-colors ${
                  active
                    ? 'border-[#176B57] bg-[#176B57]/5 ring-1 ring-[#176B57]'
                    : 'border-slate-200 hover:border-[#72B5A0]'
                }`}
              >
                <p className="text-xs sm:text-sm font-semibold text-slate-900">{opt.label}</p>
                <p className="text-[11px] text-slate-500 mt-1 leading-relaxed">
                  {opt.description}
                </p>
              </button>
            );
          })}
        </div>

        <div className="space-y-2.5 pt-2 border-t border-slate-100">
          <label className="block text-xs font-semibold text-slate-700">
            Loại trừ thực phẩm cụ thể (không muốn được đề xuất)
          </label>
          <input
            type="text"
            value={excludeQuery}
            onChange={(e) => setExcludeQuery(e.target.value)}
            placeholder="Tìm tên thực phẩm cần tránh (vd: ca hoi, tom, lac rang...)"
            className="w-full sm:max-w-md rounded-xl border border-slate-200 px-3.5 py-2 text-xs sm:text-sm focus:outline-none focus:border-[#176B57]"
          />

          {excludeSearchResults.length > 0 && (
            <div className="sm:max-w-md rounded-xl border border-slate-200 bg-white divide-y divide-slate-100">
              {excludeSearchResults.map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => {
                    onToggleExcludedFood(f.id);
                    setExcludeQuery('');
                  }}
                  className="w-full text-left px-3 py-2 text-xs hover:bg-[#F3F6F5] flex items-center justify-between"
                >
                  <span className="text-slate-800 font-medium">{f.name}</span>
                  <span className="text-[#C76C58] font-semibold">+ Loại trừ</span>
                </button>
              ))}
            </div>
          )}

          {excludedFoods.length > 0 && (
            <div className="flex flex-wrap gap-2 pt-1">
              {excludedFoods.map((f) => (
                <span
                  key={f.id}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[#C76C58]/10 text-[#9a4635] text-xs font-medium"
                >
                  {f.name}
                  <button
                    type="button"
                    onClick={() => onToggleExcludedFood(f.id)}
                    className="hover:text-slate-900"
                    aria-label={`Bỏ loại trừ ${f.name}`}
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </span>
              ))}
            </div>
          )}
        </div>
      </div>
    ) : null;

  return (
    <div className="space-y-6">
      <SafetyBanner safety={plan.safety} />
      <ProfileForm
        profile={profile}
        plan={plan}
        betweenBasicAndActivity={dietaryAllergyCard}
        onChange={onUpdate}
        onReset={onReset}
      />

      {(plan.safety.isValidInput || supervisedMode) && (
        <Vdd2025PersonalizedRecommendationCard
          profile={profile}
          targetKcal={supervisedMode ? null : plan.energy.targetKcal}
          ironBioavailability={ironBioavailability}
          zincAbsorption={zincAbsorption}
          onChangeIronBioavailability={onChangeIronBioavailability}
          onChangeZincAbsorption={onChangeZincAbsorption}
          onApplyVddMacroOverride={
            supervisedMode ? undefined : (macroOverride) => onUpdate({ macroOverride })
          }
          onOpenMicronutrients={onOpenMicronutrients}
          defaultExpandedTable={false}
        />
      )}

      {plan.safety.isValidInput && !supervisedMode && (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
          <h2 className="text-base font-semibold text-slate-900 mb-3">
            Khuyến nghị Chất xơ, Đường tự do, Natri/Muối và Nước uống
          </h2>
          <MicronutrientLimits limits={plan.limits} />
        </div>
      )}
    </div>
  );
};
