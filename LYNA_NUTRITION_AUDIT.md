# LYNA NUTRITION – BÁO CÁO AUDIT TOÀN DIỆN & NGHIỆM THU SAU KHẮC PHỤC (V0.1 & V0.2)

- **Ngày thực hiện audit & nghiệm thu:** 09/12/2026
- **Nhánh kiểm tra:** `feature/v0.2-food-diary` (HEAD hiện tại: `47377f0` · mốc audit gốc: `e87cbe3`)
- **Các commit khắc phục đã áp dụng:**
  - `896830d` — Khắc phục toàn bộ P1/P2/P3 (UI & bộ lọc dị ứng/chế độ ăn thống nhất, sửa Custom Recipe, sao chép từng món, biểu đồ phân bổ bữa lịch sử, nút Xem trước, gợi ý tăng khẩu phần món đang có, chặn thặng dư `gain_muscle` khi BMI >= 27.5, tối ưu responsive, code-splitting Vite, metadata v0.2.0, bổ sung test JSON/CSV/dietary).
  - `18c0482` — Hiển thị đầy đủ `P / C / L` & thanh kéo thủ công ngay trong `SkipMealModal`, bỏ cơ chế âm thầm đổ tràn trần ở chế độ *Phân bổ thủ công*, hiển thị live Kcal + `P / C / L` + nhãn chạm trần ngay trong từng thẻ thanh trượt, loại bỏ cảnh báo giả `0 kcal` chưa phân bổ.
  - `47377f0` — Nâng trần bữa chính lên `58%` (tối đa `1.400 kcal` / `1.550 kcal` tăng cân) khi còn `>= 2` bữa trong ngày (giữ chặt trần `50%` / `1.250 kcal` khi chỉ còn 1 bữa duy nhất) để lịch 3 bữa bỏ Bữa sáng điều chỉnh mượt cả Bữa trưa và Bữa tối.
- **Môi trường kiểm thử:** Node.js v26.14.0, TypeScript 5.6, Vitest 2.1.9, Vite 5.4.21, trình duyệt Chromium trên bản production preview (`http://127.0.0.1:4173/`) ở các độ rộng `1440px`, `768px`, `390px`, `360px`.

---

## 1. Tổng quan hiện trạng (Trước & Sau khắc phục)

Ứng dụng **LYNA NUTRITION** đã hoàn thiện đầy đủ và vượt qua kiểm thử cả 3 phần: nền tảng tính toán dinh dưỡng cá nhân (**v0.1**), nhật ký ăn uống + theo dõi Calo/Macro + thư viện 114 thực phẩm Việt Nam + lịch sử (**v0.2**), và module bỏ bữa/phân bổ lại thông minh (**Smart Meal Redistribution**).

| Chỉ số đánh giá (Tổng 80 hạng mục) | Audit gốc (`e87cbe3`) | Hiện tại sau khắc phục (`47377f0`) |
| :--- | :---: | :---: |
| **PASS** | 70 / 80 (87.5%) | **79 / 80 (98.75%)** |
| **PARTIAL** | 9 / 80 (11.25%) | **0 / 80 (0%)** |
| **FAIL** | 0 / 80 (0%) | **0 / 80 (0%)** |
| **MISSING** | 0 / 80 (0%) | **0 / 80 (0%)** |
| **NOT TESTED** | 1 / 80 (1.25%) | **1 / 80 (1.25%)** *(In/PDF native)* |
| **Lỗi P0 / P1 / P2 còn mở** | 0 / 2 / 9 | **0 / 0 / 0** *(chỉ còn 1 mục in PDF thủ công)* |
| **Unit Tests (`vitest run`)** | 45 / 45 PASS | **57 / 57 PASS** |
| **Vite Production Build** | 855.18 kB (có cảnh báo >500 kB) | **Max chunk 322.37 kB (0 cảnh báo)** |
| **Console Errors trên trình duyệt** | 0 | **0** |

---

## 2. Tỷ lệ hoàn thành v0.1

- **Tổng số yêu cầu:** 26
- **PASS:** 25 | **PARTIAL:** 0 | **FAIL:** 0 | **MISSING:** 0 | **NOT TESTED:** 1
- **Tỷ lệ hoàn thành thực tế (PASS / Tổng):** **25 / 26 = 96.2%** *(tăng từ 88.5% sau khi bổ sung chặn thặng dư `gain_muscle` ở BMI >= 27.5 và tối ưu responsive `1440px`/`360px`)*.

---

## 3. Tỷ lệ hoàn thành v0.2

