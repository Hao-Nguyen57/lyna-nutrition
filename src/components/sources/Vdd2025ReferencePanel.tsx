import React, { useMemo, useState } from 'react';
import {
  Activity,
  BookOpen,
  Droplets,
  Flame,
  Info,
  Layers,
  Search,
  Sparkles,
  Wheat,
} from 'lucide-react';
import {
  VDD_2025_ADULT_ENERGY_TABLE,
  VDD_2025_ADULT_FIBER_TABLE,
  VDD_2025_ADULT_FOOD_PYRAMID,
  VDD_2025_ADULT_PROTEIN_TABLE,
  VDD_2025_ANTHROPOMETRY_TABLE,
  VDD_2025_DHA_EPA_TABLE,
  VDD_2025_DRI_TERMS,
  VDD_2025_ELECTROLYTES_TABLE,
  VDD_2025_MACRO_GUIDELINES,
  VDD_2025_METADATA,
  VDD_2025_MINERALS_TABLE,
  VDD_2025_OMEGA3_TABLE,
  VDD_2025_OMEGA6_EDITION_CITATION,
  VDD_2025_OMEGA6_TABLE,
  VDD_2025_SPECIAL_ENERGY_ADDITIONS,
  VDD_2025_VITAMINS_TABLE,
  VDD_2025_WATER_BALANCE_SUMMARY,
  VDD_2025_WATER_FORMULAS,
  Vdd2025NutrientTableRow,
} from '../../data/vdd2025Reference';

type ReferenceTabId =
  | 'overview'
  | 'energy'
  | 'macros'
  | 'minerals'
  | 'vitamins'
  | 'water_pyramid';

type AdultAgeFilterId =
  | '18_29'
  | '30_49'
  | '50_64'
  | '65_74'
  | '75_plus'
  | 'maternal';

const TABS: Array<{ id: ReferenceTabId; label: string; icon: React.FC<{ className?: string }> }> = [
  { id: 'overview', label: 'Tổng quan & DRIs', icon: BookOpen },
  { id: 'energy', label: 'Nhân trắc & Năng lượng', icon: Flame },
  { id: 'macros', label: 'Đa lượng & Chất xơ', icon: Wheat },
  { id: 'minerals', label: 'Khoáng chất (12)', icon: Layers },
  { id: 'vitamins', label: 'Vitamin (14)', icon: Sparkles },
  { id: 'water_pyramid', label: 'Nước, Điện giải & Tháp DD', icon: Droplets },
];

const AGE_FILTERS: Array<{ id: AdultAgeFilterId; label: string }> = [
  { id: '18_29', label: '18–29 tuổi' },
  { id: '30_49', label: '30–49 tuổi' },
  { id: '50_64', label: '50–64 tuổi' },
  { id: '65_74', label: '65–74 tuổi' },
  { id: '75_plus', label: '≥ 75 tuổi' },
  { id: 'maternal', label: 'Mang thai / Cho con bú' },
];

const PYRAMID_TIER_STYLES: Record<
  (typeof VDD_2025_ADULT_FOOD_PYRAMID)[number]['tier'],
  string
> = {
  limit: 'bg-[#E5AD52]/20 text-[#8c5d12]',
  adequate: 'bg-[#54A987]/15 text-[#176B57]',
  hydration: 'bg-[#4D86C5]/15 text-[#376ba6]',
  activity: 'bg-emerald-100 text-emerald-800',
};

function normalizeViText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function getAgeBracketCell(
  row: Vdd2025NutrientTableRow,
  bracket: Exclude<AdultAgeFilterId, 'maternal'>
): { male: string; female: string } {
  switch (bracket) {
    case '18_29':
      return row.adult18to29;
    case '30_49':
      return row.adult30to49;
    case '50_64':
      return row.adult50to64;
    case '65_74':
      return row.adult65to74;
    case '75_plus':
      return row.adult75Plus;
  }
}

