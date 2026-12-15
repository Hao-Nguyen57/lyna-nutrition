# SOURCES.md – Nguồn dữ liệu khoa học & Tiêu chuẩn dinh dưỡng (v0.1 – v0.3)

Tài liệu này liệt kê đầy đủ hai tập dữ liệu tách biệt: **(1) Mốc tham chiếu theo hồ sơ** và **(2) Dữ liệu thành phần thực phẩm** trong **LYNA NUTRITION v0.1 – v0.3**. Toàn bộ ma trận kiểm chứng từng chất và từng mã bản ghi thực phẩm được ghi chi tiết trong [VERIFICATION_MATRIX.md](./VERIFICATION_MATRIX.md).

---

## 1. Mốc tham chiếu năng lượng, thể trạng & Macro (v0.1 – v0.2)

| Chỉ số / Tiêu chuẩn | Công thức / Ngưỡng áp dụng | Nguồn khoa học | Năm / Phiên bản | Đường dẫn tham khảo |
| :--- | :--- | :--- | :--- | :--- |
| **REE** (Năng lượng nghỉ) | Nam: `10×kg + 6.25×cm - 5×tuổi + 5`<br>Nữ: `10×kg + 6.25×cm - 5×tuổi - 161` | Mifflin MD, St Jeor ST, et al. (*Am J Clin Nutr*) | 1990 · Vol. 51(2) | https://pubmed.ncbi.nlm.nih.gov/2305711/ |
| **BMI Quốc tế** | `<18.5` Thiếu cân; `18.5–24.9` Bình thường; `25.0–29.9` Thừa cân; `>=30.0` Béo phì | World Health Organization (WHO) | 2010 | https://www.who.int/europe/news-room/fact-sheets/item/a-healthy-lifestyle---who-recommendations |
| **BMI Ngưỡng châu Á** | Điểm hành động sức khỏe cộng đồng: `23.0 kg/m²` (tăng nguy cơ) và `27.5 kg/m²` (nguy cơ cao) | WHO Expert Consultation (*The Lancet*) | 2004 · 363(9403) | https://pubmed.ncbi.nlm.nih.gov/14726171/ |
| **Cân đối P : L : G & Khuyến nghị VN (2025)** | Glucid `50–65%` (phức hợp ≥70%), Lipid `20–25%`, Protein `13–20%` (`0,93 g/kg/ngày` theo PDCAAS 0,89); 12 khoáng chất, 14 vitamin, nước, điện giải & Tháp dinh dưỡng người trưởng thành | Bộ Y tế – Viện Dinh dưỡng Quốc gia (*NXB Y học*) | 2025 · Toàn văn (Bảng 1–45, Phụ lục 1–7) | https://viendinhduong.vn/ |
| **Cân đối P : L : G (VN 2016)** | Protein `13–20%`, Lipid `20–25%`, Glucid `55–65%`; hệ số `4–4–9` | Viện Dinh dưỡng Quốc gia Việt Nam – Bộ Y tế | 2016 · QĐ 2615/QĐ-BYT | https://viendinhduong.vn/ |
| **Protein dinh dưỡng thể thao** | `1.4–2.0 g/kg/ngày` cho mục tiêu tăng cơ / bảo toàn cơ khi giảm mỡ | International Society of Sports Nutrition (Jäger R, et al.) | 2017 · JISSN 14:20 | https://jissn.biomedcentral.com/articles/10.1186/s12970-017-0177-8 |
| **Đường tự do** | `< 10%` tổng năng lượng (khuyến nghị có điều kiện `< 5%`) | WHO Guideline: Sugars intake for adults and children | 2015 | https://www.who.int/publications/i/item/9789241549028 |
| **Chất xơ** | `>= 25 g/ngày` cho người từ 10 tuổi trở lên | WHO Carbohydrate intake guideline | 2023 | https://www.who.int/publications/i/item/9789240073593 |

---