- **Tổng số yêu cầu:** 31
- **PASS:** 31 | **PARTIAL:** 0 | **FAIL:** 0 | **MISSING:** 0 | **NOT TESTED:** 0
- **Tỷ lệ hoàn thành thực tế (PASS / Tổng):** **31 / 31 = 100.0%** *(tăng từ 80.6% sau khi đóng đủ 6 mục PARTIAL: UI & lọc dị ứng/chế độ ăn thống nhất, test Export/Import JSON & migration, sửa Custom Recipe, sao chép từng món, biểu đồ phân bổ bữa lịch sử, nút Xem trước cho mọi đề xuất)*.

---

## 4. Tỷ lệ hoàn thành Smart Meal Redistribution

- **Tổng số yêu cầu:** 23
- **PASS:** 23 | **PARTIAL:** 0 | **FAIL:** 0 | **MISSING:** 0 | **NOT TESTED:** 0
- **Tỷ lệ hoàn thành thực tế (PASS / Tổng):** **23 / 23 = 100.0%** *(tăng từ 95.7% sau khi bổ sung gợi ý tăng khẩu phần delta `+Xg món đang có`, sửa hiển thị full P/C/L + thanh kéo trong SkipMealModal, bỏ tràn trần ẩn ở Custom Distribution và tinh chỉnh trần `58%` cho `>= 2` bữa còn lại)*.

---

## 5. Danh sách chức năng PASS (79 mục)

### 5.1. Nhóm v0.1 (25 PASS)

