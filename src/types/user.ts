export type BiologicalSex = 'male' | 'female';

export type ActivityLevelId =
  | 'sedentary'
  | 'light'
  | 'moderate'
  | 'active'
  | 'very_active';

export type NutritionGoalId =
  | 'maintain'
  | 'gain_weight'
  | 'lose_weight'
  | 'gain_muscle'
  | 'lose_fat';

/** Tốc độ tăng/giảm cân tham khảo theo tuần (0,25 / 0,5 / 0,75 kg/tuần — tham chiếu Calculator.net TDEE). */
export type WeightChangeRateKgPerWeek = 0.25 | 0.5 | 0.75;

export type SpecialConditionId =
  | 'none'
  | 'pregnant'
  | 'breastfeeding'
  | 'medical_condition'
  | 'eating_disorder_risk';

export type SnackMealTypeId = 'morning_snack' | 'afternoon_snack' | 'evening_snack';

export interface MacroRatioOverride {
  proteinPercent: number;
  carbPercent: number;
  lipidPercent: number;
}

export interface UserProfile {
  id: string;
  name: string;
  age: number;
  /** Tháng tuổi bổ sung (0–11 tháng) dùng đối chiếu BMI theo tuổi & giới tính cho hồ sơ 3 đến dưới 19 tuổi; null/undefined = chưa nhập */
  ageExtraMonths?: number | null;
  /** Ngày sinh dương lịch tùy chọn (YYYY-MM-DD); không tự tạo giả khi người dùng chưa nhập */
  birthDate?: string | null;
  biologicalSex: BiologicalSex;
  heightCm: number;
  weightKg: number;
  targetWeightKg: number;
  bodyFatPercent?: number | null;
  waistCm?: number | null;
  activityLevel: ActivityLevelId;
  workoutsPerWeek: number;
  mealsPerDay: 3 | 4 | 5 | 6;
  /** Tùy chọn buổi ăn phụ khi mealsPerDay >= 4 (vd: Bữa phụ sáng / chiều / tối) */
  preferredSnackMealTypes?: SnackMealTypeId[] | null;
  goal: NutritionGoalId;
  /** Tùy chọn tốc độ tăng/giảm cân (kg/tuần); null/undefined dùng tỷ lệ % TDEE mặc định của mục tiêu */
  weightChangeRateKgPerWeek?: WeightChangeRateKgPerWeek | null;
  specialCondition: SpecialConditionId;
  /** Giai đoạn thai kỳ (1: 3 tháng đầu, 2: 3 tháng giữa, 3: 3 tháng cuối) dùng cho đề xuất VDD 2025 khi mang thai */
  pregnancyTrimester?: 1 | 2 | 3;
  /** Optional clinical flag for fluid or electrolyte (sodium/potassium) restriction (v0.3) */
  fluidOrElectrolyteRestriction?: boolean;
  macroOverride?: MacroRatioOverride | null;
  mealEnergyPercentages?: number[] | null;
  selectedFoodIdsByGroup?: Record<string, string[]>;
  updatedAt: string;
}

export interface ActivityLevelOption {
  id: ActivityLevelId;
  label: string;
  factor: number;
  shortDesc: string;
  examples: string;
}

export interface NutritionGoalOption {
  id: NutritionGoalId;
  label: string;
  shortDesc: string;
  detail: string;
}

export interface WeightChangeRateOption {
  rateKgPerWeek: WeightChangeRateKgPerWeek;
  direction: 'loss' | 'gain';
  label: string;
  shortLabel: string;
  deltaKcalPerDay: number;
  description: string;
  cautionNote?: string;
}
