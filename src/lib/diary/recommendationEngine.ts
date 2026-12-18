import { getCategoryLabelV2 } from '../../data/foodCategoriesV2';
import {
  DailyDiary,
  FoodRecommendation,
  Meal,
  MealTypeId,
  UserFoodPreferences,
} from '../../types/diary';
import { Food } from '../../types/food';
import { NutritionGoalId } from '../../types/user';
import { DailyDiarySummary } from './diaryEngine';
import { matchesDietaryAndAllergyConstraints } from './dietaryFilter';
import { calculateNutrientsForWeight, sumNutrients } from './portionMath';
import { RECOMMENDATION_CONFIG } from './recommendationConfig';

export interface RecommendationInput {
  foods: Food[];
  targetKcal: number;
  targetProteinG: number;
  targetCarbG: number;
  targetFatG: number;
  consumedKcal: number;
  consumedProteinG: number;
  consumedCarbG: number;
  consumedFatG: number;
  remainingMealsCount: number;
  goal: NutritionGoalId;
  favoriteFoodIds?: string[];
  excludedFoodIds?: string[];
  dietaryPreferences?: string[];
  hasIncompleteMacros?: boolean;
  incompleteMacroKcal?: number;
  /** Optional meal-aware filter context (v0.3+ enhancement) */
  selectedMealType?: MealTypeId;
  selectedMealLabel?: string;
  mealTargetKcal?: number;
  mealConsumedKcal?: number;
  mealTargetProteinG?: number;
  mealConsumedProteinG?: number;
  mealTargetCarbG?: number;
  mealConsumedCarbG?: number;
  mealTargetFatG?: number;
  mealConsumedFatG?: number;
  /** Global batch rotation index for single "Đổi món" button */
  batchIndex?: number;
  batchSize?: number;
  /** Enforce strict per-meal energy cap (every recommended portion <= remaining meal kcal) */
  strictMealBudgetCap?: boolean;
}

export interface RecommendationOutput {
  recommendations: FoodRecommendation[];
  remaining: {
    kcal: number;
    proteinG: number;
    carbG: number;
    fatG: number;
  };
  /** Meal-specific remaining budget when a meal filter is active */
  mealRemaining?: {
    kcal: number;
    proteinG: number;
    carbG: number;
    fatG: number;
    targetKcal: number;
    consumedKcal: number;
    mealType: MealTypeId;
    mealLabel: string;
  };
  totalCandidateCount: number;
  batchIndex: number;
  totalBatches: number;
  hasIncompleteMacros: boolean;
  incompleteMacroKcal: number;
  limitNotice: string | null;
}

const SNACK_MEAL_SET = new Set<MealTypeId>([
  'morning_snack',
  'afternoon_snack',
  'evening_snack',
]);

const BREAKFAST_EXCLUDED_IDS = new Set([
  'thit-kho-trung',
  'ca-kho-to',
  'canh-chua-ca',
  'rau-muong-xao-toi',
  'canh-cai-thit-bam',
  'suon-cot-let-nuong',
  'thit-ba-roi-heo-chin',
  'thit-vit-bo-da-chin',
  'dau-hu-chien',
  'mi-an-lien-goi',
  'xuc-xich-tiet-trung',
  'pate-gan-heo',
  'pho-mai-cheddar',
  'pho-mai-con-bo-cuoi',
  'ca-thu-chin',
  'ca-loc-hap',
  'ca-ro-phi-chin',
  'muc-ong-chin',
  'ngao-ngheu-luoc',
  'com-tam-suon-bi-cha',
  'bun-thit-nuong',
  'com-trang',
  'com-gao-lut',
]);

const BREAKFAST_PREFERRED_IDS = new Set([
  'pho-bo-tai-chin',
  'bun-bo-hue',
  'hu-tieu-thit',
  'banh-mi-thit',
  'banh-cuon-nhan-thit',
  'xoi-ga-xe',
  'chao-thit-bam',
  'banh-mi-viet-nam',
  'banh-mi-nguyen-cam',
  'xoi-nep-trang',
  'chao-trang',
  'khoai-lang-luoc',
  'ngo-ngot-luoc',
  'trung-ga-luoc',
  'trung-op-la',
  'long-trang-trung-chin',
  'sua-tuoi-khong-duong',
  'sua-tuoi-it-beo',
  'sua-chua-khong-duong',
  'sua-chua-hy-lap',
  'sua-dau-nanh-khong-duong',
  'chuoi-tieu',
  'tao-tay',
  'banh-quy-yen-mach',
  'whey-protein-powder',
  'uc-ga-luoc-chin',
]);

const MAIN_MEAL_EXCLUDED_IDS = new Set([
  'ca-phe-sua-da',
  'banh-quy-yen-mach',
  'xuc-xich-tiet-trung',
  'pho-mai-cheddar',
  'pho-mai-con-bo-cuoi',
  'mi-an-lien-goi',
  'pate-gan-heo',
  'sua-tuoi-co-duong',
  'sua-chua-co-duong',
  'nuoc-cam-ep-tuoi',
  'nuoc-dua-tuoi',
  'lac-rang',
  'hat-dieu-rang',
  'hanh-nhan-rang',
  'whey-protein-powder',
]);

