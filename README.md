# LYNA NUTRITION v0.4

Web App tương tác bằng tiếng Việt giúp người trưởng thành khỏe mạnh đánh giá thể trạng, tính nhu cầu dinh dưỡng cá nhân, lập thực đơn 7 ngày thông minh, ghi nhật ký ăn uống & nước uống hằng ngày, theo dõi Macro & 24 vi chất dinh dưỡng, phân bổ lại bữa ăn thông minh và đề xuất thực phẩm phù hợp có truy xuất nguồn gốc khoa học.

Dự án thuộc hệ sinh thái chăm sóc sức khỏe khách hàng của **Lyna Pharmtech**.

## Tính năng chính

### Nền tảng v0.1 (Đánh giá & Lập kế hoạch)
- **Hồ sơ cá nhân & Sàng lọc an toàn**: Nhập thông tin nhân trắc, 5 mức độ vận động kèm ví dụ, 5 mục tiêu dinh dưỡng, lọc chế độ ăn/dị ứng và cờ sàng lọc an toàn (tuổi, thai kỳ, cho con bú, bệnh lý, hạn chế dịch/điện giải).
- **Nutrition Engine độc lập**: Tính BMI (WHO Quốc tế & ngưỡng châu Á WHO 2004), REE (Mifflin–St Jeor 1990), TDEE, năng lượng mục tiêu, cá nhân hóa Macro theo hệ số 4–4–9, chất xơ, đường tự do, natri/muối.
- **Khẩu phần ăn & Phân bổ 3–6 bữa**: Quy đổi thực phẩm tham khảo, thay thế món tương đương, tùy chỉnh tỷ lệ bữa ăn (tổng 100%).

### Phiên bản v0.2 (Food Diary, Calorie/Macro Tracker & Smart Meal Redistribution)
- **Nhật ký ăn uống theo ngày**: Ghi nhận món ăn theo từng bữa (múi giờ `Asia/Ho_Chi_Minh`), đánh dấu hoàn thành ngày, sao chép bữa/món, chống nhập ngày tương lai và chống bấm đúp.
- **Thư viện 114 thực phẩm Việt Nam**: Chia 13 nhóm, tách riêng sống/chín, tìm kiếm có dấu/không dấu/gần đúng, quy đổi khẩu phần thực tế và đơn vị mật độ `ml` có kiểm soát.
- **Tạo món thủ công & Custom Recipe Builder**: Tạo/sửa/xóa công thức từ nguyên liệu, nhập vi chất tùy chọn (*Người dùng nhập*).
- **Smart Meal Redistribution**: 4 trạng thái bữa (`Chưa ăn`, `Đang ghi nhận`, `Đã hoàn thành`, `Đã bỏ bữa`), 3 chế độ phân bổ lại (*Tự động cân bằng*, *Ưu tiên bữa chính*, *Phân bổ thủ công*), tách riêng kế hoạch dự kiến và thực ăn.
- **Lịch sử & Sao lưu**: Biểu đồ 7/14/30 ngày, biểu đồ phân bổ theo bữa, Export/Import JSON và CSV UTF-8 BOM.

