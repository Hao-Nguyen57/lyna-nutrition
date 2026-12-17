import React, { useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, Search } from 'lucide-react';
import { FOOD_GROUPS, VIETNAMESE_FOODS } from '../data/foods';

type FoodSortKey =
  | 'name'
  | 'state'
  | 'kcalPer100g'
  | 'proteinPer100g'
  | 'carbPer100g'
  | 'lipidPer100g'
  | 'fiberPer100g';

type SortDirection = 'asc' | 'desc';

const STATE_LABELS: Record<'raw' | 'cooked' | 'ready', string> = {
  raw: 'Sống',
  cooked: 'Chín',
  ready: 'Ăn liền',
};

export const PortionsPage: React.FC = () => {
  const [selectedGroupFilter, setSelectedGroupFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortKey, setSortKey] = useState<FoodSortKey | null>(null);
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  const handleToggleSort = (key: FoodSortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      // Numeric nutrition columns start descending (highest first); text columns start A→Z
      setSortDir(key === 'name' || key === 'state' ? 'asc' : 'desc');
    }
  };

  const sortedFoods = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const filtered = VIETNAMESE_FOODS.filter((f) => {
      if (selectedGroupFilter !== 'all' && f.group !== selectedGroupFilter) return false;
      if (q && !f.name.toLowerCase().includes(q)) return false;
      return true;
    });

    if (!sortKey) return filtered;

    return [...filtered].sort((a, b) => {
      if (sortKey === 'name') {
        const cmp = a.name.localeCompare(b.name, 'vi');
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortKey === 'state') {
        const cmp = STATE_LABELS[a.state].localeCompare(STATE_LABELS[b.state], 'vi');
        return sortDir === 'asc' ? cmp : -cmp;
      }
      if (sortKey === 'fiberPer100g') {
        const va = a.fiberPer100g;
        const vb = b.fiberPer100g;
        if (va === null && vb === null) return 0;
        if (va === null) return 1;
        if (vb === null) return -1;
        return sortDir === 'asc' ? va - vb : vb - va;
      }
      const na = a[sortKey];
      const nb = b[sortKey];
      return sortDir === 'asc' ? na - nb : nb - na;
    });
  }, [selectedGroupFilter, searchQuery, sortKey, sortDir]);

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
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h2 className="text-base sm:text-lg font-semibold text-slate-900">
              Tra cứu thực phẩm Việt Nam ({sortedFoods.length}/{VIETNAMESE_FOODS.length} món)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Giá trị tính trên 100 g phần ăn được. Các trường chưa có dữ liệu chất xơ đáng tin cậy
              được giữ nguyên trạng thái chưa có dữ liệu (—).
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Tìm tên thực phẩm..."
                aria-label="Tìm tên thực phẩm"
                className="rounded-xl border border-slate-200 pl-8 pr-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57] w-48 sm:w-56"
              />
            </div>

            <select
              value={selectedGroupFilter}
              onChange={(e) => setSelectedGroupFilter(e.target.value)}
              aria-label="Lọc theo nhóm thực phẩm"
              className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium bg-white focus:outline-none focus:border-[#176B57]"
            >
              <option value="all">Tất cả 8 nhóm thực phẩm</option>
              {FOOD_GROUPS.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.label}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F3F6F5] text-slate-500 font-semibold uppercase tracking-wider">
                <th className="py-2.5 px-3" aria-sort={getAriaSort('name')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('name')}
                    className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors"
                  >
                    <span>Thực phẩm</span>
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
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('kcalPer100g')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('kcalPer100g')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Kcal/100g</span>
                    {renderSortIcon('kcalPer100g')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('proteinPer100g')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('proteinPer100g')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Đạm (g)</span>
                    {renderSortIcon('proteinPer100g')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('carbPer100g')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('carbPer100g')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Tinh bột (g)</span>
                    {renderSortIcon('carbPer100g')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('lipidPer100g')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('lipidPer100g')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Béo (g)</span>
                    {renderSortIcon('lipidPer100g')}
                  </button>
                </th>
                <th className="py-2.5 px-3 text-right" aria-sort={getAriaSort('fiberPer100g')}>
                  <button
                    type="button"
                    onClick={() => handleToggleSort('fiberPer100g')}
                    className="inline-flex items-center justify-end gap-1 font-semibold uppercase tracking-wider hover:text-[#176B57] transition-colors ml-auto"
                  >
                    <span>Xơ (g)</span>
                    {renderSortIcon('fiberPer100g')}
                  </button>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sortedFoods.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 px-3 text-center text-slate-500">
                    Không tìm thấy thực phẩm phù hợp bộ lọc hiện tại.
                  </td>
                </tr>
              ) : (
                sortedFoods.map((food) => (
                  <tr key={food.id} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-3 font-medium text-slate-800">{food.name}</td>
                    <td className="py-2.5 px-3 text-slate-500">{STATE_LABELS[food.state]}</td>
                    <td className="py-2.5 px-3 text-right font-semibold text-slate-900">
                      {food.kcalPer100g}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#4D86C5] font-medium">
                      {food.proteinPer100g}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#54A987] font-medium">
                      {food.carbPer100g}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[#DDA649] font-medium">
                      {food.lipidPer100g}
                    </td>
                    <td className="py-2.5 px-3 text-right text-slate-500">
                      {food.fiberPer100g !== null ? food.fiberPer100g : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