const SNACK_SUITABLE_IDS = new Set([
  'sua-chua-khong-duong',
  'sua-chua-co-duong',
  'sua-chua-hy-lap',
  'sua-tuoi-khong-duong',
  'sua-tuoi-it-beo',
  'sua-tuoi-co-duong',
  'sua-dau-nanh-khong-duong',
  'trung-ga-luoc',
  'long-trang-trung-chin',
  'chuoi-tieu',
  'tao-tay',
  'oi-xanh',
  'cam-sanh',
  'thanh-long',
  'du-du-chin',
  'dua-hau',
  'buoi-ngot',
  'xoai-chin',
  'qua-bo-tuoi',
  'khoai-lang-luoc',
  'ngo-ngot-luoc',
  'banh-mi-nguyen-cam',
  'hat-dieu-rang',
  'hanh-nhan-rang',
  'lac-rang',
  'whey-protein-powder',
  'banh-quy-yen-mach',
  'nuoc-cam-ep-tuoi',
  'nuoc-dua-tuoi',
  'dau-phu-trang',
  'uc-ga-luoc-chin',
  'chao-trang',
]);

const BOWL_DISH_IDS = new Set([
  'pho-bo-tai-chin',
  'bun-bo-hue',
  'hu-tieu-thit',
  'chao-thit-bam',
  'canh-chua-ca',
  'canh-cai-thit-bam',
  'chao-trang',
]);

const PLATE_DISH_IDS = new Set([
  'com-tam-suon-bi-cha',
  'bun-thit-nuong',
  'banh-cuon-nhan-thit',
]);

const NON_MENU_VDD_PATTERN =
  /(kẹo|mứt|đường cát|mật ong|bia\b|rượu|nước ngọt|giải khát|bim bim|kem que|sô cô la|socola|bánh quy|bánh kem|bánh bích|bánh quế|bánh rán bọc đường|bánh khảo|bánh dẻo|bánh nướng|bánh chả|bánh con cá|bánh tiêu|bánh chín tầng mây|bánh phu thê|bánh trôi|bánh chay|bánh chuối|bánh cốm|bánh gai|bánh gio|bánh mè|bánh khoái|bánh khoai sọ chiên|bánh phồng|chè |caramen|bột ca cao|tóp mỡ|mỡ |tỏi|gừng|ớt|hành khô|hành tây|hành lá|hẹ|sả|riềng|nghệ|hạt tiêu|lá chanh|lá lốt|kinh giới|tía tô|húng|mùi tàu|rau răm|ngò|thì là|óc |bầu dục|lòng lợn|ruột|dạ dày|phổi|tiết |tai lợn|lưỡi |tràng|nầm|trứng cá muối|sữa đặc có đường|sữa mẹ|thịt chó|nhộng)/i;

const VDD_SNACK_TUBER_PATTERN = /(khoai lang|khoai tây|khoai sọ|ngô|sắn|củ sắn|hạt sen)/i;
const VDD_BREAKFAST_DISH_PATTERN =
  /(phở|bún|miến|mỳ|mì|cháo|bánh cuốn|bánh mì|bánh mỳ|bánh giò|bánh bao|bánh dày|bánh tẻ|xôi)/i;
const VDD_MAIN_DISH_PATTERN =
  /(phở|bún|miến|mỳ|mì|cơm rang|gà tần|thịt xiên nướng|nem rán|nem lụi|cháo|bánh cuốn|nộm)/i;

// Foods approved for daily meal plans despite partial lipid disclosure (e.g. Lyna-reviewed boiled water spinach)
const MENU_APPROVED_PARTIAL_MACRO_IDS = new Set([
  'vdd-4083002-rau-muong-luoc',
]);

export function hasCompleteMacroData(food: Food): boolean {
  const n = food.nutrientsPer100g;
  return (
    n.energyKcal > 10 &&
    n.proteinG !== null &&
    n.carbohydrateG !== null &&
    n.fatG !== null
  );
}

/**
 * Determines whether a food has complete, clean nutrition data and is a culinary-appropriate
 * item for automatic daily meal plans / meal recommendations (never alters manual search).
 */
export function isFoodEligibleForAutoMenu(food: Food): boolean {
  if (food.servingOnly) return false;
  if (food.verificationStatus === 'needs_confirmation') return false;
  const approvedPartial = MENU_APPROVED_PARTIAL_MACRO_IDS.has(food.id);
  if (!hasCompleteMacroData(food) && !approvedPartial) return false;
  if (food.category === 'seasonings') return false;

  if (food.id.startsWith('vdd-')) {
    if (
      food.preparationState === 'raw' &&
      food.category !== 'fruits' &&
      food.category !== 'vegetables'
    ) {
      return false;
    }
    if (!approvedPartial && NON_MENU_VDD_PATTERN.test(food.name)) return false;
    if (
      food.category === 'packaged_foods' &&
      !/(cá ngừ hộp|cá trích hộp|cá nục hộp)/i.test(food.name)
    ) {
      return false;
    }
  }
  return true;
}

export function isSnackMealType(mealType?: MealTypeId): boolean {
  return Boolean(mealType && SNACK_MEAL_SET.has(mealType));
}

