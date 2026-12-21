import fs from 'node:fs';
import path from 'node:path';

const RAW_PATH = 'scripts/output/vdd-dishes-raw.json';
const FOODS_V2_PATH = 'src/data/foodsV2.ts';
const VDD_FOODS_PATH = 'src/data/vddFoods.json';
const OUT_PATH = 'src/data/vddDishes.json';

const SOURCE_LABEL = 'Viện Dinh dưỡng Quốc gia Việt Nam – Món ăn theo suất (viendinhduong.vn)';
const DATA_VERSION = '2026.12-vdd-vpf-serving';

const CATEGORY_MAP = {
  'Bánh canh, bánh đa, bún, cháo, súp, hoành thánh, hủ tiếu, miến, mỳ, phở, lẩu': 'vietnamese_dishes',
  'Cơm các loại': 'vietnamese_dishes',
  'Món xào': 'vietnamese_dishes',
  'Món canh': 'vietnamese_dishes',
  'Các món xôi, chè': 'vietnamese_dishes',
  'Các món khác': 'vietnamese_dishes',
  'Các món bánh, kẹo': 'packaged_foods',
  'Các món chế biến sẵn': 'packaged_foods',
  'Các loại trái cây': 'fruits',
  'Các món đồ uống': 'beverages',
  'Chè, các loại giải khát': 'beverages',
  'Các món trứng, sữa và chế phẩm': 'dairy',
  'Các món dầu mỡ và gia vị': 'seasonings',
  'Các món khoai củ và hạt': 'legumes_nuts',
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

function cleanText(str) {
  return (str || '').replace(/\s+/g, ' ').replace(/\(\s+/g, '(').replace(/\s+\)/g, ')').trim();
}

function slugify(str) {
  return stripDiacritics(str)
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 64);
}

function numOrNull(val) {
  if (val === null || val === undefined || val === '') return null;
  const n = Number(val);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100) / 100;
}

function pickFirst(byKey, keys) {
  for (const k of keys) {
    const v = numOrNull(byKey[k]);
    if (v !== null) return v;
  }
  return null;
}

