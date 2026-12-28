import { Food, FoodCategoryV2, FoodState } from '../../types/food';

/**
 * Normalizes Vietnamese text for diacritic-insensitive, case-insensitive comparison.
 * - Converts `đ`/`Đ` to `d`
 * - Strips combining diacritical marks
 * - Lowercases and collapses repeated whitespace
 */
export function normalizeVietnamese(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Normalizes punctuation separators (commas, parentheses, slashes, hyphens, etc.)
 * into single spaces so tokens are extracted cleanly at word boundaries.
 */
export function normalizeSearchPhrase(str: string): string {
  return normalizeVietnamese(str)
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function tokenizeSearchText(str: string): string[] {
  const phrase = normalizeSearchPhrase(str);
  return phrase ? phrase.split(' ') : [];
}

/**
 * Extracts parallel aligned arrays of diacritic-preserved NFC lowercase words (`rawWords`)
 * and ASCII-folded words (`words`). Punctuation separators become word boundaries without
 * dropping Vietnamese vowel/tone diacritics.
 */
function extractAlignedTokens(str: string): {
  rawWords: string[];
  words: string[];
  phrase: string;
  hasDiacritics: boolean;
} {
  const rawParts = str
    .normalize('NFC')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim()
    .split(' ')
    .filter(Boolean);

  const rawWords: string[] = [];
  const words: string[] = [];
  let hasDiacritics = false;

  for (const part of rawParts) {
    const ascii = normalizeSearchPhrase(part);
    if (!ascii) continue;
    // If a token splits further after ASCII folding (rare), keep 1-to-1 alignment
    const asciiParts = ascii.split(' ');
    if (asciiParts.length === 1) {
      rawWords.push(part);
      words.push(ascii);
      if (part !== ascii) hasDiacritics = true;
    } else {
      for (const ap of asciiParts) {
        rawWords.push(ap);
        words.push(ap);
      }
    }
  }

  return {
    rawWords,
    words,
    phrase: words.join(' '),
    hasDiacritics,
  };
}

/**
 * Curated bidirectional Vietnamese culinary synonym phrases (already normalized).
 * Strictly limited to unambiguous regional/culinary equivalents so synonym expansion
 * never introduces unrelated foods.
 */
const VIETNAMESE_SYNONYM_GROUPS: ReadonlyArray<readonly string[]> = [
  ['dau hu', 'dau phu', 'tau hu'],
  ['thit lon', 'thit heo'],
  ['banh mi', 'banh my'],
  ['sua chua', 'yaourt'],
];

const SYNONYM_PHRASE_MAP: ReadonlyMap<string, readonly string[]> = (() => {
  const map = new Map<string, string[]>();
  for (const group of VIETNAMESE_SYNONYM_GROUPS) {
    for (const phrase of group) {
      map.set(
        phrase,
        group.filter((alt) => alt !== phrase)
      );
    }
  }
  return map;
})();

function expandQuerySynonyms(queryPhrase: string): string[][] {
  const expansions: string[][] = [];
  const seen = new Set<string>([queryPhrase]);

  for (const [src, alts] of SYNONYM_PHRASE_MAP.entries()) {
    const regex = new RegExp(`(?:^| )${src}(?:$| )`);
    if (!regex.test(queryPhrase)) continue;
    for (const alt of alts) {
      const replaced = queryPhrase
        .replace(new RegExp(`(^| )${src}(?=$| )`, 'g'), `$1${alt}`)
        .replace(/\s+/g, ' ')
        .trim();
      if (replaced && !seen.has(replaced)) {
        seen.add(replaced);
        expansions.push(replaced.split(' '));
      }
    }
  }

  return expansions;
}

function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (a.length === 0) return b.length;
  if (b.length === 0) return a.length;

  const matrix: number[][] = [];
  for (let i = 0; i <= b.length; i++) matrix[i] = [i];
  for (let j = 0; j <= a.length; j++) matrix[0][j] = j;

  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      const cost = b.charAt(i - 1) === a.charAt(j - 1) ? 0 : 1;
      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + cost
      );
    }
  }
  return matrix[b.length][a.length];
}

