# CHANGELOG

## v0.2.0 – Food Diary & Calorie Tracker (2026-12-08)

### Tính năng mới
- **Nhật ký ăn uống (`FoodDiaryPage`)**: Quản lý nhật ký theo ngày (múi giờ `Asia/Ho_Chi_Minh`), chuyển ngày, chọn lịch, chặn nhập ngày tương lai, đánh dấu hoàn thành / mở lại ngày, sao chép bữa ăn từ ngày hôm trước, hỗ trợ 3–6 bữa ăn đồng bộ với hồ sơ v0.1 mà không làm mất dữ liệu cũ.
- **Thư viện thực phẩm mở rộng (`foodsV2.ts`)**: Mở rộng lên **104 thực phẩm Việt Nam** theo 13 nhóm, tách riêng trạng thái sống/chín, bổ sung món ăn Việt Nam chế biến phổ biến (cơm tấm, phở bò, bún bò Huế, hủ tiếu, bánh mì thịt, bánh cuốn, xôi gà, cháo, bún thịt nướng, thịt kho trứng, cá kho tộ, cà phê sữa đá...) và phân biệt rõ `official` / `recipe_calculated` / `estimated`.
- **Tìm kiếm & Nhập khối lượng (`FoodSearchDialog`)**: Hỗ trợ tìm kiếm tiếng Việt có dấu, không dấu và gần đúng; lọc theo nhóm/trạng thái; yêu thích & gần đây; quy đổi đơn vị `g`, `kg`, `ml` (chỉ khi có dữ liệu mật độ), và đơn vị khẩu phần riêng của từng món.
- **Nhập món thủ công & Tạo công thức (`recipeBuilder.ts`)**: Cho phép tự nhập món ngoài (hỗ trợ đánh dấu thiếu Macro nếu chỉ biết calo) và tự ghép món ăn từ nhiều nguyên liệu.
- **Theo dõi Dinh dưỡng hôm nay (`OverviewPage`)**: Bổ sung vòng tròn tiến độ Calo, 3 thanh tiến độ Protein/Carb/Lipid (chuyển đổi gram / kcal / %), trạng thái dinh dưỡng và tổng quan từng bữa ăn ngay trên Dashboard v0.1.
- **Smart Food Recommendation (`recommendationEngine.ts`)**: Thuật toán TypeScript đề xuất 3–5 thực phẩm phù hợp nhất cho năng lượng và Macro còn lại, kiểm tra đa chất (hạn chế món nhiều béo nếu Lipid đã vượt), có đổi món tương đương, xem trước tác động và xác nhận thêm vào nhật ký.
- **Phân tích dinh dưỡng (`insightsEngine.ts`)**: Nhận xét trong ngày bằng template dữ liệu thực tế, không mang tính chẩn đoán y khoa.
- **Lịch sử dinh dưỡng & Sao lưu (`HistoryPage` & `storageV2.ts`)**: Bộ lọc hôm nay / 7 / 14 / 30 ngày / tùy chọn, biểu đồ so sánh mục tiêu vs thực tế, tách riêng trung bình ngày hoàn thành và ngày chưa hoàn thành, xuất/nhập JSON và xuất CSV tiếng Việt (UTF-8 BOM).

### Bảo toàn từ v0.1
- Giữ nguyên toàn bộ công thức BMI, REE (Mifflin–St Jeor), TDEE, Macro Calculator, Portion Calculator, Meal Distribution và hồ sơ `localStorage` v0.1.
