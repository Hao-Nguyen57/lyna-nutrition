import { CustomRecipe, DailyDiary, Meal, UserFoodPreferences } from '../types/diary';
import { Food } from '../types/food';
import { UserProfile } from '../types/user';
import { loadUserProfile, saveUserProfile } from './storage';

export const SCHEMA_VERSION = '2.1.0';

export const STORAGE_KEYS_V2 = {
  SCHEMA_VERSION: 'lyna_nutrition_schema_version',
  DIARIES: 'lyna_nutrition_diaries_v2',
  CUSTOM_FOODS: 'lyna_nutrition_custom_foods_v2',
  CUSTOM_RECIPES: 'lyna_nutrition_custom_recipes_v2',
  PREFERENCES: 'lyna_nutrition_food_prefs_v2',
  APP_SETTINGS: 'lyna_nutrition_app_settings_v2',
};

export interface AppSettingsV2 {
  timezone: string;
  macroDisplayMode: 'grams' | 'kcal' | 'percent';
}

export const DEFAULT_APP_SETTINGS_V2: AppSettingsV2 = {
  timezone: 'Asia/Ho_Chi_Minh',
  macroDisplayMode: 'grams',
};

export const DEFAULT_FOOD_PREFERENCES: UserFoodPreferences = {
  favoriteFoodIds: [],
  recentFoodIds: [],
  excludedFoodIds: [],
  dietaryPreferences: [],
};

function safeGetJson<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw) as T;
    return parsed ?? fallback;
  } catch {
    return fallback;
  }
}

function safeSetJson<T>(key: string, value: T): { ok: boolean; error?: string } {
  try {
    window.localStorage.setItem(key, JSON.stringify(value));
    return { ok: true };
  } catch (err) {
    const msg =
      err instanceof Error && err.name === 'QuotaExceededError'
        ? 'Bộ nhớ trình duyệt (LocalStorage) đã đầy. Hãy xuất sao lưu JSON và xóa bớt nhật ký cũ.'
        : 'Không thể lưu dữ liệu vào LocalStorage.';
    return { ok: false, error: msg };
  }
}

export function normalizeMealRecord(rawMeal: Partial<Meal> & Pick<Meal, 'id' | 'mealType' | 'label' | 'targetSnapshot' | 'items'>): Meal {
  const actualItems = Array.isArray(rawMeal.items)
    ? rawMeal.items
    : Array.isArray(rawMeal.actualItems)
    ? rawMeal.actualItems
    : [];
  const originalTarget = rawMeal.originalTarget ?? { ...rawMeal.targetSnapshot };
  const status =
    rawMeal.status ?? (actualItems.length > 0 ? 'IN_PROGRESS' : 'PENDING');

  return {
    id: rawMeal.id,
    mealType: rawMeal.mealType,
    label: rawMeal.label,
    status,
    targetSnapshot: rawMeal.targetSnapshot ?? originalTarget,
    originalTarget,
    adjustedTarget: rawMeal.adjustedTarget ?? null,
    skippedAt: rawMeal.skippedAt ?? null,
    skipReason: rawMeal.skipReason,
    items: actualItems,
    actualItems,
    plannedItems: Array.isArray(rawMeal.plannedItems) ? rawMeal.plannedItems : [],
    lastRedistributedAt: rawMeal.lastRedistributedAt ?? null,
    notes: rawMeal.notes,
  };
}

export function normalizeDiaryRecord(rawDiary: DailyDiary): DailyDiary {
  return {
    ...rawDiary,
    meals: Array.isArray(rawDiary.meals)
      ? rawDiary.meals.map((m) => normalizeMealRecord(m))
      : [],
    redistributionMode: rawDiary.redistributionMode ?? 'SMART_BALANCE',
    customRedistributionPercentages:
      rawDiary.customRedistributionPercentages ?? null,
    redistribution: rawDiary.redistribution ?? null,
  };
}

