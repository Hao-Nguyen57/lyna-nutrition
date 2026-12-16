# VERIFICATION_MATRIX.md – Ma trận kiểm chứng nguồn dữ liệu LYNA NUTRITION v0.3

- **Ngày lập & truy cập nguồn:** 09/12/2026
- **Phạm vi:** (A) Mốc tham chiếu vi chất & nước theo hồ sơ người trưởng thành khỏe mạnh; (B) Dữ liệu thành phần vi chất & độ ẩm cho 114 thực phẩm trong `src/data/foodsV2.ts`.
- **Nguyên tắc kiểm chứng:** Không tạo số liệu demo trong dữ liệu thật; không tự điền 0 cho giá trị khuyết; tách biệt thực phẩm sống và chín theo FAO/INFOODS v1.2; không suy ra số 2026 từ số 2016.

## 1. Ma trận kiểm chứng mốc tham chiếu (Reference Standards)

| Chất / Hạng mục | Nguyên bản đã đọc / đối chiếu | Mã / Bảng / Trang | Tuổi & Giới tham chiếu | Giá trị & Đơn vị gốc | Quy đổi | Phiên bản | Trạng thái |
| :--- | :--- | :--- | :--- | :--- | :--- | :--- | :--- |
| **VDD Việt Nam 2025 (Toàn văn tham khảo)** | *Nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam* – Bộ Y tế, Viện Dinh dưỡng Quốc gia (NXB Y học, đối chiếu 15/12/2026) | Bảng 1–45, Phụ lục 1–7 (tr. 9–199) & Tháp dinh dưỡng người trưởng thành (tr. 224 PDF) | 0 tháng – ≥75t, Mang thai & Cho con bú (Nam/Nữ) | AMDR Glucid 50–65%, Lipid 20–25%, Protein 13–20% (0,93 g/kg); 12 khoáng chất, 14 vitamin, nước 30–40 mL/kg, Na < 2.000 mg, K AI 2.500/2.000 (DG ≥3.000/2.600 mg), Cl AI 900 (DG <2.900 mg) | Không (giữ nguyên đơn vị gốc từng bảng; tách riêng Codex NRVs) | 2025 | Đã xác minh toàn văn (tích hợp tra cứu tham khảo tại `vdd2025Reference.ts` & trang Nguồn dữ liệu) |
| **VDD Việt Nam 2026 (Tổng quan)** | Bài tổng quan chính thức Viện Dinh dưỡng (PGS. TS. Vũ Thị Thu Hiền, 03/08/2026) | Bài viết công khai trên `viendinhduong.vn` | Cộng đồng VN | Xác nhận bản 2026 & nguyên tắc không dùng NRV làm mục tiêu cá nhân | Không có bảng số công khai | 2026 | Xác minh tổng quan (chưa tiếp cận được bảng số gốc 2026) |
| **Vitamin A** | NASEM/IOM DRI qua NIH ODS / NCBI Bookshelf | NBK56068 Table: Vitamins & UL | Nam/Nữ >=19t | RDA: 900 (Nam) / 700 (Nữ) µg RAE; UL: 3.000 µg (chỉ retinol tiền chất) | Không | 2001 | Đã xác minh (chuẩn thay thế) |
| **Vitamin C** | NASEM/IOM DRI | NBK56068 Table: Vitamins & UL | Nam/Nữ >=19t | RDA: 90 (Nam) / 75 (Nữ) mg; UL: 2.000 mg (total_diet) | Không | 2000 | Đã xác minh (chuẩn thay thế) |
| **Vitamin D** | NASEM/IOM DRI (2011 Ca & Vit D) | NBK56070 Summary Table | 19–70t / >70t | RDA: 15 µg (19–70t), 20 µg (>70t); UL: 100 µg (4.000 IU, total_diet) | 1 µg = 40 IU | 2011 | Đã xác minh (chuẩn thay thế) |
| **Vitamin E** | NASEM/IOM DRI | NBK56068 Table: Vitamins & UL | >=19t | RDA: 15 mg alpha-tocopherol; UL: 1.000 mg (supplements_only) | Không | 2000 | Đã xác minh (chuẩn thay thế) |
| **Vitamin K** | NASEM/IOM DRI | NBK56068 Table: Vitamins | Nam/Nữ >=19t | AI: 120 (Nam) / 90 (Nữ) µg; UL: ND | Không | 2001 | Đã xác minh (chuẩn thay thế) |
| **Vitamin B1 (Thiamin)** | NASEM/IOM DRI | NBK56068 Table: Vitamins | Nam/Nữ >=19t | RDA: 1,2 (Nam) / 1,1 (Nữ) mg; UL: ND | Không | 1998 | Đã xác minh (chuẩn thay thế) |
| **Vitamin B2 (Riboflavin)** | NASEM/IOM DRI | NBK56068 Table: Vitamins | Nam/Nữ >=19t | RDA: 1,3 (Nam) / 1,1 (Nữ) mg; UL: ND | Không | 1998 | Đã xác minh (chuẩn thay thế) |
| **Vitamin B3 (Niacin)** | NASEM/IOM DRI | NBK56068 Table: Vitamins & UL | Nam/Nữ >=19t | RDA: 16 (Nam) / 14 (Nữ) mg NE; UL: 35 mg (supplements_and_fortified_only) | USDA đo niacin có sẵn (cận dưới NE) | 1998 | Đã xác minh (chuẩn thay thế) |
| **Vitamin B5** | NASEM/IOM DRI | NBK56068 Table: Vitamins | >=19t | AI: 5 mg; UL: ND | Không | 1998 | Đã xác minh (chuẩn thay thế) |
| **Vitamin B6** | NASEM/IOM DRI | NBK56068 Table: Vitamins & UL | 19–50t / >=51t | RDA: 1,3 mg (19–50t); >=51t: 1,7 (Nam) / 1,5 (Nữ) mg; UL: 100 mg (total_diet) | Không | 1998 | Đã xác minh (chuẩn thay thế) |
| **Biotin (B7)** | NASEM/IOM DRI | NBK56068 Table: Vitamins | >=19t | AI: 30 µg; UL: ND | Không | 1998 | Mốc đã xác minh (0% độ phủ thực phẩm SR Legacy) |
| **Folate (B9)** | NASEM/IOM DRI | NBK56068 Table: Vitamins & UL | >=19t | RDA: 400 µg DFE; UL: 1.000 µg (supplements_and_fortified_only) | Không | 1998 | Đã xác minh (chuẩn thay thế) |
| **Vitamin B12** | NASEM/IOM DRI | NBK56068 Table: Vitamins | >=19t | RDA: 2,4 µg; UL: ND (lưu ý hấp thu >50t) | Không | 1998 | Đã xác minh (chuẩn thay thế) |
| **Canxi (Ca)** | NASEM/IOM DRI (2011) | NBK56070 Summary Table | 19–50 / 51–70 / >70t | RDA: 1.000 mg (19–50 & Nam 51–70), 1.200 mg (Nữ 51–70 & >70); UL: 2.500 mg (19–50), 2.000 mg (>=51, total_diet) | Không | 2011 | Đã xác minh (chuẩn thay thế) |
| **Sắt (Fe)** | NASEM/IOM DRI | NBK56068 Table: Elements & UL | 19–50 / >=51t | RDA: 8 mg (Nam >=19 & Nữ >=51), 18 mg (Nữ 19–50); UL: 45 mg (total_diet) | Sinh khả dụng khẩu phần ~18% | 2001 | Đã xác minh (chuẩn thay thế) |
| **Magiê (Mg)** | NASEM/IOM DRI | NBK56068 Table: Elements & UL | 19–30 / >=31t | RDA: Nam 400/420 mg, Nữ 310/320 mg; UL: 350 mg (supplements_only) | Không | 1997 | Đã xác minh (chuẩn thay thế) |
| **Kẽm (Zn)** | NASEM/IOM DRI | NBK56068 Table: Elements & UL | Nam/Nữ >=19t | RDA: 11 (Nam) / 8 (Nữ) mg; UL: 40 mg (total_diet) | Phụ thuộc phytate khẩu phần | 2001 | Đã xác minh (chuẩn thay thế) |
| **Kali (K)** | NASEM DRI (2019 Sodium & Potassium) | NBK545442 Table S-2 | Nam/Nữ >=19t | AI: 3.400 (Nam) / 2.600 (Nữ) mg; UL: ND | Không | 2019 | Đã xác minh (chuẩn thay thế) |
| **Natri (Na)** | WHO Fact Sheet: Sodium reduction (tải trực tiếp 09/12/2026) | Key facts & Recommendations | Người lớn | Giới hạn hướng dẫn: `< 2.000 mg/ngày` (`< 5 g` muối) | Không (không phải mục tiêu) | 2012 / 2025 | Đã xác minh trực tiếp |
| **Phospho (P)** | NASEM/IOM DRI | NBK56068 Table: Elements & UL | 19–70 / >70t | RDA: 700 mg; UL: 4.000 mg (19–70t), 3.000 mg (>70t, total_diet) | Không | 1997 | Đã xác minh (chuẩn thay thế) |
| **Iốt (I)** | NASEM/IOM DRI | NBK56068 Table: Elements & UL | >=19t | RDA: 150 µg; UL: 1.100 µg (total_diet) | Không | 2001 | Mốc đã xác minh (0% độ phủ thực phẩm SR Legacy) |
| **Selen (Se)** | NASEM/IOM DRI | NBK56068 Table: Elements & UL | >=19t | RDA: 55 µg; UL: 400 µg (total_diet) | Không | 2000 | Đã xác minh (chuẩn thay thế) |
| **Đồng (Cu)** | NASEM/IOM DRI | NBK56068 Table: Elements & UL | >=19t | RDA: 900 µg; UL: 10.000 µg (total_diet) | USDA `mg` × 1.000 = `µg` | 2001 | Đã xác minh (chuẩn thay thế) |
| **Mangan (Mn)** | NASEM/IOM DRI | NBK56068 Table: Elements & UL | Nam/Nữ >=19t | AI: 2,3 (Nam) / 1,8 (Nữ) mg; UL: 11 mg (total_diet) | Không | 2001 | Đã xác minh (chuẩn thay thế) |
| **Tổng nước** | EFSA NDA Panel Scientific Opinion (2010) | EFSA Journal 2010; 8(3):1459, Table 13 | Nam/Nữ trưởng thành | AI tổng nước (đồ uống + thực phẩm): 2.000 mL (Nữ), 2.500 mL (Nam), PAL ~1,6 | Không trừ % nước thực phẩm | 2010 | Đã xác minh |

