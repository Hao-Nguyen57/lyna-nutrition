/**
 * Dữ liệu tham khảo chính thức trích xuất từ ấn phẩm:
 * "Nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam" (Phiên bản năm 2025)
 * Bộ Y tế – Viện Dinh dưỡng Quốc gia, Nhà xuất bản Y học.
 *
 * Mục đích: Cung cấp dữ liệu tra cứu tham khảo minh bạch trong phân hệ Nguồn dữ liệu.
 * Không tự động thay đổi công thức tính toán hiện hành của Nutrition Engine (v0.1–v0.4)
 * hay bộ mốc NASEM DRI/WHO/EFSA đang dùng trong phân tích vi chất v0.3.
 */

export interface Vdd2025Metadata {
  title: string;
  edition: string;
  organization: string;
  publisher: string;
  chiefEditors: string[];
  priorEditions: string[];
  accessedDate: string;
  scopeSummary: string;
  nrvNote: string;
}

export interface Vdd2025DriTerm {
  code: string;
  englishName: string;
  vietnameseName: string;
  meaning: string;
}

export interface Vdd2025AnthropometryRow {
  ageGroup: string;
  isAdult: boolean;
  maleWeightKg: number;
  maleHeightCm: number;
  femaleWeightKg: number;
  femaleHeightCm: number;
}

export interface Vdd2025EnergyRow {
  ageGroup: string;
  maleBmrPerKg: number;
  maleBmrKcal: number;
  femaleBmrPerKg: number;
  femaleBmrKcal: number;
  palLight: number;
  palModerate: number;
  palHeavy: number | null;
  maleKcalLight: number;
  maleKcalModerate: number;
  maleKcalHeavy: number | null;
  femaleKcalLight: number;
  femaleKcalModerate: number;
  femaleKcalHeavy: number | null;
}

export interface Vdd2025MacroGuideline {
  id: string;
  label: string;
  adultRange: string;
  details: string;
  tableRef: string;
}

export interface Vdd2025AdultProteinRow {
  ageGroup: string;
  energyPctRange: string;
  gPerKg: number;
  maleGPerDay: number;
  femaleGPerDay: number;
}

export interface Vdd2025AdultFiberRow {
  ageGroup: string;
  maleGPerDay: string;
  femaleGPerDay: string;
}

export interface Vdd2025DhaEpaRow {
  ageGroup: string;
  recommendation: string;
  tableRef: string;
}

export interface Vdd2025Omega3Row {
  ageGroup: string;
  maleGPerDay: string;
  femaleGPerDay: string;
}

export interface Vdd2025NutrientTableRow {
  id: string;
  name: string;
  group: 'mineral' | 'vitamin';
  subGroup: string;
  unit: string;
  metricKind: 'RDA' | 'AI' | 'RDA/AI';
  adult18to29: { male: string; female: string };
  adult30to49: { male: string; female: string };
  adult50to64: { male: string; female: string };
  adult65to74: { male: string; female: string };
  adult75Plus: { male: string; female: string };
  pregnant: string;
  lactating: string;
  ulAdult: string;
  codexNrv: string;
  tableRef: string;
  note?: string;
}

export interface Vdd2025WaterFormulaRow {
  group: string;
  recommendation: string;
}

export interface Vdd2025ElectrolyteRow {
  id: string;
  name: string;
  unit: string;
  adultAi: string;
  adultDg: string;
  pregnantLactating: string;
  tableRef: string;
  note: string;
}

export interface Vdd2025FoodPyramidLevel {
  tier: 'limit' | 'adequate' | 'hydration' | 'activity';
  tierLabel: string;
  foodGroup: string;
  dailyServings: string;
  unitDefinition: string;
  examples: string;
}

export const VDD_2025_METADATA: Vdd2025Metadata = {
  title: 'Nhu cầu dinh dưỡng khuyến nghị cho người Việt Nam',
  edition: 'Phiên bản năm 2025 (kế thừa bản 2016 và cập nhật bằng chứng mới)',
  organization: 'Bộ Y tế – Viện Dinh dưỡng Quốc gia',
  publisher: 'Nhà xuất bản Y học',
  chiefEditors: [
    'PGS. TS. Trần Thanh Dương',
    'PGS. TS. Trương Tuyết Mai',
    'PGS. TS. Vũ Thị Thu Hiền',
  ],
  priorEditions: ['1996', '2007', '2012', '2016', '2025'],
  accessedDate: '2026-12-15',
  scopeSummary:
    'Tài liệu chính thức của ngành Y tế cung cấp cơ sở khoa học và bảng nhu cầu khuyến nghị về năng lượng, đa lượng, 12 khoáng chất, 14 vitamin, nước, điện giải và Tháp dinh dưỡng cho người Việt Nam theo tuổi, giới, mức hoạt động thể lực và tình trạng sinh lý.',
  nrvNote:
    'Giá trị dinh dưỡng tham chiếu (Codex NRVs) chỉ dùng để ghi nhãn dinh dưỡng thực phẩm và hỗ trợ người tiêu dùng lựa chọn sản phẩm; KHÔNG dùng để xác định nhu cầu dinh dưỡng cá nhân hoặc đánh giá khẩu phần ăn.',
};

export const VDD_2025_DRI_TERMS: Vdd2025DriTerm[] = [
  {
    code: 'EAR',
    englishName: 'Estimated Average Requirement',
    vietnameseName: 'Nhu cầu dinh dưỡng trung bình ước tính',
    meaning:
      'Mức tiêu thụ đáp ứng nhu cầu của 50% cá nhân khỏe mạnh trong một nhóm tuổi và giới; là cơ sở để tính RDA/RNI.',
  },
  {
    code: 'RDA / RNI',
    englishName: 'Recommended Dietary Allowance / Recommended Nutrient Intake',
    vietnameseName: 'Nhu cầu dinh dưỡng khuyến nghị',
    meaning:
      'Mức tiêu thụ trung bình hằng ngày đáp ứng nhu cầu của hầu hết cá nhân khỏe mạnh (97,5%) trong quần thể (EAR + 2SD).',
  },
  {
    code: 'AI',
    englishName: 'Adequate Intake',
    vietnameseName: 'Mức tiêu thụ đủ',
    meaning:
      'Mức tiêu thụ trung bình dựa trên quan sát/dịch tễ ở người khỏe mạnh, áp dụng khi chưa đủ bằng chứng khoa học thiết lập EAR và RDA.',
  },
  {
    code: 'UL',
    englishName: 'Tolerable Upper Intake Level',
    vietnameseName: 'Ngưỡng tiêu thụ tối đa',
    meaning:
      'Lượng tiêu thụ tối đa hằng ngày không có khả năng gây tác hại sức khỏe cho đa số người khỏe mạnh (97,5%). Vượt UL làm tăng nguy cơ bất lợi.',
  },
  {
    code: 'DG',
    englishName: 'Dietary Goal',
    vietnameseName: 'Mục tiêu chế độ ăn',
    meaning:
      'Mức tiêu thụ nhằm dự phòng các bệnh không lây nhiễm liên quan đến lối sống và dinh dưỡng (ví dụ: Natri < 2.000 mg/ngày, Kali ≥ 3.000/2.600 mg/ngày).',
  },
  {
    code: 'AMDR',
    englishName: 'Acceptable Macronutrient Distribution Range',
    vietnameseName: 'Khoảng phân bố chấp nhận được',
    meaning:
      'Tỷ lệ đóng góp năng lượng cân đối cho người trưởng thành Việt Nam khỏe mạnh: Glucid 50–65%, Lipid 20–25%, Protein 13–20% (50–64t: 14–20%, ≥65t: 15–20%).',
  },
  {
    code: 'NRVs',
    englishName: 'Codex Nutrient Reference Values',
    vietnameseName: 'Giá trị dinh dưỡng tham chiếu (ghi nhãn)',
    meaning:
      'Tập giá trị dùng cho ghi nhãn thực phẩm theo Hướng dẫn Codex; không thay thế nhu cầu khuyến nghị cá nhân.',
  },
];

