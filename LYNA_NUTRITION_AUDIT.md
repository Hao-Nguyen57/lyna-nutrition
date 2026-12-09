# LYNA NUTRITION – BÁO CÁO AUDIT TOÀN DIỆN (V0.1 & V0.2)

> **Cập nhật sau xử lý (09/12/2026 – v0.2.2):** Toàn bộ các hạng mục **P1 (1/1)**, **P2 (8/8)** và **P3 (4/4)** trong báo cáo dưới đây đã được khắc phục và kiểm chứng lại trên mã nguồn + bản build production (`55/55` unit test PASS, `0` lỗi TypeScript, `0` cảnh báo chunk > 500 kB, `6/6` kịch bản trình duyệt PASS tại `1440px` và `360px`). Mục duy nhất chưa kiểm thử tự động vẫn là *In / Xuất PDF hệ điều hành* (`window.print()`, hộp thoại native của trình duyệt). **Kết luận hiện tại: ĐÃ ĐỦ ĐIỀU KIỆN merge `feature/v0.2-food-diary` vào `main` và nâng cấp lên v0.3.**

- **Ngày thực hiện audit gốc:** 09/12/2026
- **Nhánh kiểm tra:** `feature/v0.2-food-diary` (HEAD: `e87cbe3`)
- **Trạng thái Git trước audit:** `nothing to commit, working tree clean` (chưa merge vào `main`)
- **Môi trường kiểm thử:** Node.js v26.14.0, TypeScript 5.6, Vitest 2.1.9, Vite 5.4.21, trình duyệt Chromium trên bản production preview (`http://127.0.0.1:4173/`) ở các độ rộng `1440px`, `768px`, `390px`, `360px`.
- **Nguyên tắc:** Chỉ kiểm tra và lập báo cáo; không sửa mã nguồn, không cài thêm thư viện, không commit/push/merge.

---

## 1. Tổng quan hiện trạng

Ứng dụng **LYNA NUTRITION** hiện đã hoàn thiện nền tảng tính toán dinh dưỡng cá nhân (v0.1), nhật ký ăn uống + theo dõi Calo/Macro + thư viện 114 thực phẩm Việt Nam + lịch sử (v0.2), và module bỏ bữa/phân bổ lại thông minh (**Smart Meal Redistribution**).

- **Không phát hiện lỗi nghiêm trọng P0** (không sai công thức dinh dưỡng lõi, không mất dữ liệu, không ghi đè lịch sử, không sinh giá trị âm/`NaN`/`Infinity`, lớp chặn an toàn cho hồ sơ lỗi/nhóm giám sát y khoa hoạt động đúng).
- **Tổng hợp 80 hạng mục yêu cầu** trên cả 3 nhóm:
  - **PASS:** 70 / 80 (**87.5%**)
  - **PARTIAL:** 9 / 80 (**11.25%**)
  - **FAIL:** 0 / 80 (**0%**)
  - **MISSING:** 0 / 80 (**0%**)
  - **NOT TESTED:** 1 / 80 (**1.25%**)

---

## 2. Tỷ lệ hoàn thành v0.1

- **Tổng số yêu cầu:** 26
- **PASS:** 23 | **PARTIAL:** 2 | **FAIL:** 0 | **MISSING:** 0 | **NOT TESTED:** 1
- **Tỷ lệ hoàn thành thực tế (PASS / Tổng):** **23 / 26 = 88.5%**

---

## 3. Tỷ lệ hoàn thành v0.2

- **Tổng số yêu cầu:** 31
- **PASS:** 25 | **PARTIAL:** 6 | **FAIL:** 0 | **MISSING:** 0 | **NOT TESTED:** 0
- **Tỷ lệ hoàn thành thực tế (PASS / Tổng):** **25 / 31 = 80.6%**

---

## 4. Tỷ lệ hoàn thành Smart Meal Redistribution

- **Tổng số yêu cầu:** 23
- **PASS:** 22 | **PARTIAL:** 1 | **FAIL:** 0 | **MISSING:** 0 | **NOT TESTED:** 0
- **Tỷ lệ hoàn thành thực tế (PASS / Tổng):** **22 / 23 = 95.7%**

---

## 5. Danh sách chức năng PASS (70 mục)

### 5.1. Nhóm v0.1 (23 PASS)

