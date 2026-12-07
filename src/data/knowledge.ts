export interface KnowledgeArticle {
  id: string;
  title: string;
  category: string;
  summary: string;
  bullets: string[];
  caution?: string;
}

export const KNOWLEDGE_ARTICLES: KnowledgeArticle[] = [
  {
    id: 'bmi-ree-tdee',
    title: 'BMI, REE và TDEE là gì?',
    category: 'Chỉ số nền tảng',
    summary:
      'Ba chỉ số giúp ước tính tình trạng thể trạng và nhu cầu năng lượng hằng ngày trước khi thiết kế khẩu phần.',
    bullets: [
      'BMI (Chỉ số khối cơ thể): Tính bằng Cân nặng (kg) chia cho bình phương Chiều cao (m). Đây là công cụ sàng lọc ban đầu theo ngưỡng WHO và ngưỡng lưu ý cho người châu Á, không phản ánh trực tiếp tỷ lệ mỡ hay khối cơ.',
      'REE (Năng lượng tiêu hao khi nghỉ): Lượng năng lượng tối thiểu cơ thể cần để duy trì hô hấp, tuần hoàn, thân nhiệt và hoạt động tế bào khi nghỉ ngơi hoàn toàn (ước tính bằng công thức Mifflin–St Jeor).',
      'TDEE (Tổng năng lượng tiêu hao hằng ngày): Bằng REE nhân với hệ số vận động. Đây là mức năng lượng ước tính để duy trì cân nặng hiện tại.',
    ],
    caution:
      'BMI và các chỉ số ước tính chỉ mang tính tham khảo sàng lọc, không dùng để chẩn đoán bệnh lý y khoa.',
  },
  {
    id: 'macros-role',
    title: 'Vai trò của Protein, Carbohydrate và Lipid',
    category: 'Chất dinh dưỡng đa lượng',
    summary:
      'Mỗi chất sinh năng lượng đảm nhận chức năng sinh lý riêng biệt; khẩu phần cân đối cần đủ cả ba nhóm.',
    bullets: [
      'Protein (4 kcal/g): Cấu tạo mô cơ, enzyme, kháng thể và hormone; giúp duy trì khối nạc khi giảm mỡ và hỗ trợ phục hồi sau vận động.',
      'Carbohydrate / Glucid (4 kcal/g): Nguồn năng lượng ưu tiên cho não bộ, hồng cầu và vận động cường độ vừa đến cao. Nên ưu tiên tinh bột phức hợp (cơm, khoai, ngũ cốc nguyên hạt).',
      'Lipid / Chất béo (9 kcal/g): Tham gia cấu trúc màng tế bào, tổng hợp hormone steroid và hấp thu vitamin tan trong dầu (A, D, E, K). Không nên cắt giảm xuống dưới 20% tổng năng lượng.',
    ],
  },
  {
    id: 'fiber-and-water',
    title: 'Vai trò của Chất xơ và Nước uống',
    category: 'Vi chất & Bù nước',
    summary:
      'Chất xơ và nước không cung cấp năng lượng đáng kể nhưng quyết định sức khỏe tiêu hóa và chuyển hóa.',
    bullets: [
      'Chất xơ (khuyến nghị WHO >= 25 g/ngày): Hỗ trợ nhu động ruột, nuôi dưỡng hệ vi sinh đường ruột, làm chậm hấp thu đường sau ăn và tăng cảm giác no.',
      'Nước uống (tham khảo 30–35 ml/kg/ngày): Điều hòa thân nhiệt, vận chuyển dưỡng chất và đào thải chất chuyển hóa. Người tập luyện ra nhiều mồ hôi cần bù thêm 300–500 ml.',
    ],
  },
  {
    id: 'imbalance-risks',
    title: 'Ảnh hưởng khi thiếu hoặc thừa dinh dưỡng kéo dài',
    category: 'An toàn dinh dưỡng',
    summary:
      'Cả thiếu hụt năng lượng quá mức lẫn dư thừa kéo dài đều gây rối loạn chức năng sinh lý.',
    bullets: [
      'Thiếu năng lượng hoặc thiếu đạm kéo dài: Mất khối cơ, mệt mỏi mạn tính, suy giảm miễn dịch, rối loạn nội tiết và giảm mật độ xương.',
      'Dư thừa năng lượng, đường tự do hoặc muối kéo dài: Tăng tích lũy mỡ nội tạng, tăng nguy cơ rối loạn mỡ máu, tăng huyết áp và đái tháo đường type 2.',
      'Khuyến nghị an toàn: Luôn điều chỉnh năng lượng từ từ, theo dõi đáp ứng cơ thể trong 2–4 tuần thay vì áp dụng chế độ ăn kiêng cực đoan.',
    ],
  },
  {
    id: 'weight-vs-fat-loss',
    title: 'Sự khác biệt giữa Giảm cân và Giảm mỡ',
    category: 'Chiến lược mục tiêu',
    summary:
      'Giảm số kg trên cân không đồng nghĩa hoàn toàn với giảm mỡ thừa.',
    bullets: [
      'Giảm cân: Giảm tổng trọng lượng cơ thể (gồm mỡ, nước, glycogen và có thể mất một phần cơ nếu thâm hụt quá sâu hoặc thiếu đạm).',
      'Giảm mỡ, bảo toàn cơ: Giữ mức thâm hụt năng lượng vừa phải (-12% đến -15% TDEE), ăn đủ Protein (1.6–2.0 g/kg) và duy trì tập luyện để cơ thể ưu tiên huy động mô mỡ.',
    ],
  },
  {
    id: 'weight-vs-muscle-gain',
    title: 'Sự khác biệt giữa Tăng cân và Tăng cơ',
    category: 'Chiến lược mục tiêu',
    summary:
      'Tăng cân lành mạnh cần phân biệt giữa tăng trọng lượng chung và tối ưu khối nạc.',
    bullets: [
      'Tăng cân: Tăng tổng cân nặng bằng mức thặng dư năng lượng rõ rệt hơn (+12% đến +15% TDEE), phù hợp cho người thiếu cân.',
      'Tăng cơ: Chỉ cần mức thặng dư nhẹ (+10% TDEE) nhưng nhấn mạnh vào Protein chất lượng cao và tập kháng lực đều đặn để hạn chế tích mỡ.',
    ],
  },
];
