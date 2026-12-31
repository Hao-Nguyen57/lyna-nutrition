import React, { useMemo, useState } from 'react';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  CloudUpload,
  Edit3,
  Lock,
  Phone,
  Search,
  ShieldCheck,
  StickyNote,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useCustomerWorkspace } from '../contexts/CustomerWorkspaceContext';
import { CustomerFormModal } from '../components/customers/CustomerFormModal';
import { CustomerNotesModal } from '../components/customers/CustomerNotesModal';
import { NUTRITION_GOALS } from '../data/goals';
import { DIETARY_PREFERENCE_OPTIONS } from '../lib/diary/dietaryFilter';
import { CustomerListItem, CustomerTrackingStatus } from '../types/customer';

interface CustomersPageProps {
  onOpenCustomerDashboard: () => void;
}

const STATUS_BADGES: Record<CustomerTrackingStatus, { label: string; cls: string }> = {
  active: { label: 'Đang theo dõi', cls: 'bg-emerald-50 text-[#176B57] border-emerald-200' },
  paused: { label: 'Tạm dừng', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  completed: { label: 'Hoàn thành', cls: 'bg-sky-50 text-sky-700 border-sky-200' },
  archived: { label: 'Đã lưu trữ', cls: 'bg-slate-100 text-slate-600 border-slate-200' },
};

export const CustomersPage: React.FC<CustomersPageProps> = ({ onOpenCustomerDashboard }) => {
  const { user, accountProfile, openAuthModal } = useAuth();
  const {
    customers,
    customersLoading,
    customersError,
    activeCustomerId,
    legacyLocalSummary,
    migrationBannerDismissed,
    openMigrationModal,
    dismissMigrationBanner,
    selectCustomer,
    createNewCustomer,
    editCustomer,
    archiveCustomerById,
    restoreCustomerById,
    deleteCustomerById,
    refreshCustomers,
  } = useCustomerWorkspace();

  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all_active');
  const [sortBy, setSortBy] = useState<'last_activity' | 'newest' | 'name_asc' | 'code_asc'>(
    'last_activity'
  );
  const [formOpen, setFormOpen] = useState(false);
  const [defaultSelfMode, setDefaultSelfMode] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerListItem | null>(null);
  const [notesCustomer, setNotesCustomer] = useState<CustomerListItem | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<CustomerListItem | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  const hasExistingSelfProfile = useMemo(
    () => customers.some((c) => c.isSelf && c.trackingStatus !== 'archived'),
    [customers]
  );

  const counts = useMemo(() => {
    const active = customers.filter((c) => c.trackingStatus === 'active').length;
    const pausedOrDone = customers.filter(
      (c) => c.trackingStatus === 'paused' || c.trackingStatus === 'completed'
    ).length;
    const archived = customers.filter((c) => c.trackingStatus === 'archived').length;
    return { total: customers.length, active, pausedOrDone, archived };
  }, [customers]);

  const filteredCustomers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return customers
      .filter((c) => {
        if (statusFilter === 'all_active' && c.trackingStatus === 'archived') return false;
        if (statusFilter === 'self' && (!c.isSelf || c.trackingStatus === 'archived')) return false;
        if (
          ['active', 'paused', 'completed', 'archived'].includes(statusFilter) &&
          c.trackingStatus !== statusFilter
        ) {
          return false;
        }
        if (!q) return true;
        return (
          c.fullName.toLowerCase().includes(q) ||
          c.customerCode.toLowerCase().includes(q) ||
          (c.phone ?? '').toLowerCase().includes(q) ||
          (c.notesSummary ?? '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        if (sortBy === 'name_asc') return a.fullName.localeCompare(b.fullName, 'vi');
        if (sortBy === 'code_asc') return a.customerCode.localeCompare(b.customerCode);
        if (sortBy === 'newest') return b.createdAt.localeCompare(a.createdAt);
        return b.lastActivityAt.localeCompare(a.lastActivityAt);
      });
  }, [customers, searchQuery, statusFilter, sortBy]);

  // Guest Mode Gate
  if (!user) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200/80 p-6 sm:p-8 text-center space-y-4">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center">
            <Users className="w-7 h-7" />
          </div>
          <div className="space-y-2">
            <h2 className="text-xl font-bold text-slate-900">
              Khách hàng của tôi &amp; Đồng bộ trực tuyến
            </h2>
            <p className="text-sm text-slate-600 max-w-xl mx-auto leading-relaxed">
              Đăng nhập tài khoản LYNA NUTRITION để tạo nhiều hồ sơ khách hàng độc lập, tạo hồ sơ
              dinh dưỡng cho chính mình, ghi chú tư vấn và đồng bộ nhật ký, thực đơn 7/14/30 ngày
              giữa nhiều thiết bị.
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-left pt-2">
            <div className="p-3.5 rounded-xl bg-[#F3F6F5] border border-slate-200/70 space-y-1">
              <p className="text-xs font-bold text-slate-900">Nhiều hồ sơ độc lập</p>
              <p className="text-xs text-slate-600">
                Mỗi khách hàng có BMI, TDEE, dị ứng, nhật ký, nước uống và thực đơn riêng biệt.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F3F6F5] border border-slate-200/70 space-y-1">
              <p className="text-xs font-bold text-slate-900">Bảo mật &amp; cô lập RLS</p>
              <p className="text-xs text-slate-600">
                Chỉ tài khoản sở hữu mới xem và thao tác được danh sách khách hàng của mình.
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-[#F3F6F5] border border-slate-200/70 space-y-1">
              <p className="text-xs font-bold text-slate-900">Giữ nguyên chế độ khách</p>
              <p className="text-xs text-slate-600">
                Chưa cần đăng nhập vẫn dùng được đầy đủ công cụ dinh dưỡng lưu cục bộ trên máy này.
              </p>
            </div>
          </div>

          <div className="pt-3 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => openAuthModal('login')}
              className="px-5 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-sm font-semibold"
            >
              Đăng nhập ngay
            </button>
            <button
              type="button"
              onClick={() => openAuthModal('register')}
              className="px-5 py-2.5 rounded-xl border border-[#176B57] text-[#176B57] hover:bg-[#176B57]/5 text-sm font-semibold"
            >
              Tạo tài khoản mới
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleOpenCustomer = async (customer: CustomerListItem) => {
    setActionError(null);
    await selectCustomer(customer.id);
    onOpenCustomerDashboard();
  };

  const handleArchiveToggle = async (customer: CustomerListItem) => {
    setActionError(null);
    const res =
      customer.trackingStatus === 'archived'
        ? await restoreCustomerById(customer.id)
        : await archiveCustomerById(customer.id);
    if (!res.ok && res.error) setActionError(res.error);
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    setActionError(null);
    const res = await deleteCustomerById(deleteTarget.id);
    setDeleteBusy(false);
    if (!res.ok && res.error) {
      setActionError(res.error);
      return;
    }
    setDeleteTarget(null);
  };

  return (
    <div className="space-y-5">
      {/* Legacy LocalStorage Migration Banner */}
      {legacyLocalSummary?.hasMeaningfulData && !migrationBannerDismissed && (
        <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <CloudUpload className="w-5 h-5 text-[#176B57] shrink-0 mt-0.5" />
            <div className="text-xs sm:text-sm text-emerald-950 space-y-0.5">
              <p className="font-bold">
                Phát hiện dữ liệu dinh dưỡng cũ trên thiết bị này ({legacyLocalSummary.profileName})
              </p>
              <p className="text-emerald-800 text-xs">
                Gồm {legacyLocalSummary.diaryDaysCount} ngày nhật ký,{' '}
                {legacyLocalSummary.hydrationEntriesCount} bản ghi nước,{' '}
                {legacyLocalSummary.weightLogsCount} mốc cân nặng
                {legacyLocalSummary.hasMealPlan
                  ? ` và thực đơn ${legacyLocalSummary.mealPlanDaysCount} ngày`
                  : ''}
                . Bạn có thể sao lưu JSON và chuyển an toàn lên tài khoản đám mây.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={openMigrationModal}
              className="px-3.5 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold"
            >
              Chuyển dữ liệu ngay
            </button>
            <button
              type="button"
              onClick={dismissMigrationBanner}
              className="px-2.5 py-2 rounded-xl text-xs font-medium text-emerald-800 hover:bg-emerald-100"
            >
              Để sau
            </button>
          </div>
        </div>
      )}

      {/* Header + Actions */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-slate-900">Khách hàng của tôi</h2>
            <p className="text-xs text-slate-500">
              Chọn một khách hàng để mở toàn bộ công cụ dinh dưỡng, nhật ký và thực đơn theo đúng hồ
              sơ của người đó.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {!hasExistingSelfProfile && (
              <button
                type="button"
                onClick={() => {
                  setEditingCustomer(null);
                  setDefaultSelfMode(true);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#176B57] text-[#176B57] hover:bg-[#176B57]/5 text-xs font-semibold"
              >
                <UserCheck className="w-4 h-4" />
                Tạo hồ sơ bản thân
              </button>
            )}
            <button
              type="button"
              onClick={openMigrationModal}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
            >
              <CloudUpload className="w-4 h-4 text-[#176B57]" />
              Chuyển từ thiết bị / JSON
            </button>
            <button
              type="button"
              onClick={() => {
                setEditingCustomer(null);
                setDefaultSelfMode(false);
                setFormOpen(true);
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold"
            >
              <UserPlus className="w-4 h-4" />
              Thêm khách hàng
            </button>
          </div>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <div className="p-3 rounded-xl bg-[#F3F6F5] border border-slate-200/70">
            <p className="text-[11px] font-medium text-slate-500">Tổng hồ sơ</p>
            <p className="text-xl font-bold text-slate-900 mt-0.5">{counts.total}</p>
          </div>
          <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-200/70">
            <p className="text-[11px] font-medium text-emerald-800">Đang theo dõi</p>
            <p className="text-xl font-bold text-[#176B57] mt-0.5">{counts.active}</p>
          </div>
          <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-200/70">
            <p className="text-[11px] font-medium text-amber-800">Tạm dừng / Hoàn thành</p>
            <p className="text-xl font-bold text-amber-800 mt-0.5">{counts.pausedOrDone}</p>
          </div>
          <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/70">
            <p className="text-[11px] font-medium text-slate-500">Đã lưu trữ</p>
            <p className="text-xl font-bold text-slate-700 mt-0.5">{counts.archived}</p>
          </div>
        </div>

        {/* Search, Filter, Sort */}
        <div className="flex flex-col sm:flex-row gap-2.5">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Tìm theo tên, mã KH (KH-0001), số điện thoại hoặc ghi chú..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
            />
          </div>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            <option value="all_active">Tất cả hồ sơ hoạt động</option>
            <option value="active">Đang theo dõi</option>
            <option value="paused">Tạm dừng</option>
            <option value="completed">Đã hoàn thành</option>
            <option value="self">Hồ sơ bản thân</option>
            <option value="archived">Đã lưu trữ ({counts.archived})</option>
          </select>
          <select
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'last_activity' | 'newest' | 'name_asc' | 'code_asc')
            }
            className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-medium text-slate-700"
          >
            <option value="last_activity">Hoạt động gần nhất</option>
            <option value="newest">Mới tạo nhất</option>
            <option value="name_asc">Tên A → Z</option>
            <option value="code_asc">Mã khách hàng</option>
          </select>
        </div>
      </div>

      {(customersError || actionError) && (
        <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-center justify-between gap-2">
          <span>{actionError ?? customersError}</span>
          <button
            type="button"
            onClick={() => void refreshCustomers()}
            className="px-2.5 py-1 rounded-lg bg-white border border-rose-200 font-semibold"
          >
            Thử lại
          </button>
        </div>
      )}

      {/* Customer List */}
      {customersLoading ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center text-sm text-slate-500">
          Đang tải danh sách khách hàng...
        </div>
      ) : filteredCustomers.length === 0 ? (
        <div className="bg-white rounded-2xl border border-slate-200/80 p-10 text-center space-y-3">
          <Users className="w-10 h-10 text-slate-300 mx-auto" />
          <div className="space-y-1">
            <p className="text-sm font-bold text-slate-800">
              {customers.length === 0
                ? 'Bạn chưa có hồ sơ khách hàng nào'
                : 'Không tìm thấy khách hàng phù hợp với bộ lọc'}
            </p>
            <p className="text-xs text-slate-500">
              {customers.length === 0
                ? 'Hãy tạo hồ sơ cho chính bạn, thêm khách hàng đầu tiên hoặc chuyển dữ liệu cũ từ thiết bị.'
                : 'Thử đổi từ khóa tìm kiếm hoặc chọn mục "Đã lưu trữ".'}
            </p>
          </div>
          {customers.length === 0 && (
            <div className="flex flex-wrap justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => {
                  setEditingCustomer(null);
                  setDefaultSelfMode(true);
                  setFormOpen(true);
                }}
                className="px-4 py-2 rounded-xl border border-[#176B57] text-[#176B57] text-xs font-semibold hover:bg-[#176B57]/5"
              >
                + Tạo hồ sơ cho chính mình
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCustomer(null);
                  setDefaultSelfMode(false);
                  setFormOpen(true);
                }}
                className="px-4 py-2 rounded-xl bg-[#176B57] text-white text-xs font-semibold hover:bg-[#135948]"
              >
                + Tạo khách hàng mới
              </button>
            </div>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filteredCustomers.map((c) => {
            const isSelected = c.id === activeCustomerId;
            const statusMeta = STATUS_BADGES[c.trackingStatus];
            const goalLabel = NUTRITION_GOALS.find((g) => g.id === c.goal)?.label ?? 'Duy trì';
            return (
              <div
                key={c.id}
                className={`bg-white rounded-2xl border p-4 sm:p-5 flex flex-col justify-between gap-4 transition-all ${
                  isSelected
                    ? 'border-[#176B57] ring-2 ring-[#176B57]/15 shadow-sm'
                    : 'border-slate-200/80 hover:border-slate-300'
                }`}
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded-md bg-slate-100 text-[11px] font-mono font-bold text-slate-700">
                          {c.customerCode}
                        </span>
                        {c.isSelf && (
                          <span className="px-2 py-0.5 rounded-full bg-[#176B57]/10 text-[#176B57] text-[11px] font-semibold">
                            Bản thân
                          </span>
                        )}
                        {isSelected && (
                          <span className="px-2 py-0.5 rounded-full bg-[#176B57] text-white text-[11px] font-semibold">
                            Đang thao tác
                          </span>
                        )}
                      </div>
                      <h3 className="text-base font-bold text-slate-900 mt-1.5 truncate">
                        {c.fullName}
                      </h3>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full border text-[11px] font-semibold shrink-0 ${statusMeta.cls}`}
                    >
                      {statusMeta.label}
                    </span>
                  </div>

                  {/* Quick Nutrition Metrics */}
                  <div className="grid grid-cols-3 gap-2 text-xs">
                    <div className="p-2 rounded-xl bg-[#F3F6F5]">
                      <p className="text-[10px] text-slate-500">Tuổi / Giới</p>
                      <p className="font-semibold text-slate-800">
                        {c.age ?? '—'} tuổi · {c.biologicalSex === 'female' ? 'Nữ' : 'Nam'}
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-[#F3F6F5]">
                      <p className="text-[10px] text-slate-500">Cao / Nặng</p>
                      <p className="font-semibold text-slate-800">
                        {c.heightCm ?? '—'} cm · {c.weightKg ?? '—'} kg
                      </p>
                    </div>
                    <div className="p-2 rounded-xl bg-[#F3F6F5]">
                      <p className="text-[10px] text-slate-500">Mục tiêu</p>
                      <p className="font-semibold text-slate-800 truncate">{goalLabel}</p>
                    </div>
                  </div>

                  {/* Allergies / Diet badges */}
                  {c.dietaryPreferences.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {c.dietaryPreferences.map((prefId) => {
                        const label =
                          DIETARY_PREFERENCE_OPTIONS.find((o) => o.id === prefId)?.label ?? prefId;
                        return (
                          <span
                            key={prefId}
                            className="px-2 py-0.5 rounded-full bg-amber-50 border border-amber-200/80 text-[11px] font-medium text-amber-900"
                          >
                            {label}
                          </span>
                        );
                      })}
                    </div>
                  )}

                  {/* Meta line: phone, consent, createdAt, notes */}
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-500">
                    {c.phone && (
                      <span className="inline-flex items-center gap-1">
                        <Phone className="w-3 h-3" />
                        {c.phone}
                      </span>
                    )}
                    <span className="inline-flex items-center gap-1">
                      {c.consentConfirmed ? (
                        <>
                          <ShieldCheck className="w-3.5 h-3.5 text-[#176B57]" />
                          <span className="text-[#176B57] font-medium">Đã xác nhận đồng ý DL</span>
                        </>
                      ) : (
                        <>
                          <Lock className="w-3 h-3 text-amber-600" />
                          <span className="text-amber-700">Chưa xác nhận đồng ý DL</span>
                        </>
                      )}
                    </span>
                    <span>Tạo: {new Date(c.createdAt).toLocaleDateString('vi-VN')}</span>
                  </div>

                  {c.notesSummary && (
                    <p className="text-xs text-slate-600 bg-slate-50 rounded-xl px-3 py-2 line-clamp-2">
                      {c.notesSummary}
                    </p>
                  )}
                </div>

                {/* Action Footer */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center justify-between gap-2">
                  {c.trackingStatus !== 'archived' ? (
                    <button
                      type="button"
                      onClick={() => void handleOpenCustomer(c)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold"
                    >
                      <span>{isSelected ? 'Tiếp tục hồ sơ này' : 'Mở hồ sơ dinh dưỡng'}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => void handleArchiveToggle(c)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-50 text-[#176B57] hover:bg-emerald-100 text-xs font-semibold"
                    >
                      <ArchiveRestore className="w-3.5 h-3.5" />
                      Khôi phục hồ sơ
                    </button>
                  )}

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setNotesCustomer(c)}
                      className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      title="Ghi chú theo dõi"
                    >
                      <StickyNote className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCustomer(c);
                        setDefaultSelfMode(false);
                        setFormOpen(true);
                      }}
                      className="p-2 rounded-xl text-slate-500 hover:bg-slate-100 hover:text-slate-800"
                      title="Chỉnh sửa hồ sơ"
                    >
                      <Edit3 className="w-4 h-4" />
                    </button>
                    {c.trackingStatus !== 'archived' && (
                      <button
                        type="button"
                        onClick={() => void handleArchiveToggle(c)}
                        className="p-2 rounded-xl text-slate-500 hover:bg-amber-50 hover:text-amber-700"
                        title="Lưu trữ hồ sơ"
                      >
                        <Archive className="w-4 h-4" />
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(c)}
                      className="p-2 rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-600"
                      title="Xóa vĩnh viễn"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <CustomerFormModal
        open={formOpen}
        editingCustomer={editingCustomer}
        defaultIsSelf={defaultSelfMode}
        defaultFullName={accountProfile?.fullName ?? ''}
        hasExistingSelfProfile={hasExistingSelfProfile}
        onClose={() => {
          setFormOpen(false);
          setEditingCustomer(null);
        }}
        onSubmit={async (input) => {
          if (editingCustomer) {
            return editCustomer(editingCustomer.id, input);
          }
          const res = await createNewCustomer(input, undefined, true);
          return { ok: res.ok, error: res.error };
        }}
      />

      {/* Customer Notes Modal */}
      <CustomerNotesModal customer={notesCustomer} onClose={() => setNotesCustomer(null)} />

      {/* Permanent Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => !deleteBusy && setDeleteTarget(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-6 space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <h3 className="text-base font-bold text-slate-900">Xác nhận xóa vĩnh viễn hồ sơ</h3>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Bạn sắp xóa vĩnh viễn khách hàng{' '}
              <strong>
                {deleteTarget.fullName} ({deleteTarget.customerCode})
              </strong>{' '}
              cùng toàn bộ nhật ký ăn uống, nước uống, cân nặng, thực đơn và ghi chú của hồ sơ này.
              Thao tác này <strong>không thể hoàn tác</strong>.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => setDeleteTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
              >
                Hủy
              </button>
              <button
                type="button"
                disabled={deleteBusy}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {deleteBusy ? 'Đang xóa...' : 'Xóa vĩnh viễn'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