interface IndexedField {
  phrase: string;
  words: string[];
  rawWords: string[];
  hasDiacritics: boolean;
}

interface IndexedFood {
  viName: IndexedField;
  /** Maps ASCII word -> Set of exact accented words present in viName (detects alias diacritic conflicts) */
  viAsciiToRawWords: Map<string, Set<string>>;
  aliases: IndexedField[];
  englishName: IndexedField | null;
  codeField: IndexedField;
}

const indexedFoodCache = new WeakMap<Food, IndexedFood>();

function toIndexedField(raw: string): IndexedField {
  const extracted = extractAlignedTokens(raw);
  return {
    phrase: extracted.phrase,
    words: extracted.words,
    rawWords: extracted.rawWords,
    hasDiacritics: extracted.hasDiacritics,
  };
}

function getIndexedFood(food: Food): IndexedFood {
  const cached = indexedFoodCache.get(food);
  if (cached) return cached;

  const viName = toIndexedField(food.name);
  const viAsciiToRawWords = new Map<string, Set<string>>();
  for (let i = 0; i < viName.words.length; i++) {
    const ascii = viName.words[i];
    const raw = viName.rawWords[i];
    let set = viAsciiToRawWords.get(ascii);
    if (!set) {
      set = new Set<string>();
      viAsciiToRawWords.set(ascii, set);
    }
    set.add(raw);
  }

  const englishName =
    food.englishName && food.englishName.trim().length > 0
      ? toIndexedField(food.englishName)
      : null;

  const englishPhrase = englishName?.phrase ?? '';
  const seenAliases = new Set<string>();
  const aliases: IndexedField[] = [];

  for (const rawAlias of food.aliases ?? []) {
    const field = toIndexedField(rawAlias);
    if (!field.phrase) continue;
    // Do not duplicate the exact Vietnamese name or English name inside aliases
    // so English queries cleanly score at Tier 6 and never leak into Tier 5.
    if (field.phrase === viName.phrase) continue;
    if (englishPhrase && field.phrase === englishPhrase) continue;
    if (seenAliases.has(field.phrase)) continue;
    seenAliases.add(field.phrase);
    aliases.push(field);
  }

  const codeField = toIndexedField(food.id);
  const indexed: IndexedFood = {
    viName,
    viAsciiToRawWords,
    aliases,
    englishName,
    codeField,
  };
  indexedFoodCache.set(food, indexed);
  return indexed;
}

type FieldMatchKind =
  | 'exact_full'
  | 'exact_phrase'
  | 'all_in_order'
  | 'all_any_order';

interface FieldMatchResult {
  kind: FieldMatchKind;
  allExactWords: boolean;
  startIndex: number;
  span: number;
  wordCount: number;
  /** Exact accented words matched from the field (aligned with query token order) */
  matchedRawWords: string[];
}

/**
 * Checks whether a query token matches a field word at word boundary:
 * - When the query token carries Vietnamese diacritics (`qRaw !== qAscii`) AND the candidate field
 *   is accented Vietnamese (`fieldHasDiacritics`), requires exact diacritic agreement (`wRaw === qRaw`,
 *   or `wRaw.startsWith(qRaw)` for last-token typing-in-progress >= 3 chars).
 *   This guarantees `bò` NEVER matches `bồ`, `bỏ`, or `bơ`, and `cá` NEVER matches `cà`.
 * - When the query token is unaccented (or matching an unaccented ASCII alias), matches by ASCII
 *   whole-word boundary (or prefix on last token >= 3 chars).
 * - NEVER allows mid-word substring matching (`"uc"` inside `"duck"`, `"hu"` inside `"thuc"`).
 */
function tokenMatchesWord(
  qAscii: string,
  qRaw: string,
  wAscii: string,
  wRaw: string,
  fieldHasDiacritics: boolean,
  allowPrefix: boolean
): 'exact' | 'prefix' | null {
  const qHasDiacritics = qRaw !== qAscii;

  if (qHasDiacritics && fieldHasDiacritics) {
    if (wRaw === qRaw) return 'exact';
    if (allowPrefix && qAscii.length >= 3 && wRaw.startsWith(qRaw)) {
      return 'prefix';
    }
    return null;
  }

  if (wAscii === qAscii) return 'exact';
  if (allowPrefix && qAscii.length >= 3 && wAscii.startsWith(qAscii)) {
    return 'prefix';
  }
  return null;
}

