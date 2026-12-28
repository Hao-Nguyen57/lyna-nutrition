import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Search,
} from 'lucide-react';
import { FOOD_CATEGORIES_V2 } from '../data/foodCategoriesV2';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import { getLynaProductById, isLynaProductId, LYNA_PRODUCTS } from '../data/lynaProducts';
import {
  BasisStatusFilter,
  buildFoodNutritionDetail,
  filterAndSortExplorerFoods,
  FOOD_SORT_OPTIONS,
  FOOD_STATE_LABELS,
  FOOD_STATE_PILL_BG,
  FOOD_STATE_TEXT_COLORS,
  FoodSortKey,
  formatExplorerNumber,
  getMissingCoreNutrientLabels,
  hasIncompleteMacros,
  isRecordedNumber,
  mergeExplorerFoods,
  SortDirection,
} from '../lib/explorer/foodNutritionExplorer';
import { CustomRecipe } from '../types/diary';
import { Food } from '../types/food';
import { LynaProduct } from '../types/lynaProduct';
import { FoodNutritionDetailPanel } from '../components/explorer/FoodNutritionDetailPanel';

const PAGE_SIZE = 50;

interface PortionsPageProps {
  foods?: Food[];
  customRecipes?: CustomRecipe[];
  lynaProducts?: readonly LynaProduct[];
}