## 2. Nguồn thành phần thực phẩm & Giới hạn tiếp cận

- **FAO Catalog – Vietnamese Food Composition Table (2017):** Truy cập trực tiếp ngày `09/12/2026` tại trang danh mục FAO INFOODS — xác nhận ấn phẩm 2017 (302 trang) là **Print-only / Printed book**, không có bộ dữ liệu CSV/JSON công khai trực tuyến.
- **USDA FoodData Central – SR Legacy Foods CSV (`FoodData_Central_sr_legacy_food_csv_2018-04`, CC0 Public Domain):** Tải trực tiếp ngày `09/12/2026` (`6.074.592 bytes`), giải nén và trích xuất tự động từ `food.csv`, `nutrient.csv`, `food_nutrient.csv`.
- **Mức độ phủ đạt được:** **101 / 114 thực phẩm** (`71` đối chiếu phân tích trực tiếp `verified`, `30` ước tính từ thực phẩm tương đương hoặc công thức từ nguyên liệu xác minh `estimated`). **13 / 114 thực phẩm** giữ trạng thái thiếu dữ liệu minh bạch (không ghép chéo sống/chín và không bịa số cho rau muống, thanh long hoặc món hỗn hợp thiếu nguyên liệu).

## 3. Độ phủ thực tế theo từng chất (trên 114 thực phẩm)

