# CHANGELOG

## v0.6.0 – User Accounts & Customer Management (2026-12-31)

### Tính năng mới
- **Hệ thống tài khoản Supabase Auth & Chế độ khách (`src/lib/supabase/client.ts`, `src/contexts/AuthContext.tsx`, `src/components/auth/*`)**:
  - Hỗ trợ đầy đủ đăng ký (họ tên, email, mật khẩu >= 8 ký tự, đồng ý Điều khoản sử dụng & Chính sách bảo mật có lưu phiên bản), xác thực email kèm gửi lại email xác thực, đăng nhập/đăng xuất, quên & đặt lại mật khẩu (`PASSWORD_RECOVERY`), đổi mật khẩu, chỉnh sửa thông tin tài khoản và gửi/hủy yêu cầu xóa tài khoản.
  - Giữ nguyên hoàn toàn Chế độ khách cục bộ cho người chưa đăng nhập; chỉ yêu cầu đăng nhập cho **Khách hàng của tôi** và đồng bộ trực tuyến.
  - Tự động dọn sạch bộ nhớ phiên tạm của tài khoản (`lyna_v06_account_cache_*`) khi đăng xuất mà không ảnh hưởng dữ liệu Chế độ khách.
- **Module Khách hàng của tôi (`src/pages/CustomersPage.tsx`, `src/components/customers/*`, `src/contexts/CustomerWorkspaceContext.tsx`)**:
  - Quản lý nhiều hồ sơ khách hàng độc lập và hồ sơ dinh dưỡng cho chính mình; cấp mã khách hàng tự động theo từng chủ tài khoản (`KH-0001`, `KH-0002`...).
  - Tìm kiếm theo tên/mã/SĐT/ghi chú, lọc theo trạng thái theo dõi, sắp xếp, chỉnh sửa, quản lý ghi chú tư vấn (`customer_notes`), lưu trữ, khôi phục và xóa hồ sơ có xác nhận.
  - Bộ chuyển đổi nhanh khách hàng ở thanh tiêu đề, thanh nhận diện cố định khách hàng đang quản lý và trạng thái đồng bộ (`Đang lưu...` / `Đã lưu` / `Mất mạng · Thử lại` / `Hết phiên · Đăng nhập lại`).
  - Kiểm soát chuyển đổi khách hàng bất đồng bộ (flush theo đúng `customerId` trước khi chuyển, kiểm tra `switchEpochRef` loại bỏ phản hồi cũ và gắn React `key` theo khách hàng để không lẫn trạng thái giữa các hồ sơ).
- **Supabase Database Schema & Bảo mật RLS (`supabase/migrations/20261231042326_v060_core_schema.sql`, `supabase/migrations/20261231042406_v060_rls_and_security.sql`)**:
  - Thiết kế 12 bảng dữ liệu chuẩn hóa gắn `owner_id` và `customer_id`, bật RLS toàn bộ, thu hồi quyền `PUBLIC`/`anon`, áp dụng policy theo `(select auth.uid())`, cùng trigger chặn sửa trái phép `owner_id`, `customer_id`, `meal_plan_id`, `author_id`, `user_id` và `default_customer_id`.
- **Chuyển dữ liệu LocalStorage & JSON (`src/lib/migration/localToCloudMigration.ts`, `src/components/migration/LocalMigrationModal.tsx`)**:
  - Phát hiện dữ liệu cục bộ trên thiết bị, hỗ trợ sao lưu JSON trước khi chuyển, chọn tạo mới hoặc gộp vào khách hàng hiện có với cơ chế khử trùng lặp, hỗ trợ nhập từ tệp JSON khi đổi trình duyệt/domain, không tự động xóa LocalStorage cũ.
- **Kiểm thử & Tài liệu bàn giao (`src/tests/v60UserAccountsAndCustomers.test.ts`, `docs/V0.6.0_HANDOFF_GUIDE.md`, `docs/V0.6.0_TEST_AND_SECURITY_REPORT.md`)**:
  - Tổng **233/233 test PASS** (26 file test), **59/59 kiểm thử cô lập RLS & API trực tiếp** giữa 2 tài khoản A/B trên Supabase dev/staging, 0 cảnh báo Security Advisors, đã kiểm thử Chrome Desktop & Mobile.

## v0.5.0 – v0.5.4 (Tóm tắt các mốc trước v0.6.0)
- **v0.5.4**: Tối ưu thuật toán tìm kiếm tiếng Việt có dấu/không dấu chính xác theo từ nguyên và tích hợp tìm kiếm sản phẩm Lyna (S2, S3, Ultra Colostrum) thống nhất giữa Tra cứu và Nhật ký.
- **v0.5.3**: Nâng cấp Food Nutrition Explorer 2 cột, đánh giá BMI trẻ em 3–18 tuổi theo VDD QĐ 3777/QĐ-BYT & WHO 2006/2007 và công thức REE Schofield trẻ em.
- **v0.5.2**: Theo dõi axit béo thiết yếu đồng bộ Tổng quan, thang màu vi chất mới, lịch sử cân nặng theo thời điểm và xuất PDF Tổng quan cá nhân.
- **v0.5.0 – v0.5.1**: Tích hợp 3 sản phẩm Lyna (*Ultra Colostrum*, *Nordic Seal Omega-3 S2*, *Nordic Seal Omega-3 S3*), mở rộng thư viện 1.300+ thực phẩm/món ăn VDD và đồng bộ nước pha sữa non.

