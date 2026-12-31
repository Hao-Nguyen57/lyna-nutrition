import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  ChevronDown,
  Cloud,
  CloudOff,
  CloudUpload,
  Loader2,
  LogIn,
  LogOut,
  MailWarning,
  RefreshCw,
  Settings,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCustomerWorkspace } from '../../contexts/CustomerWorkspaceContext';
import { NUTRITION_GOALS } from '../../data/goals';

interface AccountHeaderControlsProps {
  onOpenCustomersPage: () => void;
  onOpenAccountSettings: () => void;
}

export const AccountHeaderControls: React.FC<AccountHeaderControlsProps> = ({
  onOpenCustomersPage,
  onOpenAccountSettings,
}) => {
  const { user, accountProfile, authLoading, emailVerified, openAuthModal, signOut } = useAuth();
  const {
    customers,
    activeCustomer,
    syncState,
    selectCustomer,
    flushPendingSync,
    retryPendingSync,
    openMigrationModal,
  } = useCustomerWorkspace();

  const [switcherOpen, setSwitcherOpen] = useState(false);
  const [accountMenuOpen, setAccountMenuOpen] = useState(false);
  const switcherRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (switcherRef.current && !switcherRef.current.contains(e.target as Node)) {
        setSwitcherOpen(false);
      }
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setAccountMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  if (authLoading) {
    return (
      <span className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-white border border-slate-200 text-xs text-slate-500">
        <Loader2 className="w-3.5 h-3.5 animate-spin" />
        <span className="hidden sm:inline">Đang kiểm tra phiên...</span>
      </span>
    );
  }

  // Guest Mode Header Buttons
  if (!user) {
    return (
      <div className="flex items-center gap-1.5 sm:gap-2">
        <span className="hidden xl:inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-slate-200/70 text-[11px] font-medium text-slate-600">
          Chế độ khách · Lưu trên máy
        </span>
        <button
          type="button"
          onClick={() => openAuthModal('login')}
          data-testid="header-login-btn"
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
        >
          <LogIn className="w-3.5 h-3.5 text-[#176B57]" />
          <span>Đăng nhập</span>
        </button>
        <button
          type="button"
          onClick={() => openAuthModal('register')}
          data-testid="header-register-btn"
          aria-label="Đăng ký"
          className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold"
        >
          <UserPlus className="w-3.5 h-3.5" />
          <span>Đăng ký</span>
        </button>
      </div>
    );
  }

  const activePool = customers.filter((c) => c.trackingStatus !== 'archived');
  const displayName = accountProfile?.fullName || user.email?.split('@')[0] || 'Tài khoản';
  const initials = displayName
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w[0]?.toUpperCase() ?? '')
    .join('');

  const handleSignOut = async () => {
    setAccountMenuOpen(false);
    await flushPendingSync();
    await signOut();
  };

  return (
    <div className="flex items-center gap-1.5 sm:gap-2">
      {/* Sync Status Pill */}
      {activeCustomer && (
        <button
          type="button"
          onClick={() => {
            if (syncState.status === 'session_expired') {
              openAuthModal('login');
            } else if (syncState.status === 'offline' || syncState.status === 'error') {
              void retryPendingSync();
            }
          }}
          title={syncState.errorMessage ?? 'Trạng thái đồng bộ đám mây'}
          data-testid="cloud-sync-pill"
          className={`hidden md:inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-[11px] font-semibold transition-colors ${
            syncState.status === 'saving' || syncState.status === 'loading'
              ? 'bg-emerald-50 border-emerald-200 text-[#176B57]'
              : syncState.status === 'saved'
                ? 'bg-white border-emerald-200/80 text-[#176B57]'
                : syncState.status === 'offline'
                  ? 'bg-amber-50 border-amber-300 text-amber-800 hover:bg-amber-100'
                  : syncState.status === 'session_expired' || syncState.status === 'error'
                    ? 'bg-rose-50 border-rose-200 text-rose-700 hover:bg-rose-100'
                    : 'bg-white border-slate-200 text-slate-500'
          }`}
        >
          {syncState.status === 'saving' || syncState.status === 'loading' ? (
            <>
              <Loader2 className="w-3 h-3 animate-spin" />
              <span>{syncState.status === 'loading' ? 'Đang tải...' : 'Đang lưu...'}</span>
            </>
          ) : syncState.status === 'saved' ? (
            <>
              <Cloud className="w-3 h-3" />
              <span>Đã lưu</span>
            </>
          ) : syncState.status === 'offline' ? (
            <>
              <CloudOff className="w-3 h-3" />
              <span>Mất mạng · Thử lại</span>
            </>
          ) : syncState.status === 'session_expired' ? (
            <>
              <AlertCircle className="w-3 h-3" />
              <span>Hết phiên · Đăng nhập lại</span>
            </>
          ) : syncState.status === 'error' ? (
            <>
              <RefreshCw className="w-3 h-3" />
              <span>Lỗi lưu · Thử lại</span>
            </>
          ) : (
            <>
              <Cloud className="w-3 h-3" />
              <span>Trực tuyến</span>
            </>
          )}
        </button>
      )}

      {/* Active Customer Switcher */}
      <div className="relative" ref={switcherRef}>
        <button
          type="button"
          onClick={() => setSwitcherOpen((prev) => !prev)}
          data-testid="active-customer-switcher"
          className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-xl bg-white border border-[#176B57]/30 hover:border-[#176B57] text-xs font-semibold text-slate-800 max-w-[165px] sm:max-w-[230px]"
          title="Chuyển đổi khách hàng đang quản lý"
        >
          <Users className="w-3.5 h-3.5 text-[#176B57] shrink-0" />
          <span className="truncate">
            {activeCustomer
              ? `${activeCustomer.customerCode} · ${activeCustomer.fullName}`
              : 'Chọn khách hàng'}
          </span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400 shrink-0" />
        </button>

        {switcherOpen && (
          <div className="absolute right-0 mt-1.5 w-72 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 z-40">
            <div className="px-3.5 py-1.5 border-b border-slate-100">
              <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                Chọn hồ sơ khách hàng
              </p>
            </div>
            <div className="max-h-64 overflow-y-auto py-1">
              {activePool.length === 0 ? (
                <p className="px-3.5 py-3 text-xs text-slate-500">
                  Chưa có khách hàng hoạt động nào.
                </p>
              ) : (
                activePool.map((c) => {
                  const selected = c.id === activeCustomer?.id;
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        setSwitcherOpen(false);
                        void selectCustomer(c.id);
                      }}
                      className={`w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 text-xs hover:bg-[#F3F6F5] ${
                        selected ? 'bg-[#176B57]/5 font-semibold text-[#176B57]' : 'text-slate-700'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="truncate">
                          <span className="font-mono text-[11px] text-slate-500 mr-1.5">
                            {c.customerCode}
                          </span>
                          {c.fullName}
                        </p>
                        <p className="text-[11px] text-slate-400 truncate">
                          {c.isSelf ? 'Hồ sơ bản thân · ' : ''}
                          {c.age ?? '—'} tuổi · {c.weightKg ?? '—'} kg
                        </p>
                      </div>
                      {selected && <Check className="w-4 h-4 text-[#176B57] shrink-0" />}
                    </button>
                  );
                })
              )}
            </div>
            <div className="pt-1.5 mt-1 border-t border-slate-100 px-2">
              <button
                type="button"
                onClick={() => {
                  setSwitcherOpen(false);
                  onOpenCustomersPage();
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-[#176B57] hover:bg-[#176B57]/5 flex items-center gap-2"
              >
                <Users className="w-3.5 h-3.5" />
                Quản lý danh sách khách hàng
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Account Menu */}
      <div className="relative" ref={menuRef}>
        <button
          type="button"
          onClick={() => setAccountMenuOpen((prev) => !prev)}
          data-testid="account-menu-btn"
          className="inline-flex items-center gap-1.5 pl-1.5 pr-2 py-1 rounded-xl bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
          title={displayName}
        >
          <span className="w-6 h-6 rounded-lg bg-[#176B57] text-white text-[11px] font-bold flex items-center justify-center">
            {initials || 'LN'}
          </span>
          <span className="hidden xl:inline max-w-[110px] truncate">{displayName}</span>
          <ChevronDown className="w-3.5 h-3.5 text-slate-400" />
        </button>

        {accountMenuOpen && (
          <div className="absolute right-0 mt-1.5 w-64 bg-white rounded-2xl border border-slate-200 shadow-xl py-2 z-40">
            <div className="px-3.5 py-2 border-b border-slate-100">
              <p className="text-xs font-bold text-slate-900 truncate">{displayName}</p>
              <p className="text-[11px] text-slate-500 truncate">{user.email}</p>
              {!emailVerified && (
                <span className="inline-flex items-center gap-1 mt-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 text-[10px] font-semibold">
                  <MailWarning className="w-3 h-3" />
                  Email chưa xác thực
                </span>
              )}
            </div>
            <div className="p-1.5 space-y-0.5">
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  onOpenCustomersPage();
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 hover:bg-[#F3F6F5] flex items-center gap-2"
              >
                <Users className="w-3.5 h-3.5 text-[#176B57]" />
                Khách hàng của tôi
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  onOpenAccountSettings();
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 hover:bg-[#F3F6F5] flex items-center gap-2"
              >
                <Settings className="w-3.5 h-3.5 text-slate-500" />
                Tài khoản &amp; Bảo mật
              </button>
              <button
                type="button"
                onClick={() => {
                  setAccountMenuOpen(false);
                  openMigrationModal();
                }}
                className="w-full px-3 py-2 rounded-xl text-left text-xs font-medium text-slate-700 hover:bg-[#F3F6F5] flex items-center gap-2"
              >
                <CloudUpload className="w-3.5 h-3.5 text-[#176B57]" />
                Chuyển dữ liệu thiết bị / JSON
              </button>
              <div className="my-1 border-t border-slate-100" />
              <button
                type="button"
                onClick={() => void handleSignOut()}
                data-testid="account-signout-btn"
                className="w-full px-3 py-2 rounded-xl text-left text-xs font-semibold text-rose-600 hover:bg-rose-50 flex items-center gap-2"
              >
                <LogOut className="w-3.5 h-3.5" />
                Đăng xuất
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

interface ActiveCustomerContextBannerProps {
  onOpenCustomersPage: () => void;
}

export const ActiveCustomerContextBanner: React.FC<ActiveCustomerContextBannerProps> = ({
  onOpenCustomersPage,
}) => {
  const { user, emailVerified, sessionExpired, openAuthModal, resendVerificationEmail } = useAuth();
  const { activeCustomer, syncState, retryPendingSync } = useCustomerWorkspace();
  const [resendState, setResendState] = useState<string | null>(null);

  if (!user) return null;

  const goalLabel = activeCustomer?.goal
    ? (NUTRITION_GOALS.find((g) => g.id === activeCustomer.goal)?.label ?? activeCustomer.goal)
    : null;

  return (
    <div className="space-y-2 mb-4 no-print">
      {sessionExpired && (
        <div className="px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>
              <strong>Phiên đăng nhập đã hết hạn.</strong> Đăng nhập lại để tiếp tục lưu dữ liệu lên
              đám mây mà không mất thay đổi.
            </span>
          </div>
          <button
            type="button"
            onClick={() => openAuthModal('login')}
            className="px-3 py-1 rounded-lg bg-rose-600 text-white font-semibold hover:bg-rose-700"
          >
            Đăng nhập lại
          </button>
        </div>
      )}

      {!emailVerified && (
        <div className="px-4 py-2 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-900 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <MailWarning className="w-4 h-4 shrink-0 text-amber-600" />
            <span>
              Email <strong>{user.email}</strong> chưa được xác thực.{' '}
              {resendState && <span className="font-semibold text-[#176B57]">{resendState}</span>}
            </span>
          </div>
          <button
            type="button"
            onClick={async () => {
              const res = await resendVerificationEmail(user.email);
              setResendState(res.ok ? 'Đã gửi lại liên kết xác thực!' : res.error ?? 'Gửi thất bại');
            }}
            className="px-2.5 py-1 rounded-lg bg-white border border-amber-300 font-semibold text-amber-900 hover:bg-amber-100"
          >
            Gửi lại email xác thực
          </button>
        </div>
      )}

      {activeCustomer && (
        <div
          data-testid="active-customer-banner"
          className="px-4 py-2.5 rounded-2xl bg-white border border-[#176B57]/25 shadow-xs flex flex-wrap items-center justify-between gap-2"
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <span className="w-2.5 h-2.5 rounded-full bg-[#176B57] shrink-0" />
            <span className="text-xs text-slate-500">Đang quản lý hồ sơ:</span>
            <span className="text-xs sm:text-sm font-bold text-slate-900 truncate">
              {activeCustomer.fullName}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-slate-100 font-mono text-[11px] font-semibold text-slate-700">
              {activeCustomer.customerCode}
            </span>
            {activeCustomer.isSelf && (
              <span className="px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57] text-[11px] font-semibold">
                Bản thân
              </span>
            )}
            {goalLabel && (
              <span className="hidden sm:inline text-xs text-slate-500">· {goalLabel}</span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {(syncState.status === 'offline' || syncState.status === 'error') && (
              <button
                type="button"
                onClick={() => void retryPendingSync()}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-[11px] font-semibold text-amber-900"
              >
                <RefreshCw className="w-3 h-3" />
                Thử lưu lại
              </button>
            )}
            {syncState.status === 'saving' && (
              <span className="md:hidden inline-flex items-center gap-1 text-[11px] font-medium text-[#176B57]">
                <Loader2 className="w-3 h-3 animate-spin" />
                Đang lưu...
              </span>
            )}
            {syncState.status === 'saved' && (
              <span className="md:hidden inline-flex items-center gap-1 text-[11px] font-medium text-[#176B57]">
                <Cloud className="w-3 h-3" />
                Đã lưu
              </span>
            )}
            <button
              type="button"
              onClick={onOpenCustomersPage}
              className="px-3 py-1 rounded-xl bg-[#F3F6F5] hover:bg-slate-200/80 text-xs font-semibold text-slate-700"
            >
              Đổi khách hàng
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
