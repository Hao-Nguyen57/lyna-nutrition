# SOURCES.md – Nguồn dữ liệu khoa học & Tiêu chuẩn dinh dưỡng

Tài liệu này liệt kê đầy đủ các công thức, ngưỡng tham chiếu và nguồn dữ liệu thực phẩm được sử dụng trong **LYNA NUTRITION LITE v0.1 – v0.2**.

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
| **Nước uống tham khảo** | `2.0 L/ngày` (nữ), `2.5 L/ngày` (nam); quy đổi thực hành `30–35 ml/kg/ngày` | European Food Safety Authority (EFSA) | 2010 · EFSA Journal 8(3):1459 | https://efsa.onlinelibrary.wiley.com/doi/10.2903/j.efsa.2010.1459 |

## 2. Dữ liệu thành phần thực phẩm (v0.2 – 104 thực phẩm Việt Nam)

Thư viện `src/data/foodsV2.ts` phân biệt 3 cấp độ nguồn dữ liệu:
1. **`official` (Dữ liệu chính thức)**: Từ **Bảng thành phần thực phẩm Việt Nam** (Viện Dinh dưỡng Quốc gia, NXB Y học, 2007) và **USDA FoodData Central (FDC)** (https://fdc.nal.usda.gov/).
2. **`recipe_calculated` (Tính từ công thức chuẩn)**: Áp dụng cho các món ăn Việt Nam chế biến như phở bò, bún bò Huế, cơm tấm sườn bì chả, bánh mì thịt, thịt kho trứng, cá kho tộ, cà phê sữa đá... được tính từ khối lượng nguyên liệu tham chiếu.
3. **`estimated` (Ước tính tham khảo)**: Áp dụng cho một số thực phẩm đóng gói phổ biến hoặc khẩu phần trung bình có thể dao động theo nhà sản xuất/cách nấu.

## 3. Ghi chú minh bạch và giới hạn dữ liệu

1. **Dữ liệu vi chất/chất xơ/natri/đường bị thiếu**: Các trường chưa có dữ liệu đáng tin cậy được lưu `null` (hiển thị `—` hoặc `Chưa có DL`), tuyệt đối không tự điền `0`.
2. **Tách riêng thực phẩm sống và chín**: Thực phẩm sống và chín là hai bản ghi độc lập với hàm lượng dinh dưỡng trên 100 g riêng biệt.
3. **Miễn trừ trách nhiệm y khoa**: Các chỉ số và nhận xét nhật ký chỉ mang tính tham khảo khoa học, không thay thế chẩn đoán hoặc điều trị của bác sĩ / chuyên gia dinh dưỡng lâm sàng.