export const PortionsPage: React.FC<PortionsPageProps> = ({
  foods = FOOD_DATABASE_V2,
  customRecipes = [],
  lynaProducts = LYNA_PRODUCTS,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [basisFilter, setBasisFilter] = useState<BasisStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortKey, setSortKey] = useState<FoodSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [page, setPage] = useState<number>(1);
  const [selectedFoodId, setSelectedFoodId] = useState<string | null>(null);
  const [mobileDetailOpen, setMobileDetailOpen] = useState<boolean>(false);

  const explorerFoods = useMemo(
    () => mergeExplorerFoods(foods, customRecipes, lynaProducts),
    [foods, customRecipes, lynaProducts]
  );

  const handleToggleSort = (key: FoodSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'state' ? 'asc' : 'desc');
    }
  };

  const handleSortDropdownChange = (value: string) => {
    if (!value) {
      setSortKey(null);
      setSortDir('asc');
      return;
    }
    const key = value as FoodSortKey;
    setSortKey(key);
    setSortDir(key === 'name' || key === 'state' ? 'asc' : 'desc');
  };

  const sortedFoods = useMemo(
    () =>
      filterAndSortExplorerFoods(explorerFoods, {
        searchQuery,
        selectedCategory,
        basisFilter,
        sortKey,
        sortDir,
      }),
    [explorerFoods, searchQuery, selectedCategory, basisFilter, sortKey, sortDir]
  );

  useEffect(() => {
    setPage(1);
  }, [selectedCategory, basisFilter, searchQuery, sortKey, sortDir]);

  // Synchronize selected item with current filtered list: clear selection and close mobile sheet
  // if the previously selected food is no longer present in the filtered results.
  useEffect(() => {
    if (selectedFoodId && !sortedFoods.some((f) => f.id === selectedFoodId)) {
      setSelectedFoodId(null);
      setMobileDetailOpen(false);
    }
  }, [sortedFoods, selectedFoodId]);

  // Close mobile detail sheet on Escape key
  useEffect(() => {
    if (!mobileDetailOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMobileDetailOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileDetailOpen]);

  const totalPages = Math.max(1, Math.ceil(sortedFoods.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedFoods = useMemo(
    () => sortedFoods.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [sortedFoods, safePage]
  );

  const selectedFood = useMemo(
    () => (selectedFoodId ? sortedFoods.find((f) => f.id === selectedFoodId) ?? null : null),
    [sortedFoods, selectedFoodId]
  );

  const selectedDetail = useMemo(
    () => (selectedFood ? buildFoodNutritionDetail(selectedFood) : null),
    [selectedFood]
  );

  const handleSelectFood = (food: Food) => {
    setSelectedFoodId(food.id);
    setMobileDetailOpen(true);
  };

  const renderSortIcon = (key: FoodSortKey) => {
    if (sortKey !== key) {
      return <ArrowUpDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />;
    }
    return sortDir === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-[#176B57] shrink-0" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-[#176B57] shrink-0" />
    );
  };

  const getAriaSort = (key: FoodSortKey): 'ascending' | 'descending' | 'none' => {
    if (sortKey !== key) return 'none';
    return sortDir === 'asc' ? 'ascending' : 'descending';
  };

  return (
    <div className="space-y-4">
      {/* Header & Unified Search / Filter / Sort Controls */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-5 space-y-3.5">
        <div>
          <h2 className="text-base sm:text-lg font-semibold text-slate-900">
            Tra cứu thực phẩm &amp; món ăn Việt Nam ({sortedFoods.length.toLocaleString('vi-VN')}/
            {explorerFoods.length.toLocaleString('vi-VN')} món)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Chọn thực phẩm hoặc món ăn để xem chi tiết năng lượng, nhóm chất chính, vitamin và khoáng chất. Thực phẩm đơn lẻ tính trên <strong>100 g</strong>; món ăn VPF tính theo{' '}
            <strong>1 suất chuẩn</strong>. Trường thiếu dữ liệu giữ nguyên dấu <strong>—</strong>.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-12 gap-2">
          <div className="relative sm:col-span-2 lg:col-span-4">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              data-testid="explorer-search-input"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm tên món ăn, thực phẩm..."
              aria-label="Tìm tên thực phẩm"
              className="w-full rounded-xl border border-slate-200 pl-8 pr-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57]"
            />
          </div>

          <select
            data-testid="explorer-category-select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            aria-label="Lọc theo nhóm thực phẩm"
            className="lg:col-span-3 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57]"
          >
            <option value="all">Tất cả 13 nhóm thực phẩm</option>
            {FOOD_CATEGORIES_V2.map((c) => (
              <option key={c.id} value={c.id}>
                {c.shortLabel}
              </option>
            ))}
          </select>

          <select
            data-testid="explorer-basis-select"
            value={basisFilter}
            onChange={(e) => setBasisFilter(e.target.value as BasisStatusFilter)}
            aria-label="Lọc theo cơ sở tính và trạng thái dữ liệu"
            className="lg:col-span-2 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57]"
          >
            <option value="all">Tất cả cơ sở tính</option>
            <option value="per_100g">Theo 100 g</option>
            <option value="serving_only">Theo 1 suất</option>
            <option value="incomplete_or_unconfirmed">Thiếu dữ liệu / Cần xác nhận</option>
          </select>

          <div className="lg:col-span-3 flex items-center gap-1.5">
            <select
              data-testid="explorer-sort-select"
              value={sortKey ?? ''}
              onChange={(e) => handleSortDropdownChange(e.target.value)}
              aria-label="Sắp xếp thực phẩm theo chỉ tiêu"
              className="flex-1 min-w-0 rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57]"
            >
              <option value="">Sắp xếp: Mặc định</option>
              {FOOD_SORT_OPTIONS.map((opt) => (
                <option key={opt.key} value={opt.key}>
                  Sắp xếp: {opt.label}
                </option>
              ))}
            </select>
            {sortKey && (
              <button
                type="button"
                data-testid="explorer-sort-dir-btn"
                onClick={() => setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'))}
                title={sortDir === 'asc' ? 'Đang sắp tăng dần — bấm để đổi giảm dần' : 'Đang sắp giảm dần — bấm để đổi tăng dần'}
                aria-label="Đảo chiều sắp xếp"
                className="shrink-0 inline-flex items-center justify-center w-9 h-9 rounded-xl border border-slate-200 bg-[#F3F6F5] hover:bg-slate-200/70 text-[#176B57]"
              >
                {sortDir === 'asc' ? (
                  <ArrowUp className="w-4 h-4" />
                ) : (
                  <ArrowDown className="w-4 h-4" />
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Master-Detail Split Layout: Left List (5 cols) + Right Nutrition Detail (7 cols) on Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 lg:gap-5 items-start">
        {/* Left List Pane */}
        <div
          data-testid="explorer-list-pane"
          className="lg:col-span-5 bg-white rounded-2xl border border-slate-200/80 overflow-hidden flex flex-col"
        >
          {/* Compact List Column Headers (Evenly spaced: Name | State | Kcal) */}
          <div className="bg-[#F3F6F5] border-b border-slate-200/80 px-3.5 py-2.5 grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1.65fr)_116px_96px] items-center gap-3 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            <div aria-sort={getAriaSort('name')}>
              <button
                type="button"
                onClick={() => handleToggleSort('name')}
                className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors"
              >
                <span>Thực phẩm / Món ăn</span>
                {renderSortIcon('name')}
              </button>
            </div>
            <div aria-sort={getAriaSort('state')} className="hidden sm:flex justify-center">
              <button
                type="button"
                onClick={() => handleToggleSort('state')}
                className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors"
              >
                <span>Trạng thái</span>
                {renderSortIcon('state')}
              </button>
            </div>
            <div aria-sort={getAriaSort('energyKcal')} className="text-right">
              <button
                type="button"
                onClick={() => handleToggleSort('energyKcal')}
                className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
              >
                <span>Kcal</span>
                {renderSortIcon('energyKcal')}
              </button>
            </div>
          </div>

          {/* Scrollable Food Rows */}
          <div
            role="listbox"
            aria-label="Danh sách thực phẩm và món ăn"
            className="divide-y divide-slate-100 lg:max-h-[calc(100vh-280px)] lg:overflow-y-auto"
          >
            {pagedFoods.length === 0 ? (
              <div className="py-10 px-4 text-center text-xs text-slate-500">
                Không tìm thấy thực phẩm phù hợp bộ lọc hiện tại.
              </div>
            ) : (
              pagedFoods.map((food) => {
                const isSelected = selectedFoodId === food.id;
                const lynaProd = isLynaProductId(food.id) ? getLynaProductById(food.id) : undefined;
                const energyVal =
                  lynaProd && lynaProd.perServingUnit.energyKcal === null
                    ? null
                    : food.nutrientsPer100g.energyKcal;
                const hasEnergy = isRecordedNumber(energyVal);
                const incomplete = hasIncompleteMacros(food);
                const missingCore = getMissingCoreNutrientLabels(food);
                const missingOnlyFiber = !incomplete && missingCore.length === 1 && missingCore[0] === 'Chất xơ';
                const needsConfirm = food.verificationStatus === 'needs_confirmation';
                const isCustomFood = Boolean(food.isCustom || food.verificationStatus === 'user_custom');
                const isCustomRecipe = isCustomFood && food.verificationStatus === 'recipe_calculated';

                return (
                  <button
                    key={food.id}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    data-testid={`explorer-food-row-${food.id}`}
                    onClick={() => handleSelectFood(food)}
                    className={`w-full text-left px-3.5 py-3 grid grid-cols-[minmax(0,1fr)_auto] sm:grid-cols-[minmax(0,1.65fr)_116px_96px] items-center gap-3 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[#176B57] ${
                      isSelected
                        ? 'bg-[#176B57]/10 border-l-4 border-l-[#176B57]'
                        : lynaProd
                        ? 'bg-[#176B57]/[0.03] hover:bg-[#176B57]/[0.07] border-l-4 border-l-[#176B57]/40'
                        : 'hover:bg-slate-50/90 border-l-4 border-l-transparent'
                    }`}
                  >
                    <div className="min-w-0 flex items-start gap-2.5">
                      {lynaProd?.imageUrl && (
                        <img
                          src={lynaProd.imageUrl}
                          alt={lynaProd.shortName}
                          className="w-9 h-9 rounded-lg object-cover border border-[#176B57]/20 bg-white shrink-0 mt-0.5"
                        />
                      )}
                      <div className="min-w-0 space-y-1">
                        <p
                          className={`text-[15px] sm:text-[16px] font-semibold leading-snug break-words ${
                            isSelected ? 'text-[#176B57]' : 'text-slate-800'
                          }`}
                        >
                          {food.name}
                        </p>
                        <div className="flex flex-wrap items-center gap-1">
                          {lynaProd && (
                            <span
                              data-testid={`explorer-lyna-badge-${food.id}`}
                              className="px-1.5 py-0.5 rounded bg-[#176B57] text-white text-[10px] font-semibold whitespace-nowrap"
                            >
                              Sản phẩm Lyna
                            </span>
                          )}
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              lynaProd
                                ? 'bg-[#176B57]/10 text-[#176B57]'
                                : food.servingOnly
                                ? 'bg-[#E5AD52]/20 text-[#8c5d12]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {lynaProd
                              ? lynaProd.id === 'lyna-ultra-colostrum'
                                ? `1 muỗng (${lynaProd.gramsPerServingUnit ?? 10} g)`
                                : `${lynaProd.defaultServings} ${lynaProd.servingUnitShort}`
                              : isCustomRecipe
                              ? '1 phần'
                              : food.servingOnly
                              ? '1 suất'
                              : '100 g'}
                          </span>
                          {isCustomFood && (
                            <span className="px-1.5 py-0.5 rounded bg-[#4D86C5]/15 text-[#2d629b] text-[10px] font-semibold">
                              {isCustomRecipe ? 'Công thức tự tạo' : 'Tự nhập'}
                            </span>
                          )}
                          <span
                            className="sm:hidden px-1.5 py-0.5 rounded text-[10px] font-semibold"
                            style={{
                              color: FOOD_STATE_TEXT_COLORS[food.preparationState],
                              backgroundColor: FOOD_STATE_PILL_BG[food.preparationState],
                            }}
                          >
                            {FOOD_STATE_LABELS[food.preparationState]}
                          </span>
                          {!lynaProd && needsConfirm && (
                            <span
                              title={food.limitNote ?? 'Số liệu gốc cần xác nhận'}
                              className="px-1.5 py-0.5 rounded bg-[#C76C58]/15 text-[#9a4635] text-[10px] font-semibold"
                            >
                              Cần xác nhận
                            </span>
                          )}
                          {!lynaProd && !needsConfirm && incomplete && (
                            <span
                              title={`Thiếu dữ liệu: ${missingCore.join(', ')}`}
                              className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold"
                            >
                              Thiếu Macro
                            </span>
                          )}
                          {!lynaProd && !needsConfirm && missingOnlyFiber && (
                            <span
                              title="Bản ghi gốc chưa công bố hàm lượng Chất xơ"
                              className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold"
                            >
                              Thiếu Chất xơ
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="hidden sm:flex justify-center">
                      <span
                        data-testid={`explorer-row-state-${food.id}`}
                        className="inline-block px-2 py-0.5 rounded-md text-[11px] font-semibold whitespace-nowrap"
                        style={{
                          color: FOOD_STATE_TEXT_COLORS[food.preparationState],
                          backgroundColor: FOOD_STATE_PILL_BG[food.preparationState],
                        }}
                      >
                        {FOOD_STATE_LABELS[food.preparationState]}
                      </span>
                    </div>

                    <div className="flex items-center gap-1 shrink-0 justify-end">
                      <span
                        className={`text-[15px] font-bold tabular-nums ${
                          hasEnergy ? 'text-slate-900' : 'text-slate-400'
                        }`}
                      >
                        {hasEnergy ? formatExplorerNumber(energyVal) : '—'}
                      </span>
                      <ChevronRight
                        className={`w-3.5 h-3.5 shrink-0 ${
                          isSelected ? 'text-[#176B57]' : 'text-slate-300'
                        }`}
                      />
                    </div>
                  </button>
                );
              })
            )}
          </div>

          {/* Pagination */}
          {sortedFoods.length > PAGE_SIZE && (
            <div className="px-3 py-3 border-t border-slate-100 bg-slate-50/50 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
              <span>
                <strong>
                  {(safePage - 1) * PAGE_SIZE + 1}–
                  {Math.min(safePage * PAGE_SIZE, sortedFoods.length)}
                </strong>{' '}
                / {sortedFoods.length.toLocaleString('vi-VN')} món
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  disabled={safePage <= 1}
                  className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Trước
                </button>
                <span className="px-1.5 font-semibold text-slate-800">
                  {safePage}/{totalPages}
                </span>
                <button
                  type="button"
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  disabled={safePage >= totalPages}
                  className="inline-flex items-center gap-0.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
                >
                  Sau
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Desktop Right Detail Pane */}
        <div
          data-testid="explorer-desktop-detail-pane"
          className="hidden lg:block lg:col-span-7 lg:sticky lg:top-20 lg:max-h-[calc(100vh-110px)] lg:overflow-y-auto"
        >
          <FoodNutritionDetailPanel detail={selectedDetail} />
        </div>
      </div>

      {/* Mobile Full-Height Slide-Over Detail Sheet (preserves list state & scroll underneath) */}
      {mobileDetailOpen && selectedDetail && (
        <div
          data-testid="explorer-mobile-detail-drawer"
          role="dialog"
          aria-modal="true"
          aria-label={`Chi tiết dinh dưỡng: ${selectedDetail.food.name}`}
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/45 flex flex-col justify-end sm:justify-center sm:p-4"
          onClick={() => setMobileDetailOpen(false)}
        >
          <div
            className="w-full h-[92vh] sm:h-auto sm:max-h-[92vh] flex flex-col overflow-hidden rounded-t-2xl sm:rounded-2xl bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <FoodNutritionDetailPanel
              detail={selectedDetail}
              onCloseMobile={() => setMobileDetailOpen(false)}
            />
          </div>
        </div>
      )}
    </div>
  );
};
