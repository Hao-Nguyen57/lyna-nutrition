import { DEFAULT_FOOD_IDS_BY_GROUP } from '../data/foods';
import { UserProfile } from '../types/user';

const STORAGE_KEY = 'lyna_nutrition_profile_v1';

export const DEFAULT_USER_PROFILE: UserProfile = {
  id: 'default-local-user',
  name: 'Khách hàng Lyna',
  age: 28,
  biologicalSex: 'male',
  heightCm: 170,
  weightKg: 65,
  targetWeightKg: 64,
  bodyFatPercent: null,
  waistCm: null,
  activityLevel: 'moderate',
  workoutsPerWeek: 4,
  mealsPerDay: 4,
  goal: 'maintain',
  specialCondition: 'none',
  macroOverride: null,
  mealEnergyPercentages: null,
  selectedFoodIdsByGroup: DEFAULT_FOOD_IDS_BY_GROUP,
  updatedAt: new Date().toISOString(),
};

export function sanitizeProfileSexCondition(profile: UserProfile): UserProfile {
  if (
    profile.biologicalSex !== 'female' &&
    (profile.specialCondition === 'pregnant' || profile.specialCondition === 'breastfeeding')
  ) {
    return {
      ...profile,
      specialCondition: 'none',
      pregnancyTrimester: undefined,
    };
  }
  if (profile.specialCondition !== 'pregnant' && profile.pregnancyTrimester !== undefined) {
    return {
      ...profile,
      pregnancyTrimester: undefined,
    };
  }
  return profile;
}

export function loadUserProfile(): UserProfile {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_USER_PROFILE;
    const parsed = JSON.parse(raw) as Partial<UserProfile>;
    return sanitizeProfileSexCondition({
      ...DEFAULT_USER_PROFILE,
      ...parsed,
      selectedFoodIdsByGroup: {
        ...DEFAULT_FOOD_IDS_BY_GROUP,
        ...(parsed.selectedFoodIdsByGroup ?? {}),
      },
    });
  } catch {
    return DEFAULT_USER_PROFILE;
  }
}

export function saveUserProfile(profile: UserProfile): void {
  try {
    window.localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        ...profile,
        updatedAt: new Date().toISOString(),
      })
    );
  } catch {
    // Ignore storage quota errors in restricted environments
  }
}

export function clearUserProfile(): UserProfile {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
  return {
    ...DEFAULT_USER_PROFILE,
    updatedAt: new Date().toISOString(),
  };
}
