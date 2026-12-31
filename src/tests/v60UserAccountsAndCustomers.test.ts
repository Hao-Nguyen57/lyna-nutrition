import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import coreSchemaSql from '../../supabase/migrations/20261231042326_v060_core_schema.sql?raw';
import rlsSecuritySql from '../../supabase/migrations/20261231042406_v060_rls_and_security.sql?raw';
import envExampleText from '../../.env.example?raw';
import gitignoreText from '../../.gitignore?raw';
import {
  isAuthSessionError,
  isNetworkOfflineError,
  translateSupabaseAuthError,
} from '../contexts/AuthContext';
import { LYNA_PRODUCT_MAP } from '../data/lynaProducts';
import { DashboardLayout } from '../layouts/DashboardLayout';
import { createDailyDiary, addMealItemToDiary } from '../lib/diary/diaryEngine';
import { createMealItemFromLynaProduct } from '../lib/lyna/lynaProductEngine';
import {
  detectLegacyLocalStorageData,
  mergeWorkspaceBundlesDeduplicated,
  parseBackupJsonPure,
} from '../lib/migration/localToCloudMigration';
import { computeNutritionPlan } from '../lib/nutrition';
import {
  ACCOUNT_SESSION_CACHE_PREFIX,
  clearAccountSessionCaches,
  getAppAuthRedirectUrl,
  loadRememberedActiveCustomerId,
  saveRememberedActiveCustomerId,
} from '../lib/supabase/client';
import {
  buildDefaultWorkspaceBundleForCustomer,
  computeAgeFromBirthDate,
  extractLynaProductLogRows,
} from '../services/customerRepository';
import { DEFAULT_USER_PROFILE } from '../services/storage';
import {
  DEFAULT_APP_SETTINGS_V2,
  DEFAULT_FOOD_PREFERENCES,
  DEFAULT_HYDRATION_SETTINGS,
  STORAGE_KEYS_V2,
} from '../services/storageV2';
import { CustomerFormInput, CustomerWorkspaceBundle } from '../types/customer';
import { DailyHydrationLog } from '../types/hydration';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    key(index: number) {
      return Array.from(store.keys())[index] ?? null;
    },
    getItem(key: string) {
      return store.has(key) ? store.get(key)! : null;
    },
    setItem(key: string, value: string) {
      store.set(key, String(value));
    },
    removeItem(key: string) {
      store.delete(key);
    },
    clear() {
      store.clear();
    },
  };
}

