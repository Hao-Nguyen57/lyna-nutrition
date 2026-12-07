import { SafetyEvaluation } from '../../types/nutrition';
import { UserProfile } from '../../types/user';

export function evaluateSafetyRules(profile: UserProfile, bmiValue: number): SafetyEvaluation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const notices: string[] = [];

  if (!Number.isFinite(profile.heightCm) || profile.heightCm <= 0) {
    errors.push('Chiều cao phải lớn hơn 0 cm.');
  } else if (profile.heightCm < 120 || profile.heightCm > 230) {
    errors.push('Chiều cao nằm ngoài phạm vi hỗ trợ (120–230 cm).');
  }

  if (!Number.isFinite(profile.weightKg) || profile.weightKg <= 0) {
    errors.push('Cân nặng hiện tại phải lớn hơn 0 kg.');
  } else if (profile.weightKg < 30 || profile.weightKg > 250) {
    errors.push('Cân nặng hiện tại nằm ngoài phạm vi hỗ trợ (30–250 kg).');
  }

  if (!Number.isFinite(profile.targetWeightKg) || profile.targetWeightKg <= 0) {
    errors.push('Cân nặng mong muốn phải lớn hơn 0 kg.');
  } else if (profile.targetWeightKg < 30 || profile.targetWeightKg > 250) {
    errors.push('Cân nặng mong muốn nằm ngoài phạm vi hỗ trợ (30–250 kg).');
  }

  if (!Number.isFinite(profile.age) || profile.age < 10 || profile.age > 100) {
    errors.push('Tuổi phải nằm trong khoảng hợp lệ (10–100 tuổi).');
  }

  if (profile.bodyFatPercent !== null && profile.bodyFatPercent !== undefined) {
    if (profile.bodyFatPercent < 3 || profile.bodyFatPercent > 65) {
      errors.push('Tỷ lệ mỡ cơ thể cần nằm trong khoảng 3–65%.');
    }
  }

  if (profile.waistCm !== null && profile.waistCm !== undefined) {
    if (profile.waistCm < 40 || profile.waistCm > 200) {
      errors.push('Số đo vòng eo cần nằm trong khoảng 40–200 cm.');
    }
  }

  const isAdultTargetAge = profile.age >= 19 && profile.age <= 59;
  if (!isAdultTargetAge && errors.length === 0) {
    warnings.push(
      'Phiên bản MVP này ưu tiên người trưởng thành khỏe mạnh từ 19–59 tuổi. Với độ tuổi ngoài khoảng này, hệ thống không tự động áp dụng chế độ tăng/giảm cân.'
    );
  }

  const hasSpecialCondition = profile.specialCondition !== 'none';
  if (hasSpecialCondition) {
    const conditionLabels: Record<string, string> = {
      pregnant: 'Phụ nữ mang thai',
      breastfeeding: 'Phụ nữ đang cho con bú',
      medical_condition: 'Người có bệnh lý cần chế độ dinh dưỡng đặc biệt',
      eating_disorder_risk: 'Người có nguy cơ hoặc tiền sử rối loạn ăn uống',
    };
    warnings.push(
      `Đối tượng đặc biệt (${conditionLabels[profile.specialCondition]}): Hệ thống không tự động đề xuất chế độ tăng/giảm cân. Vui lòng tham vấn bác sĩ hoặc chuyên gia dinh dưỡng lâm sàng.`
    );
  }

  const isWeightLossGoal = profile.goal === 'lose_weight' || profile.goal === 'lose_fat';
  const isWeightGainGoal = profile.goal === 'gain_weight';

  if (errors.length === 0 && isWeightLossGoal && bmiValue < 18.5) {
    warnings.push(
      `BMI hiện tại (${bmiValue.toFixed(1)} kg/m²) đang ở ngưỡng thiếu cân (<18.5). Hệ thống không khuyến nghị thâm hụt năng lượng giảm cân và tự động chuyển về mức duy trì an toàn.`
    );
  }

  if (errors.length === 0 && isWeightGainGoal && bmiValue >= 27.5) {
    warnings.push(
      `BMI hiện tại (${bmiValue.toFixed(1)} kg/m²) đã ở ngưỡng nguy cơ cao theo tiêu chuẩn châu Á (>=27.5). Hệ thống không khuyến nghị thặng dư năng lượng tăng cân.`
    );
  }

  const blockWeightChangeGoal =
    !isAdultTargetAge ||
    hasSpecialCondition ||
    (isWeightLossGoal && bmiValue < 18.5) ||
    (isWeightGainGoal && bmiValue >= 27.5);

  notices.push(
    'Các chỉ số và khẩu phần chỉ mang tính tham khảo khoa học, không thay thế chẩn đoán y khoa.'
  );

  return {
    isValidInput: errors.length === 0,
    isAdultTargetAge,
    requiresMedicalSupervision: hasSpecialCondition || !isAdultTargetAge,
    blockWeightChangeGoal,
    errors,
    warnings,
    notices,
  };
}
