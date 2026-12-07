import { NutritionGoalOption } from '../types/user';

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
