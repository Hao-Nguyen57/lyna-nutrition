import { Food, FoodCategoryV2, FoodState } from '../../types/food';

export function normalizeVietnamese(str: string): string {
  return str
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim();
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

  const normQuery = normalizeVietnamese(query);
  const queryTokens = normQuery.split(/\s+/).filter(Boolean);

  const scored: Array<{ food: Food; score: number }> = [];

  for (const food of foods) {
    if (category !== 'all' && food.category !== category) continue;
    if (preparationState !== 'all' && food.preparationState !== preparationState) continue;
    if (onlyFavorites && !favoriteIds.includes(food.id)) continue;

    if (queryTokens.length === 0) {
      let baseScore = 0;
      if (favoriteIds.includes(food.id)) baseScore += 20;
      const recentIdx = recentIds.indexOf(food.id);
      if (recentIdx !== -1) baseScore += 15 - Math.min(10, recentIdx);
      scored.push({ food, score: baseScore });
      continue;
    }

    const haystack = normalizeVietnamese(
      [food.name, food.englishName ?? '', ...food.aliases].join(' ')
    );
    const words = haystack
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter(Boolean);

    let matchScore = 0;
    let allTokensMatched = true;

    for (const token of queryTokens) {
      if (haystack.includes(token)) {
        matchScore += normalizeVietnamese(food.name).startsWith(token) ? 30 : 20;
      } else {
        // Fuzzy check for minor typos (token length >= 3)
        const minDist =
          token.length >= 3
            ? Math.min(...words.map((w) => levenshtein(token, w.slice(0, token.length + 1))))
            : 99;
        if (minDist <= 1) {
          matchScore += 8;
        } else {
          allTokensMatched = false;
          break;
        }
      }
    }

    if (allTokensMatched) {
      if (favoriteIds.includes(food.id)) matchScore += 5;
      if (recentIds.includes(food.id)) matchScore += 3;
      scored.push({ food, score: matchScore });
    }
  }

  scored.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name, 'vi'));
  return scored.map((s) => s.food);
}
