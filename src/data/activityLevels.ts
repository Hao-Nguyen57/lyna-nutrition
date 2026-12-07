import { ActivityLevelOption } from '../types/user';

export const ACTIVITY_LEVELS: ActivityLevelOption[] = [
  {
    id: 'sedentary',
    label: 'Ít vận động (Ngồi nhiều)',
    factor: 1.2,
    shortDesc: 'Công việc bàn giấy, hầu như không tập thể dục có chủ đích.',
    examples: 'Ví dụ: Nhân viên văn phòng, lập trình viên, sinh viên đi xe máy/ô tô, đi bộ dưới 4.000 bước/ngày.',
  },
  {
    id: 'light',
    label: 'Vận động nhẹ',
    factor: 1.375,
    shortDesc: 'Tập luyện nhẹ 1–3 buổi/tuần hoặc di chuyển, đứng nhiều trong ngày.',
    examples: 'Ví dụ: Đi bộ nhanh 30 phút 2–3 lần/tuần, yoga nhẹ, giáo viên, bán hàng tại cửa hàng.',
  },
  {
    id: 'moderate',
    label: 'Vận động vừa phải',
    factor: 1.55,
    shortDesc: 'Tập luyện trung bình 3–5 buổi/tuần hoặc lao động thể lực nhẹ–vừa.',
    examples: 'Ví dụ: Chạy bộ, bơi lội, đạp xe, tập gym 45–60 phút 3–5 buổi/tuần.',
  },
  {
    id: 'active',
    label: 'Vận động nhiều',
    factor: 1.725,
    shortDesc: 'Tập luyện cường độ cao 6–7 buổi/tuần hoặc công việc tay chân nặng.',
    examples: 'Ví dụ: Tập tạ/HIIT hằng ngày, cầu lông/bóng đá cường độ cao, nhân viên kho bãi, xây dựng.',
  },
  {
    id: 'very_active',
    label: 'Vận động rất cao',
    factor: 1.9,
    shortDesc: 'Tập luyện 2 buổi/ngày hoặc lao động thể lực nặng liên tục.',
    examples: 'Ví dụ: Vận động viên bán chuyên/chuyên nghiệp, công nhân bốc xếp nặng toàn thời gian.',
  },
];

export function getActivityLevelById(id: string): ActivityLevelOption {
  return ACTIVITY_LEVELS.find((a) => a.id === id) ?? ACTIVITY_LEVELS[1];
}
