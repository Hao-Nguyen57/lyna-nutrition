import { DEFAULT_FOOD_IDS_BY_GROUP, getFoodById } from '../../data/foods';
import { DailyPortionPlan, FoodItem, FoodPortionItem } from '../../types/food';
import { MacroTargets } from '../../types/nutrition';

function roundToStep(val: number, step: number): number {
  return Math.max(0, Math.round(val / step) * step);
}

function r1(val: number): number {
  return Math.round(val * 10) / 10;
}

export function formatHouseholdUnit(food: FoodItem, grams: number): string | null {
  if (grams <= 0) return 'Không cần thêm';
  if (!food.unitName || !food.unitGrams || food.unitGrams <= 0) {
    return null;
  }
  const count = grams / food.unitGrams;
  const rounded = Math.round(count * 10) / 10;
  if (rounded <= 0) return null;
  return `~${rounded} ${food.unitName}`;
}

function buildPortionItem(food: FoodItem, grams: number): FoodPortionItem {
  const safeGrams = Math.max(0, Math.round(grams));
  const factor = safeGrams / 100;
  return {
    food,
    grams: safeGrams,
    householdUnitText: formatHouseholdUnit(food, safeGrams),
    kcal: Math.round(food.kcalPer100g * factor),
    proteinGrams: r1(food.proteinPer100g * factor),
    carbGrams: r1(food.carbPer100g * factor),
    lipidGrams: r1(food.lipidPer100g * factor),
    fiberGrams:
      food.fiberPer100g !== null
        ? r1(food.fiberPer100g * factor)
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

interface SolverFoodSlot {
  food: FoodItem;
  minG: number;
  maxG: number;
  baseG: number;
  stepG: number;
  regWeight: number;
  grams: number;
}

function createSolverSlots(params: {
  vegetables: FoodItem[];
  fruits: FoodItem[];
  dairy: FoodItem[];
  legumes: FoodItem[];
  grains: FoodItem[];
  meats: FoodItem[];
  fats: FoodItem[];
  targetKcal: number;
}): SolverFoodSlot[] {
  const { vegetables, fruits, dairy, legumes, grains, meats, fats, targetKcal } = params;
  const scale = Math.max(0.65, Math.min(1.6, targetKcal / 2000));
  const slots: SolverFoodSlot[] = [];

  const vegBase = vegetables.length > 0 ? roundToStep(300 / vegetables.length, 10) : 0;
  vegetables.forEach((food) => {
    const baseG = Math.max(80, vegBase);
    slots.push({
      food,
      minG: Math.min(80, baseG),
      maxG: Math.max(250, Math.round(baseG * 1.5)),
      baseG,
      stepG: 10,
      regWeight: 0.08, // Keep healthy vegetables close to baseline
      grams: baseG,
    });
  });

  const fruitBase = fruits.length > 0 ? roundToStep(200 / fruits.length, 10) : 0;
  fruits.forEach((food) => {
    const baseG = Math.max(60, fruitBase);
    slots.push({
      food,
      minG: 50,
      maxG: Math.max(200, Math.round(baseG * 1.6)),
      baseG,
      stepG: 10,
      regWeight: 0.05,
      grams: baseG,
    });
  });

  const dairyBase = dairy.length > 0 ? roundToStep(150 / dairy.length, 10) : 0;
  dairy.forEach((food) => {
    const isCheese = food.kcalPer100g > 250;
    const baseG = isCheese ? 30 : Math.max(50, dairyBase);
    slots.push({
      food,
      minG: 0,
      maxG: isCheese ? 60 : Math.round(350 * scale),
      baseG,
      stepG: isCheese ? 5 : 10,
      regWeight: 0.015,
      grams: baseG,
    });
  });

  legumes.forEach((food) => {
    const isDryNut = food.kcalPer100g > 300;
    const baseG = isDryNut ? 20 : 100;
    slots.push({
      food,
      minG: 0,
      maxG: isDryNut ? 45 : Math.round(280 * scale),
      baseG,
      stepG: isDryNut ? 5 : 10,
      regWeight: 0.015,
      grams: baseG,
    });
  });

  grains.forEach((food) => {
    const isDry = food.kcalPer100g >= 280;
    const baseG = isDry
      ? roundToStep((90 * scale) / Math.max(1, grains.length), 10)
      : roundToStep((360 * scale) / Math.max(1, grains.length), 10);
    slots.push({
      food,
      minG: 0,
      maxG: isDry ? Math.round(240 * scale) : Math.round(750 * scale),
      baseG: Math.max(isDry ? 30 : 100, baseG),
      stepG: 10,
      regWeight: 0.004,
      grams: Math.max(isDry ? 30 : 100, baseG),
    });
  });

  meats.forEach((food) => {
    const isWholeEgg = food.id.includes('trung') && food.lipidPer100g >= 8;
    const isHighFatMeat = food.lipidPer100g >= 14;
    const baseG = isWholeEgg
      ? 100
      : roundToStep((220 * scale) / Math.max(1, meats.length), 10);
    const maxG = isWholeEgg
      ? 200 // Up to ~4 whole eggs/day
      : isHighFatMeat
      ? Math.round(450 * scale)
      : Math.round(750 * scale);
    slots.push({
      food,
      minG: 0,
      maxG,
      baseG: Math.max(50, baseG),
      stepG: 10,
      regWeight: 0.004,
      grams: Math.max(50, baseG),
    });
  });

  fats.forEach((food) => {
    const isPureOil = food.lipidPer100g >= 80;
    const baseG = isPureOil ? 10 : 20;
    slots.push({
      food,
      minG: 0, // Allow 0g added oil when whole foods already cover lipid target
      maxG: isPureOil ? Math.round(60 * scale) : Math.round(120 * scale),
      baseG,
      stepG: isPureOil ? 5 : 10,
      regWeight: 0.002,
      grams: baseG,
    });
  });

  return slots;
}

/**
 * Quy đổi nhu cầu dinh dưỡng hằng ngày thành khối lượng thực phẩm thực tế theo 8 nhóm.
 * Tối ưu đồng thời Kcal, Protein, Carbohydrate và Lipid trong giới hạn khẩu phần hợp lý;
 * nếu thực phẩm người dùng chọn khiến một chỉ số khó khớp mục tiêu, trả về cảnh báo độ lệch rõ ràng.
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

  const slots = createSolverSlots({
    vegetables,
    fruits,
    dairy,
    legumes,
    grains,
    meats,
    fats,
    targetKcal,
  });

  const tK = Math.max(100, targetKcal);
  const tP = Math.max(20, macros.proteinGrams);
  const tC = Math.max(30, macros.carbGrams);
  const tL = Math.max(15, macros.lipidGrams);

  const wK = 3.5;
  const wP = 4.5;
  const wC = 3.5;
  const wL = 4.5;

  const evaluateObjective = (
    curK: number,
    curP: number,
    curC: number,
    curL: number,
    slotList: SolverFoodSlot[]
  ): number => {
    const eK = (curK - targetKcal) / tK;
    const eP = (curP - macros.proteinGrams) / tP;
    const eC = (curC - macros.carbGrams) / tC;
    const eL = (curL - macros.lipidGrams) / tL;
    let reg = 0;
    for (const s of slotList) {
      const denom = Math.max(50, s.baseG);
      const d = (s.grams - s.baseG) / denom;
      reg += s.regWeight * d * d;
    }
    return wK * eK * eK + wP * eP * eP + wC * eC * eC + wL * eL * eL + reg;
  };

  let curK = 0;
  let curP = 0;
  let curC = 0;
  let curL = 0;
  for (const s of slots) {
    const f = s.grams / 100;
    curK += s.food.kcalPer100g * f;
    curP += s.food.proteinPer100g * f;
    curC += s.food.carbPer100g * f;
    curL += s.food.lipidPer100g * f;
  }

  // Phase 1: Analytic bounded coordinate descent (fast, deterministic, globally convex)
  for (let iter = 0; iter < 45; iter++) {
    let maxChange = 0;
    for (const s of slots) {
      const k1 = s.food.kcalPer100g / 100;
      const p1 = s.food.proteinPer100g / 100;
      const c1 = s.food.carbPer100g / 100;
      const l1 = s.food.lipidPer100g / 100;

      // Totals excluding slot s
      const baseK = curK - k1 * s.grams;
      const baseP = curP - p1 * s.grams;
      const baseC = curC - c1 * s.grams;
      const baseL = curL - l1 * s.grams;

      const regDenom = Math.max(50, s.baseG);
      const a =
        (wK * k1 * k1) / (tK * tK) +
        (wP * p1 * p1) / (tP * tP) +
        (wC * c1 * c1) / (tC * tC) +
        (wL * l1 * l1) / (tL * tL) +
        s.regWeight / (regDenom * regDenom);

      if (a <= 1e-12) continue;

      const b =
        (wK * k1 * (targetKcal - baseK)) / (tK * tK) +
        (wP * p1 * (macros.proteinGrams - baseP)) / (tP * tP) +
        (wC * c1 * (macros.carbGrams - baseC)) / (tC * tC) +
        (wL * l1 * (macros.lipidGrams - baseL)) / (tL * tL) +
        (s.regWeight * s.baseG) / (regDenom * regDenom);

      const continuousOpt = Math.max(s.minG, Math.min(s.maxG, b / a));
      const low = Math.max(
        s.minG,
        Math.min(s.maxG, Math.floor(continuousOpt / s.stepG) * s.stepG)
      );
      const high = Math.max(
        s.minG,
        Math.min(s.maxG, Math.ceil(continuousOpt / s.stepG) * s.stepG)
      );

      let bestG = s.grams;
      let bestObj = evaluateObjective(curK, curP, curC, curL, slots);

      for (const candG of [low, high]) {
        const nextK = baseK + k1 * candG;
        const nextP = baseP + p1 * candG;
        const nextC = baseC + c1 * candG;
        const nextL = baseL + l1 * candG;
        const prevG = s.grams;
        s.grams = candG;
        const obj = evaluateObjective(nextK, nextP, nextC, nextL, slots);
        s.grams = prevG;
        if (obj < bestObj - 1e-10) {
          bestObj = obj;
          bestG = candG;
        }
      }

      if (bestG !== s.grams) {
        const delta = bestG - s.grams;
        s.grams = bestG;
        curK += k1 * delta;
        curP += p1 * delta;
        curC += c1 * delta;
        curL += l1 * delta;
        maxChange = Math.max(maxChange, Math.abs(delta));
      }
    }
    if (maxChange === 0) break;
  }

  const items: FoodPortionItem[] = slots.map((s) => buildPortionItem(s.food, s.grams));

  // Nhóm Nước uống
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
      proteinGrams: r1(acc.proteinGrams + it.proteinGrams),
      carbGrams: r1(acc.carbGrams + it.carbGrams),
      lipidGrams: r1(acc.lipidGrams + it.lipidGrams),
      fiberGrams: r1(acc.fiberGrams + (it.fiberGrams ?? 0)),
    }),
    { kcal: 0, proteinGrams: 0, carbGrams: 0, lipidGrams: 0, fiberGrams: 0 }
  );

  const varianceKcal = totals.kcal - targetKcal;
  const variancePercent =
    targetKcal > 0 ? r1((varianceKcal / targetKcal) * 100) : 0;

  const targetMacros = {
    proteinGrams: macros.proteinGrams,
    carbGrams: macros.carbGrams,
    lipidGrams: macros.lipidGrams,
  };
  const macroVariance = {
    proteinGrams: r1(totals.proteinGrams - macros.proteinGrams),
    carbGrams: r1(totals.carbGrams - macros.carbGrams),
    lipidGrams: r1(totals.lipidGrams - macros.lipidGrams),
  };

  // Transparent deviation notices whenever selected foods cannot closely match all 4 targets
  const deviationNotices: string[] = [];
  const fmtSigned = (v: number, unit: string) => `${v >= 0 ? `+${v}` : v} ${unit}`;

  if (Math.abs(varianceKcal) > 50 || Math.abs(variancePercent) > 3) {
    deviationNotices.push(
      `Năng lượng khẩu phần lệch ${fmtSigned(varianceKcal, 'kcal')} (${totals.kcal} / ${targetKcal} kcal, ${variancePercent >= 0 ? `+${variancePercent}` : variancePercent}%).`
    );
  }
  if (Math.abs(macroVariance.proteinGrams) > 6) {
    deviationNotices.push(
      `Protein lệch ${fmtSigned(macroVariance.proteinGrams, 'g')} (${totals.proteinGrams} / ${macros.proteinGrams} g) — bạn có thể thay bằng nguồn đạm đậm đặc/nạc hơn (ức gà, cá rô phi, lòng trắng trứng).`
    );
  }
  if (Math.abs(macroVariance.carbGrams) > 10) {
    deviationNotices.push(
      `Carbohydrate lệch ${fmtSigned(macroVariance.carbGrams, 'g')} (${totals.carbGrams} / ${macros.carbGrams} g).`
    );
  }
  if (Math.abs(macroVariance.lipidGrams) > 5) {
    deviationNotices.push(
      `Lipid lệch ${fmtSigned(macroVariance.lipidGrams, 'g')} (${totals.lipidGrams} / ${macros.lipidGrams} g) — do chất béo tự nhiên trong thực phẩm đang chọn; có thể đổi sang thực phẩm ít béo hơn ngay trong bảng.`
    );
  }

  return {
    items,
    totals,
    waterRecommendedMl,
    targetKcal,
    varianceKcal,
    variancePercent,
    targetMacros,
    macroVariance,
    deviationNotices,
  };
}
