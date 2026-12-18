import fs from 'node:fs';
import path from 'node:path';

const RAW_PATH = 'scripts/output/vdd-foods-raw.json';
const FOODS_V2_PATH = 'src/data/foodsV2.ts';
const OUT_FOODS_PATH = 'src/data/vddFoods.json';
const OUT_MICROS_PATH = 'src/data/vddMicronutrients.json';

const SOURCE_LABEL = 'Viện Dinh dưỡng Quốc gia Việt Nam (viendinhduong.vn)';
const DATA_VERSION = '2026.12-vdd';

const EXCLUDED_CODES = new Set([
  '14068', // Nước giải khát vitamin C (empty)
  '7140',  // Nước canh (empty)
  '7096',  // Nầm bò (1 kcal, empty macros/micros)
  '7120',  // Xương cục (1 kcal, empty macros/micros)
  '7132',  // Nước hầm xương lợn (1 kcal, empty macros/micros)
  '7141',  // Nước dùng (1 kcal, empty macros/micros)
]);

const CATEGORY_MAP = {
  'Ngũ cốc và sản phẩm chế biến': 'grains_starch',
  'Khoai củ và sản phẩm chế biến': 'grains_starch',
  'Hạt, quả giàu đạm, béo và sản phẩm chế biến': 'legumes_nuts',
  'Rau, quả, củ dùng làm rau': 'vegetables',
  'Quả chín': 'fruits',
  'Dầu, mỡ, bơ': 'fats_oils',
  'Thịt và sản phẩm chế biến': 'meat_poultry',
  'Thủy sản và sản phẩm chế biến': 'fish_seafood',
  'Trứng và sản phẩm chế biến': 'eggs',
  'Sữa và sản phẩm chế biến': 'dairy',
  'Đồ hộp': 'packaged_foods',
  'Đồ ngọt (đường, bánh, mứt, kẹo)': 'packaged_foods',
  'Gia vị, nước chấm': 'seasonings',
  'Nước giải khát': 'beverages',
  'Thức ăn truyền thống': 'vietnamese_dishes',
};

function stripDiacritics(str) {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function normalizeNameForMatch(str) {
  return stripDiacritics(str).replace(/[^a-z0-9]+/g, ' ').trim();
}

function slugify(str) {
  return stripDiacritics(str)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function cleanText(str) {
  return (str || '').replace(/\s+/g, ' ').trim();
}

function inferState(name, englishName, categoryV2) {
  const lowerVi = (name || '').toLowerCase();
  const lowerEn = (englishName || '').toLowerCase();

  // Explicit raw marker always wins (e.g. "Cá khô, sống", "Mực khô, sống")
  if (/(^|[\s,(])sống([)\s,;]|$)|\braw\b/i.test(lowerVi + ' ' + lowerEn)) {
    return 'raw';
  }

  // Fruits: "chín" means ripe, NOT cooked, unless explicitly processed
  if (categoryV2 === 'fruits') {
    if (/(sấy|mứt|đóng hộp|nước đường|luộc|nướng|chiên|rán|hấp|khô)/i.test(lowerVi) || /\b(dried|canned|cooked|boiled|fried|baked)\b/i.test(lowerEn)) {
      return 'cooked';
    }
    return 'raw';
  }

  if (
    categoryV2 === 'packaged_foods' ||
    categoryV2 === 'seasonings' ||
    categoryV2 === 'beverages' ||
    categoryV2 === 'fats_oils' ||
    categoryV2 === 'dairy'
  ) {
    return 'ready';
  }
  if (categoryV2 === 'vietnamese_dishes') return 'cooked';

  const hasCookedVerb =
    /\b(luộc|hấp|rán|chiên|xào|nướng|rang|kho|hầm|om|quay|rim|chả|nem|giò|ruốc|muối)\b/i.test(lowerVi) ||
    /\b(cooked|boiled|steamed|fried|roasted|baked|grilled|canned)\b/i.test(lowerEn);

  // Dried raw grains/legumes/vegetables/seafood/meats stay raw unless explicitly cooked
  if (
    ['grains_starch', 'legumes_nuts', 'vegetables', 'fish_seafood', 'meat_poultry'].includes(categoryV2) &&
    /\bkhô\b|\bdried\b/i.test(lowerVi + ' ' + lowerEn) &&
    !hasCookedVerb
  ) {
    return 'raw';
  }

  if (hasCookedVerb) {
    return 'cooked';
  }
  return 'raw';
}

function numOrNull(val, clampZero = false) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n)) return null;
  if (clampZero && n < 0) return 0;
  return n;
}