/** Bảng 1 (tr. 9): Chiều cao và cân nặng tham chiếu cho người Việt Nam */
export const VDD_2025_ANTHROPOMETRY_TABLE: Vdd2025AnthropometryRow[] = [
  { ageGroup: '0–5 tháng', isAdult: false, maleWeightKg: 6.1, maleHeightCm: 60.5, femaleWeightKg: 5.6, femaleHeightCm: 59.0 },
  { ageGroup: '6–8 tháng', isAdult: false, maleWeightKg: 8.2, maleHeightCm: 69.1, femaleWeightKg: 7.6, femaleHeightCm: 67.2 },
  { ageGroup: '9–11 tháng', isAdult: false, maleWeightKg: 9.1, maleHeightCm: 73.2, femaleWeightKg: 8.4, femaleHeightCm: 71.4 },
  { ageGroup: '1–2 tuổi', isAdult: false, maleWeightKg: 12.1, maleHeightCm: 86.9, femaleWeightKg: 11.5, femaleHeightCm: 85.5 },
  { ageGroup: '3–5 tuổi', isAdult: false, maleWeightKg: 16.5, maleHeightCm: 103.6, femaleWeightKg: 16.2, femaleHeightCm: 103.0 },
  { ageGroup: '6–7 tuổi', isAdult: false, maleWeightKg: 22.8, maleHeightCm: 121.5, femaleWeightKg: 22.3, femaleHeightCm: 120.6 },
  { ageGroup: '8–9 tuổi', isAdult: false, maleWeightKg: 28.0, maleHeightCm: 132.3, femaleWeightKg: 28.1, femaleHeightCm: 132.3 },
  { ageGroup: '10–11 tuổi', isAdult: false, maleWeightKg: 34.7, maleHeightCm: 143.0, femaleWeightKg: 34.5, femaleHeightCm: 141.7 },
  { ageGroup: '12–14 tuổi', isAdult: false, maleWeightKg: 47.3, maleHeightCm: 159.2, femaleWeightKg: 45.9, femaleHeightCm: 156.3 },
  { ageGroup: '15–17 tuổi', isAdult: false, maleWeightKg: 59.5, maleHeightCm: 171.1, femaleWeightKg: 53.6, femaleHeightCm: 162.1 },
  { ageGroup: '18–29 tuổi', isAdult: true, maleWeightKg: 61.1, maleHeightCm: 170.6, femaleWeightKg: 53.0, femaleHeightCm: 158.8 },
  { ageGroup: '30–49 tuổi', isAdult: true, maleWeightKg: 60.2, maleHeightCm: 169.3, femaleWeightKg: 53.1, femaleHeightCm: 158.5 },
  { ageGroup: '50–64 tuổi', isAdult: true, maleWeightKg: 61.8, maleHeightCm: 167.6, femaleWeightKg: 54.7, femaleHeightCm: 157.6 },
  { ageGroup: '65–74 tuổi', isAdult: true, maleWeightKg: 60.0, maleHeightCm: 165.1, femaleWeightKg: 51.8, femaleHeightCm: 153.4 },
  { ageGroup: '≥ 75 tuổi', isAdult: true, maleWeightKg: 60.0, maleHeightCm: 165.1, femaleWeightKg: 51.8, femaleHeightCm: 153.4 },
];

/** Bảng 2, 3, 5 & Phụ lục 1 (tr. 15–19, 154–155): CHCB, hệ số HĐTL và NCNLKN người trưởng thành */
export const VDD_2025_ADULT_ENERGY_TABLE: Vdd2025EnergyRow[] = [
  {
    ageGroup: '18–29 tuổi',
    maleBmrPerKg: 23.7,
    maleBmrKcal: 1470,
    femaleBmrPerKg: 22.1,
    femaleBmrKcal: 1170,
    palLight: 1.5,
    palModerate: 1.75,
    palHeavy: 2.0,
    maleKcalLight: 2205,
    maleKcalModerate: 2570,
    maleKcalHeavy: 2940,
    femaleKcalLight: 1760,
    femaleKcalModerate: 2050,
    femaleKcalHeavy: 2340,
  },
  {
    ageGroup: '30–49 tuổi',
    maleBmrPerKg: 22.5,
    maleBmrKcal: 1360,
    femaleBmrPerKg: 21.9,
    femaleBmrKcal: 1160,
    palLight: 1.5,
    palModerate: 1.75,
    palHeavy: 2.0,
    maleKcalLight: 2040,
    maleKcalModerate: 2380,
    maleKcalHeavy: 2720,
    femaleKcalLight: 1740,
    femaleKcalModerate: 2030,
    femaleKcalHeavy: 2320,
  },
  {
    ageGroup: '50–64 tuổi',
    maleBmrPerKg: 21.8,
    maleBmrKcal: 1350,
    femaleBmrPerKg: 20.7,
    femaleBmrKcal: 1130,
    palLight: 1.5,
    palModerate: 1.75,
    palHeavy: 2.0,
    maleKcalLight: 2025,
    maleKcalModerate: 2360,
    maleKcalHeavy: 2700,
    femaleKcalLight: 1700,
    femaleKcalModerate: 1980,
    femaleKcalHeavy: 2260,
  },
  {
    ageGroup: '65–74 tuổi',
    maleBmrPerKg: 21.6,
    maleBmrKcal: 1300,
    femaleBmrPerKg: 20.7,
    femaleBmrKcal: 1070,
    palLight: 1.45,
    palModerate: 1.7,
    palHeavy: 1.95,
    maleKcalLight: 1885,
    maleKcalModerate: 2210,
    maleKcalHeavy: 2535,
    femaleKcalLight: 1550,
    femaleKcalModerate: 1820,
    femaleKcalHeavy: 2090,
  },
  {
    ageGroup: '≥ 75 tuổi',
    maleBmrPerKg: 21.5,
    maleBmrKcal: 1290,
    femaleBmrPerKg: 20.7,
    femaleBmrKcal: 1070,
    palLight: 1.4,
    palModerate: 1.65,
    palHeavy: null,
    maleKcalLight: 1810,
    maleKcalModerate: 2130,
    maleKcalHeavy: null,
    femaleKcalLight: 1500,
    femaleKcalModerate: 1765,
    femaleKcalHeavy: null,
  },
];

export const VDD_2025_SPECIAL_ENERGY_ADDITIONS = [
  { group: 'Phụ nữ có thai – 3 tháng đầu', kcalDelta: '+50 kcal/ngày' },
  { group: 'Phụ nữ có thai – 3 tháng giữa', kcalDelta: '+250 kcal/ngày' },
  { group: 'Phụ nữ có thai – 3 tháng cuối', kcalDelta: '+450 kcal/ngày' },
  { group: 'Phụ nữ cho con bú', kcalDelta: '+500 kcal/ngày' },
];

