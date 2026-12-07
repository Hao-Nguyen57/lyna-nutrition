import React from 'react';
import { ExternalLink, FlaskConical } from 'lucide-react';
import { SCIENTIFIC_REFERENCES } from '../data/standards';

export const SourcesPage: React.FC = () => {
  const formulas = [
    {
      name: 'BMI (Chỉ số khối cơ thể)',
      equation: 'BMI = Cân nặng (kg) / [Chiều cao (m)]²',
      note: 'Áp dụng đồng thời ngưỡng WHO quốc tế (<18.5; 18.5–24.9; 25.0–29.9; >=30.0) và điểm hành động sức khỏe cộng đồng cho người châu Á (WHO 2004: 23.0 và 27.5 kg/m²).',
    },
    {
      name: 'REE (Mifflin–St Jeor, 1990)',
      equation:
        'Nam: (10 × kg) + (6.25 × cm) - (5 × tuổi) + 5  |  Nữ: (10 × kg) + (6.25 × cm) - (5 × tuổi) - 161',
      note: 'Ước tính năng lượng tiêu hao khi nghỉ ngơi cho người trưởng thành khỏe mạnh.',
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
      {/* Formulas */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <div className="flex items-center gap-2.5 mb-4">
          <FlaskConical className="w-5 h-5 text-[#176B57]" />
          <h2 className="text-base font-semibold text-slate-900">
            Công thức tính toán sử dụng trong hệ thống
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

      {/* References */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-4">
          Nguồn tài liệu khoa học & Tiêu chuẩn tham khảo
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