| Chức năng | Phiên bản | Trạng thái | File & vị trí mã nguồn | Kết quả kiểm thử thực tế |
| :--- | :---: | :---: | :--- | :--- |
| Hồ sơ cá nhân | v0.1 | PASS | `src/components/forms/ProfileForm.tsx`, `src/pages/ProfilePage.tsx` | Nhập đủ thông tin cơ bản, chỉ số tùy chọn và chế độ ăn/dị ứng; tự lưu real-time. |
| BMI quốc tế và ngưỡng châu Á | v0.1 | PASS | `src/lib/nutrition/bmi.ts`, `src/components/dashboard/BmiScaleBar.tsx` | Verified trên Vitest (`22.5`, `23.5`, `28.4`) và trình duyệt (WHO Quốc tế & WHO 2004 châu Á). |
| REE | v0.1 | PASS | `src/lib/nutrition/ree.ts` | Mifflin–St Jeor (1990) chính xác cho cả nam (`1578 kcal`) và nữ (`1249 kcal`). |
| TDEE | v0.1 | PASS | `src/lib/nutrition/tdee.ts`, `src/data/activityLevels.ts` | 5 hệ số (`1.2`–`1.9`) kèm mô tả và ví dụ cụ thể bằng tiếng Việt. |
| Khoảng cân nặng tham chiếu | v0.1 | PASS | `src/lib/nutrition/bmi.ts`, `src/components/dashboard/BmiScaleBar.tsx` | Hiển thị đồng thời chuẩn châu Á (`18.5–22.9`) và quốc tế (`18.5–24.9`). |
| Nhu cầu năng lượng | v0.1 | PASS | `src/lib/nutrition/energyGoal.ts`, `src/pages/NutritionNeedsPage.tsx` | Tính đúng kcal mục tiêu, chênh lệch và ngưỡng sàn an toàn (`1200`/`1500` kcal & `95%` REE). |
| 5 mục tiêu dinh dưỡng | v0.1 | PASS | `src/data/goals.ts`, `src/lib/nutrition/energyGoal.ts` | Verified trực tiếp trên trình duyệt cả 5 mục tiêu: Duy trì, Tăng cân, Giảm cân, Tăng cơ, Giảm mỡ. |
| Protein theo g/kg cân nặng | v0.1 | PASS | `src/lib/nutrition/macro.ts`, `src/components/nutrition/MacroAdjuster.tsx` | Cá nhân hóa (`1.05–1.85+ g/kg`) và hiển thị trực tiếp `g/kg`. |
| Tính Macro | v0.1 | PASS | `src/lib/nutrition/macro.ts` | Cá nhân hóa theo cân nặng, tuổi, giới tính, vận động, buổi tập và mục tiêu. |
| Điều chỉnh Macro thủ công | v0.1 | PASS | `src/components/nutrition/MacroAdjuster.tsx`, `src/lib/nutrition/macro.ts` | Kéo slider tự cân bằng về tổng `100%` trong biên an toàn (`P 13–35%`, `C 40–65%`, `L 20–35%`). |
| Tổng năng lượng theo hệ số 4–4–9 | v0.1 | PASS | `src/lib/nutrition/macro.ts` | Tổng `4P + 4C + 9L` lệch mục tiêu `<= ±4 kcal`. |
| Đề xuất khẩu phần thực phẩm | v0.1 | PASS | `src/lib/nutrition/portion.ts`, `src/pages/PortionsPage.tsx` | Quy đổi đủ 8 nhóm thực phẩm; giữ nguyên `Chưa có DL` cho món thiếu xơ. |
| Thay thế thực phẩm tương đương | v0.1 | PASS | `src/components/food/FoodPortionTable.tsx`, `src/pages/PortionsPage.tsx` | Đổi món tương đương tính lại tức thì khối lượng và tổng năng lượng. |
| Quy đổi đơn vị khẩu phần | v0.1 | PASS | `src/lib/nutrition/portion.ts` | Hiển thị đồng thời gram/ml và đơn vị thông dụng (`chén`, `quả`, `hộp`, `muỗng`). |
| Tùy chỉnh số bữa ăn | v0.1 | PASS | `src/components/meals/MealDistributionPanel.tsx`, `ProfileForm.tsx` | Chuyển `3 / 4 / 5 / 6` bữa đồng bộ cả v0.1 và v0.2. |
| Phân bổ calo và Macro theo bữa | v0.1 | PASS | `src/lib/nutrition/mealDistribution.ts` | Bù làm tròn về `kcalToleranceDiff === 0`, khớp tuyệt đối với Nhật ký ăn uống. |
| Điều chỉnh tỷ lệ từng bữa | v0.1 | PASS | `src/lib/nutrition/mealDistribution.ts`, `MealDistributionPanel.tsx` | Kéo slider tự cân bằng giữ tổng `100%`. |
| Giải thích công thức | v0.1 | PASS | `src/pages/SourcesPage.tsx`, `src/pages/KnowledgePage.tsx` | Đầy đủ giải thích BMI, REE, TDEE, Macro, xơ, nước, tăng cân vs tăng cơ, giảm cân vs giảm mỡ. |
| Nguồn dữ liệu khoa học | v0.1 | PASS | `src/data/standards.ts`, `SOURCES.md`, `src/pages/SourcesPage.tsx` | 10 nguồn có năm, phiên bản, phạm vi, giới hạn và liên kết `https://` hợp lệ. |
| Kiểm tra giới hạn an toàn | v0.1 | PASS | `src/lib/nutrition/safetyRules.ts`, `src/App.tsx`, `src/tests/auditFixes.test.ts` | Chặn đủ tuổi ngoài 19–59, thai phụ, cho con bú, bệnh lý, rối loạn ăn uống, BMI < 18.5 giảm cân, và **BMI >= 27.5 cho cả `gain_weight` lẫn `gain_muscle`**. |
| Xử lý đầu vào không hợp lệ | v0.1 | PASS | `src/lib/nutrition/safetyRules.ts`, `src/App.tsx` | Khi chiều cao/cân nặng = 0 hoặc âm/ngoài biên: báo lỗi, khóa kế hoạch thay thế và khóa xuất. |
| Responsive desktop/mobile | v0.1 | PASS | `src/components/food/FoodPortionTable.tsx`, `src/pages/FoodDiaryPage.tsx` | Verified trên `1440px`, `768px`, `390px`, `360px`: `0` tràn ngang toàn trang, `FoodPortionTable` không còn cuộn ngang nội bộ ở `1440px`, FAB mobile `360px` không che nội dung. |
| LocalStorage | v0.1 | PASS | `src/services/storage.ts`, `src/hooks/useUserProfile.ts` | Lưu/khôi phục `lyna_nutrition_profile_v1` bền vững sau reload. |
| Reset hồ sơ | v0.1 | PASS | `src/services/storage.ts`, `DashboardLayout.tsx`, `ProfileForm.tsx` | Đặt lại hồ sơ mặc định và mở khóa xuất sạch sẽ. |
| Sao chép kết quả | v0.1 | PASS | `src/services/exportService.ts`, `DashboardLayout.tsx` | Sao chép tóm tắt văn bản thành công trên trình duyệt. |

### 5.2. Nhóm v0.2 (31 PASS)

