# SOURCES.md – Nguồn dữ liệu khoa học & Tiêu chuẩn dinh dưỡng

Tài liệu này liệt kê đầy đủ các công thức, ngưỡng tham chiếu và nguồn dữ liệu thực phẩm được sử dụng trong **LYNA NUTRITION LITE v0.1**.

## 1. Công thức và Tiêu chuẩn dinh dưỡng

| Chỉ số / Tiêu chuẩn | Công thức / Ngưỡng áp dụng | Nguồn khoa học | Năm / Phiên bản | Đường dẫn tham khảo |
| :--- | :--- | :--- | :--- | :--- |
| **REE** (Năng lượng nghỉ) | Nam: `10×kg + 6.25×cm - 5×tuổi + 5`<br>Nữ: `10×kg + 6.25×cm - 5×tuổi - 161` | Mifflin MD, St Jeor ST, et al. (*Am J Clin Nutr*) | 1990 · Vol. 51(2) | https://pubmed.ncbi.nlm.nih.gov/2305711/ |
| **BMI Quốc tế** | `<18.5` Thiếu cân; `18.5–24.9` Bình thường; `25.0–29.9` Thừa cân; `>=30.0` Béo phì | World Health Organization (WHO) | 2010 | https://www.who.int/europe/news-room/fact-sheets/item/a-healthy-lifestyle---who-recommendations |
| **BMI Ngưỡng châu Á** | Điểm hành động sức khỏe cộng đồng: `23.0 kg/m²` (tăng nguy cơ) và `27.5 kg/m²` (nguy cơ cao) | WHO Expert Consultation (*The Lancet*) | 2004 · 363(9403) | https://pubmed.ncbi.nlm.nih.gov/14726171/ |
| **Cân đối P : L : G (VN)** | Protein `13–20%`, Lipid `20–25%`, Glucid `55–65%`; hệ số `4–4–9` | Viện Dinh dưỡng Quốc gia Việt Nam – Bộ Y tế (*Nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam*) | 2016 · QĐ 2615/QĐ-BYT | https://viendinhduong.vn/ |
| **Protein dinh dưỡng thể thao** | `1.4–2.0 g/kg/ngày` cho mục tiêu tăng cơ hoặc bảo toàn cơ khi giảm mỡ | International Society of Sports Nutrition (Jäger R, et al.) | 2017 · JISSN 14:20 | https://jissn.biomedcentral.com/articles/10.1186/s12970-017-0177-8 |
| **Đường tự do** | `< 10%` tổng năng lượng (khuyến nghị có điều kiện `< 5%`) | WHO Guideline: Sugars intake for adults and children | 2015 | https://www.who.int/publications/i/item/9789241549028 |
| **Natri & Muối** | Natri `< 2.000 mg/ngày` (tương đương `< 5 g` muối/ngày) | WHO Guideline: Sodium intake for adults and children | 2012 | https://www.who.int/publications/i/item/9789241504836 |
| **Chất xơ** | `>= 25 g/ngày` cho người từ 10 tuổi trở lên | WHO Carbohydrate intake guideline | 2023 | https://www.who.int/publications/i/item/9789240073593 |
| **Nước uống tham khảo** | `2.0 L/ngày` (nữ), `2.5 L/ngày` (nam) tổng lượng nước; quy đổi thực hành `30–35 ml/kg/ngày` | European Food Safety Authority (EFSA) | 2010 · EFSA Journal 8(3):1459 | https://efsa.onlinelibrary.wiley.com/doi/10.2903/j.efsa.2010.1459 |

## 2. Dữ liệu thành phần thực phẩm

Thư viện 40 thực phẩm Việt Nam trong `src/data/foods.ts` sử dụng dữ liệu trên 100 g phần ăn được từ:
- **Bảng thành phần thực phẩm Việt Nam** – Viện Dinh dưỡng Quốc gia Việt Nam (NXB Y học, 2007).
- **USDA FoodData Central (FDC)** – Bộ Nông nghiệp Hoa Kỳ (https://fdc.nal.usda.gov/) cho các thực phẩm phổ biến có dữ liệu đối chiếu đầy đủ.

## 3. Ghi chú minh bạch và giới hạn dữ liệu

1. **Viện Dinh dưỡng Quốc gia (2016)**: Bản toàn văn chi tiết theo từng phân nhóm nhỏ chưa được truy cập trực tiếp qua API công khai; các tỷ lệ cân đối P:L:G (13–20% / 20–25% / 55–65%) và hệ số 4–4–9 đã được đối chiếu với tài liệu công bố của Bộ Y tế / Viện Dinh dưỡng (2016).
2. **Dữ liệu chất xơ bị thiếu**: Đối với các thực phẩm động vật (thịt, cá, trứng, sữa) hoặc một số món trong Bảng thành phần thực phẩm Việt Nam 2007 không công bố giá trị chất xơ (như bún tươi, bánh phở tươi), hệ thống lưu `null` và hiển thị *"Chưa có DL"* thay vì tự điền bằng `0`.
3. **Miễn trừ trách nhiệm y khoa**: Các chỉ số BMI, REE, TDEE và khẩu phần ăn chỉ mang tính tham khảo khoa học cho người trưởng thành khỏe mạnh 19–59 tuổi, không thay thế tư vấn hoặc chẩn đoán của bác sĩ / chuyên gia dinh dưỡng lâm sàng.
