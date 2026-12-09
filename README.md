# LYNA NUTRITION LITE v0.2

Web App tương tác bằng tiếng Việt giúp người trưởng thành khỏe mạnh (19–59 tuổi) đánh giá thể trạng, tính nhu cầu dinh dưỡng cá nhân, theo dõi nhật ký ăn uống hằng ngày, phân tích Macro và đề xuất thực phẩm còn thiếu.

Dự án thuộc hệ sinh thái chăm sóc sức khỏe khách hàng của **Lyna Pharmtech**.

## Tính năng chính

### Phiên bản v0.1 (Nền tảng đánh giá & Lập kế hoạch)
- **Hồ sơ cá nhân & Sàng lọc an toàn**: Nhập thông tin nhân trắc, 5 mức độ vận động kèm ví dụ, 5 mục tiêu dinh dưỡng và bộ lọc an toàn cho đối tượng đặc biệt.
- **Nutrition Engine độc lập**: Tính BMI (WHO Quốc tế & ngưỡng châu Á WHO 2004), REE (Mifflin–St Jeor 1990), TDEE, năng lượng mục tiêu, cá nhân hóa Macro theo hệ số 4–4–9, chất xơ, đường tự do, natri/muối và nước uống tham khảo.
- **Khẩu phần ăn & Phân bổ 3–6 bữa**: Quy đổi thực phẩm tham khảo, thay thế món tương đương, tùy chỉnh tỷ lệ bữa ăn (tổng 100%).

### Nâng cấp v0.2 (Food Diary & Calorie Tracker)
- **Nhật ký ăn uống theo ngày**: Ghi nhận món ăn theo từng bữa (múi giờ `Asia/Ho_Chi_Minh`), đánh dấu hoàn thành ngày, sao chép bữa từ ngày hôm trước, chống nhập ngày tương lai và chống bấm đúp trùng lặp.
- **Thư viện 104 thực phẩm Việt Nam**: Chia 13 nhóm, tách riêng sống/chín, tìm kiếm có dấu/không dấu/gần đúng, quy đổi khẩu phần thực tế và đơn vị mật độ `ml` có kiểm soát.
- **Tạo món thủ công & Công thức từ nguyên liệu**: Lưu vào thư viện cá nhân, tính dinh dưỡng theo khẩu phần.
- **Smart Food Recommendation**: Đề xuất 3–5 thực phẩm phù hợp nhất cho năng lượng và Macro còn lại, kiểm tra ràng buộc đa chất (không AI API).
- **Smart Meal Redistribution (Bỏ bữa & Phân bổ lại thông minh)**: Hỗ trợ trạng thái từng bữa (`Chưa ăn`, `Đang ghi nhận`, `Đã hoàn thành`, `Đã bỏ bữa`), 3 chế độ phân bổ lại (*Tự động cân bằng*, *Ưu tiên bữa chính*, *Phân bổ thủ công*), tách riêng kế hoạch dự kiến (`plannedItems`) và thực tế đã ăn (`actualItems`), minh bạch phần chưa thể phân bổ và phần vượt mục tiêu.
- **Lịch sử & Báo cáo dinh dưỡng**: Biểu đồ xu hướng 7/14/30 ngày, phân tách ngày hoàn thành và ngày trống, xuất/nhập JSON và xuất CSV hỗ trợ tiếng Việt.

## Cài đặt và chạy trên máy tính

Yêu cầu: **Node.js >= 18 LTS** và **npm**.

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy môi trường phát triển
npm run dev

# 3. Chạy toàn bộ kiểm thử tự động (v0.1 + v0.2)
npm test

# 4. Build bản production
npm run build
```

## Triển khai lên GitHub Pages / Vercel / Netlify

Dự án đã cấu hình sẵn `base: './'` trong `vite.config.ts`. Sau khi chạy `npm run build`, thư mục `dist/` chứa toàn bộ tệp tĩnh sẵn sàng để triển khai lên GitHub Pages, Vercel hoặc Netlify.
