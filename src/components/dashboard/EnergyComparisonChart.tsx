import React from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { formatSignedKcal } from '../../utils/format';

interface EnergyComparisonChartProps {
  reeKcal: number;
  tdeeKcal: number;
  targetKcal: number;
  deltaKcal: number;
  reeFormulaLabel?: string;
  isChildVdd?: boolean;
}

export const EnergyComparisonChart: React.FC<EnergyComparisonChartProps> = ({
  reeKcal,
  tdeeKcal,
  targetKcal,
  deltaKcal,
  reeFormulaLabel,
  isChildVdd = false,
}) => {
  const dailyLabel = isChildVdd ? 'Tham khảo VDD/ngày' : 'Tiêu hao mỗi ngày';
  const data = [
    { name: 'Năng lượng lúc nghỉ', kcal: reeKcal, color: '#72B5A0' },
    { name: dailyLabel, kcal: tdeeKcal, color: '#4D86C5' },
    { name: 'Mục tiêu', kcal: targetKcal, color: '#176B57' },
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between print-break-inside-avoid">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-base font-semibold text-slate-900">
            So sánh năng lượng tiêu hao và mục tiêu
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Chênh lệch so với mức duy trì:{' '}
            <strong className="text-[#176B57]">{formatSignedKcal(deltaKcal)}</strong>/ngày
          </p>
          {reeFormulaLabel && (
            <p className="text-[11px] text-slate-500 mt-0.5">
              Lúc nghỉ: {reeFormulaLabel}
              {isChildVdd ? ' · Tham khảo ngày: Viện Dinh dưỡng Quốc gia VN (2025)' : ''}
            </p>
          )}
        </div>
      </div>

      <div className="h-56 w-full my-3">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 12, right: 16, left: -12, bottom: 4 }}>
            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e2e8f0" />
            <XAxis
              dataKey="name"
              tick={{ fontSize: 12, fill: '#475569' }}
              axisLine={false}
              tickLine={false}
            />
            <YAxis
              tick={{ fontSize: 11, fill: '#64748b' }}
              axisLine={false}
              tickLine={false}
            />
            <Tooltip
              formatter={(value: number) => [`${value} kcal/ngày`, 'Năng lượng']}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                fontSize: '12px',
              }}
            />
            <Bar dataKey="kcal" radius={[8, 8, 0, 0]} maxBarSize={56}>
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 text-center">
        <div className="rounded-xl bg-[#F3F6F5] p-2.5">
          <p className="text-[11px] text-slate-500">Năng lượng lúc nghỉ</p>
          <p className="text-sm font-bold text-slate-900 mt-0.5">{reeKcal} kcal</p>
        </div>
        <div className="rounded-xl bg-[#F3F6F5] p-2.5">
          <p className="text-[11px] text-slate-500">{dailyLabel}</p>
          <p className="text-sm font-bold text-slate-900 mt-0.5">{tdeeKcal} kcal</p>
        </div>
        <div className="rounded-xl bg-[#176B57]/10 p-2.5">
          <p className="text-[11px] text-[#176B57] font-medium">Mục tiêu</p>
          <p className="text-sm font-bold text-[#176B57] mt-0.5">{targetKcal} kcal</p>
        </div>
      </div>
    </div>
  );
};