export function isFoodSuitableForMealType(
  food: Food,
  mealType?: MealTypeId
): boolean {
  if (!mealType) return true;

  if (isSnackMealType(mealType)) {
    if (SNACK_SUITABLE_IDS.has(food.id)) return true;
    if (
      food.id.startsWith('vdd-') &&
      (food.category === 'fruits' ||
        food.category === 'dairy' ||
        food.category === 'eggs' ||
        food.category === 'legumes_nuts' ||
        (food.category === 'grains_starch' &&
          food.preparationState === 'cooked' &&
          VDD_SNACK_TUBER_PATTERN.test(food.name)))
    ) {
      return true;
    }
    // Allow custom foods in snack-friendly categories
    if (
      food.isCustom &&
      (food.category === 'dairy' ||
        food.category === 'fruits' ||
        food.category === 'eggs' ||
        food.category === 'legumes_nuts')
    ) {
      return true;
    }
    return false;
  }

  if (mealType === 'breakfast') {
    if (BREAKFAST_EXCLUDED_IDS.has(food.id)) return false;
    if (food.id.startsWith('pho-mai')) return false;
    if (food.category === 'vegetables') return false;
    if (food.category === 'fish_seafood' && !food.isCustom) return false;
    if (
      food.category === 'meat_poultry' &&
      food.id !== 'uc-ga-luoc-chin' &&
      food.id !== 'cha-lua-gio-lua' &&
      !food.isCustom
    ) {
      return false;
    }
    if (food.id.startsWith('vdd-')) {
      if (food.category === 'vietnamese_dishes') {
        return VDD_BREAKFAST_DISH_PATTERN.test(food.name);
      }
      if (food.category === 'grains_starch') {
        return (
          food.preparationState === 'cooked' &&
          /(xôi|ngô|khoai|bánh đúc|cháo)/i.test(food.name)
        );
      }
      return (
        food.category === 'eggs' ||
        food.category === 'dairy' ||
        food.category === 'fruits'
      );
    }
    return true;
  }

  // lunch or dinner
  if (MAIN_MEAL_EXCLUDED_IDS.has(food.id)) return false;
  if (food.id.startsWith('pho-mai')) return false;
  if (food.category === 'fruits' || food.category === 'dairy' || food.category === 'beverages') {
    return false;
  }
  if (food.id.startsWith('vdd-')) {
    if (food.category === 'vietnamese_dishes') {
      return VDD_MAIN_DISH_PATTERN.test(food.name);
    }
    if (food.category === 'grains_starch') {
      return food.preparationState === 'cooked';
    }
    return (
      food.category === 'meat_poultry' ||
      food.category === 'fish_seafood' ||
      food.category === 'eggs' ||
      food.category === 'legumes_nuts' ||
      food.category === 'vegetables'
    );
  }
  return true;
}

function getMaxRealisticGrams(food: Food, mealType?: MealTypeId): number {
  const snack = isSnackMealType(mealType);

  if (food.id.startsWith('pho-mai')) return 50;
  if (food.id === 'xuc-xich-tiet-trung' || food.id === 'pate-gan-heo') return 70;
  if (food.id === 'cha-lua-gio-lua') return 100;
  if (food.id === 'dau-hu-chien') return 120;
  if (food.id === 'whey-protein-powder') return 40;
  if (food.id === 'banh-quy-yen-mach') return snack ? 50 : 60;
  if (food.id === 'banh-mi-thit') return 220;
  if (food.id === 'xoi-ga-xe' || food.id === 'xoi-nep-trang') return 260;

  if (food.category === 'legumes_nuts' && food.nutrientsPer100g.energyKcal > 400) {
    return snack ? 35 : RECOMMENDATION_CONFIG.portionBounds.maxGramsNuts;
  }
  if (food.category === 'fats_oils') return RECOMMENDATION_CONFIG.portionBounds.maxGramsOil;
  if (food.category === 'beverages') {
    return snack ? 280 : RECOMMENDATION_CONFIG.portionBounds.maxGramsBeverage;
  }
  if (food.category === 'eggs') return snack ? 120 : 180;
  if (food.category === 'fruits') return snack ? 200 : 250;
  if (food.category === 'dairy') return snack ? 250 : 300;
  if (food.category === 'vietnamese_dishes' && food.id.startsWith('vdd-')) {
    return snack ? 220 : 420;
  }

  if (BOWL_DISH_IDS.has(food.id)) return snack ? 300 : 550;
  if (PLATE_DISH_IDS.has(food.id)) return 400;

  return snack ? 200 : RECOMMENDATION_CONFIG.portionBounds.maxGramsGeneral;
}

function getMinRealisticGrams(food: Food): number {
  if (food.id === 'whey-protein-powder') return 25;
  if (food.category === 'legumes_nuts' && food.nutrientsPer100g.energyKcal > 400) return 15;
  if (BOWL_DISH_IDS.has(food.id)) return 250;
  if (PLATE_DISH_IDS.has(food.id)) return 180;
  if (food.id === 'banh-mi-thit') return 120;
  if (food.category === 'vietnamese_dishes' && food.id.startsWith('vdd-')) return 120;
  return RECOMMENDATION_CONFIG.portionBounds.minGrams;
}

function roundToTen(val: number): number {
  return Math.max(10, Math.round(val / 10) * 10);
}

interface ScoredCandidate {
  food: Food;
  weightG: number;
  nutrients: ReturnType<typeof calculateNutrientsForWeight>;
  score: number;
  reason: string;
  coveragePct: number;
}

/**
 * Interleaves high-scoring candidates across categories so every batch of 4 foods
 * feels varied instead of listing 4 similar items back-to-back.
 */
function diversifyCandidates(sorted: ScoredCandidate[]): ScoredCandidate[] {
  const remaining = [...sorted];
  const ordered: ScoredCandidate[] = [];
  const usedInWindow: string[] = [];

  while (remaining.length > 0) {
    let pickIdx = remaining.findIndex(
      (c) => !usedInWindow.includes(c.food.category)
    );
    if (pickIdx < 0) pickIdx = 0;

    const [picked] = remaining.splice(pickIdx, 1);
    ordered.push(picked);
    usedInWindow.push(picked.food.category);
    if (usedInWindow.length >= 3) {
      usedInWindow.shift();
    }
  }
  return ordered;
}