export const VDD_2025_MACRO_GUIDELINES: Vdd2025MacroGuideline[] = [
  {
    id: 'protein',
    label: 'Protein (Chất đạm)',
    adultRange: '13–20% tổng năng lượng · 0,93 g/kg/ngày',
    details:
      'Hiệu chỉnh từ khuyến cáo WHO/FAO/UNU 2007 (0,83 g/kg/ngày) theo chỉ số PDCAAS khẩu phần Việt Nam = 0,89. Nhóm 50–64 tuổi: 14–20%; ≥65 tuổi: 15–20% (mục tiêu chế độ ăn không quá 20%). Nên tránh khẩu phần liên tục > 2 g/kg/ngày; giới hạn thịt đỏ chín 350–500 g/tuần; Codex NRV = 50 g/ngày.',
    tableRef: 'Mục V.2, Bảng 7 & Phụ lục 2 (tr. 23–28, 157–160)',
  },
  {
    id: 'lipid',
    label: 'Lipid & Axit béo',
    adultRange: '20–25% tổng năng lượng',
    details:
      'Cập nhật theo khuyến cáo WHO 2023: Axit béo no 7–10%, axit béo không no 11–15%, axit béo chuyển hóa (trans) 0–1%. Tỷ lệ lipid động vật/tổng lipid ≤ 60%; cholesterol < 300 mg/ngày (< 200 mg/ngày nếu có nguy cơ tim mạch). EPA + DHA người trưởng thành: 250 mg/ngày; Omega-3: Nam 2,0–2,4 g/ngày, Nữ 1,6–2,0 g/ngày; Omega-6 (axit linoleic): 2,0 g/ngày.',
    tableRef: 'Mục V.3, Bảng 8–10 & Phụ lục 3 (tr. 31–35, 161–162)',
  },
  {
    id: 'glucid',
    label: 'Glucid (Chất bột đường)',
    adultRange: '50–65% tổng năng lượng',
    details:
      'Cập nhật khoảng AMDR người trưởng thành Việt Nam thành 50–65% (so với 55–65% ở bản 2016), trong đó glucid phức hợp nên chiếm ≥ 70%. Áp dụng chung cho các nhóm tuổi từ 6 tuổi trở lên, phụ nữ có thai và cho con bú.',
    tableRef: 'Mục III & V.4.1, Bảng 11 & Phụ lục 4.1 (tr. 12, 38, 163)',
  },
  {
    id: 'fiber',
    label: 'Chất xơ',
    adultRange: 'Nam > 20–21 g/ngày · Nữ > 17–18 g/ngày',
    details:
      '18–49 tuổi: Nam > 21 g/ngày, Nữ > 18 g/ngày; từ 50 tuổi trở lên: Nam > 20 g/ngày, Nữ > 17 g/ngày; phụ nữ có thai và cho con bú: > 18 g/ngày. Nguồn chính từ rau, hoa quả, ngũ cốc nguyên hạt, khoai củ.',
    tableRef: 'Mục V.4.2, Bảng 12 & Phụ lục 4.2 (tr. 39–40, 164)',
  },
  {
    id: 'sugars',
    label: 'Đường đơn, đường đôi (đường ngọt)',
    adultRange: '≤ 10% tổng năng lượng (tốt hơn < 5%)',
    details:
      'Hạn chế tiêu thụ đồ uống có đường và đường tinh chế (theo WHO 2015) để dự phòng thừa cân, béo phì và sâu răng.',
    tableRef: 'Mục V.4.3 (tr. 41)',
  },
];

export const VDD_2025_ADULT_PROTEIN_TABLE: Vdd2025AdultProteinRow[] = [
  { ageGroup: '18–29 tuổi', energyPctRange: '13–20%', gPerKg: 0.93, maleGPerDay: 57, femaleGPerDay: 49 },
  { ageGroup: '30–49 tuổi', energyPctRange: '13–20%', gPerKg: 0.93, maleGPerDay: 56, femaleGPerDay: 49 },
  { ageGroup: '50–64 tuổi', energyPctRange: '14–20%', gPerKg: 0.93, maleGPerDay: 58, femaleGPerDay: 51 },
  { ageGroup: '65–74 tuổi', energyPctRange: '15–20%', gPerKg: 0.93, maleGPerDay: 56, femaleGPerDay: 48 },
  { ageGroup: '≥ 75 tuổi', energyPctRange: '15–20%', gPerKg: 0.93, maleGPerDay: 56, femaleGPerDay: 48 },
];

export const VDD_2025_ADULT_FIBER_TABLE: Vdd2025AdultFiberRow[] = [
  { ageGroup: '18–29 tuổi', maleGPerDay: '> 21', femaleGPerDay: '> 18' },
  { ageGroup: '30–49 tuổi', maleGPerDay: '> 21', femaleGPerDay: '> 18' },
  { ageGroup: '50–64 tuổi', maleGPerDay: '> 20', femaleGPerDay: '> 17' },
  { ageGroup: '65–74 tuổi', maleGPerDay: '> 20', femaleGPerDay: '> 17' },
  { ageGroup: '≥ 75 tuổi', maleGPerDay: '> 20', femaleGPerDay: '> 17' },
  { ageGroup: 'Phụ nữ có thai / cho con bú', maleGPerDay: '—', femaleGPerDay: '> 18' },
];

/** Mục 3.5.3 (tr. 33–34): Nhu cầu DHA + EPA khuyến nghị */
export const VDD_2025_DHA_EPA_TABLE: Vdd2025DhaEpaRow[] = [
  { ageGroup: 'Trẻ 0–6 tháng', recommendation: 'DHA 0,1–0,18% năng lượng khẩu phần/ngày', tableRef: 'Mục 3.5.3 (tr. 33)' },
  { ageGroup: 'Trẻ 6–24 tháng', recommendation: 'DHA 10–12 mg/kg cân nặng/ngày', tableRef: 'Mục 3.5.3 (tr. 33)' },
  { ageGroup: 'Trẻ 2–4 tuổi', recommendation: '100–150 mg (DHA + EPA)/ngày', tableRef: 'Mục 3.5.3 (tr. 33)' },
  { ageGroup: 'Trẻ 4–6 tuổi', recommendation: '150–200 mg (DHA + EPA)/ngày', tableRef: 'Mục 3.5.3 (tr. 33)' },
  { ageGroup: 'Trẻ 6–10 tuổi', recommendation: '200–250 mg (DHA + EPA)/ngày', tableRef: 'Mục 3.5.3 (tr. 34)' },
  { ageGroup: 'Người trưởng thành (≥ 18 tuổi, mọi nhóm tuổi & giới tính)', recommendation: '250 mg (EPA + DHA)/ngày', tableRef: 'Mục 3.5.3 (tr. 34)' },
];

/** Bảng 9 & Phụ lục 3.2 (tr. 34 & 162): Nhu cầu Omega-3 khuyến nghị (g/ngày) */
export const VDD_2025_OMEGA3_TABLE: Vdd2025Omega3Row[] = [
  { ageGroup: '0–5 tháng tuổi', maleGPerDay: '0,9', femaleGPerDay: '0,9' },
  { ageGroup: '6–11 tháng tuổi', maleGPerDay: '0,8', femaleGPerDay: '0,8' },
  { ageGroup: '1–2 tuổi', maleGPerDay: '0,7', femaleGPerDay: '0,8' },
  { ageGroup: '3–5 tuổi', maleGPerDay: '1,3', femaleGPerDay: '1,1' },
  { ageGroup: '6–7 tuổi', maleGPerDay: '1,4', femaleGPerDay: '1,3' },
  { ageGroup: '8–9 tuổi', maleGPerDay: '1,7', femaleGPerDay: '1,4' },
  { ageGroup: '10–11 tuổi', maleGPerDay: '1,7', femaleGPerDay: '1,5' },
  { ageGroup: '12–14 tuổi', maleGPerDay: '2,1', femaleGPerDay: '1,8' },
  { ageGroup: '15–17 tuổi', maleGPerDay: '2,3', femaleGPerDay: '1,7' },
  { ageGroup: '18–29 tuổi', maleGPerDay: '2,0', femaleGPerDay: '1,6' },
  { ageGroup: '30–49 tuổi', maleGPerDay: '2,1', femaleGPerDay: '1,6' },
  { ageGroup: '50–64 tuổi', maleGPerDay: '2,4', femaleGPerDay: '2,0' },
  { ageGroup: '65–74 tuổi', maleGPerDay: '2,2', femaleGPerDay: '1,9' },
  { ageGroup: '≥ 75 tuổi', maleGPerDay: '2,2', femaleGPerDay: '1,9' },
  { ageGroup: 'Phụ nữ có thai', maleGPerDay: '—', femaleGPerDay: '1,8' },
  { ageGroup: 'Phụ nữ cho con bú', maleGPerDay: '—', femaleGPerDay: '1,8' },
];