function makeSampleBundle(name: string, dateStr = '2026-12-30'): CustomerWorkspaceBundle {
  const profile = {
    ...DEFAULT_USER_PROFILE,
    id: `cust-${name}`,
    name,
    age: 32,
    weightKg: 65,
    targetWeightKg: 62,
  };
  const plan = computeNutritionPlan(profile);
  const colostrum = LYNA_PRODUCT_MAP['lyna-ultra-colostrum'];
  const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];

  const colItem = {
    ...createMealItemFromLynaProduct({
      product: colostrum,
      servings: 1.5,
      entryMethod: 'search',
      mixingWaterMl: 150,
    }),
    id: 'item-colostrum-1',
    createdAt: `${dateStr}T07:30:00.000Z`,
    updatedAt: `${dateStr}T07:30:00.000Z`,
  };
  const s2Item = {
    ...createMealItemFromLynaProduct({
      product: s2,
      servings: 2,
      entryMethod: 'search',
    }),
    id: 'item-s2-1',
    createdAt: `${dateStr}T12:15:00.000Z`,
    updatedAt: `${dateStr}T12:15:00.000Z`,
  };

  let diary = createDailyDiary(dateStr, profile, plan, 'Asia/Ho_Chi_Minh');
  diary = addMealItemToDiary(diary, 'breakfast', colItem, { allowRapidDuplicate: true });
  diary = addMealItemToDiary(diary, 'lunch', s2Item, { allowRapidDuplicate: true });

  const hydrationLog: DailyHydrationLog = {
    date: dateStr,
    entries: [
      {
        id: 'hyd-1',
        date: dateStr,
        time: '08:00',
        beverageType: 'plain_water',
        label: 'Nước lọc',
        volumeMl: 300,
        estimatedWaterMl: 300,
        waterEstimateStatus: 'verified',
        hydrationLinkId: null,
        createdAt: `${dateStr}T08:00:00.000Z`,
        updatedAt: `${dateStr}T08:00:00.000Z`,
      },
    ],
    customGoalSnapshotMl: null,
    scientificTotalWaterRefMl: 2500,
    scientificRefSourceId: 'efsa_2010',
    updatedAt: `${dateStr}T08:00:00.000Z`,
  };

  return {
    profile,
    diaries: { [dateStr]: diary },
    customFoods: [],
    customRecipes: [],
    preferences: { ...DEFAULT_FOOD_PREFERENCES, dietaryPreferences: ['dairy_free'] },
    appSettings: { ...DEFAULT_APP_SETTINGS_V2 },
    hydrationLogs: { [dateStr]: hydrationLog },
    hydrationSettings: { ...DEFAULT_HYDRATION_SETTINGS },
    mealPlan: null,
    weightLogs: [
      {
        id: 'wlog-1',
        date: dateStr,
        time: '07:00',
        weightKg: 65,
        note: 'Buổi sáng',
        syncedToProfile: true,
        createdAt: `${dateStr}T07:00:00.000Z`,
      },
    ],
  };
}