| Chức năng | Phiên bản | Trạng thái | File & vị trí mã nguồn | Kết quả kiểm thử thực tế |
| :--- | :---: | :---: | :--- | :--- |
| Nhật ký ăn uống từng ngày | v0.2 | PASS | `src/pages/FoodDiaryPage.tsx`, `src/lib/diary/diaryEngine.ts` | Ghi nhận theo bữa, tính tổng calo/Macro/insight tức thì theo múi giờ `Asia/Ho_Chi_Minh`. |
| Chọn ngày bất kỳ | v0.2 | PASS | `src/components/diary/DateNavigator.tsx`, `src/lib/diary/dateUtils.ts` | Chuyển ngày trước/sau, lịch, quay về hôm nay, chặn nhập ngày tương lai. |
| Lịch sử nhật ký | v0.2 | PASS | `src/pages/HistoryPage.tsx`, `src/lib/diary/historyEngine.ts` | Tách trung bình ngày hoàn thành vs tạm tính; không coi ngày trống là `0 kcal`. |
| Thêm, sửa, xóa món ăn | v0.2 | PASS | `FoodSearchDialog.tsx`, `MealDiaryCard.tsx`, `diaryEngine.ts` | Verified live: thêm, sửa khối lượng trực tiếp trên dòng món và xóa món. |
| Sao chép món ăn | v0.2 | PASS | `MealDiaryCard.tsx`, `diaryEngine.ts` (`duplicateMealItemInDiary`), `auditFixes.test.ts` | Hỗ trợ cả *Chép hôm qua* theo bữa lẫn nút **Sao chép món này** cho từng món đơn lẻ (verified live + Vitest). |
| Hoàn thành và mở lại nhật ký | v0.2 | PASS | `DateNavigator.tsx`, `useFoodDiary.ts` | Đánh dấu hoàn thành khóa sửa; mở lại kích hoạt lại đầy đủ. |
| Thư viện thực phẩm | v0.2 | PASS | `src/data/foodsV2.ts`, `src/data/foodCategoriesV2.ts` | Đủ 13 nhóm thực phẩm Việt Nam và đầy đủ cấu trúc `Food` + `NutrientValues`. |
| Số lượng thực phẩm thực tế | v0.2 | PASS | `src/data/foodsV2.ts` | **114 thực phẩm duy nhất** (0 trùng ID), nằm trong mục tiêu `100–200` món. |
| Nguồn dữ liệu của từng thực phẩm | v0.2 | PASS | `src/data/foodsV2.ts` | 100% có `source`, `dataVersion`, `verificationStatus` (`83 official`, `15 recipe_calculated`, `16 estimated`). |
| Phân biệt thực phẩm sống và chín | v0.2 | PASS | `src/data/foodsV2.ts`, `FoodSearchDialog.tsx` | Tách riêng `17` sống, `53` chín, `44` ăn liền; có bộ lọc riêng. |
| Tìm kiếm tiếng Việt có dấu & không dấu | v0.2 | PASS | `src/lib/diary/search.ts` | Hỗ trợ có dấu, không dấu, tên vùng miền, sai chính tả nhẹ. |
| Đơn vị khẩu phần và quy đổi | v0.2 | PASS | `src/lib/diary/portionMath.ts`, `FoodSearchDialog.tsx` | Quy đổi `g`, `kg`, `ml` (chặn khi thiếu mật độ) và đơn vị khẩu phần riêng của từng món. |
| Thực phẩm yêu thích | v0.2 | PASS | `FoodSearchDialog.tsx`, `useFoodDiary.ts` | Đánh dấu sao & lọc nhanh hoạt động ngay. |
| Thực phẩm sử dụng gần đây | v0.2 | PASS | `FoodSearchDialog.tsx`, `useFoodDiary.ts` | Lưu 15 món gần nhất và hiển thị nút chọn nhanh. |
| Nhập món ăn thủ công | v0.2 | PASS | `FoodSearchDialog.tsx` | Tự nhập món ngoài, hỗ trợ lưu vào thư viện cá nhân và gắn nhãn `Thiếu Macro` nếu chỉ nhập calo. |
| Custom Recipe Builder | v0.2 | PASS | `FoodSearchDialog.tsx`, `src/lib/diary/recipeBuilder.ts` | Đủ luồng **Tạo mới → Lưu → Thêm `+ 1 phần` → Chỉnh sửa & Cập nhật công thức → Xóa** (verified live). |
| Tính dinh dưỡng từng khẩu phần | v0.2 | PASS | `src/lib/diary/recipeBuilder.ts` | Chia chính xác theo số khẩu phần và gắn nhãn ước tính nếu chưa có khối lượng thành phẩm. |
| Calorie Tracker | v0.2 | PASS | `CalorieProgressRing.tsx`, `OverviewPage.tsx`, `FoodDiaryPage.tsx` | Tính theo `TargetEnergy - Consumed` (không dùng TDEE thay mục tiêu), đủ 6 trạng thái dinh dưỡng. |
| Macro Tracker | v0.2 | PASS | `MacroProgressCard.tsx` | 3 thanh tiến độ P/C/L riêng, chuyển đổi `Gram / Kcal / %`, cảnh báo `~` khi thiếu Macro. |
| Gợi ý thực phẩm theo nhu cầu còn lại | v0.2 | PASS | `recommendationEngine.ts`, `FoodRecommendationCard.tsx` | Thuật toán TypeScript thuần đề xuất 3–5 món, lọc béo thấp khi vượt Lipid. |
| Xem trước dinh dưỡng món đề xuất | v0.2 | PASS | `FoodRecommendationCard.tsx`, `MealRedistributionSummary.tsx` | Nút **Xem trước** hoạt động đầy đủ trên cả `FoodRecommendationCard` và từng thẻ gợi ý của `MealRedistributionSummary`. |
| Kiểm tra dị ứng và chế độ ăn | v0.2 | PASS | `src/lib/diary/dietaryFilter.ts`, `ProfilePage.tsx`, `recommendationEngine.ts`, `redistributionEngine.ts` | UI 5 chế độ ăn/dị ứng + tìm loại trừ món cụ thể trong `ProfilePage`, lọc thống nhất trên cả 2 engine (verified live + Vitest). |
| Phân biệt món đã ăn và món dự kiến | v0.2 | PASS | `MealDiaryCard.tsx`, `diaryEngine.ts` | Chỉ cộng vào tổng thực tế sau khi bấm *Xác nhận đã ăn*. |
| Biểu đồ dinh dưỡng 7, 14 và 30 ngày | v0.2 | PASS | `src/pages/HistoryPage.tsx`, `src/lib/diary/historyEngine.ts` | Đủ 4 biểu đồ: Calo thực tế vs mục tiêu, Macro theo ngày, Donut Macro TB (có empty-state), và **Năng lượng phân bổ trung bình theo từng bữa ăn**. |
| Khoảng thời gian tùy chọn | v0.2 | PASS | `src/pages/HistoryPage.tsx` | Chọn ngày bắt đầu/kết thúc tùy ý trong giới hạn `<= todayStr`. |
| Lưu Nutrition Target Snapshot theo ngày | v0.2 | PASS | `diaryEngine.ts`, `useFoodDiary.ts` | Lưu bền vững snapshot hôm nay khi đổi Macro; đóng băng hoàn toàn ngày cũ và ngày đã hoàn thành. |
| Food Nutrient Snapshot | v0.2 | PASS | `diaryEngine.ts`, `src/types/diary.ts` | Lưu snapshot dinh dưỡng + phiên bản dữ liệu trên từng `MealItem`. |
| Export/Import JSON | v0.2 | PASS | `src/services/storageV2.ts`, `HistoryPage.tsx`, `auditFixes.test.ts` | Xuất JSON, kiểm tra cấu trúc, migrate bản cũ `v2.0.0 → v2.1.0`, từ chối JSON lỗi và đồng bộ lại `profile` (verified trên Vitest + trình duyệt). |
| Export CSV | v0.2 | PASS | `src/services/storageV2.ts`, `HistoryPage.tsx` | Xuất CSV chuẩn UTF-8 BOM hỗ trợ tiếng Việt có dấu. |
| LocalStorage migration | v0.2 | PASS | `src/services/storageV2.ts` | Migration schema `v2.1.0` bảo toàn toàn bộ dữ liệu cũ. |
| Bảo toàn dữ liệu v0.1 | v0.2 | PASS | `src/services/storage.ts`, `src/services/storageV2.ts` | Tương thích ngược hoàn toàn với `lyna_nutrition_profile_v1`. |