export const Vdd2025ReferencePanel: React.FC = () => {
  const [activeTab, setActiveTab] = useState<ReferenceTabId>('overview');
  const [showAllAnthropometryAges, setShowAllAnthropometryAges] = useState(false);
  const [selectedAgeFilter, setSelectedAgeFilter] = useState<AdultAgeFilterId>('18_29');
  const [searchQuery, setSearchQuery] = useState('');

  const anthropometryRows = useMemo(
    () =>
      showAllAnthropometryAges
        ? VDD_2025_ANTHROPOMETRY_TABLE
        : VDD_2025_ANTHROPOMETRY_TABLE.filter((r) => r.isAdult),
    [showAllAnthropometryAges]
  );

  const filteredMinerals = useMemo(() => {
    const q = normalizeViText(searchQuery.trim());
    if (!q) return VDD_2025_MINERALS_TABLE;
    return VDD_2025_MINERALS_TABLE.filter((item) =>
      normalizeViText(`${item.name} ${item.subGroup} ${item.note ?? ''}`).includes(q)
    );
  }, [searchQuery]);

  const filteredVitamins = useMemo(() => {
    const q = normalizeViText(searchQuery.trim());
    if (!q) return VDD_2025_VITAMINS_TABLE;
    return VDD_2025_VITAMINS_TABLE.filter((item) =>
      normalizeViText(`${item.name} ${item.subGroup} ${item.note ?? ''}`).includes(q)
    );
  }, [searchQuery]);

  const renderNutrientLookupTable = (rows: Vdd2025NutrientTableRow[], emptyLabel: string) => {
    const isMaternal = selectedAgeFilter === 'maternal';
    const currentAgeLabel =
      AGE_FILTERS.find((f) => f.id === selectedAgeFilter)?.label ?? '18–29 tuổi';

    return (
      <div className="space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="flex flex-wrap gap-1.5">
            {AGE_FILTERS.map((filter) => {
              const active = selectedAgeFilter === filter.id;
              return (
                <button
                  key={filter.id}
                  type="button"
                  onClick={() => setSelectedAgeFilter(filter.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    active
                      ? 'bg-[#176B57] text-white'
                      : 'bg-[#F3F6F5] text-slate-600 hover:bg-slate-200/70'
                  }`}
                >
                  {filter.label}
                </button>
              );
            })}
          </div>

          <div className="relative w-full lg:w-64">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên chất..."
              className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-slate-200 text-xs focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            />
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                <th className="py-2.5 px-3">Vi chất</th>
                <th className="py-2.5 px-3">Chỉ số / Đơn vị</th>
                {isMaternal ? (
                  <>
                    <th className="py-2.5 px-3">Phụ nữ có thai</th>
                    <th className="py-2.5 px-3">Phụ nữ cho con bú</th>
                  </>
                ) : (
                  <>
                    <th className="py-2.5 px-3">Nam ({currentAgeLabel})</th>
                    <th className="py-2.5 px-3">Nữ ({currentAgeLabel})</th>
                  </>
                )}
                <th className="py-2.5 px-3">Ngưỡng tối đa (UL)</th>
                <th className="py-2.5 px-3">Codex NRV (nhãn)</th>
                <th className="py-2.5 px-3">Bảng gốc</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-6 px-3 text-center text-slate-500">
                    {emptyLabel}
                  </td>
                </tr>
              ) : (
                rows.map((row) => {
                  const ageCell = isMaternal
                    ? null
                    : getAgeBracketCell(row, selectedAgeFilter);
                  return (
                    <tr key={row.id} className="align-top hover:bg-slate-50/70">
                      <td className="py-2.5 px-3">
                        <div className="font-semibold text-slate-900">{row.name}</div>
                        <div className="text-[11px] text-slate-500">{row.subGroup}</div>
                        {row.note && (
                          <div className="text-[11px] text-slate-600 mt-1 leading-relaxed">
                            {row.note}
                          </div>
                        )}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span className="inline-block px-1.5 py-0.5 rounded bg-[#176B57]/10 text-[#176B57] font-semibold text-[10px] mr-1">
                          {row.metricKind}
                        </span>
                        <span className="text-slate-600">{row.unit}</span>
                      </td>
                      {isMaternal ? (
                        <>
                          <td className="py-2.5 px-3 font-medium text-slate-800">
                            {row.pregnant}
                          </td>
                          <td className="py-2.5 px-3 font-medium text-slate-800">
                            {row.lactating}
                          </td>
                        </>
                      ) : (
                        <>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {ageCell?.male}
                          </td>
                          <td className="py-2.5 px-3 font-semibold text-slate-900">
                            {ageCell?.female}
                          </td>
                        </>
                      )}
                      <td className="py-2.5 px-3 text-slate-700">{row.ulAdult}</td>
                      <td className="py-2.5 px-3 text-slate-600">{row.codexNrv}</td>
                      <td className="py-2.5 px-3 text-[11px] text-slate-500 whitespace-nowrap">
                        {row.tableRef}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    );
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
        <div className="flex items-start gap-2.5">
          <BookOpen className="w-5 h-5 text-[#176B57] shrink-0 mt-0.5" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Dữ liệu tham khảo – {VDD_2025_METADATA.title}
              </h2>
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-[#176B57]/12 text-[#176B57]">
                Phiên bản 2025
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              {VDD_2025_METADATA.organization} · {VDD_2025_METADATA.publisher} · Chủ biên:{' '}
              {VDD_2025_METADATA.chiefEditors.join(', ')}.
            </p>
          </div>
        </div>
      </div>

      {/* Category tabs */}
      <div className="flex flex-wrap gap-1.5 border-b border-slate-200/80 pb-3">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold transition-colors ${
                active
                  ? 'bg-[#176B57] text-white shadow-sm'
                  : 'bg-[#F3F6F5] text-slate-600 hover:bg-slate-200/70'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: Overview & DRIs */}
      {activeTab === 'overview' && (
        <div className="space-y-4">
          <p className="text-xs text-slate-700 leading-relaxed">
            {VDD_2025_METADATA.scopeSummary}
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#F3F6F5] p-3.5">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                Glucid (AMDR trưởng thành)
              </p>
              <p className="text-lg font-bold text-[#176B57] mt-1">50 – 65%</p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Cập nhật từ 55–65% (bản 2016); glucid phức hợp nên chiếm ≥ 70%.
              </p>
            </div>
            <div className="rounded-xl bg-[#F3F6F5] p-3.5">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                Lipid (AMDR trưởng thành)
              </p>
              <p className="text-lg font-bold text-[#176B57] mt-1">20 – 25%</p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                Axit béo no 7–10%, không no 11–15%, trans 0–1% (WHO 2023).
              </p>
            </div>
            <div className="rounded-xl bg-[#F3F6F5] p-3.5">
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-wide">
                Protein (AMDR trưởng thành)
              </p>
              <p className="text-lg font-bold text-[#176B57] mt-1">13 – 20%</p>
              <p className="text-[11px] text-slate-600 mt-0.5">
                0,93 g/kg/ngày (PDCAAS 0,89); 50–64t: 14–20%, ≥65t: 15–20%.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-[#E5AD52]/40 bg-[#E5AD52]/10 p-3.5 flex items-start gap-2.5 text-xs text-[#7c510d]">
            <Info className="w-4 h-4 shrink-0 mt-0.5" />
            <p className="leading-relaxed">
              <strong>Lưu ý phân biệt NRVs &amp; DRIs:</strong> {VDD_2025_METADATA.nrvNote}
            </p>
          </div>

          <div>
            <h3 className="text-xs font-semibold text-slate-800 mb-2.5">
              Các chỉ số sử dụng trong Nhu cầu dinh dưỡng khuyến nghị (Mục III–IV, tr. 10–12)
            </h3>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
              {VDD_2025_DRI_TERMS.map((term) => (
                <div
                  key={term.code}
                  className="rounded-xl border border-slate-200/80 p-3 space-y-1 text-xs"
                >
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="px-2 py-0.5 rounded bg-[#176B57]/10 text-[#176B57] font-bold text-[11px]">
                      {term.code}
                    </span>
                    <span className="font-semibold text-slate-900">{term.vietnameseName}</span>
                  </div>
                  <p className="text-[11px] text-slate-500 italic">{term.englishName}</p>
                  <p className="text-slate-700 leading-relaxed">{term.meaning}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: Anthropometry & Energy */}
      {activeTab === 'energy' && (
        <div className="space-y-5">
          {/* Table 1: Anthropometry */}
          <div className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Bảng 1. Chiều cao và cân nặng tham chiếu cho người Việt Nam (tr. 9)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Dựa trên số liệu Tổng điều tra dinh dưỡng toàn quốc 2019–2020 &amp; chuẩn WHO cho trẻ em.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAllAnthropometryAges((prev) => !prev)}
                className="px-2.5 py-1.5 rounded-lg bg-[#F3F6F5] hover:bg-slate-200/70 text-xs font-medium text-slate-700"
              >
                {showAllAnthropometryAges
                  ? 'Chỉ hiện người trưởng thành (≥18t)'
                  : 'Hiện đủ 15 nhóm tuổi (0 tháng – ≥75t)'}
              </button>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                    <th className="py-2 px-3">Nhóm tuổi</th>
                    <th className="py-2 px-3 text-right">Nam – Cân nặng (kg)</th>
                    <th className="py-2 px-3 text-right">Nam – Chiều cao (cm)</th>
                    <th className="py-2 px-3 text-right">Nữ – Cân nặng (kg)</th>
                    <th className="py-2 px-3 text-right">Nữ – Chiều cao (cm)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {anthropometryRows.map((row) => (
                    <tr key={row.ageGroup} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-medium text-slate-800">{row.ageGroup}</td>
                      <td className="py-2 px-3 text-right">{row.maleWeightKg.toFixed(1)}</td>
                      <td className="py-2 px-3 text-right">{row.maleHeightCm.toFixed(1)}</td>
                      <td className="py-2 px-3 text-right">{row.femaleWeightKg.toFixed(1)}</td>
                      <td className="py-2 px-3 text-right">{row.femaleHeightCm.toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Tables 2, 3, 5: BMR, PAL, Recommended Energy */}
          <div className="space-y-2.5">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">
                Bảng 2, 3 &amp; 5. Chuyển hóa cơ bản (CHCB), Hệ số HĐTL và Nhu cầu năng lượng khuyến nghị (tr. 15–19, 154–155)
              </h3>
              <p className="text-[11px] text-slate-500">
                Công thức VDD 2025: NCNLKN = Năng lượng CHCB × Hệ số HĐTL (Nhẹ / Trung bình / Nặng).
              </p>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                    <th className="py-2 px-3">Nhóm tuổi</th>
                    <th className="py-2 px-3 text-right">CHCB Nam (kcal)</th>
                    <th className="py-2 px-3 text-right">CHCB Nữ (kcal)</th>
                    <th className="py-2 px-3 text-center">Hệ số HĐTL (Nhẹ/TB/Nặng)</th>
                    <th className="py-2 px-3 text-right">Nam (kcal/ngày)</th>
                    <th className="py-2 px-3 text-right">Nữ (kcal/ngày)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {VDD_2025_ADULT_ENERGY_TABLE.map((row) => (
                    <tr key={row.ageGroup} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-medium text-slate-900">{row.ageGroup}</td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {row.maleBmrKcal.toLocaleString('vi-VN')}{' '}
                        <span className="text-[11px] text-slate-400">({row.maleBmrPerKg}/kg)</span>
                      </td>
                      <td className="py-2 px-3 text-right text-slate-700">
                        {row.femaleBmrKcal.toLocaleString('vi-VN')}{' '}
                        <span className="text-[11px] text-slate-400">
                          ({row.femaleBmrPerKg}/kg)
                        </span>
                      </td>
                      <td className="py-2 px-3 text-center font-mono text-[11px] text-slate-600">
                        {row.palLight.toFixed(2)} / {row.palModerate.toFixed(2)} /{' '}
                        {row.palHeavy ? row.palHeavy.toFixed(2) : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#176B57]">
                        {row.maleKcalLight.toLocaleString('vi-VN')} /{' '}
                        {row.maleKcalModerate.toLocaleString('vi-VN')} /{' '}
                        {row.maleKcalHeavy ? row.maleKcalHeavy.toLocaleString('vi-VN') : '—'}
                      </td>
                      <td className="py-2 px-3 text-right font-semibold text-[#176B57]">
                        {row.femaleKcalLight.toLocaleString('vi-VN')} /{' '}
                        {row.femaleKcalModerate.toLocaleString('vi-VN')} /{' '}
                        {row.femaleKcalHeavy ? row.femaleKcalHeavy.toLocaleString('vi-VN') : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              {VDD_2025_SPECIAL_ENERGY_ADDITIONS.map((item) => (
                <div
                  key={item.group}
                  className="rounded-xl bg-[#F3F6F5] px-3 py-2 text-xs flex items-center justify-between gap-2"
                >
                  <span className="text-slate-700">{item.group}</span>
                  <span className="font-bold text-[#176B57] shrink-0">{item.kcalDelta}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* TAB 3: Macros & Fiber */}
      {activeTab === 'macros' && (
        <div className="space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {VDD_2025_MACRO_GUIDELINES.map((item) => (
              <div
                key={item.id}
                className="rounded-xl border border-slate-200/80 p-3.5 space-y-1.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{item.label}</span>
                  <span className="px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57] font-semibold text-[11px]">
                    {item.adultRange}
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">{item.details}</p>
                <p className="text-[11px] text-slate-500">Nguồn: {item.tableRef}</p>
              </div>
            ))}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-800">
                Bảng 7. Nhu cầu Protein khuyến nghị người trưởng thành (RDA, tr. 26)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                      <th className="py-2 px-3">Nhóm tuổi</th>
                      <th className="py-2 px-3 text-center">% NL</th>
                      <th className="py-2 px-3 text-right">g/kg/ngày</th>
                      <th className="py-2 px-3 text-right">Nam (g)</th>
                      <th className="py-2 px-3 text-right">Nữ (g)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {VDD_2025_ADULT_PROTEIN_TABLE.map((row) => (
                      <tr key={row.ageGroup}>
                        <td className="py-2 px-3 font-medium text-slate-800">{row.ageGroup}</td>
                        <td className="py-2 px-3 text-center text-slate-600">
                          {row.energyPctRange}
                        </td>
                        <td className="py-2 px-3 text-right">{row.gPerKg.toFixed(2)}</td>
                        <td className="py-2 px-3 text-right font-semibold text-[#176B57]">
                          {row.maleGPerDay}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-[#176B57]">
                          {row.femaleGPerDay}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="text-[11px] text-slate-500">
                Phụ nữ mang thai: 3 tháng đầu +0 g, 3 tháng giữa +5 g, 3 tháng cuối +25 g/ngày · Cho con bú: +20 g/ngày.
              </p>
            </div>

            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-800">
                Bảng 12. Nhu cầu Chất xơ khuyến nghị người trưởng thành (tr. 40, 164)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                      <th className="py-2 px-3">Nhóm tuổi / Tình trạng</th>
                      <th className="py-2 px-3 text-right">Nam (g/ngày)</th>
                      <th className="py-2 px-3 text-right">Nữ (g/ngày)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {VDD_2025_ADULT_FIBER_TABLE.map((row) => (
                      <tr key={row.ageGroup}>
                        <td className="py-2 px-3 font-medium text-slate-800">{row.ageGroup}</td>
                        <td className="py-2 px-3 text-right font-semibold text-[#176B57]">
                          {row.maleGPerDay}
                        </td>
                        <td className="py-2 px-3 text-right font-semibold text-[#176B57]">
                          {row.femaleGPerDay}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

          {/* Essential Fatty Acids Reference Tables (Mục 3.5.3, Bảng 9 & Bảng 10) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 pt-2 border-t border-slate-100">
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-slate-800">
                Bảng 9. Nhu cầu Omega-3 khuyến nghị (g/ngày · tr. 34, 162)
              </h3>
              <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                <table className="w-full text-left border-collapse text-xs">
                  <thead>
                    <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                      <th className="py-2 px-3">Nhóm tuổi / Tình trạng</th>
                      <th className="py-2 px-3 text-right">Nam (g/ngày)</th>
                      <th className="py-2 px-3 text-right">Nữ (g/ngày)</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {VDD_2025_OMEGA3_TABLE.map((row) => (
                      <tr key={row.ageGroup} className="hover:bg-slate-50/70">
                        <td className="py-1.5 px-3 font-medium text-slate-800">{row.ageGroup}</td>
                        <td className="py-1.5 px-3 text-right font-semibold text-[#176B57]">
                          {row.maleGPerDay}
                        </td>
                        <td className="py-1.5 px-3 text-right font-semibold text-[#176B57]">
                          {row.femaleGPerDay}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="space-y-4">
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800">
                  Mục 3.5.3. Nhu cầu DHA + EPA khuyến nghị (tr. 33–34)
                </h3>
                <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                        <th className="py-2 px-3">Nhóm tuổi</th>
                        <th className="py-2 px-3">Khuyến nghị (DHA + EPA)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {VDD_2025_DHA_EPA_TABLE.map((row) => (
                        <tr key={row.ageGroup} className="hover:bg-slate-50/70">
                          <td className="py-1.5 px-3 font-medium text-slate-800">{row.ageGroup}</td>
                          <td className="py-1.5 px-3 font-semibold text-[#176B57]">
                            {row.recommendation}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800">
                  Bảng 10. Nhu cầu Omega-6 khuyến nghị – Axit linoleic (g/ngày)
                </h3>
                <p className="text-[11px] text-slate-500">{VDD_2025_OMEGA6_EDITION_CITATION}</p>
                <div className="overflow-x-auto rounded-xl border border-slate-200/80">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                        <th className="py-2 px-3">Nhóm tuổi / Tình trạng</th>
                        <th className="py-2 px-3 text-right">Axit linoleic (g/ngày)</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {VDD_2025_OMEGA6_TABLE.map((row) => (
                        <tr
                          key={row.ageGroup}
                          className={
                            row.numericValueG === null
                              ? 'bg-[#E5AD52]/10'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="py-1.5 px-3 font-medium text-slate-800">{row.ageGroup}</td>
                          <td
                            className={`py-1.5 px-3 text-right font-semibold ${
                              row.numericValueG === null ? 'text-[#8c5d12]' : 'text-[#176B57]'
                            }`}
                          >
                            {row.linoleicAcidGPerDay}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <p className="text-[11px] text-[#8c5d12] bg-[#E5AD52]/10 rounded-lg px-2.5 py-1.5">
                  Lưu ý tuổi 3: Bản PDF đối chiếu 224 trang đang nạp trong app ghi nhóm 1–2 tuổi
                  (3,0 g) và 4–17 tuổi (2,0 g), bỏ trống tuổi 3; app không tự mượn dòng 4–17 tuổi
                  cho trẻ 3 tuổi khi chưa xác nhận trực tiếp bản in chính thức NXB Y học (QĐXB
                  30/12/2025).
                </p>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: Minerals (12) */}
      {activeTab === 'minerals' &&
        renderNutrientLookupTable(
          filteredMinerals,
          'Không tìm thấy khoáng chất phù hợp với từ khóa.'
        )}

      {/* TAB 5: Vitamins (14) */}
      {activeTab === 'vitamins' &&
        renderNutrientLookupTable(
          filteredVitamins,
          'Không tìm thấy vitamin phù hợp với từ khóa.'
        )}

      {/* TAB 6: Water, Electrolytes & Food Pyramid */}
      {activeTab === 'water_pyramid' && (
        <div className="space-y-5">
          {/* Water balance & mL/kg */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div className="rounded-xl border border-slate-200/80 p-4 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold text-slate-900">
                Bảng 41. Cân bằng nước hằng ngày của người trưởng thành (tr. 145)
              </h3>
              <p className="font-semibold text-[#176B57]">
                Tổng lượng nước vào/ra: {VDD_2025_WATER_BALANCE_SUMMARY.totalDailyRange}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div className="rounded-lg bg-[#F3F6F5] p-3 space-y-1">
                  <p className="font-semibold text-slate-800">Đường vào</p>
                  {VDD_2025_WATER_BALANCE_SUMMARY.intakeBreakdown.map((item) => (
                    <div key={item.source} className="flex justify-between gap-2 text-slate-600">
                      <span>{item.source}</span>
                      <span className="font-medium text-slate-800 shrink-0">{item.volume}</span>
                    </div>
                  ))}
                </div>
                <div className="rounded-lg bg-[#F3F6F5] p-3 space-y-1">
                  <p className="font-semibold text-slate-800">Đường thải ra</p>
                  {VDD_2025_WATER_BALANCE_SUMMARY.outputBreakdown.map((item) => (
                    <div key={item.route} className="flex justify-between gap-2 text-slate-600">
                      <span>{item.route}</span>
                      <span className="font-medium text-slate-800 shrink-0">{item.volume}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-slate-200/80 p-4 space-y-2.5 text-xs">
              <h3 className="text-sm font-semibold text-slate-900">
                Bảng 42. Nhu cầu nước theo cân nặng, tuổi &amp; HĐTL (tr. 146)
              </h3>
              <div className="divide-y divide-slate-100">
                {VDD_2025_WATER_FORMULAS.map((item) => (
                  <div key={item.group} className="py-1.5 flex justify-between gap-3">
                    <span className="text-slate-700">{item.group}</span>
                    <span className="font-semibold text-[#176B57] text-right shrink-0">
                      {item.recommendation}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Electrolytes */}
          <div className="space-y-2">
            <h3 className="text-sm font-semibold text-slate-900">
              Bảng 43–45. Nhu cầu các chất điện giải khuyến nghị cho người trưởng thành (tr. 149–153)
            </h3>
            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                    <th className="py-2 px-3">Điện giải</th>
                    <th className="py-2 px-3">Mức tiêu thụ đủ (AI)</th>
                    <th className="py-2 px-3">Mục tiêu chế độ ăn (DG)</th>
                    <th className="py-2 px-3">Mang thai / Cho con bú</th>
                    <th className="py-2 px-3">Ghi chú &amp; Bảng gốc</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {VDD_2025_ELECTROLYTES_TABLE.map((row) => (
                    <tr key={row.id} className="align-top">
                      <td className="py-2.5 px-3 font-semibold text-slate-900 whitespace-nowrap">
                        {row.name}
                      </td>
                      <td className="py-2.5 px-3 text-slate-800">{row.adultAi}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#176B57]">{row.adultDg}</td>
                      <td className="py-2.5 px-3 text-slate-700">{row.pregnantLactating}</td>
                      <td className="py-2.5 px-3 text-slate-600">
                        <div>{row.note}</div>
                        <div className="text-[11px] text-slate-400 mt-0.5">{row.tableRef}</div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* Adult Food Pyramid */}
          <div className="space-y-2.5">
            <div className="flex items-start gap-2">
              <Activity className="w-4 h-4 text-[#176B57] shrink-0 mt-0.5" />
              <div>
                <h3 className="text-sm font-semibold text-slate-900">
                  Tháp dinh dưỡng cho người trưởng thành (trung bình 1 người / ngày)
                </h3>
                <p className="text-[11px] text-slate-500">
                  Bộ Y tế – Viện Dinh dưỡng · Chiến lược Quốc gia về Dinh dưỡng giai đoạn 2021–2030, tầm nhìn đến năm 2045 (bìa sau ấn phẩm).
                </p>
              </div>
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200/80">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                    <th className="py-2 px-3">Nhóm khuyến nghị</th>
                    <th className="py-2 px-3">Nhóm thực phẩm</th>
                    <th className="py-2 px-3">Số đơn vị / ngày</th>
                    <th className="py-2 px-3">Quy đổi 1 đơn vị</th>
                    <th className="py-2 px-3">Ví dụ thực phẩm Việt Nam</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {VDD_2025_ADULT_FOOD_PYRAMID.map((row) => (
                    <tr key={row.foodGroup} className="align-top hover:bg-slate-50/70">
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                            PYRAMID_TIER_STYLES[row.tier]
                          }`}
                        >
                          {row.tierLabel}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 font-semibold text-slate-900">{row.foodGroup}</td>
                      <td className="py-2.5 px-3 font-semibold text-[#176B57] whitespace-nowrap">
                        {row.dailyServings}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700 whitespace-nowrap">
                        {row.unitDefinition}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600 leading-relaxed">{row.examples}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