describe('LYNA NUTRITION v0.6.0 — User Accounts, Customer Management, Migration & Security', () => {
  it('1. Computes adult & pediatric age/extraMonths accurately from DOB without fabricating invalid dates', () => {
    const ref = new Date(2026, 11, 31); // 2026-12-31
    const kid = computeAgeFromBirthDate('2019-06-15', ref);
    expect(kid).toEqual({ age: 7, ageExtraMonths: 6 });

    const adult = computeAgeFromBirthDate('1995-03-10', ref);
    expect(adult).toEqual({ age: 31, ageExtraMonths: null });

    expect(computeAgeFromBirthDate('2026-02-30', ref)).toBeNull();
    expect(computeAgeFromBirthDate('invalid', ref)).toBeNull();
  });

  it('2. Clears temporary account caches on sign-out while preserving Guest Mode LocalStorage completely', () => {
    const mockLocal = createMemoryStorage();
    const mockSession = createMemoryStorage();
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: mockLocal,
      sessionStorage: mockSession,
      location: { origin: 'https://ultracolostrum.com', pathname: '/cong-cu-dinh-duong/' },
    };

    mockLocal.setItem('lyna_nutrition_profile_v1', JSON.stringify({ name: 'Guest User' }));
    mockLocal.setItem(STORAGE_KEYS_V2.DIARIES, JSON.stringify({ '2026-12-30': {} }));
    saveRememberedActiveCustomerId('user-a', 'cust-123');
    mockLocal.setItem(`${ACCOUNT_SESSION_CACHE_PREFIX}temp_token`, 'abc');

    expect(loadRememberedActiveCustomerId('user-a')).toBe('cust-123');
    expect(getAppAuthRedirectUrl()).toBe('https://ultracolostrum.com/cong-cu-dinh-duong/');

    clearAccountSessionCaches();

    expect(loadRememberedActiveCustomerId('user-a')).toBeNull();
    expect(mockLocal.getItem(`${ACCOUNT_SESSION_CACHE_PREFIX}temp_token`)).toBeNull();
    // Guest Mode LocalStorage remains untouched!
    expect(mockLocal.getItem('lyna_nutrition_profile_v1')).toContain('Guest User');
    expect(mockLocal.getItem(STORAGE_KEYS_V2.DIARIES)).not.toBeNull();
  });

  it('3. Classifies auth session expiry, network offline errors, and translates auth errors clearly', () => {
    expect(isAuthSessionError({ status: 401, message: 'JWT expired' })).toBe(true);
    expect(isAuthSessionError({ code: 'PGRST301', message: 'Invalid JWT' })).toBe(true);
    expect(isAuthSessionError({ message: 'duplicate key value' })).toBe(false);

    expect(isNetworkOfflineError(new TypeError('Failed to fetch'))).toBe(true);
    expect(translateSupabaseAuthError(new Error('Invalid login credentials'))).toContain(
      'không chính xác'
    );
    expect(translateSupabaseAuthError(new Error('Email not confirmed'))).toContain('chưa được xác thực');
  });

  it('4. Detects LocalStorage data read-only, parses JSON purely without mutating LocalStorage, and deduplicates on merge', () => {
    const mockLocal = createMemoryStorage();
    (globalThis as unknown as { window: unknown }).window = {
      localStorage: mockLocal,
      sessionStorage: createMemoryStorage(),
      location: { origin: 'http://localhost:5173', pathname: '/' },
    };

    const sample = makeSampleBundle('Nguyễn Văn A');
    mockLocal.setItem('lyna_nutrition_profile_v1', JSON.stringify(sample.profile));
    mockLocal.setItem(STORAGE_KEYS_V2.DIARIES, JSON.stringify(sample.diaries));
    mockLocal.setItem(STORAGE_KEYS_V2.HYDRATION_LOGS, JSON.stringify(sample.hydrationLogs));
    mockLocal.setItem(STORAGE_KEYS_V2.WEIGHT_LOGS, JSON.stringify(sample.weightLogs));

    const detected = detectLegacyLocalStorageData();
    expect(detected.hasMeaningfulData).toBe(true);
    expect(detected.diaryDaysCount).toBe(1);
    expect(detected.diaryItemsCount).toBe(2);
    expect(detected.hydrationEntriesCount).toBe(1);
    expect(detected.weightLogsCount).toBe(1);

    // Pure JSON parse must NOT overwrite LocalStorage
    const snapshotBefore = mockLocal.getItem('lyna_nutrition_profile_v1');
    const parsed = parseBackupJsonPure(detected.rawJsonBackup);
    expect(parsed.ok).toBe(true);
    expect(parsed.bundle?.profile.name).toBe('Nguyễn Văn A');
    expect(mockLocal.getItem('lyna_nutrition_profile_v1')).toBe(snapshotBefore);

    // Corrupt JSON fails gracefully without touching LocalStorage
    expect(parseBackupJsonPure('{corrupt').ok).toBe(false);
    expect(mockLocal.getItem('lyna_nutrition_profile_v1')).toBe(snapshotBefore);

    // Merging the exact same bundle into itself deduplicates 100% of items, hydration & weight logs!
    const { merged, stats } = mergeWorkspaceBundlesDeduplicated(sample, parsed.bundle!, {
      overwriteProfile: false,
      overwriteMealPlan: false,
    });
    expect(stats.diaryItemsAdded).toBe(0);
    expect(stats.diaryItemsSkippedDuplicate).toBe(2);
    expect(stats.hydrationEntriesAdded).toBe(0);
    expect(stats.hydrationEntriesSkippedDuplicate).toBe(1);
    expect(stats.weightLogsAdded).toBe(0);
    expect(stats.weightLogsSkippedDuplicate).toBe(1);
    expect(merged.weightLogs).toHaveLength(1);
  });

  it('5. Extracts canonical Lyna product_logs rows (Colostrum + Omega-3 S2) accurately', () => {
    const sample = makeSampleBundle('Khách Lyna');
    const rows = extractLynaProductLogRows('cust-uuid-1', sample.diaries, sample.mealPlan);
    expect(rows).toHaveLength(2);

    const col = rows.find((r) => r.product_id === 'lyna-ultra-colostrum');
    expect(col).toBeDefined();
    expect(col?.servings).toBe(1.5);
    expect(col?.powder_grams).toBe(15);
    expect(col?.mixing_water_ml).toBe(150);

    const s2 = rows.find((r) => r.product_id === 'lyna-nordic-seal-omega3-s2');
    expect(s2).toBeDefined();
    expect(s2?.servings).toBe(2);
    expect(s2?.dha_plus_epa_mg).toBe(1300);
  });

  it('6. Builds clean default workspace bundle preserving pediatric ageExtraMonths and allergies', () => {
    const input: CustomerFormInput = {
      fullName: 'Bé An',
      isSelf: false,
      trackingStatus: 'active',
      consentConfirmed: true,
      age: 7,
      ageExtraMonths: 4,
      biologicalSex: 'female',
      heightCm: 122,
      weightKg: 23,
      targetWeightKg: 23,
      activityLevel: 'moderate',
      workoutsPerWeek: 3,
      goal: 'maintain',
      specialCondition: 'none',
      dietaryPreferences: ['egg_allergy', 'nut_allergy'],
      excludedFoodIds: [],
    };
    const bundle = buildDefaultWorkspaceBundleForCustomer('cust-kid-1', input);
    expect(bundle.profile.age).toBe(7);
    expect(bundle.profile.ageExtraMonths).toBe(4);
    expect(bundle.preferences.dietaryPreferences).toEqual(['egg_allergy', 'nut_allergy']);
  });

  it('7. Verifies SQL migrations enforce RLS on all 12 tables, revoke anon, block owner_id/customer_id tampering, and zero secrets in repo', () => {
    const coreSql = coreSchemaSql;
    const rlsSql = rlsSecuritySql;
    const envExample = envExampleText;
    const gitignore = gitignoreText;

    const requiredTables = [
      'profiles',
      'customers',
      'customer_profiles',
      'body_measurements',
      'nutrition_goals',
      'food_diary_entries',
      'hydration_logs',
      'meal_plans',
      'meal_plan_items',
      'product_logs',
      'customer_notes',
      'consent_records',
    ];

    for (const tbl of requiredTables) {
      expect(coreSql).toContain(`create table if not exists public.${tbl}`);
      expect(rlsSql).toContain(`alter table public.${tbl} enable row level security;`);
    }

    expect(rlsSql).toContain('from public, anon;');
    expect(rlsSql).toContain('(select auth.uid())');
    expect(rlsSql).toContain('Unauthorized mutation of customer owner_id is forbidden');
    expect(rlsSql).toContain('Unauthorized mutation of customer_id is forbidden');
    expect(rlsSql).toContain('meal_plan_items.customer_id must match meal_plans.customer_id');

    // Env & secrets hygiene
    expect(envExample).toContain('VITE_SUPABASE_URL=');
    expect(envExample).toContain('VITE_SUPABASE_PUBLISHABLE_KEY=');
    expect(envExample).not.toContain('sb_secret_');
    expect(envExample).not.toContain('service_role');
    expect(envExample).not.toContain('isbeshqksynvjflwrlec');
    expect(gitignore).toContain('.env');
    expect(gitignore).toContain('!.env.example');
  });

  it('8. Renders DashboardLayout backward-compatibly with Khách hàng của tôi nav & optional slots', () => {
    const html = renderToStaticMarkup(
      React.createElement(DashboardLayout, {
        activeTab: 'customers',
        onSelectTab: () => {},
        onCopySummary: async () => true,
        onPrint: () => {},
        exportDisabled: false,
        onReset: () => {},
        topBannerSlot: React.createElement('div', null, 'Đang quản lý hồ sơ: KH-0001'),
        children: React.createElement('div', null, 'Danh sách khách hàng'),
      })
    );
    expect(html).toContain('Khách hàng của tôi');
    expect(html).toContain('Đang quản lý hồ sơ: KH-0001');
  });
});