export interface Vdd2025Omega6Row {
  ageGroup: string;
  linoleicAcidGPerDay: string;
  numericValueG: number | null;
  note?: string;
}

export const VDD_2025_OMEGA6_EDITION_CITATION =
  'Bản PDF đối chiếu 224 trang (nhu-cau-dinh-duong-ban-doi-chieu-2026-01-10.pdf) · Bảng 10 (tr. 35) & Phụ lục 3.3 (tr. 162)';

/** Bảng 10 & Phụ lục 3.3 (tr. 35 & 162, bản PDF đối chiếu 224 trang): Nhu cầu Omega-6 khuyến nghị – Axit linoleic (g/ngày) */
export const VDD_2025_OMEGA6_TABLE: Vdd2025Omega6Row[] = [
  { ageGroup: '0–5 tháng tuổi', linoleicAcidGPerDay: '4,5', numericValueG: 4.5 },
  { ageGroup: '6–11 tháng tuổi', linoleicAcidGPerDay: '4,5', numericValueG: 4.5 },
  { ageGroup: '1–2 tuổi', linoleicAcidGPerDay: '3,0', numericValueG: 3.0 },
  {
    ageGroup: '3 tuổi',
    linoleicAcidGPerDay: 'Chưa xác nhận mốc VDD',
    numericValueG: null,
    note: 'Bản PDF đối chiếu 224 trang (Bảng 10 tr. 35, Phụ lục 3.3 tr. 162) ghi 1–2 tuổi (3,0 g) và 4–17 tuổi (2,0 g), bỏ trống tuổi 3; chưa tự mượn dòng 4–17 tuổi khi chưa đối chiếu trực tiếp bản in chính thức NXB Y học (QĐXB 30/12/2025).',
  },
  { ageGroup: '4–17 tuổi', linoleicAcidGPerDay: '2,0', numericValueG: 2.0 },
  { ageGroup: 'Người trưởng thành', linoleicAcidGPerDay: '2,0', numericValueG: 2.0 },
  { ageGroup: 'Phụ nữ có thai và cho con bú', linoleicAcidGPerDay: '2,0', numericValueG: 2.0 },
];

export interface Vdd2025Omega6LookupResult {
  valueG: number | null;
  displayValue: string;
  matchedAgeGroup: string;
  isUnconfirmedGap: boolean;
  tableRef: string;
  note: string;
}

/**
 * Single source of truth for Omega-6 (Axit linoleic) lookup shared across
 * Sources (Nguồn dữ liệu), Profile (Hồ sơ), Nutrition Needs (Nhu cầu dinh dưỡng),
 * and Micronutrients (Vitamin & khoáng chất).
 */
export function resolveVdd2025Omega6FromTable(
  exactAge: number,
  physiologicalGroup: 'general' | 'pregnant' | 'breastfeeding'
): Vdd2025Omega6LookupResult {
  const safeAge = Number.isFinite(exactAge) ? Math.floor(exactAge) : 28;
  const tableRef = 'Bảng 10 (tr. 35) & Phụ lục 3.3 (tr. 162) · Bản PDF 224 trang';

  if (physiologicalGroup !== 'general') {
    const row = VDD_2025_OMEGA6_TABLE.find((r) => r.ageGroup === 'Phụ nữ có thai và cho con bú')!;
    return {
      valueG: row.numericValueG,
      displayValue: `${row.linoleicAcidGPerDay} g/ngày`,
      matchedAgeGroup: row.ageGroup,
      isUnconfirmedGap: false,
      tableRef,
      note: 'Bảng 10 & Phụ lục 3.3 (bản PDF 224 trang; dẫn FAO/WHO 2010): phụ nữ có thai và cho con bú khuyến nghị 2,0 g axit linoleic (Omega-6)/ngày.',
    };
  }

  if (safeAge >= 18) {
    const row = VDD_2025_OMEGA6_TABLE.find((r) => r.ageGroup === 'Người trưởng thành')!;
    return {
      valueG: row.numericValueG,
      displayValue: `${row.linoleicAcidGPerDay} g/ngày`,
      matchedAgeGroup: row.ageGroup,
      isUnconfirmedGap: false,
      tableRef,
      note: 'Bảng 10 & Phụ lục 3.3 (bản PDF 224 trang; dẫn FAO/WHO 2010): người trưởng thành khuyến nghị 2,0 g axit linoleic (Omega-6)/ngày; cân đối cùng Omega-3 và giữ tổng axit béo không no 11–15% năng lượng.',
    };
  }

  if (safeAge >= 4) {
    const row = VDD_2025_OMEGA6_TABLE.find((r) => r.ageGroup === '4–17 tuổi')!;
    return {
      valueG: row.numericValueG,
      displayValue: `${row.linoleicAcidGPerDay} g/ngày`,
      matchedAgeGroup: row.ageGroup,
      isUnconfirmedGap: false,
      tableRef,
      note: 'Bảng 10 & Phụ lục 3.3 (bản PDF 224 trang; dẫn FAO/WHO 2010): trẻ 4–17 tuổi khuyến nghị 2,0 g axit linoleic (Omega-6)/ngày.',
    };
  }

  if (safeAge === 3) {
    const row = VDD_2025_OMEGA6_TABLE.find((r) => r.ageGroup === '3 tuổi')!;
    return {
      valueG: null,
      displayValue: 'Chưa có mốc VDD đã xác nhận cho tuổi 3',
      matchedAgeGroup: '3 tuổi (chưa có dòng xác nhận trong bản PDF 224 trang)',
      isUnconfirmedGap: true,
      tableRef,
      note:
        row.note ??
        'Bản PDF đối chiếu 224 trang bỏ trống tuổi 3 giữa dòng 1–2 tuổi (3,0 g) và 4–17 tuổi (2,0 g). Hệ thống không tự mượn mốc 4–17 tuổi.',
    };
  }

  const row12 = VDD_2025_OMEGA6_TABLE.find((r) => r.ageGroup === '1–2 tuổi')!;
  return {
    valueG: row12.numericValueG,
    displayValue: `${row12.linoleicAcidGPerDay} g/ngày`,
    matchedAgeGroup: row12.ageGroup,
    isUnconfirmedGap: false,
    tableRef,
    note: 'Bảng 10 & Phụ lục 3.3 (bản PDF 224 trang): trẻ 1–2 tuổi khuyến nghị 3,0 g axit linoleic (Omega-6)/ngày.',
  };
}

