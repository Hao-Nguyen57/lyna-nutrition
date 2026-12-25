import { BmiResult, SafetyEvaluation } from '../../types/nutrition';
import { UserProfile } from '../../types/user';

export function evaluateSafetyRules(
  profile: UserProfile,
  bmiInput: number | BmiResult
): SafetyEvaluation {
  const errors: string[] = [];
  const warnings: string[] = [];
  const notices: string[] = [];

  const bmiObj: BmiResult | null = typeof bmiInput === 'number' ? null : bmiInput;
  const bmiValue = typeof bmiInput === 'number' ? bmiInput : bmiInput.rawValue ?? bmiInput.value;

  if (!Number.isFinite(profile.heightCm) || profile.heightCm <= 0) {
    errors.push('Chiều cao phải lớn hơn 0 cm.');
  } else if (profile.heightCm < 80 || profile.heightCm > 230) {
    errors.push('Chiều cao nằm ngoài phạm vi hỗ trợ (80–230 cm).');
  }

  if (!Number.isFinite(profile.weightKg) || profile.weightKg <= 0) {
    errors.push('Cân nặng hiện tại phải lớn hơn 0 kg.');
  } else if (profile.weightKg < 10 || profile.weightKg > 250) {
    errors.push('Cân nặng hiện tại nằm ngoài phạm vi hỗ trợ (10–250 kg).');
  }

  if (!Number.isFinite(profile.targetWeightKg) || profile.targetWeightKg <= 0) {
    errors.push('Cân nặng mong muốn phải lớn hơn 0 kg.');
  } else if (profile.targetWeightKg < 10 || profile.targetWeightKg > 250) {
    errors.push('Cân nặng mong muốn nằm ngoài phạm vi hỗ trợ (10–250 kg).');
  }

  if (!Number.isFinite(profile.age) || profile.age < 3 || profile.age > 100) {
    errors.push('Tuổi phải nằm trong khoảng hợp lệ (3–100 tuổi).');
  }

  if (profile.ageExtraMonths !== null && profile.ageExtraMonths !== undefined) {
    if (
      !Number.isInteger(profile.ageExtraMonths) ||
      profile.ageExtraMonths < 0 ||
      profile.ageExtraMonths > 11
    ) {
      errors.push('Tháng tuổi bổ sung phải là số nguyên từ 0 đến 11.');
    }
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

  const isAdultTargetAge = profile.age >= 18 && profile.age <= 59;
  const isAdultBmiRange = profile.age >= 19;

  if (!isAdultTargetAge && errors.length === 0) {
    warnings.push(
      profile.age < 18
        ? 'Hồ sơ dưới 18 tuổi (từ 3–17 tuổi): bạn vẫn có thể truy cập đầy đủ các mục theo dõi, đề xuất Viện Dinh dưỡng VN 2025 và thực đơn tham khảo; mục tiêu năng lượng được giữ ở mức duy trì an toàn theo Bảng 5 VDD 2025 (không tự động tạo thâm hụt/thặng dư năng lượng) — vui lòng tham vấn bác sĩ hoặc chuyên gia dinh dưỡng trước khi áp dụng.'
        : 'Hồ sơ từ 60 tuổi trở lên: bạn vẫn có thể truy cập đầy đủ các mục theo dõi, đề xuất Viện Dinh dưỡng VN 2025 và thực đơn tham khảo; mục tiêu năng lượng được giữ ở mức duy trì an toàn — khuyến nghị tham vấn bác sĩ hoặc chuyên gia dinh dưỡng lâm sàng.'
    );
  }

  const isMaternalCondition =
    profile.specialCondition === 'pregnant' || profile.specialCondition === 'breastfeeding';
  if (isMaternalCondition && profile.biologicalSex !== 'female') {
    errors.push('Tình trạng mang thai hoặc cho con bú chỉ áp dụng cho giới tính sinh học Nữ.');
  }

  const hasSpecialCondition = profile.specialCondition !== 'none';
  if (hasSpecialCondition) {
    const conditionMessages: Record<string, string> = {
      pregnant:
        'Đối tượng phụ nữ đang mang thai: bạn vẫn có thể truy cập đầy đủ các mục theo dõi, đề xuất Viện Dinh dưỡng VN 2025 và thực đơn tham khảo; mục tiêu tăng/giảm cân tự động được khóa về mức duy trì kèm năng lượng cộng thêm theo tam cá nguyệt — vui lòng tham vấn bác sĩ sản khoa hoặc chuyên gia dinh dưỡng trước khi áp dụng.',
      breastfeeding:
        'Đối tượng phụ nữ đang cho con bú: bạn vẫn có thể truy cập đầy đủ các mục theo dõi, đề xuất Viện Dinh dưỡng VN 2025 và thực đơn tham khảo; mục tiêu tăng/giảm cân tự động được khóa về mức duy trì kèm năng lượng cộng thêm theo VDD 2025 — vui lòng tham vấn bác sĩ hoặc chuyên gia dinh dưỡng trước khi áp dụng.',
      medical_condition:
        'Đối tượng đặc biệt (Người có bệnh lý cần chế độ dinh dưỡng đặc biệt): Vui lòng tham vấn bác sĩ hoặc chuyên gia dinh dưỡng lâm sàng.',
      eating_disorder_risk:
        'Đối tượng đặc biệt (Người có nguy cơ hoặc tiền sử rối loạn ăn uống): Vui lòng tham vấn bác sĩ hoặc chuyên gia dinh dưỡng lâm sàng.',
    };
    warnings.push(
      conditionMessages[profile.specialCondition] ??
        'Đối tượng đặc biệt: Vui lòng tham vấn bác sĩ hoặc chuyên gia dinh dưỡng lâm sàng.'
    );
  }

  const isWeightLossGoal = profile.goal === 'lose_weight' || profile.goal === 'lose_fat';
  const isWeightGainGoal = profile.goal === 'gain_weight' || profile.goal === 'gain_muscle';

  let blockedByBmiRule = false;

  if (errors.length === 0 && isAdultBmiRange) {
    // Adult BMI thresholds (< 18.5 and >= 27.5) apply STRICTLY to adults >= 19 years old!
    if (isWeightLossGoal && bmiValue < 18.5) {
      blockedByBmiRule = true;
      warnings.push(
        `BMI hiện tại (${bmiValue.toFixed(1)} kg/m²) đang ở ngưỡng thiếu cân (<18.5). Hệ thống không khuyến nghị thâm hụt năng lượng giảm cân và tự động chuyển về mức duy trì an toàn.`
      );
    }

    if (isWeightGainGoal && bmiValue >= 27.5) {
      blockedByBmiRule = true;
      warnings.push(
        `BMI hiện tại (${bmiValue.toFixed(1)} kg/m²) đã ở ngưỡng nguy cơ cao theo tiêu chuẩn châu Á (>=27.5). Hệ thống không khuyến nghị thặng dư năng lượng tăng cân/tăng cơ và tự động chuyển về mức duy trì an toàn.`
      );
    }
  } else if (errors.length === 0 && profile.age === 18 && bmiObj?.pediatric?.status === 'evaluated') {
    // Age 18 uses WHO 2007 BMI-for-age (5–19y) rather than adult 18.5 / 27.5 cutoffs
    const pedCat = bmiObj.pediatric.category;
    if (isWeightLossGoal && (pedCat === 'thinness' || pedCat === 'severe_thinness')) {
      blockedByBmiRule = true;
      warnings.push(
        `BMI theo tuổi hiện tại (${bmiObj.value.toFixed(1)} kg/m², ${bmiObj.pediatric.categoryDetailLabel}) đang ở ngưỡng gầy còm. Hệ thống không khuyến nghị thâm hụt năng lượng giảm cân và tự động chuyển về mức duy trì an toàn.`
      );
    }
    if (isWeightGainGoal && pedCat === 'obese') {
      blockedByBmiRule = true;
      warnings.push(
        `BMI theo tuổi hiện tại (${bmiObj.value.toFixed(1)} kg/m², ${bmiObj.pediatric.categoryDetailLabel}) đang ở ngưỡng béo phì (> +2 SD). Hệ thống không khuyến nghị thặng dư năng lượng tăng cân/tăng cơ và tự động chuyển về mức duy trì an toàn.`
      );
    }
  }
  // For profile.age < 18: NEVER trigger adult < 18.5 or >= 27.5 BMI warnings; weight-change goals
  // are already safely locked to VDD 2025 Bảng 5 maintenance via `!isAdultTargetAge`.

  const blockWeightChangeGoal = !isAdultTargetAge || hasSpecialCondition || blockedByBmiRule;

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
