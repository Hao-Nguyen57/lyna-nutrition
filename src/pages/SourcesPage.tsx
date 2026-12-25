import React, { useMemo } from 'react';
import { Database, ExternalLink, FlaskConical, Package, ShieldCheck } from 'lucide-react';
import { Vdd2025ReferencePanel } from '../components/sources/Vdd2025ReferencePanel';
import { FOOD_DATABASE_V2 } from '../data/foodsV2';
import { LYNA_PRODUCTS, LYNA_PRODUCTS_DATA_VERSION } from '../data/lynaProducts';
import { DATA_SOURCES_V3 } from '../data/sourcesV3';
import { SCIENTIFIC_REFERENCES } from '../data/standards';
import { getFoodMicronutrientCoverageTable } from '../lib/micronutrients/micronutrientEngine';

const USAGE_STATUS_LABELS: Record<
  (typeof DATA_SOURCES_V3)[number]['usageStatus'],
  { label: string; cls: string }
> = {
  active_primary: {
    label: 'Đang dùng trực tiếp',
    cls: 'bg-[#54A987]/15 text-[#176B57]',
  },
  active_fallback: {
    label: 'Chuẩn thay thế đã đối chiếu',
    cls: 'bg-[#4D86C5]/15 text-[#376ba6]',
  },
  reference_fulltext: {
    label: 'Đã tích hợp bảng tham khảo toàn văn',
    cls: 'bg-emerald-100 text-emerald-800',
  },
  overview_only: {
    label: 'Bài tổng quan (chưa có bảng số)',
    cls: 'bg-[#E5AD52]/20 text-[#8c5d12]',
  },
  catalog_only: {
    label: 'Danh mục sách in (Print-only)',
    cls: 'bg-slate-100 text-slate-600',
  },
};