/** Phụ lục 5 (Bảng 13–25, tr. 43–87, 165–179): 12 chất khoáng khuyến nghị cho người trưởng thành */
export const VDD_2025_MINERALS_TABLE: Vdd2025NutrientTableRow[] = [
  {
    id: 'calcium',
    name: 'Canxi (Ca)',
    group: 'mineral',
    subGroup: 'Khoáng đa lượng',
    unit: 'mg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '800', female: '800' },
    adult30to49: { male: '800', female: '800' },
    adult50to64: { male: '800', female: '750' },
    adult65to74: { male: '800', female: '800' },
    adult75Plus: { male: '1.000', female: '1.000' },
    pregnant: '1.200 (UL 2.500)',
    lactating: '1.300 (UL 2.500)',
    ulAdult: '2.500 (18–49t) · 2.000 (≥50t)',
    codexNrv: '—',
    tableRef: 'Bảng 13 / PL 5.1 (tr. 43–44, 165)',
    note: 'Khuyến nghị tỷ số Ca/P tối ưu trong khẩu phần từ 1–1,5.',
  },
  {
    id: 'phosphorus',
    name: 'Phospho (P)',
    group: 'mineral',
    subGroup: 'Khoáng đa lượng',
    unit: 'mg/ngày',
    metricKind: 'AI',
    adult18to29: { male: '1.000', female: '800' },
    adult30to49: { male: '1.000', female: '800' },
    adult50to64: { male: '1.000', female: '800' },
    adult65to74: { male: '1.000', female: '800' },
    adult75Plus: { male: '1.000', female: '800' },
    pregnant: '800 (UL 3.500)',
    lactating: '800 (UL 4.000)',
    ulAdult: '3.000',
    codexNrv: '700 mg',
    tableRef: 'Bảng 14 / PL 5.2 (tr. 46–47, 166)',
    note: 'Tính theo mức tiêu thụ đủ (AI); tham khảo Nhật Bản 2020 & IOM 2006.',
  },
  {
    id: 'magnesium',
    name: 'Magiê (Mg)',
    group: 'mineral',
    subGroup: 'Khoáng đa lượng',
    unit: 'mg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '340', female: '270' },
    adult30to49: { male: '370', female: '290' },
    adult50to64: { male: '370', female: '290' },
    adult65to74: { male: '350', female: '280' },
    adult75Plus: { male: '320', female: '260' },
    pregnant: '+40',
    lactating: '+0',
    ulAdult: '350 (chỉ từ nguồn ngoài thực phẩm thường)',
    codexNrv: '310 mg',
    tableRef: 'Bảng 15 / PL 5.3 (tr. 49–50, 167)',
    note: 'Không thiết lập UL cho magiê tự nhiên từ thực phẩm thông thường.',
  },
  {
    id: 'iron',
    name: 'Sắt (Fe)',
    group: 'mineral',
    subGroup: 'Khoáng vi lượng',
    unit: 'mg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '11,9 (10%) / 7,9 (15%)', female: '26,1 (10%) / 17,4 (15%)' },
    adult30to49: { male: '11,9 (10%) / 7,9 (15%)', female: '26,1 (10%) / 17,4 (15%)' },
    adult50to64: { male: '11,9 (10%) / 7,9 (15%)', female: '10,0 / 6,7 (còn kinh: 26,1 / 17,4)' },
    adult65to74: { male: '11,0 (10%) / 7,3 (15%)', female: '9,4 (10%) / 6,3 (15%)' },
    adult75Plus: { male: '11,0 (10%) / 7,3 (15%)', female: '9,4 (10%) / 6,3 (15%)' },
    pregnant: '+15 (10%) / +10 (15%)',
    lactating: 'Chưa có kinh: 13,3/8,9 · Có kinh: 26,1/17,4',
    ulAdult: '45',
    codexNrv: '14 mg (SHK 15%) · 22 mg (SHK 10%)',
    tableRef: 'Bảng 16 / PL 5.4 (tr. 55–57, 168–169)',
    note: 'SHK 15% (cao): thịt/cá > 90 g/ngày hoặc Vit C > 75 mg/ngày; SHK 10% (trung bình): thịt/cá 30–90 g/ngày hoặc Vit C 25–75 mg/ngày.',
  },
  {
    id: 'zinc',
    name: 'Kẽm (Zn)',
    group: 'mineral',
    subGroup: 'Khoáng vi lượng',
    unit: 'mg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '10,0 (vừa) · 20 / 6,0', female: '8,0 (vừa) · 16,0 / 4,8' },
    adult30to49: { male: '10,0 (vừa) · 20 / 6,0', female: '8,0 (vừa) · 16,0 / 4,8' },
    adult50to64: { male: '10,0 (vừa) · 20 / 6,0', female: '8,0 (vừa) · 16,0 / 4,8' },
    adult65to74: { male: '9,0 (vừa) · 18 / 5,4', female: '7,0 (vừa) · 14,0 / 4,2' },
    adult75Plus: { male: '9,0 (vừa) · 18 / 5,4', female: '7,0 (vừa) · 14,0 / 4,2' },
    pregnant: '10,0 (vừa) · 20,0 / 6,0',
    lactating: '11,0 (vừa) · 22,0 / 6,6',
    ulAdult: 'Nam 45 · Nữ 35',
    codexNrv: '11 mg (30%) · 14 mg (22%)',
    tableRef: 'Bảng 17–18 / PL 5.5 (tr. 61–64, 170–171)',
    note: 'Khẩu phần VN gần với mức hấp thu vừa (30%). Cặp số sau là mức hấp thu kém (15%) / tốt (50%).',
  },
  {
    id: 'iodine',
    name: 'I-ốt (I)',
    group: 'mineral',
    subGroup: 'Khoáng vi lượng',
    unit: 'µg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '150', female: '150' },
    adult30to49: { male: '150', female: '150' },
    adult50to64: { male: '150', female: '150' },
    adult65to74: { male: '150', female: '150' },
    adult75Plus: { male: '150', female: '150' },
    pregnant: '220',
    lactating: '250',
    ulAdult: '1.100',
    codexNrv: '150 µg',
    tableRef: 'Bảng 19 / PL 5.6 (tr. 67–68, 172)',
    note: 'EAR người lớn = 95 µg/ngày. Khuyến khích sử dụng muối i-ốt (20–40 ppm) nhưng tổng muối < 5 g/ngày.',
  },
  {
    id: 'selenium',
    name: 'Selen (Se)',
    group: 'mineral',
    subGroup: 'Khoáng vi lượng',
    unit: 'µg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '34', female: '26' },
    adult30to49: { male: '34', female: '26' },
    adult50to64: { male: '34', female: '26' },
    adult65to74: { male: '33', female: '25' },
    adult75Plus: { male: '33', female: '25' },
    pregnant: '26 / 28 / 30 (UL 400)',
    lactating: '35 (0–6t) · 42 (7–11t)',
    ulAdult: 'Nam 450 (≥75t: 400) · Nữ 350',
    codexNrv: '60 µg',
    tableRef: 'Bảng 20 / PL 5.7 (tr. 70–71, 173–174)',
    note: 'Tham khảo WHO/FAO 2004; UL tham khảo IOM 2006 & Nhật Bản 2020.',
  },
  {
    id: 'copper',
    name: 'Đồng (Cu)',
    group: 'mineral',
    subGroup: 'Khoáng vi lượng',
    unit: 'µg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '900', female: '900' },
    adult30to49: { male: '900', female: '900' },
    adult50to64: { male: '900', female: '900' },
    adult65to74: { male: '900', female: '900' },
    adult75Plus: { male: '900', female: '900' },
    pregnant: '1.000',
    lactating: '1.300',
    ulAdult: '10.000',
    codexNrv: '900 µg',
    tableRef: 'Bảng 21 / PL 5.8 (tr. 74–75, 175)',
    note: 'EAR người lớn = 700 µg/ngày; tham khảo IOM 2006.',
  },
  {
    id: 'chromium',
    name: 'Crom (Cr)',
    group: 'mineral',
    subGroup: 'Khoáng vi lượng',
    unit: 'µg/ngày',
    metricKind: 'AI',
    adult18to29: { male: '35', female: '25' },
    adult30to49: { male: '35', female: '25' },
    adult50to64: { male: '30', female: '20' },
    adult65to74: { male: '30', female: '20' },
    adult75Plus: { male: '30', female: '20' },
    pregnant: '29',
    lactating: '45',
    ulAdult: 'Chưa thiết lập',
    codexNrv: 'Chưa có',
    tableRef: 'Bảng 22 / PL 5.9 (tr. 77–78, 176)',
    note: 'Áp dụng mức tiêu thụ đủ (AI) theo IOM 2006.',
  },
  {
    id: 'manganese',
    name: 'Mangan (Mn)',
    group: 'mineral',
    subGroup: 'Khoáng vi lượng',
    unit: 'mg/ngày',
    metricKind: 'AI',
    adult18to29: { male: '2,3', female: '1,8' },
    adult30to49: { male: '2,3', female: '1,8' },
    adult50to64: { male: '2,3', female: '1,8' },
    adult65to74: { male: '2,3', female: '1,8' },
    adult75Plus: { male: '2,3', female: '1,8' },
    pregnant: '2,0',
    lactating: '2,6',
    ulAdult: '11',
    codexNrv: '3 mg',
    tableRef: 'Bảng 23 / PL 5.10 (tr. 79–81, 177)',
    note: 'Áp dụng theo IOM 2006.',
  },
  {
    id: 'fluoride',
    name: 'Fluo (F)',
    group: 'mineral',
    subGroup: 'Khoáng vi lượng',
    unit: 'mg/ngày',
    metricKind: 'AI',
    adult18to29: { male: '4', female: '3' },
    adult30to49: { male: '4', female: '3' },
    adult50to64: { male: '4', female: '3' },
    adult65to74: { male: '4', female: '3' },
    adult75Plus: { male: '4', female: '3' },
    pregnant: '3',
    lactating: '3',
    ulAdult: '10',
    codexNrv: 'Chưa có',
    tableRef: 'Bảng 24 / PL 5.11 (tr. 83–84, 178)',
    note: 'Tính theo AI của IOM 2006; phòng sâu răng.',
  },
  {
    id: 'molybdenum',
    name: 'Molypden (Mo)',
    group: 'mineral',
    subGroup: 'Khoáng vi lượng',
    unit: 'µg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '30', female: '25' },
    adult30to49: { male: '30', female: '25' },
    adult50to64: { male: '30', female: '25' },
    adult65to74: { male: '30', female: '25' },
    adult75Plus: { male: '25', female: '25' },
    pregnant: '25 (UL 600)',
    lactating: '28 (UL 600)',
    ulAdult: 'Nam 600 · Nữ 500',
    codexNrv: '45 µg',
    tableRef: 'Bảng 25 / PL 5.12 (tr. 86–88, 179)',
    note: 'Áp dụng theo NCKN Nhật Bản 2020; UL tham khảo EFSA & Nhật Bản 2020.',
  },
];