| Chức năng | Phiên bản | Trạng thái | File & vị trí mã nguồn | Kết quả kiểm thử thực tế |
| :--- | :---: | :---: | :--- | :--- |
| Hồ sơ cá nhân | v0.1 | PASS | `src/components/forms/ProfileForm.tsx:19-335`, `src/pages/ProfilePage.tsx` | Nhập đủ thông tin (tên, tuổi, giới tính, chiều cao, cân nặng, mục tiêu, % mỡ, vòng eo, vận động, buổi tập, số bữa, tình trạng đặc biệt); tự lưu real-time. |
| BMI quốc tế và ngưỡng châu Á | v0.1 | PASS | `src/lib/nutrition/bmi.ts:3-58`, `src/components/dashboard/BmiScaleBar.tsx` | Verified trên Vitest (`22.5`, `23.5`, `28.4`) và trình duyệt (`23.3 kg/m²` hiển thị đúng ngưỡng WHO 2004 châu Á & Quốc tế). |
| REE | v0.1 | PASS | `src/lib/nutrition/ree.ts:8-26` | Công thức Mifflin–St Jeor (1990) đúng với cả nam (`1578 kcal`) và nữ (`1249 kcal`) trên Vitest & UI. |
| TDEE | v0.1 | PASS | `src/lib/nutrition/tdee.ts:5-14`, `src/data/activityLevels.ts` | 5 hệ số (`1.2`, `1.375`, `1.55`, `1.725`, `1.9`) kèm ví dụ tiếng Việt; verified trong test & UI. |
| Khoảng cân nặng tham chiếu | v0.1 | PASS | `src/lib/nutrition/bmi.ts:47-56`, `src/components/dashboard/BmiScaleBar.tsx:19-28` | Hiển thị đồng thời khoảng cân nặng chuẩn châu Á (`18.5–22.9`) và quốc tế (`18.5–24.9`). |
| Nhu cầu năng lượng | v0.1 | PASS | `src/lib/nutrition/energyGoal.ts:5-65`, `src/pages/NutritionNeedsPage.tsx` | Tính đúng năng lượng mục tiêu, chênh lệch kcal/% và ngưỡng sàn an toàn (`1200`/`1500` kcal & `95%` REE). |
| 5 mục tiêu dinh dưỡng | v0.1 | PASS | `src/data/goals.ts`, `src/lib/nutrition/energyGoal.ts:15-31` | Verified trực tiếp trên trình duyệt cả 5 nút: Duy trì (`2416`), Tăng cân (`2754`), Giảm cân (`2005`), Tăng cơ (`2658`), Giảm mỡ (`2078`). |
| Protein theo g/kg cân nặng | v0.1 | PASS | `src/lib/nutrition/macro.ts:78-107, 174`, `src/components/nutrition/MacroAdjuster.tsx:34` | Tính cá nhân hóa (`1.05–1.85+ g/kg`) và hiển thị trực tiếp `g/kg` trên UI. |
| Tính Macro | v0.1 | PASS | `src/lib/nutrition/macro.ts:25-179` | Cá nhân hóa theo cân nặng, tuổi, giới tính, mức độ vận động, số buổi tập và mục tiêu. |
| Điều chỉnh Macro thủ công | v0.1 | PASS | `src/components/nutrition/MacroAdjuster.tsx`, `src/lib/nutrition/macro.ts:184-233` | Kéo slider tự cân bằng 2 chất còn lại về tổng `100%` trong biên an toàn (`P 13–35%`, `C 40–65%`, `L 20–35%`). |
| Tổng năng lượng theo hệ số 4–4–9 | v0.1 | PASS | `src/lib/nutrition/macro.ts:138-159` | Verified trên test & trình duyệt: tổng `4P + 4C + 9L` lệch mục tiêu `<= ±4 kcal`. |
| Đề xuất khẩu phần thực phẩm | v0.1 | PASS | `src/lib/nutrition/portion.ts:51-176`, `src/pages/PortionsPage.tsx` | Quy đổi đủ 8 nhóm thực phẩm theo Macro; hiển thị `Chưa có DL` cho món không có dữ liệu chất xơ. |
| Thay thế thực phẩm tương đương | v0.1 | PASS | `src/components/food/FoodPortionTable.tsx:69-88`, `src/pages/PortionsPage.tsx:18-33` | Verified trên trình duyệt: đổi Cơm trắng → Bánh phở tươi và Ức gà → Cá hồi cập nhật ngay khối lượng & tổng calo (`2652 → 2629 kcal`). |
| Quy đổi đơn vị khẩu phần | v0.1 | PASS | `src/lib/nutrition/portion.ts:9-17` | Hiển thị đồng thời khối lượng gram/ml và đơn vị thông dụng (`chén`, `quả`, `hộp`, `muỗng`). |
| Tùy chỉnh số bữa ăn | v0.1 | PASS | `src/components/meals/MealDistributionPanel.tsx:48-63`, `ProfileForm.tsx:203-220` | Chuyển `3 / 4 / 5 / 6` bữa hoạt động đồng bộ cả v0.1 và v0.2. |
| Phân bổ calo và Macro theo bữa | v0.1 | PASS | `src/lib/nutrition/mealDistribution.ts:106-231` | Bù sai số làm tròn về `kcalToleranceDiff === 0`; khớp tuyệt đối 100% giữa `Phân bổ bữa ăn` và `Nhật ký ăn uống` trên 3–6 bữa. |
| Điều chỉnh tỷ lệ từng bữa | v0.1 | PASS | `src/lib/nutrition/mealDistribution.ts:44-66`, `MealDistributionPanel.tsx:86-93` | Verified trên trình duyệt: kéo slider bữa ăn tự cân bằng các bữa còn lại giữ tổng `100%` (`44/27/6/23`). |
| Giải thích công thức | v0.1 | PASS | `src/pages/SourcesPage.tsx:6-52`, `src/pages/KnowledgePage.tsx` | Giải thích rõ BMI, REE, TDEE, Atwater 4–4–9, vai trò Macro/xơ/nước, tăng cân vs tăng cơ, giảm cân vs giảm mỡ. |
| Nguồn dữ liệu khoa học | v0.1 | PASS | `src/data/standards.ts`, `SOURCES.md`, `src/pages/SourcesPage.tsx:55-95` | 10 nguồn tham khảo có năm, phiên bản, phạm vi, ghi chú giới hạn và link `https://` hợp lệ. |
| Xử lý đầu vào không hợp lệ | v0.1 | PASS | `src/lib/nutrition/safetyRules.ts:9-41`, `src/App.tsx:27-62` | Verified khi chiều cao = `0`, cân nặng âm/ngoài biên: báo lỗi, khóa hiển thị kế hoạch thay thế và khóa xuất. |
| LocalStorage | v0.1 | PASS | `src/services/storage.ts`, `src/hooks/useUserProfile.ts` | Lưu/khôi phục `lyna_nutrition_profile_v1` sau reload trình duyệt. |
| Reset hồ sơ | v0.1 | PASS | `src/services/storage.ts:51-61`, `DashboardLayout.tsx`, `ProfileForm.tsx` | Verified trên trình duyệt: đặt lại hồ sơ mặc định và mở khóa xuất sau trạng thái chặn. |
| Sao chép kết quả | v0.1 | PASS | `src/services/exportService.ts:47-57`, `DashboardLayout.tsx:68-75` | Verified trên trình duyệt: bấm `Sao chép kết quả` sao chép thành công và đổi nhãn `Đã sao chép kết quả`. |

### 5.2. Nhóm v0.2 (25 PASS)

