#!/usr/bin/env node
/**
 * Crawl raw food nutrition data from National Institute of Nutrition (Vietnam)
 * Source page: https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-thuc-pham
 *
 * Usage:
 *   node scripts/crawl-vdd-foods.mjs
 *   node scripts/crawl-vdd-foods.mjs --out scripts/output/vdd-foods-raw.json --page-size 100 --delay 300
 */

import fs from 'node:fs/promises';
import path from 'node:path';

const BASE_URL = 'https://viendinhduong.vn';
const SOURCE_PAGE_URL = `${BASE_URL}/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-thuc-pham`;
const FOOD_DATA_API = `${BASE_URL}/api/fe/foodNatunal/getPageFoodData`;
const NUTRIENT_OPTIONS_API = `${BASE_URL}/api/fe/foodNatunal/nutrient-options`;

const DEFAULT_OUT_PATH = 'scripts/output/vdd-foods-raw.json';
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
          'Crawl raw food nutrition data from viendinhduong.vn',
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

async function fetchWithRetry(url, { accept = 'application/json', retries = DEFAULT_RETRIES } = {}) {
  let lastError;
  for (let attempt = 1; attempt <= retries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const res = await fetch(url, {
        method: 'GET',
        headers: {
          Accept: accept,
          'User-Agent': 'LynaNutritionDataResearch/1.0 (+https://viendinhduong.vn)',
        },
        signal: controller.signal,
      });

      if (!res.ok) {
        throw new Error(`HTTP ${res.status} ${res.statusText}`);
      }

      if (accept.includes('json')) {
        return await res.json();
      }
      return await res.text();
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

function extractFoodCategoriesFromHtml(html) {
  const marker = 'window.foodCategories';
  const markerIdx = html.indexOf(marker);
  if (markerIdx === -1) return [];

  const arrayStart = html.indexOf('[', markerIdx);
  if (arrayStart === -1) return [];

  // Scan balanced JSON array brackets while respecting string literals
  let depth = 0;
  let inString = false;
  let escaped = false;
  let arrayEnd = -1;

  for (let i = arrayStart; i < html.length; i += 1) {
    const ch = html[i];
    if (inString) {
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
    } else if (ch === '[') {
      depth += 1;
    } else if (ch === ']') {
      depth -= 1;
      if (depth === 0) {
        arrayEnd = i;
        break;
      }
    }
  }

  if (arrayEnd === -1) return [];

  try {
    const parsed = JSON.parse(html.slice(arrayStart, arrayEnd + 1));
    return Array.isArray(parsed) ? parsed : [];
  } catch (err) {
    console.warn(`Warning: Could not parse window.foodCategories JSON: ${err.message}`);
    return [];
  }
}

function buildSummary(foods, apiTotal) {
  const categoryCounts = new Map();
  const nutrientStats = new Map();
  const duplicateIds = [];
  const duplicateCodes = [];
  const seenIds = new Set();
  const seenCodes = new Set();

  let missingEnergy = 0;
  let missingNameVi = 0;
  let missingCode = 0;

  for (const item of foods) {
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
    if (item.energy === null || item.energy === undefined || item.energy === '') missingEnergy += 1;

    const catKey = item.category || '(Không phân loại)';
    categoryCounts.set(catKey, (categoryCounts.get(catKey) ?? 0) + 1);

    if (Array.isArray(item.nutrition)) {
      for (const n of item.nutrition) {
        const key = n.key || n.name_en || n.name || 'unknown';
        let entry = nutrientStats.get(key);
        if (!entry) {
          entry = {
            key,
            name: n.name ?? null,
            name_en: n.name_en ?? null,
            units: new Set(),
            countPresent: 0,
            countNumeric: 0,
            countZero: 0,
            countNullOrEmpty: 0,
          };
          nutrientStats.set(key, entry);
        }
        entry.countPresent += 1;
        if (n.unit) entry.units.add(n.unit);
        if (n.value === null || n.value === undefined || n.value === '') {
          entry.countNullOrEmpty += 1;
        } else if (typeof n.value === 'number' && Number.isFinite(n.value)) {
          entry.countNumeric += 1;
          if (n.value === 0) entry.countZero += 1;
        }
      }
    }
  }

  return {
    apiTotal,
    fetchedCount: foods.length,
    uniqueIds: seenIds.size,
    duplicateIds,
    uniqueCodes: seenCodes.size,
    duplicateCodes,
    missingCode,
    missingNameVi,
    missingEnergy,
    categories: Array.from(categoryCounts.entries())
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count),
    nutrients: Array.from(nutrientStats.values())
      .map((entry) => ({
        key: entry.key,
        name: entry.name,
        name_en: entry.name_en,
        units: Array.from(entry.units),
        countPresent: entry.countPresent,
        countNumeric: entry.countNumeric,
        countZero: entry.countZero,
        countNullOrEmpty: entry.countNullOrEmpty,
        coveragePct: foods.length > 0 ? Number(((entry.countNumeric / foods.length) * 100).toFixed(1)) : 0,
      }))
      .sort((a, b) => b.countNumeric - a.countNumeric),
  };
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const startedAt = new Date().toISOString();

  console.log('=== Crawl Viện Dinh dưỡng Quốc gia (viendinhduong.vn) ===');
  console.log(`Output: ${opts.out} | pageSize: ${opts.pageSize} | delay: ${opts.delayMs}ms`);

  // 1. Fetch categories from HTML page
  console.log('\n[1/3] Fetching category metadata from source page...');
  let foodCategories = [];
  try {
    const html = await fetchWithRetry(SOURCE_PAGE_URL, {
      accept: 'text/html,application/xhtml+xml',
      retries: opts.retries,
    });
    foodCategories = extractFoodCategoriesFromHtml(html);
    console.log(`  Found ${foodCategories.length} food categories.`);
  } catch (err) {
    console.warn(`  Warning: failed to fetch source HTML categories (${err.message}); continuing.`);
  }

  // 2. Fetch nutrient options
  console.log('\n[2/3] Fetching nutrient-options...');
  const nutrientOptions = await fetchWithRetry(NUTRIENT_OPTIONS_API, {
    accept: 'application/json',
    retries: opts.retries,
  });
  console.log(`  Found ${Array.isArray(nutrientOptions) ? nutrientOptions.length : 0} nutrient options.`);

  // 3. Paginate through all foods
  console.log('\n[3/3] Fetching paginated food data...');
  const allFoods = [];
  const seenIds = new Set();
  let page = 1;
  let apiTotal = null;
  let serverPerPage = opts.pageSize;

  while (true) {
    const url = `${FOOD_DATA_API}?page=${page}&pageSize=${opts.pageSize}`;
    const payload = await fetchWithRetry(url, {
      accept: 'application/json',
      retries: opts.retries,
    });

    const items = Array.isArray(payload?.data) ? payload.data : [];
    if (apiTotal === null && typeof payload?.total === 'number') {
      apiTotal = payload.total;
    }
    if (typeof payload?.per_page === 'number' && payload.per_page > 0) {
      serverPerPage = payload.per_page;
    }

    let added = 0;
    for (const item of items) {
      const id = item?._id;
      if (id && seenIds.has(id)) continue;
      if (id) seenIds.add(id);
      allFoods.push(item);
      added += 1;
    }

    const totalPages = apiTotal !== null ? Math.ceil(apiTotal / serverPerPage) : '?';
    console.log(
      `  Page ${page}/${totalPages}: received ${items.length}, added ${added} (accumulated: ${allFoods.length}/${apiTotal ?? '?'})`,
    );

    if (items.length === 0) break;
    if (apiTotal !== null && allFoods.length >= apiTotal) break;
    if (items.length < serverPerPage) break;

    page += 1;
    if (opts.delayMs > 0) {
      await sleep(opts.delayMs);
    }
  }

  const finishedAt = new Date().toISOString();
  const summary = buildSummary(allFoods, apiTotal);

  const output = {
    meta: {
      sourceName: 'Viện Dinh dưỡng Quốc gia Việt Nam (viendinhduong.vn)',
      sourcePageUrl: SOURCE_PAGE_URL,
      endpoints: {
        foodData: FOOD_DATA_API,
        nutrientOptions: NUTRIENT_OPTIONS_API,
      },
      basis: 'per_100g_edible_portion',
      crawledAt: startedAt,
      finishedAt,
      pageSizeRequested: opts.pageSize,
      serverPerPage,
      apiTotal,
      fetchedCount: allFoods.length,
    },
    summary,
    foodCategories,
    nutrientOptions,
    foods: allFoods,
  };

  const outAbs = path.resolve(process.cwd(), opts.out);
  await fs.mkdir(path.dirname(outAbs), { recursive: true });
  await fs.writeFile(outAbs, `${JSON.stringify(output, null, 2)}\n`, 'utf8');

  const stat = await fs.stat(outAbs);
  const sizeMB = (stat.size / (1024 * 1024)).toFixed(2);

  console.log('\n=== Done ===');
  console.log(`Saved: ${opts.out} (${sizeMB} MB)`);
  console.log(
    `Foods: ${summary.fetchedCount}/${summary.apiTotal} | Unique codes: ${summary.uniqueCodes} | Duplicate codes: ${summary.duplicateCodes.length} | Missing energy: ${summary.missingEnergy}`,
  );
  console.log('\nCategories breakdown:');
  for (const c of summary.categories) {
    console.log(`  - ${c.name}: ${c.count}`);
  }
  console.log(`\nDistinct nutrient keys observed: ${summary.nutrients.length}`);
  console.log('Top 20 nutrients by coverage:');
  for (const n of summary.nutrients.slice(0, 20)) {
    console.log(
      `  - ${n.key} (${n.name ?? n.name_en}, unit: ${n.units.join('/') || 'none'}): ${n.countNumeric}/${summary.fetchedCount} (${n.coveragePct}%)`,
    );
  }
}

main().catch((err) => {
  console.error('\nCrawl failed:', err);
  process.exit(1);
});