export function generateFoodRecommendations(
  input: RecommendationInput
): RecommendationOutput {
  const {
    foods,
    targetKcal,
    targetProteinG,
    targetCarbG,
    targetFatG,
    consumedKcal,
    consumedProteinG,
    consumedCarbG,
    consumedFatG,
    remainingMealsCount,
    goal,
    favoriteFoodIds = [],
    excludedFoodIds = [],
    dietaryPreferences = [],
    hasIncompleteMacros = false,
    incompleteMacroKcal = 0,
    selectedMealType,
    selectedMealLabel,
    mealTargetKcal,
    mealConsumedKcal,
    mealTargetProteinG,
    mealConsumedProteinG,
    mealTargetCarbG,
    mealConsumedCarbG,
    mealTargetFatG,
    mealConsumedFatG,
    batchIndex = 0,
    batchSize = 4,
    strictMealBudgetCap = false,
  } = input;

  const remKcal = targetKcal - consumedKcal;
  const remP = targetProteinG - consumedProteinG;
  const remC = targetCarbG - consumedCarbG;
  const remF = targetFatG - consumedFatG;

  const remaining = {
    kcal: Math.round(remKcal),
    proteinG: Math.round(remP * 10) / 10,
    carbG: Math.round(remC * 10) / 10,
    fatG: Math.round(remF * 10) / 10,
  };

  const hasMealFilter =
    selectedMealType !== undefined &&
    typeof mealTargetKcal === 'number' &&
    mealTargetKcal >= 0;

  const mConsumedKcal = mealConsumedKcal ?? 0;
  const mRemKcal = hasMealFilter ? Math.max(0, mealTargetKcal - mConsumedKcal) : remKcal;
  const mRemP =
    hasMealFilter && typeof mealTargetProteinG === 'number'
      ? Math.max(0, mealTargetProteinG - (mealConsumedProteinG ?? 0))
      : remP;
  const mRemC =
    hasMealFilter && typeof mealTargetCarbG === 'number'
      ? Math.max(0, mealTargetCarbG - (mealConsumedCarbG ?? 0))
      : remC;
  const mRemF =
    hasMealFilter && typeof mealTargetFatG === 'number'
      ? Math.max(0, mealTargetFatG - (mealConsumedFatG ?? 0))
      : remF;

  const mealRemaining = hasMealFilter
    ? {
        kcal: Math.round(Math.min(Math.max(0, remKcal), mRemKcal)),
        proteinG: Math.round(Math.min(Math.max(0, remP), mRemP) * 10) / 10,
        carbG: Math.round(Math.min(Math.max(0, remC), mRemC) * 10) / 10,
        fatG: Math.round(Math.min(Math.max(0, remF), mRemF) * 10) / 10,
        targetKcal: Math.round(mealTargetKcal),
        consumedKcal: Math.round(mConsumedKcal),
        mealType: selectedMealType!,
        mealLabel: selectedMealLabel ?? selectedMealType!,
      }
    : undefined;

  // Nếu cả ngày đã đạt hoặc vượt mục tiêu năng lượng đáng kể
  if (remKcal < RECOMMENDATION_CONFIG.tightCalorieThresholdKcal) {
    return {
      recommendations: [],
      remaining,
      mealRemaining,
      totalCandidateCount: 0,
      batchIndex: 0,
      totalBatches: 1,
      hasIncompleteMacros,
      incompleteMacroKcal,
      limitNotice:
        remKcal <= 0
          ? 'Năng lượng ghi nhận hôm nay đã đạt hoặc vượt mục tiêu. Không cần bổ sung thêm khẩu phần năng lượng lớn; bạn có thể điều chỉnh cân đối ở thực đơn ngày tiếp theo.'
          : `Năng lượng còn lại rất ít (${Math.round(remKcal)} kcal). Bạn có thể chọn nước lọc, trà không đường hoặc rau xanh nhẹ nếu cần, thay vì ép ăn thêm.`,
    };
  }

  // Nếu đang lọc theo một bữa cụ thể nhưng bữa đó đã đạt hoặc gần đạt mục tiêu
  const mealTightThreshold = isSnackMealType(selectedMealType)
    ? 35
    : RECOMMENDATION_CONFIG.tightCalorieThresholdKcal;
  if (hasMealFilter && (mRemKcal <= 0 || mRemKcal < mealTightThreshold)) {
    return {
      recommendations: [],
      remaining,
      mealRemaining,
      totalCandidateCount: 0,
      batchIndex: 0,
      totalBatches: 1,
      hasIncompleteMacros,
      incompleteMacroKcal,
      limitNotice:
        mRemKcal <= 0
          ? `${selectedMealLabel ?? 'Bữa ăn này'} đã đạt mục tiêu kcal đang áp dụng (${Math.round(mConsumedKcal)} / ${Math.round(mealTargetKcal)} kcal), không gợi ý thêm món vào bữa này.`
          : `${selectedMealLabel ?? 'Bữa ăn này'} đã đạt hoặc gần đạt mức calo đề xuất (${Math.round(mConsumedKcal)} / ${Math.round(mealTargetKcal)} kcal). Hãy chọn bữa ăn khác còn thiếu năng lượng hơn ở bộ lọc phía trên.`,
    };
  }

  const isLipidOver = remF <= 2;
  const proteinGapRatio = targetProteinG > 0 ? remP / targetProteinG : 0;
  const carbGapRatio = targetCarbG > 0 ? remC / targetCarbG : 0;

  // Xác định trọng tâm còn thiếu
  const priorityMacro: 'protein' | 'carb' | 'balanced' =
    proteinGapRatio >= 0.2 && proteinGapRatio >= carbGapRatio
      ? 'protein'
      : carbGapRatio >= 0.25
      ? 'carb'
      : 'balanced';

  const mealDivisor = Math.max(1, remainingMealsCount);
  const perMealKcalBudget = hasMealFilter
    ? Math.min(remKcal, mRemKcal)
    : Math.min(remKcal, Math.max(120, remKcal / mealDivisor));

  const effectiveRemP = hasMealFilter ? Math.min(Math.max(0, remP), mRemP) : remP;
  const effectiveRemC = hasMealFilter ? Math.min(Math.max(0, remC), mRemC) : remC;
  const effectiveRemF = hasMealFilter ? Math.min(Math.max(0, remF), mRemF) : remF;
  const budgetKcalCeiling = strictMealBudgetCap ? perMealKcalBudget : perMealKcalBudget + 40;

  const candidates: ScoredCandidate[] = [];

  for (const food of foods) {
    if (!isFoodEligibleForAutoMenu(food)) continue;
    if (
      !matchesDietaryAndAllergyConstraints(food, {
        excludedFoodIds,
        dietaryPreferences,
      })
    ) {
      continue;
    }
    if (food.category === 'seasonings' || food.category === 'fats_oils') continue;
    // Ưu tiên thực phẩm chín hoặc ăn liền để người dùng thêm trực tiếp vào bữa ăn
    if (
      food.preparationState === 'raw' &&
      food.category !== 'fruits' &&
      food.category !== 'vegetables'
    ) {
      continue;
    }
    // Lọc phù hợp với loại bữa ăn đang chọn (Sáng / Trưa / Tối / Bữa phụ)
    if (!isFoodSuitableForMealType(food, selectedMealType)) {
      continue;
    }

    const p100 = food.nutrientsPer100g.proteinG ?? 0;
    const c100 = food.nutrientsPer100g.carbohydrateG ?? 0;
    const f100 = food.nutrientsPer100g.fatG ?? 0;
    const kcal100 = food.nutrientsPer100g.energyKcal;

    // Nếu lipid đã vượt mục tiêu, loại các món quá nhiều béo (>12g fat / 100g)
    if (isLipidOver && f100 > 12) continue;

    // Tính khẩu phần hợp lý theo mục tiêu bữa hoặc mục tiêu còn thiếu
    const isCompleteDish = food.category === 'vietnamese_dishes';
    const targetPortionKcal = isCompleteDish
      ? perMealKcalBudget * 0.92
      : isSnackMealType(selectedMealType)
      ? Math.min(perMealKcalBudget * 0.85, 320)
      : perMealKcalBudget * 0.72;

    let desiredGrams = (targetPortionKcal / kcal100) * 100;
    if (!isCompleteDish && priorityMacro === 'protein' && p100 >= 12) {
      const targetPForPortion = Math.min(
        Math.max(12, effectiveRemP > 0 ? effectiveRemP : remP),
        isSnackMealType(selectedMealType) ? 25 : 35
      );
      desiredGrams = Math.min(desiredGrams, (targetPForPortion / p100) * 100);
    } else if (!isCompleteDish && priorityMacro === 'carb' && c100 >= 15) {
      const targetCForPortion = Math.min(
        Math.max(20, effectiveRemC > 0 ? effectiveRemC : remC),
        isSnackMealType(selectedMealType) ? 40 : 55
      );
      desiredGrams = Math.min(desiredGrams, (targetCForPortion / c100) * 100);
    }

    const maxG = getMaxRealisticGrams(food, selectedMealType);
    const minG = getMinRealisticGrams(food);
    let weightG = Math.min(maxG, Math.max(minG, roundToTen(desiredGrams)));

    let nutrients = calculateNutrientsForWeight(food.nutrientsPer100g, weightG);
    // Khi áp dụng giới hạn chặt theo ngân sách bữa, hạ khẩu phần về bước phù hợp để không vượt ngân sách bữa
    if (strictMealBudgetCap && hasMealFilter && nutrients.energyKcal > perMealKcalBudget) {
      const step = food.category === 'legumes_nuts' && kcal100 > 400 ? 5 : 10;
      const flooredG = Math.floor(((perMealKcalBudget / kcal100) * 100) / step) * step;
      if (flooredG >= minG) {
        weightG = Math.min(maxG, flooredG);
        nutrients = calculateNutrientsForWeight(food.nutrientsPer100g, weightG);
      }
    }

    // Không đề xuất món vượt quá ngân sách calo của bữa hoặc của cả ngày
    if (nutrients.energyKcal > (strictMealBudgetCap ? remKcal : remKcal + 40)) continue;
    if (hasMealFilter && nutrients.energyKcal > budgetKcalCeiling) continue;

    const pGain = nutrients.proteinG ?? 0;
    const cGain = nutrients.carbohydrateG ?? 0;
    const fGain = nutrients.fatG ?? 0;

    let score = 0;
    const w = RECOMMENDATION_CONFIG.weights;
    const scoreRefP = Math.max(10, effectiveRemP > 0 ? effectiveRemP : remP);
    const scoreRefC = Math.max(15, effectiveRemC > 0 ? effectiveRemC : remC);
    const scoreRefF = Math.max(5, effectiveRemF > 0 ? effectiveRemF : remF);

    if (effectiveRemP > 0) {
      score += Math.min(1, pGain / scoreRefP) * 100 * w.proteinMatch;
    }
    if (effectiveRemC > 0) {
      score += Math.min(1, cGain / scoreRefC) * 100 * w.carbMatch;
    }
    if (effectiveRemF > 0) {
      score += Math.min(1, fGain / scoreRefF) * 100 * w.fatMatch;
    }

    // Calorie fit against meal budget
    const kcalFit =
      1 -
      Math.abs(nutrients.energyKcal - perMealKcalBudget) /
        Math.max(perMealKcalBudget, 180);
    score += Math.max(0, kcalFit) * 100 * w.calorieFit;

    // Bonus for culturally natural Vietnamese dishes in the selected meal
    if (selectedMealType === 'breakfast' && BREAKFAST_PREFERRED_IDS.has(food.id)) {
      score += food.category === 'vietnamese_dishes' ? 14 : 8;
    } else if (
      (selectedMealType === 'lunch' || selectedMealType === 'dinner') &&
      (food.category === 'vietnamese_dishes' ||
        food.category === 'meat_poultry' ||
        food.category === 'fish_seafood')
    ) {
      score += 8;
    } else if (isSnackMealType(selectedMealType) && SNACK_SUITABLE_IDS.has(food.id)) {
      score += 10;
    }

    if (favoriteFoodIds.includes(food.id)) {
      score += w.favoriteBonus;
    }
    if (isLipidOver && fGain > 5) {
      score -= w.overFatPenalty;
    }
    if (goal === 'gain_muscle' || goal === 'lose_fat') {
      if (p100 >= 15 && f100 <= 8) score += 10;
    }

    const coverageBaseKcal = hasMealFilter ? perMealKcalBudget : remKcal;
    const coveragePct =
      coverageBaseKcal > 0
        ? Math.min(100, Math.round((nutrients.energyKcal / coverageBaseKcal) * 100))
        : 0;

    const approxNote = hasIncompleteMacros
      ? ' (chỉ tính trên phần Macro đã biết, chưa gồm món thiếu Macro)'
      : '';
    const mealScopeText = hasMealFilter
      ? `cho ${selectedMealLabel ?? 'bữa đã chọn'}`
      : 'cho phần năng lượng còn lại';

    let reason = `Bổ sung ${nutrients.energyKcal} kcal cân đối ${mealScopeText}`;
    if (priorityMacro === 'protein' && pGain >= 12) {
      reason = isLipidOver
        ? `Giàu đạm (${pGain} g Protein), ít béo (${fGain} g Lipid) giúp bù đạm ${mealScopeText}${approxNote}`
        : hasIncompleteMacros
        ? `Bổ sung ${pGain} g Protein ${mealScopeText} (đối chiếu phần dữ liệu Macro đã biết)`
        : `Bổ sung ${pGain} g Protein phù hợp ${mealScopeText}`;
    } else if (priorityMacro === 'carb' && cGain >= 15) {
      reason = `Cung cấp ${cGain} g Carbohydrate giúp nạp năng lượng hợp lý ${mealScopeText}${approxNote}`;
    }

    candidates.push({
      food,
      weightG,
      nutrients,
      score,
      reason,
      coveragePct,
    });
  }

  candidates.sort((a, b) => b.score - a.score);
  const diversified = diversifyCandidates(candidates);

  if (diversified.length === 0) {
    return {
      recommendations: [],
      remaining,
      mealRemaining,
      totalCandidateCount: 0,
      batchIndex: 0,
      totalBatches: 1,
      hasIncompleteMacros,
      incompleteMacroKcal,
      limitNotice: hasMealFilter
        ? `Chưa tìm thấy món phù hợp với mức calo còn lại của ${selectedMealLabel ?? 'bữa này'} (${Math.round(perMealKcalBudget)} kcal) và các ràng buộc dị ứng/Macro. Bạn có thể tự chọn món hoặc điều chỉnh bữa khác.`
        : 'Chưa tìm thấy món ăn phù hợp với ràng buộc năng lượng và Macro còn lại hôm nay. Bạn có thể linh hoạt điều chỉnh thực đơn vào ngày tiếp theo.',
    };
  }

  const safePageSize = Math.max(1, Math.min(RECOMMENDATION_CONFIG.maxResults, batchSize));
  const totalBatches = Math.max(1, Math.ceil(diversified.length / safePageSize));
  const safeBatchIndex = ((batchIndex % totalBatches) + totalBatches) % totalBatches;
  const start = safeBatchIndex * safePageSize;
  const pageItems = diversified.slice(start, start + safePageSize);

  const recommendations: FoodRecommendation[] = pageItems.map((c) => {
    const matchedPortion = c.food.portions[0];
    const portionLabel = matchedPortion
      ? `~${Math.round((c.weightG / matchedPortion.weightG) * 10) / 10} × ${matchedPortion.label}`
      : null;

    const alternatives = diversified
      .filter((other) => other.food.id !== c.food.id && other.food.category === c.food.category)
      .slice(0, 2)
      .map((alt) => ({
        foodId: alt.food.id,
        foodName: alt.food.name,
        suggestedWeightG: alt.weightG,
        nutrients: alt.nutrients,
      }));

    return {
      foodId: c.food.id,
      foodName: c.food.name,
      categoryLabel: getCategoryLabelV2(c.food.category),
      preparationState: c.food.preparationState,
      suggestedWeightG: c.weightG,
      suggestedPortionLabel: portionLabel,
      nutrients: c.nutrients,
      reason: c.reason,
      coveragePercent: c.coveragePct,
      score: Math.round(c.score * 10) / 10,
      alternatives,
    };
  });

  return {
    recommendations,
    remaining,
    mealRemaining,
    totalCandidateCount: diversified.length,
    batchIndex: safeBatchIndex,
    totalBatches,
    hasIncompleteMacros,
    incompleteMacroKcal,
    limitNotice: null,
  };
}