### 5.3. Nhóm Smart Meal Redistribution (23 PASS)

| Chức năng | Phiên bản | Trạng thái | File & vị trí mã nguồn | Kết quả kiểm thử thực tế |
| :--- | :---: | :---: | :--- | :--- |
| Bỏ bữa chính | v0.2-Redist | PASS | `SkipMealModal.tsx`, `diaryEngine.ts`, `redistributionEngine.ts` | Verified live (bỏ Bữa sáng / Bữa trưa / Bữa tối) kèm xem trước đầy đủ Kcal + `P/C/L` & Vitest. |
| Bỏ bữa phụ | v0.2-Redist | PASS | `diaryEngine.ts`, `mealRedistribution.test.ts` | Verified live & Vitest. |
| Bỏ nhiều bữa | v0.2-Redist | PASS | `redistributionEngine.ts`, `mealRedistribution.test.ts` | Verified bỏ 2, 3, 4 bữa liên tiếp. |
| Khôi phục bữa | v0.2-Redist | PASS | `diaryEngine.ts`, `MealDiaryCard.tsx` | Khôi phục trạng thái và tính toán lại chính xác. |
| Bỏ bữa khi đã nhập thực phẩm | v0.2-Redist | PASS | `SkipMealModal.tsx`, `diaryEngine.ts` | Cảnh báo rõ trong modal, bảo toàn món đã ăn và vẫn cộng vào tổng thực tế. |
| Phân bổ lại từ Calo & Macro thực tế | v0.2-Redist | PASS | `redistributionEngine.ts` | Luôn tính từ `Target - ActualConsumed`. |
| Giữ nguyên mục tiêu cả ngày | v0.2-Redist | PASS | `redistributionEngine.ts` | Không làm thay đổi `dailyNutritionTargetSnapshot`. |
| Giữ nguyên dữ liệu bữa đã hoàn thành | v0.2-Redist | PASS | `redistributionEngine.ts`, `MealRedistributionSummary.tsx` | Bữa đã chốt giữ nguyên thực ăn & mục tiêu gốc; tổng bảng cộng nhất quán. |
| Smart Balance | v0.2-Redist | PASS | `redistributionEngine.ts` | Phân bổ theo tỷ trọng bữa tự nhiên (không ghìm phẳng 50/50 ở lịch 3 bữa bỏ sáng). |
| Main Meal Priority | v0.2-Redist | PASS | `redistributionEngine.ts` | Ưu tiên bữa chính rõ rệt so với bữa phụ. |
| Custom Distribution | v0.2-Redist | PASS | `redistributionEngine.ts`, `SkipMealModal.tsx`, `MealRedistributionSummary.tsx` | Thanh kéo tổng `100%` có mặt ở cả modal bỏ bữa lẫn bảng Smart Redistribution; tôn trọng đúng tỷ lệ kéo (không tràn trần ẩn), hiển thị live `kcal + P/C/L` và nhãn chạm trần an toàn. |
| Giới hạn khẩu phần hợp lý | v0.2-Redist | PASS | `redistributionEngine.ts` (`getMealMaxKcalCap`) | Bữa chính: `58%` (`<= 1400`/`1550` kcal) khi còn `>= 2` bữa và chặt `50%` (`<= 1250`/`1400` kcal) khi chỉ còn 1 bữa; bữa phụ: `24%` (`<= 520`/`600` kcal). |
| Đề xuất thực phẩm thay thế bữa phụ | v0.2-Redist | PASS | `redistributionEngine.ts` | Lọc thực phẩm gọn nhẹ, tôn trọng dị ứng/chế độ ăn và lượng béo còn lại. |
| Điều chỉnh khẩu phần bữa chính | v0.2-Redist | PASS | `redistributionEngine.ts`, `auditFixes.test.ts` | Ưu tiên đề xuất tăng delta (`Tăng thêm +Xg món đang có`) cho món đã ghi trong bữa chính `IN_PROGRESS` trước khi thêm món mới (verified Vitest). |
| Hiển thị nhu cầu chưa thể phân bổ | v0.2-Redist | PASS | `MealRedistributionSummary.tsx`, `SkipMealModal.tsx` | Hiển thị rõ kcal, P, C, L chưa phân bổ khi vượt trần hợp lý (loại bỏ cảnh báo giả `0 kcal`). |
| Xử lý trường hợp chỉ còn 1 bữa | v0.2-Redist | PASS | `redistributionEngine.ts`, `mealRedistribution.test.ts` | Chặn trần `<= 1250 kcal`, đẩy phần dư sang `unallocatedNutrients`. |
| Xử lý trường hợp không còn bữa nào | v0.2-Redist | PASS | `redistributionEngine.ts`, `mealRedistribution.test.ts` | Đánh dấu `isDayEndedNoMealsLeft: true`, không tạo thêm bữa, không dồn calo sang ngày hôm sau. |
| Xử lý Calo hoặc Macro vượt mục tiêu | v0.2-Redist | PASS | `redistributionEngine.ts` | Tách `excessNutrients`, không phân bổ số âm, lọc món ít béo khi vượt Lipid. |
| Tự động tính lại khi thêm/sửa/xóa món | v0.2-Redist | PASS | `useFoodDiary.ts` | Mọi thao tác đều kích hoạt tính lại tức thì. |
| Tự động tính lại khi bỏ/khôi phục bữa | v0.2-Redist | PASS | `useFoodDiary.ts` | Đồng bộ ngay giữa `MealDiaryCard` và `MealRedistributionSummary`. |
| Không cộng dồn sai số | v0.2-Redist | PASS | `redistributionEngine.ts`, `mealRedistribution.test.ts` | Stateless recomputation từ dữ liệu gốc; lặp bỏ/khôi phục nhiều lần không trôi số. |
| Không có giá trị âm, Infinity hoặc NaN | v0.2-Redist | PASS | `redistributionEngine.ts` | Kiểm chứng xuyên suốt 57 bài unit test. |
| Không cộng món dự kiến vào nhật ký thực tế | v0.2-Redist | PASS | `diaryEngine.ts`, `mealRedistribution.test.ts` | `plannedItems` tách biệt hoàn toàn với `items` thực ăn. |

