import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { FoodNutritionDetailPanel } from '../components/explorer/FoodNutritionDetailPanel';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import { LYNA_PRODUCT_MAP, LYNA_PRODUCTS } from '../data/lynaProducts';
import {
  normalizeSearchPhrase,
  normalizeVietnamese,
  searchFoods,
  tokenizeSearchText,
} from '../lib/diary/search';
import {
  buildFoodNutritionDetail,
  filterAndSortExplorerFoods,
  mergeExplorerFoods,
} from '../lib/explorer/foodNutritionExplorer';
import {
  resolveDailyLynaAllowance,
  searchLynaProducts,
  validateLynaServingLimit,
} from '../lib/lyna/lynaProductEngine';
import { PortionsPage } from '../pages/PortionsPage';
import { CustomRecipe } from '../types/diary';
import { Food } from '../types/food';

function makeSyntheticFood(overrides: Partial<Food> & { id: string; name: string }): Food {
  return {
    englishName: undefined,
    aliases: [],
    category: 'meat_poultry',
    preparationState: 'cooked',
    nutrientsPer100g: {
      energyKcal: 150,
      proteinG: 20,
      carbohydrateG: 0,
      fatG: 5,
      fiberG: 0,
      totalSugarG: 0,
      sodiumMg: 60,
    },
    portions: [],
    source: 'Test',
    dataVersion: 'test',
    verificationStatus: 'official',
    isCustom: false,
    ...overrides,
  };
}

