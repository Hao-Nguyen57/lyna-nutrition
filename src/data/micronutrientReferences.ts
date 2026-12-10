import { NutrientReference } from '../types/micronutrients';

export const MICRONUTRIENT_REFERENCE_SET_VERSION =
  'NASEM-DRI-1997-2019 + WHO-Na-2025 + EFSA-Water-2010';

const SRC_DRI = 'nasem_dri_vitamins_elements';
const SRC_WHO_NA = 'who_sodium_2025';
const SRC_EFSA = 'efsa_water_2010';

/**
 * Verified adult reference standards (19–30, 31–50, 51–70, 71+ years).
 * Strictly preserves exact NASEM DRI age/sex brackets, WHO <2000 mg sodium guideline limit,
 * and EFSA total water AI (beverages + food). Never averages or merges different standards.
 */
export const NUTRIENT_REFERENCES_V3: NutrientReference[] = [
  // ===== VITAMINS (RDA / AI) =====
  {
    nutrientId: 'vitamin_a', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 900, unit: 'µg RAE', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Males >=19 y)',
    assumptions: 'Người trưởng thành khỏe mạnh; đơn vị µg RAE.',
  },
  {
    nutrientId: 'vitamin_a', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 700, unit: 'µg RAE', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Females >=19 y)',
    assumptions: 'Người trưởng thành khỏe mạnh không mang thai/cho con bú; đơn vị µg RAE.',
  },
  {
    nutrientId: 'vitamin_a', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 3000, unit: 'µg RAE', kind: 'UL', intakeScope: 'preformed_retinol_only',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Vitamins (Adults >=19 y)',
    assumptions: 'UL chỉ áp dụng cho Vitamin A tiền chất (retinol), KHÔNG áp dụng cho beta-caroten hay tổng RAE thực vật.',
  },

  {
    nutrientId: 'vitamin_c', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 90, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Males >=19 y)',
    assumptions: 'Người không hút thuốc lá (người hút thuốc cần thêm +35 mg/ngày theo DRI).',
  },
  {
    nutrientId: 'vitamin_c', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 75, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Females >=19 y)',
    assumptions: 'Người không hút thuốc lá, không mang thai/cho con bú.',
  },
  {
    nutrientId: 'vitamin_c', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 2000, unit: 'mg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Vitamins (Adults >=19 y)',
    assumptions: 'Tổng Vitamin C từ thực phẩm và nguồn bổ sung.',
  },

  {
    nutrientId: 'vitamin_d', ageMin: 19, ageMax: 70, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 15, unit: 'µg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56070 (2011 Ca & Vit D, Adults 19–70 y)',
    assumptions: 'Giả định tiếp xúc ánh nắng mặt trời tối thiểu (15 µg = 600 IU).',
  },
  {
    nutrientId: 'vitamin_d', ageMin: 71, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 20, unit: 'µg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56070 (2011 Ca & Vit D, Adults >70 y)',
    assumptions: 'Giả định tiếp xúc ánh nắng mặt trời tối thiểu (20 µg = 800 IU).',
  },
  {
    nutrientId: 'vitamin_d', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 100, unit: 'µg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56070 (2011 Ca & Vit D, UL Adults >=19 y)',
    assumptions: '100 µg = 4.000 IU/ngày từ tất cả các nguồn đường uống.',
  },

  {
    nutrientId: 'vitamin_e', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 15, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Adults >=19 y)',
    assumptions: 'Tính theo dạng alpha-tocopherol.',
  },
  {
    nutrientId: 'vitamin_e', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 1000, unit: 'mg', kind: 'UL', intakeScope: 'supplements_only',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Vitamins (Adults >=19 y)',
    assumptions: 'UL chỉ áp dụng cho dạng bổ sung (supplements_only), không áp dụng cho thực phẩm tự nhiên.',
  },

  {
    nutrientId: 'vitamin_k', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 120, unit: 'µg', kind: 'AI', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Males >=19 y, AI)',
    assumptions: 'Mức tiêu thụ đủ (AI); dưới AI không suy ra thiếu hụt.',
  },
  {
    nutrientId: 'vitamin_k', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 90, unit: 'µg', kind: 'AI', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Females >=19 y, AI)',
    assumptions: 'Mức tiêu thụ đủ (AI); dưới AI không suy ra thiếu hụt.',
  },

  {
    nutrientId: 'vitamin_b1', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 1.2, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Males >=19 y)',
    assumptions: 'Người trưởng thành khỏe mạnh.',
  },
  {
    nutrientId: 'vitamin_b1', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 1.1, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Females >=19 y)',
    assumptions: 'Người trưởng thành khỏe mạnh.',
  },

  {
    nutrientId: 'vitamin_b2', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 1.3, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Males >=19 y)',
    assumptions: 'Người trưởng thành khỏe mạnh.',
  },
  {
    nutrientId: 'vitamin_b2', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 1.1, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Females >=19 y)',
    assumptions: 'Người trưởng thành khỏe mạnh.',
  },

  {
    nutrientId: 'vitamin_b3', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 16, unit: 'mg NE', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Males >=19 y)',
    assumptions: 'Đơn vị mg NE (1 mg niacin = 60 mg tryptophan). Dữ liệu USDA chỉ đo niacin có sẵn.',
  },
  {
    nutrientId: 'vitamin_b3', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 14, unit: 'mg NE', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Females >=19 y)',
    assumptions: 'Đơn vị mg NE. Dữ liệu USDA chỉ đo niacin có sẵn.',
  },
  {
    nutrientId: 'vitamin_b3', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 35, unit: 'mg NE', kind: 'UL', intakeScope: 'supplements_and_fortified_only',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Vitamins (Adults >=19 y)',
    assumptions: 'UL chỉ áp dụng cho niacin tổng hợp từ viên bổ sung/thực phẩm tăng cường.',
  },

  {
    nutrientId: 'vitamin_b5', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 5, unit: 'mg', kind: 'AI', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Adults >=19 y, AI)',
    assumptions: 'Mức tiêu thụ đủ (AI).',
  },

  {
    nutrientId: 'vitamin_b6', ageMin: 19, ageMax: 50, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 1.3, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Adults 19–50 y)',
    assumptions: 'Người trưởng thành 19–50 tuổi.',
  },
  {
    nutrientId: 'vitamin_b6', ageMin: 51, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 1.7, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Males >=51 y)',
    assumptions: 'Nam giới từ 51 tuổi trở lên.',
  },
  {
    nutrientId: 'vitamin_b6', ageMin: 51, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 1.5, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Females >=51 y)',
    assumptions: 'Nữ giới từ 51 tuổi trở lên.',
  },
  {
    nutrientId: 'vitamin_b6', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 100, unit: 'mg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Vitamins (Adults >=19 y)',
    assumptions: 'Tổng Vitamin B6 từ thực phẩm và viên bổ sung.',
  },

  {
    nutrientId: 'vitamin_b7', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 30, unit: 'µg', kind: 'AI', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Adults >=19 y, AI)',
    assumptions: 'Mức tiêu thụ đủ (AI); cơ sở dữ liệu SR Legacy không có giá trị Biotin.',
  },

  {
    nutrientId: 'vitamin_b9', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 400, unit: 'µg DFE', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Adults >=19 y)',
    assumptions: 'Đơn vị µg DFE. Phụ nữ có dự định mang thai có khuyến nghị axit folic riêng ngoài phạm vi v0.3.',
  },
  {
    nutrientId: 'vitamin_b9', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 1000, unit: 'µg DFE', kind: 'UL', intakeScope: 'supplements_and_fortified_only',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Vitamins (Adults >=19 y)',
    assumptions: 'UL chỉ áp dụng cho axit folic tổng hợp từ viên uống/thực phẩm tăng cường, không áp dụng cho folate tự nhiên.',
  },

  {
    nutrientId: 'vitamin_b12', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 2.4, unit: 'µg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Vitamins (Adults >=19 y)',
    assumptions: 'Người từ 51 tuổi trở lên được khuyến nghị ưu tiên nguồn B12 tăng cường hoặc dễ hấp thu do giảm hấp thu B12 gắn protein.',
  },

  // ===== MINERALS / ELEMENTS =====
  {
    nutrientId: 'calcium', ageMin: 19, ageMax: 50, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 1000, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56070 (2011 Ca & Vit D, Adults 19–50 y)',
    assumptions: 'Người trưởng thành 19–50 tuổi.',
  },
  {
    nutrientId: 'calcium', ageMin: 51, ageMax: 70, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 1000, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56070 (2011 Ca & Vit D, Males 51–70 y)',
    assumptions: 'Nam giới 51–70 tuổi.',
  },
  {
    nutrientId: 'calcium', ageMin: 51, ageMax: 70, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 1200, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56070 (2011 Ca & Vit D, Females 51–70 y)',
    assumptions: 'Nữ giới 51–70 tuổi.',
  },
  {
    nutrientId: 'calcium', ageMin: 71, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 1200, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56070 (2011 Ca & Vit D, Adults >70 y)',
    assumptions: 'Người trưởng thành trên 70 tuổi.',
  },
  {
    nutrientId: 'calcium', ageMin: 19, ageMax: 50, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 2500, unit: 'mg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56070 (2011 Ca & Vit D, UL 19–50 y)',
    assumptions: 'Tổng Canxi từ thực phẩm và viên bổ sung.',
  },
  {
    nutrientId: 'calcium', ageMin: 51, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 2000, unit: 'mg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56070 (2011 Ca & Vit D, UL >=51 y)',
    assumptions: 'Tổng Canxi từ thực phẩm và viên bổ sung cho người >=51 tuổi.',
  },

  {
    nutrientId: 'iron', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 8, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Males >=19 y)',
    assumptions: 'Giả định khẩu phần hỗn hợp có độ sinh khả dụng sắt ~18% (khẩu phần thuần chay có thể cần hệ số cao hơn theo DRI).',
    isBioavailabilityDependent: true,
  },
  {
    nutrientId: 'iron', ageMin: 19, ageMax: 50, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 18, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Females 19–50 y)',
    assumptions: 'Nữ trưởng thành 19–50 tuổi (tính bù mất máu kinh nguyệt), độ sinh khả dụng ~18%.',
    isBioavailabilityDependent: true,
  },
  {
    nutrientId: 'iron', ageMin: 51, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 8, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Females >=51 y)',
    assumptions: 'Nữ từ 51 tuổi trở lên (nhóm tuổi tham chiếu sau mãn kinh theo DRI).',
    isBioavailabilityDependent: true,
  },
  {
    nutrientId: 'iron', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 45, unit: 'mg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Elements (Adults >=19 y)',
    assumptions: 'Tổng Sắt từ thực phẩm và nguồn bổ sung.',
  },

  {
    nutrientId: 'magnesium', ageMin: 19, ageMax: 30, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 400, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Males 19–30 y)',
    assumptions: 'Nam giới 19–30 tuổi.',
  },
  {
    nutrientId: 'magnesium', ageMin: 31, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 420, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Males >=31 y)',
    assumptions: 'Nam giới từ 31 tuổi trở lên.',
  },
  {
    nutrientId: 'magnesium', ageMin: 19, ageMax: 30, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 310, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Females 19–30 y)',
    assumptions: 'Nữ giới 19–30 tuổi.',
  },
  {
    nutrientId: 'magnesium', ageMin: 31, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 320, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Females >=31 y)',
    assumptions: 'Nữ giới từ 31 tuổi trở lên.',
  },
  {
    nutrientId: 'magnesium', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 350, unit: 'mg', kind: 'UL', intakeScope: 'supplements_only',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Elements (Adults >=19 y)',
    assumptions: 'UL chỉ áp dụng cho Magiê từ viên bổ sung/thuốc, KHÔNG áp dụng cho thực phẩm và nước.',
  },

  {
    nutrientId: 'zinc', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 11, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Males >=19 y)',
    assumptions: 'Sinh khả dụng kẽm phụ thuộc khẩu phần hỗn hợp so với khẩu phần giàu phytate.',
    isBioavailabilityDependent: true,
  },
  {
    nutrientId: 'zinc', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 8, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Females >=19 y)',
    assumptions: 'Sinh khả dụng kẽm phụ thuộc khẩu phần hỗn hợp so với khẩu phần giàu phytate.',
    isBioavailabilityDependent: true,
  },
  {
    nutrientId: 'zinc', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 40, unit: 'mg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Elements (Adults >=19 y)',
    assumptions: 'Tổng Kẽm từ thực phẩm và nguồn bổ sung.',
  },

  {
    nutrientId: 'potassium', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 3400, unit: 'mg', kind: 'AI', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK545442 (2019 NASEM DRI Potassium, Males >=19 y, AI)',
    assumptions: 'Mức tiêu thụ đủ (AI) cho người trưởng thành có chức năng thận bình thường; dưới AI không suy ra thiếu hụt.',
  },
  {
    nutrientId: 'potassium', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 2600, unit: 'mg', kind: 'AI', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK545442 (2019 NASEM DRI Potassium, Females >=19 y, AI)',
    assumptions: 'Mức tiêu thụ đủ (AI) cho người trưởng thành có chức năng thận bình thường; dưới AI không suy ra thiếu hụt.',
  },

  // ===== SODIUM (WHO GUIDELINE LIMIT — NEVER A TARGET) =====
  {
    nutrientId: 'sodium', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 2000, unit: 'mg', kind: 'GUIDELINE_LIMIT', intakeScope: 'total_diet',
    sourceId: SRC_WHO_NA, locator: 'WHO Fact Sheet Sodium reduction (< 2.000 mg/ngày natri)',
    assumptions: 'Giới hạn theo hướng dẫn WHO (< 2.000 mg natri/ngày, tương đương < 5 g muối). KHÔNG phải mục tiêu cần ăn cho đủ.',
  },

  {
    nutrientId: 'phosphorus', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 700, unit: 'mg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Adults >=19 y)',
    assumptions: 'Người trưởng thành khỏe mạnh.',
  },
  {
    nutrientId: 'phosphorus', ageMin: 19, ageMax: 70, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 4000, unit: 'mg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Elements (Adults 19–70 y)',
    assumptions: 'Tổng Phospho cho người 19–70 tuổi có chức năng thận bình thường.',
  },
  {
    nutrientId: 'phosphorus', ageMin: 71, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 3000, unit: 'mg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Elements (Adults >70 y)',
    assumptions: 'Tổng Phospho cho người trên 70 tuổi.',
  },

  {
    nutrientId: 'iodine', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 150, unit: 'µg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Adults >=19 y)',
    assumptions: 'Cơ sở dữ liệu SR Legacy không có giá trị Iốt; cần lưu ý muối iốt trong khẩu phần thực tế.',
  },
  {
    nutrientId: 'iodine', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 1100, unit: 'µg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Elements (Adults >=19 y)',
    assumptions: 'Tổng Iốt từ tất cả các nguồn.',
  },

  {
    nutrientId: 'selenium', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 55, unit: 'µg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Adults >=19 y)',
    assumptions: 'Người trưởng thành khỏe mạnh.',
  },
  {
    nutrientId: 'selenium', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 400, unit: 'µg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Elements (Adults >=19 y)',
    assumptions: 'Tổng Selen từ tất cả các nguồn.',
  },

  {
    nutrientId: 'copper', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 900, unit: 'µg', kind: 'RDA', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Adults >=19 y)',
    assumptions: 'Đơn vị µg (900 µg = 0,9 mg).',
  },
  {
    nutrientId: 'copper', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 10000, unit: 'µg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Elements (Adults >=19 y)',
    assumptions: 'Tổng Đồng từ thực phẩm và nguồn bổ sung (10.000 µg = 10 mg).',
  },

  {
    nutrientId: 'manganese', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 2.3, unit: 'mg', kind: 'AI', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Males >=19 y, AI)',
    assumptions: 'Mức tiêu thụ đủ (AI).',
  },
  {
    nutrientId: 'manganese', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 1.8, unit: 'mg', kind: 'AI', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: Elements (Females >=19 y, AI)',
    assumptions: 'Mức tiêu thụ đủ (AI).',
  },
  {
    nutrientId: 'manganese', ageMin: 19, ageMax: 120, referenceSex: 'all', lifeStage: 'adult_healthy',
    value: 11, unit: 'mg', kind: 'UL', intakeScope: 'total_diet',
    sourceId: SRC_DRI, locator: 'NBK56068 Table: UL Elements (Adults >=19 y)',
    assumptions: 'Tổng Mangan từ thực phẩm, nước và nguồn bổ sung.',
  },

  // ===== TOTAL WATER (EFSA 2010 — BEVERAGES + FOOD) =====
  {
    nutrientId: 'total_water', ageMin: 19, ageMax: 120, referenceSex: 'female', lifeStage: 'adult_healthy',
    value: 2000, unit: 'mL', kind: 'AI', intakeScope: 'total_water_beverages_and_food',
    sourceId: SRC_EFSA, locator: 'EFSA Journal 2010; 8(3):1459, Table 13 (Females >=14 y)',
    assumptions: 'Tổng nước từ CẢ đồ uống VÀ thực phẩm ở nhiệt độ môi trường ôn hòa, mức vận động trung bình (PAL ~1,6). Không phải chỉ tiêu riêng cho nước lọc.',
  },
  {
    nutrientId: 'total_water', ageMin: 19, ageMax: 120, referenceSex: 'male', lifeStage: 'adult_healthy',
    value: 2500, unit: 'mL', kind: 'AI', intakeScope: 'total_water_beverages_and_food',
    sourceId: SRC_EFSA, locator: 'EFSA Journal 2010; 8(3):1459, Table 13 (Males >=14 y)',
    assumptions: 'Tổng nước từ CẢ đồ uống VÀ thực phẩm ở nhiệt độ môi trường ôn hòa, mức vận động trung bình (PAL ~1,6). Không phải chỉ tiêu riêng cho nước lọc.',
  },
];