function main() {
  const raw = JSON.parse(fs.readFileSync(RAW_PATH, 'utf8'));
  const foodsV2Src = fs.readFileSync(FOODS_V2_PATH, 'utf8');
  const vddFoods = JSON.parse(fs.readFileSync(VDD_FOODS_PATH, 'utf8'));

  const existingNames = new Set([
    ...[...foodsV2Src.matchAll(/name:\s*'([^']+)'/g)].map(m => normalizeNameForMatch(m[1])),
    ...vddFoods.map(f => normalizeNameForMatch(f.name)),
  ]);

  const seenVpfNames = new Set();
  const dishes = [];

  let skippedNonVpf = 0;
  let skippedMultiPerson = 0;
  let skippedEmpty = 0;
  let skippedDupInternal = 0;
  let skippedDupExisting = 0;
  let skippedCorruptMacroKcal = 0;
  const corruptSamples = [];

  for (const item of raw.dishes) {
    const code = String(item.code || '').trim();
    if (!code.startsWith('VPF-')) {
      skippedNonVpf++;
      continue;
    }

    const name = cleanText(item.name_vi);
    const englishName = cleanText(item.name_en);
    const kcal = numOrNull(item.total_energy);

    // Exclude whole-pot / multi-person trays & unrealistic >950 kcal single servings
    if (kcal === null || kcal <= 0) {
      skippedEmpty++;
      continue;
    }
    if (kcal > 950 || /\b(lẩu|mẹt)\b/i.test(name)) {
      skippedMultiPerson++;
      continue;
    }

    const normName = normalizeNameForMatch(name);
    if (existingNames.has(normName)) {
      skippedDupExisting++;
      continue;
    }
    if (seenVpfNames.has(normName)) {
      skippedDupInternal++;
      continue;
    }
    seenVpfNames.add(normName);

    const byKey = {};
    for (const c of item.nutritional_components || []) {
      if (c.amount !== null && c.amount !== undefined && c.amount !== '') {
        byKey[c.key] = c.amount;
      }
    }

    const proteinG = pickFirst(byKey, ['chat-dam']);
    const fatG = pickFirst(byKey, ['chat-beo', 'lipid']);
    const carbohydrateG = pickFirst(byKey, ['carbohydrate', 'chat-bot-duong', 'carbglucid', '28-8g']);
    const fiberG = pickFirst(byKey, ['chat-xo', 'xo']);
    const sodiumMg = pickFirst(byKey, ['natri']);

    if (proteinG === null && fatG === null && carbohydrateG === null) {
      skippedEmpty++;
      continue;
    }

    // Quarantine upstream VDD VPF entries with corrupted macro/kcal values (e.g. kcal copied into protein)
    if (proteinG !== null && carbohydrateG !== null && fatG !== null && kcal > 20) {
      const estKcal = proteinG * 4 + carbohydrateG * 4 + fatG * 9;
      const isAlcoholDrink = /\b(bia|rượu)\b/i.test(name);
      if (
        (proteinG > 100 && Math.abs(estKcal - kcal) / kcal > 0.35) ||
        (!isAlcoholDrink && Math.abs(estKcal - kcal) / kcal > 0.40)
      ) {
        skippedCorruptMacroKcal++;
        corruptSamples.push(`${code}: ${name} (kcal=${Math.round(kcal)}, est=${Math.round(estKcal)}, P=${proteinG}, C=${carbohydrateG}, F=${fatG})`);
        continue;
      }
    }

    const category = CATEGORY_MAP[item.category_name] ?? 'vietnamese_dishes';
    const preparationState =
      category === 'beverages' || category === 'packaged_foods' || category === 'seasonings' || category === 'dairy'
        ? 'ready'
        : category === 'fruits'
        ? 'raw'
        : 'cooked';

    const id = `vdd-dish-${code.toLowerCase()}-${slugify(name)}`;
    const aliases = [];
    const asciiName = stripDiacritics(name);
    if (asciiName && asciiName !== name.toLowerCase()) aliases.push(asciiName);
    if (englishName) aliases.push(englishName.toLowerCase());
    aliases.push(code.toLowerCase());

    dishes.push({
      id,
      name,
      ...(englishName ? { englishName } : {}),
      aliases,
      category,
      preparationState,
      servingOnly: true,
      servingUnitLabel: '1 suất (VDD)',
      // Stored on 100-unit basis = 1 serving so weightG = servings * 100 scales nutrients cleanly
      nutrientsPer100g: {
        energyKcal: Math.round(kcal),
        proteinG,
        carbohydrateG,
        fatG,
        fiberG,
        totalSugarG: null,
        sodiumMg,
      },
      portions: [
        {
          id: 'vdd-serving-1',
          label: '1 suất (VDD – không quy đổi gam)',
          quantity: 1,
          weightG: 100,
          source: SOURCE_LABEL,
          isEstimated: true,
        },
      ],
      source: SOURCE_LABEL,
      dataVersion: DATA_VERSION,
      verificationStatus: 'estimated',
      limitNote: 'Số liệu theo 1 suất chuẩn của Viện Dinh dưỡng (không quy đổi gam).',
      isCustom: false,
    });
  }

  fs.mkdirSync(path.dirname(OUT_PATH), { recursive: true });
  fs.writeFileSync(OUT_PATH, JSON.stringify(dishes, null, 2), 'utf8');

  console.log(`Generated ${dishes.length} serving-only VPF dishes -> ${OUT_PATH}`);
  console.log({
    skippedNonVpf,
    skippedMultiPerson,
    skippedEmpty,
    skippedCorruptMacroKcal,
    skippedDupInternal,
    skippedDupExisting,
  });
  if (corruptSamples.length > 0) {
    console.log('Quarantined corrupt VPF dishes:', corruptSamples);
  }
}

main();
