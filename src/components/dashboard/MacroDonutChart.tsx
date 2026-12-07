import React from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { MacroTargets } from '../../types/nutrition';

interface MacroDonutChartProps {
  macros: MacroTargets;
}

export const MacroDonutChart: React.FC<MacroDonutChartProps> = ({ macros }) => {
  const data = [
    {
      name: 'Protein',
      value: macros.proteinKcal,
      grams: macros.proteinGrams,
      pct: macros.proteinPercent,
      color: '#4D86C5',
    },
    {
      name: 'Carbohydrate',
      value: macros.carbKcal,
      grams: macros.carbGrams,
      pct: macros.carbPercent,
      color: '#54A987',
    },
    {
      name: 'Lipid',
      value: macros.lipidKcal,
      grams: macros.lipidGrams,
      pct: macros.lipidPercent,
      color: '#DDA649',
    },
  ];

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between print-break-inside-avoid">
      <div>
        <h3 className="text-base font-semibold text-slate-900">Phân bổ Macro hằng ngày</h3>
        <p className="text-xs text-slate-500 mt-0.5">
          Tỷ lệ năng lượng theo hệ số 4–4–9 ({macros.totalMacroKcal} kcal)
        </p>
      </div>

      <div className="h-56 w-full relative my-2">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              cx="50%"
              cy="50%"
              innerRadius={56}
              outerRadius={82}
              paddingAngle={3}
              dataKey="value"
              stroke="none"
            >
              {data.map((entry) => (
                <Cell key={entry.name} fill={entry.color} />
              ))}
            </Pie>
            <Tooltip
              formatter={(value: number, name: string) => [`${value} kcal`, name]}
              contentStyle={{
                borderRadius: '12px',
                border: '1px solid #e2e8f0',
                fontSize: '12px',
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
          <span className="text-xs text-slate-500">Tổng Macro</span>
          <span className="text-lg font-bold text-slate-900">{macros.totalMacroKcal}</span>
          <span className="text-[11px] text-slate-500">kcal</span>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100">
        {data.map((item) => (
          <div key={item.name} className="rounded-xl bg-[#F3F6F5] p-2.5 text-center">
            <div className="flex items-center justify-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-full shrink-0"
                style={{ backgroundColor: item.color }}
              />
              <span className="text-xs font-medium text-slate-600 truncate">{item.name}</span>
            </div>
            <p className="text-sm font-bold text-slate-900 mt-1">{item.grams} g</p>
            <p className="text-[11px] text-slate-500">
              {item.pct}% · {item.value} kcal
            </p>
          </div>
        ))}
      </div>
    </div>
  );
};