/** Phụ lục 6 (Bảng 26–40, tr. 92–144, 180–194): 14 vitamin khuyến nghị cho người trưởng thành */
export const VDD_2025_VITAMINS_TABLE: Vdd2025NutrientTableRow[] = [
  {
    id: 'vitamin_a',
    name: 'Vitamin A',
    group: 'vitamin',
    subGroup: 'Tan trong chất béo',
    unit: 'µg RAE/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '850', female: '650' },
    adult30to49: { male: '900', female: '650' },
    adult50to64: { male: '850', female: '700' },
    adult65to74: { male: '850', female: '700' },
    adult75Plus: { male: '800', female: '650' },
    pregnant: '3 tháng cuối: +80',
    lactating: '+450',
    ulAdult: '2.700',
    codexNrv: '800 µg RAE',
    tableRef: 'Bảng 26 / PL 6.1 (tr. 92–93, 180–181)',
    note: '1 µg RAE = Retinol + β-carotene/12 + α-carotene/24 + β-cryptoxanthin/24; 1 IU Vit A = 0,3 µg.',
  },
  {
    id: 'vitamin_d',
    name: 'Vitamin D',
    group: 'vitamin',
    subGroup: 'Tan trong chất béo',
    unit: 'µg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '15', female: '15' },
    adult30to49: { male: '15', female: '15' },
    adult50to64: { male: '15', female: '15' },
    adult65to74: { male: '15', female: '15' },
    adult75Plus: { male: '20', female: '20' },
    pregnant: '15',
    lactating: '15',
    ulAdult: '100 µg (4.000 IU)',
    codexNrv: '5–15 µg',
    tableRef: 'Bảng 27–28 / PL 6.2 (tr. 96–97, 182)',
    note: 'EAR người lớn = 10 µg/ngày; 1 µg Vitamin D3 = 40 IU. Áp dụng theo IOM 2011.',
  },
  {
    id: 'vitamin_e',
    name: 'Vitamin E (α-tocopherol)',
    group: 'vitamin',
    subGroup: 'Tan trong chất béo',
    unit: 'mg α-TE/ngày',
    metricKind: 'AI',
    adult18to29: { male: '6,0', female: '5,0' },
    adult30to49: { male: '6,0', female: '5,5' },
    adult50to64: { male: '7,0', female: '6,0' },
    adult65to74: { male: '7,0', female: '6,5' },
    adult75Plus: { male: '6,5', female: '6,5' },
    pregnant: '6,5',
    lactating: '7,0',
    ulAdult: 'Nam 750–900 · Nữ 650–700',
    codexNrv: '9,0 mg',
    tableRef: 'Bảng 29 / PL 6.3 (tr. 101–102, 183)',
    note: 'Sử dụng AI và UL theo NCKN Nhật Bản 2020.',
  },
  {
    id: 'vitamin_k',
    name: 'Vitamin K',
    group: 'vitamin',
    subGroup: 'Tan trong chất béo',
    unit: 'µg/ngày',
    metricKind: 'AI',
    adult18to29: { male: '150', female: '150' },
    adult30to49: { male: '150', female: '150' },
    adult50to64: { male: '150', female: '150' },
    adult65to74: { male: '150', female: '150' },
    adult75Plus: { male: '150', female: '150' },
    pregnant: '150',
    lactating: '150',
    ulAdult: 'Không độc tính (khuyên không bổ sung >160% NCKN)',
    codexNrv: '60,0 µg',
    tableRef: 'Bảng 30 / PL 6.4 (tr. 105–107, 184)',
    note: 'Theo AI Nhật Bản 2020; Hội đồng khoa học VDD lưu ý không bổ sung K2 tràn lan quá 160% NCKN.',
  },
  {
    id: 'vitamin_b1',
    name: 'Vitamin B1 (Thiamin)',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'mg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '1,4', female: '1,1' },
    adult30to49: { male: '1,4', female: '1,1' },
    adult50to64: { male: '1,3', female: '1,1' },
    adult65to74: { male: '1,3', female: '1,0' },
    adult75Plus: { male: '1,2', female: '1,0' },
    pregnant: '+0,2',
    lactating: '+0,2',
    ulAdult: 'Chưa xác định',
    codexNrv: '1,2 mg',
    tableRef: 'Bảng 31 / PL 6.5 (tr. 109–110, 185)',
    note: 'Tính theo thiamin chloride hydrochloride ở mức hoạt động thể lực vừa (PAL II), theo Nhật Bản 2020.',
  },
  {
    id: 'vitamin_b2',
    name: 'Vitamin B2 (Riboflavin)',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'mg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '1,6', female: '1,2' },
    adult30to49: { male: '1,6', female: '1,2' },
    adult50to64: { male: '1,5', female: '1,2' },
    adult65to74: { male: '1,5', female: '1,2' },
    adult75Plus: { male: '1,3', female: '1,0' },
    pregnant: '+0,3',
    lactating: '+0,6',
    ulAdult: 'Chưa xác định',
    codexNrv: '1,2 mg',
    tableRef: 'Bảng 32 / PL 6.6 (tr. 112–113, 186)',
    note: 'Theo NCKN Nhật Bản 2020.',
  },
  {
    id: 'vitamin_b3',
    name: 'Vitamin B3 (Niacin)',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'mg NE/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '16', female: '14' },
    adult30to49: { male: '16', female: '14' },
    adult50to64: { male: '16', female: '14' },
    adult65to74: { male: '16', female: '14' },
    adult75Plus: { male: '16', female: '14' },
    pregnant: '18',
    lactating: '17',
    ulAdult: '35 (tính theo axit nicotinic)',
    codexNrv: '15,0 mg NE',
    tableRef: 'Bảng 33 / PL 6.7 (tr. 116–117, 187)',
    note: 'NE = niacin + 1/60 tryptophan.',
  },
  {
    id: 'vitamin_b5',
    name: 'Vitamin B5 (Axit pantothenic)',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'mg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '5', female: '5' },
    adult30to49: { male: '5', female: '5' },
    adult50to64: { male: '5', female: '5' },
    adult65to74: { male: '5', female: '5' },
    adult75Plus: { male: '5', female: '5' },
    pregnant: '6',
    lactating: '7',
    ulAdult: 'Chưa xác định (không độc tính)',
    codexNrv: '5,0 mg',
    tableRef: 'Bảng 34 / PL 6.8 (tr. 119–120, 188)',
    note: 'Giữ nguyên mức khuyến nghị từ bản 2016 và điều chỉnh nhóm tuổi tương ứng.',
  },
  {
    id: 'vitamin_b6',
    name: 'Vitamin B6',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'mg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '1,3', female: '1,3' },
    adult30to49: { male: '1,3', female: '1,3' },
    adult50to64: { male: '1,7', female: '1,5' },
    adult65to74: { male: '1,7', female: '1,5' },
    adult75Plus: { male: '1,7', female: '1,5' },
    pregnant: '1,9 (UL 80)',
    lactating: '2,0 (UL 100)',
    ulAdult: '100 (dạng uống bổ sung pyridoxine)',
    codexNrv: '1,3 mg',
    tableRef: 'Bảng 35 / PL 6.9 (tr. 123–124, 189)',
    note: 'Không có UL cho Vitamin B6 tự nhiên từ thực phẩm.',
  },
  {
    id: 'vitamin_b7',
    name: 'Biotin (Vitamin B7)',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'µg/ngày',
    metricKind: 'AI',
    adult18to29: { male: '50', female: '50' },
    adult30to49: { male: '50', female: '50' },
    adult50to64: { male: '50', female: '50' },
    adult65to74: { male: '50', female: '50' },
    adult75Plus: { male: '50', female: '50' },
    pregnant: '50',
    lactating: '50',
    ulAdult: 'Không độc tính',
    codexNrv: '30 µg',
    tableRef: 'Bảng 36 / PL 6.10 (tr. 127–128, 190)',
    note: 'Tham khảo mức AI của NCKN Nhật Bản 2020 (cao hơn mốc 30 µg của IOM/Codex).',
  },
  {
    id: 'vitamin_b9',
    name: 'Folate / Axit Folic (Vitamin B9)',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'µg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '240', female: '240' },
    adult30to49: { male: '240', female: '240' },
    adult50to64: { male: '240', female: '240' },
    adult65to74: { male: '240', female: '240' },
    adult75Plus: { male: '240', female: '240' },
    pregnant: '+240 (thai sớm/dự định: bổ sung 400 µg/ngày)',
    lactating: '+100',
    ulAdult: 'Đặt theo axit folic tổng hợp (bổ sung)',
    codexNrv: '400 µg DFE',
    tableRef: 'Bảng 37 / PL 6.11 (tr. 131–132, 191–192)',
    note: 'EAR = 200 µg/ngày; tính theo axit folic từ thực phẩm thường (tham khảo Nhật Bản 2020). 1 µg DFE = 1 µg folate thực phẩm = 0,6 µg axit folic ăn cùng bữa.',
  },
  {
    id: 'vitamin_b12',
    name: 'Vitamin B12',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'µg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '2,4', female: '2,4' },
    adult30to49: { male: '2,4', female: '2,4' },
    adult50to64: { male: '2,4', female: '2,4' },
    adult65to74: { male: '2,4', female: '2,4' },
    adult75Plus: { male: '2,4', female: '2,4' },
    pregnant: '+0,4',
    lactating: '+0,8',
    ulAdult: 'Không độc tính',
    codexNrv: '2,4 µg',
    tableRef: 'Bảng 38 / PL 6.12 (tr. 135–137, 192)',
    note: 'EAR = 2,0 µg/ngày; tính theo lượng cyanocobalamin (tham khảo Nhật Bản 2020).',
  },
  {
    id: 'vitamin_c',
    name: 'Vitamin C',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'mg/ngày',
    metricKind: 'RDA',
    adult18to29: { male: '100', female: '100' },
    adult30to49: { male: '100', female: '100' },
    adult50to64: { male: '100', female: '100' },
    adult65to74: { male: '100', female: '100' },
    adult75Plus: { male: '100', female: '100' },
    pregnant: '+10',
    lactating: '+45',
    ulAdult: 'Không thiết lập (thừa đào thải qua nước tiểu)',
    codexNrv: '100,0 mg',
    tableRef: 'Bảng 39 / PL 6.13 (tr. 139–140, 193)',
    note: 'EAR = 85 mg (18–64t) / 80 mg (≥65t); tính theo hiệu quả chống oxy hóa & phòng bệnh tim mạch (Nhật Bản 2020).',
  },
  {
    id: 'choline',
    name: 'Choline',
    group: 'vitamin',
    subGroup: 'Tan trong nước',
    unit: 'mg/ngày',
    metricKind: 'AI',
    adult18to29: { male: '550', female: '425' },
    adult30to49: { male: '550', female: '425' },
    adult50to64: { male: '550', female: '425' },
    adult65to74: { male: '550', female: '425' },
    adult75Plus: { male: '550', female: '425' },
    pregnant: '450',
    lactating: '550',
    ulAdult: '3.500',
    codexNrv: 'Chưa có',
    tableRef: 'Bảng 40 / PL 6.14 (tr. 143–144, 194)',
    note: 'Giữ nguyên theo bản 2016 (tham khảo NASEM 1998).',
  },
];

