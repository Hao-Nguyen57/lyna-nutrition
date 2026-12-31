import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  RefreshCw,
  ShieldCheck,
  User,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { AuthModalMode } from '../../types/account';
import { LegalPolicyModal } from './LegalPolicyModal';

export const AuthModal: React.FC = () => {
  const {
    isConfigured,
    authModalOpen,
    authModalMode,
    pendingVerificationEmail,
    openAuthModal,
    closeAuthModal,
    signIn,
    signUp,
    requestPasswordReset,
    completePasswordRecovery,
    resendVerificationEmail,
  } = useAuth();

  const [mode, setMode] = useState<AuthModalMode>(authModalMode);
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [acceptedTerms, setAcceptedTerms] = useState(false);
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [legalOpen, setLegalOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<'terms' | 'privacy'>('terms');

  useEffect(() => {
    if (authModalOpen) {
      setMode(authModalMode);
      setErrorMsg(null);
      setSuccessMsg(null);
      setPassword('');
      setConfirmPassword('');
    }
  }, [authModalOpen, authModalMode]);

  if (!authModalOpen) return null;

  const switchMode = (nextMode: AuthModalMode) => {
    setMode(nextMode);
    setErrorMsg(null);
    setSuccessMsg(null);
    openAuthModal(nextMode);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!isConfigured) {
      setErrorMsg(
        'Ứng dụng chưa được cấu hình biến môi trường VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY.'
      );
      return;
    }

    if (mode === 'login') {
      setSubmitting(true);
      const res = await signIn(email, password);
      setSubmitting(false);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Đăng nhập thất bại.');
        return;
      }
      closeAuthModal();
      return;
    }

    if (mode === 'register') {
      if (password !== confirmPassword) {
        setErrorMsg('Mật khẩu xác nhận không khớp.');
        return;
      }
      if (!acceptedTerms || !acceptedPrivacy) {
        setErrorMsg('Vui lòng tick đồng ý Điều khoản sử dụng và Chính sách bảo mật.');
        return;
      }
      setSubmitting(true);
      const res = await signUp({
        fullName,
        email,
        password,
        acceptedTerms,
        acceptedPrivacy,
      });
      setSubmitting(false);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Đăng ký thất bại.');
        return;
      }
      if (res.needsEmailVerification) {
        setMode('verify_email');
        setSuccessMsg(
          'Đăng ký thành công! Vui lòng mở email để xác thực tài khoản trước khi đăng nhập.'
        );
      } else {
        closeAuthModal();
      }
      return;
    }

    if (mode === 'forgot_password') {
      setSubmitting(true);
      const res = await requestPasswordReset(email);
      setSubmitting(false);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Không thể gửi email đặt lại mật khẩu.');
        return;
      }
      setSuccessMsg(
        'Đã gửi liên kết đặt lại mật khẩu tới email của bạn (nếu email đã tồn tại trên hệ thống). Vui lòng kiểm tra cả mục Spam.'
      );
      return;
    }

    if (mode === 'reset_password') {
      if (password.length < 8) {
        setErrorMsg('Mật khẩu mới cần có ít nhất 8 ký tự.');
        return;
      }
      if (password !== confirmPassword) {
        setErrorMsg('Mật khẩu xác nhận không khớp.');
        return;
      }
      setSubmitting(true);
      const res = await completePasswordRecovery(password);
      setSubmitting(false);
      if (!res.ok) {
        setErrorMsg(res.error ?? 'Không thể đặt lại mật khẩu.');
        return;
      }
      setSuccessMsg('Đã cập nhật mật khẩu mới thành công!');
      setTimeout(() => {
        closeAuthModal();
      }, 1000);
    }
  };

  const handleResendVerification = async () => {
    setErrorMsg(null);
    setSuccessMsg(null);
    setSubmitting(true);
    const res = await resendVerificationEmail(email || pendingVerificationEmail || undefined);
    setSubmitting(false);
    if (!res.ok) {
      setErrorMsg(res.error ?? 'Không thể gửi lại email xác thực.');
    } else {
      setSuccessMsg('Đã gửi lại liên kết xác thực email. Vui lòng kiểm tra hộp thư.');
    }
  };

  const titles: Record<AuthModalMode, { title: string; subtitle: string }> = {
    login: {
      title: 'Đăng nhập LYNA NUTRITION',
      subtitle: 'Quản lý danh sách khách hàng và đồng bộ dữ liệu dinh dưỡng giữa nhiều thiết bị.',
    },
    register: {
      title: 'Tạo tài khoản mới',
      subtitle: 'Tạo tài khoản để quản lý nhiều hồ sơ khách hàng và lưu trữ an toàn trên đám mây.',
    },
    forgot_password: {
      title: 'Quên mật khẩu',
      subtitle: 'Nhập email đã đăng ký để nhận liên kết đặt lại mật khẩu.',
    },
    reset_password: {
      title: 'Đặt lại mật khẩu mới',
      subtitle: 'Nhập mật khẩu mới cho tài khoản LYNA NUTRITION của bạn.',
    },
    verify_email: {
      title: 'Xác thực địa chỉ email',
      subtitle: 'Hoàn tất xác thực email để bắt đầu quản lý hồ sơ khách hàng trực tuyến.',
    },
  };

  return (
    <>
      <div
        className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
        onClick={closeAuthModal}
      >
        <div
          className="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl overflow-hidden"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="px-6 py-4 bg-gradient-to-r from-[#176B57] to-[#135948] text-white flex items-start justify-between gap-3">
            <div>
              <h3 className="text-base font-bold">{titles[mode].title}</h3>
              <p className="text-xs text-emerald-100 mt-0.5 leading-relaxed">
                {titles[mode].subtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={closeAuthModal}
              className="p-1 rounded-lg text-emerald-100 hover:bg-white/15 hover:text-white"
              aria-label="Đóng"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-6 space-y-4">
            {errorMsg && (
              <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                <div className="space-y-1.5">
                  <p>{errorMsg}</p>
                  {pendingVerificationEmail && mode === 'login' && (
                    <button
                      type="button"
                      onClick={handleResendVerification}
                      disabled={submitting}
                      className="inline-flex items-center gap-1 font-semibold text-rose-800 underline"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Gửi lại email xác thực
                    </button>
                  )}
                </div>
              </div>
            )}

            {successMsg && (
              <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-xs text-emerald-800 flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-[#176B57]" />
                <p>{successMsg}</p>
              </div>
            )}

            {mode === 'verify_email' ? (
              <div className="space-y-4 text-sm text-slate-600">
                <div className="p-4 rounded-xl bg-[#F3F6F5] border border-slate-200/80 space-y-2">
                  <p className="font-semibold text-slate-800">
                    Email đang chờ xác thực: {pendingVerificationEmail || email}
                  </p>
                  <p className="text-xs leading-relaxed">
                    Mở hộp thư đến (hoặc thư mục Spam/Quảng cáo) và bấm vào liên kết xác thực từ
                    LYNA NUTRITION. Sau đó quay lại đăng nhập để sử dụng đầy đủ chức năng.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <button
                    type="button"
                    onClick={handleResendVerification}
                    disabled={submitting}
                    className="flex-1 inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    Gửi lại email xác thực
                  </button>
                  <button
                    type="button"
                    onClick={() => switchMode('login')}
                    className="flex-1 px-4 py-2.5 rounded-xl bg-[#176B57] text-white text-xs font-semibold hover:bg-[#135948]"
                  >
                    Đi tới Đăng nhập
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3.5">
                {mode === 'register' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Họ và tên <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Ví dụ: Nguyễn Minh Anh"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                      />
                    </div>
                  </div>
                )}

                {mode !== 'reset_password' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Email <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="email"
                        required
                        autoComplete="email"
                        value={email}
                        onChange={(e) => setEmail(e.target.value)}
                        placeholder="email@domain.com"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                      />
                    </div>
                  </div>
                )}

                {mode !== 'forgot_password' && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      {mode === 'reset_password' ? 'Mật khẩu mới' : 'Mật khẩu'}{' '}
                      <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={mode === 'login' ? 1 : 8}
                        autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder={
                          mode === 'login' ? 'Nhập mật khẩu' : 'Tối thiểu 8 ký tự'
                        }
                        className="w-full pl-9 pr-10 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                      />
                      <button
                        type="button"
                        onClick={() => setShowPassword((prev) => !prev)}
                        className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                        aria-label={showPassword ? 'Ẩn mật khẩu' : 'Hiện mật khẩu'}
                      >
                        {showPassword ? (
                          <EyeOff className="w-4 h-4" />
                        ) : (
                          <Eye className="w-4 h-4" />
                        )}
                      </button>
                    </div>
                  </div>
                )}

                {(mode === 'register' || mode === 'reset_password') && (
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Xác nhận mật khẩu <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <KeyRound className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        minLength={8}
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Nhập lại mật khẩu"
                        className="w-full pl-9 pr-3 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                      />
                    </div>
                  </div>
                )}

                {mode === 'register' && (
                  <div className="p-3 rounded-xl bg-[#F3F6F5] border border-slate-200/80 space-y-2">
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptedTerms}
                        onChange={(e) => setAcceptedTerms(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-[#176B57] focus:ring-[#176B57]"
                      />
                      <span>
                        Tôi đồng ý với{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setLegalTab('terms');
                            setLegalOpen(true);
                          }}
                          className="font-semibold text-[#176B57] underline"
                        >
                          Điều khoản sử dụng
                        </button>{' '}
                        của LYNA NUTRITION.
                      </span>
                    </label>
                    <label className="flex items-start gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={acceptedPrivacy}
                        onChange={(e) => setAcceptedPrivacy(e.target.checked)}
                        className="mt-0.5 rounded border-slate-300 text-[#176B57] focus:ring-[#176B57]"
                      />
                      <span>
                        Tôi đồng ý với{' '}
                        <button
                          type="button"
                          onClick={() => {
                            setLegalTab('privacy');
                            setLegalOpen(true);
                          }}
                          className="font-semibold text-[#176B57] underline"
                        >
                          Chính sách bảo mật
                        </button>{' '}
                        và cách xử lý dữ liệu dinh dưỡng.
                      </span>
                    </label>
                  </div>
                )}

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {submitting
                    ? 'Đang xử lý...'
                    : mode === 'login'
                      ? 'Đăng nhập'
                      : mode === 'register'
                        ? 'Tạo tài khoản'
                        : mode === 'forgot_password'
                          ? 'Gửi liên kết đặt lại mật khẩu'
                          : 'Lưu mật khẩu mới'}
                </button>
              </form>
            )}

            {mode === 'login' && (
              <div className="pt-2 border-t border-slate-100 flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => switchMode('forgot_password')}
                  className="text-slate-600 hover:text-[#176B57] font-medium"
                >
                  Quên mật khẩu?
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className="font-semibold text-[#176B57] hover:underline"
                >
                  Chưa có tài khoản? Đăng ký
                </button>
              </div>
            )}

            {(mode === 'register' || mode === 'forgot_password') && (
              <div className="pt-2 border-t border-slate-100 text-center text-xs text-slate-600">
                Đã có tài khoản?{' '}
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className="font-semibold text-[#176B57] hover:underline"
                >
                  Đăng nhập ngay
                </button>
              </div>
            )}

            <div className="pt-1 flex items-center justify-center gap-1.5 text-[11px] text-slate-500">
              <ShieldCheck className="w-3.5 h-3.5 text-[#176B57]" />
              <span>Bạn vẫn có thể đóng hộp thoại này để tiếp tục dùng Chế độ khách cục bộ.</span>
            </div>
          </div>
        </div>
      </div>

      <LegalPolicyModal
        open={legalOpen}
        initialTab={legalTab}
        onClose={() => setLegalOpen(false)}
      />
    </>
  );
};