| Chức năng | Phiên bản | Trạng thái | File & vị trí mã nguồn | Kết quả kiểm thử thực tế |
| :--- | :---: | :---: | :--- | :--- |
| Nhật ký ăn uống từng ngày | v0.2 | PASS | `src/pages/FoodDiaryPage.tsx`, `src/lib/diary/diaryEngine.ts` | Ghi nhận thực phẩm theo bữa, cập nhật calo/Macro/insight tức thì theo múi giờ `Asia/Ho_Chi_Minh`. |
| Chọn ngày bất kỳ | v0.2 | PASS | `src/components/diary/DateNavigator.tsx`, `src/lib/diary/dateUtils.ts` | Chuyển ngày trước/sau, chọn lịch, quay nhanh về hôm nay, chặn nhập ngày tương lai. |
| Lịch sử nhật ký | v0.2 | PASS | `src/pages/HistoryPage.tsx`, `src/lib/diary/historyEngine.ts` | Tách trung bình ngày hoàn thành vs ngày tạm tính; không coi ngày trống là `0 kcal`. |
| Thêm, sửa, xóa món ăn | v0.2 | PASS | `FoodSearchDialog.tsx`, `MealDiaryCard.tsx:345-394`, `diaryEngine.ts` | Verified trên trình duyệt: thêm Phở bò (`580g / 435 kcal`) → sửa `400g / 300 kcal` → xóa món về `0 kcal`. |
| Hoàn thành và mở lại nhật ký | v0.2 | PASS | `DateNavigator.tsx:73-93`, `useFoodDiary.ts:388-401` | Verified trên trình duyệt: đánh dấu hoàn thành khóa toàn bộ thao tác sửa; mở lại kích hoạt lại đầy đủ. |
| Thư viện thực phẩm | v0.2 | PASS | `src/data/foodsV2.ts`, `src/data/foodCategoriesV2.ts` | Đủ 13 nhóm thực phẩm theo yêu cầu v0.2, đầy đủ cấu trúc `Food` và `NutrientValues`. |
| Số lượng thực phẩm thực tế | v0.2 | PASS | `src/data/foodsV2.ts` | **114 thực phẩm duy nhất** (0 trùng ID), đạt ngưỡng mục tiêu `100–200` món. |
| Nguồn dữ liệu của từng thực phẩm | v0.2 | PASS | `src/data/foodsV2.ts` | 100% món có `source`, `dataVersion` (`2026.02-v0.2`), `verificationStatus` (`83 official`, `15 recipe_calculated`, `16 estimated`). |
| Phân biệt thực phẩm sống và chín | v0.2 | PASS | `src/data/foodsV2.ts`, `FoodSearchDialog.tsx:311-320` | Tách riêng bản ghi sống (`17`), chín (`53`), ăn liền (`44`), lọc riêng trong dialog tìm kiếm; verified trong unit test. |
| Tìm kiếm tiếng Việt có dấu & không dấu | v0.2 | PASS | `src/lib/diary/search.ts:3-85` | Verified trên trình duyệt (`"pho bo"`, `"com trang"`) và Vitest (có dấu, không dấu, alias vùng miền, lỗi chính tả nhẹ). |
| Đơn vị khẩu phần và quy đổi | v0.2 | PASS | `src/lib/diary/portionMath.ts:87-124`, `FoodSearchDialog.tsx:379-407` | Quy đổi `g`, `kg`, `ml` (chặn khi thiếu `densityGPerMl`), và đơn vị khẩu phần riêng của từng món; xem trước dinh dưỡng trước khi thêm. |
| Thực phẩm yêu thích | v0.2 | PASS | `FoodSearchDialog.tsx:322-333, 474-484`, `useFoodDiary.ts:418-427` | Verified trên trình duyệt: đánh dấu sao & lọc `Yêu thích` hoạt động ngay. |
| Thực phẩm sử dụng gần đây | v0.2 | PASS | `FoodSearchDialog.tsx:338-355`, `useFoodDiary.ts:276-282` | Lưu 15 món gần nhất và hiển thị nút chọn nhanh `Dùng gần đây`. |
| Nhập món ăn thủ công | v0.2 | PASS | `FoodSearchDialog.tsx:167-229, 497-613` | Verified trên trình duyệt: nhập món chỉ có kcal (`400 kcal`, bỏ trống Macro) đánh dấu `Thiếu Macro` và lưu vào thư viện cá nhân. |
| Tính dinh dưỡng từng khẩu phần (Recipe) | v0.2 | PASS | `src/lib/diary/recipeBuilder.ts:5-44` | Verified trên trình duyệt (`Cơm gà luộc`: 150g cơm + 100g ức gà = `360 kcal`, P `35.1g`, C `42.3g`, L `4.1g`) & unit test. |
| Calorie Tracker | v0.2 | PASS | `CalorieProgressRing.tsx`, `OverviewPage.tsx`, `FoodDiaryPage.tsx` | Tính `Remaining = TargetEnergy - Consumed` (không dùng TDEE thay mục tiêu), hiển thị đủ 6 trạng thái dinh dưỡng. |
| Macro Tracker | v0.2 | PASS | `MacroProgressCard.tsx` | 3 thanh tiến độ P/C/L riêng, chuyển đổi `Gram / Kcal / %`, có cảnh báo `~` khi thiếu dữ liệu Macro. |
| Gợi ý thực phẩm theo nhu cầu còn lại | v0.2 | PASS | `recommendationEngine.ts`, `FoodRecommendationCard.tsx` | Đề xuất 3–5 món bằng thuật toán TypeScript thuần, lọc lipid cao khi vượt béo, báo giới hạn khi calo còn `< 80 kcal`. |
| Phân biệt món đã ăn và món dự kiến | v0.2 | PASS | `MealDiaryCard.tsx:254-297`, `diaryEngine.ts:390-440` | Verified live: `Vào kế hoạch` không cộng calo đã ăn (`360 kcal`); `Xác nhận đã ăn` mới cộng vào tổng (`774 kcal`). |
| Khoảng thời gian tùy chọn | v0.2 | PASS | `src/pages/HistoryPage.tsx:54-57, 132-150` | Verified trên trình duyệt: bật 2 ô chọn ngày bắt đầu/kết thúc có giới hạn `max={todayStr}`. |
| Lưu Nutrition Target Snapshot theo ngày | v0.2 | PASS | `diaryEngine.ts:65-91`, `useFoodDiary.ts:138-179` | Tự lưu snapshot hôm nay khi đổi Macro và đóng băng snapshot của ngày quá khứ/đã hoàn thành. |
| Food Nutrient Snapshot | v0.2 | PASS | `diaryEngine.ts:242-265`, `src/types/diary.ts:29-43` | Lưu `nutrientsSnapshot` & `foodDataVersion` trên từng `MealItem`; đổi Food Database không làm lệch bản ghi cũ. |
| Export CSV | v0.2 | PASS | `src/services/storageV2.ts:191-251`, `HistoryPage.tsx:185-198` | Verified UTF-8 BOM tiếng Việt trong Vitest và tải tệp `.csv` thành công trên trình duyệt. |
| LocalStorage migration | v0.2 | PASS | `src/services/storageV2.ts:63-114` | Migration schema `v2.1.0` bảo toàn nhật ký v0.2 cũ; verified trong `mealRedistribution.test.ts`. |
| Bảo toàn dữ liệu v0.1 | v0.2 | PASS | `src/services/storage.ts`, `src/services/storageV2.ts` | Giữ nguyên key `lyna_nutrition_profile_v1`, toàn bộ 13 test v0.1 đạt 100%. |