/** Bảng 41–42 & Phụ lục 7.1 (tr. 145–146, 195–196): Nhu cầu nước khuyến nghị */
export const VDD_2025_WATER_BALANCE_SUMMARY = {
  totalDailyRange: '2.200–2.700 mL/ngày (trung bình 2.500 mL/ngày)',
  intakeBreakdown: [
    { source: 'Uống theo đường miệng', volume: '1.100–1.400 mL/ngày' },
    { source: 'Từ các thực phẩm', volume: '800–1.000 mL/ngày' },
    { source: 'Nước chuyển hóa (oxy hóa thực phẩm)', volume: '300 mL/ngày' },
  ],
  outputBreakdown: [
    { route: 'Qua nước tiểu', volume: '1.200–1.500 mL/ngày' },
    { route: 'Qua mồ hôi', volume: '500–600 mL/ngày' },
    { route: 'Qua hơi thở', volume: '400 mL/ngày' },
    { route: 'Qua đường ruột', volume: '100–200 mL/ngày' },
  ],
};

export const VDD_2025_WATER_FORMULAS: Vdd2025WaterFormulaRow[] = [
  { group: 'Vị thành niên (10–18 tuổi)', recommendation: '40 mL/kg cân nặng' },
  { group: 'Người trưởng thành 19–30 tuổi, hoạt động thể lực nặng', recommendation: '40 mL/kg cân nặng' },
  { group: 'Người trưởng thành 19–55 tuổi, hoạt động thể lực trung bình', recommendation: '35 mL/kg cân nặng' },
  { group: 'Người trưởng thành ≥ 55 tuổi', recommendation: '30 mL/kg cân nặng' },
  { group: 'Trẻ em 1–10 kg', recommendation: '100 mL/kg cân nặng' },
  { group: 'Trẻ em 11–20 kg', recommendation: '1.000 mL + 50 mL cho mỗi kg tăng sau 10 kg' },
  { group: 'Trẻ em ≥ 21 kg', recommendation: '1.500 mL + 20 mL cho mỗi kg tăng sau 20 kg' },
];

