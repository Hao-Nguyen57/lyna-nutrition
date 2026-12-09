# CHANGELOG

## v0.2.2 – Audit Remediation & Quality Hardening (2026-12-09)

### Sửa lỗi & Hoàn thiện từ báo cáo Audit v0.1/v0.2
- **Bộ lọc dị ứng & chế độ ăn thống nhất (`dietaryFilter.ts`) + UI Hồ sơ (`ProfilePage`)**: Bổ sung mục *Chế độ ăn & Dị ứng thực phẩm* (5 chế độ: Ăn chay, Không sữa/Lactose, Dị ứng cá & hải sản, Dị ứng trứng, Dị ứng đậu phộng & các loại hạt + tìm và loại trừ thực phẩm cụ thể), đồng bộ dùng chung giữa cả *Smart Food Recommendation* và *Smart Meal Redistribution*.
- **Chỉnh sửa Custom Recipe (`FoodSearchDialog`)**: Cho phép bấm *Chỉnh sửa công thức* trên danh sách công thức đã lưu, nạp lại tên/nguyên liệu/khẩu phần và cập nhật trực tiếp.
- **Sao chép từng món ăn (`MealDiaryCard` & `diaryEngine.ts`)**: Bổ sung nút *Sao chép món này* ngay trên từng dòng món đã ghi nhận trong bữa.
- **Biểu đồ phân bổ bữa ăn lịch sử (`HistoryPage` & `historyEngine.ts`)**: Bổ sung biểu đồ cột *Năng lượng phân bổ trung bình theo từng bữa ăn (kcal)* và trạng thái rỗng rõ ràng cho Donut khi các món đã ghi thiếu dữ liệu Macro.
- **Xem trước & gợi ý tăng khẩu phần bữa chính (`MealRedistributionSummary` & `redistributionEngine.ts`)**: Bổ sung nút *Xem trước* dự kiến năng lượng/Protein còn lại ngay trên từng thẻ gợi ý bữa ăn, đồng thời ưu tiên hiển thị gợi ý điều chỉnh tăng khẩu phần (`Tăng thêm +Xg món đang có`) khi bữa chính đang ghi nhận đã có món đó.
- **Siết an toàn BMI cao (`safetyRules.ts`)**: Chặn thặng dư năng lượng cho cả mục tiêu `gain_muscle` (ngoài `gain_weight`) khi BMI >= 27.5 (ngưỡng nguy cơ cao châu Á) và tự động đưa về mức duy trì an toàn.
- **Tối ưu giao diện & bundle (`FoodPortionTable`, `FoodDiaryPage`, `vite.config.ts`, `package.json`, `index.html`)**: Loại bỏ thanh cuộn ngang nội bộ ở `1440px`, cải thiện khoảng đệm & nút FAB ở `360px`, đồng bộ metadata v0.2.0, và tách `manualChunks` giúp mọi JS chunk nhỏ hơn 500 kB (0 cảnh báo Vite build).
- **Mở rộng Unit Test (`auditFixes.test.ts`)**: Bổ sung 10 bài test cho lọc dị ứng/chế độ ăn, JSON Export/Import & migration v2.0→v2.1, UTF-8 BOM CSV, sao chép từng món, `mealDistributionAvg`, chặn `gain_muscle` BMI cao và gợi ý tăng khẩu phần bữa chính (tổng **55/55 test PASS**).

## v0.2.1 – Smart Meal Redistribution (2026-12-08)

### Tính năng bổ sung
- **Quản lý trạng thái từng bữa ăn**: Hỗ trợ 4 trạng thái `PENDING` (Chưa ăn), `IN_PROGRESS` (Đang ghi nhận), `COMPLETED` (Đã hoàn thành) và `SKIPPED` (Đã bỏ bữa) kèm các nút *Bỏ bữa này*, *Khôi phục bữa ăn*, *Đánh dấu đã ăn / Mở lại bữa* và *Điều chỉnh khẩu phần*.
- **Smart Meal Redistribution Engine (`redistributionEngine.ts`)**: Tự động tính toán lại năng lượng và Macro còn lại dựa trên lượng thực tế đã ăn, hỗ trợ 3 chế độ phân bổ:
  1. `SMART_BALANCE` (Tự động cân bằng – mặc định)
  2. `MAIN_MEAL_PRIORITY` (Ưu tiên bữa chính)
  3. `CUSTOM_DISTRIBUTION` (Phân bổ thủ công tổng 100%)
- **Bảo vệ khẩu phần thực tế & minh bạch dữ liệu**: Không dồn toàn bộ năng lượng vào 1 bữa, hiển thị rõ phần dinh dưỡng chưa thể phân bổ (`unallocatedNutrients`) và phần đã vượt (`excessNutrients`), không phân bổ số âm và không sửa bữa đã hoàn thành.
- **Đề xuất món ăn thay thế cho bữa chính & bữa phụ**: Tách rõ danh sách **Món dự kiến trong kế hoạch (`plannedItems`)** và **Thực tế đã tiêu thụ (`items`)**, chỉ cộng vào tổng đã ăn sau khi người dùng bấm *Xác nhận đã ăn*.
- **Giao diện xác nhận bỏ bữa & tổng quan phân bổ lại**: Bổ sung `SkipMealModal` (xem trước trước/sau khi bỏ bữa, cảnh báo nếu bữa đã có thực phẩm) và `MealRedistributionSummary`.
- **LocalStorage Migration (`v2.1.0`)**: Tự động chuẩn hóa dữ liệu v0.2 cũ mà không mất lịch sử nhật ký.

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