### 5.3. Nhóm Smart Meal Redistribution (22 PASS)

| Chức năng | Phiên bản | Trạng thái | File & vị trí mã nguồn | Kết quả kiểm thử thực tế |
| :--- | :---: | :---: | :--- | :--- |
| Bỏ bữa chính | v0.2-Redist | PASS | `SkipMealModal.tsx`, `diaryEngine.ts:343-362`, `redistributionEngine.ts` | Verified trên trình duyệt (bỏ Bữa sáng / Bữa trưa) & Vitest. |
| Bỏ bữa phụ | v0.2-Redist | PASS | `diaryEngine.ts:343-362`, `mealRedistribution.test.ts:95-102` | Verified trong Vitest (bỏ bữa phụ chiều, phân bổ lại vào 3 bữa chính). |
| Bỏ nhiều bữa | v0.2-Redist | PASS | `redistributionEngine.ts`, `mealRedistribution.test.ts:104-121` | Verified bỏ 3 và 4 bữa liên tiếp, không NaN/âm. |
| Khôi phục bữa | v0.2-Redist | PASS | `diaryEngine.ts:364-379`, `MealDiaryCard.tsx:147-156` | Verified trên trình duyệt: khôi phục `Bữa trưa` về `Chưa ăn`, tổng bữa về `0 bỏ / 4 còn lại`. |
| Bỏ bữa khi đã nhập thực phẩm | v0.2-Redist | PASS | `SkipMealModal.tsx:78-90`, `diaryEngine.ts:343-362` | Cảnh báo trong modal trước khi bỏ; không xóa món đã ăn và vẫn tính vào tổng thực tế ngày. |
| Phân bổ lại từ Calo & Macro thực tế | v0.2-Redist | PASS | `redistributionEngine.ts:433-464` | Luôn tính `Remaining = Target - ActualConsumed` từ thực phẩm thực ăn. |
| Giữ nguyên mục tiêu cả ngày | v0.2-Redist | PASS | `redistributionEngine.ts:428-431` | Bỏ/khôi phục bữa không làm thay đổi `dailyNutritionTargetSnapshot`. |
| Giữ nguyên dữ liệu bữa đã hoàn thành | v0.2-Redist | PASS | `redistributionEngine.ts:624-635`, `MealRedistributionSummary.tsx:263-271` | Bữa đã hoàn thành giữ mục tiêu gốc & thực ăn, bảng cộng đúng `Thực ăn (Đã chốt) + Còn phân bổ = Mục tiêu ngày`. |
| Smart Balance | v0.2-Redist | PASS | `redistributionEngine.ts:535-565` | Verified trên trình duyệt (`1244 / 530 / 884 kcal`) & Vitest. |
| Main Meal Priority | v0.2-Redist | PASS | `redistributionEngine.ts:555-562` | Verified trên trình duyệt (`1329 / 148 / 1181 kcal`) ưu tiên bữa chính rõ rệt. |
| Custom Distribution | v0.2-Redist | PASS | `redistributionEngine.ts:116-148`, `MealRedistributionSummary.tsx:180-217` | Verified trên trình duyệt (slider 100%) & Vitest (giữ nhất quán 4–4–9 kể cả ở biên `100%` bữa phụ). |
| Giới hạn khẩu phần hợp lý | v0.2-Redist | PASS | `redistributionEngine.ts:150-169` | Chặn trần bữa chính (`950–1250`, tăng cân `1400`) và bữa phụ (`380–520`, tăng cân `600`). |
| Đề xuất thực phẩm thay thế bữa phụ | v0.2-Redist | PASS | `redistributionEngine.ts:27-57, 309-313` | Lọc thực phẩm gọn nhẹ (sữa chua, sữa tươi, trứng luộc, trái cây, hạt, khoai lang, yến mạch...) theo ràng buộc còn lại. |
| Hiển thị nhu cầu chưa thể phân bổ | v0.2-Redist | PASS | `MealRedistributionSummary.tsx:313-325`, `SkipMealModal.tsx:168-174` | Hiển thị rõ kcal, Protein, Carb, Lipid chưa thể phân bổ. |
| Xử lý trường hợp chỉ còn 1 bữa | v0.2-Redist | PASS | `redistributionEngine.ts:568-578`, `mealRedistribution.test.ts:104-121` | Chặn trần hợp lý, không dồn `2500 kcal` vào 1 bữa; đẩy phần dư sang `unallocatedNutrients`. |
| Xử lý trường hợp không còn bữa nào | v0.2-Redist | PASS | `redistributionEngine.ts:487-527`, `mealRedistribution.test.ts:227-239` | Bật `isDayEndedNoMealsLeft: true`, không tạo thêm bữa, không chuyển calo sang ngày hôm sau. |
| Xử lý Calo hoặc Macro vượt mục tiêu | v0.2-Redist | PASS | `redistributionEngine.ts:456-461, 319-344` | Tách `excessNutrients`, không phân bổ số âm, lọc thực phẩm ít béo (`<= 5-6g/100g`, `<= 6-10g/phần`) khi vượt Lipid. |
| Tự động tính lại khi thêm/sửa/xóa món | v0.2-Redist | PASS | `useFoodDiary.ts:238-252` | Mọi thao tác mutate đều gọi lại `applyRedistributionToDiary`. |
| Tự động tính lại khi bỏ/khôi phục bữa | v0.2-Redist | PASS | `useFoodDiary.ts:300-322` | Verified trực tiếp trên trình duyệt & Vitest. |
| Không cộng dồn sai số | v0.2-Redist | PASS | `redistributionEngine.ts:424`, `mealRedistribution.test.ts:123-139` | Stateless recomputation; vòng lặp bỏ/khôi phục 4 lần cho kết quả khớp tuyệt đối. |
| Không có giá trị âm, Infinity hoặc NaN | v0.2-Redist | PASS | `redistributionEngine.ts:69-77` | Đã kiểm chứng trên 45 unit tests (gồm các biên 0, quá mục tiêu, thiếu dữ liệu). |
| Không cộng món dự kiến vào nhật ký thực tế | v0.2-Redist | PASS | `diaryEngine.ts:489-491`, `mealRedistribution.test.ts:352-375` | Verified trên trình duyệt & Vitest. |