---

## 6. Danh sách chức năng PARTIAL (0 mục)

Toàn bộ 9 hạng mục `PARTIAL` phát hiện ở đợt audit gốc (`e87cbe3`) đã được hoàn thiện và chuyển sang trạng thái **PASS** ở commit `896830d` – `47377f0`.

---

## 7. Danh sách chức năng FAIL (0 mục)

Không có chức năng lỗi (`0 FAIL`).

---

## 8. Danh sách chức năng MISSING (0 mục)

Không có chức năng thiếu (`0 MISSING`).

---

## 9. Danh sách NOT TESTED (1 mục)

| Tên chức năng | Phiên bản | Trạng thái | File & vị trí mã nguồn | Lý do chưa xác minh | Đề xuất kiểm tra | Ưu tiên |
| :--- | :---: | :---: | :--- | :--- | :--- | :---: |
| **In hoặc xuất PDF cơ bản** | v0.1 | NOT TESTED | `src/services/exportService.ts:59-61`, `src/index.css:16-26`, `DashboardLayout.tsx:113-120` | Nút `In / Lưu PDF` gọi đúng `window.print()` và bị khóa khi hồ sơ lỗi, nhưng hộp thoại in và ngắt trang PDF native của hệ điều hành không thể chụp/kiểm chứng tự động trong trình duyệt sandbox. | Mở thủ công trên Chrome/Edge (`Ctrl+P` hoặc bấm `In / Lưu PDF`) để soát bố cục A4 và quy tắc `.no-print`. | P3 |