function pickFirst(byKey, keys, { clampZero = false, scale = 1 } = {}) {
  for (const k of keys) {
    const v = numOrNull(byKey[k], clampZero);
    if (v !== null) return Math.round(v * scale * 10000) / 10000;
  }
  return null;
}

function main() {
  const raw = JSON.parse(fs.readFileSync(RAW_PATH, 'utf8'));
  const foodsV2Src = fs.readFileSync(FOODS_V2_PATH, 'utf8');
  const existingNames = new Set(
    [...foodsV2Src.matchAll(/name:\s*'([^']+)'/g)].map(m => normalizeNameForMatch(m[1]))
  );

  const vddFoods = [];
  const vddMicros = {};

  let skippedExcluded = 0;
  let skippedDuplicateName = 0;
  let flaggedKcalMismatch = 0;
  let missingMacroCount = 0;

  for (const item of raw.foods) {
    const code = String(item.code).trim();
    if (EXCLUDED_CODES.has(code)) {
      skippedExcluded++;
      continue;
    }

    const name = cleanText(item.name_vi);
    const englishName = cleanText(item.name_en);
    if (existingNames.has(normalizeNameForMatch(name))) {
      skippedDuplicateName++;
      continue;
    }

    const category = CATEGORY_MAP[item.category] ?? 'packaged_foods';
    const preparationState = inferState(name, englishName, category);

    const byKey = {};
    for (const n of item.nutrition || []) {
      if (n.value !== null && n.value !== undefined && n.value !== '') {
        byKey[n.key] = n.value;
      }
    }

    const energyKcal = numOrNull(item.energy, true) ?? 0;
    const proteinG = pickFirst(byKey, ['protein'], { clampZero: true });
    const carbohydrateG = pickFirst(byKey, ['carbohydrate-by-difference'], { clampZero: true });
    const fatG = pickFirst(byKey, ['total-lipid-fat'], { clampZero: true });
    const fiberG = pickFirst(byKey, ['fibre-total-dietary'], { clampZero: true });
    const totalSugarG = pickFirst(byKey, ['sugars-total'], { clampZero: true });
    const sodiumMg = pickFirst(byKey, ['na', 'sodium'], { clampZero: true });
    const waterG = pickFirst(byKey, ['water'], { clampZero: true });

    const missingMacros = [];
    if (proteinG === null) missingMacros.push('Protein');
    if (carbohydrateG === null) missingMacros.push('Carbohydrate');
    if (fatG === null) missingMacros.push('Lipid');

    let verificationStatus = 'official';
    let limitNote;
    if (missingMacros.length > 0) {
      missingMacroCount++;
      limitNote = `Thiếu dữ liệu ${missingMacros.join(', ')} trên bảng gốc VDD — giữ nguyên trạng thái chưa có dữ liệu (không tính thành 0).`;
    } else if (energyKcal > 20) {
      const estKcal = proteinG * 4 + carbohydrateG * 4 + fatG * 9;
      if (Math.abs(estKcal - energyKcal) / energyKcal > 0.35) {
        verificationStatus = 'needs_confirmation';
        flaggedKcalMismatch++;
        limitNote = 'Cần xác nhận: năng lượng công bố lệch đáng kể so với tổng P/C/L trên dữ liệu gốc VDD.';
      }
    }

    const id = `vdd-${code}-${slugify(name)}`;
    const aliases = [];
    const asciiName = stripDiacritics(name);
    if (asciiName && asciiName !== name.toLowerCase()) aliases.push(asciiName);
    if (englishName) aliases.push(englishName.toLowerCase());
    aliases.push(`vdd ${code}`);

    vddFoods.push({
      id,
      name,
      ...(englishName ? { englishName } : {}),
      aliases,
      category,
      preparationState,
      nutrientsPer100g: {
        energyKcal,
        proteinG,
        carbohydrateG,
        fatG,
        fiberG,
        totalSugarG,
        sodiumMg,
      },
      portions: [],
      source: SOURCE_LABEL,
      dataVersion: DATA_VERSION,
      verificationStatus,
      ...(limitNote ? { limitNote } : {}),
      isCustom: false,
    });

    // Build micronutrient profile (omit missing/null keys so status stays 'missing')
    const microNutrients = {};
    const assign = (microId, val) => {
      if (val !== null) microNutrients[microId] = val;
    };

    assign('vitamin_a', pickFirst(byKey, ['vit-a-rae', 'vit-a-re', 'retinol'], { clampZero: true }));
    assign('vitamin_c', pickFirst(byKey, ['vit-c'], { clampZero: true }));
    assign('vitamin_d', pickFirst(byKey, ['vit-d-d2-d3', 'vit-d3-cholecalciferol', 'vit-d2-ergocalciferol'], { clampZero: true }));
    assign('vitamin_e', pickFirst(byKey, ['vit-e', 'tocopherol-alpha'], { clampZero: true }));
    assign('vitamin_k', pickFirst(byKey, ['vit-k-phylloquinone'], { clampZero: true }));
    assign('vitamin_b1', pickFirst(byKey, ['thiamin'], { clampZero: true }));
    assign('vitamin_b2', pickFirst(byKey, ['riboflavin'], { clampZero: true }));
    assign('vitamin_b3', pickFirst(byKey, ['niacin'], { clampZero: true }));
    assign('vitamin_b5', pickFirst(byKey, ['pantothenic-acid'], { clampZero: true }));
    assign('vitamin_b6', pickFirst(byKey, ['vit-b6'], { clampZero: true }));
    assign('vitamin_b7', pickFirst(byKey, ['biotin'], { clampZero: true }));
    assign('vitamin_b9', pickFirst(byKey, ['folate-total', 'folate-food', 'folate-dfe'], { clampZero: true }));
    assign('vitamin_b12', pickFirst(byKey, ['vit-b12'], { clampZero: true }));
    assign('calcium', pickFirst(byKey, ['ca', 'calcium'], { clampZero: true }));
    assign('iron', pickFirst(byKey, ['fe'], { clampZero: true }));
    assign('magnesium', pickFirst(byKey, ['mg'], { clampZero: true }));
    assign('zinc', pickFirst(byKey, ['zn'], { clampZero: true }));
    assign('potassium', pickFirst(byKey, ['k'], { clampZero: true }));
    assign('sodium', sodiumMg);
    assign('phosphorus', pickFirst(byKey, ['p'], { clampZero: true }));
    assign('iodine', pickFirst(byKey, ['i', 'iodine'], { clampZero: true }));
    assign('selenium', pickFirst(byKey, ['se'], { clampZero: true }));
    // Copper in VDD API is in mg -> convert to mcg (x1000)
    assign('copper', pickFirst(byKey, ['cu'], { clampZero: true, scale: 1000 }));
    assign('manganese', pickFirst(byKey, ['mn'], { clampZero: true }));

    vddMicros[id] = {
      foodId: id,
      status: 'verified',
      method: 'analytical_direct',
      sourceId: 'vdd_online_2026',
      recordId: `VDD:${code}`,
      sourceDescription: englishName || name,
      basis: 'per_100g',
      datasetVersion: DATA_VERSION,
      waterG,
      nutrients: microNutrients,
    };
  }

  fs.mkdirSync(path.dirname(OUT_FOODS_PATH), { recursive: true });
  fs.writeFileSync(OUT_FOODS_PATH, JSON.stringify(vddFoods, null, 2), 'utf8');
  fs.writeFileSync(OUT_MICROS_PATH, JSON.stringify(vddMicros, null, 2), 'utf8');

  console.log(`Generated ${vddFoods.length} foods -> ${OUT_FOODS_PATH}`);
  console.log(`Generated ${Object.keys(vddMicros).length} micro profiles -> ${OUT_MICROS_PATH}`);
  console.log(
    `Skipped: excluded=${skippedExcluded}, duplicateWithFoodsV2=${skippedDuplicateName} | missingMacros=${missingMacroCount}, flaggedKcalMismatch=${flaggedKcalMismatch}`
  );
}

main();
