import React from 'react';
import { NutritionPlanSummary } from '../types/nutrition';
import { UserProfile } from '../types/user';
import { SafetyBanner } from '../components/common/SafetyBanner';
import { ProfileForm } from '../components/forms/ProfileForm';

interface ProfilePageProps {
  profile: UserProfile;
  plan: NutritionPlanSummary;
  onUpdate: (patch: Partial<UserProfile>) => void;
  onReset: () => void;
}

export const ProfilePage: React.FC<ProfilePageProps> = ({
  profile,
  plan,
  onUpdate,
  onReset,
}) => {
  return (
    <div>
      <SafetyBanner safety={plan.safety} />
      <ProfileForm profile={profile} onChange={onUpdate} onReset={onReset} />
    </div>
  );
};
