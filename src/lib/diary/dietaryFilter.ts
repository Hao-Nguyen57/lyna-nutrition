import { UserFoodPreferences } from '../../types/diary';
import { Food } from '../../types/food';

export type DietaryPreferenceId =
  | 'vegetarian'
  | 'dairy_free'
  | 'seafood_free'
  | 'egg_free'
  | 'nut_free';

export interface DietaryPreferenceOption {
  id: DietaryPreferenceId;
  label: string;
  description: string;
}

export const DIETARY_PREFERENCE_OPTIONS: DietaryPreferenceOption[] = [
  {
    id: 'vegetarian',
    label: 'Ăn chay (không thịt, cá)',
    description: 'Loại trừ thịt gia súc, gia cầm, cá, hải sản và món Việt có thịt/cá.',
  },
  {
    id: 'dairy_free',
    label: 'Không dùng sữa / Lactose',
    description: 'Loại trừ sữa tươi, sữa chua, phô mai và bơ động vật.',
  },
  {
    id: 'seafood_free',
    label: 'Dị ứng cá & hải sản',
    description: 'Loại trừ cá, tôm, mực, nghêu và nước mắm.',
  },
  {
    id: 'egg_free',
    label: 'Dị ứng trứng',
    description: 'Loại trừ các món trứng gà, trứng vịt, lòng trắng trứng và thịt kho trứng.',
  },
  {
    id: 'nut_free',
    label: 'Dị ứng đậu phộng & các loại hạt',
    description: 'Loại trừ lạc/đậu phộng, hạt điều, hạnh nhân, hạt chia.',
  },
];

const MEAT_AND_FISH_CATEGORIES = new Set(['meat_poultry', 'fish_seafood']);
const NUT_FOOD_IDS = new Set(['lac-rang', 'hat-dieu-rang', 'hanh-nhan-rang', 'hat-chia-kho']);
const NON_VEG_DISH_ALLOW_IDS = new Set(['rau-muong-xao-toi']);

/**
 * Shared filter used identically by both Food Recommendation Engine and Smart Meal Redistribution Engine.
 */
export function matchesDietaryAndAllergyConstraints(
  food: Food,
  preferences?: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'> | null
): boolean {
  if (!preferences) return true;

  if (preferences.excludedFoodIds?.includes(food.id)) {
    return false;
  }

  const prefs = new Set(
    (preferences.dietaryPreferences ?? []).map((p) => p.toLowerCase().trim())
  );
  if (prefs.size === 0) return true;

  if (prefs.has('vegetarian') || prefs.has('chay')) {
    if (MEAT_AND_FISH_CATEGORIES.has(food.category)) return false;
    if (food.id === 'mo-heo' || food.id === 'nuoc-mam' || food.id === 'xuc-xich-tiet-trung' || food.id === 'ca-ngu-ngam-nuoc-dong-hop') {
      return false;
    }
    if (food.category === 'vietnamese_dishes' && !NON_VEG_DISH_ALLOW_IDS.has(food.id)) {
      return false;
    }
  }

  if (prefs.has('dairy_free') || prefs.has('khong_sua')) {
    if (food.category === 'dairy') return false;
    if (food.id === 'bo-lat-dong-vat' || food.id === 'ca-phe-sua-da' || food.id === 'whey-protein-powder') {
      return false;
    }
  }

  if (prefs.has('seafood_free') || prefs.has('di_ung_hai_san')) {
    if (food.category === 'fish_seafood') return false;
    if (
      food.id === 'nuoc-mam' ||
      food.id === 'ca-kho-to' ||
      food.id === 'canh-chua-ca' ||
      food.id === 'ca-ngu-ngam-nuoc-dong-hop'
    ) {
      return false;
    }
  }

  if (prefs.has('egg_free') || prefs.has('di_ung_trung')) {
    if (food.category === 'eggs') return false;
    if (food.id === 'thit-kho-trung') return false;
  }

  if (prefs.has('nut_free') || prefs.has('di_ung_hat')) {
    if (NUT_FOOD_IDS.has(food.id)) return false;
  }

  return true;
}