## 2. Mốc tham chiếu Vi chất & Nước uống (v0.3 · Ngày truy cập: 09/12/2026)

| Hạng mục | Nguồn & Phiên bản | Vị trí bảng / Phạm vi áp dụng | Điều kiện sử dụng & Minh bạch | Đường dẫn |
| :--- | :--- | :--- | :--- | :--- |
| **Nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam (Phiên bản 2025 – Toàn văn)** | Bộ Y tế – Viện Dinh dưỡng Quốc gia (*Nhà xuất bản Y học*, chủ biên PGS. TS. Trần Thanh Dương, Trương Tuyết Mai, Vũ Thị Thu Hiền) | Bảng 1–45, Phụ lục 1–7 (tr. 9–199) & Tháp dinh dưỡng cho người trưởng thành (bìa sau) · Tích hợp trong `src/data/vdd2025Reference.ts` | Cung cấp đầy đủ bảng tra cứu tham khảo (chiều cao/cân nặng, CHCB/HĐTL, năng lượng, đa lượng, 12 khoáng chất, 14 vitamin, nước, điện giải Na/K/Cl và Tháp dinh dưỡng 2021–2030) ngay trên trang **Nguồn dữ liệu**. Phân tách rõ Codex NRVs (chỉ dùng ghi nhãn) với nhu cầu cá nhân; giữ nguyên mốc NASEM DRI/WHO/EFSA trong bộ tính toán tự động v0.3 để đảm bảo nhất quán dữ liệu nhật ký. | https://viendinhduong.vn/ |
| **Khuyến nghị Việt Nam 2026 (Tổng quan)** | Viện Dinh dưỡng Quốc gia – *Những điểm cập nhật về nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam* (03/08/2026) | Bài tổng quan (PGS. TS. Vũ Thị Thu Hiền) | Xác nhận phiên bản 2026 và nguyên tắc **không dùng NRV ghi nhãn làm mục tiêu cá nhân**. Chưa công bố bảng số vi chất 2026 trực tuyến nên không suy diễn từ số 2016; v0.3 sử dụng chuẩn thay thế đối chiếu bảng gốc bên dưới. | https://viendinhduong.vn/vi/proper-nutrition-and-health/dinh-duong-hop-ly-va-suc-khoe/nhung-diem-cap-nhat-ve-nhu-cau-dinh-duong-khuyen-nghi-cho-nguoi-viet-nam-6a70094d06fb0c475f0ac123 |
| **23 Vi chất (Vitamin A, C, D, E, K, B1–B12 & Ca, Fe, Mg, Zn, K, P, I, Se, Cu, Mn)** | National Academies (NASEM / IOM) **Dietary Reference Intakes (DRIs)** qua NIH Office of Dietary Supplements (1997–2019; Ca/Vit D 2011; K/Na 2019) | NCBI Bookshelf `NBK56068` (Summary Tables), `NBK56070`, `NBK545442` · Nhóm tuổi trưởng thành `19–30`, `31–50`, `51–70`, `>70` theo giới tính | Ghi rõ từng loại mốc (`RDA`, `AI`, `UL`). Dưới `AI` không suy ra thiếu. `UL` chỉ đối chiếu khi `intakeScope === 'total_diet'`; các `UL` riêng cho viên bổ sung/tăng cường (Vitamin E, Magiê, Niacin, Folate tổng hợp) hoặc retinol tiền chất (Vitamin A) **không** so sánh với tổng thực phẩm thông thường. | https://ods.od.nih.gov/HealthInformation/nutrientrecommendations.aspx |
| **Natri (Giới hạn hướng dẫn)** | World Health Organization (WHO) – *Sodium reduction* Fact Sheet (2025) & Guideline (2012) | Key facts & Recommendations: người lớn **`< 2.000 mg natri/ngày`** (`< 5 g` muối) | Hiển thị như **giới hạn trên theo hướng dẫn**, tuyệt đối không hiển thị thành mục tiêu cần ăn cho đủ. Tại đúng `2.000 mg` hiển thị *"Đã chạm mốc giới hạn"*. | https://www.who.int/news-room/fact-sheets/detail/sodium-reduction |
| **Tổng nước (EFSA)** | European Food Safety Authority (EFSA NDA Panel, 2010) – *Dietary Reference Values for water* (`EFSA Journal 2010; 8(3):1459`) | Table 13 – AI tổng nước (từ **đồ uống + thực phẩm**): **`2.000 mL/ngày`** (nữ), **`2.500 mL/ngày`** (nam) | Điều kiện nhiệt độ ôn hòa, PAL ~1,6. Giữ tách biệt hoàn toàn với mục tiêu đồ uống cá nhân tự đặt; không trừ tỷ lệ nước từ thức ăn để tự tạo chỉ tiêu nước uống. | https://www.efsa.europa.eu/en/efsajournal/pub/1459 |

