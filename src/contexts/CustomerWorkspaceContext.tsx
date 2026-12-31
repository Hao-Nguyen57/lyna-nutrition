import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  getSupabaseClient,
  loadRememberedActiveCustomerId,
  saveRememberedActiveCustomerId,
} from '../lib/supabase/client';
import {
  detectLegacyLocalStorageData,
  LegacyLocalStorageSummary,
} from '../lib/migration/localToCloudMigration';
import {
  archiveCustomer,
  createCustomer,
  deleteCustomerPermanently,
  listCustomers,
  loadCustomerWorkspaceBundle,
  restoreCustomer,
  setDefaultCustomerId,
  syncCustomerWorkspaceDiff,
  updateCustomerMetadata,
} from '../services/customerRepository';
import {
  CloudSyncState,
  CustomerFormInput,
  CustomerListItem,
  CustomerWorkspaceBundle,
} from '../types/customer';
import {
  isAuthSessionError,
  isNetworkOfflineError,
  useAuth,
} from './AuthContext';

export interface CustomerWorkspaceContextValue {
  isCloudMode: boolean;
  customers: CustomerListItem[];
  customersLoading: boolean;
  customersError: string | null;
  activeCustomerId: string | null;
  activeCustomer: CustomerListItem | null;
  activeBundle: CustomerWorkspaceBundle | null;
  /** Increments on explicit reload/migration so React remounts workspace cleanly */
  workspaceRevision: number;
  bundleLoading: boolean;
  bundleError: string | null;
  syncState: CloudSyncState;
  legacyLocalSummary: LegacyLocalStorageSummary | null;
  migrationBannerDismissed: boolean;
  migrationModalOpen: boolean;
  openMigrationModal: () => void;
  closeMigrationModal: () => void;
  dismissMigrationBanner: () => void;
  refreshCustomers: () => Promise<CustomerListItem[]>;
  selectCustomer: (customerId: string | null) => Promise<void>;
  createNewCustomer: (
    input: CustomerFormInput,
    initialBundleOverride?: CustomerWorkspaceBundle,
    autoSelect?: boolean
  ) => Promise<{ ok: boolean; customer?: CustomerListItem; error?: string }>;
  editCustomer: (
    customerId: string,
    input: CustomerFormInput
  ) => Promise<{ ok: boolean; customer?: CustomerListItem; error?: string }>;
  archiveCustomerById: (customerId: string) => Promise<{ ok: boolean; error?: string }>;
  restoreCustomerById: (customerId: string) => Promise<{ ok: boolean; error?: string }>;
  deleteCustomerById: (customerId: string) => Promise<{ ok: boolean; error?: string }>;
  scheduleBundleSync: (customerId: string, nextBundle: CustomerWorkspaceBundle) => void;
  flushPendingSync: () => Promise<boolean>;
  retryPendingSync: () => Promise<boolean>;
  applyMigratedBundleToCustomer: (
    customerId: string,
    mergedBundle: CustomerWorkspaceBundle
  ) => Promise<{ ok: boolean; error?: string }>;
}

const CustomerWorkspaceContext = createContext<CustomerWorkspaceContextValue | null>(null);

const SAVE_DEBOUNCE_MS = 700;

