import React from 'react';
import { AlertCircle, CheckCircle2, Info } from 'lucide-react';
import { DailyInsightItem } from '../../types/diary';

interface DailyNutritionInsightProps {
  insights: DailyInsightItem[];
}

export const DailyNutritionInsight: React.FC<DailyNutritionInsightProps> = ({ insights }) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-3">
      <h3 className="text-sm font-semibold text-slate-900">Phân tích dinh dưỡng trong ngày</h3>
      <div className="space-y-2.5">
        {insights.map((ins) => {
          const Icon =
            ins.tone === 'positive'
              ? CheckCircle2
              : ins.tone === 'caution'
              ? AlertCircle
              : Info;
          const toneStyle =
            ins.tone === 'positive'
              ? 'bg-[#54A987]/10 border-[#54A987]/30 text-[#176B57]'
              : ins.tone === 'caution'
              ? 'bg-[#E5AD52]/10 border-[#E5AD52]/40 text-[#8c5d12]'
              : 'bg-[#F3F6F5] border-slate-200 text-slate-700';

          return (
            <div key={ins.id} className={`rounded-xl border p-3.5 flex items-start gap-2.5 ${toneStyle}`}>
              <Icon className="w-4 h-4 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed">
                <p className="font-semibold">{ins.title}</p>
                <p className="mt-0.5 opacity-90">{ins.message}</p>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