/**
 * Convenience wrapper that computes meal-aware recommendations directly from a DailyDiary + selected Meal.
 */
export function generateRecommendationsForMeal(params: {
  diary: DailyDiary;
  summary: DailyDiarySummary;
  selectedMeal: Meal | null;
  allFoods: Food[];
  preferences: UserFoodPreferences;
  batchIndex?: number;
  batchSize?: number;
}): RecommendationOutput {
  const {
    diary,
    summary,
    selectedMeal,
    allFoods,
    preferences,
    batchIndex = 0,
    batchSize = 4,
  } = params;

  const remainingMealsCount = Math.max(
    1,
    diary.meals.filter((m) => m.status === 'PENDING' || m.status === 'IN_PROGRESS').length
  );

  let mealProps: Partial<RecommendationInput> = {};
  if (selectedMeal) {
    const activeTarget = selectedMeal.adjustedTarget ?? selectedMeal.originalTarget;
    const mealConsumed = sumNutrients(
      selectedMeal.items.map((it) => it.nutrientsSnapshot)
    ).totals;
    mealProps = {
      selectedMealType: selectedMeal.mealType,
      selectedMealLabel: selectedMeal.label,
      mealTargetKcal: activeTarget.targetEnergyKcal,
      mealConsumedKcal: mealConsumed.energyKcal,
      mealTargetProteinG: activeTarget.proteinTargetG,
      mealConsumedProteinG: mealConsumed.proteinG ?? 0,
      mealTargetCarbG: activeTarget.carbohydrateTargetG,
      mealConsumedCarbG: mealConsumed.carbohydrateG ?? 0,
      mealTargetFatG: activeTarget.fatTargetG,
      mealConsumedFatG: mealConsumed.fatG ?? 0,
    };
  }

  return generateFoodRecommendations({
    foods: allFoods,
    targetKcal: diary.nutritionTargetSnapshot.targetEnergy,
    targetProteinG: diary.nutritionTargetSnapshot.proteinTarget,
    targetCarbG: diary.nutritionTargetSnapshot.carbohydrateTarget,
    targetFatG: diary.nutritionTargetSnapshot.fatTarget,
    consumedKcal: summary.consumed.energyKcal,
    consumedProteinG: summary.consumed.proteinG ?? 0,
    consumedCarbG: summary.consumed.carbohydrateG ?? 0,
    consumedFatG: summary.consumed.fatG ?? 0,
    remainingMealsCount,
    goal: diary.nutritionTargetSnapshot.goalType,
    favoriteFoodIds: preferences.favoriteFoodIds,
    excludedFoodIds: preferences.excludedFoodIds,
    dietaryPreferences: preferences.dietaryPreferences,
    hasIncompleteMacros: summary.hasIncompleteMacros,
    incompleteMacroKcal: summary.incompleteMacroKcal,
    batchIndex,
    batchSize,
    strictMealBudgetCap: Boolean(selectedMeal),
    ...mealProps,
  });
}