describe('v0.5.3/v0.5.4 – Food Search Fix (Vietnamese Word-Boundary & 7-Tier Relevance)', () => {
  // =========================================================================
  // 1. All 18 Mandatory Scenarios (Section 6) — synchronized in Diary & Explorer
  // =========================================================================
  it('Scenarios 01–04: ức gà luộc (accented, unaccented, uppercase, extra spaces) ranks Ức gà luộc #1 and excludes Gan vịt / Thịt ngan / Tiết ngan', () => {
    const variants = ['ức gà luộc', 'uc ga luoc', 'ỨC GÀ LUỘC', '  uc   ga   luoc  '];
    const baseline = searchFoods(FOOD_DATABASE_V2, { query: variants[0] });

    expect(baseline.length).toBeGreaterThan(0);
    expect(baseline[0].id).toBe('uc-ga-luoc-chin');
    expect(baseline[0].name).toBe('Ức gà bỏ da (luộc/hấp chín)');

    const forbiddenIds = [
      'vdd-7042002-gan-vit-luoc',
      'vdd-7090002-thit-ngan-luoc',
      'vdd-7123002-tiet-ngan-luoc',
    ];
    for (const q of variants) {
      const diaryHits = searchFoods(FOOD_DATABASE_V2, { query: q });
      const explorerHits = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
        searchQuery: q,
        selectedCategory: 'all',
        basisFilter: 'all',
        sortKey: null,
        sortDir: 'asc',
      });

      expect(diaryHits.map((f) => f.id)).toEqual(baseline.map((f) => f.id));
      expect(explorerHits.map((f) => f.id)).toEqual(baseline.map((f) => f.id));
      for (const badId of forbiddenIds) {
        expect(diaryHits.some((f) => f.id === badId)).toBe(false);
      }
    }
  });

  it('Scenarios 05–08: ức gà / uc ga / gà / gan vịt match at word boundaries without substring leaks (gà != gan)', () => {
    // 05 & 06: ức gà vs uc ga
    const ucGaVi = searchFoods(FOOD_DATABASE_V2, { query: 'ức gà' });
    const ucGaAscii = searchFoods(FOOD_DATABASE_V2, { query: 'uc ga' });
    expect(ucGaVi.map((f) => f.id)).toEqual(ucGaAscii.map((f) => f.id));
    expect(ucGaVi.length).toBeGreaterThanOrEqual(2);
    expect(ucGaVi.every((f) => normalizeVietnamese(f.name).includes('uc ga'))).toBe(true);
    expect(ucGaVi.some((f) => f.id === 'vdd-7042002-gan-vit-luoc')).toBe(false);
    expect(ucGaVi.some((f) => f.id === 'vdd-6005-bo-thuc-vat')).toBe(false);
    expect(ucGaVi.some((f) => f.id === 'vdd-4028-dua-gang-tuoi')).toBe(false);

    // 07: gà -> chicken items only, NEVER Gan bò / Gan vịt / Dưa gang / unrelated slug
    const gaHits = searchFoods(FOOD_DATABASE_V2, { query: 'gà' });
    expect(gaHits.length).toBeGreaterThan(20);
    expect(gaHits[0].name.toLowerCase().startsWith('gà')).toBe(true);
    expect(gaHits.some((f) => f.id === 'vdd-7039-gan-bo-tuoi')).toBe(false);
    expect(gaHits.some((f) => f.id === 'vdd-7042002-gan-vit-luoc')).toBe(false);
    expect(gaHits.some((f) => f.id === 'vdd-4028-dua-gang-tuoi')).toBe(false);
    expect(gaHits.some((f) => f.id === 'vdd-5045-qua-trung-ga-tuoi')).toBe(false);

    // 08: gan vịt -> exact duck liver items, NEVER Trứng vịt rán (fuzzy "ran" != "gan")
    const ganVitHits = searchFoods(FOOD_DATABASE_V2, { query: 'gan vịt' });
    expect(ganVitHits.map((f) => f.id)).toContain('vdd-7042002-gan-vit-luoc');
    expect(ganVitHits.map((f) => f.id)).toContain('vdd-7042-gan-vit-tuoi');
    expect(ganVitHits.some((f) => f.id === 'vdd-dish-vpf-000381-trung-vit-ran')).toBe(false);
    expect(ganVitHits.length).toBe(2);
  });

  it('Scenarios 09–14: gao song, com te, sua chua khong duong, banh pho tuoi, dau hu (synonym), thit bo', () => {
    // 09: gao song
    const gaoSong = searchFoods(FOOD_DATABASE_V2, { query: 'gao song' });
    expect(gaoSong.length).toBeGreaterThan(0);
    expect(gaoSong[0].id).toBe('gao-te-song');
    expect(gaoSong.every((f) => normalizeVietnamese(f.name).includes('gao'))).toBe(true);

    // 10: com te -> only cơm tẻ / cơm trắng (gạo tẻ), no bánh bao / bánh mỳ / bánh sô cô la
    const comTe = searchFoods(FOOD_DATABASE_V2, { query: 'com te' });
    expect(comTe.map((f) => f.id)).toContain('vdd-dish-vpf-000001-com-te-lung-bat');
    expect(comTe.map((f) => f.id)).toContain('vdd-dish-vpf-000006-com-te-mieng-bat');
    expect(comTe.map((f) => f.id)).toContain('com-trang');
    expect(comTe.some((f) => f.id === 'vdd-15001-banh-bao-chien-co-nhan')).toBe(false);
    expect(comTe.some((f) => f.id === 'vdd-12009-banh-so-co-la')).toBe(false);

    // 11: sua chua khong duong
    const sckd = searchFoods(FOOD_DATABASE_V2, { query: 'sua chua khong duong' });
    expect(sckd.length).toBeGreaterThanOrEqual(4);
    expect(sckd.every((f) => normalizeVietnamese(f.name).includes('khong duong'))).toBe(true);
    expect(sckd.some((f) => f.id === 'sua-chua-khong-duong')).toBe(true);

    // 12: banh pho tuoi
    const bpt = searchFoods(FOOD_DATABASE_V2, { query: 'banh pho tuoi' });
    expect(bpt.length).toBeGreaterThanOrEqual(1);
    expect(bpt[0].id).toBe('banh-pho-tuoi');

    // 13: dau hu -> prioritizes Đậu hũ, also finds Đậu phụ via synonym/alias, excludes Dầu đậu nành / Dầu thực vật
    const dauHu = searchFoods(FOOD_DATABASE_V2, { query: 'dau hu' });
    expect(dauHu[0].id).toBe('dau-hu-chien');
    expect(dauHu.some((f) => f.id === 'dau-phu-trang')).toBe(true);
    expect(dauHu.some((f) => f.id === 'vdd-3025-dau-phu-song')).toBe(true);
    expect(dauHu.some((f) => f.id === 'vdd-3025002-dau-phu-luoc')).toBe(true);
    expect(dauHu.some((f) => f.id === 'dau-dau-nanh')).toBe(false);
    expect(dauHu.some((f) => f.id === 'vdd-dish-vpf-000487-dau-thuc-vat')).toBe(false);

    // 14: thit bo & thịt bò — check ENTIRE result list (zero false positives)
    const thitBoAccented = searchFoods(FOOD_DATABASE_V2, { query: 'thịt bò' });
    const thitBoAscii = searchFoods(FOOD_DATABASE_V2, { query: 'thit bo' });
    expect(thitBoAccented.length).toBeGreaterThan(20);
    expect(thitBoAscii.map((f) => f.id)).toEqual(thitBoAccented.map((f) => f.id));
    expect(
      thitBoAccented.every((f) => f.name.toLowerCase().includes('thịt bò'))
    ).toBe(true);
    expect(
      thitBoAscii.every((f) => f.name.toLowerCase().includes('thịt bò'))
    ).toBe(true);
    const forbiddenBeefIds = [
      'vdd-7007-thit-bo-cau-ca-con-non-ra-rang-tuoi',
      'thit-vit-bo-da-chin',
      'vdd-dish-vpf-000131-muc-ong-nhoi-thit-chien-bo',
      'qua-bo-tuoi',
    ];
    for (const badId of forbiddenBeefIds) {
      expect(thitBoAccented.some((f) => f.id === badId)).toBe(false);
      expect(thitBoAscii.some((f) => f.id === badId)).toBe(false);
    }
  });

  it('Scenarios 15–18: partial last token (uc ga luo), reordered words (luoc uc ga), English name (chicken breast), and no-match (xyz123456)', () => {
    // 15: typing in progress (last token >= 3 chars)
    const partial = searchFoods(FOOD_DATABASE_V2, { query: 'uc ga luo' });
    expect(partial.length).toBe(1);
    expect(partial[0].id).toBe('uc-ga-luoc-chin');

    // 16: different word order
    const reordered = searchFoods(FOOD_DATABASE_V2, { query: 'luoc uc ga' });
    expect(reordered.length).toBe(1);
    expect(reordered[0].id).toBe('uc-ga-luoc-chin');

    // 17: English name
    const enHits = searchFoods(FOOD_DATABASE_V2, { query: 'chicken breast' });
    expect(enHits.length).toBeGreaterThanOrEqual(2);
    expect(enHits.some((f) => f.id === 'uc-ga-luoc-chin')).toBe(true);
    expect(enHits.some((f) => f.id === 'uc-ga-bo-da-song')).toBe(true);

    // 18: nonexistent query
    const none = searchFoods(FOOD_DATABASE_V2, { query: 'xyz123456' });
    expect(none).toHaveLength(0);
  });

  // =========================================================================
  // 2. Normalization, 7-Tier Priority Order, Cross-Field Guard & Favorite Guard
  // =========================================================================
  it('enforces the exact 7-tier relevance hierarchy and blocks cross-field VI+EN contamination', () => {
    const syntheticCatalog: Food[] = [
      // Tier 1: Exact full Vietnamese name
      makeSyntheticFood({ id: 't1', name: 'Ức gà luộc' }),
      // Tier 2: Exact contiguous phrase in Vietnamese name
      makeSyntheticFood({ id: 't2', name: 'Món ức gà luộc sốt mè' }),
      // Tier 3: All words in Vietnamese name, same order (non-contiguous)
      makeSyntheticFood({ id: 't3', name: 'Ức gà bỏ da (luộc/hấp chín)' }),
      // Tier 4: All words in Vietnamese name, different order
      makeSyntheticFood({ id: 't4', name: 'Luộc chín ức gà thả vườn' }),
      // Tier 5: Alias match only
      makeSyntheticFood({ id: 't5', name: 'Thịt trắng gia cầm', aliases: ['uc ga luoc'] }),
      // Tier 6: English name match only (tested separately below)
      makeSyntheticFood({
        id: 't6-en',
        name: 'Món Âu đặc biệt',
        englishName: 'Boiled chicken breast',
      }),
      // Cross-field trap: Vietnamese "Gan vịt, luộc" + English "Duck liver, boiled"
      makeSyntheticFood({
        id: 'trap-cross-field',
        name: 'Gan vịt, luộc',
        englishName: 'Duck liver, boiled',
        aliases: ['gan vit, luoc', 'duck liver, boiled'],
      }),
      // Cross-field trap 2: half in Vietnamese name, half in English name
      makeSyntheticFood({
        id: 'trap-split-vi-en',
        name: 'Ức vịt luộc',
        englishName: 'Duck ga fillet',
      }),
    ];

    const ranked = searchFoods(syntheticCatalog, {
      query: 'uc ga luoc',
      // Even if lower-tier items and traps are marked as favorite & recent, Tier 1–5 order MUST hold!
      favoriteIds: ['t5', 't4', 'trap-cross-field'],
      recentIds: ['t5', 't4', 'trap-cross-field'],
    });

    expect(ranked.map((f) => f.id)).toEqual(['t1', 't2', 't3', 't4', 't5']);
    expect(ranked.some((f) => f.id === 'trap-cross-field')).toBe(false);
    expect(ranked.some((f) => f.id === 'trap-split-vi-en')).toBe(false);

    // Tier 5 alias beats Tier 6 English name on a shared token query
    const tier5vs6 = searchFoods(
      [
        makeSyntheticFood({ id: 'en-only', name: 'Thịt gà', englishName: 'Chicken breast' }),
        makeSyntheticFood({
          id: 'alias-match',
          name: 'Lườn gà',
          aliases: ['chicken breast'],
        }),
      ],
      { query: 'chicken breast', favoriteIds: ['en-only'], recentIds: ['en-only'] }
    );
    expect(tier5vs6.map((f) => f.id)).toEqual(['alias-match', 'en-only']);

    // Normalization handles đ/Đ, punctuation, slashes, parens, hyphens, extra spaces
    expect(normalizeSearchPhrase('  Đậu phụ, (luộc/hấp) - không đường  ')).toBe(
      'dau phu luoc hap khong duong'
    );
    expect(tokenizeSearchText('Ức gà bỏ da (luộc/hấp chín)')).toEqual([
      'uc',
      'ga',
      'bo',
      'da',
      'luoc',
      'hap',
      'chin',
    ]);
  });

  // =========================================================================
  // 3. Strict Fuzzy Search Guards (Section 5.3)
  // =========================================================================
  it('blocks fuzzy search on short 1–3 char tokens while supporting genuine typos on 4+ char words as fallback', () => {
    // 1–2 char nonsense never triggers fuzzy matches
    expect(searchFoods(FOOD_DATABASE_V2, { query: 'zq' })).toHaveLength(0);
    expect(searchFoods(FOOD_DATABASE_V2, { query: 'x' })).toHaveLength(0);
    // 3-char word typo does not pull unrelated 3-char words
    expect(searchFoods(FOOD_DATABASE_V2, { query: 'zax' })).toHaveLength(0);

    // Genuine 1-char typo on 4+ char token works via Tier 7 fallback when exact match count is 0
    const typo1 = searchFoods(FOOD_DATABASE_V2, { query: 'uc ga luok' });
    expect(typo1.length).toBeGreaterThan(0);
    expect(typo1[0].id).toBe('uc-ga-luoc-chin');

    const typo2 = searchFoods(FOOD_DATABASE_V2, { query: 'sua chua khong duog' });
    expect(typo2.some((f) => f.id === 'sua-chua-khong-duong')).toBe(true);

    const typoEn = searchFoods(FOOD_DATABASE_V2, { query: 'chiken breast' });
    expect(typoEn.some((f) => f.id === 'uc-ga-luoc-chin')).toBe(true);
  });

  // =========================================================================
  // 4. Regression Checks (Section 7): 1,323 foods, filters, sorting, recipes, Lyna products, perf
  // =========================================================================
  it('preserves 1,323 unique foods, Explorer filters/sorts, custom recipes, and Lyna product search by name & code', () => {
    // Catalog integrity: exactly 1,323 unique foods
    expect(FOOD_DATABASE_V2.length).toBe(1323);
    const uniqueIds = new Set(FOOD_DATABASE_V2.map((f) => f.id));
    expect(uniqueIds.size).toBe(1323);

    // User-chosen sort order is respected in Explorer even with a search query
    const sortedByKcalDesc = filterAndSortExplorerFoods(FOOD_DATABASE_V2, {
      searchQuery: 'thit bo',
      selectedCategory: 'all',
      basisFilter: 'per_100g',
      sortKey: 'energyKcal',
      sortDir: 'desc',
    });
    expect(sortedByKcalDesc.length).toBeGreaterThan(5);
    for (let i = 1; i < sortedByKcalDesc.length; i++) {
      const prev = sortedByKcalDesc[i - 1].nutrientsPer100g.energyKcal ?? -1;
      const curr = sortedByKcalDesc[i].nutrientsPer100g.energyKcal ?? -1;
      expect(prev).toBeGreaterThanOrEqual(curr);
    }

    // Custom recipe remains searchable in Explorer
    const customRecipe: CustomRecipe = {
      id: 'rec-uc-ga-salad',
      name: 'Salad ức gà áp chảo nhà làm',
      servings: 2,
      ingredients: [
        {
          id: 'ing-1',
          foodId: 'uc-ga-luoc-chin',
          foodName: 'Ức gà bỏ da (luộc/hấp chín)',
          weightG: 200,
          nutrientsPer100g: {
            energyKcal: 165,
            proteinG: 31,
            carbohydrateG: 0,
            fatG: 3.6,
            fiberG: 0,
            totalSugarG: 0,
            sodiumMg: 74,
          },
        },
      ],
      totalCookedWeightG: 200,
      totalNutrients: {
        energyKcal: 330,
        proteinG: 62,
        carbohydrateG: 0,
        fatG: 7.2,
        fiberG: 0,
        totalSugarG: 0,
        sodiumMg: 148,
      },
      perServingNutrients: {
        energyKcal: 165,
        proteinG: 31,
        carbohydrateG: 0,
        fatG: 3.6,
        fiberG: 0,
        totalSugarG: 0,
        sodiumMg: 74,
      },
      isEstimated: false,
      createdAt: '2026-12-28T00:00:00Z',
      updatedAt: '2026-12-28T00:00:00Z',
    };
    const merged = mergeExplorerFoods(FOOD_DATABASE_V2, [customRecipe]);
    const recipeHits = filterAndSortExplorerFoods(merged, {
      searchQuery: 'salad uc ga',
      selectedCategory: 'all',
      basisFilter: 'all',
      sortKey: null,
      sortDir: 'asc',
    });
    expect(recipeHits.length).toBeGreaterThan(0);
    expect(recipeHits[0].id).toBe('recipe_rec-uc-ga-salad');

    // Lyna products remain searchable by Vietnamese/English name AND product code/ID
    // using the REAL application catalog (mergeExplorerFoods + LYNA_PRODUCTS + searchLynaProducts)
    const realExplorerCatalog = mergeExplorerFoods(FOOD_DATABASE_V2, [], LYNA_PRODUCTS);
    expect(realExplorerCatalog.length).toBe(FOOD_DATABASE_V2.length + LYNA_PRODUCTS.length);

    const lynaQueries: Array<{ q: string; expectedId: string }> = [
      { q: 'S2', expectedId: 'lyna-nordic-seal-omega3-s2' },
      { q: 'S3', expectedId: 'lyna-nordic-seal-omega3-s3' },
      { q: 'Ultra Colostrum', expectedId: 'lyna-ultra-colostrum' },
      { q: 'Nordic Seal Omega-3 S2', expectedId: 'lyna-nordic-seal-omega3-s2' },
      { q: 'Nordic Seal Omega-3 S3', expectedId: 'lyna-nordic-seal-omega3-s3' },
      { q: 'Sữa Non Ultra Colostrum', expectedId: 'lyna-ultra-colostrum' },
      { q: 'lyna-nordic-seal-omega3-s2', expectedId: 'lyna-nordic-seal-omega3-s2' },
      { q: 'lyna-nordic-seal-omega3-s3', expectedId: 'lyna-nordic-seal-omega3-s3' },
      { q: 'lyna-ultra-colostrum', expectedId: 'lyna-ultra-colostrum' },
    ];

    for (const { q, expectedId } of lynaQueries) {
      const explorerHits = filterAndSortExplorerFoods(realExplorerCatalog, {
        searchQuery: q,
        selectedCategory: 'all',
        basisFilter: 'all',
        sortKey: null,
        sortDir: 'asc',
      });
      expect(explorerHits.length, `Explorer query "${q}"`).toBeGreaterThan(0);
      expect(explorerHits[0].id, `Explorer top hit for "${q}"`).toBe(expectedId);

      const diaryLynaHits = searchLynaProducts(LYNA_PRODUCTS, q);
      expect(diaryLynaHits.length, `Diary Lyna query "${q}"`).toBeGreaterThan(0);
      expect(diaryLynaHits[0].id, `Diary Lyna top hit for "${q}"`).toBe(expectedId);
    }

    // Regular food queries must NOT return Lyna products
    for (const foodQ of ['ức gà luộc', 'thịt bò', 'thit bo', 'xyz123456']) {
      expect(searchLynaProducts(LYNA_PRODUCTS, foodQ)).toHaveLength(0);
    }

    // Explorer detail & PortionsPage UI clearly distinguish Lyna products
    const s2Food = realExplorerCatalog.find((f) => f.id === 'lyna-nordic-seal-omega3-s2')!;
    const s2Detail = buildFoodNutritionDetail(s2Food);
    expect(s2Detail.lynaProduct?.id).toBe('lyna-nordic-seal-omega3-s2');
    expect(s2Detail.categoryLabel).toBe('Sản phẩm Lyna');
    expect(s2Detail.verificationBadge?.label).toBe('Sản phẩm Lyna chính thức');
    expect(
      s2Detail.optionalGroups
        .flatMap((g) => g.items)
        .find((i) => i.id === 'dhaPlusEpaMg')?.value
    ).toBe(1300);

    const detailHtml = renderToStaticMarkup(
      React.createElement(FoodNutritionDetailPanel, { detail: s2Detail })
    );
    expect(detailHtml).toContain('Sản phẩm Lyna');
    expect(detailHtml).toContain('explorer-lyna-guidance');
    expect(detailHtml).toContain('1.300');

    const portionsHtml = renderToStaticMarkup(React.createElement(PortionsPage));
    expect(portionsHtml).toContain('explorer-lyna-badge-lyna-ultra-colostrum');
    expect(portionsHtml).toContain('explorer-lyna-badge-lyna-nordic-seal-omega3-s2');
    expect(portionsHtml).toContain('explorer-lyna-badge-lyna-nordic-seal-omega3-s3');
  });

  // =========================================================================
  // 5. Full-list Diacritic Precision & Explorer/Diary Sync + Lyna Rule Enforcement
  // =========================================================================
  it('distinguishes Vietnamese diacritics accurately across full result lists and keeps Explorer & Diary synchronized', () => {
    // 1. All 4 previously false-matched foods still remain findable by their own true keywords
    expect(
      searchFoods(FOOD_DATABASE_V2, { query: 'bồ câu' }).some(
        (f) => f.id === 'vdd-7007-thit-bo-cau-ca-con-non-ra-rang-tuoi'
      )
    ).toBe(true);
    expect(
      searchFoods(FOOD_DATABASE_V2, { query: 'bo cau' }).some(
        (f) => f.id === 'vdd-7007-thit-bo-cau-ca-con-non-ra-rang-tuoi'
      )
    ).toBe(true);
    expect(
      searchFoods(FOOD_DATABASE_V2, { query: 'thịt vịt' }).some(
        (f) => f.id === 'thit-vit-bo-da-chin'
      )
    ).toBe(true);
    expect(
      searchFoods(FOOD_DATABASE_V2, { query: 'quả bơ' }).some((f) => f.id === 'qua-bo-tuoi')
    ).toBe(true);
    expect(
      searchFoods(FOOD_DATABASE_V2, { query: 'mực' }).some(
        (f) => f.id === 'vdd-dish-vpf-000131-muc-ong-nhoi-thit-chien-bo'
      )
    ).toBe(true);

    // 2. Accented single-word homographs never cross diacritics (cá != cà, bò != bơ)
    const caFish = searchFoods(FOOD_DATABASE_V2, { query: 'cá' });
    expect(caFish.length).toBeGreaterThan(50);
    expect(caFish.some((f) => f.name.toLowerCase().startsWith('cà '))).toBe(false);

    const boBeef = searchFoods(FOOD_DATABASE_V2, { query: 'bò' });
    expect(boBeef.length).toBeGreaterThan(40);
    expect(boBeef.some((f) => f.id === 'qua-bo-tuoi')).toBe(false);
    expect(boBeef.some((f) => f.id === 'vdd-6005-bo-thuc-vat')).toBe(false);

    // 3. Explorer & Diary return identical results & exact order (respecting Diary's 40-item display cap)
    const realExplorerCatalog = mergeExplorerFoods(FOOD_DATABASE_V2, [], LYNA_PRODUCTS);
    for (const q of ['thịt bò', 'thit bo', 'ức gà luộc', 'uc ga luoc', 'dau hu', 'gà']) {
      const explorerFoodHits = filterAndSortExplorerFoods(realExplorerCatalog, {
        searchQuery: q,
        selectedCategory: 'all',
        basisFilter: 'all',
        sortKey: null,
        sortDir: 'asc',
      });
      const diaryFoodHits = searchFoods(FOOD_DATABASE_V2, { query: q }).slice(0, 40);
      expect(explorerFoodHits.slice(0, 40).map((f) => f.id), `Sync for "${q}"`).toEqual(
        diaryFoodHits.map((f) => f.id)
      );
    }

    // 4. Lyna dose & age rules remain strictly enforced (age < 12 blocked, 12-17 max 1/day, >=18 max 2/day & split allowed)
    const s2 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s2'];
    const s3 = LYNA_PRODUCT_MAP['lyna-nordic-seal-omega3-s3'];
    for (const prod of [s2, s3]) {
      // Age 10 (< 12): blocked
      const allow10 = resolveDailyLynaAllowance(prod, 10, 0, 0);
      expect(allow10.eligibleByAge).toBe(false);
      expect(
        validateLynaServingLimit({
          product: prod,
          age: 10,
          requestedServings: 1,
          combinedUsedToday: 0,
        }).ok
      ).toBe(false);

      // Age 15 (12-17): max 1 capsule/day, no split to 2
      const allow15 = resolveDailyLynaAllowance(prod, 15, 0, 0);
      expect(allow15.eligibleByAge).toBe(true);
      expect(allow15.maxDailyServings).toBe(1);
      expect(allow15.perDoseServings).toBe(1);
      expect(
        validateLynaServingLimit({
          product: prod,
          age: 15,
          requestedServings: 1,
          combinedUsedToday: 0,
          combinedUsedInMeal: 0,
        }).ok
      ).toBe(true);
      expect(
        validateLynaServingLimit({
          product: prod,
          age: 15,
          requestedServings: 2,
          combinedUsedToday: 0,
          combinedUsedInMeal: 0,
        }).ok
      ).toBe(false);
      expect(
        validateLynaServingLimit({
          product: prod,
          age: 15,
          requestedServings: 1,
          combinedUsedToday: 1,
          combinedUsedInMeal: 0,
        }).ok
      ).toBe(false);

      // Age 25 (>= 18): 2/day in 1 meal OR split 1+1 across 2 meals; 3rd capsule blocked
      expect(
        validateLynaServingLimit({
          product: prod,
          age: 25,
          requestedServings: 2,
          combinedUsedToday: 0,
          combinedUsedInMeal: 0,
        }).ok
      ).toBe(true);
      expect(
        validateLynaServingLimit({
          product: prod,
          age: 25,
          requestedServings: 1,
          combinedUsedToday: 1,
          combinedUsedInMeal: 0,
        }).ok
      ).toBe(true);
      expect(
        validateLynaServingLimit({
          product: prod,
          age: 25,
          requestedServings: 1,
          combinedUsedToday: 2,
          combinedUsedInMeal: 0,
        }).ok
      ).toBe(false);
    }
  });
});