/**
 * Guards unaccented ASCII aliases (e.g. `Quả bơ tươi` with alias `"bo"`) from falsely matching
 * an accented query (`"bò"`) when `viName` explicitly carries a different diacritic (`"bơ"`).
 */
function hasAliasDiacriticConflict(
  indexed: IndexedFood,
  aliasField: IndexedField,
  queryTokens: readonly string[],
  rawQueryTokens: readonly string[]
): boolean {
  if (aliasField.hasDiacritics || !indexed.viName.hasDiacritics) return false;
  for (let i = 0; i < queryTokens.length; i++) {
    const qAscii = queryTokens[i];
    const qRaw = rawQueryTokens[i];
    if (qRaw === qAscii) continue;
    const viRawVariants = indexed.viAsciiToRawWords.get(qAscii);
    if (viRawVariants && !viRawVariants.has(qRaw)) {
      return true;
    }
  }
  return false;
}

/**
 * Evaluates a single field against query tokens without cross-field mixing.
 */
function matchFieldTokens(
  field: IndexedField,
  queryTokens: readonly string[],
  rawQueryTokens: readonly string[],
  queryPhrase: string
): FieldMatchResult | null {
  const { words, rawWords, phrase, hasDiacritics } = field;
  const qLen = queryTokens.length;
  if (qLen === 0 || words.length === 0) return null;

  // 1. Exact full field match (respecting diacritics when both query & field carry diacritics)
  if (phrase === queryPhrase && words.length === qLen) {
    let exactFullOk = true;
    for (let j = 0; j < qLen; j++) {
      if (
        tokenMatchesWord(
          queryTokens[j],
          rawQueryTokens[j],
          words[j],
          rawWords[j],
          hasDiacritics,
          false
        ) !== 'exact'
      ) {
        exactFullOk = false;
        break;
      }
    }
    if (exactFullOk) {
      return {
        kind: 'exact_full',
        allExactWords: true,
        startIndex: 0,
        span: words.length,
        wordCount: words.length,
        matchedRawWords: [...rawWords],
      };
    }
  }

  // 2. Contiguous phrase match (exact word boundaries; last token may be prefix if len >= 3)
  let bestPhraseMatch: FieldMatchResult | null = null;
  for (let start = 0; start <= words.length - qLen; start++) {
    let ok = true;
    let allExact = true;
    const matchedRaw: string[] = [];
    for (let j = 0; j < qLen; j++) {
      const isLast = j === qLen - 1;
      const m = tokenMatchesWord(
        queryTokens[j],
        rawQueryTokens[j],
        words[start + j],
        rawWords[start + j],
        hasDiacritics,
        isLast
      );
      if (!m) {
        ok = false;
        break;
      }
      if (m === 'prefix') allExact = false;
      matchedRaw.push(rawWords[start + j]);
    }
    if (ok) {
      const candidate: FieldMatchResult = {
        kind: 'exact_phrase',
        allExactWords: allExact,
        startIndex: start,
        span: qLen,
        wordCount: words.length,
        matchedRawWords: matchedRaw,
      };
      if (
        !bestPhraseMatch ||
        (candidate.allExactWords && !bestPhraseMatch.allExactWords) ||
        (candidate.allExactWords === bestPhraseMatch.allExactWords &&
          candidate.startIndex < bestPhraseMatch.startIndex)
      ) {
        bestPhraseMatch = candidate;
      }
    }
  }
  if (bestPhraseMatch) return bestPhraseMatch;

  // 3. All query tokens present in strictly increasing word order (non-contiguous allowed)
  if (qLen > 1) {
    for (const allowLastPrefix of [false, true] as const) {
      let cursor = 0;
      let firstIdx = -1;
      let lastIdx = -1;
      let allExact = true;
      let matchedAll = true;
      const matchedRaw: string[] = [];

      for (let j = 0; j < qLen; j++) {
        const isLast = j === qLen - 1;
        let foundIdx = -1;
        let foundKind: 'exact' | 'prefix' | null = null;
        for (let wIdx = cursor; wIdx < words.length; wIdx++) {
          const m = tokenMatchesWord(
            queryTokens[j],
            rawQueryTokens[j],
            words[wIdx],
            rawWords[wIdx],
            hasDiacritics,
            allowLastPrefix && isLast
          );
          if (m) {
            foundIdx = wIdx;
            foundKind = m;
            break;
          }
        }
        if (foundIdx === -1) {
          matchedAll = false;
          break;
        }
        if (firstIdx === -1) firstIdx = foundIdx;
        lastIdx = foundIdx;
        if (foundKind === 'prefix') allExact = false;
        matchedRaw.push(rawWords[foundIdx]);
        cursor = foundIdx + 1;
      }

      if (matchedAll) {
        return {
          kind: 'all_in_order',
          allExactWords: allExact,
          startIndex: firstIdx,
          span: lastIdx - firstIdx + 1,
          wordCount: words.length,
          matchedRawWords: matchedRaw,
        };
      }
    }
  }

  // 4. All query tokens present in any order (matching distinct word indices when possible)
  if (qLen > 1) {
    const usedIndices = new Set<number>();
    let firstIdx = Number.POSITIVE_INFINITY;
    let lastIdx = -1;
    let allExact = true;
    let matchedAll = true;
    const matchedRaw: string[] = [];

    for (let j = 0; j < qLen; j++) {
      const isLast = j === qLen - 1;
      let chosenIdx = -1;
      let chosenKind: 'exact' | 'prefix' | null = null;

      for (let wIdx = 0; wIdx < words.length; wIdx++) {
        if (usedIndices.has(wIdx)) continue;
        const m = tokenMatchesWord(
          queryTokens[j],
          rawQueryTokens[j],
          words[wIdx],
          rawWords[wIdx],
          hasDiacritics,
          false
        );
        if (m === 'exact') {
          chosenIdx = wIdx;
          chosenKind = 'exact';
          break;
        }
      }
      if (chosenIdx === -1 && isLast && queryTokens[j].length >= 3) {
        for (let wIdx = 0; wIdx < words.length; wIdx++) {
          if (usedIndices.has(wIdx)) continue;
          const m = tokenMatchesWord(
            queryTokens[j],
            rawQueryTokens[j],
            words[wIdx],
            rawWords[wIdx],
            hasDiacritics,
            true
          );
          if (m) {
            chosenIdx = wIdx;
            chosenKind = m;
            break;
          }
        }
      }

      if (chosenIdx === -1) {
        matchedAll = false;
        break;
      }
      usedIndices.add(chosenIdx);
      if (chosenIdx < firstIdx) firstIdx = chosenIdx;
      if (chosenIdx > lastIdx) lastIdx = chosenIdx;
      if (chosenKind === 'prefix') allExact = false;
      matchedRaw.push(rawWords[chosenIdx]);
    }

    if (matchedAll) {
      return {
        kind: 'all_any_order',
        allExactWords: allExact,
        startIndex: firstIdx,
        span: lastIdx - firstIdx + 1,
        wordCount: words.length,
        matchedRawWords: matchedRaw,
      };
    }
  }

  return null;
}