---

## 10. Tổng hợp lỗi theo mức độ P0, P1, P2, P3 (Sau khắc phục)

- **P0 – Nghiêm trọng:** **0 lỗi**
- **P1 – Cao:** **0 lỗi mở** *(2/2 P1 từ audit gốc đã xử lý và verify)*
- **P2 – Trung bình:** **0 lỗi mở** *(8/8 P2 kỹ thuật/UI đã xử lý và verify; riêng kiểm tra hộp thoại in native xếp vào mục theo dõi thủ công)*
- **P3 – Cải tiến dài hạn (tùy chọn khi lên v0.3, không chặn phát hành v0.2):**
  1. Cấu hình thêm `ESLint` trong `package.json` cho quy trình CI khi dự án mở rộng.
  2. Hợp nhất `src/data/foods.ts` (40 món v0.1) dùng chung kho dữ liệu với `src/data/foodsV2.ts` (114 món v0.2) để giảm bảo trì trùng lặp ở v0.3.
  3. Kiểm tra trực quan 1 lần hộp thoại in PDF (`Ctrl+P`) trên máy thật trước khi bàn giao khách hàng.

---

## 11. Kết quả Unit Test

- **Lệnh thực thi:** `npm.cmd test` (`vitest run`)
- **Kết quả:** **PASS — 5 / 5 file test, 57 / 57 test cases đạt** (`3.57s`):
  - `src/tests/nutritionEngine.test.ts`: **13 / 13 passed**
  - `src/tests/diaryV2.test.ts`: **10 / 10 passed**
  - `src/tests/mealRedistribution.test.ts`: **14 / 14 passed**
  - `src/tests/consistencyV2.test.ts`: **8 / 8 passed**
  - `src/tests/auditFixes.test.ts`: **12 / 12 passed** *(bộ lọc dị ứng/chế độ ăn thống nhất, Export/Import JSON + migration v2.0→v2.1 + JSON lỗi, UTF-8 BOM CSV, sao chép từng món, `mealDistributionAvg`, chặn `gain_muscle` BMI >= 27.5, gợi ý delta bữa chính, kéo thanh tỷ lệ thủ công không tràn trần ẩn, kịch bản 3 bữa bỏ Bữa sáng)*.

---

## 12. Kết quả Production Build & Kiểm tra kỹ thuật

- **Nhánh Git:** `feature/v0.2-food-diary` (HEAD `47377f0`, sạch mọi thay đổi mã nguồn).
- **TypeScript (`npx.cmd tsc --noEmit` & `tsc -b`):** **0 lỗi**.
- **Production Build (`npm.cmd run build` → `tsc -b && vite build`):** **Thành công (0 cảnh báo, 11.99s)**:
  - `dist/index.html`: `1.12 kB` (gzip `0.58 kB`)
  - `dist/assets/index-B28s58Fm.css`: `25.00 kB` (gzip `5.30 kB`)
  - `dist/assets/icons-DEXOpi2i.js`: `22.46 kB` (gzip `4.77 kB`)
  - `dist/assets/charts-vendor-B6q4pZjM.js`: `103.43 kB` (gzip `35.37 kB`)
  - `dist/assets/react-vendor-W1izUqcL.js`: `141.93 kB` (gzip `45.47 kB`)
  - `dist/assets/index-7uRw1RMf.js`: `278.86 kB` (gzip `72.96 kB`)
  - `dist/assets/charts-recharts-BYsW0F1J.js`: `322.37 kB` (gzip `77.66 kB`)
- **Console Errors trên trình duyệt (`http://127.0.0.1:4173/`):** **0 lỗi**.
- **Broken Links:** 10/10 đường dẫn tham khảo khoa học có định dạng `https://` hợp lệ.
- **Dữ liệu hardcode / nút giả:** Không phát hiện; toàn bộ chỉ số, biểu đồ và nút tương tác chạy dữ liệu thực.

---