| Mã chất | Xác minh trực tiếp | Ước tính / Công thức | Thiếu dữ liệu | Tổng tỷ lệ phủ |
| :--- | :---: | :---: | :---: | :---: |
| `vitamin_a` | 67 | 30 | 17 | **85.1%** |
| `vitamin_c` | 69 | 30 | 15 | **86.8%** |
| `vitamin_d` | 65 | 23 | 26 | **77.2%** |
| `vitamin_e` | 65 | 23 | 26 | **77.2%** |
| `vitamin_k` | 64 | 23 | 27 | **76.3%** |
| `vitamin_b1` | 69 | 30 | 15 | **86.8%** |
| `vitamin_b2` | 69 | 30 | 15 | **86.8%** |
| `vitamin_b3` | 69 | 30 | 15 | **86.8%** |
| `vitamin_b5` | 66 | 29 | 19 | **83.3%** |
| `vitamin_b6` | 68 | 30 | 16 | **86.0%** |
| `vitamin_b7` | 0 | 0 | 114 | **0.0%** |
| `vitamin_b9` | 67 | 30 | 17 | **85.1%** |
| `vitamin_b12` | 69 | 30 | 15 | **86.8%** |
| `calcium` | 71 | 30 | 13 | **88.6%** |
| `iron` | 71 | 30 | 13 | **88.6%** |
| `magnesium` | 71 | 30 | 13 | **88.6%** |
| `zinc` | 71 | 30 | 13 | **88.6%** |
| `potassium` | 71 | 30 | 13 | **88.6%** |
| `sodium` | 71 | 30 | 13 | **88.6%** |
| `phosphorus` | 71 | 30 | 13 | **88.6%** |
| `iodine` | 0 | 0 | 114 | **0.0%** |
| `selenium` | 67 | 30 | 17 | **85.1%** |
| `copper` | 71 | 30 | 13 | **88.6%** |
| `manganese` | 71 | 29 | 14 | **87.7%** |
| `water_g` | 71 | 30 | 13 | **88.6%** |