/**
 * Strict fuzzy matcher (Tier 7 fallback only):
 * - NEVER applies fuzzy matching to short tokens (length <= 3, e.g. `ga`, `gan`, `com`, `uc`, `bo`).
 * - Compares full words (|lenA - lenB| <= 1), max Levenshtein distance = 1.
 * - For 4-char tokens, requires the same starting character to prevent unrelated word drift.
 * - Evaluates ONLY within a single field (never across Vietnamese + English).
 */
function matchFieldFuzzy(
  field: IndexedField,
  queryTokens: readonly string[],
  rawQueryTokens: readonly string[]
): { exactCount: number; fuzzyCount: number; wordCount: number } | null {
  const { words, rawWords, hasDiacritics } = field;
  if (queryTokens.length === 0 || words.length === 0) return null;

  if (queryTokens.length === 1 && queryTokens[0].length <= 3) return null;

  const usedIndices = new Set<number>();
  let exactCount = 0;
  let fuzzyCount = 0;

  for (let j = 0; j < queryTokens.length; j++) {
    const token = queryTokens[j];
    const rawToken = rawQueryTokens[j];
    const isLast = j === queryTokens.length - 1;

    let matchedIdx = -1;
    for (let wIdx = 0; wIdx < words.length; wIdx++) {
      if (usedIndices.has(wIdx)) continue;
      if (
        tokenMatchesWord(token, rawToken, words[wIdx], rawWords[wIdx], hasDiacritics, isLast)
      ) {
        matchedIdx = wIdx;
        break;
      }
    }
    if (matchedIdx !== -1) {
      usedIndices.add(matchedIdx);
      exactCount += 1;
      continue;
    }

    if (token.length < 4) return null;

    let bestFuzzyIdx = -1;
    for (let wIdx = 0; wIdx < words.length; wIdx++) {
      if (usedIndices.has(wIdx)) continue;
      const w = words[wIdx];
      if (w.length < 4) continue;
      if (Math.abs(w.length - token.length) > 1) continue;
      if (token.length === 4 && w[0] !== token[0]) continue;
      if (levenshtein(token, w) === 1) {
        bestFuzzyIdx = wIdx;
        break;
      }
    }

    if (bestFuzzyIdx === -1) return null;
    usedIndices.add(bestFuzzyIdx);
    fuzzyCount += 1;
  }

  if (fuzzyCount === 0) return null;
  if (queryTokens.length >= 2 && fuzzyCount > Math.ceil(queryTokens.length / 2)) {
    return null;
  }

  return { exactCount, fuzzyCount, wordCount: words.length };
}