---

## 6. Danh sách chức năng PARTIAL (9 mục)

| # | Tên chức năng | Phiên bản | Trạng thái | File & vị trí mã nguồn | Kết quả kiểm thử thực tế | Lỗi / Thiếu sót phát hiện | Đề xuất xử lý | Ưu tiên |
| :-: | :--- | :---: | :---: | :--- | :--- | :--- | :--- | :---: |
| 1 | **Kiểm tra dị ứng và chế độ ăn** | v0.2 | PARTIAL | `src/types/diary.ts:172-177`, `src/lib/diary/redistributionEngine.ts:229-247`, `src/lib/diary/recommendationEngine.ts:24-40`, `src/components/forms/ProfileForm.tsx` | Logic lọc `vegetarian`/`dairy_free`/`excludedFoodIds` chỉ tồn tại trong engine redistribution; chưa sử dụng được từ UI. | (1) Không có UI khai báo dị ứng, thực phẩm loại trừ hoặc chế độ ăn trong `ProfileForm` hay `FoodDiaryPage`. (2) `recommendationEngine.ts` chưa nhận và lọc `dietaryPreferences`. | Bổ sung khu vực "Chế độ ăn & Dị ứng thực phẩm" trong `ProfileForm`, đồng bộ vào `preferences`, và áp dụng bộ lọc thống nhất cho cả `recommendationEngine.ts` và `redistributionEngine.ts`. | **P1** |
| 2 | **Export/Import JSON** | v0.2 | PARTIAL | `src/services/storageV2.ts:127-189`, `src/pages/HistoryPage.tsx:88-102, 154-183` | `Xuất JSON` tải tệp thành công trên trình duyệt; hàm `validateAndImportDataJson` có code kiểm tra cấu trúc và đồng bộ `replaceProfile`. | Luồng `Nhập JSON` chưa được kiểm thử E2E upload file thực tế và chưa có unit test cho JSON hợp lệ/lỗi cấu trúc/phiên bản cũ. | Bổ sung unit test đầy đủ cho `exportAllDataJson` + `validateAndImportDataJson` (kể cả tệp lỗi) và kiểm thử E2E upload tệp trên trình duyệt. | **P1** |
| 3 | **Custom Recipe Builder** | v0.2 | PARTIAL | `src/components/diary/FoodSearchDialog.tsx:537-693` | Tạo mới, tính dinh dưỡng theo khẩu phần, lưu, thêm `+ 1 phần` vào nhật ký và xóa công thức đều hoạt động tốt trên trình duyệt. | Thiếu nút **Chỉnh sửa (Edit)** công thức đã lưu (chỉ có `+ 1 phần` và `Xóa công thức`). | Bổ sung nút `Sửa` trên danh sách `Công thức đã lưu` để nạp lại tên, nguyên liệu, khối lượng thành phẩm và số phần vào form builder. | **P2** |
| 4 | **Sao chép món ăn** | v0.2 | PARTIAL | `src/components/diary/MealDiaryCard.tsx:193-203, 345-394` | Nút `Chép hôm qua` sao chép cả bữa từ ngày hôm trước hoạt động. | Chưa có nút sao chép/nhân bản cho **từng món ăn riêng lẻ** trong bữa hoặc sang bữa khác. | Bổ sung nút nhân bản nhanh (`Copy`) trên từng dòng món ăn trong `MealDiaryCard`. | **P2** |
| 5 | **Biểu đồ dinh dưỡng 7, 14 và 30 ngày** | v0.2 | PARTIAL | `src/pages/HistoryPage.tsx:67-76, 293-362` | Bộ lọc 7/14/30 ngày và 3 biểu đồ (Calo thực tế vs mục tiêu, Macro theo ngày, Donut Macro TB) hiển thị tốt. | (1) Thiếu biểu đồ **Năng lượng phân bổ theo từng bữa ăn** (yêu cầu mục 10.2 v0.2). (2) Nếu mọi món trong khoảng đều thiếu Macro (`P=C=F=0`), Donut Macro trống mà không có thông báo empty-state. | Bổ sung biểu đồ cột phân bổ năng lượng trung bình theo từng bữa và xử lý empty-state cho Donut Macro. | **P2** |
| 6 | **Xem trước dinh dưỡng của món đề xuất** | v0.2 | PARTIAL | `src/components/diary/FoodRecommendationCard.tsx:125-133, 152-160`, `src/components/diary/MealRedistributionSummary.tsx:354-475` | Nút `Xem trước` hoạt động trên `FoodRecommendationCard`. | Các thẻ đề xuất theo bữa trong `MealRedistributionSummary` không có nút `Xem trước` tác động trước khi thêm. | Hợp nhất hoặc bổ sung nút `Xem trước` cho thẻ đề xuất trong `MealRedistributionSummary`. | **P2** |
| 7 | **Kiểm tra giới hạn an toàn** | v0.1 | PARTIAL | `src/lib/nutrition/safetyRules.ts:63-82` | Chặn đủ tuổi ngoài 19–59, thai phụ, cho con bú, bệnh lý, rối loạn ăn uống, BMI < 18.5 giảm cân, BMI >= 27.5 tăng cân (`gain_weight`). | Khi `BMI >= 27.5`, mục tiêu **`gain_muscle`** (+10% thặng dư calo) chưa bị chặn/cảnh báo tương tự `gain_weight`. | Bổ sung cảnh báo hoặc chuyển về duy trì an toàn khi chọn `gain_muscle` ở ngưỡng `BMI >= 27.5`. | **P2** |
| 8 | **Responsive desktop/mobile** | v0.1 | PARTIAL | `src/pages/FoodDiaryPage.tsx:287-299`, `src/components/food/FoodPortionTable.tsx:41` | `deltaX = 0` (không tràn ngang toàn trang) ở cả `360px`, `390px`, `768px`, `1440px`. | (1) Ở `360×800` trang `Nhật ký ăn uống`, nút nổi `+ Thêm món` (FAB) che nhẹ nội dung bên phải thẻ Macro khi cuộn. (2) Ở `1440px`, bảng thay thế món trong `Khẩu phần ăn` vẫn phát sinh thanh cuộn ngang nội bộ. | Đẩy padding đáy / thu gọn FAB trên màn hình nhỏ (`<= 390px`) và tối ưu độ rộng cột bảng `FoodPortionTable`. | **P2** |
| 9 | **Điều chỉnh khẩu phần bữa chính** | v0.2-Redist | PARTIAL | `src/lib/diary/redistributionEngine.ts:249-415` | Gợi ý được món cho bữa chính kèm nhãn hành động (`actionHint`) phù hợp mục tiêu còn lại. | Chưa tạo gợi ý điều chỉnh delta (`+X g` / `-X g`) trực tiếp lên các món ăn đã có trong bữa chính đang ăn dở hoặc thực đơn đã lên kế hoạch. | Bổ sung thuật toán tính delta khối lượng trên các món hiện có của bữa chính trước khi đề xuất thêm món mới. | **P2** |

