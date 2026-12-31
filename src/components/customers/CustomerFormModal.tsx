import React, { useEffect, useState } from 'react';
import { AlertCircle, ShieldCheck, UserPlus, X } from 'lucide-react';
import { ACTIVITY_LEVELS } from '../../data/activityLevels';
import { NUTRITION_GOALS } from '../../data/goals';
import { DIETARY_PREFERENCE_OPTIONS } from '../../lib/diary/dietaryFilter';
import { computeAgeFromBirthDate } from '../../services/customerRepository';
import { CustomerFormInput, CustomerListItem } from '../../types/customer';
import {
  ActivityLevelId,
  BiologicalSex,
  NutritionGoalId,
  SpecialConditionId,
} from '../../types/user';

interface CustomerFormModalProps {
  open: boolean;
  editingCustomer?: CustomerListItem | null;
  defaultIsSelf?: boolean;
  defaultFullName?: string;
  hasExistingSelfProfile: boolean;
  onClose: () => void;
  onSubmit: (input: CustomerFormInput) => Promise<{ ok: boolean; error?: string }>;
}

export const CustomerFormModal: React.FC<CustomerFormModalProps> = ({
  open,
  editingCustomer,
  defaultIsSelf = false,
  defaultFullName = '',
  hasExistingSelfProfile,
  onClose,
  onSubmit,
}) => {
  const isEditing = Boolean(editingCustomer);
  const canToggleSelf = !hasExistingSelfProfile || Boolean(editingCustomer?.isSelf);

  const [fullName, setFullName] = useState('');
  const [isSelf, setIsSelf] = useState(false);
  const [phone, setPhone] = useState('');
  const [trackingStatus, setTrackingStatus] = useState<'active' | 'paused' | 'completed'>('active');
  const [birthDate, setBirthDate] = useState('');
  const [age, setAge] = useState<number>(30);
  const [ageExtraMonths, setAgeExtraMonths] = useState<string>('');
  const [biologicalSex, setBiologicalSex] = useState<BiologicalSex>('male');
  const [heightCm, setHeightCm] = useState<number>(168);
  const [weightKg, setWeightKg] = useState<number>(64);
  const [targetWeightKg, setTargetWeightKg] = useState<number>(64);
  const [activityLevel, setActivityLevel] = useState<ActivityLevelId>('moderate');
  const [workoutsPerWeek, setWorkoutsPerWeek] = useState<number>(3);
  const [goal, setGoal] = useState<NutritionGoalId>('maintain');
  const [specialCondition, setSpecialCondition] = useState<SpecialConditionId>('none');
  const [pregnancyTrimester, setPregnancyTrimester] = useState<1 | 2 | 3>(2);
  const [fluidOrElectrolyteRestriction, setFluidOrElectrolyteRestriction] = useState(false);
  const [dietaryPreferences, setDietaryPreferences] = useState<string[]>([]);
  const [notesSummary, setNotesSummary] = useState('');
  const [consentConfirmed, setConsentConfirmed] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (editingCustomer) {
      setFullName(editingCustomer.fullName);
      setIsSelf(editingCustomer.isSelf);
      setPhone(editingCustomer.phone ?? '');
      setTrackingStatus(
        editingCustomer.trackingStatus === 'archived'
          ? 'active'
          : editingCustomer.trackingStatus
      );
      setBirthDate(editingCustomer.birthDate ?? '');
      setAge(editingCustomer.age ?? 30);
      setAgeExtraMonths(
        editingCustomer.ageExtraMonths !== null && editingCustomer.ageExtraMonths !== undefined
          ? String(editingCustomer.ageExtraMonths)
          : ''
      );
      setBiologicalSex(editingCustomer.biologicalSex ?? 'male');
      setHeightCm(editingCustomer.heightCm ?? 168);
      setWeightKg(editingCustomer.weightKg ?? 64);
      setTargetWeightKg(editingCustomer.targetWeightKg ?? editingCustomer.weightKg ?? 64);
      setActivityLevel(editingCustomer.activityLevel ?? 'moderate');
      setWorkoutsPerWeek(3);
      setGoal(editingCustomer.goal ?? 'maintain');
      setSpecialCondition(editingCustomer.specialCondition ?? 'none');
      setPregnancyTrimester(2);
      setFluidOrElectrolyteRestriction(false);
      setDietaryPreferences(editingCustomer.dietaryPreferences ?? []);
      setNotesSummary(editingCustomer.notesSummary ?? '');
      setConsentConfirmed(editingCustomer.consentConfirmed);
    } else {
      setFullName(defaultIsSelf ? defaultFullName : '');
      setIsSelf(defaultIsSelf && canToggleSelf);
      setPhone('');
      setTrackingStatus('active');
      setBirthDate('');
      setAge(30);
      setAgeExtraMonths('');
      setBiologicalSex('male');
      setHeightCm(168);
      setWeightKg(64);
      setTargetWeightKg(64);
      setActivityLevel('moderate');
      setWorkoutsPerWeek(3);
      setGoal('maintain');
      setSpecialCondition('none');
      setPregnancyTrimester(2);
      setFluidOrElectrolyteRestriction(false);
      setDietaryPreferences([]);
      setNotesSummary('');
      setConsentConfirmed(true);
    }
  }, [open, editingCustomer, defaultIsSelf, defaultFullName, canToggleSelf]);

  if (!open) return null;

  const handleBirthDateChange = (val: string) => {
    setBirthDate(val);
    if (val) {
      const derived = computeAgeFromBirthDate(val);
      if (derived) {
        setAge(derived.age);
        setAgeExtraMonths(derived.ageExtraMonths !== null ? String(derived.ageExtraMonths) : '');
      }
    }
  };

  const toggleDietPref = (id: string) => {
    setDietaryPreferences((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!fullName.trim()) {
      setErrorMsg('Vui lòng nhập họ tên hoặc tên gợi nhớ của khách hàng.');
      return;
    }
    if (age < 3 || age > 100) {
      setErrorMsg('Tuổi áp dụng hỗ trợ từ 3 đến 100 tuổi.');
      return;
    }
    if (heightCm < 70 || heightCm > 240) {
      setErrorMsg('Chiều cao cần nằm trong khoảng 70 – 240 cm.');
      return;
    }
    if (weightKg < 10 || weightKg > 250) {
      setErrorMsg('Cân nặng cần nằm trong khoảng 10 – 250 kg.');
      return;
    }

    const parsedExtraMonths =
      age < 19 && ageExtraMonths.trim() !== ''
        ? Math.max(0, Math.min(11, parseInt(ageExtraMonths, 10) || 0))
        : null;

    setSubmitting(true);
    const res = await onSubmit({
      fullName: fullName.trim(),
      isSelf,
      phone: phone.trim() || null,
      notesSummary: notesSummary.trim() || null,
      trackingStatus,
      consentConfirmed,
      birthDate: birthDate || null,
      age,
      ageExtraMonths: parsedExtraMonths,
      biologicalSex,
      heightCm,
      weightKg,
      targetWeightKg: targetWeightKg || weightKg,
      activityLevel,
      workoutsPerWeek,
      goal,
      specialCondition:
        biologicalSex === 'male' &&
        (specialCondition === 'pregnant' || specialCondition === 'breastfeeding')
          ? 'none'
          : specialCondition,
      pregnancyTrimester: specialCondition === 'pregnant' ? pregnancyTrimester : undefined,
      fluidOrElectrolyteRestriction,
      dietaryPreferences,
      excludedFoodIds: editingCustomer?.excludedFoodIds ?? [],
    });
    setSubmitting(false);

    if (!res.ok) {
      setErrorMsg(res.error ?? 'Không thể lưu hồ sơ khách hàng.');
      return;
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-xs flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[90vh] bg-white rounded-2xl border border-slate-200 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-6 py-4 border-b border-slate-100 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-[#176B57]/10 text-[#176B57] flex items-center justify-center">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">
                {isEditing
                  ? `Chỉnh sửa khách hàng · ${editingCustomer?.customerCode}`
                  : defaultIsSelf
                    ? 'Tạo hồ sơ dinh dưỡng cho chính mình'
                    : 'Tạo hồ sơ khách hàng mới'}
              </h3>
              <p className="text-xs text-slate-500">
                {isEditing
                  ? 'Cập nhật thông tin hồ sơ độc lập cho khách hàng này.'
                  : 'Mã khách hàng (KH-xxxx) sẽ được cấp tự động khi lưu.'}
              </p>
            </div>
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

        <form onSubmit={handleSubmit} className="flex-1 overflow-y-auto p-6 space-y-5">
          {errorMsg && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-xs text-rose-700 flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Thông tin định danh */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              1. Thông tin nhận diện &amp; theo dõi
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Họ tên hoặc tên gợi nhớ <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  placeholder="Ví dụ: Chị Lan (giảm cân) hoặc Bé Minh 7 tuổi"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                />
              </div>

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
                  Trạng thái theo dõi
                </label>
                <select
                  value={trackingStatus}
                  onChange={(e) =>
                    setTrackingStatus(e.target.value as 'active' | 'paused' | 'completed')
                  }
                  className="w-full px-3.5 py-2.5 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
                >
                  <option value="active">Đang theo dõi</option>
                  <option value="paused">Tạm dừng</option>
                  <option value="completed">Đã hoàn thành mục tiêu</option>
                </select>
              </div>
            </div>

            {canToggleSelf && (
              <label className="inline-flex items-center gap-2 text-xs font-medium text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isSelf}
                  onChange={(e) => setIsSelf(e.target.checked)}
                  className="rounded border-slate-300 text-[#176B57] focus:ring-[#176B57]"
                />
                <span>Đây là hồ sơ dinh dưỡng của chính tôi</span>
              </label>
            )}
          </div>

          {/* Chỉ số nhân trắc */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              2. Chỉ số cơ thể &amp; mục tiêu
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <div className="col-span-2 sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Ngày sinh (tùy chọn)
                </label>
                <input
                  type="date"
                  value={birthDate}
                  onChange={(e) => handleBirthDateChange(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tuổi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  min={3}
                  max={100}
                  value={age}
                  onChange={(e) => setAge(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Giới tính <span className="text-rose-500">*</span>
                </label>
                <select
                  value={biologicalSex}
                  onChange={(e) => setBiologicalSex(e.target.value as BiologicalSex)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                >
                  <option value="male">Nam</option>
                  <option value="female">Nữ</option>
                </select>
              </div>

              {age < 19 && (
                <div className="col-span-2 sm:col-span-4">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Tháng tuổi lẻ (0–11, tùy chọn cho BMI trẻ em theo VDD / WHO)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={11}
                    value={ageExtraMonths}
                    onChange={(e) => setAgeExtraMonths(e.target.value)}
                    placeholder="Để trống nếu không nhập tháng lẻ"
                    className="w-full sm:w-56 px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Chiều cao (cm) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  step="0.5"
                  min={70}
                  max={240}
                  value={heightCm}
                  onChange={(e) => setHeightCm(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Cân nặng (kg) <span className="text-rose-500">*</span>
                </label>
                <input
                  type="number"
                  required
                  step="0.1"
                  min={10}
                  max={250}
                  value={weightKg}
                  onChange={(e) => setWeightKg(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mục tiêu (kg)
                </label>
                <input
                  type="number"
                  step="0.1"
                  min={10}
                  max={250}
                  value={targetWeightKg}
                  onChange={(e) => setTargetWeightKg(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Buổi tập/tuần
                </label>
                <input
                  type="number"
                  min={0}
                  max={14}
                  value={workoutsPerWeek}
                  onChange={(e) => setWorkoutsPerWeek(Number(e.target.value))}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                />
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mức độ vận động
                </label>
                <select
                  value={activityLevel}
                  onChange={(e) => setActivityLevel(e.target.value as ActivityLevelId)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                >
                  {ACTIVITY_LEVELS.map((lv) => (
                    <option key={lv.id} value={lv.id}>
                      {lv.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Mục tiêu dinh dưỡng
                </label>
                <select
                  value={goal}
                  onChange={(e) => setGoal(e.target.value as NutritionGoalId)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                >
                  {NUTRITION_GOALS.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.label}
                    </option>
                  ))}
                </select>
              </div>

              <div className="col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Tình trạng sinh lý / lưu ý y khoa
                </label>
                <select
                  value={specialCondition}
                  onChange={(e) => setSpecialCondition(e.target.value as SpecialConditionId)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
                >
                  <option value="none">Bình thường</option>
                  {biologicalSex === 'female' && <option value="pregnant">Đang mang thai</option>}
                  {biologicalSex === 'female' && <option value="breastfeeding">Đang cho con bú</option>}
                  <option value="medical_condition">Bệnh lý cần giám sát y khoa</option>
                  <option value="eating_disorder_risk">Nguy cơ rối loạn ăn uống</option>
                </select>
              </div>

              {biologicalSex === 'female' && specialCondition === 'pregnant' && (
                <div className="col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Giai đoạn thai kỳ
                  </label>
                  <select
                    value={pregnancyTrimester}
                    onChange={(e) => setPregnancyTrimester(Number(e.target.value) as 1 | 2 | 3)}
                    className="w-full px-3 py-2 rounded-xl border border-slate-200 text-sm bg-white"
                  >
                    <option value={1}>3 tháng đầu</option>
                    <option value={2}>3 tháng giữa</option>
                    <option value={3}>3 tháng cuối</option>
                  </select>
                </div>
              )}
            </div>
          </div>

          {/* Chế độ ăn & Dị ứng */}
          <div className="space-y-2.5 pt-2 border-t border-slate-100">
            <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
              3. Chế độ ăn &amp; Dị ứng thực phẩm
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {DIETARY_PREFERENCE_OPTIONS.map((opt) => {
                const checked = dietaryPreferences.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className={`flex items-start gap-2 p-2.5 rounded-xl border text-xs cursor-pointer transition-colors ${
                      checked
                        ? 'bg-[#176B57]/5 border-[#176B57] text-slate-900'
                        : 'bg-white border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleDietPref(opt.id)}
                      className="mt-0.5 rounded border-slate-300 text-[#176B57] focus:ring-[#176B57]"
                    />
                    <span className="font-medium">{opt.label}</span>
                  </label>
                );
              })}
            </div>
            <label className="flex items-center gap-2 text-xs text-slate-600 pt-1 cursor-pointer">
              <input
                type="checkbox"
                checked={fluidOrElectrolyteRestriction}
                onChange={(e) => setFluidOrElectrolyteRestriction(e.target.checked)}
                className="rounded border-slate-300 text-[#176B57]"
              />
              <span>Có chỉ định hạn chế nước hoặc điện giải (tắt mốc tự động vi chất &amp; nước)</span>
            </label>
          </div>

          {/* Ghi chú & Đồng ý xử lý dữ liệu */}
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1">
                Ghi chú tổng quan (tùy chọn)
              </label>
              <textarea
                rows={2}
                value={notesSummary}
                onChange={(e) => setNotesSummary(e.target.value)}
                placeholder="Ghi chú ngắn về thói quen ăn uống, lịch sinh hoạt hoặc mục tiêu tư vấn..."
                className="w-full px-3.5 py-2 rounded-xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30"
              />
            </div>

            <div className="p-3.5 rounded-xl bg-[#F3F6F5] border border-slate-200/80">
              <label className="flex items-start gap-2.5 text-xs text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={consentConfirmed}
                  onChange={(e) => setConsentConfirmed(e.target.checked)}
                  className="mt-0.5 rounded border-slate-300 text-[#176B57] focus:ring-[#176B57]"
                />
                <span className="leading-relaxed">
                  <strong className="text-slate-900 inline-flex items-center gap-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-[#176B57]" />
                    Xác nhận đồng ý xử lý dữ liệu dinh dưỡng:
                  </strong>{' '}
                  {isSelf
                    ? 'Tôi đồng ý lưu trữ và đồng bộ dữ liệu hồ sơ dinh dưỡng của mình trên tài khoản LYNA NUTRITION.'
                    : 'Tôi xác nhận khách hàng đã được thông báo và đồng ý lưu trữ dữ liệu dinh dưỡng phục vụ theo dõi tư vấn.'}
                </span>
              </label>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-100 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-50"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-5 py-2.5 rounded-xl bg-[#176B57] hover:bg-[#135948] text-white text-xs font-semibold disabled:opacity-50"
            >
              {submitting ? 'Đang lưu...' : isEditing ? 'Lưu thay đổi' : 'Tạo hồ sơ khách hàng'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
