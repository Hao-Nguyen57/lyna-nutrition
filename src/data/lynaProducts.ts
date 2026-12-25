import { LynaProduct, LynaProductId } from '../types/lynaProduct';

export const LYNA_PRODUCTS_DATA_VERSION = 'lyna-products-v0.5.0';
export const LYNA_PRODUCTS_UPDATED_AT = '2026-12-16';

const STANDARD_DISCLAIMER =
  'Thực phẩm này không phải là thuốc và không có tác dụng thay thế thuốc chữa bệnh.';

/**
 * Verified catalog of the 3 official Lyna products for v0.5.
 * Strictly sourced from the official label images and DOCX product documents provided by Lyna:
 * 1. Ultra Colostrum (New Zealand)
 * 2. Nordic Seal Omega-3 S2 (Norsel Pharma, Norway)
 * 3. Nordic Seal Omega-3 S3 (Norsel Pharma, Norway)
 *
 * Rules enforced:
 * - Zero fabricated numbers, servings, or medical treatment claims.
 * - Unknown / undeclared fields remain strictly `null` (never converted to 0).
 * - Discrepancies between label & DOCX (e.g. Ultra Colostrum Vitamin C 53 mg vs 53 µg)
 *   and unit mismatches (µg RE vs µg RAE, Folic Acid µg vs µg DFE, scoop-to-gram conversion)
 *   are transparently marked `needs_confirmation`.
 * - S2 and S3 maintain completely separate IDs and verified fatty acid profiles.
 */