// 7-tier priority constants (wide spacing guarantees higher tiers ALWAYS beat lower tiers,
// and favorite/recent tie-breakers can NEVER outrank a higher-relevance match)
const TIER_1_VI_EXACT_FULL = 700_000;
const TIER_2_VI_EXACT_PHRASE = 600_000;
const TIER_3_VI_ALL_IN_ORDER = 500_000;
const TIER_4_VI_ALL_ANY_ORDER = 400_000;
const TIER_5_ALIAS_OR_SYNONYM = 300_000;
const TIER_6_ENGLISH_NAME = 200_000;
const TIER_7_FUZZY_TYPO = 100_000;

function scoreQualityWithinTier(m: FieldMatchResult): number {
  let bonus = 0;
  if (m.allExactWords) bonus += 20_000;
  if (m.startIndex === 0) bonus += 10_000;
  else bonus += Math.max(0, 5_000 - m.startIndex * 500);
  bonus -= Math.min(2_000, m.span * 100);
  bonus -= Math.min(2_000, m.wordCount * 50);
  return bonus;
}

function subTierRank(kind: FieldMatchKind): number {
  switch (kind) {
    case 'exact_full':
      return 40_000;
    case 'exact_phrase':
      return 30_000;
    case 'all_in_order':
      return 20_000;
    case 'all_any_order':
      return 10_000;
  }
}

interface ScoredMatchDetail {
  food: Food;
  score: number;
  sourceTier: 1 | 2 | 3 | 4 | 5 | 6;
  viMatchedRawWords?: string[];
  viAllExactWords?: boolean;
}

