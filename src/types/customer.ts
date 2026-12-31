import { AppSettingsV2 } from '../services/storageV2';
import { CustomRecipe, DailyDiary, UserFoodPreferences } from './diary';
import { Food } from './food';
import { DailyHydrationLog, HydrationGoalSettings } from './hydration';
import { MealPlan } from './mealPlan';
import {
  ActivityLevelId,
  BiologicalSex,
  NutritionGoalId,
  SpecialConditionId,
  UserProfile,
} from './user';
import { WeightLogEntry } from './weightLog';

export type CustomerTrackingStatus = 'active' | 'paused' | 'completed' | 'archived';

export type CustomerNoteCategory =
  | 'general'
  | 'consultation'
  | 'allergy'
  | 'goal'
  | 'product';

export interface CustomerRecord {
  id: string;
  ownerId: string;
  customerCode: string;
  fullName: string;
  isSelf: boolean;
  phone: string | null;
  trackingStatus: CustomerTrackingStatus;
  archivedAt: string | null;
  notesSummary: string | null;
  consentConfirmed: boolean;
  consentRecordedAt: string | null;
  lastActivityAt: string;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerListItem extends CustomerRecord {
  age: number | null;
  ageExtraMonths: number | null;
  birthDate: string | null;
  biologicalSex: BiologicalSex | null;
  heightCm: number | null;
  weightKg: number | null;
  targetWeightKg: number | null;
  activityLevel: ActivityLevelId | null;
  goal: NutritionGoalId | null;
  specialCondition: SpecialConditionId | null;
  dietaryPreferences: string[];
  excludedFoodIds: string[];
}

export interface CustomerFormInput {
  fullName: string;
  isSelf: boolean;
  phone?: string | null;
  notesSummary?: string | null;
  trackingStatus: Exclude<CustomerTrackingStatus, 'archived'>;
  consentConfirmed: boolean;
  birthDate?: string | null;
  age: number;
  ageExtraMonths?: number | null;
  biologicalSex: BiologicalSex;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  activityLevel: ActivityLevelId;
  workoutsPerWeek: number;
  goal: NutritionGoalId;
  specialCondition: SpecialConditionId;
  pregnancyTrimester?: 1 | 2 | 3;
  fluidOrElectrolyteRestriction?: boolean;
  dietaryPreferences: string[];
  excludedFoodIds: string[];
}

export interface CustomerNoteRecord {
  id: string;
  customerId: string;
  authorId: string;
  category: CustomerNoteCategory;
  content: string;
  pinned: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface CustomerWorkspaceBundle {
  profile: UserProfile;
  diaries: Record<string, DailyDiary>;
  customFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences: UserFoodPreferences;
  appSettings: AppSettingsV2;
  hydrationLogs: Record<string, DailyHydrationLog>;
  hydrationSettings: HydrationGoalSettings;
  mealPlan: MealPlan | null;
  weightLogs: WeightLogEntry[];
}

export type CloudSyncStatus =
  | 'guest'
  | 'idle'
  | 'loading'
  | 'saving'
  | 'saved'
  | 'offline'
  | 'session_expired'
  | 'error';

export interface CloudSyncState {
  status: CloudSyncStatus;
  lastSavedAt: string | null;
  errorMessage: string | null;
  hasUnsavedChanges: boolean;
}
