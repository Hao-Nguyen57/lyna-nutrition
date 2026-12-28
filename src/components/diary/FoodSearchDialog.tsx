import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChefHat,
  Clock,
  Edit3,
  Package,
  Plus,
  PlusCircle,
  Search,
  ShieldAlert,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { FOOD_CATEGORIES_V2, getCategoryLabelV2 } from '../../data/foodCategoriesV2';
import { LYNA_PRODUCTS } from '../../data/lynaProducts';
import {
  FOOD_STATE_LABELS,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
} from '../../lib/explorer/foodNutritionExplorer';
import {
  DIETARY_PREFERENCE_OPTIONS,
  getConflictingDietaryLabels,
  matchesDietaryAndAllergyConstraints,
} from '../../lib/diary/dietaryFilter';
import {
  calculateNutrientsForWeight,
  InputUnitMode,
  resolveWeightGramsFromUnit,
} from '../../lib/diary/portionMath';
import { buildCustomRecipe } from '../../lib/diary/recipeBuilder';
import { searchFoods } from '../../lib/diary/search';
import {
  evaluateLynaProductSuitability,
  resolveDailyLynaAllowance,
  searchLynaProducts,
} from '../../lib/lyna/lynaProductEngine';
import { passesStrictRecipeSafety } from '../../lib/planner/allergySafety';
import {
  CustomRecipe,
  EntryMethod,
  MealTypeId,
  RecipeIngredient,
  UserFoodPreferences,
} from '../../types/diary';
import { Food, FoodCategoryV2, FoodState } from '../../types/food';
import { LynaProduct, LynaProductId } from '../../types/lynaProduct';
import { UserProfile } from '../../types/user';
import { MicronutrientId } from '../../types/micronutrients';
import { MICRONUTRIENT_DEFINITIONS } from '../../data/micronutrientDefinitions';
import { MEAL_TYPE_LABELS } from '../../lib/diary/diaryEngine';

interface FoodSearchDialogProps {
  isOpen: boolean;
  targetMealType: MealTypeId;
  allFoods: Food[];
  customRecipes: CustomRecipe[];
  favoriteFoodIds: string[];
  recentFoodIds: string[];
  preferences?: Pick<UserFoodPreferences, 'dietaryPreferences' | 'excludedFoodIds'> | null;
  /** Official Lyna products searchable in Diary add-food dialog (always routed via Lyna preview & limit flow) */
  lynaProducts?: readonly LynaProduct[];
  profile?: UserProfile;
  combinedUsedTodayByProductId?: Partial<Record<LynaProductId, number>>;
  combinedUsedInMealByProductId?: Partial<Record<LynaProductId, number>> | null;
  onSelectLynaProduct?: (product: LynaProduct, mealType: MealTypeId) => void;
  onClose: () => void;
  onToggleFavorite: (foodId: string) => void;
  onAddFood: (params: {
    mealType: MealTypeId;
    food: Food;
    weightG: number;
    quantity: number;
    portionId: string | null;
    portionLabel?: string;
    entryMethod: EntryMethod;
  }) => void;
  onSaveCustomFood: (food: Food) => void;
  onSaveRecipe: (recipe: CustomRecipe) => void;
  onDeleteRecipe: (recipeId: string) => void;
}

type DialogTab = 'search' | 'manual' | 'recipe';