/** Bảng 43–45 & Phụ lục 7.2 (tr. 149–153, 197–199): Điện giải khuyến nghị */
export const VDD_2025_ELECTROLYTES_TABLE: Vdd2025ElectrolyteRow[] = [
  {
    id: 'sodium',
    name: 'Natri (Na)',
    unit: 'mg/ngày',
    adultAi: '600 mg (1,5 g muối)',
    adultDg: '< 2.000 mg (< 5,0 g muối)',
    pregnantLactating: '< 2.000 mg (< 5,0 g muối)',
    tableRef: 'Bảng 43 / PL 7.2.1 (tr. 149, 197)',
    note: 'Bao gồm muối ăn, muối i-ốt và toàn bộ nước chấm, gia vị mặn (nước mắm, bột canh, hạt nêm, xì dầu...).',
  },
  {
    id: 'potassium',
    name: 'Kali (K)',
    unit: 'mg/ngày',
    adultAi: 'Nam 2.500 · Nữ 2.000',
    adultDg: 'Nam ≥ 3.000 · Nữ ≥ 2.600',
    pregnantLactating: 'AI 2.000 · DG ≥ 2.600',
    tableRef: 'Bảng 44 / PL 7.2.2 (tr. 151–152, 198)',
    note: 'Tăng Kali từ rau quả tươi giúp hỗ trợ giảm huyết áp ở người có chức năng thận bình thường.',
  },
  {
    id: 'chloride',
    name: 'Clo (Cl)',
    unit: 'mg/ngày',
    adultAi: '900',
    adultDg: '< 2.900',
    pregnantLactating: 'AI 900 · DG < 2.900',
    tableRef: 'Bảng 45 / PL 7.2.3 (tr. 153, 199)',
    note: 'Tham khảo Viện Hàn lâm Khoa học Hoa Kỳ (2005); nguồn chính từ muối ăn và nước chấm.',
  },
];

/** Bìa sau (tr. 224 PDF): Tháp dinh dưỡng cho người trưởng thành – Chiến lược Quốc gia về Dinh dưỡng 2021–2030, tầm nhìn 2045 */
export const VDD_2025_ADULT_FOOD_PYRAMID: Vdd2025FoodPyramidLevel[] = [
  {
    tier: 'limit',
    tierLabel: 'Ăn hạn chế',
    foodGroup: 'Muối & gia vị mặn',
    dailyServings: '< 5 đơn vị ăn / ngày',
    unitDefinition: '1 đơn vị ăn = 1 g muối',
    examples: '1 g muối ăn ≈ 1,5 g bột canh ≈ 5 mL nước mắm',
  },
  {
    tier: 'limit',
    tierLabel: 'Ăn hạn chế',
    foodGroup: 'Đường, đồ ngọt',
    dailyServings: '< 5 đơn vị ăn / ngày',
    unitDefinition: '1 đơn vị ăn = 5 g đường',
    examples: '5 g đường cát ≈ 6 g mật ong',
  },
  {
    tier: 'limit',
    tierLabel: 'Ăn hạn chế',
    foodGroup: 'Dầu, mỡ, hạt có dầu',
    dailyServings: '5–6 đơn vị ăn / ngày',
    unitDefinition: '1 đơn vị ăn = 5 g dầu/mỡ',
    examples: '5 g dầu ăn ≈ 5 g mỡ ≈ 6 g bơ ≈ 11 g lạc',
  },
  {
    tier: 'adequate',
    tierLabel: 'Ăn đủ',
    foodGroup: 'Sữa và chế phẩm sữa',
    dailyServings: '3–4 đơn vị ăn / ngày',
    unitDefinition: '1 đơn vị ăn ≈ 100 mg canxi',
    examples: '100 mL sữa nước ≈ 100 g sữa chua ≈ 15 g phô mai',
  },
  {
    tier: 'adequate',
    tierLabel: 'Ăn đủ',
    foodGroup: 'Thịt, thủy sản, trứng và hạt giàu đạm',
    dailyServings: '5–6 đơn vị ăn / ngày',
    unitDefinition: '1 đơn vị ăn ≈ 7 g protein',
    examples:
      '31 g thịt lợn nạc ≈ 26 g thịt gà ≈ 34 g cá trắm ≈ 1 quả trứng gà (47 g) ≈ 5 trứng cút (54 g) ≈ 27 g tôm đồng rang ≈ 63 g đậu phụ ≈ 20 g đậu xanh/đậu đen',
  },
  {
    tier: 'adequate',
    tierLabel: 'Ăn đủ',
    foodGroup: 'Rau lá, rau củ không tinh bột',
    dailyServings: '3–4 đơn vị ăn / ngày',
    unitDefinition: '1 đơn vị ăn = 80 g',
    examples: 'Cà chua 1 quả (80 g), bí xanh 1 miếng (80 g), rau lá luộc 1 bát con (70 g), rau củ luộc 1/2 bát con (80 g)',
  },
  {
    tier: 'adequate',
    tierLabel: 'Ăn đủ',
    foodGroup: 'Trái cây, quả chín',
    dailyServings: '3 đơn vị ăn / ngày',
    unitDefinition: '1 đơn vị ăn = 80 g',
    examples: 'Chuối tây 1 quả vừa (80 g), táo tây 1 quả vừa (80 g), đu đủ 1 miếng (80 g), bưởi 2 múi (80 g), xoài 2 miếng (80 g)',
  },
  {
    tier: 'adequate',
    tierLabel: 'Ăn đủ',
    foodGroup: 'Ngũ cốc, khoai củ và sản phẩm chế biến',
    dailyServings: '12–15 đơn vị ăn / ngày',
    unitDefinition: '1 đơn vị ăn ≈ 20 g glucid',
    examples:
      '1/2 bát con cơm (55 g) ≈ 1/2 bát con bánh phở (62 g) ≈ 1/2 bát con bún (76 g) ≈ 1/2 bát con miến (68 g) ≈ 1/2 ổ bánh mì (38 g) ≈ khoai lang luộc (84 g) ≈ khoai tây (100 g) ≈ 1 bắp ngô nếp luộc (117 g) ≈ khoai sọ (74 g)',
  },
  {
    tier: 'hydration',
    tierLabel: 'Uống đủ nước',
    foodGroup: 'Nước uống hằng ngày',
    dailyServings: '8–12 đơn vị uống / ngày',
    unitDefinition: '1 đơn vị uống = 200 mL',
    examples: 'Tương đương 1.600–2.400 mL nước/ngày tùy thể trạng, thời tiết và mức vận động',
  },
  {
    tier: 'activity',
    tierLabel: 'Vận động',
    foodGroup: 'Hoạt động thể lực',
    dailyServings: 'Ít nhất 30 phút / mỗi ngày',
    unitDefinition: 'Duy trì đều đặn hằng ngày',
    examples: 'Đi bộ nhanh, đạp xe, thể dục nhịp điệu, làm việc nhà tích cực...',
  },
];
