import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  KeyRound,
  LogOut,
  MailCheck,
  RefreshCw,
  ShieldAlert,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { LegalPolicyModal } from './LegalPolicyModal';

interface AccountSettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export const AccountSettingsModal: React.FC<AccountSettingsModalProps> = ({ open, onClose }) => {
  const {
    user,
    accountProfile,
    emailVerified,
    updateAccountProfile,
    changePassword,
    resendVerificationEmail,
    requestAccountDeletion,
    cancelAccountDeletionRequest,
    signOut,
  } = useAuth();

  const [tab, setTab] = useState<'profile' | 'security' | 'danger'>('profile');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [roleTitle, setRoleTitle] = useState('');

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');

  const [deleteReason, setDeleteReason] = useState('');
  const [deleteConfirmEmail, setDeleteConfirmEmail] = useState('');

  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [legalOpen, setLegalOpen] = useState(false);

  useEffect(() => {
    if (open && accountProfile) {
      setFullName(accountProfile.fullName);
      setPhone(accountProfile.phone ?? '');
      setRoleTitle(accountProfile.roleTitle ?? '');
      setNewPassword('');
      setConfirmPassword('');
      setDeleteConfirmEmail('');
      setDeleteReason(accountProfile.deletionRequestReason ?? '');
      setFeedback(null);
    }
  }, [open, accountProfile]);