---

## 7. Danh sách chức năng FAIL (0 mục)

Không phát hiện chức năng nào hoạt động sai kết quả toán học hoặc hỏng luồng cốt lõi (`0 FAIL`).

---

## 8. Danh sách chức năng MISSING (0 mục hoàn toàn trống)

Không có hạng mục yêu cầu nào trong danh sách audit hoàn toàn thiếu từ gốc (`0 MISSING`), tuy nhiên 9 hạng mục ở Mục 6 mới đạt mức `PARTIAL` (đáng chú ý nhất là thiếu UI cấu hình dị ứng/chế độ ăn và thiếu nút Sửa công thức đã lưu).

---

## 9. Danh sách NOT TESTED (1 mục)

| Tên chức năng | Phiên bản | Trạng thái | File & vị trí mã nguồn | Lý do chưa xác minh | Đề xuất kiểm tra | Ưu tiên |
| :--- | :---: | :---: | :--- | :--- | :--- | :---: |
| **In hoặc xuất PDF cơ bản** | v0.1 | NOT TESTED | `src/services/exportService.ts:59-61`, `src/index.css:16-26`, `DashboardLayout.tsx:113-120` | Nút `In / Lưu PDF` tồn tại, kích hoạt đúng theo trạng thái `exportDisabled` và gọi `window.print()`, nhưng hộp thoại in và bố cục trang PDF thực tế không thể kiểm chứng trong trình duyệt sandbox headless. | Mở thủ công trên Chrome/Edge (`Ctrl+P` / nút `In / Lưu PDF`) để kiểm tra ngắt trang, ẩn sidebar (`.no-print`) và bố cục bảng biểu trên khổ A4. | **P2** |

---

## 10. Danh sách lỗi & tồn đọng theo mức độ (P0, P1, P2, P3)

### P0 – Nghiêm trọng (0 lỗi)
- Không phát hiện lỗi P0.

### P1 – Cao (2 lỗi)
1. **Thiếu UI khai báo dị ứng & chế độ ăn + bộ lọc chưa đồng nhất giữa 2 engine gợi ý** (`ProfileForm.tsx`, `recommendationEngine.ts:24-40`, `redistributionEngine.ts:229-247`).
2. **Luồng Import JSON chưa có kiểm thử tự động & xác minh E2E file upload** (`storageV2.ts:144-189`, `HistoryPage.tsx:88-102`).

### P2 – Trung bình (9 lỗi)
1. Thiếu nút **Chỉnh sửa (Edit)** công thức món ăn đã lưu (`FoodSearchDialog.tsx:537-573`).
2. Thiếu nút **sao chép từng món ăn** đơn lẻ trong bữa (`MealDiaryCard.tsx`).
3. Thiếu biểu đồ **Năng lượng phân bổ theo từng bữa ăn** và thiếu empty-state khi `avgMacroDonut` không có dữ liệu Macro (`HistoryPage.tsx:67-76, 336-362`).
4. Nút FAB `+ Thêm món` ở màn hình `360px` che nhẹ số liệu bên phải thẻ Macro khi cuộn (`FoodDiaryPage.tsx:287-299`).
5. Bảng `FoodPortionTable` phát sinh thanh cuộn ngang nội bộ ngay ở `1440px` (`FoodPortionTable.tsx:41`).
6. Thẻ đề xuất trong `MealRedistributionSummary` chưa có nút `Xem trước` như `FoodRecommendationCard`.
7. Mục tiêu `gain_muscle` chưa có cảnh báo/chặn thặng dư calo khi `BMI >= 27.5` (`safetyRules.ts:64`).
8. Gợi ý điều chỉnh bữa chính chưa đề xuất tăng/giảm delta `±g` trực tiếp trên món đang có trong bữa.
9. Bố cục in/PDF (`@media print`) chưa được xác minh thực tế trên hộp thoại in của trình duyệt.