export type SnackMealAvailability =
  | 'open_snack'
  | 'creatable_snack'
  | 'all_snacks_closed';

export interface LowCalorieSnackPromptResult {
  shouldSuggest: boolean;
  deficitKcal: number;
  deficitPct: number;
  /** Effective kcal budget for the target snack meal: min(mealRemainingKcal, dailyDeficitKcal) for open snacks, or deficitKcal for creatable snacks */
  snackBudgetKcal: number;
  snackMealTargetKcal: number | null;
  snackMealConsumedKcal: number | null;
  snackAvailability: SnackMealAvailability;
  recommendedSnackMealType: MealTypeId | null;
  recommendedSnackMealLabel: string | null;
  hasExistingSnackMeal: boolean;
  closedSnackMeals: Array<{
    mealType: MealTypeId;
    label: string;
    status: Meal['status'];
  }>;
  snackOutput: RecommendationOutput | null;
}

const SNACK_PRIORITY_ORDER: Array<'evening_snack' | 'afternoon_snack' | 'morning_snack'> = [
  'evening_snack',
  'afternoon_snack',
  'morning_snack',
];

const SNACK_LABELS: Record<'morning_snack' | 'afternoon_snack' | 'evening_snack', string> = {
  morning_snack: 'Bữa phụ sáng',
  afternoon_snack: 'Bữa phụ chiều',
  evening_snack: 'Bữa phụ tối',
};