export const FoodSearchDialog: React.FC<FoodSearchDialogProps> = ({
  isOpen,
  targetMealType,
  allFoods,
  customRecipes,
  favoriteFoodIds,
  recentFoodIds,
  preferences = null,
  lynaProducts = LYNA_PRODUCTS,
  profile,
  combinedUsedTodayByProductId,
  combinedUsedInMealByProductId,
  onSelectLynaProduct,
  onClose,
  onToggleFavorite,
  onAddFood,
  onSaveCustomFood,
  onSaveRecipe,
  onDeleteRecipe,
}) => {
  const [tab, setTab] = useState<DialogTab>('search');

  // Tab 1: Search state
  const [query, setQuery] = useState('');
  const [categoryFilter, setCategoryFilter] = useState<FoodCategoryV2 | 'all'>('all');
  const [stateFilter, setStateFilter] = useState<FoodState | 'all'>('all');
  const [onlyFavs, setOnlyFavs] = useState(false);
  const [selectedFood, setSelectedFood] = useState<Food | null>(null);
  const [unitMode, setUnitMode] = useState<InputUnitMode>('g');
  const [quantity, setQuantity] = useState<number>(100);

  // Tab 2: Manual food state
  const [manualName, setManualName] = useState('');
  const [manualWeight, setManualWeight] = useState<number>(100);
  const [manualKcal, setManualKcal] = useState<number>(200);
  const [manualP, setManualP] = useState<string>('');
  const [manualC, setManualC] = useState<string>('');
  const [manualF, setManualF] = useState<string>('');
  const [manualFiber, setManualFiber] = useState<string>('');
  const [manualNote, setManualNote] = useState('');
  const [saveManualToLibrary, setSaveManualToLibrary] = useState(true);
  const [showManualMicros, setShowManualMicros] = useState(false);
  const [manualMicros, setManualMicros] = useState<Partial<Record<MicronutrientId, string>>>({});
  const [manualWaterG, setManualWaterG] = useState<string>('');

  // Tab 3: Recipe builder state
  const [editingRecipeId, setEditingRecipeId] = useState<string | null>(null);
  const [editingRecipeCreatedAt, setEditingRecipeCreatedAt] = useState<string | undefined>(
    undefined
  );
  const [recipeName, setRecipeName] = useState('');
  const [recipeSearch, setRecipeSearch] = useState('');
  const [ingredients, setIngredients] = useState<RecipeIngredient[]>([]);
  const [recipeServings, setRecipeServings] = useState<number>(1);
  const [recipeCookedWeight, setRecipeCookedWeight] = useState<string>('');

  const safeFoods = useMemo(
    () => allFoods.filter((f) => matchesDietaryAndAllergyConstraints(f, preferences)),
    [allFoods, preferences]
  );

  const safeRecipes = useMemo(
    () => customRecipes.filter((r) => passesStrictRecipeSafety(r, allFoods, preferences)),
    [customRecipes, allFoods, preferences]
  );

  const activeFilterLabels = useMemo(
    () =>
      (preferences?.dietaryPreferences ?? []).map(
        (id) => DIETARY_PREFERENCE_OPTIONS.find((o) => o.id === id)?.label ?? id
      ),
    [preferences?.dietaryPreferences]
  );

  const manualNameAllergyConflicts = useMemo(
    () =>
      manualName.trim()
        ? getConflictingDietaryLabels(
            { id: 'manual_preview', name: manualName.trim(), category: 'vietnamese_dishes' },
            preferences
          )
        : [],
    [manualName, preferences]
  );

  const searchResults = useMemo(
    () =>
      searchFoods(safeFoods, {
        query,
        category: categoryFilter,
        preparationState: stateFilter,
        favoriteIds: favoriteFoodIds,
        recentIds: recentFoodIds,
        onlyFavorites: onlyFavs,
      }).slice(0, 40),
    [safeFoods, query, categoryFilter, stateFilter, favoriteFoodIds, recentFoodIds, onlyFavs]
  );

  // Search official Lyna products via the shared Vietnamese/code search engine whenever user types a query
  const lynaSearchResults = useMemo(() => {
    if (!query.trim() || onlyFavs) return [];
    if (categoryFilter !== 'all' && categoryFilter !== 'packaged_foods') return [];
    if (stateFilter !== 'all' && stateFilter !== 'ready') return [];
    return searchLynaProducts(
      lynaProducts.filter((p) => p.visible),
      query
    );
  }, [lynaProducts, query, onlyFavs, categoryFilter, stateFilter]);

  const recentFoods = useMemo(
    () =>
      recentFoodIds
        .map((id) => safeFoods.find((f) => f.id === id))
        .filter((f): f is Food => Boolean(f))
        .slice(0, 5),
    [recentFoodIds, safeFoods]
  );

  const recipeSearchResults = useMemo(
    () =>
      recipeSearch.trim()
        ? searchFoods(
            safeFoods.filter((f) => !f.servingOnly),
            { query: recipeSearch }
          ).slice(0, 8)
        : [],
    [safeFoods, recipeSearch]
  );

  const liveRecipePreview = useMemo(
    () =>
      buildCustomRecipe({
        id: editingRecipeId ?? undefined,
        createdAt: editingRecipeCreatedAt,
        name: recipeName || 'Món ăn tự tạo',
        ingredients,
        totalCookedWeightG:
          recipeCookedWeight.trim() !== '' && Number(recipeCookedWeight) > 0
            ? Number(recipeCookedWeight)
            : null,
        servings: recipeServings,
        allFoods,
      }),
    [
      editingRecipeId,
      editingRecipeCreatedAt,
      recipeName,
      ingredients,
      recipeCookedWeight,
      recipeServings,
      allFoods,
    ]
  );

  const resetRecipeForm = () => {
    setEditingRecipeId(null);
    setEditingRecipeCreatedAt(undefined);
    setRecipeName('');
    setIngredients([]);
    setRecipeServings(1);
    setRecipeCookedWeight('');
  };

  const handleStartEditRecipe = (rec: CustomRecipe) => {
    setEditingRecipeId(rec.id);
    setEditingRecipeCreatedAt(rec.createdAt);
    setRecipeName(rec.name);
    setIngredients(rec.ingredients.map((i) => ({ ...i })));
    setRecipeServings(rec.servings);
    setRecipeCookedWeight(rec.totalCookedWeightG ? String(rec.totalCookedWeightG) : '');
  };

  if (!isOpen) return null;

  const handleSelectFood = (food: Food) => {
    setSelectedFood(food);
    if (food.portions.length > 0) {
      setUnitMode(food.portions[0].id);
      setQuantity(1);
    } else {
      setUnitMode('g');
      setQuantity(100);
    }
  };

  const resolvedWeight = selectedFood
    ? resolveWeightGramsFromUnit(selectedFood, unitMode, quantity)
    : null;

  const liveNutrients =
    selectedFood && resolvedWeight?.valid
      ? calculateNutrientsForWeight(selectedFood.nutrientsPer100g, resolvedWeight.weightG)
      : null;

  const handleConfirmSelectedFood = () => {
    if (!selectedFood || !resolvedWeight?.valid) return;
    if (!matchesDietaryAndAllergyConstraints(selectedFood, preferences)) return;
    onAddFood({
      mealType: targetMealType,
      food: selectedFood,
      weightG: resolvedWeight.weightG,
      quantity,
      portionId:
        unitMode !== 'g' && unitMode !== 'kg' && unitMode !== 'ml' ? unitMode : null,
      portionLabel: resolvedWeight.portionLabel,
      entryMethod: 'search',
    });
    setSelectedFood(null);
    onClose();
  };

  const handleConfirmManualFood = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualName.trim() || manualWeight <= 0 || manualKcal < 0) return;
    if (manualNameAllergyConflicts.length > 0) return;

    const pVal = manualP.trim() !== '' ? Number(manualP) : null;
    const cVal = manualC.trim() !== '' ? Number(manualC) : null;
    const fVal = manualF.trim() !== '' ? Number(manualF) : null;
    const fibVal = manualFiber.trim() !== '' ? Number(manualFiber) : null;
    const incompleteMacros = pVal === null || cVal === null || fVal === null;

    const factor = 100 / manualWeight;
    const r1 = (v: number | null) =>
      v === null || !Number.isFinite(v) ? null : Math.round(v * factor * 10) / 10;

    const customMicronutrientsPer100g: Partial<Record<MicronutrientId, number | null>> = {};
    for (const def of MICRONUTRIENT_DEFINITIONS) {
      const raw = manualMicros[def.id];
      if (raw !== undefined && raw.trim() !== '') {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 0) {
          customMicronutrientsPer100g[def.id] = parsed * factor;
        }
      }
    }
    const customWaterGPer100g =
      manualWaterG.trim() !== '' && Number.isFinite(Number(manualWaterG)) && Number(manualWaterG) >= 0
        ? Number(manualWaterG) * factor
        : null;

    const customFood: Food = {
      id: `custom_${Date.now()}`,
      name: manualName.trim(),
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'ready',
      nutrientsPer100g: {
        energyKcal: Math.round(manualKcal * factor),
        proteinG: r1(pVal),
        carbohydrateG: r1(cVal),
        fatG: r1(fVal),
        fiberG: r1(fibVal),
        totalSugarG: null,
        sodiumMg:
          customMicronutrientsPer100g.sodium !== undefined &&
          customMicronutrientsPer100g.sodium !== null
            ? Math.round(customMicronutrientsPer100g.sodium)
            : null,
      },
      portions: [
        {
          id: 'custom-serving',
          label: `1 phần (${manualWeight}g)`,
          quantity: 1,
          weightG: manualWeight,
          source: 'Người dùng tự nhập',
          isEstimated: true,
        },
      ],
      source: 'Người dùng tự nhập',
      dataVersion: 'user-custom',
      verificationStatus: 'user_custom',
      limitNote: manualNote.trim() || undefined,
      isCustom: true,
      incompleteMacros,
      customMicronutrientsPer100g:
        Object.keys(customMicronutrientsPer100g).length > 0
          ? customMicronutrientsPer100g
          : undefined,
      customWaterGPer100g,
    };

    if (saveManualToLibrary) {
      onSaveCustomFood(customFood);
    }

    onAddFood({
      mealType: targetMealType,
      food: customFood,
      weightG: manualWeight,
      quantity: 1,
      portionId: 'custom-serving',
      portionLabel: `1 phần (${manualWeight}g)`,
      entryMethod: 'manual',
    });

    setManualName('');
    setManualP('');
    setManualC('');
    setManualF('');
    setManualFiber('');
    setManualNote('');
    setManualMicros({});
    setManualWaterG('');
    setShowManualMicros(false);
    onClose();
  };

  const handleAddRecipeToMeal = (recipe: CustomRecipe) => {
    const servingWeight =
      recipe.totalCookedWeightG && recipe.servings > 0
        ? Math.round((recipe.totalCookedWeightG / recipe.servings) * 10) / 10
        : Math.round(
            (recipe.ingredients.reduce((s, i) => s + i.weightG, 0) /
              Math.max(1, recipe.servings)) *
              10
          ) / 10;

    const safeWeight = Math.max(10, servingWeight);
    const factor = 100 / safeWeight;
    const scale100 = (v: number | null) =>
      v === null ? null : Math.round(v * factor * 10) / 10;

    const recipeMicrosPer100g: Partial<Record<MicronutrientId, number | null>> = {};
    if (recipe.perServingMicronutrients) {
      for (const [k, entry] of Object.entries(recipe.perServingMicronutrients)) {
        if (entry && entry.amount !== null) {
          recipeMicrosPer100g[k as MicronutrientId] = entry.amount * factor;
        }
      }
    }

    const recipeAsFood: Food = {
      id: recipe.id,
      name: `${recipe.name} (Công thức tự tạo)`,
      aliases: [],
      category: 'vietnamese_dishes',
      preparationState: 'cooked',
      nutrientsPer100g: {
        energyKcal: Math.round(recipe.perServingNutrients.energyKcal * factor),
        proteinG: scale100(recipe.perServingNutrients.proteinG),
        carbohydrateG: scale100(recipe.perServingNutrients.carbohydrateG),
        fatG: scale100(recipe.perServingNutrients.fatG),
        fiberG: scale100(recipe.perServingNutrients.fiberG),
        totalSugarG: scale100(recipe.perServingNutrients.totalSugarG),
        sodiumMg:
          recipe.perServingNutrients.sodiumMg !== null
            ? Math.round(recipe.perServingNutrients.sodiumMg * factor)
            : null,
      },
      portions: [
        {
          id: 'recipe-serving',
          label: `1 khẩu phần (~${safeWeight}g)`,
          quantity: 1,
          weightG: safeWeight,
          source: 'Công thức cá nhân',
          isEstimated: recipe.isEstimated,
        },
      ],
      source: 'Công thức cá nhân',
      dataVersion: 'recipe-v1',
      verificationStatus: 'recipe_calculated',
      isCustom: true,
      customMicronutrientsPer100g:
        Object.keys(recipeMicrosPer100g).length > 0 ? recipeMicrosPer100g : undefined,
      customWaterGPer100g:
        recipe.perServingWaterG !== null && recipe.perServingWaterG !== undefined
          ? recipe.perServingWaterG * factor
          : null,
    };

    onAddFood({
      mealType: targetMealType,
      food: recipeAsFood,
      weightG: safeWeight,
      quantity: 1,
      portionId: 'recipe-serving',
      portionLabel: `1 khẩu phần`,
      entryMethod: 'recipe',
    });
    onClose();
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-white w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold text-slate-900">
              Thêm món vào {MEAL_TYPE_LABELS[targetMealType]}
            </h3>
            <p className="text-xs text-slate-500">
              Tìm từ thư viện 1.300+ thực phẩm &amp; món Việt, tự nhập món ngoài hoặc tạo công thức
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl hover:bg-slate-100 text-slate-500"
            aria-label="Đóng"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Mode Tabs */}
        <div className="px-5 pt-3 flex gap-2 border-b border-slate-100 pb-3">
          <button
            type="button"
            onClick={() => setTab('search')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
              tab === 'search'
                ? 'bg-[#176B57] text-white'
                : 'bg-[#F3F6F5] text-slate-600'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            Tìm thực phẩm
          </button>
          <button
            type="button"
            onClick={() => setTab('manual')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
              tab === 'manual'
                ? 'bg-[#176B57] text-white'
                : 'bg-[#F3F6F5] text-slate-600'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            Nhập thủ công
          </button>
          <button
            type="button"
            onClick={() => setTab('recipe')}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ${
              tab === 'recipe'
                ? 'bg-[#176B57] text-white'
                : 'bg-[#F3F6F5] text-slate-600'
            }`}
          >
            <ChefHat className="w-3.5 h-3.5" />
            Tạo món từ nguyên liệu
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {(activeFilterLabels.length > 0 || (preferences?.excludedFoodIds?.length ?? 0) > 0) && (
            <div className="rounded-xl border border-[#176B57]/25 bg-[#176B57]/8 px-3 py-2 text-[11px] text-[#176B57] flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Đang áp dụng bộ lọc dị ứng / loại trừ:{' '}
                <strong>
                  {[
                    ...activeFilterLabels,
                    ...(preferences?.excludedFoodIds?.length
                      ? [`${preferences.excludedFoodIds.length} món loại trừ`]
                      : []),
                  ].join(', ')}
                </strong>
                . Các thực phẩm chứa dị nguyên liên quan đã được ẩn và chặn thêm.
              </span>
            </div>
          )}

          {tab === 'search' && (
            <>
              {/* Search & Filters */}
              <div className="space-y-2.5">
                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    data-testid="diary-search-input"
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="Tìm có dấu hoặc không dấu (vd: com tam, pho bo, uc ga...)"
                    className="w-full rounded-xl border border-slate-200 pl-10 pr-4 py-2.5 text-sm focus:outline-none focus:border-[#176B57]"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <select
                    value={categoryFilter}
                    onChange={(e) => setCategoryFilter(e.target.value as FoodCategoryV2 | 'all')}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
                  >
                    <option value="all">Tất cả 13 nhóm</option>
                    {FOOD_CATEGORIES_V2.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.label}
                      </option>
                    ))}
                  </select>

                  <select
                    value={stateFilter}
                    onChange={(e) => setStateFilter(e.target.value as FoodState | 'all')}
                    className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs bg-white"
                  >
                    <option value="all">Mọi trạng thái</option>
                    <option value="cooked">Đã nấu chín</option>
                    <option value="raw">Sống / Tươi</option>
                    <option value="ready">Ăn liền / Pha sẵn</option>
                  </select>

                  <button
                    type="button"
                    onClick={() => setOnlyFavs(!onlyFavs)}
                    className={`inline-flex items-center gap-1 px-3 py-1.5 rounded-xl text-xs font-medium border ${
                      onlyFavs
                        ? 'bg-[#E5AD52]/20 border-[#E5AD52] text-[#8c5d12]'
                        : 'bg-white border-slate-200 text-slate-600'
                    }`}
                  >
                    <Star className="w-3.5 h-3.5" />
                    Yêu thích
                  </button>
                </div>
              </div>

              {/* Recent foods chips */}
              {recentFoods.length > 0 && !query && (
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5 flex items-center gap-1">
                    <Clock className="w-3 h-3" />
                    Dùng gần đây
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {recentFoods.map((rf) => (
                      <button
                        key={rf.id}
                        type="button"
                        onClick={() => handleSelectFood(rf)}
                        className="px-2.5 py-1 rounded-lg bg-[#F3F6F5] hover:bg-[#176B57]/10 text-xs text-slate-700 font-medium"
                      >
                        {rf.name}
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {/* Selected Food Portion Editor */}
              {selectedFood && (
                <div className="rounded-2xl border-2 border-[#176B57] bg-[#176B57]/5 p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-semibold uppercase text-[#176B57]">
                        {getCategoryLabelV2(selectedFood.category)} ·{' '}
                        {selectedFood.verificationStatus === 'official'
                          ? 'Dữ liệu chính thức'
                          : selectedFood.verificationStatus === 'recipe_calculated'
                          ? 'Tính từ công thức'
                          : selectedFood.verificationStatus === 'user_custom'
                          ? 'Người dùng tự nhập'
                          : selectedFood.verificationStatus === 'needs_confirmation'
                          ? 'Cần xác nhận'
                          : 'Ước tính tham khảo'}
                      </span>
                      <h4 className="text-sm font-bold text-slate-900">{selectedFood.name}</h4>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedFood(null)}
                      className="text-xs text-slate-500 hover:text-slate-800"
                    >
                      Chọn món khác
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        {selectedFood.servingOnly ? 'Số suất' : 'Số lượng'}
                      </label>
                      <input
                        type="number"
                        step={selectedFood.servingOnly ? '0.5' : '0.1'}
                        min={selectedFood.servingOnly ? 0.5 : 0.1}
                        value={quantity || ''}
                        onChange={(e) => setQuantity(Number(e.target.value))}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-1">
                        Đơn vị quy đổi
                      </label>
                      <select
                        value={unitMode}
                        onChange={(e) => {
                          const next = e.target.value;
                          setUnitMode(next);
                          if (next === 'g') setQuantity(100);
                          else if (next === 'kg') setQuantity(0.2);
                          else if (next === 'ml') setQuantity(200);
                          else setQuantity(1);
                        }}
                        className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                      >
                        {!selectedFood.servingOnly && <option value="g">Gram (g)</option>}
                        {!selectedFood.servingOnly && <option value="kg">Kilogram (kg)</option>}
                        {!selectedFood.servingOnly && selectedFood.densityGPerMl && (
                          <option value="ml">Mililit (ml)</option>
                        )}
                        {selectedFood.portions.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  {selectedFood.servingOnly && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap gap-1.5">
                        {[0.5, 1, 1.5, 2].map((preset) => (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => setQuantity(preset)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border ${
                              quantity === preset
                                ? 'bg-[#176B57] text-white border-[#176B57]'
                                : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                            }`}
                          >
                            {preset} suất
                          </button>
                        ))}
                      </div>
                      <p className="text-[11px] text-[#8c5d12] bg-[#E5AD52]/15 border border-[#E5AD52]/40 rounded-lg px-2.5 py-1.5">
                        Ước lượng theo 1 suất chuẩn của Viện Dinh dưỡng (không quy đổi gam).
                      </p>
                    </div>
                  )}

                  {resolvedWeight && !resolvedWeight.valid && (
                    <p className="text-xs text-[#C76C58]">{resolvedWeight.error}</p>
                  )}

                  {liveNutrients && resolvedWeight?.valid && (
                    <div className="rounded-xl bg-white p-3 grid grid-cols-5 gap-2 text-center text-xs border border-slate-200/80">
                      <div>
                        <span className="text-[10px] text-slate-400 block">
                          {selectedFood.servingOnly ? 'Khẩu phần' : 'Khối lượng'}
                        </span>
                        <strong className="text-slate-800">
                          {selectedFood.servingOnly
                            ? `${quantity} suất`
                            : `${resolvedWeight.weightG} g`}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Năng lượng</span>
                        <strong className="text-[#176B57]">{liveNutrients.energyKcal} kcal</strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Protein</span>
                        <strong className="text-[#4D86C5]">
                          {liveNutrients.proteinG !== null ? `${liveNutrients.proteinG}g` : '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Carb</span>
                        <strong className="text-[#54A987]">
                          {liveNutrients.carbohydrateG !== null
                            ? `${liveNutrients.carbohydrateG}g`
                            : '—'}
                        </strong>
                      </div>
                      <div>
                        <span className="text-[10px] text-slate-400 block">Lipid</span>
                        <strong className="text-[#DDA649]">
                          {liveNutrients.fatG !== null ? `${liveNutrients.fatG}g` : '—'}
                        </strong>
                      </div>
                    </div>
                  )}

                  <button
                    type="button"
                    disabled={!resolvedWeight?.valid}
                    onClick={handleConfirmSelectedFood}
                    className="w-full py-2.5 rounded-xl bg-[#176B57] text-white text-sm font-semibold hover:bg-[#135948] disabled:opacity-40"
                  >
                    Xác nhận thêm vào {MEAL_TYPE_LABELS[targetMealType]}
                  </button>
                </div>
              )}

              {/* Search Results List */}
              {!selectedFood && (
                <div className="space-y-3">
                  {/* Matched Official Lyna Products — ALWAYS routed through LynaProductPreviewModal controls */}
                  {lynaSearchResults.length > 0 && (
                    <div
                      data-testid="diary-search-lyna-section"
                      className="rounded-2xl border border-[#176B57]/35 bg-[#F3F8F6]/80 overflow-hidden"
                    >
                      <div className="px-3.5 py-2 bg-[#176B57]/10 border-b border-[#176B57]/15 flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-[#176B57]">
                          <Package className="w-3.5 h-3.5" />
                          Sản phẩm Lyna ({lynaSearchResults.length})
                        </span>
                        <span className="text-[10.5px] text-slate-600">
                          Kiểm tra độ tuổi, dị ứng &amp; giới hạn liều trước khi ghi
                        </span>
                      </div>
                      <div className="divide-y divide-[#176B57]/10">
                        {lynaSearchResults.map((prod) => {
                          const effectiveAge = profile?.age ?? 25;
                          const usedToday = combinedUsedTodayByProductId?.[prod.id] ?? 0;
                          const usedInMeal = combinedUsedInMealByProductId?.[prod.id] ?? 0;
                          const allowance = resolveDailyLynaAllowance(
                            prod,
                            effectiveAge,
                            usedToday,
                            usedInMeal
                          );
                          const suitability = profile
                            ? evaluateLynaProductSuitability(
                                prod,
                                profile,
                                preferences
                                  ? {
                                      dietaryPreferences: preferences.dietaryPreferences,
                                      excludedFoodIds: preferences.excludedFoodIds,
                                    }
                                  : null
                              )
                            : null;
                          const hasAllergyConflict = Boolean(
                            suitability &&
                              (suitability.blockedByVerifiedAllergy || suitability.isExcluded)
                          );
                          const maxAllowedInMealNow = Math.max(
                            0,
                            Math.round(
                              Math.min(allowance.remainingInMealServings, allowance.remainingServings) * 100
                            ) / 100
                          );
                          const statusLine = hasAllergyConflict
                            ? suitability?.reasons[0] ?? 'Không phù hợp bộ lọc dị ứng/chế độ ăn hiện tại.'
                            : !allowance.eligibleByAge
                            ? allowance.doseDescription
                            : allowance.isDailyMaxReached
                            ? `Đã đủ ${allowance.usedTodayServings.toLocaleString('vi-VN')}/${allowance.maxDailyServings.toLocaleString('vi-VN')} ${prod.servingUnitShort}/ngày`
                            : allowance.isMealMaxReached
                            ? `Đã đủ ${allowance.usedInMealServings.toLocaleString('vi-VN')}/${allowance.perDoseServings.toLocaleString('vi-VN')} ${prod.servingUnitShort} ở ${MEAL_TYPE_LABELS[targetMealType]} · Còn ${allowance.remainingServings.toLocaleString('vi-VN')}/${allowance.maxDailyServings.toLocaleString('vi-VN')} ${prod.servingUnitShort} cho bữa khác`
                            : `Còn ${maxAllowedInMealNow.toLocaleString('vi-VN')}/${allowance.perDoseServings.toLocaleString('vi-VN')} ${prod.servingUnitShort} cho bữa này · Còn ${allowance.remainingServings.toLocaleString('vi-VN')}/${allowance.maxDailyServings.toLocaleString('vi-VN')} ${prod.servingUnitShort}/ngày`;

                          return (
                            <div
                              key={prod.id}
                              data-testid={`diary-search-lyna-item-${prod.id}`}
                              className="p-3 flex items-center justify-between gap-3 bg-white/70 hover:bg-white transition-colors"
                            >
                              <div className="flex items-start gap-2.5 min-w-0">
                                {prod.imageUrl && (
                                  <img
                                    src={prod.imageUrl}
                                    alt={prod.shortName}
                                    className="w-10 h-10 rounded-lg object-cover border border-[#176B57]/20 bg-white shrink-0"
                                  />
                                )}
                                <div className="min-w-0">
                                  <div className="flex flex-wrap items-center gap-1.5">
                                    <span className="px-1.5 py-0.5 rounded bg-[#176B57] text-white text-[10px] font-semibold">
                                      Sản phẩm Lyna
                                    </span>
                                    <p className="text-sm font-bold text-slate-900 truncate">
                                      {prod.name}
                                    </p>
                                  </div>
                                  <p className="text-[11px] text-slate-500 mt-0.5">
                                    {prod.brand} · Đơn vị: {prod.servingUnitShort} · Mã:{' '}
                                    <code>{prod.id}</code>
                                  </p>
                                  <p
                                    className={`text-[11px] mt-0.5 font-medium ${
                                      hasAllergyConflict || !allowance.eligibleByAge
                                        ? 'text-[#9a4635]'
                                        : 'text-[#176B57]'
                                    }`}
                                  >
                                    {statusLine}
                                  </p>
                                </div>
                              </div>
                              <button
                                type="button"
                                data-testid={`diary-search-lyna-select-${prod.id}`}
                                disabled={!onSelectLynaProduct}
                                onClick={() => {
                                  if (!onSelectLynaProduct) return;
                                  onClose();
                                  onSelectLynaProduct(prod, targetMealType);
                                }}
                                className="px-3 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold shrink-0 disabled:opacity-40 disabled:cursor-not-allowed"
                              >
                                Xem &amp; Thêm
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {(searchResults.length > 0 || lynaSearchResults.length === 0) && (
                    <div className="divide-y divide-slate-100 border border-slate-200/80 rounded-2xl overflow-hidden">
                      {searchResults.length === 0 ? (
                        <div className="p-6 text-center text-xs text-slate-500">
                          Không tìm thấy thực phẩm phù hợp. Bạn có thể chuyển sang tab{' '}
                          <button
                            type="button"
                            onClick={() => setTab('manual')}
                            className="text-[#176B57] font-semibold underline"
                          >
                            Nhập thủ công
                          </button>
                          .
                        </div>
                      ) : (
                        searchResults.map((food) => {
                          const isFav = favoriteFoodIds.includes(food.id);
                          return (
                            <div
                              key={food.id}
                              className="p-3 hover:bg-[#F3F6F5] flex items-center justify-between gap-3"
                            >
                              <button
                                type="button"
                            onClick={() => handleSelectFood(food)}
                            className="flex-1 text-left min-w-0"
                          >
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-sm font-medium text-slate-900">
                                {food.name}
                              </span>
                              <span
                                className="text-[10px] px-1.5 py-0.5 rounded font-semibold"
                                style={{
                                  color: FOOD_STATE_TEXT_COLORS[food.preparationState],
                                  backgroundColor: FOOD_STATE_PILL_BG[food.preparationState],
                                }}
                              >
                                {FOOD_STATE_LABELS[food.preparationState]}
                              </span>
                              {food.servingOnly && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12] font-medium">
                                  Theo 1 suất
                                </span>
                              )}
                              {food.isCustom && (
                                <span className="text-[10px] px-1.5 py-0.5 rounded bg-[#E5AD52]/20 text-[#8c5d12]">
                                  Tự nhập
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 mt-0.5">
                              {food.servingOnly ? '1 suất' : '100g'}:{' '}
                              <strong>{food.nutrientsPer100g.energyKcal} kcal</strong> · P{' '}
                              {food.nutrientsPer100g.proteinG ?? '—'}g / C{' '}
                              {food.nutrientsPer100g.carbohydrateG ?? '—'}g / L{' '}
                              {food.nutrientsPer100g.fatG ?? '—'}g
                            </p>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => onToggleFavorite(food.id)}
                              className={`p-1.5 rounded-lg ${
                                isFav ? 'text-[#E5AD52]' : 'text-slate-300 hover:text-slate-500'
                              }`}
                              title="Đánh dấu yêu thích"
                            >
                              <Star className="w-4 h-4 fill-current" />
                            </button>
                            <button
                              type="button"
                              onClick={() => handleSelectFood(food)}
                              className="p-1.5 rounded-lg bg-[#176B57]/10 text-[#176B57] hover:bg-[#176B57]/20"
                              title="Chọn món này"
                            >
                              <Plus className="w-4 h-4" />
                            </button>
                          </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              )}
            </>
          )}

          {tab === 'manual' && (
            <form onSubmit={handleConfirmManualFood} className="space-y-4">
              <div className="rounded-xl bg-[#F3F6F5] p-3 text-xs text-slate-600">
                Nếu chỉ biết tổng calo mà chưa rõ Macro, bạn có thể để trống Protein/Carb/Lipid; hệ thống sẽ đánh dấu <strong>dữ liệu Macro chưa đầy đủ</strong> thay vì tự đoán.
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tên món ăn *
                  </label>
                  <input
                    type="text"
                    required
                    value={manualName}
                    onChange={(e) => setManualName(e.target.value)}
                    placeholder="Ví dụ: Cơm gà Hội An ngoài quán"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Khối lượng khẩu phần (g) *
                  </label>
                  <input
                    type="number"
                    required
                    min={1}
                    value={manualWeight || ''}
                    onChange={(e) => setManualWeight(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Tổng năng lượng (kcal) *
                  </label>
                  <input
                    type="number"
                    required
                    min={0}
                    value={manualKcal}
                    onChange={(e) => setManualKcal(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Protein (g) – không bắt buộc
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={manualP}
                    onChange={(e) => setManualP(e.target.value)}
                    placeholder="Để trống nếu chưa rõ"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Carbohydrate (g) – không bắt buộc
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={manualC}
                    onChange={(e) => setManualC(e.target.value)}
                    placeholder="Để trống nếu chưa rõ"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Lipid (g) – không bắt buộc
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={manualF}
                    onChange={(e) => setManualF(e.target.value)}
                    placeholder="Để trống nếu chưa rõ"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 mb-1">
                    Chất xơ (g) – không bắt buộc
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min={0}
                    value={manualFiber}
                    onChange={(e) => setManualFiber(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div>
                <button
                  type="button"
                  onClick={() => setShowManualMicros((v) => !v)}
                  className="text-xs font-semibold text-[#176B57] hover:underline"
                >
                  {showManualMicros
                    ? '− Ẩn phần nhập vi chất & độ ẩm tùy chọn'
                    : '+ Nhập vi chất & độ ẩm cho khẩu phần này (tùy chọn · gắn nhãn Người dùng nhập)'}
                </button>
                {showManualMicros && (
                  <div className="mt-2.5 rounded-xl bg-[#F3F6F5] p-3 grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                    {MICRONUTRIENT_DEFINITIONS.filter(
                      (d) => d.priority === 'primary' || d.id === 'vitamin_b7' || d.id === 'iodine'
                    ).map((def) => (
                      <div key={def.id}>
                        <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                          {def.shortLabel} ({def.unit})
                        </label>
                        <input
                          type="number"
                          step="0.01"
                          min={0}
                          value={manualMicros[def.id] ?? ''}
                          onChange={(e) =>
                            setManualMicros((prev) => ({ ...prev, [def.id]: e.target.value }))
                          }
                          placeholder="Trống = chưa rõ"
                          className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                        />
                      </div>
                    ))}
                    <div>
                      <label className="block text-[11px] font-medium text-slate-600 mb-0.5">
                        Nước trong món (g)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min={0}
                        value={manualWaterG}
                        onChange={(e) => setManualWaterG(e.target.value)}
                        placeholder="Trống = chưa rõ"
                        className="w-full rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 mb-1">
                  Ghi chú
                </label>
                <input
                  type="text"
                  value={manualNote}
                  onChange={(e) => setManualNote(e.target.value)}
                  placeholder="Ví dụ: Quán gần công ty, ít dầu"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-xs text-slate-700">
                <input
                  type="checkbox"
                  checked={saveManualToLibrary}
                  onChange={(e) => setSaveManualToLibrary(e.target.checked)}
                />
                Lưu món này vào thư viện cá nhân để dùng lại
              </label>

              {manualNameAllergyConflicts.length > 0 && (
                <div className="rounded-xl border border-[#C76C58]/50 bg-[#C76C58]/10 px-3 py-2.5 text-xs text-[#9a4635] flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>
                    Món <strong>{manualName.trim()}</strong> xung đột với bộ lọc dị ứng đang bật:{' '}
                    <strong>{manualNameAllergyConflicts.join(', ')}</strong>. Không thể thêm vào bữa ăn khi bộ lọc này đang kích hoạt.
                  </span>
                </div>
              )}

              <button
                type="submit"
                disabled={manualNameAllergyConflicts.length > 0}
                className="w-full py-2.5 rounded-xl bg-[#176B57] text-white text-sm font-semibold hover:bg-[#135948] disabled:opacity-40 disabled:cursor-not-allowed"
              >
                Thêm món thủ công vào {MEAL_TYPE_LABELS[targetMealType]}
              </button>
            </form>
          )}

          {tab === 'recipe' && (
            <div className="space-y-5">
              {/* Saved Recipes List */}
              {safeRecipes.length > 0 && (
                <div className="space-y-2">
                  <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Công thức đã lưu ({safeRecipes.length})
                  </h4>
                  <div className="space-y-2">
                    {safeRecipes.map((rec) => (
                      <div
                        key={rec.id}
                        className="rounded-xl border border-slate-200 p-3 flex items-center justify-between gap-2"
                      >
                        <div>
                          <p className="text-sm font-semibold text-slate-900">{rec.name}</p>
                          <p className="text-xs text-slate-500">
                            1/{rec.servings} phần: <strong>{rec.perServingNutrients.energyKcal} kcal</strong> · P{' '}
                            {rec.perServingNutrients.proteinG ?? '—'}g / C{' '}
                            {rec.perServingNutrients.carbohydrateG ?? '—'}g / L{' '}
                            {rec.perServingNutrients.fatG ?? '—'}g
                            {rec.isEstimated ? ' (Ước tính)' : ''}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleAddRecipeToMeal(rec)}
                            className="px-2.5 py-1.5 rounded-lg bg-[#176B57] text-white text-xs font-semibold"
                          >
                            + 1 phần
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEditRecipe(rec)}
                            className="p-1.5 rounded-lg text-slate-600 hover:bg-slate-100"
                            title="Chỉnh sửa công thức"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              if (editingRecipeId === rec.id) resetRecipeForm();
                              onDeleteRecipe(rec.id);
                            }}
                            className="p-1.5 rounded-lg text-[#C76C58] hover:bg-[#C76C58]/10"
                            title="Xóa công thức"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* New / Edit Recipe Builder */}
              <div className="rounded-2xl border border-slate-200 p-4 space-y-3 bg-[#F3F6F5]/50">
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-sm font-semibold text-slate-900">
                    {editingRecipeId ? 'Chỉnh sửa công thức đã lưu' : 'Tạo công thức món ăn mới'}
                  </h4>
                  {editingRecipeId && (
                    <button
                      type="button"
                      onClick={resetRecipeForm}
                      className="text-xs font-medium text-slate-500 hover:text-slate-800"
                    >
                      Hủy sửa
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="text"
                    value={recipeName}
                    onChange={(e) => setRecipeName(e.target.value)}
                    placeholder="Tên món (vd: Cơm gà tự nấu)"
                    className="sm:col-span-2 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
                  />
                  <input
                    type="number"
                    min={1}
                    value={recipeServings}
                    onChange={(e) => setRecipeServings(Math.max(1, Number(e.target.value)))}
                    placeholder="Số phần"
                    className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs sm:text-sm"
                    title="Số khẩu phần"
                  />
                </div>

                <div>
                  <input
                    type="text"
                    value={recipeSearch}
                    onChange={(e) => setRecipeSearch(e.target.value)}
                    placeholder="Tìm nguyên liệu để thêm (vd: com trang, uc ga, dau an...)"
                    className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                  />
                  {recipeSearchResults.length > 0 && (
                    <div className="mt-1 rounded-xl border border-slate-200 bg-white divide-y divide-slate-100 max-h-40 overflow-y-auto">
                      {recipeSearchResults.map((f) => (
                        <button
                          key={f.id}
                          type="button"
                          onClick={() => {
                            setIngredients((prev) => [
                              ...prev,
                              {
                                id: `ing_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                                foodId: f.id,
                                foodName: f.name,
                                weightG: 100,
                                nutrientsPer100g: f.nutrientsPer100g,
                              },
                            ]);
                            setRecipeSearch('');
                          }}
                          className="w-full text-left px-3 py-2 text-xs hover:bg-slate-50 flex items-center justify-between"
                        >
                          <span>{f.name}</span>
                          <span className="text-[#176B57] font-semibold">+ Thêm</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {ingredients.length > 0 && (
                  <div className="space-y-1.5">
                    {ingredients.map((ing) => (
                      <div
                        key={ing.id}
                        className="flex items-center justify-between gap-2 bg-white rounded-xl px-3 py-2 border border-slate-200/70 text-xs"
                      >
                        <span className="truncate flex-1 font-medium">{ing.foodName}</span>
                        <input
                          type="number"
                          min={1}
                          value={ing.weightG}
                          onChange={(e) =>
                            setIngredients((prev) =>
                              prev.map((x) =>
                                x.id === ing.id ? { ...x, weightG: Number(e.target.value) } : x
                              )
                            )
                          }
                          className="w-16 rounded-lg border border-slate-200 px-2 py-1 text-right"
                        />
                        <span className="text-slate-400">g</span>
                        <button
                          type="button"
                          onClick={() =>
                            setIngredients((prev) => prev.filter((x) => x.id !== ing.id))
                          }
                          className="text-[#C76C58] p-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}

                    <div className="flex items-center gap-2 pt-1">
                      <input
                        type="number"
                        min={1}
                        value={recipeCookedWeight}
                        onChange={(e) => setRecipeCookedWeight(e.target.value)}
                        placeholder="Khối lượng thành phẩm (g) – nếu có"
                        className="flex-1 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs"
                      />
                    </div>

                    <div className="rounded-xl bg-white p-3 text-xs border border-slate-200">
                      <p className="font-semibold text-slate-800">
                        Mỗi khẩu phần (1/{recipeServings}):{' '}
                        <span className="text-[#176B57]">
                          {liveRecipePreview.perServingNutrients.energyKcal} kcal
                        </span>{' '}
                        · P {liveRecipePreview.perServingNutrients.proteinG ?? '—'}g · C{' '}
                        {liveRecipePreview.perServingNutrients.carbohydrateG ?? '—'}g · L{' '}
                        {liveRecipePreview.perServingNutrients.fatG ?? '—'}g
                      </p>
                      {liveRecipePreview.isEstimated && (
                        <p className="text-[11px] text-slate-500 mt-1">
                          Lưu ý: Chưa nhập khối lượng thành phẩm sau nấu nên kết quả là giá trị ước tính theo tổng nguyên liệu.
                        </p>
                      )}
                    </div>

                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSaveRecipe(liveRecipePreview);
                          resetRecipeForm();
                        }}
                        className="flex-1 py-2 rounded-xl border border-[#176B57] text-[#176B57] text-xs font-semibold hover:bg-[#176B57]/5"
                      >
                        {editingRecipeId ? 'Cập nhật công thức' : 'Lưu công thức'}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSaveRecipe(liveRecipePreview);
                          handleAddRecipeToMeal(liveRecipePreview);
                          resetRecipeForm();
                        }}
                        className="flex-1 py-2 rounded-xl bg-[#176B57] text-white text-xs font-semibold hover:bg-[#135948]"
                      >
                        {editingRecipeId ? 'Cập nhật & Thêm 1 phần' : 'Lưu & Thêm 1 phần'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