---

## 3. Dữ liệu thành phần thực phẩm (v0.2 – v0.3 · 114 thực phẩm)

1. **FAO INFOODS Catalog – *(Viet Nam, 2017) Vietnamese Food Composition Table* (Bộ Y tế, 302 trang):** Truy cập ngày `09/12/2026` tại https://www.fao.org/food-composition/tables-and-databases/detail/(viet-nam--2017)-vietnamese-food-composition-table/en. Trang danh mục xác nhận đây là **ấn phẩm sách in (Print-only)**, không có tệp dữ liệu máy đọc công khai; trang danh mục không thay thế bảng số liệu hay quyền tái sử dụng.
2. **USDA FoodData Central – SR Legacy Foods CSV (`FoodData_Central_sr_legacy_food_csv_2018-04`, CC0 Public Domain):** Tải trực tiếp ngày `09/12/2026` từ https://fdc.nal.usda.gov/data-documentation/. Dùng làm nguồn trích xuất offline cho 24 vi chất và hàm lượng nước (`Nutrient ID 1051`) trong `src/data/foodMicronutrientsV3.ts`, gắn mã `FDC:xxxxxx` trên từng bản ghi.
3. **FAO/INFOODS Guidelines for Food Matching (Version 1.2, 2012):** https://www.fao.org/fileadmin/templates/food_composition/documents/upload/INFOODSGuidelinesforFoodMatching_version_1_2.pdf — áp dụng nghiêm ngặt: tách biệt thực phẩm sống và chín, phân loại rõ `verified` (đối chiếu trực tiếp, 71 món) và `estimated` (ước tính từ thực phẩm tương đương hoặc công thức từ nguyên liệu xác minh, 30 món), giữ trống minh bạch 13 món không có bản ghi đồng trạng thái.
4. **Độ phủ theo chất trên 114 thực phẩm:** 22/24 vi chất và độ ẩm đạt độ phủ **76,3% – 88,6%**; riêng **Biotin (B7)** và **Iốt** có độ phủ **0%** trong USDA SR Legacy 2018-04 nên luôn hiển thị *"Chưa đủ dữ liệu"* (trừ khi người dùng tự nhập).

---

## 4. Nguyên tắc minh bạch & Miễn trừ y khoa

- Không tự điền `0` cho giá trị khuyết (`null`); số `0` chỉ dùng khi bản ghi gốc công bố `0`.
- Không tự suy đoán tình trạng sinh lý; với người ngoài phạm vi trưởng thành khỏe mạnh (`< 19 tuổi`, mang thai, cho con bú, bệnh lý đặc biệt, hạn chế dịch/điện giải), hệ thống vẫn cho ghi nhật ký và xem tổng đã ghi nhưng tắt mốc tự động và gợi ý tương ứng.
- Ứng dụng không chẩn đoán thiếu chất, ngộ độc hay mất nước; không đề xuất liều thực phẩm bổ sung hay thay đổi phác đồ y tế.