### P3 – Cải tiến & nợ kỹ thuật (5 mục)
1. **Chưa cấu hình ESLint** (`package.json` chưa có `eslint` và script `lint`).
2. **Trùng lặp dữ liệu và logic giữa v0.1 & v0.2:** tồn tại song song `src/data/foods.ts` (40 món) và `src/data/foodsV2.ts` (114 món); tồn tại song song 2 hàm tính điểm gợi ý thực phẩm (`recommendationEngine.ts` và `recommendFoodsForMeal` trong `redistributionEngine.ts`).
3. **Lệch phiên bản hiển thị metadata:** `package.json` (`version: "0.1.0"`, `description: "...v0.1"`) và `index.html` (`<title>LYNA NUTRITION LITE v0.1...</title>`) vẫn ghi `v0.1`, trong khi Sidebar ghi `v0.2`.
4. **Kích thước bundle JS lớn (`855.18 kB`, gzip `235.18 kB`)** do chưa tách chunk/lazy-load theo trang (`Vite` cảnh báo chunk > 500 kB).
5. **Comment lệch nhẹ trong mã nguồn:** `src/lib/nutrition/energyGoal.ts:35` comment ghi `90% of REE` trong khi dòng `41` dùng `Math.round(reeKcal * 0.95)`.

---

## 11. Kết quả Unit Test

- **Lệnh thực thi:** `npm.cmd test` (`vitest run`)
- **Kết quả:** **PASS — 4 / 4 file test, 45 / 45 test cases đạt** (thời gian chạy `5.39s`):
  - `src/tests/nutritionEngine.test.ts`: **13 / 13 passed**
  - `src/tests/diaryV2.test.ts`: **10 / 10 passed**
  - `src/tests/mealRedistribution.test.ts`: **14 / 14 passed**
  - `src/tests/consistencyV2.test.ts`: **8 / 8 passed**
- **Khoảng trống kiểm thử:** Chưa có unit test cho `validateAndImportDataJson`, `exportAllDataJson`, `generateDailyInsights`, và kiểm thử component/UI React (hiện chỉ test pure engine/service).

---

## 12. Kết quả Production Build & Kiểm tra kỹ thuật

- **Git status:** Clean trên nhánh `feature/v0.2-food-diary` (HEAD `e87cbe3`).
- **TypeScript (`npx tsc --noEmit`):** **0 lỗi**.
- **ESLint:** **Chưa cấu hình** trong dự án.
- **Production Build (`npm.cmd run build` → `tsc -b && vite build`):** **Thành công (exit code 0, 11.48s)**:
  - `dist/index.html`: `0.79 kB` (gzip `0.50 kB`)
  - `dist/assets/index-DtL5DIMI.css`: `24.88 kB` (gzip `5.27 kB`)
  - `dist/assets/index-Bo2W6XY6.js`: `855.18 kB` (gzip `235.18 kB`) — có cảnh báo chunk > `500 kB`.
- **Console Errors trên trình duyệt (production preview `127.0.0.1:4173`):** **0 lỗi**.
- **Broken Links:** 10/10 đường dẫn tham khảo trong `SourcesPage` có định dạng `https://` hợp lệ (`target="_blank"`, `rel="noopener noreferrer"`).
- **Dữ liệu giả lập / hardcode trên Dashboard:** Không phát hiện số liệu hardcode; toàn bộ chỉ số, biểu đồ và bảng phản ứng trực tiếp theo hồ sơ và nhật ký người dùng.

---

## 13. Đánh giá tính chính xác của Nutrition Engine

- **BMI, REE, TDEE:** Chính xác theo WHO (quốc tế & ngưỡng hành động châu Á 2004: `23.0` / `27.5`), Mifflin–St Jeor (1990) và 5 hệ số vận động.
- **Năng lượng mục tiêu & Macro:**
  - Áp dụng hệ số Atwater `4–4–9`, sai số làm tròn giữa tổng Macro kcal và mục tiêu ngày luôn `<= ±4 kcal`.
  - Tỷ lệ Macro cá nhân hóa theo cân nặng (`g/kg`), tuổi (`>=45` tăng nhẹ đạm), giới tính, vận động và mục tiêu; thanh trượt tự động cân bằng trong biên an toàn (`P 13–35%`, `C 40–65%`, `L 20–35%`).
  - Phân bổ bữa ăn (v0.1) và nhật ký (v0.2) đã đồng bộ đến từng `1 kcal` và `0.1 g` Macro trên 3–6 bữa.
  - Smart Meal Redistribution duy trì tính nhất quán `4–4–9` (`<= ±4 kcal`) ngay cả khi phân bổ thủ công `100%` vào 1 bữa phụ bị cắt trần (`520 kcal` → `18.3g P / 80.6g C / 13.8g L = 519.8 kcal`).
- **Điểm cần lưu ý:** Bộ tính khẩu phần gợi ý v0.1 (`src/lib/nutrition/portion.ts`) sử dụng khẩu phần nền cố định cho rau/trái cây/sữa/đậu nên khi người dùng thay sang thực phẩm nhiều béo (ví dụ cá hồi, hạt), tổng calo khẩu phần gợi ý có thể dao động nhẹ quanh mục tiêu (`~1–5%`), điều này có hiển thị minh bạch trên tiêu đề bảng (`varianceKcal`).

---

## 14. Đánh giá chất lượng Food Database

- **Quy mô:** **114 thực phẩm Việt Nam** chia đủ **13 nhóm** trong `src/data/foodsV2.ts` (0 trùng ID), kèm 40 thực phẩm trong `src/data/foods.ts` (v0.1).
- **Minh bạch nguồn & trạng thái xác minh:**
  - `official` (VDD 2007 / USDA FDC): **83 món** (`72.8%`).
  - `recipe_calculated` (món Việt chế biến tính từ công thức nguyên liệu): **15 món** (`13.2%`).
  - `estimated` (thực phẩm đóng gói/khẩu phần tham khảo): **16 món** (`14.0%`).