## 4. Ma trận ánh xạ thực phẩm → bản ghi gốc USDA SR Legacy (101 món có dữ liệu + 13 món giữ trống)

| Food ID (`foodsV2.ts`) | Phương pháp FAO/INFOODS | Trạng thái | Bản ghi gốc (FDC ID) | Mô tả gốc USDA / Ghi chú | Nước (g/100g) |
| :--- | :--- | :---: | :--- | :--- | :---: |
| `gao-te-song` | `analytical_direct` | verified | `FDC:169756` | Rice, white, long-grain, regular, raw, unenriched | 11.62 |
| `com-trang` | `analytical_direct` | verified | `FDC:169757` | Rice, white, long-grain, regular, unenriched, cooked without salt | 68.44 |
| `com-gao-lut` | `analytical_direct` | verified | `FDC:169704` | Rice, brown, long-grain, cooked (Includes foods for USDA's Food Distribution Program) | 70.27 |
| `bun-tuoi` | `equivalent_match` | estimated | `FDC:168914` | Rice noodles, cooked — *Đối chiếu bún/mì gạo chín (Rice noodles, cooked) theo FAO/INFOODS* | 73.82 |
| `banh-pho-tuoi` | `equivalent_match` | estimated | `FDC:168914` | Rice noodles, cooked — *Đối chiếu bánh phở/mì gạo chín (Rice noodles, cooked) theo FAO/INFOODS* | 73.82 |
| `mien-dong-kho` | `equivalent_match` | estimated | `FDC:174258` | Noodles, chinese, cellophane or long rice (mung beans), dehydrated — *Đối chiếu miến khô (Cellophane noodles, mung bean, dehydrated)* | 13.42 |
| `khoai-lang-luoc` | `analytical_direct` | verified | `FDC:168484` | Sweet potato, cooked, boiled, without skin | 80.13 |
| `khoai-tay-luoc` | `analytical_direct` | verified | `FDC:170440` | Potatoes, boiled, cooked without skin, flesh, without salt | 77.46 |
| `ngo-ngot-luoc` | `analytical_direct` | verified | `FDC:169999` | Corn, sweet, yellow, cooked, boiled, drained, without salt | 73.41 |
| `yen-mach` | `analytical_direct` | verified | `FDC:169705` | Oats (Includes foods for USDA's Food Distribution Program) | 8.22 |
| `banh-mi-viet-nam` | `equivalent_match` | estimated | `FDC:172675` | Bread, french or vienna (includes sourdough) — *Đối chiếu bánh mì vỏ giòn (Bread, french or vienna); lưu ý bột mì Mỹ có tăng cường sắt/folate* | 33 |
| `banh-mi-nguyen-cam` | `analytical_direct` | verified | `FDC:172688` | Bread, whole-wheat, commercially prepared | 39.01 |
| `xoi-nep-trang` | `analytical_direct` | verified | `FDC:169711` | Rice, white, glutinous, unenriched, cooked | 76.63 |
| `chao-trang` | `recipe_calculated` | estimated | `FDC:169757(35%)+FDC:173647(65%)` | Công thức tính từ nguyên liệu USDA SR Legacy (2 thành phần) — *Tính theo công thức 35g cơm trắng chín (FDC 169757) + 65g nước uống (FDC 173647) trên 100g cháo; chưa tính hao hụt chế biến.* | 88.89 |
| `uc-ga-bo-da-song` | `analytical_direct` | verified | `FDC:171077` | Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw | 73.9 |
| `uc-ga-luoc-chin` | `analytical_direct` | verified | `FDC:171478` | Chicken, broilers or fryers, breast, meat only, cooked, stewed | 68.27 |
| `dui-ga-bo-da-chin` | `analytical_direct` | verified | `FDC:172389` | Chicken, broilers or fryers, thigh, meat only, cooked, stewed | 65.59 |
| `thit-nac-heo-song` | `analytical_direct` | verified | `FDC:168249` | Pork, fresh, loin, tenderloin, separable lean only, raw | 76 |
| `thit-nac-heo-luoc` | `equivalent_match` | estimated | `FDC:168252` | Pork, fresh, loin, top loin (chops), boneless, separable lean only, cooked, braised — *Đối chiếu thịt thăn heo nạc nấu chín ẩm (braised lean loin)* | 65.14 |
| `suon-cot-let-nuong` | `analytical_direct` | verified | `FDC:167891` | Pork, fresh, loin, center rib (chops), boneless, separable lean and fat, cooked, broiled | 53.37 |
| `thit-bo-nac-song` | `analytical_direct` | verified | `FDC:171757` | Beef, round, top round steak, boneless, separable lean only, trimmed to 0" fat, all grades, raw | 72.96 |
| `thit-bo-xao-chin` | `equivalent_match` | estimated | `FDC:168634` | Beef, top sirloin, steak, separable lean only, trimmed to 0" fat, all grades, cooked, broiled — *Đối chiếu thịt bò nạc chín nhiệt khô (top sirloin broiled, lean only)* | 62.98 |
| `thit-vit-bo-da-chin` | `equivalent_match` | estimated | `FDC:172411` | Duck, domesticated, meat only, cooked, roasted — *Đối chiếu thịt vịt bỏ da chín (duck, meat only, roasted)* | 64.22 |
| `cha-lua-gio-lua` | `equivalent_match` | estimated | `FDC:173856` | Bologna, pork — *Ước tính từ giò/xúc xích thịt heo tương đương (Bologna, pork); natri có thể dao động theo cơ sở sản xuất* | 60.6 |
| `gio-song-moc` | `equivalent_match` | estimated | `FDC:167902` | Pork, fresh, ground, raw — *Đối chiếu thịt heo xay sống (Pork, fresh, ground, raw); chưa gồm gia vị nêm* | 61.06 |
| `pate-gan-heo` | `equivalent_match` | estimated | `FDC:172930` | Pate, liver, not specified, canned — *Đối chiếu patê gan đóng hộp (Pate, liver, canned)* | 53.9 |
| `ca-ro-phi-song` | `analytical_direct` | verified | `FDC:175176` | Fish, tilapia, raw | 78.08 |
| `ca-ro-phi-chin` | `analytical_direct` | verified | `FDC:175177` | Fish, tilapia, cooked, dry heat | 71.59 |
| `ca-hoi-song` | `analytical_direct` | verified | `FDC:175167` | Fish, salmon, Atlantic, farmed, raw | 64.89 |
| `ca-hoi-ap-chao` | `analytical_direct` | verified | `FDC:175168` | Fish, salmon, Atlantic, farmed, cooked, dry heat | 64.75 |
| `ca-thu-chin` | `analytical_direct` | verified | `FDC:171994` | Fish, mackerel, Pacific and jack, mixed species, cooked, dry heat | 61.73 |
| `ca-basa-song` | `equivalent_match` | estimated | `FDC:175165` | Fish, catfish, channel, farmed, raw — *Đối chiếu cá da trơn nuôi sống (Fish, catfish, channel, farmed, raw)* | 79.06 |
| `ca-loc-hap` | `equivalent_match` | estimated | `FDC:174185` | Fish, carp, cooked, dry heat — *Đối chiếu cá nước ngọt thịt trắng chín (Fish, carp, cooked, dry heat)* | 69.63 |
| `tom-tuoi-song` | `analytical_direct` | verified | `FDC:175179` | Crustaceans, shrimp, raw | 78.45 |
| `tom-luoc-chin` | `analytical_direct` | verified | `FDC:175180` | Crustaceans, shrimp, cooked | 74.33 |
| `ngao-ngheu-luoc` | `analytical_direct` | verified | `FDC:171975` | Mollusks, clam, mixed species, cooked, moist heat | 63.64 |
| `trung-ga-song` | `analytical_direct` | verified | `FDC:171287` | Egg, whole, raw, fresh | 76.15 |
| `trung-ga-luoc` | `analytical_direct` | verified | `FDC:173424` | Egg, whole, cooked, hard-boiled | 74.62 |
| `trung-op-la` | `analytical_direct` | verified | `FDC:173423` | Egg, whole, cooked, fried | 69.47 |
| `sua-tuoi-khong-duong` | `analytical_direct` | verified | `FDC:172217` | Milk, whole, 3.25% milkfat, without added vitamin A and vitamin D — *Sữa tươi nguyên kem không bổ sung vitamin A/D tổng hợp (phù hợp sữa tươi phổ biến VN)* | 88.13 |
| `sua-tuoi-it-beo` | `equivalent_match` | estimated | `FDC:170872` | Milk, lowfat, fluid, 1% milkfat, with added vitamin A and vitamin D — *Sữa ít béo 1% (USDA có bổ sung vitamin A/D; nhãn VN có thể khác)* | 89.92 |
| `sua-tuoi-co-duong` | `recipe_calculated` | estimated | `FDC:172217(95%)+FDC:169655(5%)` | Công thức tính từ nguyên liệu USDA SR Legacy (2 thành phần) — *Tính theo công thức 95g sữa tươi nguyên kem (FDC 172217) + 5g đường cát trắng (FDC 169655) trên 100g.* | 83.72 |
| `sua-chua-khong-duong` | `analytical_direct` | verified | `FDC:171284` | Yogurt, plain, whole milk | 87.9 |
| `sua-chua-co-duong` | `equivalent_match` | estimated | `FDC:170888` | Yogurt, vanilla, low fat. — *Đối chiếu sữa chua có đường/vani ít béo (Yogurt, vanilla, low fat)* | 79 |
| `sua-chua-hy-lap` | `analytical_direct` | verified | `FDC:170903` | Yogurt, Greek, plain, lowfat | 83.56 |
| `pho-mai-tuoi` | `analytical_direct` | verified | `FDC:173414` | Cheese, cheddar (Includes foods for USDA's Food Distribution Program) | 36.75 |
| `cai-ngot-luoc` | `equivalent_match` | estimated | `FDC:170391` | Cabbage, chinese (pak-choi), cooked, boiled, drained, without salt — *Đối chiếu họ cải xanh châu Á luộc (Chinese cabbage / pak-choi, boiled, drained)* | 95.55 |
| `cai-thia-luoc` | `analytical_direct` | verified | `FDC:170391` | Cabbage, chinese (pak-choi), cooked, boiled, drained, without salt | 95.55 |
| `bong-cai-xanh-luoc` | `analytical_direct` | verified | `FDC:169967` | Broccoli, cooked, boiled, drained, without salt | 89.25 |
| `bap-cai-luoc` | `analytical_direct` | verified | `FDC:169976` | Cabbage, cooked, boiled, drained, without salt | 92.57 |
| `bi-xanh-luoc` | `analytical_direct` | verified | `FDC:170475` | Waxgourd, (chinese preserving melon), cooked, boiled, drained, without salt | 96.06 |
| `bi-do-luoc` | `analytical_direct` | verified | `FDC:168449` | Pumpkin, cooked, boiled, drained, without salt | 93.69 |
| `ca-rot-luoc` | `analytical_direct` | verified | `FDC:170394` | Carrots, cooked, boiled, drained, without salt | 90.17 |
| `dua-chuot-song` | `analytical_direct` | verified | `FDC:168409` | Cucumber, with peel, raw | 95.23 |
| `ca-chua-song` | `analytical_direct` | verified | `FDC:170457` | Tomatoes, red, ripe, raw, year round average | 94.52 |
| `xa-lach-song` | `analytical_direct` | verified | `FDC:169249` | Lettuce, green leaf, raw | 94.98 |
| `dau-bap-luoc` | `analytical_direct` | verified | `FDC:169261` | Okra, cooked, boiled, drained, without salt | 92.57 |
| `chuoi-tieu` | `analytical_direct` | verified | `FDC:173944` | Bananas, raw | 74.91 |
| `tao-tay` | `analytical_direct` | verified | `FDC:171688` | Apples, raw, with skin (Includes foods for USDA's Food Distribution Program) | 85.56 |
| `oi-xanh` | `analytical_direct` | verified | `FDC:173044` | Guavas, common, raw | 80.8 |
| `cam-sanh` | `analytical_direct` | verified | `FDC:169097` | Oranges, raw, all commercial varieties | 86.75 |
| `du-du-chin` | `analytical_direct` | verified | `FDC:169926` | Papayas, raw | 88.06 |
| `dua-hau` | `analytical_direct` | verified | `FDC:167765` | Watermelon, raw | 91.45 |
| `buoi-ngot` | `analytical_direct` | verified | `FDC:167754` | Pummelo, raw | 89.1 |
| `xoai-chin` | `analytical_direct` | verified | `FDC:169910` | Mangos, raw | 83.46 |
| `qua-bo-tuoi` | `analytical_direct` | verified | `FDC:171705` | Avocados, raw, all commercial varieties | 73.23 |
| `dau-phu-trang` | `analytical_direct` | verified | `FDC:172476` | Tofu, raw, regular, prepared with calcium sulfate — *Đậu phụ đông tụ bằng muối canxi (calcium sulfate); lượng canxi phụ thuộc chất đông tụ* | 84.55 |
| `dau-hu-chien` | `analytical_direct` | verified | `FDC:172451` | Tofu, fried | 50.52 |
| `sua-dau-nanh-khong-duong` | `analytical_direct` | verified | `FDC:172446` | Soymilk, original and vanilla, unfortified — *Sữa đậu nành nguyên chất không bổ sung canxi/vitamin D tổng hợp (unfortified)* | 88.05 |
| `lac-rang` | `analytical_direct` | verified | `FDC:173806` | Peanuts, all types, dry-roasted, without salt | 1.81 |
| `hat-dieu-rang` | `analytical_direct` | verified | `FDC:170571` | Nuts, cashew nuts, dry roasted, without salt added | 1.7 |
| `hanh-nhan-rang` | `analytical_direct` | verified | `FDC:170158` | Nuts, almonds, dry roasted, without salt added | 2.41 |
| `hat-chia-kho` | `analytical_direct` | verified | `FDC:170554` | Seeds, chia seeds, dried | 5.8 |
| `dau-dau-nanh` | `analytical_direct` | verified | `FDC:171411` | Oil, soybean, salad or cooking | 0 |
| `dau-o-liu` | `analytical_direct` | verified | `FDC:171413` | Oil, olive, salad or cooking | 0 |
| `mo-heo` | `analytical_direct` | verified | `FDC:171401` | Lard | 0 |
| `bo-lat-dong-vat` | `analytical_direct` | verified | `FDC:173430` | Butter, without salt | 16.17 |
| `nuoc-mam` | `analytical_direct` | verified | `FDC:174531` | Sauce, fish, ready-to-serve | 71.07 |
| `nuoc-tuong` | `analytical_direct` | verified | `FDC:174277` | Soy sauce made from soy and wheat (shoyu) | 71.15 |
| `duong-cat-trang` | `analytical_direct` | verified | `FDC:169655` | Sugars, granulated | 0.02 |
| `mat-ong` | `analytical_direct` | verified | `FDC:169640` | Honey | 17.1 |
| `tuong-ot` | `equivalent_match` | estimated | `FDC:171604` | Sauce, peppers, hot, chili, mature red, canned — *Đối chiếu tương ớt đỏ đóng chai (Sauce, peppers, hot, chili, mature red)* | 94.1 |
| `nuoc-loc` | `analytical_direct` | verified | `FDC:173647` | Beverages, water, tap, drinking | 99.9 |
| `tra-xanh-khong-duong` | `analytical_direct` | verified | `FDC:171917` | Beverages, tea, green, brewed, regular | 99.93 |
| `ca-phe-den-khong-duong` | `analytical_direct` | verified | `FDC:171890` | Beverages, coffee, brewed, prepared with tap water | 99.39 |
| `ca-phe-sua-da` | `recipe_calculated` | estimated | `FDC:171890(78%)+FDC:171275(22%)` | Công thức tính từ nguyên liệu USDA SR Legacy (2 thành phần) — *Tính theo công thức 78g cà phê đen pha (FDC 171890) + 22g sữa đặc có đường (FDC 171275) trên 100g (không tính đá tan).* | 83.5 |
| `nuoc-cam-ep-tuoi` | `analytical_direct` | verified | `FDC:169098` | Orange juice, raw (Includes foods for USDA's Food Distribution Program) | 88.3 |
| `nuoc-dua-tuoi` | `analytical_direct` | verified | `FDC:170174` | Nuts, coconut water (liquid from coconuts) | 94.99 |
| `pho-bo-tai-chin` | `recipe_calculated` | estimated | `FDC:168914(35%)+FDC:168634(14%)+FDC:173647(48%)+FDC:174531(3%)` | Công thức tính từ nguyên liệu USDA SR Legacy (4 thành phần) — *Công thức chuẩn 100g phở bò: 35g bánh phở/mì gạo chín (168914), 14g thịt bò nạc chín (168634), 48g nước dùng cơ sở (173647), 3g nước mắm/gia vị (174531). Ước tính từ nguyên liệu đã xác minh.* | 84.74 |
| `com-tam-suon-bi-cha` | `recipe_calculated` | estimated | `FDC:169757(50%)+FDC:167891(28%)+FDC:173424(10%)+FDC:168409(10%)+FDC:174531(2%)` | Công thức tính từ nguyên liệu USDA SR Legacy (5 thành phần) — *Công thức chuẩn 100g cơm tấm: 50g cơm trắng (169757), 28g sườn heo nướng (167891), 10g trứng luộc/chả (173424), 10g dưa chuột/cà chua (168409), 2g nước mắm (174531).* | 67.57 |
| `banh-mi-thit` | `recipe_calculated` | estimated | `FDC:172675(50%)+FDC:173856(22%)+FDC:172930(12%)+FDC:168409(14%)+FDC:174277(2%)` | Công thức tính từ nguyên liệu USDA SR Legacy (5 thành phần) — *Công thức chuẩn 100g bánh mì thịt: 50g bánh mì (172675), 22g chả/giò lụa (173856), 12g patê gan (172930), 14g dưa chuột (168409), 2g nước tương (174277).* | 51.06 |
| `xoi-ga-xe` | `recipe_calculated` | estimated | `FDC:169711(68%)+FDC:171478(27%)+FDC:171411(3%)+FDC:174277(2%)` | Công thức tính từ nguyên liệu USDA SR Legacy (4 thành phần) — *Công thức chuẩn 100g xôi gà xé: 68g xôi nếp chín (169711), 27g ức gà luộc (171478), 3g dầu đậu nành (171411), 2g nước tương (174277).* | 71.96 |
| `chao-thit-bam` | `recipe_calculated` | estimated | `FDC:169757(30%)+FDC:168252(15%)+FDC:173647(53%)+FDC:174531(2%)` | Công thức tính từ nguyên liệu USDA SR Legacy (4 thành phần) — *Công thức chuẩn 100g cháo thịt bằm: 30g cơm trắng (169757), 15g thịt heo nạc chín (168252), 53g nước (173647), 2g nước mắm (174531).* | 84.67 |
| `bun-thit-nuong` | `recipe_calculated` | estimated | `FDC:168914(42%)+FDC:167891(25%)+FDC:169249(25%)+FDC:173806(5%)+FDC:174531(3%)` | Công thức tính từ nguyên liệu USDA SR Legacy (5 thành phần) — *Công thức chuẩn 100g bún thịt nướng: 42g bún chín (168914), 25g thịt sườn/heo nướng (167891), 25g xà lách/dưa leo (169249), 5g lạc rang (173806), 3g nước mắm (174531).* | 70.31 |
| `ca-kho-to` | `recipe_calculated` | estimated | `FDC:175177(82%)+FDC:174531(8%)+FDC:169655(5%)+FDC:171411(5%)` | Công thức tính từ nguyên liệu USDA SR Legacy (4 thành phần) — *Công thức chuẩn 100g cá kho tộ: 82g cá rô phi/nước ngọt chín (175177), 8g nước mắm (174531), 5g đường (169655), 5g dầu đậu nành (171411).* | 64.39 |
| `canh-cai-thit-bam` | `recipe_calculated` | estimated | `FDC:170391(35%)+FDC:168252(15%)+FDC:173647(48%)+FDC:174531(2%)` | Công thức tính từ nguyên liệu USDA SR Legacy (4 thành phần) — *Công thức chuẩn 100g canh cải thịt bằm: 35g cải thìa/cải ngọt luộc (170391), 15g thịt heo nạc chín (168252), 48g nước (173647), 2g nước mắm (174531).* | 92.59 |
| `mi-an-lien-goi` | `equivalent_match` | estimated | `FDC:171177` | Soup, ramen noodle, any flavor, dry — *Đối chiếu mì ăn liền khô (Ramen noodle, dry); gói gia vị có thể thay đổi natri tùy hãng* | 6.52 |
| `whey-protein-powder` | `analytical_direct` | verified | `FDC:173177` | Beverages, Whey protein powder isolate | 0.86 |
| `banh-quy-yen-mach` | `equivalent_match` | estimated | `FDC:172725` | Cookies, oatmeal, commercially prepared, regular — *Đối chiếu bánh quy yến mạch thương mại (Cookies, oatmeal, regular)* | 5.7 |
| `xuc-xich-tiet-trung` | `equivalent_match` | estimated | `FDC:172964` | Frankfurter, pork — *Đối chiếu xúc xích thịt heo (Frankfurter, pork)* | 59.85 |
| `ca-ngu-ngam-nuoc-dong-hop` | `analytical_direct` | verified | `FDC:173709` | Fish, tuna, light, canned in water, drained solids (Includes foods for USDA's Food Distribution Program) | 78.14 |
| `thit-ba-roi-heo-chin` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `muc-ong-chin` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `long-trang-trung-chin` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `trung-vit-luoc` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `rau-muong-song` (raw) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `rau-muong-luoc` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `thanh-long` (ready) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `bun-bo-hue` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `hu-tieu-thit` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `banh-cuon-nhan-thit` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `thit-kho-trung` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `canh-chua-ca` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
| `rau-muong-xao-toi` (cooked) | Chưa có bản ghi đồng trạng thái | missing | N/A | Giữ trống minh bạch (không ghép chéo sống/chín và không tạo số liệu giả) | null |