export function ensureV2StorageMigration(): void {
  try {
    const currentVer = window.localStorage.getItem(STORAGE_KEYS_V2.SCHEMA_VERSION);
    if (currentVer !== SCHEMA_VERSION) {
      // Preserve v0.1 profile and migrate v0.2 diaries safely
      loadUserProfile();
      const rawDiaries = safeGetJson<Record<string, DailyDiary>>(STORAGE_KEYS_V2.DIARIES, {});
      const migrated: Record<string, DailyDiary> = {};
      for (const [dateKey, diary] of Object.entries(rawDiaries)) {
        if (diary && typeof diary === 'object') {
          migrated[dateKey] = normalizeDiaryRecord(diary);
        }
      }
      if (Object.keys(migrated).length > 0) {
        saveDiaries(migrated);
      }
      window.localStorage.setItem(STORAGE_KEYS_V2.SCHEMA_VERSION, SCHEMA_VERSION);
    }
  } catch {
    // Ignore in non-browser/test environments
  }
}

export function loadDiaries(): Record<string, DailyDiary> {
  const raw = safeGetJson<Record<string, DailyDiary>>(STORAGE_KEYS_V2.DIARIES, {});
  const normalized: Record<string, DailyDiary> = {};
  for (const [dateKey, diary] of Object.entries(raw)) {
    if (diary && typeof diary === 'object') {
      normalized[dateKey] = normalizeDiaryRecord(diary);
    }
  }
  return normalized;
}

export function saveDiaries(diaries: Record<string, DailyDiary>) {
  return safeSetJson(STORAGE_KEYS_V2.DIARIES, diaries);
}

export function loadCustomFoods(): Food[] {
  return safeGetJson<Food[]>(STORAGE_KEYS_V2.CUSTOM_FOODS, []);
}

export function saveCustomFoods(foods: Food[]) {
  return safeSetJson(STORAGE_KEYS_V2.CUSTOM_FOODS, foods);
}

export function loadCustomRecipes(): CustomRecipe[] {
  return safeGetJson<CustomRecipe[]>(STORAGE_KEYS_V2.CUSTOM_RECIPES, []);
}

export function saveCustomRecipes(recipes: CustomRecipe[]) {
  return safeSetJson(STORAGE_KEYS_V2.CUSTOM_RECIPES, recipes);
}

export function loadFoodPreferences(): UserFoodPreferences {
  return safeGetJson<UserFoodPreferences>(
    STORAGE_KEYS_V2.PREFERENCES,
    DEFAULT_FOOD_PREFERENCES
  );
}

export function saveFoodPreferences(prefs: UserFoodPreferences) {
  return safeSetJson(STORAGE_KEYS_V2.PREFERENCES, prefs);
}

export function loadAppSettingsV2(): AppSettingsV2 {
  return safeGetJson<AppSettingsV2>(
    STORAGE_KEYS_V2.APP_SETTINGS,
    DEFAULT_APP_SETTINGS_V2
  );
}

export function saveAppSettingsV2(settings: AppSettingsV2) {
  return safeSetJson(STORAGE_KEYS_V2.APP_SETTINGS, settings);
}

export interface FullExportPayloadV2 {
  schemaVersion: string;
  exportedAt: string;
  profile: UserProfile;
  diaries: Record<string, DailyDiary>;
  customFoods: Food[];
  customRecipes: CustomRecipe[];
  preferences: UserFoodPreferences;
  appSettings: AppSettingsV2;
}

export function exportAllDataJson(): string {
  const payload: FullExportPayloadV2 = {
    schemaVersion: SCHEMA_VERSION,
    exportedAt: new Date().toISOString(),
    profile: loadUserProfile(),
    diaries: loadDiaries(),
    customFoods: loadCustomFoods(),
    customRecipes: loadCustomRecipes(),
    preferences: loadFoodPreferences(),
    appSettings: loadAppSettingsV2(),
  };
  return JSON.stringify(payload, null, 2);
}