function scoreExactTiers(
  food: Food,
  indexed: IndexedFood,
  queryTokens: readonly string[],
  rawQueryTokens: readonly string[],
  queryPhrase: string,
  synonymTokenVariants: readonly string[][]
): ScoredMatchDetail | null {
  // Tiers 1–4: Vietnamese food name (highest priority)
  const viMatch = matchFieldTokens(indexed.viName, queryTokens, rawQueryTokens, queryPhrase);
  if (viMatch) {
    const sourceTier: 1 | 2 | 3 | 4 =
      viMatch.kind === 'exact_full'
        ? 1
        : viMatch.kind === 'exact_phrase'
        ? 2
        : viMatch.kind === 'all_in_order'
        ? 3
        : 4;
    const base =
      sourceTier === 1
        ? TIER_1_VI_EXACT_FULL
        : sourceTier === 2
        ? TIER_2_VI_EXACT_PHRASE
        : sourceTier === 3
        ? TIER_3_VI_ALL_IN_ORDER
        : TIER_4_VI_ALL_ANY_ORDER;
    return {
      food,
      score: base + scoreQualityWithinTier(viMatch),
      sourceTier,
      viMatchedRawWords: viMatch.matchedRawWords,
      viAllExactWords: viMatch.allExactWords,
    };
  }

  // Tier 5: Alias, Vietnamese culinary synonym, or product code/ID (evaluated per field, never mixed)
  let bestTier5: number | null = null;
  for (const aliasField of indexed.aliases) {
    if (hasAliasDiacriticConflict(indexed, aliasField, queryTokens, rawQueryTokens)) {
      continue;
    }
    const m = matchFieldTokens(aliasField, queryTokens, rawQueryTokens, queryPhrase);
    if (m) {
      const s = TIER_5_ALIAS_OR_SYNONYM + subTierRank(m.kind) + scoreQualityWithinTier(m);
      if (bestTier5 === null || s > bestTier5) bestTier5 = s;
    }
  }

  // Check product ID / code field ONLY for explicit ID/code queries
  // (full ID match, ID-prefix match like `lyna-ultra`, or queries containing digits like `vdd 3025`, `vpf-000001`, `s2`, `s3`)
  // so ordinary Vietnamese words never accidentally match unrelated food ID slugs.
  const looksLikeCodeQuery =
    queryPhrase === indexed.codeField.phrase ||
    /\d/.test(queryPhrase) ||
    (queryTokens.length >= 2 &&
      indexed.codeField.phrase.startsWith(queryPhrase) &&
      queryTokens[0] === indexed.codeField.words[0]);
  if (looksLikeCodeQuery) {
    const codeMatch = matchFieldTokens(
      indexed.codeField,
      queryTokens,
      rawQueryTokens,
      queryPhrase
    );
    if (codeMatch) {
      const s =
        TIER_5_ALIAS_OR_SYNONYM +
        subTierRank(codeMatch.kind) +
        scoreQualityWithinTier(codeMatch) -
        500;
      if (bestTier5 === null || s > bestTier5) bestTier5 = s;
    }
  }

  // Check curated Vietnamese culinary synonym expansions against Vietnamese name
  for (const synTokens of synonymTokenVariants) {
    const synPhrase = synTokens.join(' ');
    const synViMatch = matchFieldTokens(indexed.viName, synTokens, synTokens, synPhrase);
    if (synViMatch) {
      const s =
        TIER_5_ALIAS_OR_SYNONYM +
        subTierRank(synViMatch.kind) +
        scoreQualityWithinTier(synViMatch) -
        1_000;
      if (bestTier5 === null || s > bestTier5) bestTier5 = s;
    }
  }

  if (bestTier5 !== null) {
    return { food, score: bestTier5, sourceTier: 5 };
  }

  // Tier 6: English name (evaluated strictly inside englishName only)
  if (indexed.englishName) {
    const enMatch = matchFieldTokens(
      indexed.englishName,
      queryTokens,
      rawQueryTokens,
      queryPhrase
    );
    if (enMatch) {
      return {
        food,
        score: TIER_6_ENGLISH_NAME + subTierRank(enMatch.kind) + scoreQualityWithinTier(enMatch),
        sourceTier: 6,
      };
    }
  }

  return null;
}

/**
 * Unaccented multi-token homograph coherence filter:
 * When the user types an unaccented Vietnamese multi-word query (e.g. `"thit bo"`),
 * unrelated foods can accidentally match via different tone/vowel diacritics
 * (`bồ` in `Thịt bồ câu`, `bỏ` in `Thịt vịt bỏ da`, `bơ` in `Mực ống nhồi thịt chiên bơ`, `Quả bơ tươi (phần thịt)`).
 *
 * When a clear dominant accented Vietnamese contiguous phrase reading exists in Tiers 1–2
 * (e.g., `"thịt bò"` appears in 30 foods vs `"thịt bồ"` in 1 food):
 * - Drops Tier 3–4 (non-contiguous / out-of-order) matches whose matched accented words do NOT
 *   belong to any surviving dominant reading's accented word set.
 * - Drops rare Tier 1–2 homograph readings that appear < 1/4 as often as the dominant reading
 *   when the dominant reading has >= 5 exact phrase matches.
 * - Preserves ALL Tier 5 explicit alias/synonym/code matches and Tier 6 English matches untouched.
 */
