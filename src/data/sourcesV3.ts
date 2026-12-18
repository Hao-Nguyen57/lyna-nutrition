export interface DataSourceRecord {
  id: string;
  category: 'reference_standard' | 'food_composition' | 'methodology';
  title: string;
  organization: string;
  version: string;
  publishedYear: string;
  accessedDate: string;
  url: string;
  locator: string;
  scope: string;
  conditions: string;
  usageStatus:
    | 'active_primary'
    | 'active_fallback'
    | 'reference_fulltext'
    | 'overview_only'
    | 'catalog_only';
  transparencyNote?: string;
}

export const DATA_SOURCES_V3: DataSourceRecord[] = [
  {
    id: 'vdd_2025_book',
    category: 'reference_standard',
    title: 'Nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam (Phiên bản năm 2025)',
    organization: 'Bộ Y tế – Viện Dinh dưỡng Quốc gia (Nhà xuất bản Y học)',
    version: 'Phiên bản năm 2025 (Toàn văn kèm Phụ lục 1–7 & Tháp dinh dưỡng)',
    publishedYear: '2025',
    accessedDate: '2026-12-15',
    url: 'https://viendinhduong.vn/',
    locator:
      'Bảng 1–45, Phụ lục 1–7 (tr. 9–199) & Tháp dinh dưỡng cho người trưởng thành (Chiến lược Quốc gia về Dinh dưỡng 2021–2030, tầm nhìn 2045)',
    scope:
      'Chiều cao/cân nặng tham chiếu người Việt Nam (Bảng 1), CHCB & NCNLKN theo 3 mức HĐTL (Bảng 2–5), cân đối AMDR (Glucid 50–65%, Lipid 20–25%, Protein 13–20% · 0,93 g/kg theo PDCAAS 0,89), 12 chất khoáng (Bảng 13–25), 14 vitamin (Bảng 26–40), nhu cầu nước (30–40 mL/kg) & 3 chất điện giải Na/K/Cl (Bảng 41–45) và Tháp dinh dưỡng người trưởng thành.',
    conditions:
      'Áp dụng tra cứu tham khảo cho người Việt Nam theo tuổi, giới, mức hoạt động thể lực và tình trạng sinh lý. Giá trị dinh dưỡng tham chiếu (Codex NRVs) trong sách chỉ dùng cho ghi nhãn thực phẩm, KHÔNG dùng để xác định nhu cầu cá nhân.',
    usageStatus: 'reference_fulltext',
    transparencyNote:
      'Toàn bộ bảng số liệu từ ấn phẩm 2025 đã được tích hợp trực tiếp để: (1) tra cứu tại trang Nguồn dữ liệu, (2) đề xuất Macro, 14 Vitamin, 12 Khoáng chất, Nước & Điện giải theo đúng đối tượng/lứa tuổi trong Hồ sơ cá nhân & Nhu cầu dinh dưỡng, và (3) đối chiếu lượng hấp thu từ bữa ăn tại trang Vitamin & khoáng chất (có thể chuyển đổi qua lại với chuẩn quốc tế NASEM DRI v0.3).',
  },
  {
    id: 'vdd_2026_overview',
    category: 'reference_standard',
    title: 'Những điểm cập nhật về Nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam (Phiên bản 2026)',
    organization: 'Viện Dinh dưỡng Quốc gia – Bộ Y tế Việt Nam',
    version: 'Phiên bản 2026 (bài tổng quan công bố 03/08/2026)',
    publishedYear: '2026',
    accessedDate: '2026-12-09',
    url: 'https://viendinhduong.vn/vi/proper-nutrition-and-health/dinh-duong-hop-ly-va-suc-khoe/nhung-diem-cap-nhat-ve-nhu-cau-dinh-duong-khuyen-nghi-cho-nguoi-viet-nam-6a70094d06fb0c475f0ac123',
    locator: 'Bài viết tổng quan (PGS. TS. Vũ Thị Thu Hiền)',
    scope: 'Xác nhận phiên bản 2026, nguyên tắc cân đối khẩu phần, lưu ý NRV chỉ dùng ghi nhãn thực phẩm chứ không thay mục tiêu cá nhân.',
    conditions: 'Trang web công khai chỉ đăng bài tổng quan, chưa công bố toàn văn bảng số liệu vi chất chi tiết theo tuổi/giới của ấn phẩm 2026.',
    usageStatus: 'overview_only',
    transparencyNote:
      'Không suy diễn số 2026 từ bản 2016. Toàn bộ mốc số vi chất trong v0.3 sử dụng chuẩn thay thế đã đối chiếu bảng gốc là National Academies (NASEM/IOM) DRI qua NIH ODS, WHO Natri và EFSA Nước, và ghi rõ từng nguồn trên giao diện.',
  },
  {
    id: 'nasem_dri_vitamins_elements',
    category: 'reference_standard',
    title: 'Dietary Reference Intakes (DRIs): Recommended Dietary Allowances, Adequate Intakes & Tolerable Upper Intake Levels',
    organization: 'National Academies of Sciences, Engineering, and Medicine (NASEM / IOM) – qua NIH Office of Dietary Supplements (ODS)',
    version: 'DRI Summary Tables (1997–2019; cập nhật Ca/Vit D 2011, K/Na 2019)',
    publishedYear: '1997–2019',
    accessedDate: '2026-12-09',
    url: 'https://ods.od.nih.gov/HealthInformation/nutrientrecommendations.aspx',
    locator: 'NCBI Bookshelf NBK56068 (Summary Tables: Vitamins, Elements, ULs), NBK56070 (2011 Ca/Vit D), NBK545442 (2019 K/Na)',
    scope: 'Mốc RDA, AI và UL cho 23 vi chất (Vitamin A, C, D, E, K, B1–B12 và Canxi, Sắt, Magiê, Kẽm, Kali, Phospho, Iốt, Selen, Đồng, Mangan) theo nhóm tuổi trưởng thành 19–30, 31–50, 51–70, >70 và giới tính tham chiếu.',
    conditions: 'Áp dụng cho người trưởng thành khỏe mạnh. UL chỉ so sánh khi khớp đúng phạm vi nguồn nạp (total_diet); UL riêng cho thực phẩm bổ sung/tăng cường (Vitamin E, Magiê, Niacin, Folate tổng hợp, Retinol tiền chất) KHÔNG đem so sánh với tổng thực phẩm thông thường.',
    usageStatus: 'active_fallback',
    transparencyNote:
      'Được chọn làm chuẩn thay thế có đối chiếu bảng gốc khi chưa tiếp cận được bảng số liệu gốc phiên bản Việt Nam 2026. Mốc Sắt (18% sinh khả dụng) và Kẽm phụ thuộc cấu trúc khẩu phần.',
  },
  {
    id: 'who_sodium_2025',
    category: 'reference_standard',
    title: 'WHO Fact Sheet: Sodium reduction & Guideline: Sodium intake for adults and children',
    organization: 'World Health Organization (WHO)',
    version: 'Guideline 2012 · Fact Sheet cập nhật 2025',
    publishedYear: '2012 / 2025',
    accessedDate: '2026-12-09',
    url: 'https://www.who.int/news-room/fact-sheets/detail/sodium-reduction',
    locator: 'Mục Key facts & Recommendations for reducing sodium (< 2.000 mg/ngày natri)',
    scope: 'Giới hạn theo hướng dẫn cho người lớn: dưới 2.000 mg natri/ngày (tương đương < 5 g muối/ngày).',
    conditions: 'Là mốc giới hạn trên mang tính hướng dẫn phòng bệnh không lây nhiễm, KHÔNG phải mục tiêu cần ăn cho đủ.',
    usageStatus: 'active_primary',
  },
  {
    id: 'efsa_water_2010',
    category: 'reference_standard',
    title: 'Scientific Opinion on Dietary Reference Values for water',
    organization: 'European Food Safety Authority (EFSA NDA Panel)',
    version: 'EFSA Journal 2010; 8(3):1459',
    publishedYear: '2010',
    accessedDate: '2026-12-09',
    url: 'https://www.efsa.europa.eu/en/efsajournal/pub/1459',
    locator: 'Table 13 – Summary of Adequate Intakes for total water (Females 2.0 L/day, Males 2.5 L/day)',
    scope: 'Mức tiêu thụ đủ (AI) tổng nước từ CẢ đồ uống VÀ thực phẩm: 2.000 mL/ngày (nữ trưởng thành) và 2.500 mL/ngày (nam trưởng thành).',
    conditions: 'Áp dụng ở nhiệt độ môi trường ôn hòa và mức hoạt động thể lực trung bình (PAL ~1,6). Không trừ một tỷ lệ nước thực phẩm giả định để tự tạo chỉ tiêu nước uống.',
    usageStatus: 'active_primary',
  },
  {
    id: 'fao_vn_fct_2017_catalog',
    category: 'food_composition',
    title: '(Viet Nam, 2017) Vietnamese Food Composition Table – FAO/INFOODS Catalog',
    organization: 'Bộ Y tế Việt Nam / FAO INFOODS',
    version: 'Ấn bản 2017 (302 trang, Print-only)',
    publishedYear: '2017',
    accessedDate: '2026-12-09',
    url: 'https://www.fao.org/food-composition/tables-and-databases/detail/(viet-nam--2017)-vietnamese-food-composition-table/en',
    locator: 'Trang danh mục FAO INFOODS (Partners: Print-only / Printed book)',
    scope: 'Xác nhận ấn phẩm Bảng thành phần thực phẩm Việt Nam 2017 hiện chỉ phát hành dạng sách in, chưa có bộ CSV/JSON công khai trực tuyến.',
    conditions: 'Trang danh mục không thay thế bảng số liệu gốc hay quyền tái sử dụng. Do đó dữ liệu vi chất & độ ẩm v0.3 sử dụng USDA FoodData Central SR Legacy (CC0 Public Domain) làm nguồn trích xuất có thể kiểm chứng từng mã FDC.',
    usageStatus: 'catalog_only',
  },
  {
    id: 'usda_sr_legacy_2018',
    category: 'food_composition',
    title: 'USDA FoodData Central – Standard Reference (SR) Legacy Foods CSV',
    organization: 'U.S. Department of Agriculture, Agricultural Research Service (USDA ARS)',
    version: 'FoodData_Central_sr_legacy_food_csv_2018-04 (Public Domain / CC0 1.0)',
    publishedYear: '2018',
    accessedDate: '2026-12-09',
    url: 'https://fdc.nal.usda.gov/data-documentation/',
    locator: 'food.csv, food_nutrient.csv, nutrient.csv (mã bản ghi FDC:xxxxxx gắn trên từng thực phẩm)',
    scope: 'Thành phần 24 vi chất và hàm lượng nước (Nutrient ID 1051) trên 100 g phần ăn được cho các thực phẩm đối chiếu trực tiếp, thực phẩm tương đương và công thức nguyên liệu.',
    conditions: 'Dữ liệu chuẩn hóa chạy hoàn toàn offline trên thiết bị, không dùng API key. Thực phẩm sống và chín tách biệt hoàn toàn. Giá trị khuyết giữ null (không điền 0). Biotin (B7) và Iốt không có dữ liệu trong bộ SR Legacy 2018-04 nên hiển thị "Chưa đủ dữ liệu".',
    usageStatus: 'active_primary',
  },
  {
    id: 'fao_infoods_matching_1_2',
    category: 'methodology',
    title: 'FAO/INFOODS Guidelines for Food Matching (Version 1.2)',
    organization: 'Food and Agriculture Organization of the United Nations (FAO)',
    version: 'Version 1.2',
    publishedYear: '2012',
    accessedDate: '2026-12-09',
    url: 'https://www.fao.org/fileadmin/templates/food_composition/documents/upload/INFOODSGuidelinesforFoodMatching_version_1_2.pdf',
    locator: 'Toàn văn hướng dẫn đối chiếu tên loài, trạng thái sống/chín, chế biến, tăng cường vi chất',
    scope: 'Quy tắc ghép thực phẩm Việt Nam sang bản ghi USDA FDC: phân tách rõ đối chiếu trực tiếp (verified) và ước tính từ thực phẩm tương đương (estimated); không dùng chung số liệu sống/chín.',
    conditions: 'Các món không tìm được bản ghi cùng trạng thái chế biến phù hợp được giữ trống minh bạch.',
    usageStatus: 'active_primary',
  },
  {
    id: 'vdd_online_2026',
    category: 'food_composition',
    title: 'Viện Dinh dưỡng Quốc gia Việt Nam – Công cụ Giá trị dinh dưỡng thực phẩm & món ăn',
    organization: 'Viện Dinh dưỡng Quốc gia – Bộ Y tế Việt Nam (viendinhduong.vn)',
    version: '2026.12-vdd',
    publishedYear: '2026',
    accessedDate: '2026-12-18',
    url: 'https://viendinhduong.vn/vi/cong-cu-va-tien-ich/gia-tri-dinh-duong-thuc-pham',
    locator: 'Dữ liệu bảng thành phần thực phẩm & món ăn theo suất (VPF) trên cổng thông tin Viện Dinh dưỡng',
    scope: 'Mở rộng thư viện thực phẩm Việt Nam (vddFoods) và các món ăn theo suất chuẩn VPF (vddDishes) kèm hồ sơ vi chất quy đổi trên 100 g phần ăn được.',
    conditions: 'Giữ nguyên giá trị khuyết (null) không gán thành 0; các món VPF theo suất chuẩn không quy đổi gam và không tự đưa vào thuật toán tính thực đơn gram.',
    usageStatus: 'active_primary',
  },
];

export const DATA_SOURCE_MAP_V3: Record<string, DataSourceRecord> = Object.fromEntries(
  DATA_SOURCES_V3.map((s) => [s.id, s])
);
