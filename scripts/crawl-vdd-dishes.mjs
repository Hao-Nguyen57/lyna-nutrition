#!/usr/bin/env node
/**
 * Crawl raw prepared dish nutrition data from National Institute of Nutrition (Vietnam)
 * Source page: https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-mon-an
 *
 * Usage:
 *   node scripts/crawl-vdd-dishes.mjs
 *   node scripts/crawl-vdd-dishes.mjs --out scripts/output/vdd-dishes-raw.json --page-size 100 --delay 300
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = 'https://viendinhduong.vn';
const SOURCE_PAGE_URL = `${BASE_URL}/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-mon-an`;
const DISH_DATA_API = `${BASE_URL}/api/fe/tool/getPageFoodData`;
const REGIONS_API = `${BASE_URL}/api/fe/food/regions`;
const CATEGORIES_API = `${BASE_URL}/api/fe/tool/apiGetListFoodCategory`;

const DEFAULT_OUT_PATH = 'scripts/output/vdd-dishes-raw.json';
const DEFAULT_PAGE_SIZE = 100;
const DEFAULT_DELAY_MS = 300;
const DEFAULT_RETRIES = 3;
const REQUEST_TIMEOUT_MS = 20000;

function parseArgs(argv) {
  const opts = {
    out: DEFAULT_OUT_PATH,
    pageSize: DEFAULT_PAGE_SIZE,
    delayMs: DEFAULT_DELAY_MS,
    retries: DEFAULT_RETRIES,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--out' && argv[i + 1]) {
      opts.out = argv[++i];
    } else if (arg === '--page-size' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isInteger(n) && n > 0 && n <= 500) opts.pageSize = n;
    } else if (arg === '--delay' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isFinite(n) && n >= 0) opts.delayMs = n;
    } else if (arg === '--retries' && argv[i + 1]) {
      const n = Number(argv[++i]);
      if (Number.isInteger(n) && n >= 1 && n <= 10) opts.retries = n;
    } else if (arg === '--help' || arg === '-h') {
      console.log(
        [
          'Crawl raw prepared dish nutrition data from viendinhduong.vn',
          '',
          'Options:',
          `  --out <path>        Output JSON file path (default: ${DEFAULT_OUT_PATH})`,
          `  --page-size <n>     Items per page (default: ${DEFAULT_PAGE_SIZE})`,
          `  --delay <ms>        Delay between requests in ms (default: ${DEFAULT_DELAY_MS})`,
          `  --retries <n>       Max retries per request (default: ${DEFAULT_RETRIES})`,
        ].join('\n'),
      );
      process.exit(0);
    }
  }

  return opts;
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchJsonWithRetry(url, { retries = DEFAULT_RETRIES } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          'User-Agent': 'LynaNutritionDataResearch/1.0 (+https://viendinhduong.vn)',
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }

      return await res.json();
    } catch (err) {
      lastError = err;
      if (attempt < retries) {
        const backoff = 500 * Math.pow(2, attempt - 1);
        console.warn(`  [retry ${attempt}/${retries}] ${url} failed (${err.message}); waiting ${backoff}ms...`);
        await sleep(backoff);
      }
    } finally {
      clearTimeout(timer);
    }
  }
  throw new Error(`Failed to fetch ${url} after ${retries} attempts: ${lastError?.message ?? lastError}`);
}

function buildSummary(dishes, regions, apiTotal) {
  const regionMap = new Map(
    (Array.isArray(regions) ? regions : []).map((r) => [r.id ?? r._id, r]),
  );
  const regionCounts = new Map();
  const categoryCounts = new Map();
  const nutrientStats = new Map();
  const duplicateIds = [];
  const duplicateCodes = [];
  const seenIds = new Set();
  const seenCodes = new Set();

  let missingCode = 0;
  let missingNameVi = 0;
  let missingEnergy = 0;
  let withImage = 0;
  let withDescription = 0;

  for (const item of dishes) {
    if (item._id) {
      if (seenIds.has(item._id)) duplicateIds.push(item._id);
      seenIds.add(item._id);
    }
    if (item.code != null && String(item.code).trim() !== '') {
      const code = String(item.code).trim();
      if (seenCodes.has(code)) duplicateCodes.push(code);
      seenCodes.add(code);
    } else {
      missingCode += 1;
    }

    if (!item.name_vi || String(item.name_vi).trim() === '') missingNameVi += 1;
    if (item.total_energy === null || item.total_energy === undefined || item.total_energy === '') {
      missingEnergy += 1;
    }
    if (item.image && String(item.image).trim() !== '') withImage += 1;
    if (item.description && String(item.description).trim() !== '') withDescription += 1;

    const reg = regionMap.get(item.food_area_id);
    const regLabel = reg ? `${reg.name_vi} [${reg.code}]` : (item.food_area_id || '(Không rõ vùng)');
    regionCounts.set(regLabel, (regionCounts.get(regLabel) ?? 0) + 1);

    const catKey = item.category_name || '(Không phân loại)';
    categoryCounts.set(catKey, (categoryCounts.get(catKey) ?? 0) + 1);

    const components = Array.isArray(item.nutritional_components) ? item.nutritional_components : [];
    for (const c of components) {
      const key = c.key || c.nameEn || c.name || 'unknown';
      let entry = nutrientStats.get(key);
      if (!entry) {
        entry = {
          key,
          name: c.name ?? null,
          nameEn: c.nameEn ?? null,
          units: new Set(),
          countPresent: 0,
          countNumeric: 0,
          countZero: 0,
          countNullOrEmpty: 0,
        };
        nutrientStats.set(key, entry);
      }
      entry.countPresent += 1;
      if (c.unit_name) entry.units.add(c.unit_name);
      const val = c.amount;
      if (val === null || val === undefined || val === '') {
        entry.countNullOrEmpty += 1;
      } else if (typeof val === 'number' && Number.isFinite(val)) {
        entry.countNumeric += 1;
        if (val === 0) entry.countZero += 1;
      }
    }
  }

  return {
    apiTotal,
    fetchedCount: dishes.length,
    uniqueIds: seenIds.size,
    duplicateIds,
    uniqueCodes: seenCodes.size,
    duplicateCodes,
    missingCode,
    missingNameVi,
    missingEnergy,
    withImage,
    withDescription,
    regions: Array.from(regionCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    categories: Array.from(categoryCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    nutrients: Array.from(nutrientStats.values())
      .map((entry) => ({
        key: entry.key,
        name: entry.name,
        nameEn: entry.nameEn,
        units: Array.from(entry.units),
        countPresent: entry.countPresent,
        countNumeric: entry.countNumeric,
        countZero: entry.countZero,
        countNullOrEmpty: entry.countNullOrEmpty,
        coveragePct: dishes.length > 0 ? Number(((entry.countNumeric / dishes.length) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.countNumeric - a.countNumeric),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const startedAt = new Date().toISOString();

  console.log('=== Crawl Món ăn – Viện Dinh dưỡng Quốc gia (viendinhduong.vn) ===');
  console.log(`Output: ${opts.out} | pageSize: ${opts.pageSize} | delay: ${opts.delayMs}ms`);

  // 1. Fetch regions
  console.log('\n[1/3] Fetching regions...');
  const regions = await fetchJsonWithRetry(REGIONS_API, { retries: opts.retries });
  console.log(`  Found ${Array.isArray(regions) ? regions.length : 0} regions.`);

  // 2. Fetch dish categories
  console.log('\n[2/3] Fetching dish categories...');
  const categories = await fetchJsonWithRetry(CATEGORIES_API, { retries: opts.retries });
  console.log(`  Found ${Array.isArray(categories) ? categories.length : 0} categories.`);

  // 3. Paginate through all dishes
  console.log('\n[3/3] Fetching paginated dish data...');
  const allDishes = [];
  const seenIds = new Set();
  let page = 1;
  let apiTotal = null;
  let serverPerPage = opts.pageSize;
  let lastPage = null;

  while (true) {
    const url = `${DISH_DATA_API}?page=${page}&pageSize=${opts.pageSize}`;
    const payload = await fetchJsonWithRetry(url, { retries: opts.retries });

    const items = Array.isArray(payload?.data) ? payload.data : [];
    if (apiTotal === null && typeof payload?.total === 'number') {
      apiTotal = payload.total;
    }
    if (typeof payload?.per_page === 'number' && payload.per_page > 0) {
      serverPerPage = payload.per_page;
    }
    if (typeof payload?.last_page === 'number' && payload.last_page > 0) {
      lastPage = payload.last_page;
    }

    let added = 0;
    for (const item of items) {
      const id = item?._id;
      if (id && seenIds.has(id)) continue;
      if (id) seenIds.add(id);
      allDishes.push(item);
      added += 1;
    }

    const totalPages = lastPage ?? (apiTotal !== null ? Math.ceil(apiTotal / serverPerPage) : '?');
    console.log(
      `  Page ${page}/${totalPages}: received ${items.length}, added ${added} (accumulated: ${allDishes.length}/${apiTotal ?? '?'})`,
    );

    if (items.length === 0) break;
    if (lastPage !== null && page >= lastPage) break;
    if (apiTotal !== null && allDishes.length >= apiTotal) break;

    page += 1;
    if (opts.delayMs > 0) {
      await sleep(opts.delayMs);
    }
  }

  const finishedAt = new Date().toISOString();
  const summary = buildSummary(allDishes, regions, apiTotal);

  const output = {
    meta: {
      sourceName: 'Viện Dinh dưỡng Quốc gia Việt Nam – Giá trị dinh dưỡng món ăn (viendinhduong.vn)',
      sourcePageUrl: SOURCE_PAGE_URL,
      imageBaseUrl: BASE_URL,
      endpoints: {
        dishData: DISH_DATA_API,
        regions: REGIONS_API,
        categories: CATEGORIES_API,
      },
      basis: 'per_serving_unit_unspecified_weight',
      crawledAt: startedAt,
      finishedAt,
      pageSizeRequested: opts.pageSize,
      serverPerPage,
      apiTotal,
      fetchedCount: allDishes.length,
    },
    summary,
    regions,
    categories,
    dishes: allDishes,
  };

  const outAbs = path.resolve(process.cwd(), opts.out);
  await fs.mkdir(path.dirname(outAbs), { recursive: true });
  await fs.writeFile(outAbs, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

  const stat = await fs.stat(outAbs);
  const sizeMB = (stat.size / (1024 * 1024)).toFixed(2);

  console.log('\n=== Done ===');
  console.log(`Saved: ${opts.out} (${sizeMB} MB)`);
  console.log(
    `Dishes: ${summary.fetchedCount}/${summary.apiTotal} | Unique codes: ${summary.uniqueCodes} | Duplicate codes: ${summary.duplicateCodes.length} | Missing energy: ${summary.missingEnergy} | With image: ${summary.withImage} | With description: ${summary.withDescription}`,
  );
  console.log('\nRegions breakdown:');
  for (const r of summary.regions) {
    console.log(`  - ${r.name}: ${r.count}`);
  }
  console.log('\nCategories breakdown:');
  for (const c of summary.categories) {
    console.log(`  - ${c.name}: ${c.count}`);
  }
  console.log(`\nDistinct nutrient keys observed: ${summary.nutrients.length}`);
  for (const n of summary.nutrients) {
    console.log(
      `  - ${n.key} (${n.name ?? n.nameEn}, unit: ${n.units.join('/') || 'none'}): ${n.countNumeric}/${summary.fetchedCount} (${n.coveragePct}%)`,
    );
  }
}

main().catch((err) => {
  console.error('\nCrawl failed:', err);
  process.exit(1);
});
