import { Food, NutrientValues } from '../../types/food';

function scaleNullable(val: number | null, factor: number): number | null {
  if (val === null || !Number.isFinite(val)) return null;
  return Math.round(val * factor * 10) / 10;
}

export function calculateNutrientsForWeight(
  nutrientsPer100g: NutrientValues,
  weightG: number
): NutrientValues {
  const safeWeight = Math.max(0, Number.isFinite(weightG) ? weightG : 0);
  const factor = safeWeight / 100;
  return {
    energyKcal: Math.round(Math.max(0, nutrientsPer100g.energyKcal) * factor),
    proteinG: scaleNullable(nutrientsPer100g.proteinG, factor),
    carbohydrateG: scaleNullable(nutrientsPer100g.carbohydrateG, factor),
    fatG: scaleNullable(nutrientsPer100g.fatG, factor),
    fiberG: scaleNullable(nutrientsPer100g.fiberG, factor),
    totalSugarG: scaleNullable(nutrientsPer100g.totalSugarG, factor),
    sodiumMg: scaleNullable(nutrientsPer100g.sodiumMg, factor),
  };
}

export interface AggregatedNutrients {
  totals: NutrientValues;
  knownCounts: {
    protein: number;
    carbohydrate: number;
    fat: number;
    fiber: number;
    totalItems: number;
  };
}

export function sumNutrients(items: NutrientValues[]): AggregatedNutrients {
  let energyKcal = 0;
  let proteinSum = 0;
  let carbSum = 0;
  let fatSum = 0;
  let fiberSum = 0;
  let sugarSum = 0;
  let sodiumSum = 0;

  let proteinKnown = 0;
  let carbKnown = 0;
  let fatKnown = 0;
  let fiberKnown = 0;
  let sugarKnown = 0;
  let sodiumKnown = 0;

  for (const n of items) {
    energyKcal += Math.max(0, n.energyKcal || 0);
    if (n.proteinG !== null) {
      proteinSum += n.proteinG;
      proteinKnown++;
    }
    if (n.carbohydrateG !== null) {
      carbSum += n.carbohydrateG;
      carbKnown++;
    }
    if (n.fatG !== null) {
      fatSum += n.fatG;
      fatKnown++;
    }
    if (n.fiberG !== null) {
      fiberSum += n.fiberG;
      fiberKnown++;
    }
    if (n.totalSugarG !== null) {
      sugarSum += n.totalSugarG;
      sugarKnown++;
    }
    if (n.sodiumMg !== null) {
      sodiumSum += n.sodiumMg;
      sodiumKnown++;
    }
  }

  const r1 = (v: number) => Math.round(v * 10) / 10;

  return {
    totals: {
      energyKcal: Math.round(energyKcal),
      proteinG: proteinKnown > 0 ? r1(proteinSum) : null,
      carbohydrateG: carbKnown > 0 ? r1(carbSum) : null,
      fatG: fatKnown > 0 ? r1(fatSum) : null,
      fiberG: fiberKnown > 0 ? r1(fiberSum) : null,
      totalSugarG: sugarKnown > 0 ? r1(sugarSum) : null,
      sodiumMg: sodiumKnown > 0 ? Math.round(sodiumSum) : null,
    },
    knownCounts: {
      protein: proteinKnown,
      carbohydrate: carbKnown,
      fat: fatKnown,
      fiber: fiberKnown,
      totalItems: items.length,
    },
  };
}

export type InputUnitMode = 'g' | 'kg' | 'ml' | string; // string = portionId

export function resolveWeightGramsFromUnit(
  food: Food,
  unitMode: InputUnitMode,
  quantity: number
): { valid: boolean; weightG: number; portionLabel?: string; error?: string } {
  const safeQty = Number.isFinite(quantity) && quantity > 0 ? quantity : 0;
  if (safeQty <= 0) {
    return { valid: false, weightG: 0, error: 'Khối lượng / số lượng phải lớn hơn 0.' };
  }

  if (food.servingOnly && (unitMode === 'g' || unitMode === 'kg' || unitMode === 'ml')) {
    return {
      valid: false,
      weightG: 0,
      error: 'Món này tính theo suất chuẩn VDD, không quy đổi theo gram.',
    };
  }

  if (unitMode === 'g') {
    return { valid: true, weightG: Math.round(safeQty * 10) / 10 };
  }
  if (unitMode === 'kg') {
    return { valid: true, weightG: Math.round(safeQty * 1000 * 10) / 10 };
  }
  if (unitMode === 'ml') {
    if (!food.densityGPerMl || food.densityGPerMl <= 0) {
      return {
        valid: false,
        weightG: 0,
        error: 'Thực phẩm này chưa có dữ liệu mật độ (g/ml), vui lòng nhập theo gram hoặc khẩu phần có sẵn.',
      };
    }
    return {
      valid: true,
      weightG: Math.round(safeQty * food.densityGPerMl * 10) / 10,
      portionLabel: `${safeQty} ml`,
    };
  }

  const portion = food.portions.find((p) => p.id === unitMode);
  if (!portion) {
    return { valid: false, weightG: 0, error: 'Đơn vị quy đổi không hợp lệ.' };
  }

  return {
    valid: true,
    weightG: Math.round(safeQty * portion.weightG * 10) / 10,
    portionLabel: `${safeQty} × ${portion.label}`,
  };
}