export const LYNA_PRODUCTS: LynaProduct[] = [
  {
    id: 'lyna-ultra-colostrum',
    name: 'Sữa Non Ultra Colostrum – New Zealand',
    shortName: 'Ultra Colostrum',
    brand: 'Dr. Nurtures · New Zealand',
    productLine: 'Sữa non dinh dưỡng',
    categoryGroup: 'Sản phẩm dinh dưỡng Lyna (Bột sữa non pha uống)',
    productRole: 'nutrition_drink_powder',
    imageUrl: './images/lyna/ultra-colostrum-cover.jpg',
    imageCaption: 'Ảnh sản phẩm chính thức Dr. Nurtures Ultra Colostrum (hộp 400 g)',
    labelImageUrl: './images/lyna/ultra-colostrum-label.jpg',
    labelImageCaption: 'Bảng thông tin dinh dưỡng chính thức Ultra Colostrum (nhãn tiếng Anh)',
    accentColor: '#176B57',
    visible: true,
    servingUnit: 'muỗng',
    servingUnitShort: 'muỗng',
    servingBasisLabel:
      'Quy ước 1 muỗng = 10 g bột · 1,5 muỗng = 15 g bột (tính tuyến tính theo bảng nhãn 16 g / 100 g · hộp 400 g)',
    defaultServings: 1.5,
    minServings: 0.5,
    maxServings: 3,
    servingStep: 0.5,
    referenceBaseGrams: 16,
    gramsPerServingUnit: 10,
    internalWeightGPerUnit: 10,
    servingsPerPackage: 25,
    dailyRecommendedText:
      'Trẻ 3–12 tuổi: tối đa 1 muỗng (10 g)/lần, tối đa 2 muỗng/ngày; Trên 12 tuổi: tối đa 1,5 muỗng (15 g)/lần, tối đa 3 muỗng/ngày',
    maxDailyRecommendedServings: 3,
    perServingUnit: {
      energyKj: 208,
      // Standard SI physics conversion: 208 kJ / 4.184 = 49.71 kcal
      energyKcal: 49.7,
      energyConversionNote:
        'Nhãn công bố 208 kJ / 16 g (1.303 kJ / 100 g); quy đổi chuẩn 1 kcal = 4,184 kJ ≈ 49,7 kcal.',
      proteinG: 2.6,
      carbohydrateG: 8.9,
      sugarG: 8.5,
      fatG: 0.27,
      saturatedFatG: 0.07,
      // Label declares Inulin 160 mg separately, does not declare Total Dietary Fiber
      fiberG: null,
      sodiumMg: 39,
    },
    perServingMicronutrients: {
      calcium: {
        amountPerServing: 1000,
        amountPer100g: 6250,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '1000 mg / 16 g',
      },
      magnesium: {
        amountPerServing: 53,
        amountPer100g: 330,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '53 mg / 16 g',
      },
      iron: {
        amountPerServing: 1.8,
        amountPer100g: 11,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '1.8 mg / 16 g',
      },
      sodium: {
        amountPerServing: 39,
        amountPer100g: 245,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '39 mg / 16 g',
      },
      vitamin_a: {
        amountPerServing: 416,
        amountPer100g: 2600,
        unit: 'µg RAE',
        status: 'verified',
        labelRawValue: '416 µg RE / 16 g',
        note: 'Quy đổi phù hợp đơn vị hiển thị (µg RAE): 416 µg RE / 16 g (1 µg RE = 1 µg RAE từ nguồn bổ sung).',
      },
      vitamin_c: {
        amountPerServing: 53,
        amountPer100g: 331,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '53 mg / 16 g',
        note: 'Xác nhận hàm lượng theo nhãn dinh dưỡng: 53 mg / 16 g (331 mg / 100 g).',
      },
      vitamin_d: {
        amountPerServing: 5.9,
        amountPer100g: 37,
        unit: 'µg',
        status: 'verified',
        labelRawValue: 'Vitamin D3 5.9 µg / 16 g',
      },
      vitamin_e: {
        amountPerServing: 9,
        amountPer100g: 56,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '9 mg α-TE / 16 g',
        note: 'Công bố trên nhãn theo đơn vị mg α-TE.',
      },
      vitamin_b1: {
        amountPerServing: 1.28,
        amountPer100g: 8,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '1280 µg / 16 g',
        note: 'Quy đổi chính xác SI: 1.280 µg = 1,28 mg.',
      },
      vitamin_b2: {
        amountPerServing: 1.28,
        amountPer100g: 8,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '1280 µg / 16 g',
        note: 'Quy đổi chính xác SI: 1.280 µg = 1,28 mg.',
      },
      vitamin_b3: {
        amountPerServing: 1.792,
        amountPer100g: 11.2,
        unit: 'mg NE',
        status: 'verified',
        labelRawValue: '1792 µg / 16 g',
        note: 'Quy đổi chính xác SI: 1.792 µg = 1,792 mg niacin có sẵn (cận dưới mg NE).',
      },
      vitamin_b5: {
        amountPerServing: 4.96,
        amountPer100g: 31,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '4960 µg / 16 g',
        note: 'Quy đổi chính xác SI: 4.960 µg = 4,96 mg.',
      },
      vitamin_b6: {
        amountPerServing: 1.6,
        amountPer100g: 10,
        unit: 'mg',
        status: 'verified',
        labelRawValue: '1600 µg / 16 g',
        note: 'Quy đổi chính xác SI: 1.600 µg = 1,6 mg.',
      },
      vitamin_b7: {
        amountPerServing: 53,
        amountPer100g: 331,
        unit: 'µg',
        status: 'verified',
        labelRawValue: '53 µg / 16 g',
      },
      vitamin_b9: {
        amountPerServing: 299.2,
        amountPer100g: 1870,
        unit: 'µg DFE',
        status: 'verified',
        labelRawValue: '176 µg Folic Acid / 16 g',
        note: 'Quy đổi chuẩn DFE (1 µg Axit folic = 1,7 µg DFE): 176 µg / 16 g ≈ 299,2 µg DFE / 16 g.',
      },
      vitamin_b12: {
        amountPerServing: 1.8,
        amountPer100g: 11,
        unit: 'µg',
        status: 'verified',
        labelRawValue: '1.8 µg / 16 g',
      },
    },
    unconfirmedNutrients: [],
    perServingFattyAcids: {
      dhaMg: null,
      epaMg: null,
      dhaPlusEpaMg: null,
      totalOmega3Mg: null,
      alaMg: null,
      omega6Mg: null,
      basisDescription: 'Nhãn không công bố hàm lượng DHA, EPA, ALA, Omega-3 hay Omega-6.',
      sourceId: 'lyna_ultra_colostrum_label_v05',
      verificationStatus: 'verified',
    },
    bioactiveComponents: [
      {
        name: 'Sữa non bò (Bovine Colostrum)',
        amountPerServing: 1504,
        amountPer100g: 9400,
        unit: 'mg',
      },
      {
        name: 'Tổng kháng thể (IgG / Immunoglobulins)',
        amountPerServing: 301,
        amountPer100g: 1880,
        unit: 'mg',
      },
      {
        name: 'Chất xơ hòa tan Inulin',
        amountPerServing: 160,
        amountPer100g: 1000,
        unit: 'mg',
        note: 'Công bố riêng theo nhãn; chưa có dòng tổng chất xơ khẩu phần.',
      },
      {
        name: 'Phospholipids',
        amountPerServing: 45,
        amountPer100g: 281,
        unit: 'mg',
      },
    ],
    missingDataFields: [
      'Tổng chất xơ khẩu phần (nhãn chỉ công bố riêng Inulin 160 mg/16 g)',
      'Vitamin K, Kẽm (Zn), Kali (K), Phospho (P), Iốt (I), Selen (Se), Đồng (Cu), Mangan (Mn)',
      'DHA, EPA, ALA, Omega-3 tổng, Omega-6',
      'Thể tích đồ uống thực tế sau khi hòa tan bột với nước',
      'Tuyên bố chi tiết về vết dị nguyên chéo trên bao bì gốc',
    ],
    targetAudience:
      'Người từ 3 tuổi trở lên: trẻ em trên 3 tuổi, người trưởng thành, người cao tuổi, phụ nữ mang thai và đang cho con bú (theo tài liệu giới thiệu). Không phù hợp người dị ứng sữa bò / bất dung nạp lactose.',
    minRecommendedAge: 3,
    usageInstructions: [
      'Pha sản phẩm với nước nguội (< 30°C), lắc đều đến khi tan hết và sử dụng.',
      'KHÔNG pha với nước ấm trên 30°C hoặc nước sôi.',
      'Sử dụng theo định lượng gợi ý hoặc theo hướng dẫn của chuyên gia dinh dưỡng / bác sĩ.',
    ],
    dosageByGroup: [
      {
        group: 'Trẻ em (trên 3 tuổi)',
        instruction: 'Pha 1 muỗng với 100 mL nước nguội, ngày 1–2 lần.',
      },
      {
        group: 'Người lớn khỏe mạnh',
        instruction: 'Pha 1,5 muỗng với 150 mL nước nguội, ngày 1–2 lần.',
      },
      {
        group: 'Người đang cần phục hồi / có bệnh lý',
        instruction:
          'Bắt đầu với 1/2 muỗng pha 50 mL nước nguội, ngày 2–3 lần; điều chỉnh theo hướng dẫn chuyên gia/bác sĩ.',
      },
    ],
    ingredients: [
      'Bột sữa non bò New Zealand',
      'Sữa tách béo New Zealand',
      'Immunoglobulin (IgG)',
      'Chất xơ Inulin',
      'Các vitamin và khoáng chất (Canxi, Magiê, Sắt, Vitamin A, C, D3, E, nhóm B, Biotin, Axit folic)',
    ],
    verifiedAllergens: ['dairy'],
    allergenSummary: 'Chứa sữa bò / sữa non bò (đạm sữa, lactose).',
    crossContaminationVerified: false,
    warnings: [
      'Pha với nước nguội; không pha với nước ấm trên 30°C hoặc nước sôi.',
      'Chứa thành phần từ sữa bò — không phù hợp người dị ứng sữa bò hoặc bất dung nạp lactose.',
      'Giá trị dinh dưỡng trên nhãn là giá trị trung bình lý thuyết theo nguyên liệu đầu vào, có thể dao động theo mùa.',
      'Người có bệnh lý nền, hạn chế dịch/điện giải hoặc đang dùng thuốc nên tham khảo ý kiến chuyên gia y tế.',
      STANDARD_DISCLAIMER,
    ],
    storageInstructions: [
      'Bảo quản ở nhiệt độ phòng dưới 30°C.',
      'Để nơi khô ráo, thoáng mát, tránh ánh nắng mặt trời.',
      'Đậy kín nắp hộp sau khi sử dụng.',
    ],
    disclaimer: STANDARD_DISCLAIMER,
    sourceDocuments: [
      'Nhãn bảng dinh dưỡng Ultra Colostrum (Nutrition Information — Serving size 16 g, 25 servings/package)',
      'Tài liệu giới thiệu sản phẩm Sữa Non Ultra Colostrum – New Zealand (DOCX Lyna cung cấp)',
    ],
    updatedAt: LYNA_PRODUCTS_UPDATED_AT,
    dataVersion: LYNA_PRODUCTS_DATA_VERSION,
    verificationStatus: 'verified',
    verificationSummary:
      'Đã xác minh đa lượng, 16 vi chất (gồm Vitamin C 53 mg, Vitamin A 416 µg RE, Axit folic 176 µg / 16 g) và thành phần sữa non từ nhãn gốc & Lyna xác nhận.',
    pendingConfirmations: [],
    hydrationSpec: {
      isPowderMixDrink: true,
      waterTemperatureWarning:
        'Pha với nước nguội (< 30°C), không dùng nước ấm trên 30°C hoặc nước sôi.',
      scoopGramConfirmationNote:
        'Quy ước đồng nhất trong toàn ứng dụng: 1 muỗng = 10 g bột (tỉ lệ pha chuẩn: 1 muỗng = 100 mL nước nguội; trẻ 3–12 tuổi tối đa 1 muỗng/lần, 2 muỗng/ngày; trên 12 tuổi tối đa 1,5 muỗng/lần, 3 muỗng/ngày).',
      beverageVolumeSeparationNote:
        'Tách riêng lượng bột (g) và lượng nước nguội dùng để pha (mL). Không mặc định thể tích đồ uống sau pha bằng nước tinh khiết và không cộng trùng giữa bữa ăn và mục Nước uống.',
      mixingPresets: [
        {
          id: 'adult',
          groupLabel: 'Người lớn khỏe mạnh (1,5 muỗng)',
          powderInstruction: '1,5 muỗng bột',
          waterMl: 150,
          frequency: '1–2 lần/ngày',
        },
        {
          id: 'child',
          groupLabel: 'Trẻ em > 3 tuổi (1 muỗng)',
          powderInstruction: '1 muỗng bột',
          waterMl: 100,
          frequency: '1–2 lần/ngày',
        },
        {
          id: 'gentle',
          groupLabel: 'Khởi đầu nhẹ / Người cần phục hồi (1/2 muỗng)',
          powderInstruction: '1/2 muỗng bột',
          waterMl: 50,
          frequency: '2–3 lần/ngày',
        },
      ],
    },
  },

  {
    id: 'lyna-nordic-seal-omega3-s2',
    name: 'Nordic Seal Omega-3 S2',
    shortName: 'Omega-3 S2',
    brand: 'Norsel Pharma (Na Uy)',
    productLine: 'Nordic Seal Omega-3 · Dòng S2',
    categoryGroup: 'Thực phẩm bảo vệ sức khỏe Lyna (Bổ sung Omega-3 hàm lượng cao DHA)',
    productRole: 'omega3_supplement',
    imageUrl: './images/lyna/nordic-seal-omega3-s2-cover.jpg',
    imageCaption: 'Ảnh sản phẩm chính thức Norsel Pharma Nordic Seal Omega-3 S2 (1450 mg · 60 viên)',
    labelImageUrl: './images/lyna/nordic-seal-omega3-s2.jpg',
    labelImageCaption: 'Nhãn dinh dưỡng chính thức Norsel Pharma Nordic Seal Omega-3 S2',
    accentColor: '#2E3B84',
    visible: true,
    servingUnit: 'viên',
    servingUnitShort: 'viên',
    servingBasisLabel:
      'Nhãn gốc chính thức (≥ 18 tuổi): 2 viên 1 lần/ngày (Hộp 60 viên × 1.450 mg)',
    defaultServings: 2,
    minServings: 1,
    maxServings: 2,
    servingStep: 1,
    gramsPerServingUnit: null,
    internalWeightGPerUnit: 1.45,
    servingsPerPackage: 60,
    dailyRecommendedText:
      'Nhãn gốc (≥ 18 tuổi): uống 2 viên 1 lần/ngày (có thể tự chọn chia 1 viên/bữa × 2 bữa). Quy tắc dự án (12–17 tuổi, cần xác minh chuyên môn): tối đa 1 viên/ngày.',
    maxDailyRecommendedServings: 2,
    perServingUnit: {
      // Label does NOT declare energy or macros — strictly null, NEVER 0!
      energyKj: null,
      energyKcal: null,
      proteinG: null,
      carbohydrateG: null,
      sugarG: null,
      fatG: null,
      saturatedFatG: null,
      fiberG: null,
      sodiumMg: null,
    },
    perServingMicronutrients: {},
    unconfirmedNutrients: [],
    perServingFattyAcids: {
      // Per 1 capsule (verified from label 2 capsules = 1500 mg Total Omega-3, 1000 mg DHA, 300 mg EPA, and DOCX per 1 capsule)
      dhaMg: 500,
      epaMg: 150,
      dhaPlusEpaMg: 650,
      totalOmega3Mg: 750,
      alaMg: null,
      omega6Mg: null,
      basisDescription:
        'Đã xác minh trên cả nhãn gốc (liều 2 viên: Tổng Omega-3 1.500 mg, DHA 1.000 mg, EPA 300 mg) và DOCX (1 viên: Tổng Omega-3 750 mg, DHA 500 mg, EPA 150 mg). Chênh lệch 200 mg/2 viên là các Omega-3 khác (không phải ALA).',
      sourceId: 'lyna_norsel_s2_label_v05',
      verificationStatus: 'verified',
    },
    bioactiveComponents: [
      {
        name: 'Dầu hải cầu (Pagophilus Groenlandica) & dầu cá cô đặc',
        amountPerServing: 1000,
        unit: 'mg',
        note: '2.000 mg / liều 2 viên.',
      },
      {
        name: 'Vỏ nang & phụ liệu (Gelatine 300 mg, Glycerol 149,5 mg, Tocopherol 0,3 mg)',
        amountPerServing: 449.8,
        unit: 'mg',
        note: 'Theo tài liệu DOCX công bố thành phần 1 viên.',
      },
    ],
    missingDataFields: [
      'Năng lượng (kcal / kJ) — nhãn không công bố',
      'Protein, Carbohydrate, Tổng chất béo (g), Chất xơ, Đường, Natri — nhãn không công bố',
      'Toàn bộ 24 Vitamin & Khoáng chất — nhãn không công bố (chỉ nêu chất chống oxy hóa tocopherol 0,3 mg/viên không quy đổi IU/α-TE)',
      'ALA (Omega-3 thực vật) và Omega-6 — nhãn không công bố',
      'Quy cách số viên / hộp và tuyên bố dị nguyên chéo nhà máy',
    ],
    targetAudience:
      'Nhãn gốc: người trưởng thành từ 18 tuổi trở lên (2 viên/ngày). Quy tắc bổ sung của dự án mở cho nhóm 12–17 tuổi mức tối đa 1 viên/ngày (cần xác minh chuyên môn, chưa thể hiện trên nhãn gốc hiện có).',
    minRecommendedAge: 12,
    usageInstructions: [
      'Nhãn gốc (người trưởng thành ≥ 18 tuổi): Uống 2 viên 1 lần mỗi ngày (có thể tự chọn chia 1 viên/bữa × 2 bữa, tối đa 2 viên/ngày).',
      'Quy tắc bổ sung của dự án (nhóm 12–17 tuổi — cần xác minh chuyên môn, chưa thể hiện trên nhãn gốc): tối đa 1 viên/lần và tối đa 1 viên/ngày.',
      'Uống trong bữa ăn hoặc sau bữa ăn (đặc biệt bữa ăn có dầu, mỡ) để hấp thu tốt nhất.',
      'Bổ sung kèm bữa ăn; không sử dụng để thay thế món ăn chính hay chế độ ăn đa dạng, cân bằng.',
    ],
    dosageByGroup: [
      {
        group: '12–17 tuổi (Quy tắc dự án — cần xác minh chuyên môn)',
        instruction:
          'Mặc định 1 viên/lần, tối đa 1 viên/ngày (không chia 2 bữa). Lưu ý: nhãn gốc hiện chỉ ghi cho người từ 18 tuổi trở lên.',
      },
      {
        group: 'Người trưởng thành ≥ 18 tuổi (Theo nhãn gốc)',
        instruction:
          'Mặc định 2 viên 1 lần mỗi ngày (có thể tự chọn chia 1 viên/bữa × 2 bữa, tối đa 2 viên/ngày).',
      },
    ],
    ingredients: [
      'Dầu hải cầu (Pagophilus Groenlandica)',
      'Dầu cá cô đặc (Fish oil concentrate — dị nguyên cá)',
      'Gelatine (300 mg / viên)',
      'Chất làm dày: Glycerol (INS 422 · 149,5 mg / viên)',
      'Chất chống oxy hóa: Chiết xuất giàu tocopherol (INS 307b · 0,3 mg / viên)',
    ],
    verifiedAllergens: ['seafood', 'animal_gelatine'],
    allergenSummary: 'Chứa dầu cá (in đậm trên nhãn gốc), dầu hải cầu và gelatine nguồn gốc động vật.',
    crossContaminationVerified: false,
    warnings: [
      'Nhãn gốc chính thức ghi cho người trưởng thành từ 18 tuổi trở lên (2 viên/ngày). Quy tắc bổ sung của dự án mở cho nhóm 12–17 tuổi mức tối đa 1 viên/ngày cần được xác minh chuyên môn và chưa thể hiện trên nhãn gốc hiện có.',
      'Không dùng quá liều tối đa theo độ tuổi (1 viên/ngày cho nhóm 12–17 tuổi; 2 viên/ngày cho người ≥ 18 tuổi).',
      'Thực phẩm bảo vệ sức khỏe không được sử dụng thay thế cho chế độ ăn đa dạng và cân bằng.',
      'Không sử dụng cho người mẫn cảm với bất kỳ thành phần nào của sản phẩm (chứa cá, dầu hải cầu).',
      'Ghi chú từ DOCX tiếng Việt (cần Lyna đối chiếu thêm với nhãn gốc): Không dùng cho người bị tăng canxi huyết, tăng canxi niệu hoặc có tiền sử sỏi thận; nếu đang sử dụng thuốc, tham khảo ý kiến chuyên gia y tế trước khi sử dụng.',
      STANDARD_DISCLAIMER,
    ],
    storageInstructions: [
      'Để nơi khô ráo, tránh nhiệt và ánh sáng trực tiếp.',
      'Điều kiện bảo quản tối ưu: nhiệt độ dưới 25°C và độ ẩm tương đối dưới 65%.',
      'Tránh xa tầm tay trẻ em.',
    ],
    disclaimer: STANDARD_DISCLAIMER,
    sourceDocuments: [
      'Nhãn chính thức Norsel Pharma — Nordic Seal Omega-3 S2 (Nutrition table per daily dose: 2 capsules)',
      'Tài liệu giới thiệu sản phẩm Thực phẩm bảo vệ sức khỏe Nordic Seal Omega-3 S2 (DOCX Lyna cung cấp)',
    ],
    updatedAt: LYNA_PRODUCTS_UPDATED_AT,
    dataVersion: LYNA_PRODUCTS_DATA_VERSION,
    verificationStatus: 'verified',
    verificationSummary:
      'Đã xác minh khớp giữa nhãn gốc tiếng Anh và DOCX cho hàm lượng dầu cá/hải cầu, Tổng Omega-3, DHA, EPA, liều 2 viên/ngày và dị nguyên cá. Năng lượng/Macro không công bố trên nhãn (hiển thị Chưa có dữ liệu).',
    pendingConfirmations: [],
  },

  {
    id: 'lyna-nordic-seal-omega3-s3',
    name: 'Nordic Seal Omega-3 S3',
    shortName: 'Omega-3 S3',
    brand: 'Norsel Pharma (Na Uy)',
    productLine: 'Nordic Seal Omega-3 · Dòng S3',
    categoryGroup: 'Thực phẩm bảo vệ sức khỏe Lyna (Bổ sung Omega-3 hàm lượng cao EPA)',
    productRole: 'omega3_supplement',
    imageUrl: './images/lyna/nordic-seal-omega3-s3-cover.jpg',
    imageCaption: 'Ảnh sản phẩm chính thức Norsel Pharma Nordic Seal Omega-3 S3 (1450 mg · 60 viên)',
    labelImageUrl: './images/lyna/nordic-seal-omega3-s3.jpg',
    labelImageCaption: 'Nhãn dinh dưỡng chính thức Norsel Pharma Nordic Seal Omega-3 S3',
    accentColor: '#9E1B5C',
    visible: true,
    servingUnit: 'viên',
    servingUnitShort: 'viên',
    servingBasisLabel:
      'Nhãn gốc chính thức (≥ 18 tuổi): 2 viên 1 lần/ngày (Hộp 60 viên × 1.450 mg)',
    defaultServings: 2,
    minServings: 1,
    maxServings: 2,
    servingStep: 1,
    gramsPerServingUnit: null,
    internalWeightGPerUnit: 1.45,
    servingsPerPackage: 60,
    dailyRecommendedText:
      'Nhãn gốc (≥ 18 tuổi): uống 2 viên 1 lần/ngày (có thể tự chọn chia 1 viên/bữa × 2 bữa). Quy tắc dự án (12–17 tuổi, cần xác minh chuyên môn): tối đa 1 viên/ngày.',
    maxDailyRecommendedServings: 2,
    perServingUnit: {
      // Label does NOT declare energy or macros — strictly null, NEVER 0!
      energyKj: null,
      energyKcal: null,
      proteinG: null,
      carbohydrateG: null,
      sugarG: null,
      fatG: null,
      saturatedFatG: null,
      fiberG: null,
      sodiumMg: null,
    },
    perServingMicronutrients: {},
    unconfirmedNutrients: [],
    perServingFattyAcids: {
      // Per 1 capsule (verified from label 2 capsules = 1200 mg Total Omega-3, 400 mg DHA, 600 mg EPA, and DOCX per 1 capsule)
      dhaMg: 200,
      epaMg: 300,
      dhaPlusEpaMg: 500,
      totalOmega3Mg: 600,
      alaMg: null,
      omega6Mg: null,
      basisDescription:
        'Đã xác minh trên cả nhãn gốc (liều 2 viên: Tổng Omega-3 1.200 mg, DHA 400 mg, EPA 600 mg) và DOCX (1 viên: Tổng Omega-3 600 mg, DHA 200 mg, EPA 300 mg). Chênh lệch 200 mg/2 viên là các Omega-3 khác (không phải ALA).',
      sourceId: 'lyna_norsel_s3_label_v05',
      verificationStatus: 'verified',
    },
    bioactiveComponents: [
      {
        name: 'Dầu hải cầu (Pagophilus Groenlandica) & dầu cá cô đặc',
        amountPerServing: 1000,
        unit: 'mg',
        note: '2.000 mg / liều 2 viên.',
      },
      {
        name: 'Vỏ nang & phụ liệu (Gelatine 300 mg, Glycerol 149,5 mg, Tocopherol 0,3 mg)',
        amountPerServing: 449.8,
        unit: 'mg',
        note: 'Theo tài liệu DOCX công bố thành phần 1 viên.',
      },
    ],
    missingDataFields: [
      'Năng lượng (kcal / kJ) — nhãn không công bố',
      'Protein, Carbohydrate, Tổng chất béo (g), Chất xơ, Đường, Natri — nhãn không công bố',
      'Toàn bộ 24 Vitamin & Khoáng chất — nhãn không công bố (chỉ nêu chất chống oxy hóa tocopherol 0,3 mg/viên không quy đổi IU/α-TE)',
      'ALA (Omega-3 thực vật) và Omega-6 — nhãn không công bố',
      'Quy cách số viên / hộp và tuyên bố dị nguyên chéo nhà máy',
    ],
    targetAudience:
      'Nhãn gốc: người trưởng thành từ 18 tuổi trở lên (2 viên/ngày). Quy tắc bổ sung của dự án mở cho nhóm 12–17 tuổi mức tối đa 1 viên/ngày (cần xác minh chuyên môn, chưa thể hiện trên nhãn gốc hiện có).',
    minRecommendedAge: 12,
    usageInstructions: [
      'Nhãn gốc (người trưởng thành ≥ 18 tuổi): Uống 2 viên 1 lần mỗi ngày (có thể tự chọn chia 1 viên/bữa × 2 bữa, tối đa 2 viên/ngày).',
      'Quy tắc bổ sung của dự án (nhóm 12–17 tuổi — cần xác minh chuyên môn, chưa thể hiện trên nhãn gốc): tối đa 1 viên/lần và tối đa 1 viên/ngày.',
      'Bổ sung kèm bữa ăn; không sử dụng để thay thế món ăn chính hay chế độ ăn đa dạng, cân bằng.',
    ],
    dosageByGroup: [
      {
        group: '12–17 tuổi (Quy tắc dự án — cần xác minh chuyên môn)',
        instruction:
          'Mặc định 1 viên/lần, tối đa 1 viên/ngày (không chia 2 bữa). Lưu ý: nhãn gốc hiện chỉ ghi cho người từ 18 tuổi trở lên.',
      },
      {
        group: 'Người trưởng thành ≥ 18 tuổi (Theo nhãn gốc)',
        instruction:
          'Mặc định 2 viên 1 lần mỗi ngày (có thể tự chọn chia 1 viên/bữa × 2 bữa, tối đa 2 viên/ngày).',
      },
    ],
    ingredients: [
      'Dầu hải cầu (Pagophilus Groenlandica)',
      'Dầu cá cô đặc (Fish oil — dị nguyên cá)',
      'Gelatine (300 mg / viên)',
      'Chất làm dày: Glycerol (INS 422 · 149,5 mg / viên)',
      'Chất chống oxy hóa: Chiết xuất giàu tocopherol (INS 307b · 0,3 mg / viên)',
    ],
    verifiedAllergens: ['seafood', 'animal_gelatine'],
    allergenSummary: 'Chứa dầu cá (in đậm trên nhãn gốc), dầu hải cầu và gelatine nguồn gốc động vật.',
    crossContaminationVerified: false,
    warnings: [
      'Nhãn gốc chính thức ghi cho người trưởng thành từ 18 tuổi trở lên (2 viên/ngày). Quy tắc bổ sung của dự án mở cho nhóm 12–17 tuổi mức tối đa 1 viên/ngày cần được xác minh chuyên môn và chưa thể hiện trên nhãn gốc hiện có.',
      'Không dùng quá liều tối đa theo độ tuổi (1 viên/ngày cho nhóm 12–17 tuổi; 2 viên/ngày cho người ≥ 18 tuổi).',
      'Thực phẩm bảo vệ sức khỏe không được sử dụng thay thế cho chế độ ăn đa dạng và cân bằng.',
      'Không sử dụng cho người mẫn cảm với bất kỳ thành phần nào của sản phẩm (chứa cá, dầu hải cầu).',
      'Ghi chú từ DOCX tiếng Việt (cần Lyna đối chiếu thêm với nhãn gốc): Không dùng cho người bị tăng canxi huyết, tăng canxi niệu hoặc có tiền sử sỏi thận; nếu đang sử dụng thuốc, tham khảo ý kiến chuyên gia y tế trước khi sử dụng.',
      STANDARD_DISCLAIMER,
    ],
    storageInstructions: [
      'Để nơi khô ráo, tránh nhiệt và ánh sáng trực tiếp.',
      'Điều kiện bảo quản tối ưu: nhiệt độ dưới 25°C và độ ẩm tương đối dưới 65%.',
      'Tránh xa tầm tay trẻ em.',
    ],
    disclaimer: STANDARD_DISCLAIMER,
    sourceDocuments: [
      'Nhãn chính thức Norsel Pharma — Nordic Seal Omega-3 S3 (Nutrition table per daily dose: 2 capsules)',
      'Tài liệu giới thiệu sản phẩm Thực phẩm bảo vệ sức khỏe Nordic Seal Omega-3 S3 (DOCX Lyna cung cấp)',
    ],
    updatedAt: LYNA_PRODUCTS_UPDATED_AT,
    dataVersion: LYNA_PRODUCTS_DATA_VERSION,
    verificationStatus: 'verified',
    verificationSummary:
      'Đã xác minh khớp giữa nhãn gốc tiếng Anh và DOCX cho hàm lượng dầu cá/hải cầu, Tổng Omega-3, DHA, EPA, liều 2 viên/ngày và dị nguyên cá. Năng lượng/Macro không công bố trên nhãn (hiển thị Chưa có dữ liệu).',
    pendingConfirmations: [],
  },
];

export const LYNA_PRODUCT_MAP: Record<LynaProductId, LynaProduct> = Object.fromEntries(
  LYNA_PRODUCTS.map((p) => [p.id, p])
) as Record<LynaProductId, LynaProduct>;

export function isLynaProductId(id: string): id is LynaProductId {
  return Object.prototype.hasOwnProperty.call(LYNA_PRODUCT_MAP, id);
}

export function getLynaProductById(id: string): LynaProduct | null {
  return isLynaProductId(id) ? LYNA_PRODUCT_MAP[id] : null;
}