  if (!open || !user) return null;

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);
    const res = await updateAccountProfile({
      fullName,
      phone: phone || null,
      roleTitle: roleTitle || null,
    });
    setBusy(false);
    setFeedback(
      res.ok
        ? { type: 'ok', text: 'Đã cập nhật thông tin tài khoản.' }
        : { type: 'err', text: res.error ?? 'Không thể cập nhật thông tin.' }
    );
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (newPassword.length < 8) {
      setFeedback({ type: 'err', text: 'Mật khẩu mới cần tối thiểu 8 ký tự.' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setFeedback({ type: 'err', text: 'Mật khẩu xác nhận không khớp.' });
      return;
    }
    setBusy(true);
    const res = await changePassword(newPassword);
    setBusy(false);
    if (res.ok) {
      setNewPassword('');
      setConfirmPassword('');
      setFeedback({ type: 'ok', text: 'Đã đổi mật khẩu thành công.' });
    } else {
      setFeedback({ type: 'err', text: res.error ?? 'Không thể đổi mật khẩu.' });
    }
  };

  const handleRequestDeletion = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    if (deleteConfirmEmail.trim().toLowerCase() !== (user.email ?? '').toLowerCase()) {
      setFeedback({ type: 'err', text: 'Vui lòng nhập chính xác email tài khoản để xác nhận.' });
      return;
    }
    setBusy(true);
    const res = await requestAccountDeletion(deleteReason);
    setBusy(false);
    setFeedback(
      res.ok
        ? {
            type: 'ok',
            text: 'Đã ghi nhận yêu cầu xóa tài khoản. Bạn có thể hủy yêu cầu bất cứ lúc nào trước khi hệ thống xử lý.',
          }
        : { type: 'err', text: res.error ?? 'Không thể gửi yêu cầu xóa tài khoản.' }
    );
  };

  const handleCancelDeletion = async () => {
    setFeedback(null);
    setBusy(true);
    const res = await cancelAccountDeletionRequest();
    setBusy(false);
    setFeedback(
      res.ok
        ? { type: 'ok', text: 'Đã hủy yêu cầu xóa tài khoản. Tài khoản hoạt động bình thường.' }
        : { type: 'err', text: res.error ?? 'Không thể hủy yêu cầu.' }
    );
  };

  const handleResendVerify = async () => {
    setFeedback(null);
    setBusy(true);
    const res = await resendVerificationEmail(user.email);
    setBusy(false);
    setFeedback(
      res.ok
        ? { type: 'ok', text: 'Đã gửi lại liên kết xác thực email.' }
        : { type: 'err', text: res.error ?? 'Không thể gửi email xác thực.' }
    );
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={onClose}
      >
        <div
          className="w-full max-w-xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-slate-900">Tài khoản &amp; Bảo mật</h3>
              <p className="text-xs text-slate-500">{user.email}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="px-6 pt-3 flex gap-2 border-b border-slate-100 overflow-x-auto">
            {[
              { id: 'profile', label: 'Thông tin tài khoản', icon: User },
              { id: 'security', label: 'Đổi mật khẩu', icon: KeyRound },
              { id: 'danger', label: 'Yêu cầu xóa tài khoản', icon: ShieldAlert },
            ].map((item) => {
              const Icon = item.icon;
              const active = tab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    setTab(item.id as 'profile' | 'security' | 'danger');
                    setFeedback(null);
                  }}
                  className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold border-b-2 whitespace-nowrap transition-colors ${
                    active
                      ? 'border-[#176B57] text-[#176B57]'
                      : 'border-transparent text-slate-500 hover:text-slate-700'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {item.label}
                </button>
              );
            })}
          </div>

          <div className="p-6 overflow-y-auto space-y-4">
            {feedback && (
              <div
                className={`p-3 rounded-xl text-xs flex items-start gap-2 border ${
                  feedback.type === 'ok'
                    ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                    : 'bg-rose-50 border-rose-200 text-rose-700'
                }`}
              >
                {feedback.type === 'ok' ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#176B57]" />
                ) : (
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                )}
                <span>{feedback.text}</span>
              </div>
            )}

            {tab === 'profile' && (
              <form onSubmit={handleSaveProfile} className="space-y-4">
                <div className="p-3.5 rounded-xl bg-[#F3F6F5] border border-slate-200/80 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs">
                    <MailCheck
                      className={`w-4 h-4 ${emailVerified ? 'text-[#176B57]' : 'text-amber-600'}`}
                    />
                    <span className="font-medium text-slate-700">
                      Trạng thái email:{' '}
                      <strong className={emailVerified ? 'text-[#176B57]' : 'text-amber-700'}>
                        {emailVerified ? 'Đã xác thực' : 'Chưa xác thực'}
                      </strong>
                    </span>
                  </div>
                  {!emailVerified && (
                    <button
                      type="button"
                      onClick={handleResendVerify}
                      disabled={busy}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-[#176B57] hover:bg-emerald-50"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Gửi lại email xác thực
                    </button>
                  )}
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Họ và tên <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Số điện thoại (tùy chọn)
                    </label>
                    <input
                      type="tel"
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      placeholder="09xx xxx xxx"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Vai trò / Chức danh (tùy chọn)
                    </label>
                    <input
                      type="text"
                      value={roleTitle}
                      onChange={(e) => setRoleTitle(e.target.value)}
                      placeholder="VD: Tư vấn viên dinh dưỡng / Cá nhân"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                    />
                  </div>
                </div>

                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200/80 text-xs text-slate-600 flex flex-wrap items-center justify-between gap-2">
                  <span>
                    Điều khoản &amp; Chính sách bảo mật:{' '}
                    <strong>{accountProfile?.termsVersion ?? 'v1.0-2026-12'}</strong>
                  </span>
                  <button
                    type="button"
                    onClick={() => setLegalOpen(true)}
                    className="font-semibold text-[#176B57] hover:underline"
                  >
                    Xem nội dung chính sách
                  </button>
                </div>

                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {busy ? 'Đang lưu...' : 'Lưu thông tin tài khoản'}
                  </button>
                </div>
              </form>
            )}

            {tab === 'security' && (
              <form onSubmit={handleChangePassword} className="space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Mật khẩu mới <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Tối thiểu 8 ký tự"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Xác nhận mật khẩu mới <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="password"
                    required
                    minLength={8}
                    autoComplete="new-password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Nhập lại mật khẩu mới"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={busy}
                    className="px-4 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-50"
                  >
                    {busy ? 'Đang cập nhật...' : 'Cập nhật mật khẩu'}
                  </button>
                </div>
              </form>
            )}

            {tab === 'danger' && (
              <div className="space-y-4">
                {accountProfile?.accountStatus === 'deletion_requested' ? (
                  <div className="p-4 rounded-xl bg-amber-50 border border-amber-200 space-y-3">
                    <div className="flex items-start gap-2.5">
                      <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0 mt-0.5" />
                      <div className="text-xs text-amber-900 space-y-1">
                        <p className="font-bold">Tài khoản đang ở trạng thái chờ xóa</p>
                        <p>
                          Yêu cầu được ghi nhận lúc{' '}
                          {accountProfile.deletionRequestedAt
                            ? new Date(accountProfile.deletionRequestedAt).toLocaleString('vi-VN')
                            : 'gần đây'}
                          . Vui lòng xuất sao lưu JSON nếu bạn muốn lưu trữ dữ liệu trước khi xóa.
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={handleCancelDeletion}
                      disabled={busy}
                      className="px-3.5 py-2 rounded-xl bg-white border border-amber-300 text-xs font-semibold text-amber-900 hover:bg-amber-100"
                    >
                      Hủy yêu cầu xóa tài khoản
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleRequestDeletion} className="space-y-3.5">
                    <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-800 space-y-1.5 leading-relaxed">
                      <p className="font-bold">Lưu ý trước khi gửi yêu cầu xóa tài khoản</p>
                      <p>
                        Khi yêu cầu xóa được xử lý, toàn bộ danh sách khách hàng, nhật ký ăn uống, thực đơn
                        và ghi chú gắn với tài khoản này sẽ bị xóa vĩnh viễn. Hãy sao lưu dữ liệu JSON trước
                        khi thực hiện.
                      </p>
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Lý do (không bắt buộc)
                      </label>
                      <textarea
                        rows={2}
                        value={deleteReason}
                        onChange={(e) => setDeleteReason(e.target.value)}
                        placeholder="Chia sẻ lý do để chúng tôi cải thiện dịch vụ..."
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-300"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Nhập lại email <strong>{user.email}</strong> để xác nhận
                      </label>
                      <input
                        type="email"
                        required
                        value={deleteConfirmEmail}
                        onChange={(e) => setDeleteConfirmEmail(e.target.value)}
                        placeholder={user.email ?? ''}
                        className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-rose-300"
                      />
                    </div>
                    <div className="flex justify-end">
                      <button
                        type="submit"
                        disabled={busy}
                        className="px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50"
                      >
                        {busy ? 'Đang gửi...' : 'Gửi yêu cầu xóa tài khoản'}
                      </button>
                    </div>
                  </form>
                )}
              </div>
            )}
          </div>

          <div className="px-6 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between">
            <button
              type="button"
              onClick={async () => {
                await signOut();
                onClose();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50"
            >
              <LogOut className="w-3.5 h-3.5" />
              Đăng xuất
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Đóng
            </button>
          </div>
        </div>
      </div>

      <LegalPolicyModal open={legalOpen} onClose={() => setLegalOpen(false)} />
    </>
  );
};
