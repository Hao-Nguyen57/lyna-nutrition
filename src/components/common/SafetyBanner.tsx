import React from 'react';
import { AlertTriangle, Info, ShieldAlert } from 'lucide-react';
import { SafetyEvaluation } from '../../types/nutrition';

interface SafetyBannerProps {
  safety: SafetyEvaluation;
}

export const SafetyBanner: React.FC<SafetyBannerProps> = ({ safety }) => {
  if (safety.errors.length === 0 && safety.warnings.length === 0) {
    return null;
  }

  return (
    <div className="space-y-3 mb-6">
      {safety.errors.length > 0 && (
        <div className="rounded-2xl border border-[#C76C58]/40 bg-[#C76C58]/10 p-4 flex items-start gap-3">
          <ShieldAlert className="w-5 h-5 text-[#C76C58] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-[#9a4635]">
              Dữ liệu đầu vào cần kiểm tra lại
            </h4>
            <ul className="text-xs sm:text-sm text-slate-700 list-disc pl-4 space-y-0.5">
              {safety.errors.map((err, i) => (
                <li key={i}>{err}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {safety.warnings.length > 0 && (
        <div className="rounded-2xl border border-[#E5AD52]/50 bg-[#E5AD52]/10 p-4 flex items-start gap-3">
          <AlertTriangle className="w-5 h-5 text-[#b57c1e] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <h4 className="text-sm font-semibold text-[#8c5d12]">
              Lưu ý an toàn dinh dưỡng
            </h4>
            <ul className="text-xs sm:text-sm text-slate-700 list-disc pl-4 space-y-1">
              {safety.warnings.map((warn, i) => (
                <li key={i}>{warn}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      {safety.notices.length > 0 && (
        <div className="rounded-xl border border-slate-200 bg-white px-4 py-2.5 flex items-center gap-2.5 text-xs text-slate-500">
          <Info className="w-4 h-4 text-[#176B57] shrink-0" />
          <span>{safety.notices[0]}</span>
        </div>
      )}
    </div>
  );
};
