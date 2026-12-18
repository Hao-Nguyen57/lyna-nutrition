import { resolveCanonicalFoodId } from '../../data/foodAliases';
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

function hasAccentedTerm(textLower: string, terms: string[]): boolean {
  for (const term of terms) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = new RegExp(`(?:^|[\\s,(\\-/])${escaped}(?=$|[\\s,)\\-./:;])`, 'i');
    if (re.test(textLower)) return true;
  }
  return false;
}

const NUT_TERMS = [
  'lạc', 'đậu phộng', 'đậu phụng', 'bột lạc', 'bơ lạc', 'bơ đậu phộng', 'dầu lạc',
  'hạt điều', 'hạnh nhân', 'óc chó', 'hạt dẻ', 'hạt chia',
  'vừng', 'mè', 'hồ đào', 'macca', 'hạt bí', 'hạt hướng dương', 'hạt thông',
  'peanut', 'almond', 'cashew', 'walnut', 'chestnut', 'sesame', 'hazelnut', 'pecan', 'pistachio',
  'dau phong', 'hat dieu', 'hanh nhan', 'oc cho',
];

const DAIRY_TERMS = [
  'sữa bò', 'sữa tươi', 'sữa chua', 'sữa đặc', 'sữa bột', 'sữa công thức', 'sữa tiệt trùng',
  'sữa hộp', 'sữa dê', 'sữa mẹ', 'sữa tách béo', 'sữa nguyên kem', 'váng sữa', 'yaourt',
  'phô mai', 'pho mai', 'phomai', 'phó mát', 'phô mát', 'bơ lạt', 'bơ mặn', 'bơ sữa', 'bơ động vật',
  'kem sữa', 'kem que', 'kem tươi', 'kem ngô', 'kem đậu', 'bánh kem', 'nhân kem', 'kẹo bơ',
  'caramen', 'cà phê sữa', 'trà sữa', 'whey', 'kẹo sữa', 'bánh sữa',
  'milk', 'yogurt', 'yoghurt', 'cheese', 'butter', 'cream', 'dairy',
  'sua bo', 'sua tuoi', 'sua chua', 'sua dac', 'sua bot', 'tra sua',
];

const SEAFOOD_TERMS = [
  'cá', 'tôm', 'cua', 'ghẹ', 'mực', 'ốc', 'sò', 'nghêu', 'ngao', 'hàu', 'trai', 'hến',
  'lươn', 'nước mắm', 'mắm tôm', 'mắm tép', 'mắm ruốc', 'ruốc cá', 'ruốc tôm',
  'chả cá', 'bún riêu', 'bún ốc', 'bún cua', 'miến lươn', 'cháo trai', 'bánh tôm',
  'phồng tôm', 'bánh phồng tôm', 'fish', 'shrimp', 'prawn', 'crab', 'squid', 'clam',
  'oyster', 'snail', 'mussel', 'seafood', 'anchovy', 'salmon', 'tuna', 'mackerel', 'sardine',
];

const EGG_TERMS = [
  'trứng', 'lòng đỏ', 'lòng trắng', 'ốp la', 'chả trứng', 'bánh trứng', 'caramen',
  'mayonnaise', 'bánh bông lan', 'egg', 'trung ga', 'trung vit', 'trung cut',
];

const MEAT_TERMS = [
  'thịt', 'bò', 'lợn', 'heo', 'gà', 'vịt', 'ngan', 'ngỗng', 'bồ câu', 'dê', 'cừu', 'trâu',
  'bầu dục', 'tim', 'gan', 'cật', 'lòng', 'ruột', 'dạ dày', 'phổi', 'tai lợn', 'lưỡi',
  'óc', 'xương', 'giò', 'chả', 'nem', 'xúc xích', 'lạp xưởng', 'patê', 'pate',
  'mỡ', 'tóp mỡ', 'ruốc', 'chà bông', 'sườn', 'xíu mại', 'chân giò', 'tiết', 'nầm',
  'phở bò', 'phở gà', 'bun bo', 'bún bò', 'bún chả', 'bún dọc mùng', 'bún nem',
  'miến ngan', 'mỳ vằn thắn', 'cháo lòng', 'cháo sườn', 'bánh cuốn nhân thịt',
  'bánh cuốn nóng nhân thịt', 'bánh mì thịt', 'bánh mỳ patê', 'bánh bao chiên có nhân',
  'bánh chưng', 'bánh giò', 'thịt xiên nướng', 'gà tần', 'beef', 'pork', 'chicken',
  'duck', 'meat', 'ham', 'bacon', 'sausage', 'pigeon', 'goose', 'buffalo', 'lamb',
];

