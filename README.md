# LYNA NUTRITION v0.6.0

Web App tương tác bằng tiếng Việt giúp người dùng cá nhân và tư vấn viên dinh dưỡng đánh giá thể trạng (BMI người lớn & BMI trẻ em theo VDD QĐ 3777/QĐ-BYT & WHO), tính nhu cầu dinh dưỡng (REE/TDEE/Macro), lập thực đơn thông minh 7/14/30 ngày, ghi nhật ký ăn uống & nước uống, theo dõi 24 vi chất & axit béo thiết yếu, tích hợp 3 sản phẩm Lyna và quản lý nhiều hồ sơ khách hàng trực tuyến với phân quyền bảo mật RLS.

Dự án thuộc hệ sinh thái chăm sóc sức khỏe khách hàng của **Lyna Pharmtech**.

## Tính năng nổi bật

### Nâng cấp v0.6.0 – User Accounts & Customer Management
- **Xác thực Supabase Auth & Chế độ khách (`AuthContext`, `AuthModal`, `AccountSettingsModal`)**:
  - Đăng ký (Họ tên, Email, Mật khẩu, bắt buộc đồng ý Điều khoản sử dụng & Chính sách bảo mật lưu version), xác thực email (kèm gửi lại email xác thực), đăng nhập/đăng xuất, quên & đặt lại mật khẩu, đổi mật khẩu, chỉnh sửa thông tin tài khoản, và yêu cầu xóa tài khoản.
  - **Bảo toàn hoàn toàn Chế độ khách**: người dùng chưa đăng nhập vẫn sử dụng đầy đủ công cụ dinh dưỡng lưu cục bộ trên trình duyệt; chỉ yêu cầu đăng nhập khi mở **Khách hàng của tôi** và đồng bộ trực tuyến.
  - Tự động xóa bộ nhớ phiên tạm của tài khoản khi đăng xuất mà không ảnh hưởng dữ liệu Chế độ khách.
- **Module Khách hàng của tôi (`CustomersPage`, `CustomerFormModal`, `CustomerNotesModal`)**:
  - Tạo nhiều hồ sơ khách hàng độc lập và hồ sơ dinh dưỡng cho chính mình; cấp mã khách hàng tự động theo từng chủ tài khoản (`KH-0001`, `KH-0002`...).
  - Tìm kiếm, lọc trạng thái, sắp xếp, chỉnh sửa, ghi chú tư vấn (`customer_notes`), lưu trữ, khôi phục và xóa vĩnh viễn có xác nhận.
  - Chuyển đổi nhanh khách hàng ở thanh tiêu đề kèm thanh nhận diện cố định khách hàng đang thao tác, kiểm soát đồng bộ bất đồng bộ theo `epoch` và React key cô lập hoàn toàn trạng thái giữa các hồ sơ.
- **Database 12 bảng & Bảo mật RLS (`supabase/migrations/`)**:
  - 12 bảng chuẩn hóa (`profiles`, `customers`, `customer_profiles`, `body_measurements`, `nutrition_goals`, `food_diary_entries`, `hydration_logs`, `meal_plans`, `meal_plan_items`, `product_logs`, `customer_notes`, `consent_records`) có version-controlled SQL migrations.
  - Bật RLS 100%, thu hồi quyền `anon`/`PUBLIC`, áp dụng `(select auth.uid())` cho toàn bộ thao tác CRUD và trigger chống thay đổi trái phép `owner_id`, `customer_id`, `meal_plan_id`, `default_customer_id`.
- **Chuyển dữ liệu LocalStorage & JSON (`localToCloudMigration.ts`, `LocalMigrationModal`)**:
  - Tự động phát hiện dữ liệu cục bộ, cho phép tải sao lưu JSON trước khi chuyển, hỏi xác nhận, chọn tạo mới hoặc gộp vào khách hàng hiện có với kiểm tra trùng lặp, hỗ trợ nhập từ tệp JSON khi đổi trình duyệt/domain, không tự xóa dữ liệu cũ trên thiết bị.

### Các nền tảng trước đó (v0.1 – v0.5.4) được bảo toàn 100%
- **v0.5.4**: Chuẩn hóa tìm kiếm thực phẩm tiếng Việt có dấu/không dấu chính xác cao và tích hợp tìm kiếm sản phẩm Lyna (S2, S3, Ultra Colostrum) thống nhất giữa Tra cứu và Nhật ký.
- **v0.5.3**: Food Nutrition Explorer 2 cột (danh sách + chi tiết dinh dưỡng & vi chất), BMI trẻ em/thanh thiếu niên (3–18 tuổi) theo Quyết định 3777/QĐ-BYT & WHO 2006/2007 và REE Schofield trẻ em.
- **v0.5.2**: Theo dõi axit béo thiết yếu (DHA+EPA, Omega-3, Omega-6) kèm bộ lọc đồng bộ Tổng quan, thang màu vi chất mới, lịch sử cân nặng theo thời điểm và xuất báo cáo PDF Tổng quan cá nhân.
- **v0.5.0 – v0.5.1**: Tích hợp 3 sản phẩm Lyna (*Ultra Colostrum*, *Nordic Seal Omega-3 S2*, *Nordic Seal Omega-3 S3*), mở rộng thư viện lên 1.300+ thực phẩm/món ăn VDD kèm quản trị nguồn theo từng vi chất và liên kết nước pha sữa non.
- **v0.1 – v0.4**: Nutrition Engine, Nhật ký ăn uống, Bỏ bữa & Phân bổ lại thông minh, 24 Vi chất & Nước uống, Thực đơn thông minh 7/14/30 ngày, Sao lưu/Khôi phục JSON & Xuất CSV/PDF.

## Tài liệu kỹ thuật & bàn giao v0.6.0
- Hướng dẫn Database Schema, ER Diagram, Supabase Auth/SMTP/Redirect, Cloudflare & Website Deployment, Backup & Rollback: [`docs/V0.6.0_HANDOFF_GUIDE.md`](./docs/V0.6.0_HANDOFF_GUIDE.md)
- Báo cáo kiểm thử chức năng & bảo mật RLS: [`docs/V0.6.0_TEST_AND_SECURITY_REPORT.md`](./docs/V0.6.0_TEST_AND_SECURITY_REPORT.md)
- Nguồn dữ liệu khoa học & Ma trận kiểm chứng: [`SOURCES.md`](./SOURCES.md), [`VERIFICATION_MATRIX.md`](./VERIFICATION_MATRIX.md)

## Cài đặt và chạy trên máy tính

Yêu cầu: **Node.js >= 18 LTS** và **npm**.

```bash
# 1. Cài đặt thư viện
npm install

# 2. Cấu hình biến môi trường Supabase (tùy chọn; thiếu biến này app vẫn chạy Chế độ khách cục bộ)
cp .env.example .env.local
# Điền VITE_SUPABASE_URL và VITE_SUPABASE_PUBLISHABLE_KEY của môi trường development/staging vào .env.local
# TUYỆT ĐỐI KHÔNG đưa Secret Key / Service Role Key vào frontend hoặc GitHub.

# 3. Chạy môi trường phát triển
npm run dev

# 4. Kiểm tra TypeScript & Chạy toàn bộ kiểm thử tự động
npx tsc -b --noEmit
npm test

# 5. Build bản production
npm run build
```