## v0.4.0 – Smart Meal Planner (Giai đoạn 1: Thực đơn 7 ngày) (2026-12-10)

### Tính năng mới
- **Tạo và quản lý thực đơn 7 ngày (`src/types/mealPlan.ts`, `src/lib/planner/mealPlannerEngine.ts`, `src/lib/planner/allergySafety.ts`, `src/pages/MealPlannerPage.tsx`)**:
  - Cho phép chọn ngày bắt đầu theo múi giờ địa phương (mặc định hôm nay), hiển thị màn hình tóm tắt xác nhận mục tiêu calo/macro, cấu trúc bữa ăn, dị ứng/chế độ ăn và chọn mức độ lặp món (*Ưu tiên đa dạng* hoặc *Cho phép lặp món*).
  - Tạo thực đơn 7 ngày liên tiếp từ dữ liệu thực phẩm & công thức thực tế hiện có (ưu tiên món Việt Nam), giữ cấu trúc dữ liệu mở rộng sẵn `durationDays` cho 14–30 ngày sau này, không tự đưa món vào Nhật ký khi mới tạo và không bịa thêm số liệu vi chất (giữ `null` / *"Chưa có dữ liệu"* cho các chất chưa phủ như Biotin, Iốt).
  - Bộ lọc dị ứng nghiêm ngặt (`allergySafety.ts`): khi có dị ứng hoạt động, không coi món tổng hợp hoặc món tự tạo chưa xác minh thành phần là an toàn.
  - Hỗ trợ thêm món thủ công vào bữa đang mở từ thư viện hiện có (`FoodSearchDialog`) khi thư viện chưa đủ đa dạng dưới bộ lọc chặt.
- **Đổi món có xem trước (`SwapPlannedItemModal.tsx`)**: Đề xuất món thay thế kèm khẩu phần theo mục tiêu bữa, hiển thị bảng xem trước chênh lệch Calo/Macro/vi chất của món, bữa và cả ngày; chỉ áp dụng sau xác nhận; không sửa bản ghi nhật ký đã ăn hay món đã khóa khác.
- **Khóa & mở khóa món**: Biểu tượng và nhãn *Đã khóa*; bảo toàn nguyên vẹn khi tạo lại 1 ngày hoặc 7 ngày và tự tính lại phần mục tiêu còn lại cho các món chưa khóa; yêu cầu xác nhận mở khóa trước khi đổi hoặc xóa trực tiếp.
- **Bỏ & khôi phục bữa ăn trong thực đơn (`SkipPlannedMealModal.tsx`)**: Bảo toàn danh sách món để khôi phục, loại bữa bỏ khỏi tổng dự kiến ngày, tái phân bổ lại các bữa đang mở bằng quy tắc & giới hạn trần v0.2 (`SMART_BALANCE`, `MAIN_MEAL_PRIORITY`, `CUSTOM_DISTRIBUTION`), hiển thị rõ phần calo/macro chưa phân bổ và giữ nguyên tuyệt đối dữ liệu đã ghi bên Nhật ký.
- **Xác nhận đã ăn và đồng bộ hai chiều với Nhật ký (`ConfirmEatenModal.tsx`, `useFoodDiary.ts`, `diaryEngine.ts`)**:
  - Hỗ trợ xác nhận từng món hoặc cả bữa với ô chỉnh khối lượng thực tế và cập nhật Calo/Macro trực tiếp trước khi lưu.
  - Chống tạo bản ghi trùng bằng khóa `plannedItemId` (bấm nhanh, tải lại trang, thử lại sau lỗi lưu bán phần); phát hiện món đã nhập thủ công cùng bữa để chọn liên kết hoặc ghi mới; tự gỡ liên kết `diaryEntryId` trên kế hoạch khi bản ghi tương ứng bị xóa ở Nhật ký mà không xóa món kế hoạch; chặn xác nhận cho ngày tương lai.
  - Cảnh báo khi mục tiêu hồ sơ hiện tại đã thay đổi so với snapshot lúc lập thực đơn mà không âm thầm ghi đè kế hoạch cũ.
- **Lưu trữ `v4.0.0` & Điều hướng (`storageV2.ts`, `DashboardLayout.tsx`, `App.tsx`)**:
  - Lưu thực đơn tại `lyna_nutrition_meal_plan_v4`, bổ sung `mealPlan` vào sao lưu/khôi phục JSON có kiểm tra hợp lệ (không ghi đè dữ liệu cũ khi file lỗi; tương thích ngược bản sao lưu v0.1–v0.3) và tự làm sạch liên kết hỏng khi khôi phục.
  - Bổ sung mục **Thực đơn 7 ngày** vào thanh điều hướng Desktop và ngăn kéo *Thêm* trên Mobile (giữ nguyên thanh 5 icon cố định trên Mobile).