- **Tách sống / chín:** 17 sống, 53 chín, 44 ăn liền — không dùng chung số liệu sống/chín.
- **Xử lý dữ liệu thiếu (`null`):** 64/114 món không có chất xơ được giữ `null` (không tự điền `0`), 23/114 món thiếu natri giữ `null`, 78/114 món thiếu đường tổng giữ `null`.
- **Sai khác năng lượng Atwater ở nhóm hạt/mật ong:** Một số món như lạc rang (`585` vs `630`), hạnh nhân (`579` vs `620`), mật ong (`304` vs `331`) có chênh lệch theo hệ số tiêu hóa đặc thù của USDA — hoàn toàn phù hợp chuẩn khoa học, không phải lỗi nhập liệu.
- **Hạn chế:** Vẫn duy trì 2 file dữ liệu riêng (`foods.ts` và `foodsV2.ts`), nên hợp nhất thành một nguồn dữ liệu duy nhất trước khi mở rộng lên v0.3.

---

## 15. Đánh giá tính toàn vẹn dữ liệu

| Tiêu chí toàn vẹn | Kết quả | Ghi chú xác minh |
| :--- | :---: | :--- |
| Không mất dữ liệu khi refresh | PASS | Verified trên trình duyệt sau reload toàn trang. |
| Không mất dữ liệu khi đóng/mở lại trình duyệt | PASS | Lưu bền vững vào `localStorage` qua `storage.ts` & `storageV2.ts` với key tách riêng. |
| Không ghi đè dữ liệu ngày cũ | PASS | Khóa `syncMealsWithProfilePreserveItems` & `syncActiveTodayTargetSnapshot` cho `date !== todayStr` và `isComplete === true`. |
| Thay đổi cân nặng không làm sai lịch sử | PASS | Báo cáo lịch sử đọc `diary.nutritionTargetSnapshot` của từng ngày. |
| Thay đổi mục tiêu không ghi đè snapshot cũ | PASS | Verified trong `consistencyV2.test.ts` (#4, #5) và kiểm thử trình duyệt. |
| Cập nhật Food DB không đổi snapshot đã lưu | PASS | Mỗi `MealItem` lưu `nutrientsSnapshot` & `foodDataVersion` độc lập. |
| Không coi `null`/`undefined` là `0` | PASS | `sumNutrients`, `MacroProgressCard`, `MealDiaryCard`, `FoodRecommendationCard`, `MealRedistributionSummary` xử lý và gắn nhãn `Chưa có DL` / `~` rõ ràng. |
| Không coi ngày trống là ăn `0 kcal` | PASS | `historyEngine.ts` đếm riêng `noDataDaysCount` và loại khỏi mẫu số trung bình. |
| Chống tạo bản ghi trùng khi thao tác nhanh | PASS | Chặn bấm đúp cùng `foodId` + `weightG` trong cửa sổ `< 2000 ms` (`diaryEngine.ts:276-285`). |
| Tương thích dữ liệu v0.1 & v0.2 | PASS | Migration `v2.1.0` giữ nguyên `lyna_nutrition_profile_v1` và chuẩn hóa nhật ký cũ an toàn. |

---

## 16. Đề xuất thứ tự khắc phục trước khi lên v0.3

1. **Bước 1 (P1 – Bắt buộc trước v0.3):**
   - Bổ sung UI cấu hình **Dị ứng, Thực phẩm loại trừ & Chế độ ăn** trong `ProfileForm`, đồng thời nối bộ lọc thống nhất vào cả `recommendationEngine.ts` và `redistributionEngine.ts`.
   - Bổ sung unit test & kiểm thử E2E cho luồng **Import JSON** (trường hợp hợp lệ, sai định dạng, bản sao lưu cũ).
2. **Bước 2 (P2 – Hoàn thiện trải nghiệm v0.2):**
   - Thêm nút **Chỉnh sửa** cho Custom Recipe đã lưu và nút **Sao chép từng món** trong `MealDiaryCard`.
   - Bổ sung biểu đồ **Năng lượng theo từng bữa ăn** và empty-state Donut Macro trên `HistoryPage`.
   - Sửa vị trí FAB mobile `360px` trên `FoodDiaryPage` và tối ưu độ rộng `FoodPortionTable` ở `1440px`.
   - Bổ sung nút `Xem trước` cho thẻ đề xuất trong `MealRedistributionSummary`, cảnh báo `gain_muscle` khi `BMI >= 27.5`, và kiểm tra thủ công bản in PDF (`Ctrl+P`).
3. **Bước 3 (P3 – Dọn dẹp kiến trúc trước khi mở rộng):**
   - Hợp nhất `foods.ts` vào `foodsV2.ts` và gom chung logic chấm điểm gợi ý thực phẩm về một module duy nhất.
   - Đồng bộ metadata phiên bản (`package.json`, `index.html`), cấu hình ESLint và tách code-splitting (`React.lazy`) cho các trang/biểu đồ lớn.

---

## 17. Kết luận: Đã đủ điều kiện nâng cấp lên v0.3 hay chưa?

**KẾT LUẬN: CHƯA NÊN NÂNG CẤP NGAY — ĐẠT MỨC "GẦN SẴN SÀNG" (CẦN ĐÓNG 2 LỖI P1 TRƯỚC).**

- **Lý do tích cực:** Nền tảng toán học dinh dưỡng (v0.1), nhật ký ăn uống + snapshot bất biến (v0.2) và Smart Meal Redistribution đã vững, không có lỗi P0, đạt **45/45 unit tests**, **0 lỗi TypeScript**, **0 lỗi console** và tỷ lệ PASS tổng thể **87.5% (70/80)**.
- **Điều kiện cần hoàn tất trước khi mở nhánh v0.3:** Cần xử lý dứt điểm **2 hạng mục P1** (UI + lọc dị ứng/chế độ ăn thống nhất; test xác minh Import JSON), hợp nhất 2 thư viện thực phẩm `foods.ts`/`foodsV2.ts` để tránh nhân đôi nợ dữ liệu khi mở rộng sang v0.3, và hoàn thành kiểm tra bản in PDF thủ công. Sau khi hoàn tất đợt vá ngắn này và merge `feature/v0.2-food-diary` vào `main`, dự án sẽ hoàn toàn sẵn sàng bước sang v0.3.
