import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import type { Session, User } from '@supabase/supabase-js';
import {
  clearAccountSessionCaches,
  getAppAuthRedirectUrl,
  getSupabaseClient,
  isSupabaseConfigured,
} from '../lib/supabase/client';
import {
  AccountProfile,
  AccountProfileUpdateInput,
  AuthModalMode,
  ConsentRecord,
  LEGAL_POLICY_VERSIONS,
  SignUpInput,
} from '../types/account';

export function translateSupabaseAuthError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err ?? '');
  const lower = msg.toLowerCase();

  if (lower.includes('invalid login credentials')) {
    return 'Email hoặc mật khẩu không chính xác. Vui lòng kiểm tra lại.';
  }
  if (lower.includes('email not confirmed')) {
    return 'Email của bạn chưa được xác thực. Vui lòng kiểm tra hộp thư hoặc gửi lại liên kết xác thực.';
  }
  if (lower.includes('user already registered') || lower.includes('already been registered')) {
    return 'Email này đã được đăng ký tài khoản. Vui lòng đăng nhập hoặc sử dụng chức năng Quên mật khẩu.';
  }
  if (lower.includes('password should be at least') || lower.includes('weak password')) {
    return 'Mật khẩu phải có ít nhất 8 ký tự, kết hợp chữ và số để bảo mật tốt hơn.';
  }
  if (lower.includes('rate limit') || lower.includes('too many requests')) {
    return 'Bạn thao tác quá nhanh hoặc đã gửi nhiều yêu cầu liên tiếp. Vui lòng chờ một lát rồi thử lại.';
  }
  if (lower.includes('failed to fetch') || lower.includes('network') || lower.includes('offline')) {
    return 'Không thể kết nối tới máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.';
  }
  if (lower.includes('jwt expired') || lower.includes('refresh token') || lower.includes('session')) {
    return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục đồng bộ.';
  }
  if (lower.includes('same password') || lower.includes('different from the old password')) {
    return 'Mật khẩu mới cần khác với mật khẩu hiện tại.';
  }
  return msg || 'Đã xảy ra lỗi xác thực. Vui lòng thử lại.';
}

export function isAuthSessionError(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  const code =
    typeof err === 'object' && err !== null && 'code' in err
      ? String((err as { code?: unknown }).code ?? '').toLowerCase()
      : '';
  const status =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : 0;
  return (
    status === 401 ||
    code === 'pgrst301' ||
    msg.includes('jwt expired') ||
    msg.includes('invalid jwt') ||
    msg.includes('invalid refresh token') ||
    msg.includes('auth session missing')
  );
}

export function isNetworkOfflineError(err: unknown): boolean {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return true;
  }
  const msg = (err instanceof Error ? err.message : String(err ?? '')).toLowerCase();
  return (
    msg.includes('failed to fetch') ||
    msg.includes('networkerror') ||
    msg.includes('network request failed') ||
    msg.includes('load failed') ||
    msg.includes('err_internet_disconnected')
  );
}

interface ProfileRow {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role_title: string | null;
  account_status: 'active' | 'deletion_requested';
  deletion_requested_at: string | null;
  deletion_request_reason: string | null;
  terms_accepted_at: string | null;
  terms_version: string | null;
  privacy_accepted_at: string | null;
  privacy_version: string | null;
  default_customer_id: string | null;
  created_at: string;
  updated_at: string;
}

interface ConsentRow {
  id: string;
  user_id: string;
  customer_id: string | null;
  consent_type: 'account_terms' | 'account_privacy' | 'customer_data_processing';
  policy_version: string;
  granted: boolean;
  granted_at: string;
  revoked_at: string | null;
  metadata: Record<string, unknown> | null;
  created_at: string;
}