### Nâng cấp v0.3 (Micronutrients & Hydration)
- **Vitamin & khoáng chất (24 vi chất)**: Dữ liệu trích xuất offline từ **USDA FoodData Central SR Legacy (2018-04, CC0)** cho 101/114 thực phẩm kèm mã bản ghi `FDC:xxxxxx`, đối chiếu theo **FAO/INFOODS v1.2**; mốc tham chiếu **NASEM/IOM DRI** (19–30, 31–50, 51–70, >70 theo giới) và giới hạn **WHO Natri (< 2.000 mg/ngày)**.
- **Nhật ký Nước uống & Liên kết 1:1**: Ghi nhanh `+150/+250/+500 mL` và đồ uống tùy chỉnh; tách biệt nước lọc, thể tích đồ uống (với mục tiêu cá nhân tùy chọn) và tổng nước ước tính từ đồ uống + thực phẩm (tham chiếu EFSA AI 2.000/2.500 mL); liên kết `hydrationLinkId` 1:1 cho đồ uống có calo đảm bảo không cộng trùng.
- **Phân tích theo ngày, 7 ngày & 30 ngày**: Hiển thị độ phủ `x/y món`, phân biệt rõ 0 / thiếu dữ liệu / dưới LOQ, trung bình chỉ tính trên ngày hoàn thành đủ dữ liệu, nhóm theo mốc nếu mốc thay đổi trong kỳ.
- **Gợi ý thực phẩm giàu vi chất**: Lọc chặt dị ứng/chế độ ăn và natri, chặn thêm vào bữa đã bỏ, xem trước chênh lệch trước khi thêm hoặc thay món, giữ nguyên quy tắc phân bổ Macro v0.2.
- **Trang Nguồn dữ liệu & Ma trận kiểm chứng**: Minh bạch mọi nguồn, độ phủ từng chất trong app và trong [SOURCES.md](./SOURCES.md), [VERIFICATION_MATRIX.md](./VERIFICATION_MATRIX.md).

### Nâng cấp v0.4 – Giai đoạn 1 (Smart Meal Planner – Thực đơn 7 ngày)
- **Tạo thực đơn 7 ngày (`MealPlannerPage`, `mealPlannerEngine.ts`)**: Tạo kế hoạch 7 ngày liên tiếp theo ngày địa phương (chọn ngày bắt đầu, mặc định hôm nay), sử dụng mục tiêu calo/macro, cấu trúc 3–6 bữa, chế độ ăn & dị ứng hiện có (lọc dị ứng nghiêm ngặt `allergySafety.ts`), chế độ *Ưu tiên đa dạng* hoặc *Cho phép lặp món*, thiết kế dữ liệu mở rộng sẵn cho 14–30 ngày và tách biệt hoàn toàn với Nhật ký (không tự ghi đã ăn khi mới tạo).
- **Đổi món có xem trước (`SwapPlannedItemModal`)**: Đề xuất món thay thế phù hợp loại bữa, dị ứng và mục tiêu bữa; xem trước chênh lệch Calo/Macro/vi chất của món, bữa và cả ngày trước khi xác nhận; không làm thay đổi bản ghi nhật ký đã ăn hay món khác đã khóa.
- **Khóa & mở khóa món**: Món đã khóa được giữ nguyên khi tạo lại ngày hoặc 7 ngày, phần mục tiêu còn lại phân bổ cho các món chưa khóa; yêu cầu xác nhận mở khóa trước khi đổi hoặc xóa trực tiếp.
- **Bỏ & khôi phục bữa ăn trong thực đơn (`SkipPlannedMealModal`)**: Giữ nguyên danh sách món để khôi phục, loại bữa đã bỏ khỏi tổng dự kiến ngày, tái phân bổ lại các bữa còn lại bằng quy tắc & giới hạn trần v0.2 (hiển thị rõ phần calo/macro chưa phân bổ nếu có) và không làm thay đổi bản ghi Nhật ký đã ăn.
- **Xác nhận món đã ăn vào Nhật ký (`ConfirmEatenModal`)**: Xác nhận từng món hoặc cả bữa với khối lượng thực tế có thể chỉnh sửa; chống trùng tuyệt đối theo `plannedItemId` (khi bấm nhanh, tải lại trang hoặc thử lại sau lỗi bán phần); phát hiện món đã ghi thủ công để chọn liên kết hoặc ghi mới; đồng bộ hai chiều khi xóa bản ghi bên Nhật ký; sao lưu & khôi phục JSON `v4.0.0` tương thích ngược v0.1–v0.3.

## Cài đặt và chạy trên máy tính

Yêu cầu: **Node.js >= 18 LTS** và **npm**.

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy môi trường phát triển
npm run dev

# 3. Kiểm tra TypeScript & Chạy toàn bộ 85 kiểm thử tự động (v0.1 + v0.2 + v0.3 + v0.4)
npx tsc --project tsconfig.app.json --noEmit
npm test

# 4. Build bản production
npm run build
```
