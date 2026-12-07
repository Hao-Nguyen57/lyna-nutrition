import { ReeResult } from '../../types/nutrition';
import { BiologicalSex } from '../../types/user';

/**
 * Công thức Mifflin–St Jeor (1990) ước tính Năng lượng tiêu hao khi nghỉ (REE).
 * Nam: (10 × cân nặng kg) + (6.25 × chiều cao cm) - (5 × tuổi) + 5
 * Nữ:  (10 × cân nặng kg) + (6.25 × chiều cao cm) - (5 × tuổi) - 161
 */
export function calculateRee(
  weightKg: number,
  heightCm: number,
  age: number,
  biologicalSex: BiologicalSex
): ReeResult {
  if (weightKg <= 0 || heightCm <= 0 || age <= 0) {
    throw new Error('Thông số cân nặng, chiều cao và tuổi phải lớn hơn 0.');
  }

  const sexConstant = biologicalSex === 'male' ? 5 : -161;
  const rawRee = 10 * weightKg + 6.25 * heightCm - 5 * age + sexConstant;

  return {
    kcal: Math.round(rawRee),
    formulaName: 'Mifflin–St Jeor (1990)',
    referenceId: 'mifflin-st-jeor-1990',
  };
}
