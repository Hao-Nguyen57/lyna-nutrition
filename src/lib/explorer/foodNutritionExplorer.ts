import { getCategoryLabelV2 } from '../../data/foodCategoriesV2';
import {
  getFoodMicronutrientProfile,
  resolveFoodNutrientSourceMeta,
} from '../../data/foodMicronutrientsV3';
import { getLynaProductById, isLynaProductId } from '../../data/lynaProducts';
import { MICRONUTRIENT_DEFINITIONS } from '../../data/micronutrientDefinitions';
import { searchFoods } from '../diary/search';
import {
  calculateLynaProductForServings,
  lynaProductToSearchFood,
} from '../lyna/lynaProductEngine';
import { CustomRecipe } from '../../types/diary';
import { Food, FoodPortion, FoodState } from '../../types/food';
import { LynaProduct } from '../../types/lynaProduct';
import {
  formatFoodSourceCitation,
  formatMicronutrientSourceLabel,
} from '../../utils/sourceCitation';

export type FoodSortKey =
  | 'name'
  | 'state'
  | 'energyKcal'
  | 'proteinG'
  | 'carbohydrateG'
  | 'fatG'
  | 'fiberG';

export type SortDirection = 'asc' | 'desc';

export type BasisStatusFilter =
  | 'all'
  | 'per_100g'
  | 'serving_only'
  | 'incomplete_or_unconfirmed';

export const FOOD_STATE_LABELS: Record<FoodState, string> = {
  raw: 'Sống',
  cooked: 'Chín',
  ready: 'Ăn liền',
};

export const FOOD_STATE_TEXT_COLORS: Record<FoodState, string> = {
  ready: '#135948',
  raw: '#e63e31',
  cooked: '#ffffa9',
};

export const FOOD_STATE_PILL_BG: Record<FoodState, string> = {
  ready: 'rgba(19, 89, 72, 0.10)',
  raw: 'rgba(245, 117, 104, 0.30)',
  cooked: '#ff9240',
};

export const FOOD_SORT_OPTIONS: Array<{ key: FoodSortKey; label: string }> = [
  { key: 'name', label: 'Tên thực phẩm (A–Z)' },
  { key: 'state', label: 'Trạng thái chế biến' },
  { key: 'energyKcal', label: 'Năng lượng (kcal)' },
  { key: 'proteinG', label: 'Chất đạm (g)' },
  { key: 'carbohydrateG', label: 'Carbohydrate / Bột đường (g)' },
  { key: 'fatG', label: 'Chất béo (g)' },
  { key: 'fiberG', label: 'Chất xơ (g)' },
];

export type ExplorerNutrientOriginKind = 'official' | 'supplemented' | 'estimated' | 'user_custom';

export interface ExplorerNutrientRow {
  id: string;
  label: string;
  value: number | null;
  formattedValue: string;
  unit: string;
  sourceLabel?: string;
  isEstimated?: boolean;
  dataOriginKind?: ExplorerNutrientOriginKind;
}

export interface ExplorerNutrientGroup {
  id: 'vitamins' | 'minerals' | 'other';
  title: string;
  items: ExplorerNutrientRow[];
}

export interface FoodNutritionDetail {
  food: Food;
  categoryLabel: string;
  preparationStateLabel: string;
  basisShortLabel: string;
  basisFullLabel: string;
  basisFootnote: string | null;
  energy: {
    value: number | null;
    formattedValue: string;
    unit: 'kcal';
  };
  /** Always contains 4 items: Protein, Carbohydrate/Bột đường, Chất béo, Chất xơ (missing -> "—", 0 -> "0") */
  primaryMacros: ExplorerNutrientRow[];
  /** Only groups that have >= 1 recorded nutrient value (empty groups are completely omitted) */
  optionalGroups: ExplorerNutrientGroup[];
  hasAnyDetailedNutrients: boolean;
  /** Strictly P / C / L completeness (used for meal planning & macro math) */
  hasIncompleteMacros: boolean;
  /** All missing core display fields among Energy, Protein, Carb, Fat, Fiber (0 is recorded; null/undefined/NaN is missing) */
  missingCoreNutrients: string[];
  hasMissingCoreNutrients: boolean;
  estimatedMicronutrientCount: number;
  hasEstimatedMicronutrients: boolean;
  foodSourceCitation: string;
  micronutrientSourceCitations: string[];
  hasMixedNutrientSources: boolean;
  profileNote: string | null;
  limitNote: string | null;
  verificationBadge: {
    label: string;
    tone: 'official' | 'mixed' | 'estimated' | 'warning' | 'custom';
  } | null;
  referencePortions: FoodPortion[];
  /** Populated when the selected Explorer item is an official Lyna product */
  lynaProduct?: LynaProduct | null;
}