export const CustomerWorkspaceProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user, accountProfile, reportSessionExpired } = useAuth();
  const isCloudMode = Boolean(user);

  const [customers, setCustomers] = useState<CustomerListItem[]>([]);
  const [customersLoading, setCustomersLoading] = useState<boolean>(false);
  const [customersError, setCustomersError] = useState<string | null>(null);
  const [activeCustomerId, setActiveCustomerId] = useState<string | null>(null);
  const [activeBundle, setActiveBundle] = useState<CustomerWorkspaceBundle | null>(null);
  const [workspaceRevision, setWorkspaceRevision] = useState<number>(0);
  const [bundleLoading, setBundleLoading] = useState<boolean>(false);
  const [bundleError, setBundleError] = useState<string | null>(null);
  const [syncState, setSyncState] = useState<CloudSyncState>({
    status: 'guest',
    lastSavedAt: null,
    errorMessage: null,
    hasUnsavedChanges: false,
  });

  const [legacyLocalSummary, setLegacyLocalSummary] = useState<LegacyLocalStorageSummary | null>(
    null
  );
  const [migrationBannerDismissed, setMigrationBannerDismissed] = useState<boolean>(false);
  const [migrationModalOpen, setMigrationModalOpen] = useState<boolean>(false);

  // Concurrency & Race-Condition Guards
  const switchEpochRef = useRef<number>(0);
  const activeCustomerIdRef = useRef<string | null>(null);
  activeCustomerIdRef.current = activeCustomerId;

  const syncedSnapshotByCustomerRef = useRef<Map<string, CustomerWorkspaceBundle>>(new Map());
  const pendingSaveRef = useRef<{
    customerId: string;
    bundle: CustomerWorkspaceBundle;
    timerId: number | null;
  } | null>(null);
  const inFlightSavePromiseRef = useRef<Promise<boolean> | null>(null);

  const classifyAndReportError = useCallback(
    (err: unknown, fallback: string): string => {
      if (isAuthSessionError(err)) {
        reportSessionExpired();
        setSyncState((prev) => ({
          ...prev,
          status: 'session_expired',
          errorMessage: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại để tiếp tục đồng bộ.',
        }));
        return 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.';
      }
      if (isNetworkOfflineError(err)) {
        setSyncState((prev) => ({
          ...prev,
          status: 'offline',
          errorMessage: 'Mất kết nối mạng. Thay đổi vẫn đang giữ tạm trên màn hình — bấm Thử lại khi có mạng.',
        }));
        return 'Mất kết nối mạng. Vui lòng kiểm tra kết nối và thử lại.';
      }
      const msg = err instanceof Error ? err.message : fallback;
      setSyncState((prev) => ({
        ...prev,
        status: 'error',
        errorMessage: msg || fallback,
      }));
      return msg || fallback;
    },
    [reportSessionExpired]
  );

  // Execute a cloud write explicitly scoped to `targetCustomerId` (never reads mutable activeCustomerId)
  const commitSaveForCustomer = useCallback(
    async (targetCustomerId: string, nextBundle: CustomerWorkspaceBundle): Promise<boolean> => {
      const client = getSupabaseClient();
      if (!client || !user) return false;

      const prevSnapshot = syncedSnapshotByCustomerRef.current.get(targetCustomerId) ?? null;

      if (activeCustomerIdRef.current === targetCustomerId) {
        setSyncState((prev) => ({
          ...prev,
          status: 'saving',
          errorMessage: null,
          hasUnsavedChanges: true,
        }));
      }

      const work = (async (): Promise<boolean> => {
        try {
          await syncCustomerWorkspaceDiff(client, targetCustomerId, prevSnapshot, nextBundle);
          syncedSnapshotByCustomerRef.current.set(targetCustomerId, nextBundle);

          // Update lightweight metadata in customer list so cards stay fresh
          setCustomers((prevList) =>
            prevList.map((item) =>
              item.id === targetCustomerId
                ? {
                    ...item,
                    fullName: nextBundle.profile.name.trim() || item.fullName,
                    age: nextBundle.profile.age,
                    ageExtraMonths: nextBundle.profile.ageExtraMonths ?? null,
                    birthDate: nextBundle.profile.birthDate ?? null,
                    biologicalSex: nextBundle.profile.biologicalSex,
                    heightCm: nextBundle.profile.heightCm,
                    weightKg: nextBundle.profile.weightKg,
                    targetWeightKg: nextBundle.profile.targetWeightKg,
                    activityLevel: nextBundle.profile.activityLevel,
                    goal: nextBundle.profile.goal,
                    specialCondition: nextBundle.profile.specialCondition,
                    dietaryPreferences: nextBundle.preferences.dietaryPreferences,
                    excludedFoodIds: nextBundle.preferences.excludedFoodIds,
                    lastActivityAt: new Date().toISOString(),
                  }
                : item
            )
          );

          if (activeCustomerIdRef.current === targetCustomerId) {
            const hasMorePending =
              pendingSaveRef.current !== null &&
              pendingSaveRef.current.customerId === targetCustomerId;
            setSyncState({
              status: hasMorePending ? 'saving' : 'saved',
              lastSavedAt: new Date().toISOString(),
              errorMessage: null,
              hasUnsavedChanges: hasMorePending,
            });
          }
          return true;
        } catch (err) {
          // Restore pending save so user can retry without losing edits
          if (!pendingSaveRef.current) {
            pendingSaveRef.current = {
              customerId: targetCustomerId,
              bundle: nextBundle,
              timerId: null,
            };
          }
          if (activeCustomerIdRef.current === targetCustomerId) {
            classifyAndReportError(err, 'Không thể đồng bộ dữ liệu lên máy chủ.');
          }
          return false;
        }
      })();

      inFlightSavePromiseRef.current = work;
      const ok = await work;
      if (inFlightSavePromiseRef.current === work) {
        inFlightSavePromiseRef.current = null;
      }
      return ok;
    },
    [user, classifyAndReportError]
  );

  const flushPendingSync = useCallback(async (): Promise<boolean> => {
    const pending = pendingSaveRef.current;
    if (pending) {
      if (pending.timerId !== null) {
        window.clearTimeout(pending.timerId);
      }
      pendingSaveRef.current = null;
      const ok = await commitSaveForCustomer(pending.customerId, pending.bundle);
      if (!ok) return false;
    }
    if (inFlightSavePromiseRef.current) {
      return inFlightSavePromiseRef.current;
    }
    return true;
  }, [commitSaveForCustomer]);

  const scheduleBundleSync = useCallback(
    (customerId: string, nextBundle: CustomerWorkspaceBundle) => {
      if (!user) return;
      // Ignore stale emissions from an already-switched customer
      if (activeCustomerIdRef.current !== customerId) return;

      const prevSynced = syncedSnapshotByCustomerRef.current.get(customerId);
      if (prevSynced && JSON.stringify(prevSynced) === JSON.stringify(nextBundle)) {
        return;
      }

      if (pendingSaveRef.current?.timerId !== null && pendingSaveRef.current?.timerId !== undefined) {
        window.clearTimeout(pendingSaveRef.current.timerId);
      }

      setSyncState((prev) => ({
        ...prev,
        status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'saving',
        errorMessage:
          typeof navigator !== 'undefined' && !navigator.onLine
            ? 'Đang ngoại tuyến — thay đổi sẽ được đồng bộ khi có mạng trở lại.'
            : null,
        hasUnsavedChanges: true,
      }));

      const timerId = window.setTimeout(() => {
        const entry = pendingSaveRef.current;
        if (!entry || entry.customerId !== customerId) return;
        pendingSaveRef.current = null;
        void commitSaveForCustomer(entry.customerId, entry.bundle);
      }, SAVE_DEBOUNCE_MS);

      pendingSaveRef.current = {
        customerId,
        bundle: nextBundle,
        timerId,
      };
    },
    [user, commitSaveForCustomer]
  );

  const retryPendingSync = useCallback(async (): Promise<boolean> => {
    return flushPendingSync();
  }, [flushPendingSync]);

  // Monitor online/offline browser transitions
  useEffect(() => {
    if (!isCloudMode) return;
    const handleOffline = () => {
      setSyncState((prev) => ({
        ...prev,
        status: 'offline',
        errorMessage: 'Mất kết nối mạng. Các thay đổi mới sẽ chờ đồng bộ lại khi có kết nối.',
      }));
    };
    const handleOnline = () => {
      if (pendingSaveRef.current) {
        void flushPendingSync();
      } else {
        setSyncState((prev) =>
          prev.status === 'offline'
            ? { ...prev, status: prev.lastSavedAt ? 'saved' : 'idle', errorMessage: null }
            : prev
        );
      }
    };
    window.addEventListener('offline', handleOffline);
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('offline', handleOffline);
      window.removeEventListener('online', handleOnline);
    };
  }, [isCloudMode, flushPendingSync]);

  const loadCustomerBundleGuarded = useCallback(
    async (customerId: string, myEpoch: number) => {
      const client = getSupabaseClient();
      if (!client || !user) return;

      setBundleLoading(true);
      setBundleError(null);
      setSyncState((prev) => ({ ...prev, status: 'loading', errorMessage: null }));

      try {
        const bundle = await loadCustomerWorkspaceBundle(client, customerId);
        // Discard stale response if user switched again or signed out
        if (switchEpochRef.current !== myEpoch || activeCustomerIdRef.current !== customerId) {
          return;
        }
        syncedSnapshotByCustomerRef.current.set(customerId, bundle);
        setActiveBundle(bundle);
        setWorkspaceRevision((rev) => rev + 1);
        setBundleLoading(false);
        setSyncState({
          status: 'saved',
          lastSavedAt: new Date().toISOString(),
          errorMessage: null,
          hasUnsavedChanges: false,
        });
      } catch (err) {
        if (switchEpochRef.current !== myEpoch) return;
        const msg = classifyAndReportError(err, 'Không thể tải dữ liệu hồ sơ khách hàng.');
        setBundleError(msg);
        setBundleLoading(false);
      }
    },
    [user, classifyAndReportError]
  );

  const selectCustomer = useCallback(
    async (customerId: string | null) => {
      if (!user) return;

      // Flush pending changes of the PREVIOUS customer explicitly bound to its own ID before switching!
      if (pendingSaveRef.current && pendingSaveRef.current.customerId !== customerId) {
        await flushPendingSync();
      }

      const myEpoch = ++switchEpochRef.current;
      activeCustomerIdRef.current = customerId;
      setActiveCustomerId(customerId);
      saveRememberedActiveCustomerId(user.id, customerId);

      if (!customerId) {
        setActiveBundle(null);
        setBundleLoading(false);
        setBundleError(null);
        setSyncState({
          status: 'idle',
          lastSavedAt: null,
          errorMessage: null,
          hasUnsavedChanges: false,
        });
        return;
      }

      // Clear previous customer bundle immediately so UI cannot edit stale customer state during load
      setActiveBundle(null);
      await loadCustomerBundleGuarded(customerId, myEpoch);

      const client = getSupabaseClient();
      if (client && switchEpochRef.current === myEpoch) {
        void setDefaultCustomerId(client, user.id, customerId).catch(() => {});
      }
    },
    [user, flushPendingSync, loadCustomerBundleGuarded]
  );

  const refreshCustomers = useCallback(async (): Promise<CustomerListItem[]> => {
    const client = getSupabaseClient();
    if (!client || !user) {
      setCustomers([]);
      return [];
    }
    setCustomersLoading(true);
    setCustomersError(null);
    try {
      const list = await listCustomers(client, user.id);
      setCustomers(list);
      setCustomersLoading(false);
      return list;
    } catch (err) {
      const msg = classifyAndReportError(err, 'Không thể tải danh sách khách hàng.');
      setCustomersError(msg);
      setCustomersLoading(false);
      return [];
    }
  }, [user, classifyAndReportError]);

  // React to Sign-In / Sign-Out transitions cleanly
  useEffect(() => {
    const myEpoch = ++switchEpochRef.current;

    if (pendingSaveRef.current?.timerId !== null && pendingSaveRef.current?.timerId !== undefined) {
      window.clearTimeout(pendingSaveRef.current.timerId);
    }
    pendingSaveRef.current = null;
    syncedSnapshotByCustomerRef.current.clear();

    if (!user) {
      activeCustomerIdRef.current = null;
      setCustomers([]);
      setActiveCustomerId(null);
      setActiveBundle(null);
      setBundleLoading(false);
      setBundleError(null);
      setCustomersError(null);
      setLegacyLocalSummary(null);
      setMigrationModalOpen(false);
      setSyncState({
        status: 'guest',
        lastSavedAt: null,
        errorMessage: null,
        hasUnsavedChanges: false,
      });
      return;
    }

    // Detect legacy LocalStorage data read-only on sign-in
    setLegacyLocalSummary(detectLegacyLocalStorageData());
    setMigrationBannerDismissed(false);

    const bootstrap = async () => {
      const list = await refreshCustomers();
      if (switchEpochRef.current !== myEpoch) return;

      const activePool = list.filter((c) => c.trackingStatus !== 'archived');
      const remembered = loadRememberedActiveCustomerId(user.id);
      const preferredId =
        (remembered && activePool.some((c) => c.id === remembered) ? remembered : null) ??
        (accountProfile?.defaultCustomerId &&
        activePool.some((c) => c.id === accountProfile.defaultCustomerId)
          ? accountProfile.defaultCustomerId
          : null) ??
        activePool.find((c) => c.isSelf)?.id ??
        activePool[0]?.id ??
        null;

      if (preferredId) {
        activeCustomerIdRef.current = preferredId;
        setActiveCustomerId(preferredId);
        saveRememberedActiveCustomerId(user.id, preferredId);
        await loadCustomerBundleGuarded(preferredId, myEpoch);
      } else {
        activeCustomerIdRef.current = null;
        setActiveCustomerId(null);
        setActiveBundle(null);
        setSyncState({
          status: 'idle',
          lastSavedAt: null,
          errorMessage: null,
          hasUnsavedChanges: false,
        });
      }
    };

    void bootstrap();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const createNewCustomer = useCallback(
    async (
      input: CustomerFormInput,
      initialBundleOverride?: CustomerWorkspaceBundle,
      autoSelect = true
    ): Promise<{ ok: boolean; customer?: CustomerListItem; error?: string }> => {
      const client = getSupabaseClient();
      if (!client || !user) {
        return { ok: false, error: 'Bạn cần đăng nhập để tạo hồ sơ khách hàng.' };
      }
      try {
        const created = await createCustomer(client, user.id, input, initialBundleOverride);
        setCustomers((prev) => [created, ...prev]);
        if (autoSelect) {
          await selectCustomer(created.id);
        }
        return { ok: true, customer: created };
      } catch (err) {
        return { ok: false, error: classifyAndReportError(err, 'Không thể tạo hồ sơ khách hàng.') };
      }
    },
    [user, selectCustomer, classifyAndReportError]
  );

  const editCustomer = useCallback(
    async (
      customerId: string,
      input: CustomerFormInput
    ): Promise<{ ok: boolean; customer?: CustomerListItem; error?: string }> => {
      const client = getSupabaseClient();
      if (!client || !user) {
        return { ok: false, error: 'Bạn cần đăng nhập để chỉnh sửa khách hàng.' };
      }
      try {
        if (pendingSaveRef.current?.customerId === customerId) {
          await flushPendingSync();
        }
        const updated = await updateCustomerMetadata(client, user.id, customerId, input);
        setCustomers((prev) => prev.map((c) => (c.id === customerId ? updated : c)));

        if (activeCustomerIdRef.current === customerId) {
          const myEpoch = ++switchEpochRef.current;
          await loadCustomerBundleGuarded(customerId, myEpoch);
        }
        return { ok: true, customer: updated };
      } catch (err) {
        return { ok: false, error: classifyAndReportError(err, 'Không thể cập nhật khách hàng.') };
      }
    },
    [user, flushPendingSync, loadCustomerBundleGuarded, classifyAndReportError]
  );

  const archiveCustomerById = useCallback(
    async (customerId: string): Promise<{ ok: boolean; error?: string }> => {
      const client = getSupabaseClient();
      if (!client || !user) return { ok: false, error: 'Bạn cần đăng nhập.' };
      try {
        if (pendingSaveRef.current?.customerId === customerId) {
          await flushPendingSync();
        }
        await archiveCustomer(client, customerId);
        const nextList = customers.map((c) =>
          c.id === customerId
            ? { ...c, trackingStatus: 'archived' as const, archivedAt: new Date().toISOString() }
            : c
        );
        setCustomers(nextList);

        if (activeCustomerIdRef.current === customerId) {
          const fallback = nextList.find((c) => c.trackingStatus !== 'archived')?.id ?? null;
          await selectCustomer(fallback);
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: classifyAndReportError(err, 'Không thể lưu trữ hồ sơ.') };
      }
    },
    [user, customers, flushPendingSync, selectCustomer, classifyAndReportError]
  );

  const restoreCustomerById = useCallback(
    async (customerId: string): Promise<{ ok: boolean; error?: string }> => {
      const client = getSupabaseClient();
      if (!client || !user) return { ok: false, error: 'Bạn cần đăng nhập.' };
      try {
        await restoreCustomer(client, customerId);
        setCustomers((prev) =>
          prev.map((c) =>
            c.id === customerId
              ? { ...c, trackingStatus: 'active' as const, archivedAt: null }
              : c
          )
        );
        return { ok: true };
      } catch (err) {
        return { ok: false, error: classifyAndReportError(err, 'Không thể khôi phục hồ sơ.') };
      }
    },
    [user, classifyAndReportError]
  );

  const deleteCustomerById = useCallback(
    async (customerId: string): Promise<{ ok: boolean; error?: string }> => {
      const client = getSupabaseClient();
      if (!client || !user) return { ok: false, error: 'Bạn cần đăng nhập.' };
      try {
        if (pendingSaveRef.current?.customerId === customerId) {
          if (pendingSaveRef.current.timerId !== null) {
            window.clearTimeout(pendingSaveRef.current.timerId);
          }
          pendingSaveRef.current = null;
        }
        await deleteCustomerPermanently(client, customerId);
        syncedSnapshotByCustomerRef.current.delete(customerId);
        const remaining = customers.filter((c) => c.id !== customerId);
        setCustomers(remaining);

        if (activeCustomerIdRef.current === customerId) {
          const fallback = remaining.find((c) => c.trackingStatus !== 'archived')?.id ?? null;
          await selectCustomer(fallback);
        }
        return { ok: true };
      } catch (err) {
        return { ok: false, error: classifyAndReportError(err, 'Không thể xóa hồ sơ khách hàng.') };
      }
    },
    [user, customers, selectCustomer, classifyAndReportError]
  );

  const applyMigratedBundleToCustomer = useCallback(
    async (
      customerId: string,
      mergedBundle: CustomerWorkspaceBundle
    ): Promise<{ ok: boolean; error?: string }> => {
      const client = getSupabaseClient();
      if (!client || !user) return { ok: false, error: 'Bạn cần đăng nhập.' };
      try {
        await syncCustomerWorkspaceDiff(client, customerId, null, mergedBundle);
        syncedSnapshotByCustomerRef.current.set(customerId, mergedBundle);
        await refreshCustomers();
        const myEpoch = ++switchEpochRef.current;
        activeCustomerIdRef.current = customerId;
        setActiveCustomerId(customerId);
        saveRememberedActiveCustomerId(user.id, customerId);
        await loadCustomerBundleGuarded(customerId, myEpoch);
        return { ok: true };
      } catch (err) {
        return { ok: false, error: classifyAndReportError(err, 'Không thể lưu dữ liệu chuyển đổi.') };
      }
    },
    [user, refreshCustomers, loadCustomerBundleGuarded, classifyAndReportError]
  );

  const activeCustomer = useMemo(
    () => customers.find((c) => c.id === activeCustomerId) ?? null,
    [customers, activeCustomerId]
  );

  const value = useMemo<CustomerWorkspaceContextValue>(
    () => ({
      isCloudMode,
      customers,
      customersLoading,
      customersError,
      activeCustomerId,
      activeCustomer,
      activeBundle,
      workspaceRevision,
      bundleLoading,
      bundleError,
      syncState,
      legacyLocalSummary,
      migrationBannerDismissed,
      migrationModalOpen,
      openMigrationModal: () => {
        setLegacyLocalSummary(detectLegacyLocalStorageData());
        setMigrationModalOpen(true);
      },
      closeMigrationModal: () => setMigrationModalOpen(false),
      dismissMigrationBanner: () => setMigrationBannerDismissed(true),
      refreshCustomers,
      selectCustomer,
      createNewCustomer,
      editCustomer,
      archiveCustomerById,
      restoreCustomerById,
      deleteCustomerById,
      scheduleBundleSync,
      flushPendingSync,
      retryPendingSync,
      applyMigratedBundleToCustomer,
    }),
    [
      isCloudMode,
      customers,
      customersLoading,
      customersError,
      activeCustomerId,
      activeCustomer,
      activeBundle,
      workspaceRevision,
      bundleLoading,
      bundleError,
      syncState,
      legacyLocalSummary,
      migrationBannerDismissed,
      migrationModalOpen,
      refreshCustomers,
      selectCustomer,
      createNewCustomer,
      editCustomer,
      archiveCustomerById,
      restoreCustomerById,
      deleteCustomerById,
      scheduleBundleSync,
      flushPendingSync,
      retryPendingSync,
      applyMigratedBundleToCustomer,
    ]
  );

  return (
    <CustomerWorkspaceContext.Provider value={value}>
      {children}
    </CustomerWorkspaceContext.Provider>
  );
};

export function useCustomerWorkspace(): CustomerWorkspaceContextValue {
  const ctx = useContext(CustomerWorkspaceContext);
  if (!ctx) {
    throw new Error('useCustomerWorkspace must be used inside CustomerWorkspaceProvider');
  }
  return ctx;
}