function applyUnaccentedHomographFilter(
  matches: ScoredMatchDetail[],
  queryHasDiacritics: boolean,
  queryTokenCount: number
): ScoredMatchDetail[] {
  if (queryHasDiacritics || queryTokenCount < 2) return matches;

  const phraseCounts = new Map<string, number>();
  const phraseWordSets = new Map<string, Set<string>>();

  for (const m of matches) {
    if (
      (m.sourceTier === 1 || m.sourceTier === 2) &&
      m.viAllExactWords &&
      m.viMatchedRawWords &&
      m.viMatchedRawWords.length === queryTokenCount
    ) {
      const readingKey = m.viMatchedRawWords.join(' ');
      phraseCounts.set(readingKey, (phraseCounts.get(readingKey) ?? 0) + 1);
      if (!phraseWordSets.has(readingKey)) {
        phraseWordSets.set(readingKey, new Set(m.viMatchedRawWords));
      }
    }
  }

  if (phraseCounts.size === 0) return matches;

  let topCount = 0;
  for (const count of phraseCounts.values()) {
    if (count > topCount) topCount = count;
  }

  // Only enforce coherence when there is a statistically strong dominant contiguous reading
  if (topCount < 3) return matches;

  const survivingReadings = new Set<string>();
  const allowedWordSets: Set<string>[] = [];
  for (const [readingKey, count] of phraseCounts.entries()) {
    // Keep any reading that is reasonably prevalent; drop rare homographs (< 25% of a >= 5 dominant reading)
    const isRareHomograph = topCount >= 5 && count * 4 < topCount;
    if (!isRareHomograph) {
      survivingReadings.add(readingKey);
      allowedWordSets.push(phraseWordSets.get(readingKey)!);
    }
  }

  if (survivingReadings.size === 0) return matches;

  return matches.filter((m) => {
    // Never drop Tier 5 (explicit alias / synonym / product code) or Tier 6 (English name)
    if (m.sourceTier >= 5) return true;

    if (!m.viMatchedRawWords || !m.viAllExactWords) return true;

    if (m.sourceTier === 1 || m.sourceTier === 2) {
      const readingKey = m.viMatchedRawWords.join(' ');
      return survivingReadings.has(readingKey);
    }

    // Tier 3 & Tier 4 (non-contiguous or out-of-order): keep only if every matched accented word
    // agrees with one of the surviving dominant readings (e.g. keeps "Bò xào thịt", drops "Thịt vịt bỏ da" / "Quả bơ ... thịt")
    return allowedWordSets.some((wordSet) =>
      m.viMatchedRawWords!.every((w) => wordSet.has(w))
    );
  });
}

function scoreFuzzyTier(
  indexed: IndexedFood,
  queryTokens: readonly string[],
  rawQueryTokens: readonly string[]
): number | null {
  const viFuzzy = matchFieldFuzzy(indexed.viName, queryTokens, rawQueryTokens);
  if (viFuzzy) {
    return (
      TIER_7_FUZZY_TYPO +
      30_000 +
      viFuzzy.exactCount * 2_000 -
      viFuzzy.fuzzyCount * 1_000 -
      viFuzzy.wordCount * 50
    );
  }

  for (const aliasField of indexed.aliases) {
    if (hasAliasDiacriticConflict(indexed, aliasField, queryTokens, rawQueryTokens)) {
      continue;
    }
    const aliasFuzzy = matchFieldFuzzy(aliasField, queryTokens, rawQueryTokens);
    if (aliasFuzzy) {
      return (
        TIER_7_FUZZY_TYPO +
        20_000 +
        aliasFuzzy.exactCount * 2_000 -
        aliasFuzzy.fuzzyCount * 1_000 -
        aliasFuzzy.wordCount * 50
      );
    }
  }

  if (indexed.englishName) {
    const enFuzzy = matchFieldFuzzy(indexed.englishName, queryTokens, rawQueryTokens);
    if (enFuzzy) {
      return (
        TIER_7_FUZZY_TYPO +
        10_000 +
        enFuzzy.exactCount * 2_000 -
        enFuzzy.fuzzyCount * 1_000 -
        enFuzzy.wordCount * 50
      );
    }
  }

  return null;
}