/**
 * Strict recorded-value check:
 * - Numeric 0 IS a valid recorded value (returns true)
 * - null, undefined, empty string, NaN, Infinity are missing (returns false)
 */
export function isRecordedNumber(val: unknown): val is number {
  return typeof val === 'number' && Number.isFinite(val);
}

/**
 * Formats a nutrient number for Explorer display without collapsing small positive numbers to 0.
 * Missing values (null/undefined/NaN) strictly return "—". Recorded 0 returns "0".
 */
export function formatExplorerNumber(val: number | null | undefined): string {
  if (!isRecordedNumber(val)) return '—';
  if (val === 0) return '0';
  const abs = Math.abs(val);
  if (abs < 0.1) {
    return Number(val.toFixed(3)).toLocaleString('vi-VN', {
      maximumFractionDigits: 3,
    });
  }
  if (abs < 100) {
    return Number(val.toFixed(2)).toLocaleString('vi-VN', {
      maximumFractionDigits: 2,
    });
  }
  return Number(val.toFixed(1)).toLocaleString('vi-VN', {
    maximumFractionDigits: 1,
  });
}

export function stripDiacriticsLower(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

export function hasIncompleteMacros(food: Food): boolean {
  const n = food.nutrientsPer100g;
  return (
    !isRecordedNumber(n.proteinG) ||
    !isRecordedNumber(n.carbohydrateG) ||
    !isRecordedNumber(n.fatG)
  );
}

/**
 * Display-level core completeness check covering all 5 primary fields:
 * Energy, Protein, Carbohydrate, Lipid, and Fiber.
 * Kept strictly separate from `hasIncompleteMacros` so foods missing ONLY fiber
 * remain eligible for meal-plan macro calculations.
 * Numeric 0 is treated as recorded data; null/undefined/NaN is missing.
 */
export function getMissingCoreNutrientLabels(food: Food): string[] {
  const n = food.nutrientsPer100g;
  const missing: string[] = [];
  if (!isRecordedNumber(n.energyKcal)) missing.push('Năng lượng');
  if (!isRecordedNumber(n.proteinG)) missing.push('Chất đạm');
  if (!isRecordedNumber(n.carbohydrateG)) missing.push('Carbohydrate');
  if (!isRecordedNumber(n.fatG)) missing.push('Chất béo');
  if (!isRecordedNumber(n.fiberG)) missing.push('Chất xơ');
  return missing;
}

export function hasMissingCoreNutrients(food: Food): boolean {
  return getMissingCoreNutrientLabels(food).length > 0;
}

/**
 * Converts a user-saved CustomRecipe into a read-only Food view model for Food Nutrition Explorer
 * without mutating the standard food catalog or risking ID collisions.
 */
export function customRecipeToExplorerFood(recipe: CustomRecipe): Food {
  const customMicros: Partial<Record<import('../../types/micronutrients').MicronutrientId, number | null>> = {};
  if (recipe.perServingMicronutrients) {
    for (const [k, v] of Object.entries(recipe.perServingMicronutrients)) {
      if (isRecordedNumber(v?.amount)) {
        customMicros[k as import('../../types/micronutrients').MicronutrientId] = v.amount;
      }
    }
  }
  const perServingWeightG =
    recipe.totalCookedWeightG && recipe.servings > 0
      ? Math.round((recipe.totalCookedWeightG / recipe.servings) * 10) / 10
      : 100;

  return {
    id: `recipe_${recipe.id}`,
    name: recipe.name,
    aliases: recipe.ingredients.map((i) => i.foodName),
    category: 'vietnamese_dishes',
    preparationState: 'cooked',
    servingOnly: true,
    nutrientsPer100g: { ...recipe.perServingNutrients },
    portions: [
      {
        id: 'recipe-serving-1',
        label: `1 phần (${recipe.servings > 1 ? `1/${recipe.servings} công thức` : 'toàn bộ công thức'})`,
        quantity: 1,
        weightG: perServingWeightG,
        source: 'Công thức tự tạo',
        isEstimated: recipe.isEstimated,
      },
    ],
    source: 'Công thức tự tạo',
    dataVersion: 'user-custom',
    verificationStatus: 'recipe_calculated',
    limitNote: recipe.notes?.trim() || undefined,
    isCustom: true,
    customMicronutrientsPer100g: Object.keys(customMicros).length > 0 ? customMicros : undefined,
    customWaterGPer100g: isRecordedNumber(recipe.perServingWaterG) ? recipe.perServingWaterG : null,
  };
}

/**
 * Merges standard/custom foods with saved custom recipes into a deduplicated list
 * without mutating the original arrays.
 */
export function mergeExplorerFoods(
  foods: Food[],
  customRecipes: CustomRecipe[] = [],
  lynaProducts: readonly LynaProduct[] = []
): Food[] {
  const seen = new Set<string>();
  const merged: Food[] = [];

  for (const product of lynaProducts) {
    if (!product.visible) continue;
    const lynaFood = lynaProductToSearchFood(product);
    if (!seen.has(lynaFood.id)) {
      seen.add(lynaFood.id);
      merged.push(lynaFood);
    }
  }

  for (const recipe of customRecipes) {
    const recipeFood = customRecipeToExplorerFood(recipe);
    if (!seen.has(recipeFood.id)) {
      seen.add(recipeFood.id);
      merged.push(recipeFood);
    }
  }

  for (const food of foods) {
    if (!seen.has(food.id)) {
      seen.add(food.id);
      merged.push(food);
    }
  }

  return merged;
}

function compareNullableNumbers(
  a: number | null | undefined,
  b: number | null | undefined,
  dir: SortDirection
): number {
  const aValid = isRecordedNumber(a);
  const bValid = isRecordedNumber(b);
  if (!aValid && !bValid) return 0;
  if (!aValid) return 1;
  if (!bValid) return -1;
  return dir === 'asc' ? a - b : b - a;
}

export interface ExplorerFilterParams {
  searchQuery: string;
  selectedCategory: string;
  basisFilter: BasisStatusFilter;
  sortKey: FoodSortKey | null;
  sortDir: SortDirection;
}

export function filterAndSortExplorerFoods(
  foods: Food[],
  params: ExplorerFilterParams
): Food[] {
  const { searchQuery, selectedCategory, basisFilter, sortKey, sortDir } = params;

  const preFiltered = foods.filter((f) => {
    if (selectedCategory !== 'all' && f.category !== selectedCategory) return false;
    if (basisFilter === 'per_100g' && f.servingOnly) return false;
    if (basisFilter === 'serving_only' && !f.servingOnly) return false;
    if (
      basisFilter === 'incomplete_or_unconfirmed' &&
      !hasMissingCoreNutrients(f) &&
      f.verificationStatus !== 'needs_confirmation'
    ) {
      return false;
    }
    return true;
  });

  // Reuse shared Vietnamese token/diacritic search engine so Explorer and Diary search stay 100% synchronized
  const filtered =
    searchQuery.trim().length > 0
      ? searchFoods(preFiltered, { query: searchQuery })
      : preFiltered;

  if (!sortKey) return filtered;

  return [...filtered].sort((a, b) => {
    if (sortKey === 'name') {
      const cmp = a.name.localeCompare(b.name, 'vi');
      return sortDir === 'asc' ? cmp : -cmp;
    }
    if (sortKey === 'state') {
      const cmp = FOOD_STATE_LABELS[a.preparationState].localeCompare(
        FOOD_STATE_LABELS[b.preparationState],
        'vi'
      );
      return sortDir === 'asc' ? cmp : -cmp;
    }
    return compareNullableNumbers(
      a.nutrientsPer100g[sortKey],
      b.nutrientsPer100g[sortKey],
      sortDir
    );
  });
}

/**
 * Builds the complete structured nutrition detail for a single Food record
 * strictly honoring v0.5.3 missing-data and basis rules:
 * - Always includes Energy + 4 primary macros (Protein, Carbohydrate/Bột đường, Fat, Fiber), showing "—" when missing and "0" when recorded 0.
 * - Vitamins, Minerals, and Other components (Total Sugar, Water) ONLY show recorded numeric values (including 0).
 * - Empty optional groups are omitted completely (no empty headings).
 * - Preserves exact original calculation basis (100 g edible portion vs 1 serving VDD) without fabricating conversions.
 */
export function buildFoodNutritionDetail(food: Food): FoodNutritionDetail {
  const lynaProduct = isLynaProductId(food.id) ? getLynaProductById(food.id) ?? null : null;
  if (lynaProduct) {
    const displayServings =
      lynaProduct.id === 'lyna-ultra-colostrum' ? 1 : lynaProduct.defaultServings;
    const calc = calculateLynaProductForServings(lynaProduct, displayServings);
    const labelSource = `Nhãn chính thức ${lynaProduct.brand}`;
    const basisShortLabel =
      lynaProduct.id === 'lyna-ultra-colostrum'
        ? `1 muỗng (${lynaProduct.gramsPerServingUnit ?? 10} g)`
        : `${displayServings} ${lynaProduct.servingUnitShort}`;
    const basisFullLabel =
      lynaProduct.id === 'lyna-ultra-colostrum'
        ? `1 muỗng (${lynaProduct.gramsPerServingUnit ?? 10} g bột) — quy đổi tuyến tính từ nhãn 16 g`
        : `${displayServings} ${lynaProduct.servingUnitShort} (1 khẩu phần nhãn chính thức)`;

    const n = calc.nutrients;
    const energyValue =
      lynaProduct.perServingUnit.energyKcal !== null && isRecordedNumber(n.energyKcal)
        ? n.energyKcal
        : null;
    const missingCoreNutrients: string[] = [];
    if (energyValue === null) missingCoreNutrients.push('Năng lượng');
    if (!isRecordedNumber(n.proteinG)) missingCoreNutrients.push('Chất đạm');
    if (!isRecordedNumber(n.carbohydrateG)) missingCoreNutrients.push('Carbohydrate');
    if (!isRecordedNumber(n.fatG)) missingCoreNutrients.push('Chất béo');
    if (!isRecordedNumber(n.fiberG)) missingCoreNutrients.push('Chất xơ');

    const primaryMacros: ExplorerNutrientRow[] = [
      {
        id: 'proteinG',
        label: 'Chất đạm (Protein)',
        value: isRecordedNumber(n.proteinG) ? n.proteinG : null,
        formattedValue: formatExplorerNumber(n.proteinG),
        unit: 'g',
        sourceLabel: isRecordedNumber(n.proteinG) ? labelSource : undefined,
        dataOriginKind: isRecordedNumber(n.proteinG) ? 'official' : undefined,
      },
      {
        id: 'carbohydrateG',
        label: 'Carbohydrate / Bột đường',
        value: isRecordedNumber(n.carbohydrateG) ? n.carbohydrateG : null,
        formattedValue: formatExplorerNumber(n.carbohydrateG),
        unit: 'g',
        sourceLabel: isRecordedNumber(n.carbohydrateG) ? labelSource : undefined,
        dataOriginKind: isRecordedNumber(n.carbohydrateG) ? 'official' : undefined,
      },
      {
        id: 'fatG',
        label: 'Chất béo (Lipid)',
        value: isRecordedNumber(n.fatG) ? n.fatG : null,
        formattedValue: formatExplorerNumber(n.fatG),
        unit: 'g',
        sourceLabel: isRecordedNumber(n.fatG) ? labelSource : undefined,
        dataOriginKind: isRecordedNumber(n.fatG) ? 'official' : undefined,
      },
      {
        id: 'fiberG',
        label: 'Chất xơ',
        value: isRecordedNumber(n.fiberG) ? n.fiberG : null,
        formattedValue: formatExplorerNumber(n.fiberG),
        unit: 'g',
        sourceLabel: isRecordedNumber(n.fiberG) ? labelSource : undefined,
        dataOriginKind: isRecordedNumber(n.fiberG) ? 'official' : undefined,
      },
    ];

    const vitamins: ExplorerNutrientRow[] = [];
    const minerals: ExplorerNutrientRow[] = [];
    const otherItems: ExplorerNutrientRow[] = [];

    for (const def of MICRONUTRIENT_DEFINITIONS) {
      const val = calc.micronutrientsSnapshot[def.id]?.amount;
      if (!isRecordedNumber(val)) continue;
      const row: ExplorerNutrientRow = {
        id: def.id,
        label: def.labelVi,
        value: val,
        formattedValue: formatExplorerNumber(val),
        unit: def.unit,
        sourceLabel: labelSource,
        isEstimated: false,
        dataOriginKind: 'official',
      };
      if (def.group === 'vitamin') vitamins.push(row);
      else minerals.push(row);
    }

    if (isRecordedNumber(calc.fattyAcids.totalOmega3Mg)) {
      otherItems.push({
        id: 'omega3Mg',
        label: 'Omega-3 tổng',
        value: calc.fattyAcids.totalOmega3Mg,
        formattedValue: formatExplorerNumber(calc.fattyAcids.totalOmega3Mg),
        unit: 'mg',
        sourceLabel: labelSource,
        dataOriginKind: 'official',
      });
    }
    if (isRecordedNumber(calc.fattyAcids.dhaPlusEpaMg)) {
      otherItems.push({
        id: 'dhaPlusEpaMg',
        label: 'DHA + EPA',
        value: calc.fattyAcids.dhaPlusEpaMg,
        formattedValue: formatExplorerNumber(calc.fattyAcids.dhaPlusEpaMg),
        unit: 'mg',
        sourceLabel: labelSource,
        dataOriginKind: 'official',
      });
    }
    if (isRecordedNumber(calc.fattyAcids.epaMg)) {
      otherItems.push({
        id: 'epaMg',
        label: 'EPA',
        value: calc.fattyAcids.epaMg,
        formattedValue: formatExplorerNumber(calc.fattyAcids.epaMg),
        unit: 'mg',
        sourceLabel: labelSource,
        dataOriginKind: 'official',
      });
    }
    if (isRecordedNumber(calc.fattyAcids.dhaMg)) {
      otherItems.push({
        id: 'dhaMg',
        label: 'DHA',
        value: calc.fattyAcids.dhaMg,
        formattedValue: formatExplorerNumber(calc.fattyAcids.dhaMg),
        unit: 'mg',
        sourceLabel: labelSource,
        dataOriginKind: 'official',
      });
    }
    for (const bio of calc.bioactiveHighlights) {
      if (!isRecordedNumber(bio.amount)) continue;
      otherItems.push({
        id: `bio_${bio.name.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`,
        label: bio.name,
        value: bio.amount,
        formattedValue: formatExplorerNumber(bio.amount),
        unit: bio.unit,
        sourceLabel: labelSource,
        dataOriginKind: 'official',
      });
    }
    if (isRecordedNumber(n.totalSugarG)) {
      otherItems.push({
        id: 'totalSugarG',
        label: 'Đường tổng số',
        value: n.totalSugarG,
        formattedValue: formatExplorerNumber(n.totalSugarG),
        unit: 'g',
        sourceLabel: labelSource,
        dataOriginKind: 'official',
      });
    }

    const optionalGroups: ExplorerNutrientGroup[] = [];
    if (vitamins.length > 0) optionalGroups.push({ id: 'vitamins', title: 'Vitamin', items: vitamins });
    if (minerals.length > 0) optionalGroups.push({ id: 'minerals', title: 'Khoáng chất', items: minerals });
    if (otherItems.length > 0) {
      optionalGroups.push({
        id: 'other',
        title:
          lynaProduct.productRole === 'omega3_supplement'
            ? 'Axit béo thiết yếu & Hoạt chất'
            : 'Thành phần khác & Hoạt chất',
        items: otherItems,
      });
    }

    return {
      food,
      categoryLabel: 'Sản phẩm Lyna',
      preparationStateLabel: FOOD_STATE_LABELS[food.preparationState],
      basisShortLabel,
      basisFullLabel,
      basisFootnote: lynaProduct.servingBasisLabel,
      energy: {
        value: energyValue,
        formattedValue: formatExplorerNumber(energyValue),
        unit: 'kcal',
      },
      primaryMacros,
      optionalGroups,
      hasAnyDetailedNutrients: optionalGroups.length > 0,
      hasIncompleteMacros: hasIncompleteMacros(food),
      missingCoreNutrients,
      hasMissingCoreNutrients: missingCoreNutrients.length > 0,
      estimatedMicronutrientCount: 0,
      hasEstimatedMicronutrients: false,
      foodSourceCitation: labelSource,
      micronutrientSourceCitations: [labelSource],
      hasMixedNutrientSources: false,
      profileNote: lynaProduct.verificationSummary,
      limitNote: lynaProduct.dailyRecommendedText,
      verificationBadge: {
        label: 'Sản phẩm Lyna chính thức',
        tone: 'official',
      },
      referencePortions: [],
      lynaProduct,
    };
  }

  const n = food.nutrientsPer100g;
  const isCustomFood = Boolean(food.isCustom || food.verificationStatus === 'user_custom');
  const isCustomRecipe = isCustomFood && food.verificationStatus === 'recipe_calculated';
  const microProfile = isCustomFood ? undefined : getFoodMicronutrientProfile(food.id);
  const foodSourceCitation = formatFoodSourceCitation(food);
  const missingCoreNutrients = getMissingCoreNutrientLabels(food);

  const energyValue = isRecordedNumber(n.energyKcal) ? n.energyKcal : null;
  const primaryOriginKind: ExplorerNutrientOriginKind = isCustomFood
    ? 'user_custom'
    : food.verificationStatus === 'estimated' || food.verificationStatus === 'recipe_calculated'
    ? 'estimated'
    : 'official';

  const primaryMacros: ExplorerNutrientRow[] = [
    {
      id: 'proteinG',
      label: 'Chất đạm (Protein)',
      value: isRecordedNumber(n.proteinG) ? n.proteinG : null,
      formattedValue: formatExplorerNumber(n.proteinG),
      unit: 'g',
      sourceLabel: isRecordedNumber(n.proteinG) ? foodSourceCitation : undefined,
      dataOriginKind: isRecordedNumber(n.proteinG) ? primaryOriginKind : undefined,
    },
    {
      id: 'carbohydrateG',
      label: 'Carbohydrate / Bột đường',
      value: isRecordedNumber(n.carbohydrateG) ? n.carbohydrateG : null,
      formattedValue: formatExplorerNumber(n.carbohydrateG),
      unit: 'g',
      sourceLabel: isRecordedNumber(n.carbohydrateG) ? foodSourceCitation : undefined,
      dataOriginKind: isRecordedNumber(n.carbohydrateG) ? primaryOriginKind : undefined,
    },
    {
      id: 'fatG',
      label: 'Chất béo (Lipid)',
      value: isRecordedNumber(n.fatG) ? n.fatG : null,
      formattedValue: formatExplorerNumber(n.fatG),
      unit: 'g',
      sourceLabel: isRecordedNumber(n.fatG) ? foodSourceCitation : undefined,
      dataOriginKind: isRecordedNumber(n.fatG) ? primaryOriginKind : undefined,
    },
    {
      id: 'fiberG',
      label: 'Chất xơ',
      value: isRecordedNumber(n.fiberG) ? n.fiberG : null,
      formattedValue: formatExplorerNumber(n.fiberG),
      unit: 'g',
      sourceLabel: isRecordedNumber(n.fiberG) ? foodSourceCitation : undefined,
      dataOriginKind: isRecordedNumber(n.fiberG) ? primaryOriginKind : undefined,
    },
  ];

  const vitamins: ExplorerNutrientRow[] = [];
  const minerals: ExplorerNutrientRow[] = [];
  const microSourceSet = new Set<string>();
  let estimatedMicronutrientCount = 0;
  let hasSupplementedSource = false;

  for (const def of MICRONUTRIENT_DEFINITIONS) {
    let rawVal: unknown = undefined;
    let sourceLabel: string | undefined;
    let isEstimated = false;
    let dataOriginKind: ExplorerNutrientOriginKind = 'official';

    if (isCustomFood && food.customMicronutrientsPer100g) {
      rawVal = food.customMicronutrientsPer100g[def.id];
      if (isRecordedNumber(rawVal)) {
        sourceLabel = isCustomRecipe ? 'Công thức tự tạo' : 'Tự nhập';
        dataOriginKind = 'user_custom';
      }
    } else if (microProfile && isRecordedNumber(microProfile.nutrients[def.id])) {
      rawVal = microProfile.nutrients[def.id];
      const meta = resolveFoodNutrientSourceMeta(microProfile, def.id);
      sourceLabel = formatMicronutrientSourceLabel(meta.sourceId);
      isEstimated = meta.status === 'estimated';
      if (isEstimated) {
        dataOriginKind = 'estimated';
      } else if (sourceLabel !== foodSourceCitation) {
        dataOriginKind = 'supplemented';
        hasSupplementedSource = true;
      } else {
        dataOriginKind = 'official';
      }
    }

    // Fallback for Sodium recorded directly on food.nutrientsPer100g (e.g. VPF serving dishes)
    if (!isRecordedNumber(rawVal) && def.id === 'sodium' && isRecordedNumber(n.sodiumMg)) {
      rawVal = n.sodiumMg;
      sourceLabel = foodSourceCitation;
      isEstimated = !isCustomFood && food.verificationStatus === 'estimated';
      dataOriginKind = isCustomFood
        ? 'user_custom'
        : isEstimated
        ? 'estimated'
        : 'official';
    }

    if (!isRecordedNumber(rawVal)) continue;

    if (isEstimated) {
      estimatedMicronutrientCount += 1;
    }

    if (sourceLabel) {
      microSourceSet.add(sourceLabel);
    }

    const row: ExplorerNutrientRow = {
      id: def.id,
      label: def.labelVi,
      value: rawVal,
      formattedValue: formatExplorerNumber(rawVal),
      unit: def.unit,
      sourceLabel,
      isEstimated,
      dataOriginKind,
    };

    if (def.group === 'vitamin') {
      vitamins.push(row);
    } else {
      minerals.push(row);
    }
  }

  // Other recorded components (explicitly separated from Carbohydrate/Bột đường!)
  const otherItems: ExplorerNutrientRow[] = [];

  if (isRecordedNumber(n.totalSugarG)) {
    otherItems.push({
      id: 'totalSugarG',
      label: 'Đường tổng số',
      value: n.totalSugarG,
      formattedValue: formatExplorerNumber(n.totalSugarG),
      unit: 'g',
      sourceLabel: foodSourceCitation,
      isEstimated: !isCustomFood && food.verificationStatus === 'estimated',
      dataOriginKind: primaryOriginKind,
    });
  }

  const waterVal = isCustomFood
    ? food.customWaterGPer100g
    : microProfile?.waterG ?? food.customWaterGPer100g;
  if (isRecordedNumber(waterVal)) {
    const waterSource = isCustomFood
      ? isCustomRecipe
        ? 'Công thức tự tạo'
        : 'Tự nhập'
      : microProfile
      ? formatMicronutrientSourceLabel(microProfile.sourceId)
      : foodSourceCitation;
    const waterIsEstimated =
      !isCustomFood && Boolean(microProfile && microProfile.status === 'estimated');
    otherItems.push({
      id: 'waterG',
      label: 'Nước (Độ ẩm)',
      value: waterVal,
      formattedValue: formatExplorerNumber(waterVal),
      unit: 'g',
      sourceLabel: waterSource,
      isEstimated: waterIsEstimated,
      dataOriginKind: isCustomFood
        ? 'user_custom'
        : waterIsEstimated
        ? 'estimated'
        : waterSource !== foodSourceCitation
        ? 'supplemented'
        : 'official',
    });
    if (waterSource) microSourceSet.add(waterSource);
  }

  const optionalGroups: ExplorerNutrientGroup[] = [];
  if (vitamins.length > 0) {
    optionalGroups.push({ id: 'vitamins', title: 'Vitamin', items: vitamins });
  }
  if (minerals.length > 0) {
    optionalGroups.push({ id: 'minerals', title: 'Khoáng chất', items: minerals });
  }
  if (otherItems.length > 0) {
    optionalGroups.push({ id: 'other', title: 'Thành phần khác', items: otherItems });
  }

  const basisShortLabel = isCustomRecipe ? '1 phần' : food.servingOnly ? '1 suất' : '100 g';
  const basisFullLabel = isCustomRecipe
    ? '1 phần công thức'
    : food.servingOnly
    ? '1 suất'
    : '100 g phần ăn được';
  const basisFootnote = isCustomRecipe
    ? 'Tính từ công thức cá nhân do người dùng tự lưu (không gắn nguồn VDD/USDA).'
    : food.servingOnly
    ? 'Món ăn được công bố theo 1 suất chuẩn (Viện Dinh dưỡng Quốc gia VN), không tự quy đổi sang 100 g.'
    : null;

  const hasEstimatedMicronutrients = estimatedMicronutrientCount > 0;

  let verificationBadge: FoodNutritionDetail['verificationBadge'] = null;
  if (isCustomRecipe) {
    verificationBadge = { label: 'Công thức tự tạo', tone: 'custom' };
  } else if (isCustomFood) {
    verificationBadge = { label: 'Tự nhập', tone: 'custom' };
  } else if (food.verificationStatus === 'needs_confirmation') {
    verificationBadge = { label: 'Cần xác nhận', tone: 'warning' };
  } else if (food.verificationStatus === 'official' && hasEstimatedMicronutrients) {
    verificationBadge = {
      label: 'Đa lượng chính thức · Có vi chất ước tính',
      tone: 'mixed',
    };
  } else if (food.verificationStatus === 'official' && hasSupplementedSource) {
    verificationBadge = {
      label: 'Dữ liệu chính thức (có bổ sung nguồn)',
      tone: 'official',
    };
  } else if (food.verificationStatus === 'official') {
    verificationBadge = { label: 'Dữ liệu chính thức', tone: 'official' };
  } else if (food.verificationStatus === 'estimated') {
    verificationBadge = { label: 'Ước tính / Theo suất', tone: 'estimated' };
  } else if (food.verificationStatus === 'recipe_calculated') {
    verificationBadge = { label: 'Tính từ công thức', tone: 'estimated' };
  }

  const referencePortions =
    food.servingOnly && !isCustomRecipe
      ? []
      : (food.portions ?? []).filter((p) => isRecordedNumber(p.weightG) && p.weightG > 0);

  const micronutrientSourceCitations = Array.from(microSourceSet);

  return {
    food,
    categoryLabel: getCategoryLabelV2(food.category),
    preparationStateLabel: FOOD_STATE_LABELS[food.preparationState],
    basisShortLabel,
    basisFullLabel,
    basisFootnote,
    energy: {
      value: energyValue,
      formattedValue: formatExplorerNumber(energyValue),
      unit: 'kcal',
    },
    primaryMacros,
    optionalGroups,
    hasAnyDetailedNutrients: optionalGroups.length > 0,
    hasIncompleteMacros: hasIncompleteMacros(food),
    missingCoreNutrients,
    hasMissingCoreNutrients: missingCoreNutrients.length > 0,
    estimatedMicronutrientCount,
    hasEstimatedMicronutrients,
    foodSourceCitation,
    micronutrientSourceCitations,
    hasMixedNutrientSources:
      micronutrientSourceCitations.length > 1 ||
      micronutrientSourceCitations.some((src) => src !== foodSourceCitation),
    profileNote: microProfile?.note ?? null,
    limitNote: food.limitNote ?? null,
    verificationBadge,
    referencePortions,
  };
}