/**
 * Evaluates whether the day's total logged calories are 20%–30% below target
 * and builds tailored snack recommendations ONLY for an open or creatable snack meal.
 * For an existing open snack meal, strictly synchronizes budget with:
 *   mealRemainingKcal = max(0, activeMealTargetKcal - mealConsumedKcal)
 *   snackBudgetKcal   = min(mealRemainingKcal, dailyRemainingKcal)
 * Never targets a SKIPPED or COMPLETED snack meal.
 */
export function evaluateLowCalorieSnackPrompt(params: {
  diary: DailyDiary;
  summary: DailyDiarySummary;
  allFoods: Food[];
  preferences: UserFoodPreferences;
  batchIndex?: number;
}): LowCalorieSnackPromptResult {
  const { diary, summary, allFoods, preferences, batchIndex = 0 } = params;
  const targetKcal = diary.nutritionTargetSnapshot.targetEnergy;
  const consumedKcal = summary.consumed.energyKcal;
  const deficitKcal = Math.max(0, Math.round(targetKcal - consumedKcal));
  const deficitPct = targetKcal > 0 ? Math.round((deficitKcal / targetKcal) * 100) : 0;

  // 1. Prefer an existing OPEN snack meal (PENDING or IN_PROGRESS), prioritizing one that still has remaining kcal > 0
  const openSnacks = diary.meals.filter(
    (m) =>
      isSnackMealType(m.mealType) &&
      (m.status === 'PENDING' || m.status === 'IN_PROGRESS')
  );
  const existingOpenSnack =
    openSnacks.find((m) => {
      const t = m.adjustedTarget ?? m.originalTarget;
      const c = sumNutrients(m.items.map((it) => it.nutrientsSnapshot)).totals.energyKcal;
      return t.targetEnergyKcal - c > 0;
    }) ??
    openSnacks[0] ??
    null;

  // 2. Otherwise check if any snack meal slot does NOT yet exist in diary.meals (can be created on demand)
  const creatableSnackType = !existingOpenSnack
    ? SNACK_PRIORITY_ORDER.find(
        (st) => !diary.meals.some((m) => m.mealType === st)
      ) ?? null
    : null;

  // 3. Collect closed (SKIPPED / COMPLETED) snack meals so UI can prompt reopening if all 3 snacks are closed
  const closedSnackMeals = diary.meals
    .filter(
      (m) =>
        isSnackMealType(m.mealType) &&
        (m.status === 'SKIPPED' || m.status === 'COMPLETED')
    )
    .map((m) => ({
      mealType: m.mealType,
      label: m.label,
      status: m.status,
    }));

  let snackAvailability: SnackMealAvailability;
  let recommendedSnackMealType: MealTypeId | null = null;
  let recommendedSnackMealLabel: string | null = null;
  let snackMealTargetKcal: number | null = null;
  let snackMealConsumedKcal: number | null = null;
  let snackBudgetKcal = 0;

  if (existingOpenSnack) {
    snackAvailability = 'open_snack';
    recommendedSnackMealType = existingOpenSnack.mealType;
    recommendedSnackMealLabel = existingOpenSnack.label;
    const activeTarget = existingOpenSnack.adjustedTarget ?? existingOpenSnack.originalTarget;
    const mealConsumed = sumNutrients(
      existingOpenSnack.items.map((it) => it.nutrientsSnapshot)
    ).totals;
    snackMealTargetKcal = Math.round(activeTarget.targetEnergyKcal);
    snackMealConsumedKcal = Math.round(mealConsumed.energyKcal);
    const mealRemainingKcal = Math.max(0, snackMealTargetKcal - snackMealConsumedKcal);
    snackBudgetKcal = Math.min(mealRemainingKcal, deficitKcal);
  } else if (creatableSnackType) {
    snackAvailability = 'creatable_snack';
    recommendedSnackMealType = creatableSnackType;
    recommendedSnackMealLabel = SNACK_LABELS[creatableSnackType];
    snackBudgetKcal = deficitKcal;
  } else {
    snackAvailability = 'all_snacks_closed';
    recommendedSnackMealType = null;
    recommendedSnackMealLabel = null;
    snackBudgetKcal = 0;
  }

  const shouldSuggest =
    consumedKcal > 0 &&
    deficitKcal >= RECOMMENDATION_CONFIG.tightCalorieThresholdKcal &&
    deficitPct >= 20 &&
    deficitPct <= 30;

  if (!shouldSuggest || !recommendedSnackMealType || !recommendedSnackMealLabel) {
    return {
      shouldSuggest,
      deficitKcal,
      deficitPct,
      snackBudgetKcal,
      snackMealTargetKcal,
      snackMealConsumedKcal,
      snackAvailability,
      recommendedSnackMealType,
      recommendedSnackMealLabel,
      hasExistingSnackMeal: Boolean(existingOpenSnack),
      closedSnackMeals,
      snackOutput: null,
    };
  }

  const snackOutput = existingOpenSnack
    ? generateRecommendationsForMeal({
        diary,
        summary,
        selectedMeal: existingOpenSnack,
        allFoods,
        preferences,
        batchIndex,
        batchSize: 4,
      })
    : generateFoodRecommendations({
        foods: allFoods,
        targetKcal: diary.nutritionTargetSnapshot.targetEnergy,
        targetProteinG: diary.nutritionTargetSnapshot.proteinTarget,
        targetCarbG: diary.nutritionTargetSnapshot.carbohydrateTarget,
        targetFatG: diary.nutritionTargetSnapshot.fatTarget,
        consumedKcal,
        consumedProteinG: summary.consumed.proteinG ?? 0,
        consumedCarbG: summary.consumed.carbohydrateG ?? 0,
        consumedFatG: summary.consumed.fatG ?? 0,
        remainingMealsCount: 1,
        goal: diary.nutritionTargetSnapshot.goalType,
        favoriteFoodIds: preferences.favoriteFoodIds,
        excludedFoodIds: preferences.excludedFoodIds,
        dietaryPreferences: preferences.dietaryPreferences,
        hasIncompleteMacros: summary.hasIncompleteMacros,
        incompleteMacroKcal: summary.incompleteMacroKcal,
        selectedMealType: recommendedSnackMealType,
        selectedMealLabel: recommendedSnackMealLabel,
        mealTargetKcal: snackBudgetKcal,
        mealConsumedKcal: 0,
        batchIndex,
        batchSize: 4,
        strictMealBudgetCap: true,
      });

  return {
    shouldSuggest: true,
    deficitKcal,
    deficitPct,
    snackBudgetKcal,
    snackMealTargetKcal,
    snackMealConsumedKcal,
    snackAvailability,
    recommendedSnackMealType,
    recommendedSnackMealLabel,
    hasExistingSnackMeal: Boolean(existingOpenSnack),
    closedSnackMeals,
    snackOutput,
  };
}
