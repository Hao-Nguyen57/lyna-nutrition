import { DailyDiary, DailyInsightItem } from '../../types/diary';
import { DailyDiarySummary } from './diaryEngine';

export function generateDailyInsights(
  diary: DailyDiary,
  summary: DailyDiarySummary
): DailyInsightItem[] {
  const insights: DailyInsightItem[] = [];
  const target = diary.nutritionTargetSnapshot;

  if (summary.totalItemsCount === 0) {
    insights.push({
      id: 'empty-day',
      tone: 'info',
      title: 'Chưa có dữ liệu ăn uống',
      message:
        'Hãy thêm món ăn đầu tiên trong ngày để hệ thống theo dõi năng lượng và gợi ý thực phẩm cho các bữa tiếp theo.',
    });
    return insights;
  }

  if (summary.hasIncompleteMacros) {
    insights.push({
      id: 'incomplete-macros',
      tone: 'caution',
      title: 'Dữ liệu Macro chưa đầy đủ',
      message:
        'Một số món bạn nhập chưa có đủ thông tin Protein/Carb/Lipid, nên tổng Macro hiện tại chỉ mang tính tham khảo một phần.',
    });
  }

  if (!diary.isComplete && summary.mealsLoggedCount <= 2) {
    insights.push({
      id: 'partial-day',
      tone: 'info',
      title: 'Đang theo dõi trong ngày',
      message: `Bạn mới ghi nhận ${summary.mealsLoggedCount}/${summary.activeScheduleMealsCount} bữa ăn. Vẫn còn ${Math.max(0, summary.remainingKcal)} kcal để phân bổ cho các bữa còn lại.`,
    });
  }

  if (summary.remainingProteinG > 20 && diary.isComplete) {
    insights.push({
      id: 'protein-below-target',
      tone: 'caution',
      title: 'Protein ghi nhận thấp hơn mục tiêu ngày',
      message: `Lượng Protein đã ghi nhận (${summary.consumed.proteinG ?? 0} g) chưa đạt mức mục tiêu (${target.proteinTarget} g). Điều này phản ánh khẩu phần trong ngày chưa đạt kế hoạch, không đồng nghĩa với thiếu hụt dinh dưỡng lâm sàng; bạn có thể cân đối thêm thịt nạc, cá, trứng hoặc đậu phụ ở ngày tiếp theo.`,
    });
  } else if (summary.proteinCompletionPct >= 90 && summary.proteinCompletionPct <= 115) {
    insights.push({
      id: 'protein-on-track',
      tone: 'positive',
      title: 'Protein đạt khoảng mục tiêu',
      message: `Lượng Protein ghi nhận (${summary.consumed.proteinG ?? 0} g) đang nằm trong khoảng mục tiêu hỗ trợ duy trì khối cơ.`,
    });
  }

  if (summary.fatCompletionPct > 115) {
    insights.push({
      id: 'fat-above-target',
      tone: 'caution',
      title: 'Lipid ghi nhận vượt khoảng mục tiêu',
      message: `Lượng chất béo đã ghi nhận (${summary.consumed.fatG ?? 0} g) cao hơn mục tiêu (${target.fatTarget} g). Ở các bữa sau hoặc ngày tiếp theo, bạn có thể ưu tiên chế biến hấp, luộc thay cho chiên rán.`,
    });
  }

  if (summary.energyCompletionPct > 110) {
    insights.push({
      id: 'energy-above',
      tone: 'info',
      title: 'Năng lượng vượt mức mục tiêu ngày',
      message:
        'Tổng năng lượng hôm nay cao hơn mục tiêu dự kiến. Không cần nhịn ăn hay tập luyện bù quá sức; hãy quay lại khẩu phần bình thường vào ngày mai.',
    });
  }

  if (insights.length === 0) {
    insights.push({
      id: 'balanced-day',
      tone: 'positive',
      title: 'Nhật ký đang cân đối tốt',
      message: `Bạn đã ghi nhận ${summary.consumed.energyKcal} / ${target.targetEnergy} kcal (${summary.energyCompletionPct}%). Tiếp tục duy trì nhịp ăn uống đều đặn.`,
    });
  }

  return insights;
}
