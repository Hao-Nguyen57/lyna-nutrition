import React, { useState } from 'react';
import {
  Apple,
  BookOpen,
  Calculator,
  CalendarDays,
  Check,
  Copy,
  FileText,
  History,
  LayoutDashboard,
  Printer,
  RotateCcw,
  Sparkles,
  User,
  UtensilsCrossed,
} from 'lucide-react';

export type NavTabId =
  | 'overview'
  | 'diary'
  | 'micronutrients'
  | 'history'
  | 'profile'
  | 'needs'
  | 'portions'
  | 'meals'
  | 'knowledge'
  | 'sources';

interface NavItem {
  id: NavTabId;
  label: string;
  shortLabel: string;
  icon: React.FC<{ className?: string }>;
}

const NAV_ITEMS: NavItem[] = [
  { id: 'overview', label: 'Tổng quan', shortLabel: 'Tổng quan', icon: LayoutDashboard },
  { id: 'diary', label: 'Nhật ký ăn uống', shortLabel: 'Nhật ký', icon: CalendarDays },
  { id: 'micronutrients', label: 'Vitamin & khoáng chất', shortLabel: 'Vi chất', icon: Sparkles },
  { id: 'history', label: 'Lịch sử dinh dưỡng', shortLabel: 'Lịch sử', icon: History },
  { id: 'profile', label: 'Hồ sơ cá nhân', shortLabel: 'Hồ sơ', icon: User },
  { id: 'needs', label: 'Nhu cầu dinh dưỡng', shortLabel: 'Nhu cầu', icon: Calculator },
  { id: 'portions', label: 'Khẩu phần ăn', shortLabel: 'Khẩu phần', icon: Apple },
  { id: 'meals', label: 'Phân bổ bữa ăn', shortLabel: 'Bữa ăn', icon: UtensilsCrossed },
  { id: 'knowledge', label: 'Kiến thức dinh dưỡng', shortLabel: 'Kiến thức', icon: BookOpen },
  { id: 'sources', label: 'Nguồn dữ liệu', shortLabel: 'Nguồn', icon: FileText },
];

interface DashboardLayoutProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onCopySummary: () => Promise<boolean>;
  onPrint: () => void;
  exportDisabled: boolean;
  onReset: () => void;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  activeTab,
  onSelectTab,
  onCopySummary,
  onPrint,
  exportDisabled,
  onReset,
  children,
}) => {
  const [copied, setCopied] = useState(false);
  const [mobileMoreOpen, setMobileMoreOpen] = useState(false);

  const handleCopy = async () => {
    const ok = await onCopySummary();
    if (ok) {
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const currentTitle = NAV_ITEMS.find((n) => n.id === activeTab)?.label ?? 'Tổng quan';

  return (
    <div className="min-h-screen bg-[#F3F6F5] flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:w-64 lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 no-print">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#176B57] text-white flex items-center justify-center font-bold text-base">
              LN
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-900">
                LYNA NUTRITION
              </h1>
              <p className="text-[11px] text-slate-500">v0.3 · Lyna Pharmtech</p>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#176B57] text-white'
                    : 'text-slate-600 hover:bg-[#F3F6F5] hover:text-slate-900'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-100 space-y-2">
          <button
            type="button"
            onClick={handleCopy}
            disabled={exportDisabled}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl bg-[#F3F6F5] hover:bg-slate-200/70 text-xs font-semibold text-slate-700 transition-colors"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-[#176B57]" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Đã sao chép kết quả' : 'Sao chép kết quả'}
          </button>
          <button
            type="button"
            onClick={onPrint}
            disabled={exportDisabled}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700 transition-colors"
          >
            <Printer className="w-3.5 h-3.5" />
            In / Lưu PDF
          </button>
        </div>
      </aside>

      {/* Main Area */}
      <div className="flex-1 lg:pl-64 flex flex-col min-w-0 pb-20 lg:pb-8">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-[#F3F6F5]/95 backdrop-blur border-b border-slate-200/70 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-8 h-8 rounded-lg bg-[#176B57] text-white flex items-center justify-center font-bold text-xs shrink-0">
              LN
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {currentTitle}
            </h2>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopy}
              disabled={exportDisabled}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700"
              title="Sao chép kết quả"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#176B57]" /> : <Copy className="w-3.5 h-3.5" />}
              <span className="hidden sm:inline">{copied ? 'Đã chép' : 'Sao chép'}</span>
            </button>
            <button
              type="button"
              onClick={onPrint}
              disabled={exportDisabled}
              className="lg:hidden inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700"
              title="In hoặc lưu PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">In / PDF</span>
            </button>
            <button
              type="button"
              onClick={onReset}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600"
              title="Đặt lại toàn bộ dữ liệu"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Reset dữ liệu</span>
            </button>
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>

      {/* Mobile More Menu Drawer */}
      {mobileMoreOpen && (
        <div
          className="lg:hidden fixed inset-0 z-40 bg-slate-900/40 flex items-end no-print"
          onClick={() => setMobileMoreOpen(false)}
        >
          <div
            className="w-full bg-white rounded-t-3xl p-4 pb-20 space-y-1.5"
            onClick={(e) => e.stopPropagation()}
          >
            <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 px-3 py-1">
              Danh mục chức năng
            </p>
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    onSelectTab(item.id);
                    setMobileMoreOpen(false);
                  }}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium ${
                    active ? 'bg-[#176B57] text-white' : 'text-slate-700 hover:bg-[#F3F6F5]'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 flex items-center justify-around no-print">
        {NAV_ITEMS.slice(0, 4).map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setMobileMoreOpen(false);
              }}
              className={`flex flex-col items-center justify-center px-2 py-1 rounded-xl text-[10px] font-medium min-w-0 ${
                active ? 'text-[#176B57] font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span className="truncate">{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen(!mobileMoreOpen)}
          className={`flex flex-col items-center justify-center px-2 py-1 rounded-xl text-[10px] font-medium min-w-0 ${
            mobileMoreOpen ||
            !NAV_ITEMS.slice(0, 4).some((n) => n.id === activeTab)
              ? 'text-[#176B57] font-semibold'
              : 'text-slate-500'
          }`}
        >
          <BookOpen className="w-4 h-4 mb-0.5" />
          <span className="truncate">Thêm</span>
        </button>
      </nav>
    </div>
  );
};