export interface FoodSearchOptions {
  query: string;
  category?: FoodCategoryV2 | 'all';
  preparationState?: FoodState | 'all';
  favoriteIds?: string[];
  recentIds?: string[];
  onlyFavorites?: boolean;
}

export function searchFoods(foods: Food[], options: FoodSearchOptions): Food[] {
  const {
    query,
    category = 'all',
    preparationState = 'all',
    favoriteIds = [],
    recentIds = [],
    onlyFavorites = false,
  } = options;

  const extractedQuery = extractAlignedTokens(query);
  const queryTokens = extractedQuery.words;
  const rawQueryTokens = extractedQuery.rawWords;
  const queryPhrase = extractedQuery.phrase;

  const favoriteSet = favoriteIds.length > 0 ? new Set(favoriteIds) : null;
  const recentRankMap =
    recentIds.length > 0 ? new Map(recentIds.map((id, idx) => [id, idx])) : null;

  const eligibleFoods: Food[] = [];
  for (const food of foods) {
    if (category !== 'all' && food.category !== category) continue;
    if (preparationState !== 'all' && food.preparationState !== preparationState) continue;
    if (onlyFavorites && (!favoriteSet || !favoriteSet.has(food.id))) continue;
    eligibleFoods.push(food);
  }

  if (queryTokens.length === 0) {
    const scoredEmpty = eligibleFoods.map((food) => {
      let baseScore = 0;
      if (favoriteSet?.has(food.id)) baseScore += 20;
      const recentIdx = recentRankMap?.get(food.id);
      if (recentIdx !== undefined) baseScore += 15 - Math.min(10, recentIdx);
      return { food, score: baseScore };
    });
    scoredEmpty.sort(
      (a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name, 'vi')
    );
    return scoredEmpty.map((s) => s.food);
  }

  const synonymTokenVariants = expandQuerySynonyms(queryPhrase);
  const exactRaw: ScoredMatchDetail[] = [];

  for (const food of eligibleFoods) {
    const indexed = getIndexedFood(food);
    const detail = scoreExactTiers(
      food,
      indexed,
      queryTokens,
      rawQueryTokens,
      queryPhrase,
      synonymTokenVariants
    );
    if (detail) {
      let bonus = 0;
      if (favoriteSet?.has(food.id)) bonus += 5;
      if (recentRankMap?.has(food.id)) bonus += 3;
      exactRaw.push({ ...detail, score: detail.score + bonus });
    }
  }

  if (exactRaw.length > 0) {
    const filteredExact = applyUnaccentedHomographFilter(
      exactRaw,
      extractedQuery.hasDiacritics,
      queryTokens.length
    );
    filteredExact.sort(
      (a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name, 'vi')
    );
    return filteredExact.map((s) => s.food);
  }

  // Tier 7: Strict typo fallback only when no exact/word/alias/English matches exist
  const fuzzyScored: Array<{ food: Food; score: number }> = [];
  for (const food of eligibleFoods) {
    const indexed = getIndexedFood(food);
    const fuzzyScore = scoreFuzzyTier(indexed, queryTokens, rawQueryTokens);
    if (fuzzyScore !== null) {
      let bonus = 0;
      if (favoriteSet?.has(food.id)) bonus += 5;
      if (recentRankMap?.has(food.id)) bonus += 3;
      fuzzyScored.push({ food, score: fuzzyScore + bonus });
    }
  }

  fuzzyScored.sort(
    (a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name, 'vi')
  );
  return fuzzyScored.map((s) => s.food);
}
