import { DEFAULT_FOOD_IDS_BY_GROUP, getFoodById } from '../../data/foods';
import { DailyPortionPlan, FoodItem, FoodPortionItem } from '../../types/food';
import { MacroTargets } from '../../types/nutrition';

function roundToStep(val: number, step: number): number {
  return Math.max(0, Math.round(val / step) * step);
}

export function formatHouseholdUnit(food: FoodItem, grams: number): string | null {
  if (!food.unitName || !food.unitGrams || food.unitGrams <= 0) {
    return null;
  }
  const count = grams / food.unitGrams;
  const rounded = Math.round(count * 10) / 10;
  if (rounded <= 0) return null;
  return `~${rounded} ${food.unitName}`;
}

function buildPortionItem(food: FoodItem, grams: number): FoodPortionItem {
  const factor = grams / 100;
  return {
    food,
    grams,
    householdUnitText: formatHouseholdUnit(food, grams),
    kcal: Math.round(food.kcalPer100g * factor),
    proteinGrams: Math.round(food.proteinPer100g * factor * 10) / 10,
    carbGrams: Math.round(food.carbPer100g * factor * 10) / 10,
    lipidGrams: Math.round(food.lipidPer100g * factor * 10) / 10,
    fiberGrams:
      food.fiberPer100g !== null
        ? Math.round(food.fiberPer100g * factor * 10) / 10
        : null,
  };
}

function resolveGroupFoods(
  group: string,
  selectedFoodIdsByGroup?: Record<string, string[]>
): FoodItem[] {
  const ids = selectedFoodIdsByGroup?.[group] ?? DEFAULT_FOOD_IDS_BY_GROUP[group] ?? [];
  const resolved = ids.map((id) => getFoodById(id)).filter((f): f is FoodItem => Boolean(f));
  if (resolved.length > 0) return resolved;
  const fallbackIds = DEFAULT_FOOD_IDS_BY_GROUP[group] ?? [];
  return fallbackIds.map((id) => getFoodById(id)).filter((f): f is FoodItem => Boolean(f));
}

/**
 * Quy đổi nhu cầu dinh dưỡng hằng ngày thành khối lượng thực phẩm thực tế theo 8 nhóm.
 * Tự động cân chỉnh nhóm tinh bột, thịt/cá/trứng và dầu/chất béo để khớp mục tiêu Macro.
 */
