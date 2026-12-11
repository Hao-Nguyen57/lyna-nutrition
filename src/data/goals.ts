import {
  NutritionGoalId,
  NutritionGoalOption,
  WeightChangeRateKgPerWeek,
  WeightChangeRateOption,
} from '../types/user';

export const NUTRITION_GOALS: NutritionGoalOption[] = [
  {
    id: 'maintain',
    label: 'Duy trì cân nặng',
    shortDesc: 'Cân bằng năng lượng nạp vào và tiêu hao (TDEE).',
    detail: 'Phù hợp để giữ ổn định thể trạng hiện tại, tối ưu sức khỏe chuyển hóa và chất lượng khẩu phần.',
  },
  {
    id: 'gain_weight',
    label: 'Tăng cân',
    shortDesc: 'Thặng dư năng lượng vừa phải (+12% đến +15% TDEE).',
    detail: 'Giúp tăng tổng khối lượng cơ thể cho người gầy hoặc thiếu cân thông qua khẩu phần giàu năng lượng lành mạnh.',
  },
  {
    id: 'lose_weight',
    label: 'Giảm cân',
    shortDesc: 'Thâm hụt năng lượng vừa phải (-15% đến -18% TDEE).',
    detail: 'Giúp giảm tổng trọng lượng cơ thể một cách an toàn, tránh cắt giảm calo cực đoan.',
  },
  {
    id: 'gain_muscle',
    label: 'Tăng cơ',
    shortDesc: 'Thặng dư năng lượng nhẹ (+10% TDEE) kèm Protein cao.',
    detail: 'Ưu tiên tổng hợp khối cơ nạc khi kết hợp tập kháng lực, hạn chế tích lũy mỡ thừa quá mức.',
  },
  {
    id: 'lose_fat',
    label: 'Giảm mỡ, bảo toàn cơ',
    shortDesc: 'Thâm hụt nhẹ (-12% đến -15% TDEE) kèm Protein cao.',
    detail: 'Tập trung giảm mô mỡ nhưng vẫn duy trì khối lượng cơ bắp nhờ mức đạm tối ưu (1.6–2.0 g/kg).',
  },
];

export const WEIGHT_LOSS_RATE_OPTIONS: WeightChangeRateOption[] = [
  {
    rateKgPerWeek: 0.25,
    direction: 'loss',
    label: 'Giảm nhẹ · 0,25 kg/tuần',
    shortLabel: '0,25 kg/tuần',
    deltaKcalPerDay: -250,
    description: 'Thâm hụt nhẹ (~ -250 kcal/ngày), dễ duy trì lâu dài và bảo toàn khối cơ tốt.',
  },
  {
    rateKgPerWeek: 0.5,
    direction: 'loss',
    label: 'Giảm tiêu chuẩn · 0,5 kg/tuần',
    shortLabel: '0,5 kg/tuần',
    deltaKcalPerDay: -500,
    description: 'Thâm hụt tiêu chuẩn (~ -500 kcal/ngày), cân bằng giữa tiến độ và năng lượng sinh hoạt.',
  },
  {
    rateKgPerWeek: 0.75,
    direction: 'loss',
    label: 'Giảm nhanh hơn · 0,75 kg/tuần',
    shortLabel: '0,75 kg/tuần',
    deltaKcalPerDay: -750,
    description: 'Thâm hụt cao (~ -750 kcal/ngày), chỉ nên dùng ngắn hạn và luôn giữ sàn năng lượng an toàn.',
    cautionNote:
      'Nếu mức thâm hụt hạ dưới sàn an toàn (1.200 kcal nữ / 1.500 kcal nam hoặc 95% REE), hệ thống tự động giới hạn ở mức an toàn.',
  },
];

export const WEIGHT_GAIN_RATE_OPTIONS: WeightChangeRateOption[] = [
  {
    rateKgPerWeek: 0.25,
    direction: 'gain',
    label: 'Tăng nhẹ · 0,25 kg/tuần',
    shortLabel: '0,25 kg/tuần',
    deltaKcalPerDay: 250,
    description: 'Thặng dư nhẹ (~ +250 kcal/ngày), lý tưởng để tăng cơ nạc và hạn chế tích mỡ thừa.',
  },
  {
    rateKgPerWeek: 0.5,
    direction: 'gain',
    label: 'Tăng tiêu chuẩn · 0,5 kg/tuần',
    shortLabel: '0,5 kg/tuần',
    deltaKcalPerDay: 500,
    description: 'Thặng dư vừa phải (~ +500 kcal/ngày), phù hợp người cần tăng cân rõ rệt và ổn định.',
  },
  {
    rateKgPerWeek: 0.75,
    direction: 'gain',
    label: 'Tăng nhanh hơn · 0,75 kg/tuần',
    shortLabel: '0,75 kg/tuần',
    deltaKcalPerDay: 750,
    description: 'Thặng dư cao (~ +750 kcal/ngày) cho người gầy khó tăng cân; cần theo dõi tỷ lệ mỡ.',
    cautionNote:
      'Với mục tiêu tăng cơ, mức +250 đến +500 kcal/ngày thường giúp tối ưu khối nạc và ít tích mỡ hơn.',
  },
];

export function isLossGoal(goal: NutritionGoalId): boolean {
  return goal === 'lose_weight' || goal === 'lose_fat';
}

export function isGainGoal(goal: NutritionGoalId): boolean {
  return goal === 'gain_weight' || goal === 'gain_muscle';
}

export function getWeightChangeRateOptions(goal: NutritionGoalId): WeightChangeRateOption[] {
  if (isLossGoal(goal)) return WEIGHT_LOSS_RATE_OPTIONS;
  if (isGainGoal(goal)) return WEIGHT_GAIN_RATE_OPTIONS;
  return [];
}

export function getRateDeltaKcalPerDay(
  goal: NutritionGoalId,
  rate: WeightChangeRateKgPerWeek | null | undefined
): number | null {
  if (!rate) return null;
  const opts = getWeightChangeRateOptions(goal);
  return opts.find((o) => o.rateKgPerWeek === rate)?.deltaKcalPerDay ?? null;
}

export const GOAL_COMPARISON_NOTES = [
  {
    title: 'Khác biệt giữa Tăng cân và Tăng cơ',
    points: [
      'Tăng cân hướng tới tăng tổng trọng lượng cơ thể (bao gồm cả khối nạc, nước và một phần mỡ), phù hợp với người thiếu cân cần mức thặng dư năng lượng rõ hơn.',
      'Tăng cơ hướng tới tăng tỷ lệ khối cơ nạc là chủ yếu, sử dụng mức thặng dư năng lượng vừa phải (+10% TDEE) kết hợp lượng Protein cao hơn (1.6–2.0 g/kg) và tập luyện kháng lực.',
    ],
  },
  {
    title: 'Khác biệt giữa Giảm cân và Giảm mỡ (bảo toàn cơ)',
    points: [
      'Giảm cân tập trung giảm tổng số kg trên cân bằng mức thâm hụt năng lượng tiêu chuẩn (-15% đến -18% TDEE).',
      'Giảm mỡ, ưu tiên bảo toàn cơ dùng mức thâm hụt vừa phải hơn (-12% đến -15% TDEE) và tăng tỷ trọng Protein để hạn chế mất khối cơ khi cơ thể thiếu hụt năng lượng.',
    ],
  },
];