- **Kiểm thử tự động (`v4SmartMealPlanner.test.ts`)**: Bổ sung 7 bộ kiểm thử cho tạo thực đơn, lọc dị ứng nghiêm ngặt, đổi món, khóa/mở khóa, bỏ/khôi phục bữa & tái phân bổ, xác nhận đã ăn chống trùng & xử lý lỗi bán phần, đồng bộ ngược khi xóa bên Nhật ký và sao lưu/khôi phục JSON (tổng **85/85 test PASS**).

## v0.3.0 – Micronutrients & Hydration (2026-12-09)

### Tính năng mới
- **Quản lý nguồn & Ma trận kiểm chứng (`sourcesV3.ts`, `SOURCES.md`, `VERIFICATION_MATRIX.md`, `SourcesPage.tsx`)**: Tách biệt hoàn toàn tập dữ liệu mốc tham chiếu theo hồ sơ (NASEM/IOM DRI 1997–2019 qua NIH ODS, WHO Natri `< 2.000 mg`, EFSA Tổng nước AI `2.000/2.500 mL`, ghi chú minh bạch VDD 2026 tổng quan & FAO VN FCT 2017 bản in) và dữ liệu thành phần thực phẩm trích xuất trực tiếp từ USDA FoodData Central SR Legacy (2018-04, CC0) kèm bảng độ phủ theo chất ngay trong app.
- **Tầng dữ liệu 24 vi chất & độ ẩm (`micronutrientDefinitions.ts`, `micronutrientReferences.ts`, `foodMicronutrientsV3.ts`)**: Phủ 101/114 thực phẩm (71 đối chiếu trực tiếp, 30 tương đương/công thức), giữ trống minh bạch 13 món chưa có bản ghi đồng trạng thái sống/chín và gắn nhãn *"Chưa đủ dữ liệu"* cho Biotin (B7) & Iốt (0% trong SR Legacy). Hỗ trợ nhập vi chất tùy chọn (*Người dùng nhập*) cho món tự tạo và cộng tỷ lệ cho Custom Recipe.
- **Nhật ký Nước uống & Liên kết đồ uống có calo 1:1 (`hydrationEngine.ts`, `HydrationTrackerCard.tsx`)**: Ghi nhanh `+150/+250/+500 mL`, nhập tùy chỉnh có kiểm tra dữ liệu & chống bấm đúp, tách biệt rõ **nước lọc**, **tổng thể tích đồ uống** (so với mục tiêu cá nhân tùy chọn) và **tổng nước ước tính từ đồ uống + thực phẩm** (so với EFSA AI khi đủ điều kiện). Liên kết `hydrationLinkId` 1:1 giữa đồ uống có calo ở bữa ăn và mục Nước uống giúp không cộng trùng thể tích, calo, macro, vi chất hay độ ẩm.
- **Tab Vitamin & khoáng chất (`MicronutrientsPage.tsx`, `micronutrientEngine.ts`, `micronutrientHistoryEngine.ts`, `micronutrientRecommendationEngine.ts`)**:
  - Phân tích theo ngày (11 vi chất ưu tiên + mở rộng đủ 24 chất), giới hạn WHO Natri riêng biệt (*"Đã chạm mốc giới hạn"* tại 2.000 mg), kiểm tra phạm vi UL (`total_diet` vs bổ sung/tăng cường), diễn giải trung lập không kết luận thiếu chất từ tổng chưa đầy đủ hoặc dưới AI.
  - Báo cáo 7 & 30 ngày tính trung bình đúng mẫu số trên ngày hoàn thành đủ dữ liệu, nhóm mốc khi mốc thay đổi trong kỳ, quy tắc hiển thị xu hướng (`>=3/7` hoặc `>=10/30` ngày) và mở chi tiết từng ngày.
  - Gợi ý thực phẩm Việt Nam giàu vi chất lọc chặt dị ứng/chế độ ăn/natri, chặn thêm vào bữa đã bỏ, xem trước chênh lệch trước khi thêm hoặc thay món, không tự chèn và không can thiệp quy tắc phân bổ Macro v0.2.
- **Lưu trữ v3.0.0, Xuất CSV & In PDF (`storageV2.ts`, `index.css`)**: Migration lặp an toàn từ v0.1/v0.2 (không tự điền vi chất hồi cứu vào ngày cũ; hỗ trợ nút ước tính hồi cứu chủ động lưu riêng), kiểm tra & làm sạch `hydrationLinkId` khi import JSON, bổ sung CSV riêng cho Vi chất và Nước uống (giữ nguyên CSV v0.2), và tối ưu `@media print` A4.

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