export function calculateDailyPortions(params: {
  macros: MacroTargets;
  targetKcal: number;
  waterRecommendedMl: number;
  selectedFoodIdsByGroup?: Record<string, string[]>;
}): DailyPortionPlan {
  const { macros, targetKcal, waterRecommendedMl, selectedFoodIdsByGroup } = params;

  const vegetables = resolveGroupFoods('vegetables', selectedFoodIdsByGroup);
  const fruits = resolveGroupFoods('fruits', selectedFoodIdsByGroup);
  const dairy = resolveGroupFoods('dairy', selectedFoodIdsByGroup);
  const legumes = resolveGroupFoods('legumes_nuts', selectedFoodIdsByGroup);
  const grains = resolveGroupFoods('grains', selectedFoodIdsByGroup);
  const meats = resolveGroupFoods('protein_meat', selectedFoodIdsByGroup);
  const fats = resolveGroupFoods('fats_oils', selectedFoodIdsByGroup);
  const beverages = resolveGroupFoods('beverages', selectedFoodIdsByGroup);

  const items: FoodPortionItem[] = [];

  // 1. Nhóm nền cố định hợp lý: Rau xanh (~300g), Trái cây (~200g), Sữa (~150g), Đậu/hạt (~80g)
  const vegPerFood = vegetables.length > 0 ? roundToStep(300 / vegetables.length, 10) : 0;
  vegetables.forEach((f) => items.push(buildPortionItem(f, Math.max(50, vegPerFood))));

  const fruitPerFood = fruits.length > 0 ? roundToStep(200 / fruits.length, 10) : 0;
  fruits.forEach((f) => items.push(buildPortionItem(f, Math.max(50, fruitPerFood))));

  const dairyPerFood = dairy.length > 0 ? roundToStep(150 / dairy.length, 10) : 0;
  dairy.forEach((f) => items.push(buildPortionItem(f, Math.max(20, dairyPerFood))));

  legumes.forEach((f) => {
    const baseGrams = f.kcalPer100g > 300 ? 25 : 100; // hạt khô ít gram hơn đậu phụ
    items.push(buildPortionItem(f, baseGrams));
  });

  // Tính lượng P/C/L đã có từ nhóm nền
  let usedProtein = items.reduce((s, it) => s + it.proteinGrams, 0);
  let usedCarb = items.reduce((s, it) => s + it.carbGrams, 0);
  let usedLipid = items.reduce((s, it) => s + it.lipidGrams, 0);

  // 2. Nhóm Tinh bột (Grains) cung cấp phần Carbohydrate còn lại
  const remainingCarb = Math.max(40, macros.carbGrams - usedCarb);
  if (grains.length > 0) {
    const carbSharePerFood = remainingCarb / grains.length;
    grains.forEach((f) => {
      const carbDensity = Math.max(10, f.carbPer100g);
      const grams = roundToStep((carbSharePerFood / carbDensity) * 100, 10);
      const portion = buildPortionItem(f, Math.max(30, grams));
      items.push(portion);
      usedProtein += portion.proteinGrams;
      usedCarb += portion.carbGrams;
      usedLipid += portion.lipidGrams;
    });
  }

  // 3. Nhóm Thịt, cá, trứng cung cấp phần Protein còn lại
  const remainingProtein = Math.max(20, macros.proteinGrams - usedProtein);
  if (meats.length > 0) {
    const proteinSharePerFood = remainingProtein / meats.length;
    meats.forEach((f) => {
      const proteinDensity = Math.max(10, f.proteinPer100g);
      const grams = roundToStep((proteinSharePerFood / proteinDensity) * 100, 10);
      const portion = buildPortionItem(f, Math.max(40, grams));
      items.push(portion);
      usedProtein += portion.proteinGrams;
      usedCarb += portion.carbGrams;
      usedLipid += portion.lipidGrams;
    });
  }

  // 4. Nhóm Dầu và chất béo cung cấp phần Lipid còn lại
  const remainingLipid = Math.max(5, macros.lipidGrams - usedLipid);
  if (fats.length > 0) {
    const lipidSharePerFood = remainingLipid / fats.length;
    fats.forEach((f) => {
      const lipidDensity = Math.max(10, f.lipidPer100g);
      const step = lipidDensity >= 80 ? 5 : 10;
      const grams = roundToStep((lipidSharePerFood / lipidDensity) * 100, step);
      const portion = buildPortionItem(f, Math.max(5, grams));
      items.push(portion);
    });
  }

  // 5. Nhóm Nước uống
  if (beverages.length > 0) {
    const mlPerBev = roundToStep(waterRecommendedMl / beverages.length, 50);
    beverages.forEach((f) => items.push(buildPortionItem(f, Math.max(250, mlPerBev))));
  }

  // Sắp xếp lại theo thứ tự 8 nhóm chuẩn
  const groupOrder = [
    'grains',
    'protein_meat',
    'dairy',
    'legumes_nuts',
    'vegetables',
    'fruits',
    'fats_oils',
    'beverages',
  ];
  items.sort((a, b) => groupOrder.indexOf(a.food.group) - groupOrder.indexOf(b.food.group));

  const totals = items.reduce(
    (acc, it) => ({
      kcal: acc.kcal + it.kcal,
      proteinGrams: Math.round((acc.proteinGrams + it.proteinGrams) * 10) / 10,
      carbGrams: Math.round((acc.carbGrams + it.carbGrams) * 10) / 10,
      lipidGrams: Math.round((acc.lipidGrams + it.lipidGrams) * 10) / 10,
      fiberGrams:
        Math.round((acc.fiberGrams + (it.fiberGrams ?? 0)) * 10) / 10,
    }),
    { kcal: 0, proteinGrams: 0, carbGrams: 0, lipidGrams: 0, fiberGrams: 0 }
  );

  const varianceKcal = totals.kcal - targetKcal;
  const variancePercent =
    targetKcal > 0 ? Math.round((varianceKcal / targetKcal) * 1000) / 10 : 0;

  return {
    items,
    totals,
    waterRecommendedMl,
    targetKcal,
    varianceKcal,
    variancePercent,
  };
}
