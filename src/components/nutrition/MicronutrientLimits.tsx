import React from 'react';
import { Droplets, Leaf, ShieldAlert, Sparkles } from 'lucide-react';
import { MicronutrientAndLifestyleLimits } from '../../types/nutrition';
import { formatNumber } from '../../utils/format';

interface MicronutrientLimitsProps {
  limits: MicronutrientAndLifestyleLimits;
}

export const MicronutrientLimits: React.FC<MicronutrientLimitsProps> = ({ limits }) => {
  const cards = [
    {
      title: 'Chất xơ khuyến nghị',
      value: `>= ${limits.fiberGramsMin} g/ngày`,
      desc: 'Khuyến nghị WHO (2023) cho người trưởng thành từ rau xanh, trái cây, đậu hạt và ngũ cốc nguyên hạt.',
      icon: Leaf,
      color: '#54A987',
    },
    {
      title: 'Giới hạn đường tự do',
      value: `< ${limits.freeSugarMaxGrams10Pct} g/ngày`,
      desc: `Dưới 10% tổng năng lượng (WHO 2015). Mức lý tưởng < 5% tương đương < ${limits.freeSugarIdealGrams5Pct} g/ngày.`,
      icon: Sparkles,
      color: '#E5AD52',
    },
    {
      title: 'Giới hạn Natri & Muối',
      value: `< ${formatNumber(limits.sodiumMaxMg)} mg Natri`,
      desc: `Tương đương < ${limits.saltMaxGrams} g muối ăn/ngày (khoảng 1 muỗng cà phê gạt) theo WHO (2012).`,
      icon: ShieldAlert,
      color: '#C76C58',
    },
    {
      title: 'Nước uống tham khảo',
      value: `${formatNumber(limits.waterRecommendedMl)} ml/ngày`,
      desc: `Khoảng ${formatNumber(limits.waterMinMl)}–${formatNumber(limits.waterMaxMl)} ml (30–35 ml/kg) + bù nước khi tập luyện.`,
      icon: Droplets,
      color: '#4D86C5',
    },
  ];

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      {cards.map((c) => {
        const Icon = c.icon;
        return (
          <div
            key={c.title}
            className="bg-white rounded-2xl border border-slate-200/80 p-5 flex items-start gap-3.5"
          >
            <div
              className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: `${c.color}18`, color: c.color }}
            >
              <Icon className="w-5 h-5" />
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500">{c.title}</p>
              <p className="text-lg font-bold text-slate-900 mt-0.5">{c.value}</p>
              <p className="text-xs text-slate-500 mt-1 leading-relaxed">{c.desc}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
};