const PLANT_DISH_TERMS = [
  'chay', 'rau', 'đậu', 'đỗ', 'ngô', 'gấc', 'xôi đỗ', 'xôi lạc', 'xôi gấc', 'xôi ngô',
  'xôi xéo', 'chè', 'bánh đúc', 'bánh chuối', 'bánh cốm', 'bánh khoai', 'bánh mè',
  'bánh trôi', 'bánh dày', 'bánh phu thê', 'bánh rán bọc đường', 'bánh nếp', 'bánh gio',
  'bánh tẻ', 'muối vừng', 'khoai', 'sắn', 'măng', 'nấm', 'miến chay',
];

/**
 * Infers dietary/allergen tags from category and Vietnamese/English food name so
 * expanded VDD items are strictly filtered alongside curated v0.2 foods.
 */
export function inferFoodAllergenTags(
  food: Pick<Food, 'id' | 'name' | 'englishName' | 'category'>
): string[] {
  const tags = new Set<string>();
  const textLower = `${food.name} ${food.englishName ?? ''}`.toLowerCase();
  const isPlantMilkOrFruit =
    hasAccentedTerm(textLower, [
      'sữa đậu nành', 'sua dau nanh', 'đậu nành', 'nước cốt dừa', 'quả bơ',
      'bơ thực vật', 'soymilk', 'soy milk', 'avocado', 'coconut',
    ]);

  if (food.category === 'dairy' && !isPlantMilkOrFruit) tags.add('dairy');
  if (!isPlantMilkOrFruit && hasAccentedTerm(textLower, DAIRY_TERMS)) {
    // Allow soy-based milk/tofu even if "soy milk" contains "milk"
    if (!/\b(soy|coconut|almond|oat)\s+milk\b/i.test(textLower)) {
      tags.add('dairy');
    }
  }

  if (food.category === 'fish_seafood' || hasAccentedTerm(textLower, SEAFOOD_TERMS)) {
    tags.add('seafood');
  }

  if (food.category === 'eggs' || hasAccentedTerm(textLower, EGG_TERMS)) {
    tags.add('egg');
  }

  if (NUT_FOOD_IDS.has(food.id) || hasAccentedTerm(textLower, NUT_TERMS)) {
    tags.add('nut');
  }

  if (food.category === 'meat_poultry' || hasAccentedTerm(textLower, MEAT_TERMS)) {
    // Avoid tagging vegetarian tofu/plant dishes that mention "thịt giả" etc., though "thịt chay" isn't in VDD
    if (!(textLower.includes('đậu phụ') && !hasAccentedTerm(textLower, ['thịt', 'bò', 'lợn', 'heo', 'gà', 'tôm']))) {
      tags.add('meat');
    }
  }

  return Array.from(tags);
}

/**
 * Shared filter used identically by both Food Recommendation Engine, FoodSearchDialog, and Smart Meal Redistribution Engine.
 */
export function matchesDietaryAndAllergyConstraints(
  food: Pick<Food, 'id' | 'name' | 'englishName' | 'category'>,
  preferences?: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'> | null
): boolean {
  if (!preferences) return true;

  const canonicalFoodId = resolveCanonicalFoodId(food.id);
  if (preferences.excludedFoodIds?.some((id) => resolveCanonicalFoodId(id) === canonicalFoodId)) {
    return false;
  }

  const prefs = new Set(
    (preferences.dietaryPreferences ?? []).map((p) => p.toLowerCase().trim())
  );
  if (prefs.size === 0) return true;

  const inferredTags = inferFoodAllergenTags(food);

  if (prefs.has('vegetarian') || prefs.has('chay')) {
    if (MEAT_AND_FISH_CATEGORIES.has(food.category)) return false;
    if (inferredTags.includes('meat') || inferredTags.includes('seafood')) return false;
    if (food.id === 'mo-heo' || food.id === 'nuoc-mam' || food.id === 'xuc-xich-tiet-trung' || food.id === 'ca-ngu-ngam-nuoc-dong-hop') {
      return false;
    }
    if (food.category === 'vietnamese_dishes' && !NON_VEG_DISH_ALLOW_IDS.has(food.id)) {
      const nameLower = `${food.name} ${food.englishName ?? ''}`.toLowerCase();
      if (!hasAccentedTerm(nameLower, PLANT_DISH_TERMS)) {
        return false;
      }
    }
  }

  if (prefs.has('dairy_free') || prefs.has('khong_sua')) {
    if (inferredTags.includes('dairy')) return false;
    if (food.id === 'bo-lat-dong-vat' || food.id === 'ca-phe-sua-da' || food.id === 'whey-protein-powder') {
      return false;
    }
  }

  if (prefs.has('seafood_free') || prefs.has('di_ung_hai_san')) {
    if (inferredTags.includes('seafood')) return false;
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
    if (inferredTags.includes('egg')) return false;
    if (food.id === 'thit-kho-trung') return false;
  }

  if (prefs.has('nut_free') || prefs.has('di_ung_hat')) {
    if (inferredTags.includes('nut') || NUT_FOOD_IDS.has(food.id)) return false;
  }

  return true;
}

