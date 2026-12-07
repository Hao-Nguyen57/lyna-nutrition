# LYNA NUTRITION LITE v0.1

Web App tương tác bằng tiếng Việt giúp người trưởng thành khỏe mạnh (19–59 tuổi) đánh giá thể trạng, tính nhu cầu dinh dưỡng cá nhân và đề xuất khẩu phần ăn hằng ngày theo mục tiêu.

Dự án thuộc hệ sinh thái chăm sóc sức khỏe khách hàng của **Lyna Pharmtech**.

## Tính năng chính

- **Hồ sơ cá nhân & Sàng lọc an toàn**: Nhập thông tin nhân trắc, 5 mức độ vận động kèm ví dụ, 5 mục tiêu dinh dưỡng (Duy trì, Tăng cân, Giảm cân, Tăng cơ, Giảm mỡ bảo toàn cơ) và bộ lọc an toàn cho đối tượng đặc biệt (thai phụ, cho con bú, bệnh lý, rối loạn ăn uống, ngoài độ tuổi 19–59).
- **Nutrition Engine độc lập**: Tính BMI (WHO Quốc tế & ngưỡng châu Á WHO 2004), REE (Mifflin–St Jeor 1990), TDEE, năng lượng mục tiêu, cá nhân hóa Macro (Protein, Carb, Lipid) theo hệ số 4–4–9, chất xơ, đường tự do, natri/muối và nước uống tham khảo.
- **Điều chỉnh Macro tương tác**: Kéo slider điều chỉnh tỷ lệ Macro trong phạm vi an toàn, tự động cân bằng các chất còn lại.
- **Khẩu phần ăn & Thay thế thực phẩm**: Thư viện 40 thực phẩm phổ biến tại Việt Nam chia thành 8 nhóm, quy đổi gram và đơn vị thông dụng, hỗ trợ thay thế món tương đương.
- **Phân bổ 3–6 bữa ăn**: Tùy chỉnh tỷ lệ năng lượng từng bữa (tổng luôn bằng 100%) kèm gợi ý món và khối lượng thực phẩm.
- **Lưu trữ & Xuất kết quả**: Tự động lưu vào `localStorage`, sao chép kết quả dạng văn bản và in/lưu PDF.

## Công nghệ sử dụng

- React 18 + Vite + TypeScript
- Tailwind CSS
- Lucide React Icons
- Recharts
- Vitest (kiểm thử tự động Nutrition Engine)

## Cài đặt và chạy trên máy tính

Yêu cầu: **Node.js >= 18 LTS** và **npm**.

```bash
# 1. Cài đặt thư viện
npm install

# 2. Chạy môi trường phát triển
npm run dev

# 3. Chạy kiểm thử tự động Nutrition Engine
npm test

# 4. Build bản production
npm run build
```

## Hướng dẫn đưa lên GitHub và Hosting (GitHub Pages / Vercel / Netlify)

### Đẩy mã nguồn lên GitHub

```bash
git init
git add .
git commit -m "feat: initial Lyna Nutrition Lite v0.1"
git branch -M main
git remote add origin https://github.com/Hao-Nguyen57/lyna-nutrition.git
git push -u origin main
```

### Triển khai lên GitHub Pages

Dự án đã cấu hình sẵn `base: './'` trong `vite.config.ts`. Sau khi chạy `npm run build`, thư mục `dist/` chứa toàn bộ tệp tĩnh sẵn sàng để triển khai:

1. Cài đặt `gh-pages` hoặc dùng GitHub Actions workflow triển khai thư mục `dist/` lên nhánh `gh-pages`.
2. Hoặc kết nối trực tiếp repository GitHub với **Vercel** hoặc **Netlify** (Build Command: `npm run build`, Output Directory: `dist`).

## Cấu trúc thư mục

```text
src/
├── components/       # UI components (cards, charts, forms, tables)
├── data/             # Tiêu chuẩn khoa học, 40 thực phẩm VN, kiến thức
├── hooks/            # React hooks (useUserProfile, useNutritionPlan)
├── layouts/          # DashboardLayout (Sidebar desktop + Bottom nav mobile)
├── lib/nutrition/    # Nutrition Engine độc lập (BMI, REE, TDEE, Macro, Portion, Meal, Safety)
├── pages/            # 7 trang chính của ứng dụng
├── services/         # LocalStorage & Export service
├── types/            # TypeScript interfaces sẵn sàng mở rộng Backend/API
├── utils/            # Định dạng số liệu tiếng Việt
└── tests/            # Bộ kiểm thử Vitest cho Nutrition Engine
```
