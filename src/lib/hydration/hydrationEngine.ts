import { getFoodMicronutrientProfile } from '../../data/foodMicronutrientsV3';
import { DailyDiary, MealTypeId } from '../../types/diary';
import { Food } from '../../types/food';
import {
  BeverageTypeId,
  BeverageTypeMeta,
  DailyHydrationLog,
  DailyHydrationSummary,
  HydrationEntry,
  HydrationGoalSettings,
} from '../../types/hydration';
import { UserProfile } from '../../types/user';
import { buildDailyMicronutrientReferenceSnapshot } from '../micronutrients/referenceResolver';

/**
 * Verified beverage moisture & density metadata derived directly from USDA SR Legacy (2018-04).
 * Never assumes 1 mL beverage = 1 mL water unless composition confirms it!
 */
export const BEVERAGE_TYPES_V3: BeverageTypeMeta[] = [
  {
    id: 'plain_water',
    labelVi: 'Nước lọc / Nước tinh khiết',
    defaultFoodId: null, // Plain water never spawns a 0-kcal meal item!
    densityGPerMl: 1.0,
    waterMlPer100Ml: 99.9,
    waterSourceId: 'usda_sr_legacy_2018',
    waterRecordId: 'FDC:173647',
    waterEstimateStatus: 'verified',
    hasCalories: false,
  },
  {
    id: 'tea_unsweetened',
    labelVi: 'Trà xanh / Trà không đường',
    defaultFoodId: 'tra-xanh-khong-duong',
    densityGPerMl: 1.0,
    waterMlPer100Ml: 99.9,
    waterSourceId: 'usda_sr_legacy_2018',
    waterRecordId: 'FDC:171917',
    waterEstimateStatus: 'verified',
    hasCalories: false,
  },
  {
    id: 'coffee_black',
    labelVi: 'Cà phê đen không đường',
    defaultFoodId: 'ca-phe-den-khong-duong',
    densityGPerMl: 1.0,
    waterMlPer100Ml: 99.4,
    waterSourceId: 'usda_sr_legacy_2018',
    waterRecordId: 'FDC:171890',
    waterEstimateStatus: 'verified',
    hasCalories: false,
  },
  {
    id: 'milk_dairy',
    labelVi: 'Sữa tươi không đường',
    defaultFoodId: 'sua-tuoi-khong-duong',
    densityGPerMl: 1.03,
    waterMlPer100Ml: 90.8, // 88.13 g/100g * 1.03 g/mL ≈ 90.8 mL/100mL
    waterSourceId: 'usda_sr_legacy_2018',
    waterRecordId: 'FDC:172217',
    waterEstimateStatus: 'verified',
    hasCalories: true,
  },
  {
    id: 'soy_milk',
    labelVi: 'Sữa đậu nành không đường',
    defaultFoodId: 'sua-dau-nanh-khong-duong',
    densityGPerMl: 1.03,
    waterMlPer100Ml: 93.1, // ~90.4 g/100g * 1.03
    waterSourceId: 'usda_sr_legacy_2018',
    waterRecordId: 'FDC:172446',
    waterEstimateStatus: 'verified',
    hasCalories: true,
  },
  {
    id: 'juice',
    labelVi: 'Nước cam ép tươi không đường',
    defaultFoodId: 'nuoc-cam-ep-tuoi',
    densityGPerMl: 1.04,
    waterMlPer100Ml: 91.8, // 88.3 g/100g * 1.04
    waterSourceId: 'usda_sr_legacy_2018',
    waterRecordId: 'FDC:169098',
    waterEstimateStatus: 'verified',
    hasCalories: true,
  },
  {
    id: 'coconut_water',
    labelVi: 'Nước dừa tươi',
    defaultFoodId: 'nuoc-dua-tuoi',
    densityGPerMl: 1.02,
    waterMlPer100Ml: 96.9, // 94.99 g/100g * 1.02
    waterSourceId: 'usda_sr_legacy_2018',
    waterRecordId: 'FDC:170174',
    waterEstimateStatus: 'verified',
    hasCalories: true,
  },
  {
    id: 'sweetened_beverage',
    labelVi: 'Cà phê sữa / Đồ uống có đường',
    defaultFoodId: 'ca-phe-sua-da',
    densityGPerMl: 1.05,
    waterMlPer100Ml: null, // Varies widely by ice/sugar; mark missing unless linked to verified food
    waterEstimateStatus: 'missing',
    hasCalories: true,
  },
  {
    id: 'other_beverage',
    labelVi: 'Đồ uống khác (chưa rõ thành phần)',
    defaultFoodId: null,
    densityGPerMl: null,
    waterMlPer100Ml: null, // Strictly null — never pretend 1 mL unknown drink = 1 mL water!
    waterEstimateStatus: 'missing',
    hasCalories: false,
  },
];