function mapProfileRow(row: ProfileRow): AccountProfile {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    phone: row.phone,
    roleTitle: row.role_title,
    accountStatus: row.account_status,
    deletionRequestedAt: row.deletion_requested_at,
    deletionRequestReason: row.deletion_request_reason,
    termsAcceptedAt: row.terms_accepted_at,
    termsVersion: row.terms_version,
    privacyAcceptedAt: row.privacy_accepted_at,
    privacyVersion: row.privacy_version,
    defaultCustomerId: row.default_customer_id,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapConsentRow(row: ConsentRow): ConsentRecord {
  return {
    id: row.id,
    userId: row.user_id,
    customerId: row.customer_id,
    consentType: row.consent_type,
    policyVersion: row.policy_version,
    granted: row.granted,
    grantedAt: row.granted_at,
    revokedAt: row.revoked_at,
    metadata: row.metadata ?? {},
    createdAt: row.created_at,
  };
}

export interface AuthActionResult {
  ok: boolean;
  error?: string;
  needsEmailVerification?: boolean;
}

export interface AuthContextValue {
  isConfigured: boolean;
  authLoading: boolean;
  session: Session | null;
  user: User | null;
  accountProfile: AccountProfile | null;
  accountConsents: ConsentRecord[];
  emailVerified: boolean;
  isRecoveryMode: boolean;
  sessionExpired: boolean;
  pendingVerificationEmail: string | null;
  authModalOpen: boolean;
  authModalMode: AuthModalMode;
  openAuthModal: (mode?: AuthModalMode) => void;
  closeAuthModal: () => void;
  signUp: (input: SignUpInput) => Promise<AuthActionResult>;
  signIn: (email: string, password: string) => Promise<AuthActionResult>;
  signOut: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<AuthActionResult>;
  completePasswordRecovery: (newPassword: string) => Promise<AuthActionResult>;
  changePassword: (newPassword: string) => Promise<AuthActionResult>;
  resendVerificationEmail: (email?: string) => Promise<AuthActionResult>;
  updateAccountProfile: (input: AccountProfileUpdateInput) => Promise<AuthActionResult>;
  requestAccountDeletion: (reason?: string) => Promise<AuthActionResult>;
  cancelAccountDeletionRequest: () => Promise<AuthActionResult>;
  refreshAccountProfile: () => Promise<void>;
  reportSessionExpired: () => void;
  dismissSessionExpired: () => void;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const configured = isSupabaseConfigured();
  const [authLoading, setAuthLoading] = useState<boolean>(configured);
  const [session, setSession] = useState<Session | null>(null);
  const [user, setUser] = useState<User | null>(null);
  const [accountProfile, setAccountProfile] = useState<AccountProfile | null>(null);
  const [accountConsents, setAccountConsents] = useState<ConsentRecord[]>([]);
  const [isRecoveryMode, setIsRecoveryMode] = useState<boolean>(false);
  const [sessionExpired, setSessionExpired] = useState<boolean>(false);
  const [pendingVerificationEmail, setPendingVerificationEmail] = useState<string | null>(null);
  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authModalMode, setAuthModalMode] = useState<AuthModalMode>('login');

  const openAuthModal = useCallback((mode: AuthModalMode = 'login') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setIsRecoveryMode(false);
  }, []);

  const loadAccountData = useCallback(async (authUser: User | null) => {
    const client = getSupabaseClient();
    if (!client || !authUser) {
      setAccountProfile(null);
      setAccountConsents([]);
      return;
    }

    try {
      const { data: profileData, error: profileError } = await client
        .from('profiles')
        .select('*')
        .eq('id', authUser.id)
        .maybeSingle();

      if (profileError) {
        if (isAuthSessionError(profileError)) {
          setSessionExpired(true);
        }
        return;
      }

      if (!profileData) {
        // Fallback provision if account existed before trigger
        const fallbackName =
          (typeof authUser.user_metadata?.full_name === 'string' &&
            authUser.user_metadata.full_name.trim()) ||
          authUser.email?.split('@')[0] ||
          'Người dùng Lyna';
        const { data: created } = await client
          .from('profiles')
          .upsert(
            {
              id: authUser.id,
              full_name: fallbackName,
              email: authUser.email ?? '',
            },
            { onConflict: 'id' }
          )
          .select('*')
          .single();
        if (created) {
          setAccountProfile(mapProfileRow(created as ProfileRow));
        }
      } else {
        setAccountProfile(mapProfileRow(profileData as ProfileRow));
      }

      const { data: consents } = await client
        .from('consent_records')
        .select('*')
        .eq('user_id', authUser.id)
        .is('customer_id', null)
        .order('granted_at', { ascending: false })
        .limit(20);

      if (Array.isArray(consents)) {
        setAccountConsents((consents as ConsentRow[]).map(mapConsentRow));
      }
    } catch (err) {
      if (isAuthSessionError(err)) {
        setSessionExpired(true);
      }
    }
  }, []);

  useEffect(() => {
    const client = getSupabaseClient();
    if (!client) {
      setAuthLoading(false);
      return;
    }

    let active = true;

    // Detect recovery redirect hash/query on initial load
    const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ''));
    const searchParams = new URLSearchParams(window.location.search);
    if (hashParams.get('type') === 'recovery' || searchParams.get('type') === 'recovery') {
      setIsRecoveryMode(true);
      setAuthModalMode('reset_password');
      setAuthModalOpen(true);
    }

    client.auth
      .getSession()
      .then(({ data }) => {
        if (!active) return;
        const currentSession = data.session ?? null;
        setSession(currentSession);
        setUser(currentSession?.user ?? null);
        if (currentSession?.user) {
          void loadAccountData(currentSession.user);
        }
        setAuthLoading(false);
      })
      .catch(() => {
        if (!active) return;
        setAuthLoading(false);
      });

    const {
      data: { subscription },
    } = client.auth.onAuthStateChange((event, nextSession) => {
      if (!active) return;
      setSession(nextSession);
      setUser(nextSession?.user ?? null);

      if (event === 'PASSWORD_RECOVERY') {
        setIsRecoveryMode(true);
        setAuthModalMode('reset_password');
        setAuthModalOpen(true);
      } else if (event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED' || event === 'USER_UPDATED') {
        setSessionExpired(false);
        if (nextSession?.user) {
          void loadAccountData(nextSession.user);
        }
      } else if (event === 'SIGNED_OUT') {
        clearAccountSessionCaches();
        setAccountProfile(null);
        setAccountConsents([]);
        setIsRecoveryMode(false);
      }
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, [loadAccountData]);

  const signUp = useCallback(async (input: SignUpInput): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, error: 'Chưa cấu hình kết nối Supabase trên môi trường này.' };
    }
    const trimmedName = input.fullName.trim();
    const trimmedEmail = input.email.trim().toLowerCase();

    if (!trimmedName) {
      return { ok: false, error: 'Vui lòng nhập họ và tên.' };
    }
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      return { ok: false, error: 'Vui lòng nhập địa chỉ email hợp lệ.' };
    }
    if (input.password.length < 8) {
      return { ok: false, error: 'Mật khẩu phải có tối thiểu 8 ký tự.' };
    }
    if (!input.acceptedTerms || !input.acceptedPrivacy) {
      return {
        ok: false,
        error: 'Bạn cần đồng ý Điều khoản sử dụng và Chính sách bảo mật trước khi đăng ký.',
      };
    }

    try {
      const { data, error } = await client.auth.signUp({
        email: trimmedEmail,
        password: input.password,
        options: {
          emailRedirectTo: getAppAuthRedirectUrl(),
          data: {
            full_name: trimmedName,
            terms_version: LEGAL_POLICY_VERSIONS.TERMS,
            privacy_version: LEGAL_POLICY_VERSIONS.PRIVACY,
          },
        },
      });

      if (error) {
        return { ok: false, error: translateSupabaseAuthError(error) };
      }

      // Supabase returns identities = [] for already-registered email when email confirmation is on
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        return {
          ok: false,
          error: 'Email này đã được đăng ký trước đó. Vui lòng đăng nhập hoặc đặt lại mật khẩu.',
        };
      }

      const needsVerification = !data.session;
      if (needsVerification) {
        setPendingVerificationEmail(trimmedEmail);
      } else {
        setPendingVerificationEmail(null);
        setSessionExpired(false);
      }

      return { ok: true, needsEmailVerification: needsVerification };
    } catch (err) {
      return { ok: false, error: translateSupabaseAuthError(err) };
    }
  }, []);

  const signIn = useCallback(async (email: string, password: string): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, error: 'Chưa cấu hình kết nối Supabase trên môi trường này.' };
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !password) {
      return { ok: false, error: 'Vui lòng nhập đầy đủ email và mật khẩu.' };
    }

    try {
      const { data, error } = await client.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });
      if (error) {
        if (error.message.toLowerCase().includes('email not confirmed')) {
          setPendingVerificationEmail(trimmedEmail);
        }
        return { ok: false, error: translateSupabaseAuthError(error) };
      }

      setSession(data.session ?? null);
      setUser(data.user ?? null);
      setSessionExpired(false);
      setPendingVerificationEmail(null);
      if (data.user) {
        await loadAccountData(data.user);
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: translateSupabaseAuthError(err) };
    }
  }, [loadAccountData]);

  const signOut = useCallback(async () => {
    const client = getSupabaseClient();
    clearAccountSessionCaches();
    setAccountProfile(null);
    setAccountConsents([]);
    setSessionExpired(false);
    setIsRecoveryMode(false);
    if (client) {
      try {
        await client.auth.signOut();
      } catch {
        // Even if network fails, clear local session state
      }
    }
    setSession(null);
    setUser(null);
  }, []);

  const requestPasswordReset = useCallback(async (email: string): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client) {
      return { ok: false, error: 'Chưa cấu hình kết nối Supabase trên môi trường này.' };
    }
    const trimmedEmail = email.trim().toLowerCase();
    if (!trimmedEmail || !trimmedEmail.includes('@')) {
      return { ok: false, error: 'Vui lòng nhập email hợp lệ.' };
    }
    try {
      const { error } = await client.auth.resetPasswordForEmail(trimmedEmail, {
        redirectTo: getAppAuthRedirectUrl(),
      });
      if (error) {
        return { ok: false, error: translateSupabaseAuthError(error) };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: translateSupabaseAuthError(err) };
    }
  }, []);

  const completePasswordRecovery = useCallback(
    async (newPassword: string): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, error: 'Chưa cấu hình kết nối Supabase trên môi trường này.' };
      }
      if (newPassword.length < 8) {
        return { ok: false, error: 'Mật khẩu mới phải có tối thiểu 8 ký tự.' };
      }
      try {
        const { error } = await client.auth.updateUser({ password: newPassword });
        if (error) {
          return { ok: false, error: translateSupabaseAuthError(error) };
        }
        setIsRecoveryMode(false);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: translateSupabaseAuthError(err) };
      }
    },
    []
  );

  const changePassword = useCallback(async (newPassword: string): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client || !user) {
      return { ok: false, error: 'Bạn cần đăng nhập để đổi mật khẩu.' };
    }
    if (newPassword.length < 8) {
      return { ok: false, error: 'Mật khẩu mới phải có tối thiểu 8 ký tự.' };
    }
    try {
      const { error } = await client.auth.updateUser({ password: newPassword });
      if (error) {
        return { ok: false, error: translateSupabaseAuthError(error) };
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: translateSupabaseAuthError(err) };
    }
  }, [user]);

  const resendVerificationEmail = useCallback(
    async (email?: string): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client) {
        return { ok: false, error: 'Chưa cấu hình kết nối Supabase trên môi trường này.' };
      }
      const targetEmail = (email ?? pendingVerificationEmail ?? user?.email ?? '').trim().toLowerCase();
      if (!targetEmail) {
        return { ok: false, error: 'Không xác định được email cần gửi lại mã xác thực.' };
      }
      try {
        const { error } = await client.auth.resend({
          type: 'signup',
          email: targetEmail,
          options: { emailRedirectTo: getAppAuthRedirectUrl() },
        });
        if (error) {
          return { ok: false, error: translateSupabaseAuthError(error) };
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: translateSupabaseAuthError(err) };
      }
    },
    [pendingVerificationEmail, user?.email]
  );

  const updateAccountProfile = useCallback(
    async (input: AccountProfileUpdateInput): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client || !user) {
        return { ok: false, error: 'Bạn cần đăng nhập để cập nhật tài khoản.' };
      }
      const trimmedName = input.fullName.trim();
      if (!trimmedName) {
        return { ok: false, error: 'Họ và tên không được để trống.' };
      }
      try {
        const { data, error } = await client
          .from('profiles')
          .update({
            full_name: trimmedName,
            phone: input.phone?.trim() || null,
            role_title: input.roleTitle?.trim() || null,
          })
          .eq('id', user.id)
          .select('*')
          .single();

        if (error) {
          if (isAuthSessionError(error)) setSessionExpired(true);
          return { ok: false, error: translateSupabaseAuthError(error) };
        }

        if (data) {
          setAccountProfile(mapProfileRow(data as ProfileRow));
        }
        await client.auth.updateUser({ data: { full_name: trimmedName } });
        return { ok: true };
      } catch (err) {
        return { ok: false, error: translateSupabaseAuthError(err) };
      }
    },
    [user]
  );

  const requestAccountDeletion = useCallback(
    async (reason?: string): Promise<AuthActionResult> => {
      const client = getSupabaseClient();
      if (!client || !user) {
        return { ok: false, error: 'Bạn cần đăng nhập để gửi yêu cầu xóa tài khoản.' };
      }
      try {
        const { data, error } = await client
          .from('profiles')
          .update({
            account_status: 'deletion_requested',
            deletion_requested_at: new Date().toISOString(),
            deletion_request_reason: reason?.trim() || null,
          })
          .eq('id', user.id)
          .select('*')
          .single();

        if (error) {
          if (isAuthSessionError(error)) setSessionExpired(true);
          return { ok: false, error: translateSupabaseAuthError(error) };
        }
        if (data) {
          setAccountProfile(mapProfileRow(data as ProfileRow));
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: translateSupabaseAuthError(err) };
      }
    },
    [user]
  );

  const cancelAccountDeletionRequest = useCallback(async (): Promise<AuthActionResult> => {
    const client = getSupabaseClient();
    if (!client || !user) {
      return { ok: false, error: 'Bạn cần đăng nhập để thực hiện thao tác này.' };
    }
    try {
      const { data, error } = await client
        .from('profiles')
        .update({
          account_status: 'active',
          deletion_requested_at: null,
          deletion_request_reason: null,
        })
        .eq('id', user.id)
        .select('*')
        .single();
      if (error) {
        return { ok: false, error: translateSupabaseAuthError(error) };
      }
      if (data) {
        setAccountProfile(mapProfileRow(data as ProfileRow));
      }
      return { ok: true };
    } catch (err) {
      return { ok: false, error: translateSupabaseAuthError(err) };
    }
  }, [user]);

  const refreshAccountProfile = useCallback(async () => {
    await loadAccountData(user);
  }, [loadAccountData, user]);

  const reportSessionExpired = useCallback(() => {
    setSessionExpired(true);
  }, []);

  const dismissSessionExpired = useCallback(() => {
    setSessionExpired(false);
  }, []);

  const emailVerified = Boolean(user?.email_confirmed_at);

  const value = useMemo<AuthContextValue>(
    () => ({
      isConfigured: configured,
      authLoading,
      session,
      user,
      accountProfile,
      accountConsents,
      emailVerified,
      isRecoveryMode,
      sessionExpired,
      pendingVerificationEmail,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      signUp,
      signIn,
      signOut,
      requestPasswordReset,
      completePasswordRecovery,
      changePassword,
      resendVerificationEmail,
      updateAccountProfile,
      requestAccountDeletion,
      cancelAccountDeletionRequest,
      refreshAccountProfile,
      reportSessionExpired,
      dismissSessionExpired,
    }),
    [
      configured,
      authLoading,
      session,
      user,
      accountProfile,
      accountConsents,
      emailVerified,
      isRecoveryMode,
      sessionExpired,
      pendingVerificationEmail,
      authModalOpen,
      authModalMode,
      openAuthModal,
      closeAuthModal,
      signUp,
      signIn,
      signOut,
      requestPasswordReset,
      completePasswordRecovery,
      changePassword,
      resendVerificationEmail,
      updateAccountProfile,
      requestAccountDeletion,
      cancelAccountDeletionRequest,
      refreshAccountProfile,
      reportSessionExpired,
      dismissSessionExpired,
    ]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