## 13. Đánh giá tính chính xác của Nutrition Engine

- **BMI, REE, TDEE:** Chính xác theo WHO (Quốc tế & ngưỡng hành động châu Á 2004: `23.0` / `27.5`), Mifflin–St Jeor (1990) và 5 cấp độ vận động.
- **Năng lượng mục tiêu, Macro & Phân bổ bữa:**
  - Nhất quán hệ số Atwater `4–4–9` (`<= ±4 kcal`) trên cả Nutrition Engine v0.1 và Smart Meal Redistribution v0.2 (kể cả khi bữa bị cắt trần an toàn).
  - Đồng bộ tuyệt đối giữa `Phân bổ bữa ăn` (v0.1), `MealDiaryCard` và `MealRedistributionSummary` (v0.2) trên cấu hình 3–6 bữa.
  - Chế độ *Phân bổ thủ công* tôn trọng chặt tỷ lệ phần trăm người dùng kéo, cập nhật đồng thời Kcal và `P / C / L` của từng bữa mà không âm thầm đổ tràn sang bữa khác.

---

## 14. Đánh giá chất lượng Food Database

- **Quy mô:** **114 thực phẩm Việt Nam** chia đủ **13 nhóm** trong `src/data/foodsV2.ts` (0 trùng ID), đạt mục tiêu `100–200` món mà không sinh dữ liệu giả.
- **Minh bạch nguồn & xác minh:** `83 official` (`72.8%`), `15 recipe_calculated` (`13.2%`), `16 estimated` (`14.0%`).
- **Tách sống / chín & xử lý `null`:** `17` sống / `53` chín / `44` ăn liền; giữ nguyên `null` (không điền `0`) cho chất xơ, đường tổng, natri khi chưa có dữ liệu chính thức.

---

## 15. Đánh giá tính toàn vẹn dữ liệu

| Tiêu chí toàn vẹn | Kết quả | Ghi chú xác minh |
| :--- | :---: | :--- |
| Không mất dữ liệu khi refresh / đóng trình duyệt | PASS | Lưu bền vững `localStorage` qua `storage.ts` & `storageV2.ts`. |
| Không ghi đè dữ liệu & snapshot ngày cũ | PASS | Đóng băng snapshot mục tiêu và cấu trúc bữa cho `date !== todayStr` và ngày đã hoàn thành. |
| Đổi cân nặng / mục tiêu không sai lịch sử | PASS | Báo cáo lịch sử đọc `nutritionTargetSnapshot` của từng ngày. |
| Cập nhật Food DB không đổi snapshot đã lưu | PASS | Mỗi `MealItem` lưu `nutrientsSnapshot` và `foodDataVersion` độc lập. |
| Không coi `null`/`undefined` là `0` | PASS | Hiển thị rõ `Chưa có DL` / `~` và ghi chú ước tính trong gợi ý. |
| Không coi ngày trống là `0 kcal` | PASS | Tách riêng `noDataDaysCount` khỏi mẫu số trung bình. |
| Chống bản ghi trùng khi thao tác nhanh | PASS | Chặn bấm đúp `< 2000 ms` khi thêm mới, vẫn cho phép sao chép chủ động qua nút *Sao chép món này*. |
| Tương thích v0.1 & v0.2 + JSON/CSV backup | PASS | Migration `v2.1.0`, Export/Import JSON có validate, Export CSV chuẩn UTF-8 BOM. |

---

## 16. Thứ tự hành động đề xuất tiếp theo

1. **Merge & phát hành v0.2:** Thực hiện kiểm tra nhanh 1 lần bản in PDF (`Ctrl+P`), sau đó merge nhánh `feature/v0.2-food-diary` vào `main` và gắn tag `v0.2.2`.
2. **Dọn kỹ thuật đầu chu kỳ v0.3 (P3):** Thêm ESLint và hợp nhất `src/data/foods.ts` vào `src/data/foodsV2.ts` trước khi xây dựng các module mới của v0.3.

---

## 17. Kết luận: Đã đủ điều kiện nâng cấp lên v0.3 hay chưa?

**KẾT LUẬN: ĐÃ ĐỦ ĐIỀU KIỆN MERGE VÀO `main` VÀ NÂNG CẤP LÊN V0.3.**

- Tỷ lệ đạt thực tế **98.75% (79 / 80 PASS)**, **0 FAIL**, **0 PARTIAL**, **0 MISSING**, **0 lỗi P0/P1/P2 mở** (duy nhất 1 mục in PDF native cần kiểm tra thủ công bằng mắt).
- Toàn bộ **57 / 57 unit tests PASS**, **0 lỗi TypeScript**, **0 cảnh báo Vite bundle**, **0 lỗi console**, và đã nghiệm thu thực tế các kịch bản tương tác phức tạp trên Chrome (`1440px` và `360px`).