/**
 * Returns Vietnamese labels of active allergy/dietary constraints violated by a food or manual food name.
 */
export function getConflictingDietaryLabels(
  food: Pick<Food, 'id' | 'name' | 'englishName' | 'category'>,
  preferences?: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'> | null
): string[] {
  if (!preferences) return [];
  const conflicts: string[] = [];
  const canonicalFoodId = resolveCanonicalFoodId(food.id);
  if (preferences.excludedFoodIds?.some((id) => resolveCanonicalFoodId(id) === canonicalFoodId)) {
    conflicts.push('Thực phẩm đã loại trừ');
  }
  const activePrefs = (preferences.dietaryPreferences ?? []).map((p) => p.toLowerCase().trim());
  if (activePrefs.length === 0) return conflicts;

  const tags = inferFoodAllergenTags(food);
  const labelOf = (id: DietaryPreferenceId) =>
    DIETARY_PREFERENCE_OPTIONS.find((o) => o.id === id)?.label ?? id;

  if (
    (activePrefs.includes('vegetarian') || activePrefs.includes('chay')) &&
    (tags.includes('meat') || tags.includes('seafood'))
  ) {
    conflicts.push(labelOf('vegetarian'));
  }
  if ((activePrefs.includes('dairy_free') || activePrefs.includes('khong_sua')) && tags.includes('dairy')) {
    conflicts.push(labelOf('dairy_free'));
  }
  if ((activePrefs.includes('seafood_free') || activePrefs.includes('di_ung_hai_san')) && tags.includes('seafood')) {
    conflicts.push(labelOf('seafood_free'));
  }
  if ((activePrefs.includes('egg_free') || activePrefs.includes('di_ung_trung')) && tags.includes('egg')) {
    conflicts.push(labelOf('egg_free'));
  }
  if ((activePrefs.includes('nut_free') || activePrefs.includes('di_ung_hat')) && tags.includes('nut')) {
    conflicts.push(labelOf('nut_free'));
  }
  return conflicts;
}

export interface EssentialFattyAcidFoodSource {
  id: string;
  label: string;
  linkedFoodId?: string;
  category: 'fish_seafood' | 'nuts_seeds' | 'plant_oil' | 'plant_other';
  isSeafood?: boolean;
  isAnimalProduct?: boolean;
  isNutOrSeed?: boolean;
  isDairy?: boolean;
  isEgg?: boolean;
}

/**
 * Applies the exact same dietary/allergy exclusion rules as `matchesDietaryAndAllergyConstraints`
 * to individual food sources shown on Essential Fatty Acid (DHA+EPA, Omega-3, Omega-6) cards.
 */
export function matchesEssentialFattyAcidFoodSource(
  source: EssentialFattyAcidFoodSource,
  preferences?: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'> | null
): boolean {
  if (!preferences) return true;

  if (
    source.linkedFoodId &&
    preferences.excludedFoodIds?.some(
      (id) => resolveCanonicalFoodId(id) === resolveCanonicalFoodId(source.linkedFoodId!)
    )
  ) {
    return false;
  }

  const prefs = new Set(
    (preferences.dietaryPreferences ?? []).map((p) => p.toLowerCase().trim())
  );
  if (prefs.size === 0) return true;

  if ((prefs.has('vegetarian') || prefs.has('chay')) && (source.isAnimalProduct || source.isSeafood)) {
    return false;
  }

  if ((prefs.has('dairy_free') || prefs.has('khong_sua')) && source.isDairy) {
    return false;
  }

  if ((prefs.has('seafood_free') || prefs.has('di_ung_hai_san')) && (source.isSeafood || source.category === 'fish_seafood')) {
    return false;
  }

  if ((prefs.has('egg_free') || prefs.has('di_ung_trung')) && source.isEgg) {
    return false;
  }

  if ((prefs.has('nut_free') || prefs.has('di_ung_hat')) && (source.isNutOrSeed || source.category === 'nuts_seeds')) {
    return false;
  }

  return true;
}

export function filterEssentialFattyAcidFoodSources(
  sources: EssentialFattyAcidFoodSource[],
  preferences?: Pick<UserFoodPreferences, 'excludedFoodIds' | 'dietaryPreferences'> | null
): {
  allowed: EssentialFattyAcidFoodSource[];
  excluded: EssentialFattyAcidFoodSource[];
} {
  const allowed: EssentialFattyAcidFoodSource[] = [];
  const excluded: EssentialFattyAcidFoodSource[] = [];
  for (const s of sources) {
    if (matchesEssentialFattyAcidFoodSource(s, preferences)) {
      allowed.push(s);
    } else {
      excluded.push(s);
    }
  }
  return { allowed, excluded };
}