export const BEVERAGE_TYPE_MAP_V3: Record<BeverageTypeId, BeverageTypeMeta> = Object.fromEntries(
  BEVERAGE_TYPES_V3.map((b) => [b.id, b])
) as Record<BeverageTypeId, BeverageTypeMeta>;

export function getCurrentLocalTimeHHMM(timezone = 'Asia/Ho_Chi_Minh', now = new Date()): string {
  try {
    const parts = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).formatToParts(now);
    const hh = parts.find((p) => p.type === 'hour')?.value ?? '12';
    const mm = parts.find((p) => p.type === 'minute')?.value ?? '00';
    return `${hh === '24' ? '00' : hh}:${mm}`;
  } catch {
    return `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  }
}

export function isValidTimeHHMM(time: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
}

export function isValidDateYYYYMMDD(date: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return false;
  const [y, m, d] = date.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function estimateWaterForBeverage(
  beverageType: BeverageTypeId,
  volumeMl: number,
  linkedFood?: Food | null
): {
  estimatedWaterMl: number | null;
  status: 'verified' | 'estimated' | 'missing';
  sourceId?: string;
  recordId?: string;
} {
  if (!Number.isFinite(volumeMl) || volumeMl <= 0) {
    return { estimatedWaterMl: null, status: 'missing' };
  }
  // Plain water: 1 mL ≈ 1 mL water
  if (beverageType === 'plain_water') {
    return {
      estimatedWaterMl: volumeMl,
      status: 'verified',
      sourceId: 'usda_sr_legacy_2018',
      recordId: 'FDC:173647',
    };
  }
  // If linked to a specific food with verified density & water content, compute exact water!
  if (linkedFood && linkedFood.densityGPerMl && linkedFood.densityGPerMl > 0) {
    const p = getFoodMicronutrientProfile(linkedFood.id);
    if (p && p.waterG !== null) {
      const weightG = volumeMl * linkedFood.densityGPerMl;
      return {
        estimatedWaterMl: (weightG * p.waterG) / 100,
        status: p.status,
        sourceId: p.sourceId,
        recordId: p.recordId,
      };
    }
  }
  const meta = BEVERAGE_TYPE_MAP_V3[beverageType];
  if (meta && meta.waterMlPer100Ml !== null) {
    return {
      estimatedWaterMl: (volumeMl * meta.waterMlPer100Ml) / 100,
      status: meta.waterEstimateStatus,
      sourceId: meta.waterSourceId,
      recordId: meta.waterRecordId,
    };
  }
  return { estimatedWaterMl: null, status: 'missing' };
}

export function createEmptyHydrationLog(
  date: string,
  profile: UserProfile,
  settings: HydrationGoalSettings
): DailyHydrationLog {
  const refSnap = buildDailyMicronutrientReferenceSnapshot(profile);
  return {
    date,
    entries: [],
    customGoalSnapshotMl:
      settings.enabled && settings.customBeverageGoalMl && settings.customBeverageGoalMl > 0
        ? settings.customBeverageGoalMl
        : null,
    scientificTotalWaterRefMl: refSnap.waterReference?.value ?? null,
    scientificRefSourceId: refSnap.waterReference?.sourceId ?? null,
    updatedAt: new Date().toISOString(),
  };
}

let hydrationEntrySeq = 0;

export function addHydrationEntryToLog(
  log: DailyHydrationLog,
  params: {
    volumeMl: number;
    time: string;
    beverageType: BeverageTypeId;
    label?: string;
    notes?: string;
    linkedFood?: Food | null;
    linkedMealType?: MealTypeId | null;
    linkedMealItemId?: string | null;
    hydrationLinkId?: string | null;
    /** Optional v0.5 verified cold water (mL) explicitly confirmed by user for mixing a powdered product */
    explicitMixingWaterMl?: number | null;
    allowRapidDuplicate?: boolean;
    nowMs?: number;
  }
): { ok: boolean; error?: string; log: DailyHydrationLog; entry?: HydrationEntry } {
  const { volumeMl, time, beverageType } = params;
  if (!Number.isFinite(volumeMl) || volumeMl <= 0 || volumeMl > 10000) {
    return { ok: false, error: 'Thể tích đồ uống phải là số hữu hạn lớn hơn 0 và tối đa 10.000 mL.', log };
  }
  if (!isValidDateYYYYMMDD(log.date)) {
    return { ok: false, error: 'Ngày ghi nhận không hợp lệ.', log };
  }
  if (!isValidTimeHHMM(time)) {
    return { ok: false, error: 'Giờ ghi nhận phải theo định dạng HH:mm (00:00 – 23:59).', log };
  }

  const nowMs = params.nowMs ?? Date.now();
  // Guard accidental rapid double-click (< 1200ms) when allowRapidDuplicate is false
  if (!params.allowRapidDuplicate) {
    const duplicateQuickTap = log.entries.some(
      (e) =>
        e.beverageType === beverageType &&
        e.volumeMl === volumeMl &&
        (e.linkedMealType ?? null) === (params.linkedMealType ?? null) &&
        Math.abs(nowMs - new Date(e.createdAt).getTime()) < 1200
    );
    if (duplicateQuickTap) {
      return { ok: false, error: 'Vừa ghi nhận mục tương tự (chống bấm đúp).', log };
    }
  }

  // Prevent duplicate link for the same MealItem
  if (
    params.hydrationLinkId &&
    log.entries.some((e) => e.hydrationLinkId === params.hydrationLinkId)
  ) {
    return { ok: false, error: 'Đồ uống này đã được liên kết vào mục Nước uống.', log };
  }

  const meta = BEVERAGE_TYPE_MAP_V3[beverageType];
  const waterEst =
    typeof params.explicitMixingWaterMl === 'number' &&
    Number.isFinite(params.explicitMixingWaterMl) &&
    params.explicitMixingWaterMl > 0
      ? {
          estimatedWaterMl: Math.round(params.explicitMixingWaterMl * 10) / 10,
          status: 'verified' as const,
          sourceId: 'user_mixing_water_confirmed',
          recordId: 'MIXING_WATER_CONFIRMED',
        }
      : estimateWaterForBeverage(beverageType, volumeMl, params.linkedFood);
  const nowIso = new Date(nowMs).toISOString();
  hydrationEntrySeq += 1;
  const entry: HydrationEntry = {
    id: `hyd_${nowMs}_${hydrationEntrySeq}_${Math.random().toString(36).slice(2, 7)}`,
    date: log.date,
    time,
    beverageType,
    label: params.label?.trim() || params.linkedFood?.name || meta.labelVi,
    volumeMl: Math.round(volumeMl * 10) / 10,
    estimatedWaterMl: waterEst.estimatedWaterMl,
    waterEstimateStatus: waterEst.status,
    sourceId: waterEst.sourceId,
    recordId: waterEst.recordId,
    hydrationLinkId: params.hydrationLinkId ?? null,
    linkedFoodId: params.linkedFood?.id ?? null,
    linkedMealType: params.linkedMealType ?? null,
    linkedMealItemId: params.linkedMealItemId ?? null,
    notes: params.notes?.trim() || undefined,
    createdAt: nowIso,
    updatedAt: nowIso,
  };

  return {
    ok: true,
    entry,
    log: {
      ...log,
      entries: [...log.entries, entry],
      updatedAt: nowIso,
    },
  };
}

export function updateHydrationEntryInLog(
  log: DailyHydrationLog,
  entryId: string,
  patch: {
    volumeMl?: number;
    time?: string;
    beverageType?: BeverageTypeId;
    label?: string;
    notes?: string;
    /** Explicit verified cold mixing water (mL) for linked powdered Lyna products */
    explicitMixingWaterMl?: number | null;
  },
  linkedFood?: Food | null
): { ok: boolean; error?: string; log: DailyHydrationLog } {
  const target = log.entries.find((e) => e.id === entryId);
  if (!target) return { ok: false, error: 'Không tìm thấy bản ghi nước uống.', log };

  const nextVolume = patch.volumeMl !== undefined ? patch.volumeMl : target.volumeMl;
  const nextTime = patch.time !== undefined ? patch.time : target.time;
  const nextType = patch.beverageType !== undefined ? patch.beverageType : target.beverageType;

  if (!Number.isFinite(nextVolume) || nextVolume <= 0 || nextVolume > 10000) {
    return { ok: false, error: 'Thể tích phải lớn hơn 0 mL.', log };
  }
  if (!isValidTimeHHMM(nextTime)) {
    return { ok: false, error: 'Giờ không hợp lệ.', log };
  }

  const isLinkedMixingWater =
    (typeof patch.explicitMixingWaterMl === 'number' &&
      Number.isFinite(patch.explicitMixingWaterMl) &&
      patch.explicitMixingWaterMl > 0) ||
    ((target.sourceId === 'user_mixing_water_confirmed' ||
      target.recordId === 'MIXING_WATER_CONFIRMED') &&
      nextType === 'other_beverage');

  const resolvedMixingWaterMl =
    typeof patch.explicitMixingWaterMl === 'number' &&
    Number.isFinite(patch.explicitMixingWaterMl) &&
    patch.explicitMixingWaterMl > 0
      ? patch.explicitMixingWaterMl
      : nextVolume;

  const waterEst = isLinkedMixingWater
    ? {
        estimatedWaterMl: Math.round(resolvedMixingWaterMl * 10) / 10,
        status: 'verified' as const,
        sourceId: 'user_mixing_water_confirmed',
        recordId: 'MIXING_WATER_CONFIRMED',
      }
    : estimateWaterForBeverage(nextType, nextVolume, linkedFood);
  const nowIso = new Date().toISOString();

  return {
    ok: true,
    log: {
      ...log,
      entries: log.entries.map((e) =>
        e.id === entryId
          ? {
              ...e,
              volumeMl: Math.round(nextVolume * 10) / 10,
              time: nextTime,
              beverageType: nextType,
              label:
                patch.label !== undefined
                  ? patch.label.trim() || BEVERAGE_TYPE_MAP_V3[nextType].labelVi
                  : e.label,
              notes: patch.notes !== undefined ? patch.notes.trim() || undefined : e.notes,
              estimatedWaterMl: waterEst.estimatedWaterMl,
              waterEstimateStatus: waterEst.status,
              sourceId: waterEst.sourceId,
              recordId: waterEst.recordId,
              updatedAt: nowIso,
            }
          : e
      ),
      updatedAt: nowIso,
    },
  };
}

export function removeHydrationEntryFromLog(
  log: DailyHydrationLog,
  entryId: string
): DailyHydrationLog {
  return {
    ...log,
    entries: log.entries.filter((e) => e.id !== entryId),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Summarizes daily hydration with 3 strictly separated metrics:
 * 1. Plain water drunk (mL)
 * 2. Total recorded beverage volume (mL) — compared ONLY against user's optional custom beverage goal
 * 3. Estimated total water from beverages + NON-LINKED food items (never double-counting linked drinks!)
 *    — compared ONLY against EFSA total-water AI (beverages + food) when eligible.
 */
export function summarizeDailyHydration(
  log: DailyHydrationLog | null,
  diary: DailyDiary | null,
  profile: UserProfile,
  settings: HydrationGoalSettings,
  isToday: boolean
): DailyHydrationSummary {
  const date = log?.date ?? diary?.date ?? '';
  const entries = log?.entries ?? [];

  let plainWaterMl = 0;
  let totalBeverageVolumeMl = 0;
  let estWaterBevSum = 0;
  let beverageEntriesWithWaterData = 0;
  const linkedIdsInHydration = new Set<string>();

  for (const e of entries) {
    totalBeverageVolumeMl += e.volumeMl;
    if (e.beverageType === 'plain_water') {
      plainWaterMl += e.volumeMl;
    }
    if (e.estimatedWaterMl !== null && Number.isFinite(e.estimatedWaterMl)) {
      estWaterBevSum += e.estimatedWaterMl;
      beverageEntriesWithWaterData++;
    }
    if (e.hydrationLinkId) {
      linkedIdsInHydration.add(e.hydrationLinkId);
    }
  }

  // Water from NON-LINKED food items in diary (linked caloric drinks are already counted in entries above -> NEVER double-counted!)
  let estWaterFoodSum = 0;
  let foodItemsWithWaterData = 0;
  let totalNonLinkedFoodItems = 0;

  if (diary) {
    for (const meal of diary.meals) {
      for (const item of meal.items) {
        if (item.hydrationLinkId && linkedIdsInHydration.has(item.hydrationLinkId)) {
          continue; // Already counted in HydrationEntry — zero double counting!
        }
        totalNonLinkedFoodItems++;
        if (
          item.waterContentG !== null &&
          item.waterContentG !== undefined &&
          Number.isFinite(item.waterContentG)
        ) {
          estWaterFoodSum += item.waterContentG; // 1 g water ≈ 1 mL water
          foodItemsWithWaterData++;
        }
      }
    }
  }

  const estimatedWaterFromBeveragesMl =
    beverageEntriesWithWaterData > 0 ? estWaterBevSum : null;
  const estimatedWaterFromFoodsMl =
    foodItemsWithWaterData > 0 ? estWaterFoodSum : null;

  const estimatedTotalWaterMl =
    estimatedWaterFromBeveragesMl !== null || estimatedWaterFromFoodsMl !== null
      ? (estimatedWaterFromBeveragesMl ?? 0) + (estimatedWaterFromFoodsMl ?? 0)
      : null;

  const isPartialWaterEstimate =
    beverageEntriesWithWaterData < entries.length ||
    foodItemsWithWaterData < totalNonLinkedFoodItems;

  // Custom goal for recorded beverage volume (same denominator!)
  const customBeverageGoalMl = isToday
    ? settings.enabled && settings.customBeverageGoalMl && settings.customBeverageGoalMl > 0
      ? settings.customBeverageGoalMl
      : null
    : log?.customGoalSnapshotMl ?? null;

  const customGoalCompletionPct =
    customBeverageGoalMl && customBeverageGoalMl > 0
      ? Math.round((totalBeverageVolumeMl / customBeverageGoalMl) * 1000) / 10
      : null;

  // Scientific EFSA total-water AI (strictly separate!)
  const refSnap =
    diary?.micronutrientReferenceSnapshot ?? buildDailyMicronutrientReferenceSnapshot(profile);
  const scientificTotalWaterRefMl = isToday
    ? refSnap.waterReference?.value ?? null
    : log?.scientificTotalWaterRefMl ?? refSnap.waterReference?.value ?? null;
  const scientificRefSourceId = isToday
    ? refSnap.waterReference?.sourceId ?? null
    : log?.scientificRefSourceId ?? refSnap.waterReference?.sourceId ?? null;

  const scientificTotalWaterPct =
    scientificTotalWaterRefMl &&
    scientificTotalWaterRefMl > 0 &&
    estimatedTotalWaterMl !== null
      ? Math.round((estimatedTotalWaterMl / scientificTotalWaterRefMl) * 1000) / 10
      : null;

  return {
    date,
    entriesCount: entries.length,
    plainWaterMl: Math.round(plainWaterMl),
    totalBeverageVolumeMl: Math.round(totalBeverageVolumeMl),
    estimatedWaterFromBeveragesMl:
      estimatedWaterFromBeveragesMl !== null
        ? Math.round(estimatedWaterFromBeveragesMl)
        : null,
    beverageEntriesWithWaterData,
    estimatedWaterFromFoodsMl:
      estimatedWaterFromFoodsMl !== null ? Math.round(estimatedWaterFromFoodsMl) : null,
    foodItemsWithWaterData,
    totalNonLinkedFoodItems,
    estimatedTotalWaterMl:
      estimatedTotalWaterMl !== null ? Math.round(estimatedTotalWaterMl) : null,
    isPartialWaterEstimate,
    customBeverageGoalMl,
    customGoalCompletionPct,
    scientificTotalWaterRefMl,
    scientificTotalWaterPct,
    scientificRefSourceId,
    scientificRefIneligibleReason: refSnap.eligible ? null : refSnap.ineligibleReason,
  };
}

export function inferBeverageTypeFromFood(food: Food): BeverageTypeId | null {
  if (food.id === 'nuoc-loc') return 'plain_water';
  if (food.id === 'tra-xanh-khong-duong') return 'tea_unsweetened';
  if (food.id === 'ca-phe-den-khong-duong') return 'coffee_black';
  if (food.id === 'ca-phe-sua-da') return 'sweetened_beverage';
  if (food.id === 'nuoc-cam-ep-tuoi') return 'juice';
  if (food.id === 'nuoc-dua-tuoi') return 'coconut_water';
  if (food.id === 'sua-dau-nanh-khong-duong') return 'soy_milk';
  if (
    food.id === 'sua-tuoi-khong-duong' ||
    food.id === 'sua-tuoi-it-beo' ||
    food.id === 'sua-tuoi-co-duong'
  ) {
    return 'milk_dairy';
  }
  if (food.category === 'beverages') return 'other_beverage';
  return null;
}
