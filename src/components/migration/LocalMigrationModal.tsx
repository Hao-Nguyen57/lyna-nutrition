import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  CloudUpload,
  Download,
  FileJson,
  HardDrive,
  ShieldCheck,
  X,
} from 'lucide-react';
import { useAuth } from '../../contexts/AuthContext';
import { useCustomerWorkspace } from '../../contexts/CustomerWorkspaceContext';
import {
  buildJsonBackupFilename,
  mergeWorkspaceBundlesDeduplicated,
  MigrationMergeStats,
  parseBackupJsonPure,
} from '../../lib/migration/localToCloudMigration';
import { getSupabaseClient } from '../../lib/supabase/client';
import { loadCustomerWorkspaceBundle } from '../../services/customerRepository';
import { CustomerFormInput, CustomerWorkspaceBundle } from '../../types/customer';

interface LocalMigrationModalProps {
  open: boolean;
  onClose: () => void;
  onCompleted?: () => void;
}

export const LocalMigrationModal: React.FC<LocalMigrationModalProps> = ({
  open,
  onClose,
  onCompleted,
}) => {
  const { user } = useAuth();
  const {
    customers,
    legacyLocalSummary,
    createNewCustomer,
    applyMigratedBundleToCustomer,
  } = useCustomerWorkspace();

  const [sourceTab, setSourceTab] = useState<'local' | 'json'>('local');
  const [jsonFileName, setJsonFileName] = useState<string | null>(null);
  const [jsonBundle, setJsonBundle] = useState<CustomerWorkspaceBundle | null>(null);
  const [jsonParseError, setJsonParseError] = useState<string | null>(null);

  const [targetMode, setTargetMode] = useState<'new' | 'existing'>('new');
  const [newCustomerName, setNewCustomerName] = useState(
    legacyLocalSummary?.profileName || 'Hồ sơ chuyển từ thiết bị'
  );
  const [newIsSelf, setNewIsSelf] = useState(false);
  const [newConsentConfirmed, setNewConsentConfirmed] = useState(true);
  const [targetCustomerId, setTargetCustomerId] = useState<string>('');
  const [overwriteProfile, setOverwriteProfile] = useState<boolean>(false);
  const [overwriteMealPlan, setOverwriteMealPlan] = useState<boolean>(false);
  const [confirmChecked, setConfirmChecked] = useState<boolean>(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [resultInfo, setResultInfo] = useState<{
    customerName: string;
    stats: MigrationMergeStats;
  } | null>(null);

  const activeCustomers = useMemo(
    () => customers.filter((c) => c.trackingStatus !== 'archived'),
    [customers]
  );
  const hasSelf = useMemo(
    () => activeCustomers.some((c) => c.isSelf),
    [activeCustomers]
  );

  React.useEffect(() => {
    if (open) {
      setErrorMsg(null);
      setResultInfo(null);
      setConfirmChecked(false);
      setJsonParseError(null);
      if (legacyLocalSummary?.profileName) {
        setNewCustomerName(legacyLocalSummary.profileName);
      }
      if (!targetCustomerId && activeCustomers[0]) {
        setTargetCustomerId(activeCustomers[0].id);
      }
      setNewIsSelf(!hasSelf);
    }
  }, [open, legacyLocalSummary, activeCustomers, targetCustomerId, hasSelf]);

  if (!open || !user) return null;

  const activeIncomingBundle =
    sourceTab === 'local' ? legacyLocalSummary?.bundle ?? null : jsonBundle;

  const handleDownloadBackupJson = () => {
    if (!legacyLocalSummary) return;
    const blob = new Blob([legacyLocalSummary.rawJsonBackup], {
      type: 'application/json;charset=utf-8',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = buildJsonBackupFilename('lyna-nutrition-local-backup');
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleJsonFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setJsonParseError(null);
    setJsonBundle(null);
    setJsonFileName(file.name);
    try {
      const text = await file.text();
      const parsed = parseBackupJsonPure(text);
      if (!parsed.ok || !parsed.bundle) {
        setJsonParseError(parsed.error ?? 'Tệp JSON sao lưu không hợp lệ.');
        return;
      }
      setJsonBundle(parsed.bundle);
      if (parsed.bundle.profile.name) {
        setNewCustomerName(parsed.bundle.profile.name);
      }
    } catch {
      setJsonParseError('Không thể đọc tệp đã chọn.');
    }
  };

  const handleMigrate = async () => {
    setErrorMsg(null);
    if (!activeIncomingBundle) {
      setErrorMsg('Chưa có dữ liệu nguồn hợp lệ để chuyển đổi.');
      return;
    }
    if (!confirmChecked) {
      setErrorMsg('Vui lòng xác nhận trước khi thực hiện import dữ liệu.');
      return;
    }

    setSubmitting(true);
    try {
      if (targetMode === 'new') {
        const trimmedName = newCustomerName.trim();
        if (!trimmedName) {
          setErrorMsg('Vui lòng nhập tên hồ sơ khách hàng mới.');
          setSubmitting(false);
          return;
        }
        const { merged, stats } = mergeWorkspaceBundlesDeduplicated(null, activeIncomingBundle, {
          overwriteProfile: true,
          overwriteMealPlan: true,
        });
        const p = merged.profile;
        const formInput: CustomerFormInput = {
          fullName: trimmedName,
          isSelf: newIsSelf && !hasSelf,
          trackingStatus: 'active',
          consentConfirmed: newConsentConfirmed,
          birthDate: p.birthDate ?? null,
          age: p.age,
          ageExtraMonths: p.ageExtraMonths ?? null,
          biologicalSex: p.biologicalSex,
          heightCm: p.heightCm,
          weightKg: p.weightKg,
          targetWeightKg: p.targetWeightKg,
          activityLevel: p.activityLevel,
          workoutsPerWeek: p.workoutsPerWeek,
          goal: p.goal,
          specialCondition: p.specialCondition,
          pregnancyTrimester: p.pregnancyTrimester,
          fluidOrElectrolyteRestriction: p.fluidOrElectrolyteRestriction,
          dietaryPreferences: merged.preferences.dietaryPreferences,
          excludedFoodIds: merged.preferences.excludedFoodIds,
          notesSummary:
            sourceTab === 'local'
              ? 'Chuyển dữ liệu từ trình duyệt cục bộ (LocalStorage)'
              : `Nhập từ tệp sao lưu ${jsonFileName ?? 'JSON'}`,
        };

        const res = await createNewCustomer(formInput, merged, true);
        if (!res.ok || !res.customer) {
          setErrorMsg(res.error ?? 'Không thể tạo hồ sơ mới từ dữ liệu chuyển đổi.');
          setSubmitting(false);
          return;
        }
        setResultInfo({ customerName: `${res.customer.fullName} (${res.customer.customerCode})`, stats });
      } else {
        if (!targetCustomerId) {
          setErrorMsg('Vui lòng chọn hồ sơ khách hàng nhận dữ liệu.');
          setSubmitting(false);
          return;
        }
        const client = getSupabaseClient();
        if (!client) {
          setErrorMsg('Chưa kết nối được Supabase.');
          setSubmitting(false);
          return;
        }
        const existingBundle = await loadCustomerWorkspaceBundle(client, targetCustomerId);
        const { merged, stats } = mergeWorkspaceBundlesDeduplicated(
          existingBundle,
          activeIncomingBundle,
          { overwriteProfile, overwriteMealPlan }
        );
        const saveRes = await applyMigratedBundleToCustomer(targetCustomerId, merged);
        if (!saveRes.ok) {
          setErrorMsg(saveRes.error ?? 'Không thể gộp dữ liệu vào khách hàng đã chọn.');
          setSubmitting(false);
          return;
        }
        const targetCust = activeCustomers.find((c) => c.id === targetCustomerId);
        setResultInfo({
          customerName: targetCust
            ? `${targetCust.fullName} (${targetCust.customerCode})`
            : 'Khách hàng đã chọn',
          stats,
        });
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Đã xảy ra lỗi khi chuyển dữ liệu.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center">
              <CloudUpload className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                Chuyển dữ liệu LocalStorage / JSON lên Supabase
              </h3>
              <p className="text-xs text-slate-500">
                Kiểm tra trùng lặp tự động · Không tự xóa dữ liệu cũ trên thiết bị.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={submitting}
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:bg-slate-100"
            aria-label="Đóng"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-5">
          {resultInfo ? (
            <div className="space-y-4">
              <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-start gap-3">
                <CheckCircle2 className="w-6 h-6 text-[#176B57] shrink-0 mt-0.5" />
                <div className="space-y-1 text-sm text-emerald-950">
                  <p className="font-bold">Đã chuyển và lưu thành công lên Supabase!</p>
                  <p className="text-xs text-emerald-800">
                    Hồ sơ nhận dữ liệu: <strong>{resultInfo.customerName}</strong>. Dữ liệu gốc trên
                    trình duyệt (LocalStorage) vẫn được giữ nguyên an toàn.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 text-xs">
                <div className="p-3 rounded-xl bg-[#F3F6F5]">
                  <p className="text-slate-500">Món ăn nhật ký</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    +{resultInfo.stats.diaryItemsAdded} thêm mới
                  </p>
                  {resultInfo.stats.diaryItemsSkippedDuplicate > 0 && (
                    <p className="text-[11px] text-slate-500">
                      Bỏ qua {resultInfo.stats.diaryItemsSkippedDuplicate} mục trùng
                    </p>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-[#F3F6F5]">
                  <p className="text-slate-500">Bản ghi nước uống</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    +{resultInfo.stats.hydrationEntriesAdded} thêm mới
                  </p>
                  {resultInfo.stats.hydrationEntriesSkippedDuplicate > 0 && (
                    <p className="text-[11px] text-slate-500">
                      Bỏ qua {resultInfo.stats.hydrationEntriesSkippedDuplicate} mục trùng
                    </p>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-[#F3F6F5]">
                  <p className="text-slate-500">Mốc cân nặng</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    +{resultInfo.stats.weightLogsAdded} thêm mới
                  </p>
                  {resultInfo.stats.weightLogsSkippedDuplicate > 0 && (
                    <p className="text-[11px] text-slate-500">
                      Bỏ qua {resultInfo.stats.weightLogsSkippedDuplicate} mục trùng
                    </p>
                  )}
                </div>
                <div className="p-3 rounded-xl bg-[#F3F6F5]">
                  <p className="text-slate-500">Thực phẩm / Công thức</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    +{resultInfo.stats.customFoodsAdded} TP · +{resultInfo.stats.customRecipesAdded}{' '}
                    CT
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-[#F3F6F5] col-span-2">
                  <p className="text-slate-500">Thực đơn thông minh</p>
                  <p className="font-bold text-slate-900 mt-0.5">
                    {resultInfo.stats.mealPlanImported
                      ? 'Đã đồng bộ thực đơn vào hồ sơ'
                      : 'Giữ nguyên thực đơn hiện có / Không có thực đơn nguồn'}
                  </p>
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onCompleted?.();
                  }}
                  className="px-5 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold"
                >
                  Mở hồ sơ vừa chuyển
                </button>
              </div>
            </div>
          ) : (
            <>
              {errorMsg && (
                <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <span>{errorMsg}</span>
                </div>
              )}

              {/* Source Switcher */}
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setSourceTab('local')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    sourceTab === 'local'
                      ? 'border-[#176B57] bg-[#176B57]/5'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <HardDrive className="w-4 h-4 text-[#176B57]" />
                    Dữ liệu trên thiết bị này
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Tự động phát hiện từ LocalStorage trình duyệt
                  </p>
                </button>
                <button
                  type="button"
                  onClick={() => setSourceTab('json')}
                  className={`p-3 rounded-xl border text-left transition-colors ${
                    sourceTab === 'json'
                      ? 'border-[#176B57] bg-[#176B57]/5'
                      : 'border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-center gap-2 text-xs font-bold text-slate-900">
                    <FileJson className="w-4 h-4 text-[#176B57]" />
                    Nhập từ tệp JSON sao lưu
                  </div>
                  <p className="text-[11px] text-slate-500 mt-0.5">
                    Dùng khi đổi trình duyệt, đổi máy hoặc đổi tên miền
                  </p>
                </button>
              </div>

              {/* Source Summary */}
              {sourceTab === 'local' ? (
                <div className="p-4 rounded-xl bg-[#F3F6F5] border border-slate-200/80 space-y-3">
                  {legacyLocalSummary?.hasMeaningfulData ? (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="text-xs font-bold text-slate-900">
                            Hồ sơ cục bộ: {legacyLocalSummary.profileName}
                          </p>
                          <p className="text-[11px] text-slate-600 mt-0.5">
                            {legacyLocalSummary.diaryDaysCount} ngày nhật ký (
                            {legacyLocalSummary.diaryItemsCount} món) ·{' '}
                            {legacyLocalSummary.hydrationEntriesCount} bản ghi nước ·{' '}
                            {legacyLocalSummary.weightLogsCount} mốc cân nặng ·{' '}
                            {legacyLocalSummary.hasMealPlan
                              ? `Thực đơn ${legacyLocalSummary.mealPlanDaysCount} ngày`
                              : 'Chưa có thực đơn'}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={handleDownloadBackupJson}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-xs font-semibold text-slate-700"
                        >
                          <Download className="w-3.5 h-3.5 text-[#176B57]" />
                          Sao lưu JSON trước
                        </button>
                      </div>
                    </>
                  ) : (
                    <p className="text-xs text-slate-600">
                      Không phát hiện dữ liệu dinh dưỡng tùy chỉnh trên trình duyệt này. Bạn có thể
                      chuyển sang tab <strong>Nhập từ tệp JSON sao lưu</strong> nếu có tệp từ thiết
                      bị khác.
                    </p>
                  )}
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-[#F3F6F5] border border-slate-200/80 space-y-2.5">
                  <label className="block text-xs font-semibold text-slate-700">
                    Chọn tệp sao lưu `.json` đã xuất từ LYNA NUTRITION
                  </label>
                  <input
                    type="file"
                    accept="application/json,.json"
                    onChange={handleJsonFileUpload}
                    className="block w-full text-xs text-slate-600 file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-semibold file:bg-[#176B57] file:text-white hover:file:bg-[#135948]"
                  />
                  {jsonParseError && <p className="text-xs text-rose-600">{jsonParseError}</p>}
                  {jsonBundle && (
                    <p className="text-xs text-emerald-800 font-medium">
                      Tệp hợp lệ ({jsonFileName}): Hồ sơ {jsonBundle.profile.name} ·{' '}
                      {Object.keys(jsonBundle.diaries).length} ngày nhật ký ·{' '}
                      {jsonBundle.weightLogs.length} mốc cân nặng.
                    </p>
                  )}
                </div>
              )}

              {/* Destination selection */}
              <div className="space-y-3">
                <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Chọn hồ sơ nhận dữ liệu trên tài khoản
                </p>
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setTargetMode('new')}
                    className={`flex-1 py-2 px-3 rounded-xl border text-xs font-semibold ${
                      targetMode === 'new'
                        ? 'border-[#176B57] bg-[#176B57] text-white'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Tạo hồ sơ khách hàng mới
                  </button>
                  <button
                    type="button"
                    disabled={activeCustomers.length === 0}
                    onClick={() => setTargetMode('existing')}
                    className={`flex-1 py-2 px-3 rounded-xl border text-xs font-semibold disabled:opacity-40 ${
                      targetMode === 'existing'
                        ? 'border-[#176B57] bg-[#176B57] text-white'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Gộp vào khách hàng hiện có ({activeCustomers.length})
                  </button>
                </div>

                {targetMode === 'new' ? (
                  <div className="space-y-3 p-4 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Tên hồ sơ khách hàng mới <span className="text-rose-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={newCustomerName}
                        onChange={(e) => setNewCustomerName(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm"
                      />
                    </div>
                    {!hasSelf && (
                      <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={newIsSelf}
                          onChange={(e) => setNewIsSelf(e.target.checked)}
                          className="rounded border-slate-300 text-[#176B57]"
                        />
                        <span>Đánh dấu là hồ sơ dinh dưỡng của chính tôi</span>
                      </label>
                    )}
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={newConsentConfirmed}
                        onChange={(e) => setNewConsentConfirmed(e.target.checked)}
                        className="rounded border-slate-300 text-[#176B57]"
                      />
                      <span>Ghi nhận đã đồng ý xử lý dữ liệu dinh dưỡng cho hồ sơ này</span>
                    </label>
                  </div>
                ) : (
                  <div className="space-y-3 p-4 rounded-xl border border-slate-200">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        Chọn khách hàng nhận dữ liệu
                      </label>
                      <select
                        value={targetCustomerId}
                        onChange={(e) => setTargetCustomerId(e.target.value)}
                        className="w-full px-3 py-2 rounded-xl border border-slate-200 bg-white text-sm"
                      >
                        {activeCustomers.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.customerCode} · {c.fullName} {c.isSelf ? '(Bản thân)' : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overwriteProfile}
                        onChange={(e) => setOverwriteProfile(e.target.checked)}
                        className="rounded border-slate-300 text-[#176B57]"
                      />
                      <span>Cập nhật chỉ số cơ thể &amp; mục tiêu của khách hàng theo bản nguồn</span>
                    </label>
                    <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={overwriteMealPlan}
                        onChange={(e) => setOverwriteMealPlan(e.target.checked)}
                        className="rounded border-slate-300 text-[#176B57]"
                      />
                      <span>Thay thế thực đơn hiện có nếu tệp nguồn có thực đơn mới hơn</span>
                    </label>
                  </div>
                )}
              </div>

              {/* Explicit Confirmation */}
              <div className="p-3.5 rounded-xl bg-amber-50/70 border border-amber-200">
                <label className="flex items-start gap-2.5 text-xs text-amber-950 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={confirmChecked}
                    onChange={(e) => setConfirmChecked(e.target.checked)}
                    className="mt-0.5 rounded border-amber-400 text-[#176B57]"
                  />
                  <span className="leading-relaxed">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#176B57] inline mr-1" />
                    Tôi xác nhận chuyển dữ liệu đã chọn vào tài khoản trực tuyến. Hệ thống sẽ tự động
                    kiểm tra trùng lặp và <strong>không tự động xóa</strong> dữ liệu cũ trong
                    LocalStorage trên thiết bị này.
                  </span>
                </label>
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={onClose}
                  className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  Đóng
                </button>
                <button
                  type="button"
                  disabled={submitting || !activeIncomingBundle || !confirmChecked}
                  onClick={() => void handleMigrate()}
                  className="px-5 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-50"
                >
                  {submitting ? 'Đang chuyển dữ liệu...' : 'Xác nhận chuyển lên Supabase'}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
