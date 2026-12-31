import React, { useState } from 'react';
import { APP_VERSION_TAG } from '../config/appVersion';
import {
  Apple,
  BookOpen,
  CalendarDays,
  CalendarRange,
  Check,
  Copy,
  FileText,
  History,
  LayoutDashboard,
  MoreHorizontal,
  Printer,
  RotateCcw,
  Sparkles,
  User,
  Users,
} from 'lucide-react';

export type NavTabId =
  | 'overview'
  | 'customers'
  | 'diary'
  | 'planner'
  | 'profile'
  | 'history'
  | 'micronutrients'
  | 'portions'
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
  { id: 'customers', label: 'Khách hàng của tôi', shortLabel: 'Khách hàng', icon: Users },
  { id: 'diary', label: 'Nhật ký ăn uống', shortLabel: 'Nhật ký', icon: CalendarDays },
  { id: 'planner', label: 'Thực đơn thông minh', shortLabel: 'Thực đơn', icon: CalendarRange },
  { id: 'profile', label: 'Hồ sơ cá nhân', shortLabel: 'Cá nhân', icon: User },
  { id: 'history', label: 'Lịch sử dinh dưỡng', shortLabel: 'Lịch sử', icon: History },
  { id: 'micronutrients', label: 'Vitamin & khoáng chất', shortLabel: 'Vi chất', icon: Sparkles },
  { id: 'portions', label: 'Tra cứu thực phẩm', shortLabel: 'Tra cứu', icon: Apple },
  { id: 'knowledge', label: 'Kiến thức dinh dưỡng', shortLabel: 'Kiến thức', icon: BookOpen },
  { id: 'sources', label: 'Nguồn dữ liệu', shortLabel: 'Nguồn', icon: FileText },
];

// Keep exact 5-icon mobile bottom bar: Tổng quan, Nhật ký, Cá nhân, Lịch sử, Thêm (with Thực đơn 7 ngày first inside Thêm)
const MOBILE_PRIMARY_IDS: NavTabId[] = ['overview', 'diary', 'profile', 'history'];
const MOBILE_PRIMARY_TABS: NavItem[] = MOBILE_PRIMARY_IDS.map(
  (id) => NAV_ITEMS.find((n) => n.id === id)!
);
const MOBILE_MORE_TABS: NavItem[] = NAV_ITEMS.filter(
  (n) => !MOBILE_PRIMARY_IDS.includes(n.id)
);

interface DashboardLayoutProps {
  activeTab: NavTabId;
  onSelectTab: (tab: NavTabId) => void;
  onCopySummary: () => Promise<boolean>;
  onPrint: () => void;
  exportDisabled: boolean;
  onReset: () => void;
  /** Optional v0.6.0 account / customer switcher slot in top header */
  headerAccountSlot?: React.ReactNode;
  /** Optional v0.6.0 persistent active-customer banner above main content */
  topBannerSlot?: React.ReactNode;
  /** Hide Reset button when no active customer is loaded in cloud mode */
  hideResetButton?: boolean;
  children: React.ReactNode;
}

export const DashboardLayout: React.FC<DashboardLayoutProps> = ({
  activeTab,
  onSelectTab,
  onCopySummary,
  onPrint,
  exportDisabled,
  onReset,
  headerAccountSlot,
  topBannerSlot,
  hideResetButton = false,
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
      <aside className="hidden lg:flex lg:w-[272px] lg:flex-col lg:fixed lg:inset-y-0 bg-white border-r border-slate-200/80 no-print">
        <div className="p-5 border-b border-slate-100">
          <div className="flex items-center gap-2.5">
            <div className="w-11 h-11 rounded-xl bg-white border border-slate-200/80 p-1 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/images/lyna/lyna-pharmtech-logo.png"
                alt="Lyna Pharmtech"
                data-testid="sidebar-lyna-logo"
                className="w-full h-full object-contain"
              />
            </div>
            <div>
              <h1 className="text-sm font-bold tracking-tight text-slate-900">
                LYNA NUTRITION
              </h1>
              <p className="text-[11px] text-slate-500">{APP_VERSION_TAG} · Lyna Pharmtech</p>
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
      <div className="flex-1 lg:pl-[272px] flex flex-col min-w-0 pb-20 lg:pb-8">
        {/* Top Header */}
        <header className="sticky top-0 z-20 bg-[#F3F6F5]/95 backdrop-blur border-b border-slate-200/70 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-3 no-print">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="lg:hidden w-9 h-9 rounded-lg bg-white border border-slate-200/80 p-0.5 flex items-center justify-center shrink-0 overflow-hidden">
              <img
                src="/images/lyna/lyna-pharmtech-logo.png"
                alt="Lyna Pharmtech"
                data-testid="mobile-lyna-logo"
                className="w-full h-full object-contain"
              />
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 truncate">
              {currentTitle}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            {headerAccountSlot}
            <button
              type="button"
              onClick={handleCopy}
              disabled={exportDisabled}
              className="lg:hidden inline-flex items-center gap-1 px-1.5 sm:px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700"
              title="Sao chép kết quả"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#176B57]" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={onPrint}
              disabled={exportDisabled}
              className="lg:hidden inline-flex items-center gap-1 px-1.5 sm:px-2 py-1.5 rounded-xl bg-white border border-slate-200 text-xs font-medium text-slate-700"
              title="In hoặc lưu PDF"
            >
              <Printer className="w-3.5 h-3.5" />
            </button>
            {!hideResetButton && (
              <button
                type="button"
                onClick={onReset}
                className="inline-flex items-center gap-1.5 px-1.5 sm:px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-medium text-slate-600"
                title="Đặt lại toàn bộ dữ liệu"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span className="hidden xl:inline">Reset dữ liệu</span>
              </button>
            )}
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 sm:p-6 max-w-7xl w-full mx-auto">
          {topBannerSlot}
          {children}
        </main>
      </div>

      {/* Mobile More Menu Drawer (remaining tabs outside the 4 primary bottom icons) */}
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
              Mục mở rộng
            </p>
            {MOBILE_MORE_TABS.map((item) => {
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

      {/* Mobile Bottom Navigation: 5 icons — Tổng quan, Nhật ký, Cá nhân, Lịch sử, Thêm */}
      <nav
        aria-label="Điều hướng di động"
        className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-0.5 py-1.5 grid grid-cols-5 items-center no-print"
      >
        {MOBILE_PRIMARY_TABS.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id && !mobileMoreOpen;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectTab(item.id);
                setMobileMoreOpen(false);
              }}
              className={`flex flex-col items-center justify-center px-0.5 py-1 rounded-xl text-[10.5px] leading-tight tracking-tight font-medium min-w-0 ${
                active ? 'text-[#176B57] font-semibold' : 'text-slate-500'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5 shrink-0" />
              <span className="truncate max-w-full">{item.shortLabel}</span>
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setMobileMoreOpen(!mobileMoreOpen)}
          aria-expanded={mobileMoreOpen}
          className={`flex flex-col items-center justify-center px-0.5 py-1 rounded-xl text-[10.5px] leading-tight tracking-tight font-medium min-w-0 ${
            mobileMoreOpen ||
            MOBILE_MORE_TABS.some((n) => n.id === activeTab)
              ? 'text-[#176B57] font-semibold'
              : 'text-slate-500'
          }`}
        >
          <MoreHorizontal className="w-4 h-4 mb-0.5 shrink-0" />
          <span className="truncate max-w-full">Thêm</span>
        </button>
      </nav>
    </div>
  );
};
