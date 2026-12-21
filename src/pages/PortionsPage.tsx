import React, { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, ChevronLeft, ChevronRight, Search } from 'lucide-react';
import { FOOD_CATEGORIES_V2 } from '../data/foodCategoriesV2';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import { Food, FoodState } from '../types/food';

type FoodSortKey =
  | 'name'
  | 'state'
  | 'energyKcal'
  | 'proteinG'
  | 'carbohydrateG'
  | 'fatG'
  | 'fiberG';

type SortDirection = 'asc' | 'desc';
type BasisStatusFilter = 'all' | 'per_100g' | 'serving_only' | 'incomplete_or_unconfirmed';

const STATE_LABELS: Record<FoodState, string> = {
  raw: 'Sống',
  cooked: 'Chín',
  ready: 'Ăn liền',
};

const PAGE_SIZE = 50;

function stripDiacriticsLower(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase();
}

function hasIncompleteMacros(food: Food): boolean {
  const n = food.nutrientsPer100g;
  return n.proteinG === null || n.carbohydrateG === null || n.fatG === null;
}

function compareNullableNumbers(a: number | null, b: number | null, dir: SortDirection): number {
  if (a === null && b === null) return 0;
  if (a === null) return 1;
  if (b === null) return -1;
  return dir === 'asc' ? a - b : b - a;
}

