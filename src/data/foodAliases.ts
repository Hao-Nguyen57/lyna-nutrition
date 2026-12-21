/**
 * Canonical ID alias registry preserving backward compatibility for legacy saved diaries,
 * meal plans, preferences (excluded/favorite/recent), custom recipes, and JSON backups
 * after v0.5.1 Part A & Part B duplicate merges.
 */
export const FOOD_ID_ALIASES: Record<string, string> = {
  'vdd-10004-sua-chua': 'sua-chua-khong-duong',
  'vdd-1020-bun-tuoi': 'bun-tuoi',
  'vdd-12013-duong-cat': 'duong-cat-trang',
  'vdd-12026-mat-ong': 'mat-ong',
  'vdd-2014002-khoai-tay-luoc': 'khoai-tay-luoc',
  'vdd-4007002-ca-rot-cu-do-vang-luoc': 'ca-rot-luoc',
  'vdd-4015002-cai-thia-cai-trang-luoc': 'cai-thia-luoc',
  'vdd-4083-rau-muong-tuoi': 'rau-muong-song',
  'vdd-4108002-cai-ngot-luoc': 'cai-ngot-luoc',
  'vdd-5001-buoi-tuoi': 'buoi-ngot',
  'vdd-5011-dua-hau-tuoi': 'dua-hau',
  'vdd-5017-du-du-chin-tuoi': 'du-du-chin',
  'vdd-5051-tao-tay-tuoi': 'tao-tay',
  'vdd-5055-xoai-chin-tuoi': 'xoai-chin',
  'vdd-9001-trung-ga-ta': 'trung-ga-song',
  'vdd-dish-vpf-000423-tao-tay': 'tao-tay',
  'vdd-dish-vpf-000397-buoi': 'buoi-ngot',
  'vdd-dish-vpf-000064-bi-xanh-luoc': 'bi-xanh-luoc',
  'vdd-dish-vpf-000063-bi-do-luoc': 'bi-do-luoc',
};

/**
 * 15 equivalent Part A VDD 2026 records merged into core IDs — used to prioritize VDD
 * micronutrient profiles over USDA fallback values.
 */
export const MERGED_VDD_MICRO_TO_CORE: ReadonlyArray<readonly [string, string]> = [
  ['vdd-10004-sua-chua', 'sua-chua-khong-duong'],
  ['vdd-1020-bun-tuoi', 'bun-tuoi'],
  ['vdd-12013-duong-cat', 'duong-cat-trang'],
  ['vdd-12026-mat-ong', 'mat-ong'],
  ['vdd-2014002-khoai-tay-luoc', 'khoai-tay-luoc'],
  ['vdd-4007002-ca-rot-cu-do-vang-luoc', 'ca-rot-luoc'],
  ['vdd-4015002-cai-thia-cai-trang-luoc', 'cai-thia-luoc'],
  ['vdd-4083-rau-muong-tuoi', 'rau-muong-song'],
  ['vdd-4108002-cai-ngot-luoc', 'cai-ngot-luoc'],
  ['vdd-5001-buoi-tuoi', 'buoi-ngot'],
  ['vdd-5011-dua-hau-tuoi', 'dua-hau'],
  ['vdd-5017-du-du-chin-tuoi', 'du-du-chin'],
  ['vdd-5051-tao-tay-tuoi', 'tao-tay'],
  ['vdd-5055-xoai-chin-tuoi', 'xoai-chin'],
  ['vdd-9001-trung-ga-ta', 'trung-ga-song'],
];

export function resolveCanonicalFoodId(id: string): string {
  return FOOD_ID_ALIASES[id] ?? id;
}

export function normalizeFoodIdList(ids?: readonly string[] | null): string[] {
  if (!Array.isArray(ids)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of ids) {
    if (typeof raw !== 'string' || !raw.trim()) continue;
    const canonical = resolveCanonicalFoodId(raw);
    if (!seen.has(canonical)) {
      seen.add(canonical);
      out.push(canonical);
    }
  }
  return out;
}
