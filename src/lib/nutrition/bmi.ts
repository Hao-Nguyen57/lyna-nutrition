import { BmiResult } from '../../types/nutrition';

export function calculateBmi(weightKg: number, heightCm: number): BmiResult {
  if (weightKg <= 0 || heightCm <= 0) {
    throw new Error('Chiều cao và cân nặng phải lớn hơn 0 để tính BMI.');
  }

  const heightM = heightCm / 100;
  const rawBmi = weightKg / (heightM * heightM);
  const value = Math.round(rawBmi * 10) / 10;

  let globalCategory: BmiResult['globalCategory'] = 'normal';
  let globalLabel = 'Bình thường (18.5–24.9)';
  if (value < 18.5) {
    globalCategory = 'underweight';
    globalLabel = 'Thiếu cân (<18.5)';
  } else if (value < 25) {
    globalCategory = 'normal';
    globalLabel = 'Bình thường (18.5–24.9)';
  } else if (value < 30) {
    globalCategory = 'overweight';
    globalLabel = 'Thừa cân (25.0–29.9)';
  } else {
    globalCategory = 'obese';
    globalLabel = 'Béo phì (>=30.0)';
  }

  let asianCategory: BmiResult['asianCategory'] = 'normal';
  let asianLabel = 'Bình thường (18.5–22.9)';
  if (value < 18.5) {
    asianCategory = 'underweight';
    asianLabel = 'Thiếu cân (<18.5)';
  } else if (value < 23.0) {
    asianCategory = 'normal';
    asianLabel = 'Bình thường (18.5–22.9)';
  } else if (value < 27.5) {
    asianCategory = 'increased_risk';
    asianLabel = 'Tăng nguy cơ theo ngưỡng châu Á (23.0–27.4)';
  } else {
    asianCategory = 'high_risk';
    asianLabel = 'Nguy cơ cao theo ngưỡng châu Á (>=27.5)';
  }

  const round1 = (n: number) => Math.round(n * 10) / 10;

  return {
    value,
    globalCategory,
    globalLabel,
    asianCategory,
    asianLabel,
    healthyWeightRangeGlobalKg: {
      min: round1(18.5 * heightM * heightM),
      max: round1(24.9 * heightM * heightM),
    },
    healthyWeightRangeAsianKg: {
      min: round1(18.5 * heightM * heightM),
      max: round1(22.9 * heightM * heightM),
    },
  };
}