export const PortionsPage: React.FC = () => {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [basisFilter, setBasisFilter] = useState<BasisStatusFilter>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortKey, setSortKey] = useState<FoodSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>('asc');
  const [page, setPage] = useState<number>(1);

  const handleToggleSort = (key: FoodSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'name' || key === 'state' ? 'asc' : 'desc');
    }
  };

  const sortedFoods = useMemo(() => {
    const qRaw = searchQuery.trim().toLowerCase();
    const qAscii = stripDiacriticsLower(searchQuery.trim());

    const filtered = FOOD_DATABASE_V2.filter((f) => {
      if (selectedCategory !== 'all' && f.category !== selectedCategory) return false;
      if (basisFilter === 'per_100g' && f.servingOnly) return false;
      if (basisFilter === 'serving_only' && !f.servingOnly) return false;
      if (
        basisFilter === 'incomplete_or_unconfirmed' &&
        !hasIncompleteMacros(f) &&
        f.verificationStatus !== 'needs_confirmation'
      ) {
        return false;
      }

      if (qRaw) {
        const matchName = f.name.toLowerCase().includes(qRaw);
        const matchEn = f.englishName?.toLowerCase().includes(qRaw) ?? false;
        const matchAlias = f.aliases.some((a) => a.toLowerCase().includes(qAscii));
        if (!matchName && !matchEn && !matchAlias) return false;
      }
      return true;
    });

    if (!sortKey) return filtered;

    return [...filtered].sort((a, b) => {
      if (sortKey === 'name') {
        const cmp = a.name.localeCompare(b.name, 'vi');
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortKey === 'state') {
        const cmp = STATE_LABELS[a.preparationState].localeCompare(
          STATE_LABELS[b.preparationState],
          'vi'
        );
        return sortDir === 'asc' ? cmp : -cmp;
      }
      return compareNullableNumbers(
        a.nutrientsPer100g[sortKey],
        b.nutrientsPer100g[sortKey],
        sortDir
      );
    });
  }, [selectedCategory, basisFilter, searchQuery, sortKey, sortDir]);

  useEffect(() => {
    setPage(1);
  }, [selectedCategory, basisFilter, searchQuery, sortKey, sortDir]);

  const totalPages = Math.max(1, Math.ceil(sortedFoods.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedFoods = useMemo(
    () => sortedFoods.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE),
    [sortedFoods, safePage]
  );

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
    <div className="space-y-6">
      <div className="bg-white rounded-2xl border border-slate-200/80 p-4 sm:p-6">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              Tra cứu thực phẩm &amp; món ăn Việt Nam ({sortedFoods.length.toLocaleString('vi-VN')}/
              {FOOD_DATABASE_V2.length.toLocaleString('vi-VN')} món)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Thực phẩm đơn lẻ tính trên <strong>100 g</strong> phần ăn được; món ăn VPF tính theo{' '}
              <strong>1 suất chuẩn (VDD)</strong>. Trường thiếu dữ liệu giữ nguyên dấu{' '}
              <strong>—</strong> (không tự tính thành 0).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[180px] sm:flex-initial">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên món ăn, thực phẩm..."
                aria-label="Tìm tên thực phẩm"
                className="w-full sm:w-56 rounded-xl border border-slate-200 pl-8 pr-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57]"
              />
            </div>

            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              aria-label="Lọc theo nhóm thực phẩm"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57]"
            >
              <option value="all">Tất cả 13 nhóm thực phẩm</option>
              {FOOD_CATEGORIES_V2.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.shortLabel}
                </option>
              ))}
            </select>

            <select
              value={basisFilter}
              onChange={(e) => setBasisFilter(e.target.value as BasisStatusFilter)}
              aria-label="Lọc theo cơ sở tính và trạng thái dữ liệu"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57]"
            >
              <option value="all">Tất cả cơ sở tính</option>
              <option value="per_100g">Theo 100 g</option>
              <option value="serving_only">Theo 1 suất (VDD)</option>
              <option value="incomplete_or_unconfirmed">Thiếu dữ liệu / Cần xác nhận</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[640px]">
            <thead>
              <tr className="bg-[#F3F6F5] text-slate-500 font-semibold uppercase tracking-wider">
                <th className="py-2.5 px-3" aria-sort={getAriaSort('name')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('name')}
                    className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors"
                  >
                    <span>Thực phẩm / Món ăn</span>
                    {renderSortIcon('name')}
                  </button>
                </th>
                <th className="py-2.5 px-3" aria-sort={getAriaSort('state')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('state')}
                    className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors"
                  >
                    <span>Trạng thái</span>
                    {renderSortIcon('state')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('energyKcal')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('energyKcal')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Kcal</span>
                    {renderSortIcon('energyKcal')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('proteinG')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('proteinG')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Đạm (g)</span>
                    {renderSortIcon('proteinG')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('carbohydrateG')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('carbohydrateG')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Tinh bột (g)</span>
                    {renderSortIcon('carbohydrateG')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('fatG')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('fatG')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Béo (g)</span>
                    {renderSortIcon('fatG')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('fiberG')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('fiberG')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Xơ (g)</span>
                    {renderSortIcon('fiberG')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {pagedFoods.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 px-3 text-center text-slate-500">
                    Không tìm thấy thực phẩm phù hợp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                pagedFoods.map((food) => {
                  const n = food.nutrientsPer100g;
                  const incomplete = hasIncompleteMacros(food);
                  const needsConfirm = food.verificationStatus === 'needs_confirmation';
                  return (
                    <tr key={food.id} className="hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 font-medium text-slate-800">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span>{food.name}</span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-semibold ${
                              food.servingOnly
                                ? 'bg-[#E5AD52]/15 text-[#8c5d12]'
                                : 'bg-slate-100 text-slate-600'
                            }`}
                          >
                            {food.servingOnly ? '1 suất VDD' : '100 g'}
                          </span>
                          {needsConfirm && (
                            <span
                              title={food.limitNote ?? 'Số liệu gốc cần xác nhận'}
                              className="px-1.5 py-0.5 rounded bg-[#C76C58]/15 text-[#9a4635] text-[10px] font-semibold"
                            >
                              Cần xác nhận
                            </span>
                          )}
                          {!needsConfirm && incomplete && (
                            <span
                              title={food.limitNote ?? 'Thiếu một phần chỉ số Đạm/Tinh bột/Béo'}
                              className="px-1.5 py-0.5 rounded bg-slate-100 text-slate-600 text-[10px] font-semibold"
                            >
                              Thiếu Macro
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-slate-500 whitespace-nowrap">
                        {STATE_LABELS[food.preparationState]}
                      </td>
                      <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                        {n.energyKcal}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#4D86C5] font-medium">
                        {n.proteinG !== null ? n.proteinG : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#54A987] font-medium">
                        {n.carbohydrateG !== null ? n.carbohydrateG : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-[#DDA649] font-medium">
                        {n.fatG !== null ? n.fatG : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right text-slate-500">
                        {n.fiberG !== null ? n.fiberG : '—'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {sortedFoods.length > PAGE_SIZE && (
          <div className="mt-4 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <span>
              Hiển thị{' '}
              <strong>
                {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, sortedFoods.length)}
              </strong>{' '}
              trên tổng <strong>{sortedFoods.length.toLocaleString('vi-VN')}</strong> món
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                disabled={safePage <= 1}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Trước
              </button>
              <span className="px-2 font-semibold text-slate-800">
                Trang {safePage}/{totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                disabled={safePage >= totalPages}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-medium"
              >
                Sau
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