export const SourcesPage: React.FC = () => {
  const coverageRows = useMemo(
    () => getFoodMicronutrientCoverageTable(FOOD_DATABASE_V2),
    []
  );

  const formulas = [
    {
      name: 'BMI (Chỉ số khối cơ thể)',
      equation: 'BMI = Cân nặng (kg) / [Chiều cao (m)]²',
      note: 'Trẻ em & vị thành niên (< 19 tuổi): đánh giá theo Z-score BMI theo tháng tuổi và giới tính (BAZ), tách biệt 3 lớp nguồn — (1) Dưới 5 tuổi (36–59 tháng): hướng dẫn QĐ 3777/QĐ-BYT (2024) + bảng & LMS WHO Child Growth Standards (2006); (2) Mốc đúng 60 tháng (5 tuổi 0 tháng): ngưỡng Bảng 8–9 QĐ 3777/QĐ-BYT (2024) + bảng & LMS WHO (2006) (do Phụ lục 6 bắt đầu từ 61 tháng); (3) 61–191 tháng (5 tuổi 1 tháng – dưới 16 tuổi): đối chiếu trực tiếp 1.834/1.834 mốc SD tại Phụ lục 6, Mục 7.6.1/7.6.2 QĐ 3777/QĐ-BYT (2024) + tham số LMS WHO (2007); (4) 192–227 tháng (16 – dưới 19 tuổi): hướng dẫn nhân trắc cộng đồng VDD (10–dưới 19 tuổi) + bảng & LMS WHO Growth Reference (2007). Người trưởng thành (≥ 19 tuổi): ngưỡng châu Á (WHO 2004: 23,0 & 27,5 kg/m²) mặc định và tùy chọn WHO quốc tế (< 18,5; 18,5–24,9; 25,0–29,9; ≥ 30,0 kg/m²).',
    },
    {
      name: 'REE (Năng lượng lúc nghỉ)',
      equation:
        '≥ 18 tuổi — Mifflin–St Jeor (1990): Nam 10×kg + 6,25×cm − 5×tuổi + 5 | Nữ −161  ·  < 18 tuổi — Schofield / FAO/WHO/UNU (2004, Table 5.2): theo cân nặng, giới tính & nhóm 3–9 / 10–17 tuổi',
      note: 'Tách biệt hoàn toàn phương pháp ước tính năng lượng lúc nghỉ giữa trẻ em/vị thành niên (< 18 tuổi) và người trưởng thành (≥ 18 tuổi).',
    },
    {
      name: 'TDEE (Tổng năng lượng tiêu hao hằng ngày)',
      equation: 'TDEE = REE × Hệ số vận động (1.2 | 1.375 | 1.55 | 1.725 | 1.9)',
      note: 'Là mức năng lượng ước tính để duy trì cân nặng hiện tại.',
    },
    {
      name: 'Quy đổi Macro (Hệ số Atwater 4–4–9)',
      equation: '1 g Protein = 4 kcal  |  1 g Carbohydrate = 4 kcal  |  1 g Lipid = 9 kcal',
      note: 'Protein cá nhân hóa theo g/kg cân nặng, độ tuổi, giới tính, vận động và mục tiêu; Lipid >= 20%; Carbohydrate phần năng lượng còn lại trong ngưỡng an toàn 40–65%.',
    },
  ];

  return (
    <div className="space-y-6">
      {/* v0.5 Official Lyna Products Source & Verification Transparency */}
      <div className="bg-white rounded-2xl border border-[#176B57]/25 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <Package className="w-5 h-5 text-[#176B57] shrink-0 mt-0.5" />
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-base font-semibold text-slate-900">
                Nguồn thông tin 3 sản phẩm Lyna (v0.5)
              </h2>
              <span className="px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57] text-[11px] font-semibold">
                {LYNA_PRODUCTS_DATA_VERSION}
              </span>
            </div>
            <p className="text-xs text-slate-500 mt-0.5">
              Đối chiếu trực tiếp từ nhãn sản phẩm và tài liệu DOCX chính thức do Lyna cung cấp. Không tự bịa số liệu, không coi trường thiếu là 0 và không gắn công dụng điều trị bệnh.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
          {LYNA_PRODUCTS.map((p) => (
            <div
              key={p.id}
              className="rounded-xl border border-slate-200/80 bg-[#F9FBFA] p-4 space-y-2 text-xs"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-bold text-slate-900">{p.name}</h3>
                  <p className="text-[11px] text-slate-500">
                    {p.brand} · <code>{p.id}</code>
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
                    p.verificationStatus === 'verified'
                      ? 'bg-[#54A987]/15 text-[#176B57]'
                      : 'bg-[#E5AD52]/20 text-[#8c5d12]'
                  }`}
                >
                  {p.verificationStatus === 'verified' ? 'Đã xác minh' : 'Cần xác nhận'}
                </span>
              </div>
              <p className="text-slate-700">{p.verificationSummary}</p>
              <div className="text-[11px] text-slate-600 space-y-0.5">
                <strong className="text-slate-800 block">Tài liệu đối chiếu ({p.updatedAt}):</strong>
                <ul className="list-disc pl-4 space-y-0.5">
                  {p.sourceDocuments.map((s, i) => (
                    <li key={i}>{s}</li>
                  ))}
                </ul>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* VDD 2025 Interactive Reference Data Lookup */}
      <Vdd2025ReferencePanel />

      {/* v0.3 Structured Data Sources (Reference Standards & Food Composition) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-4">
        <div className="flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-[#176B57] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Nguồn dữ liệu v0.3 – Mốc tham chiếu vi chất, nước & Thành phần thực phẩm
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Tách biệt hai tập dữ liệu: (a) Mốc tham chiếu theo hồ sơ và (b) Thành phần thực phẩm. Mỗi nguồn ghi rõ phiên bản, ngày truy cập, vị trí bảng/bản ghi, phạm vi áp dụng và điều kiện sử dụng.
            </p>
          </div>
        </div>

        <div className="space-y-3">
          {DATA_SOURCES_V3.map((src) => {
            const st = USAGE_STATUS_LABELS[src.usageStatus];
            return (
              <div
                key={src.id}
                className="rounded-xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
              >
                <div className="space-y-1.5 text-xs">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-900">{src.title}</span>
                    <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${st.cls}`}>
                      {st.label}
                    </span>
                  </div>
                  <p className="text-slate-500">
                    <strong>{src.organization}</strong> · {src.version} · Truy cập:{' '}
                    {src.accessedDate}
                  </p>
                  <p className="text-slate-700">
                    <strong>Vị trí bảng / bản ghi:</strong> {src.locator}
                  </p>
                  <p className="text-slate-700">
                    <strong>Phạm vi áp dụng:</strong> {src.scope}
                  </p>
                  <p className="text-slate-600">
                    <strong>Điều kiện sử dụng:</strong> {src.conditions}
                  </p>
                  {src.transparencyNote && (
                    <p className="text-[11px] text-[#8c5d12] bg-[#E5AD52]/10 rounded-lg px-2.5 py-1.5">
                      <strong>Ghi chú minh bạch:</strong> {src.transparencyNote}
                    </p>
                  )}
                </div>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B57] hover:underline shrink-0"
                >
                  Mở nguồn gốc
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </div>
            );
          })}
        </div>
      </div>

      {/* Micronutrient Coverage Matrix across 114 foods */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6 space-y-3">
        <div className="flex items-start gap-2.5">
          <Database className="w-5 h-5 text-[#176B57] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Độ phủ dữ liệu vi chất theo chất (trên {FOOD_DATABASE_V2.length} thực phẩm cơ sở)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Trích xuất trực tiếp từ USDA FoodData Central SR Legacy (2018-04, CC0 Public Domain) theo FAO/INFOODS v1.2. Thực phẩm sống và chín tách biệt; các giá trị khuyết giữ trống (null), không tự điền 0.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto rounded-xl border border-slate-200/80">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-[#F3F6F5] text-slate-600 font-semibold">
                <th className="py-2.5 px-3">Vi chất</th>
                <th className="py-2.5 px-3">Đơn vị</th>
                <th className="py-2.5 px-3 text-right">Xác minh trực tiếp</th>
                <th className="py-2.5 px-3 text-right">Ước tính / Công thức</th>
                <th className="py-2.5 px-3 text-right">Chưa có dữ liệu</th>
                <th className="py-2.5 px-3 text-right">Tỷ lệ phủ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {coverageRows.map((row) => (
                <tr key={row.nutrient.id}>
                  <td className="py-2 px-3 font-medium text-slate-800">
                    {row.nutrient.labelVi}
                    {row.nutrient.priority === 'primary' && (
                      <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-[#176B57]/10 text-[#176B57] font-semibold">
                        Ưu tiên
                      </span>
                    )}
                  </td>
                  <td className="py-2 px-3 text-slate-500">{row.nutrient.unit}</td>
                  <td className="py-2 px-3 text-right text-[#176B57] font-semibold">
                    {row.verified}
                  </td>
                  <td className="py-2 px-3 text-right text-[#8c5d12]">{row.estimated}</td>
                  <td className="py-2 px-3 text-right text-slate-500">{row.missing}</td>
                  <td className="py-2 px-3 text-right font-semibold text-slate-900">
                    {row.coveragePct}%
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Formulas (v0.1 preserved) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <FlaskConical className="w-5 h-5 text-[#176B57]" />
          <h2 className="text-base font-semibold text-slate-900">
            Công thức tính toán năng lượng & Macro (v0.1 – v0.2)
          </h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {formulas.map((f) => (
            <div key={f.name} className="rounded-xl bg-[#F3F6F5] p-4">
              <h3 className="text-sm font-semibold text-slate-900">{f.name}</h3>
              <p className="text-xs font-mono text-[#176B57] bg-white rounded-lg px-3 py-2 mt-2 border border-slate-200/70">
                {f.equation}
              </p>
              <p className="text-xs text-slate-600 mt-2 leading-relaxed">{f.note}</p>
            </div>
          ))}
        </div>
      </div>

      {/* References (v0.1 preserved) */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">
          Nguồn tài liệu năng lượng, BMI & Macro (v0.1 – v0.2)
        </h2>
        <div className="space-y-3">
          {SCIENTIFIC_REFERENCES.map((ref) => (
            <div
              key={ref.id}
              className="rounded-xl border border-slate-200/80 p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3"
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900">{ref.title}</span>
                  <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57]">
                    {ref.year}
                  </span>
                </div>
                <p className="text-xs text-slate-500">
                  {ref.organization} {ref.version ? `· ${ref.version}` : ''}
                </p>
                <p className="text-xs text-slate-700 mt-1">{ref.scope}</p>
                {ref.note && (
                  <p className="text-[11px] text-[#9c6d1b] bg-[#E5AD52]/10 rounded-lg px-2.5 py-1.5 mt-1.5">
                    Ghi chú minh bạch: {ref.note}
                  </p>
                )}
              </div>

              <a
                href={ref.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#176B57] hover:underline shrink-0"
              >
                Tham khảo
                <ExternalLink className="w-3.5 h-3.5" />
              </a>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
