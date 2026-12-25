import React from 'react';
import { RotateCcw, ShieldCheck } from 'lucide-react';
import { ACTIVITY_LEVELS } from '../../data/activityLevels';
import { GOAL_COMPARISON_NOTES, NUTRITION_GOALS } from '../../data/goals';
import {
  calculateCompletedMonthsFromBirthDate,
  resolveAgeInMonths,
} from '../../lib/nutrition/bmi';
import {
  ActivityLevelId,
  BiologicalSex,
  NutritionGoalId,
  SpecialConditionId,
  UserProfile,
} from '../../types/user';
import { NutritionPlanSummary } from '../../types/nutrition';
import { WeightChangeRateSelector } from '../nutrition/WeightChangeRateSelector';

interface ProfileFormProps {
  profile: UserProfile;
  plan?: NutritionPlanSummary;
  betweenBasicAndActivity?: React.ReactNode;
  onChange: (patch: Partial<UserProfile>) => void;
  onReset: () => void;
}

export const ProfileForm: React.FC<ProfileFormProps> = ({
  profile,
  plan,
  betweenBasicAndActivity,
  onChange,
  onReset,
}) => {
  return (
    <div className="space-y-6">
      {/* Section 1: Basic Info */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Thông tin cá nhân & Chỉ số cơ thể
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Dữ liệu được lưu tự động trên trình duyệt và cập nhật kết quả ngay lập tức.
            </p>
          </div>
          <button
            type="button"
            onClick={onReset}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50 hover:text-slate-900 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Đặt lại mặc định
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Tên người dùng
            </label>
            <input
              type="text"
              value={profile.name}
              onChange={(e) => onChange({ name: e.target.value })}
              placeholder="Nhập tên của bạn"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Tuổi (3–100 tuổi; khuyến nghị chuẩn trưởng thành 18–59 tuổi)
            </label>
            <input
              type="number"
              min={3}
              max={100}
              value={profile.age || ''}
              onChange={(e) => {
                const nextAge = Number(e.target.value);
                const patch: Partial<UserProfile> = {
                  age: nextAge,
                  birthDate: null,
                };
                if (!Number.isFinite(nextAge) || nextAge >= 19) {
                  patch.ageExtraMonths = null;
                }
                onChange(patch);
              }}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            />
          </div>

          {Number.isFinite(profile.age) && profile.age >= 3 && profile.age < 19 && (
            <div>
              <label
                htmlFor="profile-age-extra-months"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Tháng tuổi bổ sung (0–11 tháng · dùng cho BMI trẻ em)
              </label>
              <select
                id="profile-age-extra-months"
                data-testid="profile-age-extra-months-select"
                value={
                  profile.ageExtraMonths !== null && profile.ageExtraMonths !== undefined
                    ? String(profile.ageExtraMonths)
                    : ''
                }
                onChange={(e) => {
                  const val = e.target.value;
                  onChange({
                    ageExtraMonths: val === '' ? null : Number(val),
                    birthDate: null,
                  });
                }}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
              >
                <option value="">— Chưa chọn tháng tuổi —</option>
                {Array.from({ length: 12 }, (_, m) => (
                  <option key={m} value={String(m)}>
                    {m} tháng (Tổng {Math.floor(profile.age) * 12 + m} tháng)
                  </option>
                ))}
              </select>
              {(() => {
                const totalM = resolveAgeInMonths({
                  age: profile.age,
                  ageExtraMonths: profile.ageExtraMonths,
                  birthDate: profile.birthDate,
                });
                return totalM !== null ? (
                  <p className="text-[11px] text-[#176B57] mt-1 font-medium">
                    Đang đối chiếu BMI theo tuổi: {totalM} tháng ({profile.biologicalSex === 'male' ? 'Nam' : 'Nữ'}).
                  </p>
                ) : (
                  <p className="text-[11px] text-[#9c6d1b] mt-1">
                    Chọn tháng tuổi (0–11) hoặc ngày sinh để phân loại chính xác BMI theo tuổi &amp; giới tính.
                  </p>
                );
              })()}
            </div>
          )}

          {Number.isFinite(profile.age) && profile.age >= 3 && profile.age < 19 && (
            <div>
              <label
                htmlFor="profile-birth-date"
                className="block text-xs font-medium text-slate-700 mb-1.5"
              >
                Ngày sinh (tùy chọn — tự tính tháng tuổi)
              </label>
              <input
                id="profile-birth-date"
                data-testid="profile-birth-date-input"
                type="date"
                value={profile.birthDate ?? ''}
                onChange={(e) => {
                  const rawDob = e.target.value;
                  if (!rawDob) {
                    onChange({ birthDate: null });
                    return;
                  }
                  const computedMonths = calculateCompletedMonthsFromBirthDate(rawDob);
                  if (computedMonths !== null && computedMonths >= 36 && computedMonths <= 100 * 12) {
                    onChange({
                      birthDate: rawDob,
                      age: Math.floor(computedMonths / 12),
                      ageExtraMonths: computedMonths % 12,
                    });
                  } else {
                    onChange({ birthDate: rawDob });
                  }
                }}
                className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
              />
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Giới tính sinh học (dùng cho công thức REE)
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  { id: 'male', label: 'Nam' },
                  { id: 'female', label: 'Nữ' },
                ] as Array<{ id: BiologicalSex; label: string }>
              ).map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    const patch: Partial<UserProfile> = { biologicalSex: item.id };
                    if (
                      item.id !== 'female' &&
                      (profile.specialCondition === 'pregnant' ||
                        profile.specialCondition === 'breastfeeding')
                    ) {
                      patch.specialCondition = 'none';
                      patch.pregnancyTrimester = undefined;
                    }
                    onChange(patch);
                  }}
                  className={`py-2.5 px-3 rounded-xl text-sm font-medium border transition-colors ${
                    profile.biologicalSex === item.id
                      ? 'bg-[#176B57] text-white border-[#176B57]'
                      : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Chiều cao (cm)
            </label>
            <input
              type="number"
              min={80}
              max={230}
              value={profile.heightCm || ''}
              onChange={(e) => onChange({ heightCm: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Cân nặng hiện tại (kg)
            </label>
            <input
              type="number"
              step="0.1"
              min={10}
              max={250}
              value={profile.weightKg || ''}
              onChange={(e) => onChange({ weightKg: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Cân nặng mong muốn (kg)
            </label>
            <input
              type="number"
              step="0.1"
              min={10}
              max={250}
              value={profile.targetWeightKg || ''}
              onChange={(e) => onChange({ targetWeightKg: Number(e.target.value) })}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Tỷ lệ mỡ cơ thể (%) – không bắt buộc
            </label>
            <input
              type="number"
              step="0.5"
              min={3}
              max={65}
              value={profile.bodyFatPercent ?? ''}
              onChange={(e) =>
                onChange({
                  bodyFatPercent: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              placeholder="Ví dụ: 18"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Vòng eo (cm) – không bắt buộc
            </label>
            <input
              type="number"
              step="0.5"
              min={40}
              max={200}
              value={profile.waistCm ?? ''}
              onChange={(e) =>
                onChange({
                  waistCm: e.target.value === '' ? null : Number(e.target.value),
                })
              }
              placeholder="Ví dụ: 78"
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Số buổi tập luyện mỗi tuần
            </label>
            <input
              type="number"
              min={0}
              max={14}
              value={profile.workoutsPerWeek}
              onChange={(e) =>
                onChange({ workoutsPerWeek: Math.max(0, Math.min(14, Number(e.target.value))) })
              }
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Số bữa ăn mỗi ngày
            </label>
            <select
              value={profile.mealsPerDay}
              onChange={(e) =>
                onChange({
                  mealsPerDay: Number(e.target.value) as 3 | 4 | 5 | 6,
                  mealEnergyPercentages: null,
                })
              }
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            >
              <option value={3}>3 bữa / ngày</option>
              <option value={4}>4 bữa / ngày</option>
              <option value={5}>5 bữa / ngày</option>
              <option value={6}>6 bữa / ngày</option>
            </select>
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-medium text-slate-700 mb-1.5">
              Tình trạng sức khỏe đặc biệt (Sàng lọc an toàn)
            </label>
            <select
              value={
                profile.biologicalSex !== 'female' &&
                (profile.specialCondition === 'pregnant' ||
                  profile.specialCondition === 'breastfeeding')
                  ? 'none'
                  : profile.specialCondition
              }
              onChange={(e) => {
                const nextCondition = e.target.value as SpecialConditionId;
                onChange({
                  specialCondition: nextCondition,
                  ...(nextCondition === 'pregnant' && !profile.pregnancyTrimester
                    ? { pregnancyTrimester: 2 }
                    : nextCondition !== 'pregnant'
                    ? { pregnancyTrimester: undefined }
                    : {}),
                });
              }}
              className="w-full rounded-xl border border-slate-200 px-3.5 py-2.5 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#176B57]/30 focus:border-[#176B57]"
            >
              <option value="none">Khỏe mạnh (Không có yếu tố bệnh lý đặc biệt)</option>
              {profile.biologicalSex === 'female' && (
                <>
                  <option value="pregnant">Phụ nữ đang mang thai</option>
                  <option value="breastfeeding">Phụ nữ đang cho con bú</option>
                </>
              )}
              <option value="medical_condition">Có bệnh lý cần chế độ dinh dưỡng đặc biệt</option>
              <option value="eating_disorder_risk">Có nguy cơ / tiền sử rối loạn ăn uống</option>
            </select>
            {profile.biologicalSex !== 'female' && (
              <p className="text-[11px] text-slate-500 mt-1">
                Tùy chọn mang thai hoặc cho con bú chỉ áp dụng khi giới tính sinh học là Nữ.
              </p>
            )}
          </div>

          {profile.biologicalSex === 'female' && profile.specialCondition === 'pregnant' && (
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-slate-700 mb-1.5">
                Giai đoạn thai kỳ (áp dụng đề xuất tham khảo Viện Dinh dưỡng VN 2025)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {(
                  [
                    { id: 1, label: '3 tháng đầu' },
                    { id: 2, label: '3 tháng giữa' },
                    { id: 3, label: '3 tháng cuối' },
                  ] as const
                ).map((tri) => {
                  const active = (profile.pregnancyTrimester ?? 2) === tri.id;
                  return (
                    <button
                      key={tri.id}
                      type="button"
                      onClick={() => onChange({ pregnancyTrimester: tri.id })}
                      className={`py-2 px-3 rounded-xl text-xs font-semibold border transition-colors ${
                        active
                          ? 'bg-[#176B57] text-white border-[#176B57]'
                          : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                      }`}
                    >
                      {tri.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="sm:col-span-2">
            <label className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-[#F3F6F5]/60 p-3 cursor-pointer">
              <input
                type="checkbox"
                checked={Boolean(profile.fluidOrElectrolyteRestriction)}
                onChange={(e) =>
                  onChange({ fluidOrElectrolyteRestriction: e.target.checked })
                }
                className="mt-0.5 rounded border-slate-300 text-[#176B57]"
              />
              <span className="text-xs text-slate-700 leading-relaxed">
                <strong className="text-slate-900 block">
                  Có chỉ định y tế hạn chế nước hoặc điện giải (natri, kali)
                </strong>
                Khi bật, bạn vẫn ghi nhận nhật ký và xem tổng đã ghi bình thường, nhưng hệ thống sẽ tắt mốc tự động và gợi ý tự động cho nước uống & vi chất để tuân thủ chỉ định bác sĩ.
              </span>
            </label>
          </div>
        </div>
      </div>

      {betweenBasicAndActivity}

      {/* Section 2: 5 Activity Levels */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-1">
          Mức độ vận động hằng ngày (5 cấp độ)
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Chọn cấp độ phản ánh đúng nhất thói quen sinh hoạt và vận động của bạn.
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {ACTIVITY_LEVELS.map((level) => {
            const active = profile.activityLevel === level.id;
            return (
              <button
                key={level.id}
                type="button"
                onClick={() => onChange({ activityLevel: level.id as ActivityLevelId })}
                className={`text-left rounded-2xl border p-4 transition-all ${
                  active
                    ? 'border-[#176B57] bg-[#176B57]/5 ring-1 ring-[#176B57]'
                    : 'border-slate-200 hover:border-[#72B5A0]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{level.label}</span>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                    x{level.factor}
                  </span>
                </div>
                <p className="text-xs text-slate-600 mt-1.5">{level.shortDesc}</p>
                <p className="text-[11px] text-slate-500 mt-1">{level.examples}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Section 3: 5 Nutrition Goals */}
      <div className="bg-white rounded-2xl border border-slate-200/80 p-5 sm:p-6">
        <h2 className="text-base font-semibold text-slate-900 mb-1">
          Mục tiêu dinh dưỡng cá nhân (5 mục tiêu)
        </h2>
        <p className="text-xs text-slate-500 mb-4">
          Hệ thống tự động điều chỉnh năng lượng và tỷ lệ Macro phù hợp với từng mục tiêu.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {NUTRITION_GOALS.map((g) => {
            const active = profile.goal === g.id;
            return (
              <button
                key={g.id}
                type="button"
                onClick={() =>
                  onChange({
                    goal: g.id as NutritionGoalId,
                    macroOverride: null,
                    ...(g.id === 'maintain' ? { weightChangeRateKgPerWeek: null } : {}),
                  })
                }
                className={`text-left rounded-2xl border p-4 transition-all ${
                  active
                    ? 'border-[#176B57] bg-[#176B57]/5 ring-1 ring-[#176B57]'
                    : 'border-slate-200 hover:border-[#72B5A0]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">{g.label}</span>
                  {active && <ShieldCheck className="w-4 h-4 text-[#176B57] shrink-0" />}
                </div>
                <p className="text-xs font-medium text-[#176B57] mt-1">{g.shortDesc}</p>
                <p className="text-xs text-slate-500 mt-1.5 leading-relaxed">{g.detail}</p>
              </button>
            );
          })}
        </div>

        {/* Weight-change pace selector (0.25 / 0.5 / 0.75 kg/week) */}
        {profile.goal !== 'maintain' && (
          <WeightChangeRateSelector
            goal={profile.goal}
            selectedRate={profile.weightChangeRateKgPerWeek}
            tdeeKcal={plan?.tdee.kcal ?? 2000}
            energyResult={plan?.energy}
            onChangeRate={(weightChangeRateKgPerWeek) =>
              onChange({ weightChangeRateKgPerWeek })
            }
          />
        )}

        {/* Comparison explanation */}
        <div className="mt-5 grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-slate-100">
          {GOAL_COMPARISON_NOTES.map((note) => (
            <div key={note.title} className="rounded-xl bg-[#F3F6F5] p-4">
              <h4 className="text-xs font-semibold uppercase tracking-wider text-[#176B57] mb-2">
                {note.title}
              </h4>
              <ul className="text-xs text-slate-600 space-y-1.5 list-disc pl-4">
                {note.points.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