export function validateAndImportDataJson(rawJson: string): {
  ok: boolean;
  error?: string;
  imported?: FullExportPayloadV2;
} {
  try {
    const parsed = JSON.parse(rawJson) as Partial<FullExportPayloadV2>;
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Tệp JSON không đúng định dạng đối tượng.' };
    }
    if (!parsed.profile || typeof parsed.profile.heightCm !== 'number' || typeof parsed.profile.weightKg !== 'number') {
      return { ok: false, error: 'Thiếu dữ liệu hồ sơ hợp lệ trong tệp sao lưu.' };
    }
    if (!parsed.diaries || typeof parsed.diaries !== 'object') {
      return { ok: false, error: 'Thiếu cấu trúc nhật ký ăn uống trong tệp sao lưu.' };
    }

    const normalizedDiaries: Record<string, DailyDiary> = {};
    for (const [dateKey, diary] of Object.entries(parsed.diaries)) {
      if (diary && typeof diary === 'object') {
        normalizedDiaries[dateKey] = normalizeDiaryRecord(diary);
      }
    }

    const normalized: FullExportPayloadV2 = {
      schemaVersion: SCHEMA_VERSION,
      exportedAt: parsed.exportedAt ?? new Date().toISOString(),
      profile: parsed.profile,
      diaries: normalizedDiaries,
      customFoods: Array.isArray(parsed.customFoods) ? parsed.customFoods : [],
      customRecipes: Array.isArray(parsed.customRecipes) ? parsed.customRecipes : [],
      preferences: parsed.preferences ?? DEFAULT_FOOD_PREFERENCES,
      appSettings: parsed.appSettings ?? DEFAULT_APP_SETTINGS_V2,
    };

    saveUserProfile(normalized.profile);
    saveDiaries(normalized.diaries);
    saveCustomFoods(normalized.customFoods);
    saveCustomRecipes(normalized.customRecipes);
    saveFoodPreferences(normalized.preferences);
    saveAppSettingsV2(normalized.appSettings);
    window.localStorage.setItem(STORAGE_KEYS_V2.SCHEMA_VERSION, SCHEMA_VERSION);

    return { ok: true, imported: normalized };
  } catch {
    return { ok: false, error: 'Không thể đọc tệp JSON. Vui lòng kiểm tra lại định dạng tệp.' };
  }
}

export function exportDiariesToCsv(diaries: Record<string, DailyDiary>): string {
  const header = [
    'Ngày',
    'Trạng thái',
    'Bữa ăn',
    'Tên món ăn',
    'Trạng thái chế biến',
    'Khối lượng (g)',
    'Calo (kcal)',
    'Protein (g)',
    'Carbohydrate (g)',
    'Lipid (g)',
    'Chất xơ (g)',
    'Mục tiêu Calo ngày (kcal)',
  ];

  const rows: string[][] = [];
  const sortedDates = Object.keys(diaries).sort();

  for (const date of sortedDates) {
    const diary = diaries[date];
    const statusLabel = diary.isComplete ? 'Hoàn thành' : 'Đang theo dõi';
    for (const meal of diary.meals) {
      for (const item of meal.items) {
        rows.push([
          date,
          statusLabel,
          meal.label,
          item.foodNameSnapshot,
          item.preparationStateSnapshot === 'raw'
            ? 'Sống'
            : item.preparationStateSnapshot === 'cooked'
            ? 'Chín'
            : 'Ăn liền',
          String(item.weightG),
          String(item.nutrientsSnapshot.energyKcal),
          item.nutrientsSnapshot.proteinG !== null ? String(item.nutrientsSnapshot.proteinG) : '',
          item.nutrientsSnapshot.carbohydrateG !== null
            ? String(item.nutrientsSnapshot.carbohydrateG)
            : '',
          item.nutrientsSnapshot.fatG !== null ? String(item.nutrientsSnapshot.fatG) : '',
          item.nutrientsSnapshot.fiberG !== null ? String(item.nutrientsSnapshot.fiberG) : '',
          String(diary.nutritionTargetSnapshot.targetEnergy),
        ]);
      }
    }
  }

  const escapeCsv = (cell: string) => {
    const needsQuotes = cell.includes(',') || cell.includes('"') || cell.includes('\n');
    const escaped = cell.replace(/"/g, '""');
    return needsQuotes ? `"${escaped}"` : escaped;
  };

  const csvBody = [header, ...rows].map((r) => r.map(escapeCsv).join(',')).join('\r\n');
  // Add UTF-8 BOM so Vietnamese characters render properly in Excel
  return `\uFEFF${csvBody}`;
}
