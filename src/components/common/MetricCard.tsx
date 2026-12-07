import React from 'react';
import { LucideIcon } from 'lucide-react';

interface MetricCardProps {
  title: string;
  value: string;
  unit?: string;
  subtitle?: string;
  icon: LucideIcon;
  accentColor?: string;
  badgeText?: string;
  badgeTone?: 'primary' | 'secondary' | 'accent' | 'warning';
}

export const MetricCard: React.FC<MetricCardProps> = ({
  title,
  value,
  unit,
  subtitle,
  icon: Icon,
  accentColor = '#176B57',
  badgeText,
  badgeTone = 'primary',
}) => {
  const badgeClasses: Record<string, string> = {
    primary: 'bg-[#176B57]/10 text-[#176B57]',
    secondary: 'bg-[#72B5A0]/20 text-[#176B57]',
    accent: 'bg-[#E5AD52]/20 text-[#9c6d1b]',
    warning: 'bg-[#C76C58]/15 text-[#C76C58]',
  };

  return (
    <div className="bg-white rounded-2xl border border-slate-200/80 p-5 flex flex-col justify-between transition-colors hover:border-[#72B5A0]/60 print-break-inside-avoid">
      <div className="flex items-start justify-between gap-3">
        <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
          {title}
        </span>
        <div
          className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: `${accentColor}15`, color: accentColor }}
        >
          <Icon className="w-4 h-4" />
        </div>
      </div>

      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900">
          {value}
        </span>
        {unit && <span className="text-sm font-medium text-slate-500">{unit}</span>}
      </div>

      {(subtitle || badgeText) && (
        <div className="mt-3 pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
          {subtitle && <span className="text-xs text-slate-500 leading-relaxed">{subtitle}</span>}
          {badgeText && (
            <span
              className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${badgeClasses[badgeTone]}`}
            >
              {badgeText}
            </span>
          )}
        </div>
      )}
    </div>
  );
};
