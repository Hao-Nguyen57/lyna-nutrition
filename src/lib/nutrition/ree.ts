import { ReeResult } from '../../types/nutrition';
import { BiologicalSex } from '../../types/user';

/**
 * Ước tính Năng lượng lúc nghỉ (BMR / REE) phân tách theo độ tuổi:
 *
 * 1. Trẻ em & vị thành niên (< 18 tuổi) — Công thức Schofield (1985) / FAO/WHO/UNU (2004), Table 5.2:
 *    - 0–2 tuổi:  Nam 59.512 × W - 30.4   | Nữ 58.317 × W - 31.1
 *    - 3–9 tuổi:  Nam 22.706 × W + 504.3  | Nữ 20.315 × W + 485.9
 *    - 10–17 tuổi: Nam 17.686 × W + 658.2 | Nữ 13.384 × W + 692.6
 *    (Không áp dụng Mifflin–St Jeor người lớn cho hồ sơ < 18 tuổi.)
 *
 * 2. Người trưởng thành (≥ 18 tuổi) — Công thức Mifflin–St Jeor (1990):
 *    - Nam: (10 × cân nặng kg) + (6.25 × chiều cao cm) - (5 × tuổi) + 5
 *    - Nữ:  (10 × cân nặng kg) + (6.25 × chiều cao cm) - (5 × tuổi) - 161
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

  if (age < 18) {
    let rawBmr: number;
    let equationDetail: string;

    if (age < 3) {
      if (biologicalSex === 'male') {
        rawBmr = 59.512 * weightKg - 30.4;
        equationDetail = 'Nam < 3 tuổi: 59,512 × cân nặng (kg) − 30,4';
      } else {
        rawBmr = 58.317 * weightKg - 31.1;
        equationDetail = 'Nữ < 3 tuổi: 58,317 × cân nặng (kg) − 31,1';
      }
    } else if (age < 10) {
      if (biologicalSex === 'male') {
        rawBmr = 22.706 * weightKg + 504.3;
        equationDetail = 'Nam 3–9 tuổi: 22,706 × cân nặng (kg) + 504,3';
      } else {
        rawBmr = 20.315 * weightKg + 485.9;
        equationDetail = 'Nữ 3–9 tuổi: 20,315 × cân nặng (kg) + 485,9';
      }
    } else {
      if (biologicalSex === 'male') {
        rawBmr = 17.686 * weightKg + 658.2;
        equationDetail = 'Nam 10–17 tuổi: 17,686 × cân nặng (kg) + 658,2';
      } else {
        rawBmr = 13.384 * weightKg + 692.6;
        equationDetail = 'Nữ 10–17 tuổi: 13,384 × cân nặng (kg) + 692,6';
      }
    }

    return {
      kcal: Math.max(1, Math.round(rawBmr)),
      formulaName: 'Schofield / FAO/WHO/UNU (2004)',
      sourceLabel: 'FAO/WHO/UNU (2004)',
      referenceId: 'fao-who-unu-schofield-2004',
      equationDetail,
    };
  }

  const sexConstant = biologicalSex === 'male' ? 5 : -161;
  const rawRee = 10 * weightKg + 6.25 * heightCm - 5 * age + sexConstant;

  return {
    kcal: Math.round(rawRee),
    formulaName: 'Mifflin–St Jeor (1990)',
    sourceLabel: 'Mifflin–St Jeor (1990)',
    referenceId: 'mifflin-st-jeor-1990',
    equationDetail:
      biologicalSex === 'male'
        ? 'Nam ≥ 18 tuổi: 10 × kg + 6,25 × cm − 5 × tuổi + 5'
        : 'Nữ ≥ 18 tuổi: 10 × kg + 6,25 × cm − 5 × tuổi − 161',
  };
}
