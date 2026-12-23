import {
  MICRONUTRIENT_DEFINITION_MAP,
  MICRONUTRIENT_DEFINITIONS,
} from '../../data/micronutrientDefinitions';
import { DATA_SOURCE_MAP_V3 } from '../../data/sourcesV3';
import { resolveVdd2025Omega6FromTable, VDD_OMEGA6_SOURCE } from '../../data/vdd2025Reference';
import { DailyDiary, MealTypeId } from '../../types/diary';
import { Food } from '../../types/food';
import {
  DailyMicronutrientItemSummary,
  DailyMicronutrientReferenceSnapshot,
  DailyMicronutrientSummary,
  IntakeScope,
  MicronutrientDayStatus,
  MicronutrientId,
  MicronutrientTargetSnapshotEntry,
  NutrientReference,
  NutrientReferenceKind,
} from '../../types/micronutrients';
import { ActivityLevelId, BiologicalSex, MacroRatioOverride, UserProfile } from '../../types/user';
import { EssentialFattyAcidFoodSource } from '../diary/dietaryFilter';
import { MEAL_TYPE_LABELS } from '../diary/diaryEngine';
import { calculateMacroTargets, MACRO_SAFE_BOUNDS } from '../nutrition/macro';
import { resolveLoggedItemMicronutrientEntry } from '../micronutrients/micronutrientEngine';
import { resolveNutrientReferenceForProfile } from '../micronutrients/referenceResolver';

export type Vdd2025AgeBracketId =
  | '3_5'
  | '6_7'
  | '8_9'
  | '10_11'
  | '12_14'
  | '15_17'
  | '18_29'
  | '30_49'
  | '50_64'
  | '65_74'
  | '75_plus';

export type Vdd2025IronBioavailability = '10' | '15';
export type Vdd2025ZincAbsorption = 'low' | 'medium' | 'high';
export type Vdd2025PalLevel = 'light' | 'moderate' | 'heavy';

export interface Vdd2025ResolutionOptions {
  ironBioavailability?: Vdd2025IronBioavailability;
  zincAbsorption?: Vdd2025ZincAbsorption;
  /** Optional override for nutrients lacking a VDD 2025 target, triggering explicit NASEM/WHO fallback */
  missingVddTargetIds?: MicronutrientId[];
}

export interface Vdd2025ProfileClassification {
  ageBracketId: Vdd2025AgeBracketId;
  ageBracketLabel: string;
  sex: BiologicalSex;
  sexLabel: string;
  palLevel: Vdd2025PalLevel;
  palLabel: string;
  physiologicalGroup: 'general' | 'pregnant' | 'breastfeeding';
  physiologicalLabel: string;
  pregnancyTrimester: 1 | 2 | 3 | null;
  summaryLabel: string;
  requiresClinicalCaution: boolean;
  cautionMessage: string | null;
}

export interface Vdd2025MacroConflictNotice {
  hasConflict: boolean;
  proteinMinGramsByWeight: number;
  proteinGramsAtAmdrMax: number;
  requiredProteinPctForWeightMin: number;
  vddAmdrMaxPct: number;
  message: string;
}

export interface Vdd2025MacroProposal {
  vddReferenceEnergyKcal: number;
  energyBasisKcal: number;
  totalMacroKcal: number;
  roundingDiffKcal: number;
  maternalEnergyDeltaKcal: number;
  amdrConflict: Vdd2025MacroConflictNotice | null;
  protein: {
    amdrMinPct: number;
    amdrMaxPct: number;
    suggestedPct: number;
    suggestedGrams: number;
    baseGPerKg: number;
    maternalExtraG: number;
    minRecommendedGrams: number;
    maxSafeContinuousGrams: number;
    note: string;
  };
  lipid: {
    amdrMinPct: number;
    amdrMaxPct: number;
    suggestedPct: number;
    suggestedGrams: number;
    maternalExtraG: number;
    omega3G: number;
    omega6G: number;
    omega6Display: string;
    epaDhaMg: number | null;
    epaDhaDisplay: string;
    saturatedFatPct: string;
    unsaturatedFatPct: string;
    transFatPct: string;
    cholesterolMaxMg: number;
    note: string;
  };
  glucid: {
    amdrMinPct: number;
    amdrMaxPct: number;
    suggestedPct: number;
    suggestedGrams: number;
    note: string;
  };
  fiber: {
    minGrams: number;
    note: string;
  };
  freeSugars: {
    max10PctGrams: number;
    ideal5PctGrams: number;
  };
  water: {
    mlPerKg: number;
    recommendedMl: number;
    formulaNote: string;
  };
  applicableMacroOverride: MacroRatioOverride;
}

export interface Vdd2025MicronutrientTarget {
  id: MicronutrientId | 'choline' | 'chromium' | 'fluoride' | 'molybdenum' | 'chloride';
  trackedInDiary: boolean;
  labelVi: string;
  group: 'vitamin' | 'mineral';
  unit: string;
  kind: NutrientReferenceKind;
  targetValue: number;
  dgValue?: number | null;
  dgLabel?: string | null;
  ulValue: number | null;
  ulScope: IntakeScope;
  ulApplicableToTotalDiet: boolean;
  codexNrv: string;
  tableRef: string;
  note: string;
  sourceId?: string;
  sourceLabel?: string;
  sourceVersion?: string;
  sourceScope?: string;
  isFallbackSource?: boolean;
  ulSourceId?: string | null;
  ulSourceLabel?: string | null;
  ulSourceVersion?: string | null;
  ulSourceScope?: string | null;
  isUlFallbackSource?: boolean;
}

export type Vdd2025EssentialFattyAcidId = 'dha_epa' | 'omega_3' | 'omega_6';

export interface Vdd2025EssentialFattyAcidTarget {
  id: Vdd2025EssentialFattyAcidId;
  labelVi: string;
  shortLabel: string;
  group: 'fatty_acid';
  unit: string;
  kind: 'AI' | 'RNI' | 'DG';
  targetValue: number;
  targetMin?: number | null;
  targetMax?: number | null;
  /** Mốc theo nguồn tham chiếu, gồm đơn vị và khoảng giá trị khi áp dụng. */
  targetDisplay: string;
  tableRef: string;
  sourceLabel: string;
  sourceVersion: string;
  sourceScope: string;
  isFallbackSource: boolean;
  roleSummary: string;
  foodSources: EssentialFattyAcidFoodSource[];
  note: string;
}

export interface Vdd2025ProfileRecommendations {
  classification: Vdd2025ProfileClassification;
  options: {
    ironBioavailability: Vdd2025IronBioavailability;
    zincAbsorption: Vdd2025ZincAbsorption;
    missingVddTargetIds?: MicronutrientId[];
  };
  macros: Vdd2025MacroProposal;
  /** 24 vi chất theo dõi trực tiếp với Nhật ký bữa ăn */
  trackedMicronutrients: Record<MicronutrientId, Vdd2025MicronutrientTarget>;
  /** 5 vi chất bổ sung có trong VDD 2025 (Choline, Crom, Fluo, Molypden, Clo) */
  additionalMicronutrients: Vdd2025MicronutrientTarget[];
  /** 3 chỉ số axit béo thiết yếu khuyến nghị (DHA+EPA, Omega-3, Omega-6) theo Mục 3.5.3, Bảng 9–10 VDD 2025 */
  essentialFattyAcids: Vdd2025EssentialFattyAcidTarget[];
}

export interface Vdd2025MealContribution {
  mealType: MealTypeId;
  mealLabel: string;
  amount: number;
  sharePct: number;
  coveredItemCount: number;
  totalItemCount: number;
  missingItemCount: number;
  hasEstimatedData: boolean;
  hasRetrospectiveData: boolean;
  hasOriginalData: boolean;
}

export interface Vdd2025NutrientIntakeComparison {
  nutrientId: MicronutrientId;
  baseSummary: DailyMicronutrientItemSummary;
  vddTarget: Vdd2025MicronutrientTarget;
  totalKnown: number | null;
  coveredItemCount: number;
  totalItemCount: number;
  percentOfVdd: number | null;
  /** Exact unrounded percentage (totalKnown / targetValue * 100) for threshold & color checks */
  exactPercentOfVdd?: number | null;
  /** Positive = vượt mốc; Negative = còn thiếu so với mốc */
  deltaToTarget: number | null;
  status: MicronutrientDayStatus;
  statusLabel: string;
  statusDetail: string;
  mealContributions: Vdd2025MealContribution[];
}

export interface Vdd2025DailyComparisonReport {
  date: string;
  isComplete: boolean;
  eligibleForReferences: boolean;
  ineligibleReason: string | null;
  classification: Vdd2025ProfileClassification;
  options: {
    ironBioavailability: Vdd2025IronBioavailability;
    zincAbsorption: Vdd2025ZincAbsorption;
    missingVddTargetIds?: MicronutrientId[];
  };
  items: Vdd2025NutrientIntakeComparison[];
  essentialFattyAcids: Vdd2025EssentialFattyAcidTarget[];
  stats: {
    metCount: number;
    belowCount: number;
    limitOrUlExceededCount: number;
    partialOrInsufficientCount: number;
  };
}

// ============================================================================
// 1. PROFILE CLASSIFICATION (AGE BRACKET + PAL + PHYSIOLOGICAL STATE)
// ============================================================================

export function resolveVdd2025AgeBracket(age: number): {
  id: Vdd2025AgeBracketId;
  label: string;
} {
  const safeAge = Number.isFinite(age) ? Math.floor(age) : 28;
  if (safeAge <= 5) return { id: '3_5', label: '3–5 tuổi' };
  if (safeAge <= 7) return { id: '6_7', label: '6–7 tuổi' };
  if (safeAge <= 9) return { id: '8_9', label: '8–9 tuổi' };
  if (safeAge <= 11) return { id: '10_11', label: '10–11 tuổi' };
  if (safeAge <= 14) return { id: '12_14', label: '12–14 tuổi' };
  if (safeAge <= 17) return { id: '15_17', label: '15–17 tuổi' };
  if (safeAge <= 29) return { id: '18_29', label: '18–29 tuổi' };
  if (safeAge <= 49) return { id: '30_49', label: '30–49 tuổi' };
  if (safeAge <= 64) return { id: '50_64', label: '50–64 tuổi' };
  if (safeAge <= 74) return { id: '65_74', label: '65–74 tuổi' };
  return { id: '75_plus', label: '≥ 75 tuổi' };
}

export function mapActivityLevelToVdd2025Pal(level: ActivityLevelId): {
  id: Vdd2025PalLevel;
  label: string;
} {
  if (level === 'sedentary' || level === 'light') {
    return { id: 'light', label: 'Hoạt động thể lực nhẹ' };
  }
  if (level === 'moderate') {
    return { id: 'moderate', label: 'Hoạt động thể lực trung bình' };
  }
  return { id: 'heavy', label: 'Hoạt động thể lực nặng' };
}

export function classifyProfileForVdd2025(profile: UserProfile): Vdd2025ProfileClassification {
  const bracket = resolveVdd2025AgeBracket(profile.age);
  const pal = mapActivityLevelToVdd2025Pal(profile.activityLevel);
  const sex = profile.biologicalSex;
  const sexLabel = sex === 'male' ? 'Nam' : 'Nữ';

  let physiologicalGroup: 'general' | 'pregnant' | 'breastfeeding' = 'general';
  let physiologicalLabel = 'Khỏe mạnh';
  let pregnancyTrimester: 1 | 2 | 3 | null = null;

  if (sex === 'female' && profile.specialCondition === 'pregnant') {
    physiologicalGroup = 'pregnant';
    pregnancyTrimester = profile.pregnancyTrimester ?? 2;
    const triLabel =
      pregnancyTrimester === 1
        ? '3 tháng đầu'
        : pregnancyTrimester === 2
        ? '3 tháng giữa'
        : '3 tháng cuối';
    physiologicalLabel = `Phụ nữ mang thai (${triLabel})`;
  } else if (sex === 'female' && profile.specialCondition === 'breastfeeding') {
    physiologicalGroup = 'breastfeeding';
    physiologicalLabel = 'Phụ nữ cho con bú';
  } else if (profile.specialCondition === 'medical_condition') {
    physiologicalLabel = 'Có bệnh lý cần chế độ ăn đặc biệt';
  } else if (profile.specialCondition === 'eating_disorder_risk') {
    physiologicalLabel = 'Nguy cơ / tiền sử rối loạn ăn uống';
  }

  const cautions: string[] = [];
  if (profile.fluidOrElectrolyteRestriction) {
    cautions.push(
      'Hồ sơ có chỉ định y tế hạn chế nước hoặc điện giải (Natri/Kali): các mốc nước và điện giải dưới đây chỉ mang tính tham khảo khoa học, cần tuân thủ định lượng của bác sĩ điều trị.'
    );
  }
  if (
    profile.specialCondition === 'medical_condition' ||
    profile.specialCondition === 'eating_disorder_risk'
  ) {
    cautions.push(
      'Hồ sơ thuộc nhóm cần giám sát chuyên môn y khoa; bảng đề xuất VDD 2025 cho nhóm tuổi tương ứng chỉ dùng tham khảo và cần điều chỉnh theo phác đồ bác sĩ/chuyên gia dinh dưỡng.'
    );
  }
  if (
    sex === 'female' &&
    (profile.specialCondition === 'pregnant' || profile.specialCondition === 'breastfeeding')
  ) {
    cautions.push(
      'Mốc đề xuất thai kỳ / cho con bú áp dụng theo bảng Viện Dinh dưỡng 2025; với sắt thai kỳ và axit folic dự phòng dị tật ống thần kinh, cần kết hợp tư vấn bác sĩ sản khoa.'
    );
  }
  if (profile.age < 18 || profile.age >= 65) {
    cautions.push(
      `Nhóm tuổi ${bracket.label} sử dụng trực tiếp bảng khuyến nghị tương ứng của Viện Dinh dưỡng VN 2025; nên kết hợp theo dõi tăng trưởng hoặc sức khỏe định kỳ.`
    );
  }

  const summaryLabel =
    physiologicalGroup === 'general'
      ? `${sexLabel} · ${profile.age} tuổi · Nhóm ${bracket.label} · ${pal.label}`
      : `${physiologicalLabel} · ${profile.age} tuổi (nền ${bracket.label}) · ${pal.label}`;

  return {
    ageBracketId: bracket.id,
    ageBracketLabel: bracket.label,
    sex,
    sexLabel,
    palLevel: pal.id,
    palLabel: pal.label,
    physiologicalGroup,
    physiologicalLabel,
    pregnancyTrimester,
    summaryLabel,
    requiresClinicalCaution: cautions.length > 0,
    cautionMessage: cautions.length > 0 ? cautions.join(' ') : null,
  };
}

// ============================================================================
// 2. LOOKUP TABLES DIRECTLY FROM VDD 2025 PDF (PAGES 18–199)
// ============================================================================

const ENERGY_TABLE_VDD2025: Record<
  Vdd2025AgeBracketId,
  {
    male: { light: number; moderate: number; heavy: number | null };
    female: { light: number; moderate: number; heavy: number | null };
  }
> = {
  '3_5': {
    male: { light: 1300, moderate: 1300, heavy: 1300 },
    female: { light: 1230, moderate: 1230, heavy: 1230 },
  },
  '6_7': {
    male: { light: 1360, moderate: 1570, heavy: 1770 },
    female: { light: 1270, moderate: 1460, heavy: 1650 },
  },
  '8_9': {
    male: { light: 1600, moderate: 1820, heavy: 2050 },
    female: { light: 1510, moderate: 1730, heavy: 1940 },
  },
  '10_11': {
    male: { light: 1880, moderate: 2150, heavy: 2400 },
    female: { light: 1740, moderate: 1980, heavy: 2220 },
  },
  '12_14': {
    male: { light: 2200, moderate: 2500, heavy: 2790 },
    female: { light: 2040, moderate: 2310, heavy: 2580 },
  },
  '15_17': {
    male: { light: 2500, moderate: 2820, heavy: 3140 },
    female: { light: 2110, moderate: 2380, heavy: 2650 },
  },
  '18_29': {
    male: { light: 2205, moderate: 2570, heavy: 2940 },
    female: { light: 1760, moderate: 2050, heavy: 2340 },
  },
  '30_49': {
    male: { light: 2040, moderate: 2380, heavy: 2720 },
    female: { light: 1740, moderate: 2030, heavy: 2320 },
  },
  '50_64': {
    male: { light: 2025, moderate: 2360, heavy: 2700 },
    female: { light: 1700, moderate: 1980, heavy: 2260 },
  },
  '65_74': {
    male: { light: 1885, moderate: 2210, heavy: 2535 },
    female: { light: 1550, moderate: 1820, heavy: 2090 },
  },
  '75_plus': {
    male: { light: 1810, moderate: 2130, heavy: null },
    female: { light: 1500, moderate: 1765, heavy: null },
  },
};

const PROTEIN_G_PER_KG_VDD2025: Record<
  Vdd2025AgeBracketId,
  { male: number; female: number; amdrMin: number; amdrMax: number }
> = {
  '3_5': { male: 1.51, female: 1.55, amdrMin: 13, amdrMax: 20 },
  '6_7': { male: 1.41, female: 1.43, amdrMin: 13, amdrMax: 20 },
  '8_9': { male: 1.34, female: 1.37, amdrMin: 13, amdrMax: 20 },
  '10_11': { male: 1.4, female: 1.38, amdrMin: 13, amdrMax: 20 },
  '12_14': { male: 1.28, female: 1.18, amdrMin: 13, amdrMax: 20 },
  '15_17': { male: 1.05, female: 1.08, amdrMin: 13, amdrMax: 20 },
  '18_29': { male: 0.93, female: 0.93, amdrMin: 13, amdrMax: 20 },
  '30_49': { male: 0.93, female: 0.93, amdrMin: 13, amdrMax: 20 },
  '50_64': { male: 0.93, female: 0.93, amdrMin: 14, amdrMax: 20 },
  '65_74': { male: 0.93, female: 0.93, amdrMin: 15, amdrMax: 20 },
  '75_plus': { male: 0.93, female: 0.93, amdrMin: 15, amdrMax: 20 },
};

const OMEGA3_G_VDD2025: Record<Vdd2025AgeBracketId, { male: number; female: number }> = {
  '3_5': { male: 1.3, female: 1.1 },
  '6_7': { male: 1.4, female: 1.3 },
  '8_9': { male: 1.7, female: 1.4 },
  '10_11': { male: 1.7, female: 1.5 },
  '12_14': { male: 2.1, female: 1.8 },
  '15_17': { male: 2.3, female: 1.7 },
  '18_29': { male: 2.0, female: 1.6 },
  '30_49': { male: 2.1, female: 1.6 },
  '50_64': { male: 2.4, female: 2.0 },
  '65_74': { male: 2.2, female: 1.9 },
  '75_plus': { male: 2.2, female: 1.9 },
};

const FIBER_G_VDD2025: Record<Vdd2025AgeBracketId, { male: number; female: number }> = {
  '3_5': { male: 8, female: 8 },
  '6_7': { male: 10, female: 10 },
  '8_9': { male: 10, female: 10 },
  '10_11': { male: 13, female: 13 },
  '12_14': { male: 13, female: 13 },
  '15_17': { male: 19, female: 18 },
  '18_29': { male: 21, female: 18 },
  '30_49': { male: 21, female: 18 },
  '50_64': { male: 20, female: 17 },
  '65_74': { male: 20, female: 17 },
  '75_plus': { male: 20, female: 17 },
};

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function getVdd2025ReferenceEnergy(profile: UserProfile): {
  kcal: number;
  baseKcal: number;
  maternalDeltaKcal: number;
  ageBracketId: Vdd2025AgeBracketId;
  ageBracketLabel: string;
  palLevel: Vdd2025PalLevel;
  palLabel: string;
  tableRef: string;
} {
  const classification = classifyProfileForVdd2025(profile);
  const { ageBracketId, ageBracketLabel, sex, palLevel, palLabel, physiologicalGroup, pregnancyTrimester } =
    classification;
  const energyRow = ENERGY_TABLE_VDD2025[ageBracketId][sex];
  const baseKcal =
    palLevel === 'heavy'
      ? energyRow.heavy ?? energyRow.moderate
      : palLevel === 'moderate'
      ? energyRow.moderate
      : energyRow.light;

  let maternalDeltaKcal = 0;
  if (physiologicalGroup === 'pregnant') {
    maternalDeltaKcal =
      pregnancyTrimester === 1 ? 50 : pregnancyTrimester === 2 ? 250 : 450;
  } else if (physiologicalGroup === 'breastfeeding') {
    maternalDeltaKcal = 500;
  }

  return {
    kcal: baseKcal + maternalDeltaKcal,
    baseKcal,
    maternalDeltaKcal,
    ageBracketId,
    ageBracketLabel,
    palLevel,
    palLabel,
    tableRef: 'Bảng 5 (VDD 2025)',
  };
}

// ============================================================================
// 3. MACRO & WATER PERSONALIZED PROPOSAL (VDD 2025)
// ============================================================================

const DHA_EPA_FOOD_SOURCES: EssentialFattyAcidFoodSource[] = [
  { id: 'efa-dha-ca-hoi', label: 'Cá hồi', linkedFoodId: 'ca-hoi-ap-chao', category: 'fish_seafood', isSeafood: true, isAnimalProduct: true },
  { id: 'efa-dha-ca-trich', label: 'Cá trích', linkedFoodId: 'vdd-11016-ca-trich-hop', category: 'fish_seafood', isSeafood: true, isAnimalProduct: true },
  { id: 'efa-dha-ca-thu', label: 'Cá thu', linkedFoodId: 'ca-thu-chin', category: 'fish_seafood', isSeafood: true, isAnimalProduct: true },
  { id: 'efa-dha-ca-moi', label: 'Cá mòi', category: 'fish_seafood', isSeafood: true, isAnimalProduct: true },
  { id: 'efa-dha-vi-tao', label: 'Dầu vi tảo giàu DHA/EPA', category: 'plant_other' },
];

const OMEGA3_FOOD_SOURCES: EssentialFattyAcidFoodSource[] = [
  { id: 'efa-o3-ca-hoi', label: 'Cá hồi', linkedFoodId: 'ca-hoi-ap-chao', category: 'fish_seafood', isSeafood: true, isAnimalProduct: true },
  { id: 'efa-o3-ca-trich', label: 'Cá trích', linkedFoodId: 'vdd-11016-ca-trich-hop', category: 'fish_seafood', isSeafood: true, isAnimalProduct: true },
  { id: 'efa-o3-oc-cho', label: 'Quả óc chó', linkedFoodId: 'vdd-3043011-hat-oc-cho-rang', category: 'nuts_seeds', isNutOrSeed: true },
  { id: 'efa-o3-hat-lanh', label: 'Hạt lanh', category: 'nuts_seeds', isNutOrSeed: true },
  { id: 'efa-o3-hat-chia', label: 'Hạt chia', linkedFoodId: 'hat-chia-kho', category: 'nuts_seeds', isNutOrSeed: true },
  { id: 'efa-o3-dau-hat-cai', label: 'Dầu hạt cải', category: 'plant_oil' },
  { id: 'efa-o3-dau-dau-nanh', label: 'Dầu đậu nành', linkedFoodId: 'dau-dau-nanh', category: 'plant_oil' },
  { id: 'efa-o3-dau-phu', label: 'Đậu phụ', linkedFoodId: 'dau-phu-trang', category: 'plant_other' },
];

// Strictly plant ALA sources (excludes fish/seafood DHA/EPA sources per Rule 6.4)
const ALA_FOOD_SOURCES: EssentialFattyAcidFoodSource[] = [
  { id: 'efa-ala-oc-cho', label: 'Quả óc chó', linkedFoodId: 'vdd-3043011-hat-oc-cho-rang', category: 'nuts_seeds', isNutOrSeed: true },
  { id: 'efa-ala-hat-lanh', label: 'Hạt lanh', category: 'nuts_seeds', isNutOrSeed: true },
  { id: 'efa-ala-hat-chia', label: 'Hạt chia', linkedFoodId: 'hat-chia-kho', category: 'nuts_seeds', isNutOrSeed: true },
  { id: 'efa-ala-dau-hat-cai', label: 'Dầu hạt cải', category: 'plant_oil' },
  { id: 'efa-ala-dau-dau-nanh', label: 'Dầu đậu nành', linkedFoodId: 'dau-dau-nanh', category: 'plant_oil' },
  { id: 'efa-ala-dau-phu', label: 'Đậu phụ', linkedFoodId: 'dau-phu-trang', category: 'plant_other' },
];

const OMEGA6_FOOD_SOURCES: EssentialFattyAcidFoodSource[] = [
  { id: 'efa-o6-dau-dau-nanh', label: 'Dầu đậu nành', linkedFoodId: 'dau-dau-nanh', category: 'plant_oil' },
  { id: 'efa-o6-dau-huong-duong', label: 'Dầu hướng dương', category: 'plant_oil' },
  { id: 'efa-o6-dau-ngo', label: 'Dầu ngô', linkedFoodId: 'vdd-6013-dau-ngo', category: 'plant_oil' },
  { id: 'efa-o6-dau-phong', label: 'Đậu phộng (lạc)', linkedFoodId: 'lac-rang', category: 'nuts_seeds', isNutOrSeed: true },
  { id: 'efa-o6-hat-huong-duong', label: 'Hạt hướng dương', linkedFoodId: 'vdd-3041011-hat-huong-duong-rang', category: 'nuts_seeds', isNutOrSeed: true },
  { id: 'efa-o6-hat-me', label: 'Hạt mè (vừng)', linkedFoodId: 'vdd-3020011-vung-rang', category: 'nuts_seeds', isNutOrSeed: true },
];

export function buildVdd2025EssentialFattyAcidTargets(
  classification: Vdd2025ProfileClassification,
  exactAge: number
): Vdd2025EssentialFattyAcidTarget[] {
  const { ageBracketId, ageBracketLabel, sex, sexLabel, physiologicalGroup, physiologicalLabel } =
    classification;
  const safeAge = Number.isFinite(exactAge) ? Math.floor(exactAge) : 28;
  const vddSourceRecord = DATA_SOURCE_MAP_V3['vdd_2025_book'];
  const vddSourceLabel = 'Viện Dinh dưỡng Quốc gia VN (VDD · bản PDF 224 trang)';
  const vddSourceVersion = vddSourceRecord?.version ?? 'Phiên bản năm 2025';
  const baseScope =
    physiologicalGroup === 'general'
      ? `${ageBracketLabel} · ${sexLabel}`
      : `${physiologicalLabel} (nền ${ageBracketLabel})`;

  // 1. DHA + EPA (Mục 3.5.3, tr. 33–34 VDD; nguồn thay thế FAO/WHO 2010 & EFSA 2010 khi VDD chưa tách dòng riêng)
  let dhaTargetValue = 250;
  let dhaMin: number | null = null;
  let dhaMax: number | null = null;
  let dhaDisplay = '250 mg/ngày';
  let dhaTableRef = 'Mục 3.5.3 (tr. 34)';
  let dhaSourceLabel = vddSourceLabel;
  let dhaSourceVersion = vddSourceVersion;
  let dhaSourceScope = `${baseScope} · Người trưởng thành ≥ 18 tuổi`;
  let dhaIsFallback = false;
  let dhaNote =
    'VDD (Mục 3.5.3, tr. 34; dẫn Codex/FAO-WHO 2017): nhu cầu EPA + DHA khuyến nghị cho người trưởng thành là 250 mg/ngày cho mọi nhóm tuổi và giới tính.';

  if (physiologicalGroup !== 'general') {
    dhaTargetValue = 300;
    dhaMin = 300;
    dhaMax = null;
    dhaDisplay = '≥ 300 mg/ngày (≥ 200 mg DHA)';
    dhaTableRef = 'FAO/WHO 2010 (trích dẫn số 36, VDD)';
    dhaSourceLabel = 'FAO/WHO 2010 (nguồn thay thế cho thai kỳ/cho con bú)';
    dhaSourceVersion = 'FAO Food and Nutrition Paper 91 (2010)';
    dhaSourceScope = `${physiologicalLabel} · Nền VDD người trưởng thành là 250 mg/ngày`;
    dhaIsFallback = true;
    dhaNote =
      'Tài liệu VDD (tr. 34) chỉ nêu mốc chung người trưởng thành 250 mg/ngày và chưa tách dòng riêng cho thai kỳ/cho con bú. Đối chiếu theo khuyến nghị chuyên biệt FAO/WHO 2010 (tài liệu tham khảo số 36 trong VDD): tối thiểu 300 mg (EPA + DHA)/ngày, trong đó tối thiểu 200 mg DHA/ngày.';
  } else if (safeAge <= 3) {
    dhaTargetValue = 150;
    dhaMin = 100;
    dhaMax = 150;
    dhaDisplay = '100–150 mg/ngày';
    dhaTableRef = 'Mục 3.5.3 (tr. 33)';
    dhaSourceScope = 'Trẻ em 2–4 tuổi (Mục 3.5.3 VDD)';
    dhaNote =
      'VDD (Mục 3.5.3, tr. 33): Trẻ 2–4 tuổi cần 100–150 mg (DHA + EPA)/ngày hỗ trợ phát triển não bộ, võng mạc và hệ miễn dịch.';
  } else if (safeAge <= 5) {
    dhaTargetValue = 200;
    dhaMin = 150;
    dhaMax = 200;
    dhaDisplay = '150–200 mg/ngày';
    dhaTableRef = 'Mục 3.5.3 (tr. 33)';
    dhaSourceScope = 'Trẻ em 4–6 tuổi (Mục 3.5.3 VDD)';
    dhaNote =
      'VDD (Mục 3.5.3, tr. 33): Trẻ 4–6 tuổi cần 150–200 mg (DHA + EPA)/ngày từ cá béo, hải sản hoặc nguồn thực vật phù hợp.';
  } else if (safeAge <= 10) {
    dhaTargetValue = 250;
    dhaMin = 200;
    dhaMax = 250;
    dhaDisplay = '200–250 mg/ngày';
    dhaTableRef = 'Mục 3.5.3 (tr. 34)';
    dhaSourceScope = 'Trẻ em 6–10 tuổi (Mục 3.5.3 VDD)';
    dhaNote =
      'VDD (Mục 3.5.3, tr. 34): Trẻ 6–10 tuổi cần 200–250 mg (DHA + EPA)/ngày.';
  } else if (safeAge <= 17) {
    dhaTargetValue = 250;
    dhaMin = null;
    dhaMax = null;
    dhaDisplay = '250 mg/ngày';
    dhaTableRef = 'EFSA 2010 / FAO-WHO 2010';
    dhaSourceLabel = 'EFSA / FAO-WHO 2010 (nguồn thay thế cho 11–17 tuổi)';
    dhaSourceVersion = 'EFSA NDA Panel (2010) · FAO/WHO (2010)';
    dhaSourceScope = `Vị thành niên ${safeAge} tuổi (nhóm ${ageBracketLabel})`;
    dhaIsFallback = true;
    dhaNote =
      'VDD (Mục 3.5.3, tr. 33–34) nêu cụ thể DHA + EPA cho trẻ 2–10 tuổi và người trưởng thành (≥ 18 tuổi), chưa tách dòng riêng cho 11–17 tuổi. Áp dụng mốc thay thế 250 mg (EPA + DHA)/ngày theo EFSA 2010 & FAO/WHO 2010.';
  }

  // 2. Omega-3 (Bảng 9 & Phụ lục 3.2, tr. 34 & 162 VDD)
  const omega3Val =
    physiologicalGroup !== 'general' ? 1.8 : OMEGA3_G_VDD2025[ageBracketId][sex];
  const omega3Str = omega3Val.toLocaleString('vi-VN', {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  });

  // 3. Omega-6 / Axit linoleic — Bảng 10, bản PDF 258 trang
  const omega6Lookup = resolveVdd2025Omega6FromTable(exactAge, physiologicalGroup);

  return [
    {
      id: 'dha_epa',
      labelVi: 'Axit béo DHA + EPA',
      shortLabel: 'DHA + EPA',
      group: 'fatty_acid',
      unit: 'mg/ngày',
      kind: 'AI',
      targetValue: dhaTargetValue,
      targetMin: dhaMin,
      targetMax: dhaMax,
      targetDisplay: dhaDisplay,
      tableRef: dhaTableRef,
      sourceLabel: dhaSourceLabel,
      sourceVersion: dhaSourceVersion,
      sourceScope: dhaSourceScope,
      isFallbackSource: dhaIsFallback,
      roleSummary:
        'Axit béo không no chuỗi dài (PUFA) thiết yếu cho cấu trúc tế bào não, võng mạc, thị lực và bảo vệ sức khỏe tim mạch.',
      foodSources: DHA_EPA_FOOD_SOURCES,
      note: dhaNote,
    },
    {
      id: 'omega_3',
      labelVi: 'Omega-3',
      shortLabel: 'Omega-3',
      group: 'fatty_acid',
      unit: 'g/ngày',
      kind: 'AI',
      targetValue: omega3Val,
      targetMin: null,
      targetMax: null,
      targetDisplay: `${omega3Str} g/ngày`,
      tableRef: 'Bảng 9 & Phụ lục 3.2 (tr. 34, 162)',
      sourceLabel: vddSourceLabel,
      sourceVersion: vddSourceVersion,
      sourceScope: baseScope,
      isFallbackSource: false,
      roleSummary:
        'Tiền chất eicosanoid điều hòa phản ứng viêm, miễn dịch, huyết áp, đông máu và cấu trúc vỏ myelin dây thần kinh.',
      foodSources: OMEGA3_FOOD_SOURCES,
      note:
        physiologicalGroup !== 'general'
          ? `Bảng 9 VDD (tr. 34, Phụ lục 3.2 tr. 162): ${physiologicalLabel} khuyến nghị ${omega3Str} g Omega-3/ngày.`
          : `Bảng 9 VDD (tr. 34, Phụ lục 3.2 tr. 162): Nhóm ${ageBracketLabel} (${sexLabel}) khuyến nghị ${omega3Str} g Omega-3/ngày.`,
    },
    {
      id: 'omega_6',
      labelVi: 'Omega-6 (Axit linoleic)',
      shortLabel: 'Omega-6',
      group: 'fatty_acid',
      unit: 'g/ngày',
      kind: 'AI',
      targetValue: omega6Lookup.valueG,
      targetMin: null,
      targetMax: null,
      targetDisplay: omega6Lookup.displayValue,
      tableRef: VDD_OMEGA6_SOURCE.tableRef,
      sourceLabel: `Viện Dinh dưỡng Quốc gia VN (${VDD_OMEGA6_SOURCE.edition})`,
      sourceVersion: VDD_OMEGA6_SOURCE.edition,
      sourceScope: omega6Lookup.matchedAgeGroup,
      isFallbackSource: false,
      roleSummary:
        'Axit béo không no đa nối đôi thiết yếu (LA) tham gia cấu trúc màng tế bào, tổng hợp eicosanoid và tăng hấp thu vitamin tan trong dầu (A, D, E, K).',
      foodSources: OMEGA6_FOOD_SOURCES,
      note: `Mốc axit linoleic cho nhóm ${omega6Lookup.matchedAgeGroup} là ${omega6Lookup.displayValue}.`,
    },
  ];
}

export function buildNasemEssentialFattyAcidTargets(
  profile: UserProfile
): Vdd2025EssentialFattyAcidTarget[] {
  const safeAge = Number.isFinite(profile.age) ? Math.floor(profile.age) : 28;
  const sex = profile.biologicalSex;
  const isFemale = sex === 'female';
  const isPregnant = isFemale && profile.specialCondition === 'pregnant';
  const isLactating = isFemale && profile.specialCondition === 'breastfeeding';

  // NASEM / IOM (2002/2005) DRI for ALA (Omega-3) & LA (Omega-6) + FAO/WHO (2010) for EPA+DHA
  let alaG = sex === 'male' ? 1.6 : 1.1;
  let laG = sex === 'male' ? (safeAge >= 51 ? 14 : 17) : safeAge >= 51 ? 11 : 12;
  if (isPregnant) {
    alaG = 1.4;
    laG = 13;
  } else if (isLactating) {
    alaG = 1.3;
    laG = 13;
  } else if (safeAge <= 3) {
    alaG = 0.7;
    laG = 7;
  } else if (safeAge <= 8) {
    alaG = 0.9;
    laG = 10;
  } else if (safeAge <= 13) {
    alaG = sex === 'male' ? 1.2 : 1.0;
    laG = sex === 'male' ? 12 : 10;
  } else if (safeAge <= 18) {
    alaG = sex === 'male' ? 1.6 : 1.1;
    laG = sex === 'male' ? 16 : 11;
  }

  const dhaVal = isPregnant || isLactating ? 300 : safeAge <= 3 ? 150 : safeAge <= 5 ? 200 : 250;
  const dhaDisplay =
    isPregnant || isLactating
      ? '≥ 300 mg/ngày (≥ 200 mg DHA)'
      : safeAge <= 3
      ? '100–150 mg/ngày'
      : safeAge <= 5
      ? '150–200 mg/ngày'
      : safeAge <= 10
      ? '200–250 mg/ngày'
      : '250 mg/ngày';

  return [
    {
      id: 'dha_epa',
      labelVi: 'Axit béo DHA + EPA',
      shortLabel: 'DHA + EPA',
      group: 'fatty_acid',
      unit: 'mg/ngày',
      kind: 'AI',
      targetValue: dhaVal,
      targetMin: safeAge <= 3 ? 100 : safeAge <= 5 ? 150 : safeAge <= 10 ? 200 : null,
      targetMax: safeAge <= 3 ? 150 : safeAge <= 5 ? 200 : safeAge <= 10 ? 250 : null,
      targetDisplay: dhaDisplay,
      tableRef: 'FAO/WHO 2010 (Fats & Fatty Acids)',
      sourceLabel: 'FAO/WHO 2010 (nguồn thay thế — NASEM chưa đặt riêng RDA)',
      sourceVersion: 'FAO Food & Nutrition Paper 91 (2010)',
      sourceScope: isPregnant
        ? 'Phụ nữ mang thai'
        : isLactating
        ? 'Phụ nữ cho con bú'
        : `${safeAge} tuổi · ${sex === 'male' ? 'Nam' : 'Nữ'}`,
      isFallbackSource: true,
      roleSummary:
        'Hỗ trợ phát triển thần kinh, võng mạc và giảm nguy cơ bệnh mạch vành.',
      foodSources: DHA_EPA_FOOD_SOURCES,
      note: 'NASEM DRI 2002/2005 không tách mốc riêng cho EPA + DHA (chỉ khuyến nghị tối đa 10% AMDR ALA có thể lấy từ EPA+DHA); hiển thị mốc đối chiếu FAO/WHO 2010.',
    },
    {
      id: 'omega_3',
      labelVi: 'Omega-3 (ALA)',
      shortLabel: 'Omega-3 (ALA)',
      group: 'fatty_acid',
      unit: 'g/ngày',
      kind: 'AI',
      targetValue: alaG,
      targetMin: null,
      targetMax: null,
      targetDisplay: `${alaG.toLocaleString('vi-VN', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} g/ngày`,
      tableRef: 'NASEM / IOM DRI (2002/2005) — α-Linolenic Acid (ALA)',
      sourceLabel: 'NASEM / IOM DRI (2002/2005)',
      sourceVersion: 'DRI for Energy, Fat & Fatty Acids (2002/2005)',
      sourceScope: isPregnant
        ? 'Phụ nữ mang thai'
        : isLactating
        ? 'Phụ nữ cho con bú'
        : `${safeAge} tuổi · ${sex === 'male' ? 'Nam' : 'Nữ'}`,
      isFallbackSource: false,
      roleSummary:
        'Mốc AI cho axit alpha-linolenic (ALA) theo DRI Hoa Kỳ & Canada.',
      foodSources: ALA_FOOD_SOURCES,
      note: 'Mốc NASEM tính riêng cho axit alpha-linolenic (ALA), khác với Bảng 9 VDD tính tổng Omega-3 theo mô hình khẩu phần châu Á.',
    },
    {
      id: 'omega_6',
      labelVi: 'Omega-6 (Axit linoleic)',
      shortLabel: 'Omega-6 (LA)',
      group: 'fatty_acid',
      unit: 'g/ngày',
      kind: 'AI',
      targetValue: laG,
      targetMin: null,
      targetMax: null,
      targetDisplay: `${laG.toLocaleString('vi-VN')} g/ngày`,
      tableRef: 'NASEM / IOM DRI (2002/2005) — Linoleic Acid (LA)',
      sourceLabel: 'NASEM / IOM DRI (2002/2005)',
      sourceVersion: 'DRI for Energy, Fat & Fatty Acids (2002/2005)',
      sourceScope: isPregnant
        ? 'Phụ nữ mang thai'
        : isLactating
        ? 'Phụ nữ cho con bú'
        : `${safeAge} tuổi · ${sex === 'male' ? 'Nam' : 'Nữ'}`,
      isFallbackSource: false,
      roleSummary:
        'Mốc AI axit linoleic theo mức tiêu thụ trung vị tại Hoa Kỳ/Canada.',
      foodSources: OMEGA6_FOOD_SOURCES,
      note: 'Mốc NASEM (7–17 g/ngày) dựa trên trung vị khẩu phần Bắc Mỹ, cao hơn đáng kể so với mốc tối thiểu sinh lý 2,0 g/ngày ở Bảng 10 VDD.',
    },
  ];
}

export function buildVdd2025MacroProposal(
  profile: UserProfile,
  classification: Vdd2025ProfileClassification,
  targetKcalOverride?: number | null
): Vdd2025MacroProposal {
  const { ageBracketId, sex, palLevel, physiologicalGroup, pregnancyTrimester } = classification;
  const safeWeight = Number.isFinite(profile.weightKg) && profile.weightKg > 0 ? profile.weightKg : 60;

  // Base reference energy from Bảng 5
  const energyRow = ENERGY_TABLE_VDD2025[ageBracketId][sex];
  const baseVddEnergy =
    palLevel === 'heavy'
      ? energyRow.heavy ?? energyRow.moderate
      : palLevel === 'moderate'
      ? energyRow.moderate
      : energyRow.light;

  let maternalEnergyDeltaKcal = 0;
  if (physiologicalGroup === 'pregnant') {
    maternalEnergyDeltaKcal =
      pregnancyTrimester === 1 ? 50 : pregnancyTrimester === 2 ? 250 : 450;
  } else if (physiologicalGroup === 'breastfeeding') {
    maternalEnergyDeltaKcal = 500;
  }
  const vddReferenceEnergyKcal = baseVddEnergy + maternalEnergyDeltaKcal;

  // Use user's personalized targetKcal for >= 18y profiles when explicitly provided (including pregnant/breastfeeding
  // whose plan targetKcal already includes VDD 2025 maternal additions); for children (< 18y) anchor on VDD 2025 Bảng 5.
  const usePersonalizedEnergy =
    typeof targetKcalOverride === 'number' &&
    Number.isFinite(targetKcalOverride) &&
    targetKcalOverride > 0 &&
    profile.age >= 18;

  const energyBasisKcal = usePersonalizedEnergy
    ? Math.round(targetKcalOverride)
    : vddReferenceEnergyKcal;

  // Protein (Bảng 7)
  const protRow = PROTEIN_G_PER_KG_VDD2025[ageBracketId];
  const baseGPerKg = protRow[sex];
  let maternalProteinExtraG = 0;
  if (physiologicalGroup === 'pregnant') {
    maternalProteinExtraG = pregnancyTrimester === 1 ? 0 : pregnancyTrimester === 2 ? 5 : 25;
  } else if (physiologicalGroup === 'breastfeeding') {
    maternalProteinExtraG = 20;
  }
  const minRecommendedGrams = Math.round(safeWeight * baseGPerKg + maternalProteinExtraG);
  const maxSafeContinuousGrams = Math.round(safeWeight * 2.0);

  // Lipid bounds (Bảng 8–10)
  const isPreschool = ageBracketId === '3_5';
  const isSchoolOrTeen =
    ageBracketId === '6_7' ||
    ageBracketId === '8_9' ||
    ageBracketId === '10_11' ||
    ageBracketId === '12_14' ||
    ageBracketId === '15_17';
  const lipidAmdrMin = isPreschool ? 25 : 20;
  const lipidAmdrMax = isPreschool ? 35 : isSchoolOrTeen ? 30 : 25;
  let maternalLipidExtraG = 0;
  if (physiologicalGroup === 'pregnant') {
    maternalLipidExtraG = pregnancyTrimester === 1 ? 1.5 : pregnancyTrimester === 2 ? 8 : 14;
  } else if (physiologicalGroup === 'breastfeeding') {
    maternalLipidExtraG = 11;
  }

  // Glucid bounds (Bảng 11): 45–65% (3–5t), 50–65% (≥6t)
  const glucidAmdrMin = isPreschool ? 45 : 50;
  const glucidAmdrMax = 65;

  // Choose tailored integer macro percentages strictly inside BOTH VDD 2025 AMDR AND app MACRO_SAFE_BOUNDS
  // so that applying them via `calculateMacroTargets` yields 100% identical grams, percentages, and kcal!
  const proteinMinPct = Math.max(protRow.amdrMin, MACRO_SAFE_BOUNDS.proteinPercent.min);
  const proteinMaxPct = Math.min(protRow.amdrMax, MACRO_SAFE_BOUNDS.proteinPercent.max);
  const lipidMinPct = Math.max(lipidAmdrMin, MACRO_SAFE_BOUNDS.lipidPercent.min);
  const lipidMaxPct = Math.min(lipidAmdrMax, MACRO_SAFE_BOUNDS.lipidPercent.max);
  const carbMinPct = Math.max(glucidAmdrMin, MACRO_SAFE_BOUNDS.carbPercent.min);
  const carbMaxPct = Math.min(glucidAmdrMax, MACRO_SAFE_BOUNDS.carbPercent.max);

  const minPctFromGrams = Math.ceil(((minRecommendedGrams * 4) / energyBasisKcal) * 100);
  let targetProteinPct =
    profile.goal === 'gain_muscle' || profile.goal === 'lose_fat' || profile.goal === 'lose_weight'
      ? proteinMaxPct
      : Math.max(proteinMinPct + 3, minPctFromGrams + 2);
  if (physiologicalGroup !== 'general') {
    targetProteinPct = Math.max(16, minPctFromGrams + 2);
  }
  let overrideProteinPct = clamp(Math.round(targetProteinPct), proteinMinPct, proteinMaxPct);

  const rawLipidPct = isPreschool
    ? 30
    : isSchoolOrTeen
    ? 25
    : profile.goal === 'gain_weight'
    ? 25
    : 23;
  let overrideLipidPct = clamp(Math.round(rawLipidPct), lipidMinPct, lipidMaxPct);
  let overrideCarbPct = 100 - overrideProteinPct - overrideLipidPct;

  if (overrideCarbPct < carbMinPct) {
    const deficit = carbMinPct - overrideCarbPct;
    const lipidReduction = Math.min(deficit, overrideLipidPct - lipidMinPct);
    overrideLipidPct -= lipidReduction;
    const remDeficit = deficit - lipidReduction;
    if (remDeficit > 0) {
      overrideProteinPct = Math.max(proteinMinPct, overrideProteinPct - remDeficit);
    }
    overrideCarbPct = 100 - overrideProteinPct - overrideLipidPct;
  } else if (overrideCarbPct > carbMaxPct) {
    const excess = overrideCarbPct - carbMaxPct;
    const lipidAddition = Math.min(excess, lipidMaxPct - overrideLipidPct);
    overrideLipidPct += lipidAddition;
    const remExcess = excess - lipidAddition;
    if (remExcess > 0) {
      overrideProteinPct = Math.min(proteinMaxPct, overrideProteinPct + remExcess);
    }
    overrideCarbPct = 100 - overrideProteinPct - overrideLipidPct;
  }

  const applicableMacroOverride: MacroRatioOverride = {
    proteinPercent: overrideProteinPct,
    carbPercent: overrideCarbPct,
    lipidPercent: overrideLipidPct,
  };

  // Derive exact grams, percentages, and kcal using the SAME `calculateMacroTargets` engine used on Apply!
  const exactAppliedMacros = calculateMacroTargets({
    weightKg: safeWeight,
    age: Number.isFinite(profile.age) && profile.age > 0 ? profile.age : 28,
    biologicalSex: sex,
    activityLevel: profile.activityLevel,
    workoutsPerWeek: profile.workoutsPerWeek,
    targetKcal: energyBasisKcal,
    effectiveGoal: profile.goal,
    override: applicableMacroOverride,
  });

  const suggestedProteinPct = overrideProteinPct;
  const suggestedProteinGrams = exactAppliedMacros.proteinGrams;
  const suggestedLipidPct = overrideLipidPct;
  const suggestedLipidGrams = exactAppliedMacros.lipidGrams;
  const suggestedGlucidPct = overrideCarbPct;
  const suggestedGlucidGrams = exactAppliedMacros.carbGrams;

  // Detect explicit conflict when weight-based minimum protein cannot simultaneously fit inside VDD AMDR max at this kcal
  let amdrConflict: Vdd2025MacroConflictNotice | null = null;
  if (suggestedProteinGrams < minRecommendedGrams) {
    const requiredProteinPctForWeightMin =
      Math.round(((minRecommendedGrams * 4) / energyBasisKcal) * 1000) / 10;
    amdrConflict = {
      hasConflict: true,
      proteinMinGramsByWeight: minRecommendedGrams,
      proteinGramsAtAmdrMax: suggestedProteinGrams,
      requiredProteinPctForWeightMin,
      vddAmdrMaxPct: protRow.amdrMax,
      message: `Không thể đạt đồng thời ngưỡng đạm theo cân nặng (${minRecommendedGrams} g = ${requiredProteinPctForWeightMin}% kcal) và giới hạn trên AMDR VDD 2025 (${protRow.amdrMax}% = ${suggestedProteinGrams} g) ở mức ${energyBasisKcal.toLocaleString('vi-VN')} kcal/ngày. Nếu bấm áp dụng tỷ lệ VDD 2025 (${applicableMacroOverride.proteinPercent}/${applicableMacroOverride.carbPercent}/${applicableMacroOverride.lipidPercent}%), mục tiêu lưu sẽ là đúng ${suggestedProteinGrams} g đạm · ${suggestedGlucidGrams} g carb · ${suggestedLipidGrams} g béo (${exactAppliedMacros.totalMacroKcal.toLocaleString('vi-VN')} kcal).`,
    };
  }

  const efaList = buildVdd2025EssentialFattyAcidTargets(classification, profile.age);
  const dhaTarget = efaList.find((x) => x.id === 'dha_epa')!;
  const omega3Target = efaList.find((x) => x.id === 'omega_3')!;
  const omega6Target = efaList.find((x) => x.id === 'omega_6')!;
  const omega3G = omega3Target.targetValue;
  const omega6G = omega6Target.targetValue;
  const omega6Display = omega6Target.targetDisplay;

  // Fiber (Bảng 12)
  const fiberMinGrams =
    physiologicalGroup !== 'general' ? 18 : FIBER_G_VDD2025[ageBracketId][sex];

  // Free sugars (Mục V.4.3)
  const max10PctGrams = Math.round((energyBasisKcal * 0.1) / 4);
  const ideal5PctGrams = Math.round((energyBasisKcal * 0.05) / 4);

  // Water (Bảng 42: trẻ em theo cân nặng 1–10 / 11–20 / ≥21 kg; 10–18t: 40 mL/kg; 19–55t: 35–40; ≥55t: 30)
  let mlPerKg = 35;
  let recommendedMl: number;
  let formulaNote = 'Người trưởng thành 19–55 tuổi hoạt động thể lực trung bình (35 mL/kg).';
  if (profile.age < 10) {
    let rawWaterMl: number;
    if (safeWeight <= 10) {
      rawWaterMl = safeWeight * 100;
      formulaNote = 'Trẻ em ≤ 10 kg: 100 mL/kg cân nặng (Bảng 42 VDD 2025).';
    } else if (safeWeight <= 20) {
      rawWaterMl = 1000 + (safeWeight - 10) * 50;
      formulaNote = 'Trẻ em 11–20 kg: 1.000 mL + 50 mL cho mỗi kg tăng sau 10 kg (Bảng 42 VDD 2025).';
    } else {
      rawWaterMl = 1500 + (safeWeight - 20) * 20;
      formulaNote = 'Trẻ em ≥ 21 kg: 1.500 mL + 20 mL cho mỗi kg tăng sau 20 kg (Bảng 42 VDD 2025).';
    }
    recommendedMl = Math.round(rawWaterMl / 50) * 50;
    mlPerKg = Math.round(recommendedMl / safeWeight);
  } else {
    if (profile.age <= 18) {
      mlPerKg = 40;
      formulaNote = 'Vị thành niên 10–18 tuổi (40 mL/kg theo Bảng 42 VDD 2025).';
    } else if (profile.age >= 55) {
      mlPerKg = 30;
      formulaNote = 'Người trưởng thành ≥ 55 tuổi (30 mL/kg theo Bảng 42 VDD 2025).';
    } else if (profile.age <= 30 && palLevel === 'heavy') {
      mlPerKg = 40;
      formulaNote = 'Người trưởng thành 19–30 tuổi hoạt động thể lực nặng (40 mL/kg theo Bảng 42 VDD 2025).';
    }
    recommendedMl = Math.round((safeWeight * mlPerKg) / 50) * 50;
  }

  return {
    vddReferenceEnergyKcal,
    energyBasisKcal,
    totalMacroKcal: exactAppliedMacros.totalMacroKcal,
    roundingDiffKcal: exactAppliedMacros.roundingDiffKcal,
    maternalEnergyDeltaKcal,
    amdrConflict,
    protein: {
      amdrMinPct: protRow.amdrMin,
      amdrMaxPct: protRow.amdrMax,
      suggestedPct: suggestedProteinPct,
      suggestedGrams: suggestedProteinGrams,
      baseGPerKg,
      maternalExtraG: maternalProteinExtraG,
      minRecommendedGrams,
      maxSafeContinuousGrams,
      note:
        maternalProteinExtraG > 0
          ? `Nền ${baseGPerKg.toFixed(2)} g/kg + ${maternalProteinExtraG} g/ngày theo ${classification.physiologicalLabel}. Tránh khẩu phần liên tục > 2 g/kg/ngày (${maxSafeContinuousGrams} g).`
          : `Mức tối thiểu theo cân nặng ${safeWeight} kg là ${minRecommendedGrams} g/ngày (${baseGPerKg.toFixed(2)} g/kg theo PDCAAS VN 0,89); nên tránh liên tục > 2 g/kg/ngày (${maxSafeContinuousGrams} g).`,
    },
    lipid: {
      amdrMinPct: lipidAmdrMin,
      amdrMaxPct: lipidAmdrMax,
      suggestedPct: suggestedLipidPct,
      suggestedGrams: suggestedLipidGrams,
      maternalExtraG: maternalLipidExtraG,
      omega3G,
      omega6G,
      omega6Display,
      epaDhaMg: dhaTarget.targetValue,
      epaDhaDisplay: dhaTarget.targetDisplay,
      saturatedFatPct: '7–10%',
      unsaturatedFatPct: '11–15%',
      transFatPct: '0–1%',
      cholesterolMaxMg: 300,
      note:
        maternalLipidExtraG > 0
          ? `Tỷ lệ ${lipidAmdrMin}–${lipidAmdrMax}% tổng năng lượng (cộng thêm +${maternalLipidExtraG} g/ngày theo ${classification.physiologicalLabel}); lipid động vật ≤ 60%.`
          : `Tỷ lệ ${lipidAmdrMin}–${lipidAmdrMax}% tổng năng lượng theo WHO 2023 & VDD 2025; tỷ lệ lipid động vật ≤ 60%, cholesterol < 300 mg/ngày.`,
    },
    glucid: {
      amdrMinPct: glucidAmdrMin,
      amdrMaxPct: glucidAmdrMax,
      suggestedPct: suggestedGlucidPct,
      suggestedGrams: suggestedGlucidGrams,
      note: 'Glucid phức hợp (gạo, ngũ cốc nguyên hạt, khoai củ) nên chiếm ≥ 70% tổng lượng bột đường.',
    },
    fiber: {
      minGrams: fiberMinGrams,
      note: `Khuyến nghị VDD 2025 (Bảng 12) cho nhóm ${classification.ageBracketLabel}: > ${fiberMinGrams} g/ngày.`,
    },
    freeSugars: {
      max10PctGrams,
      ideal5PctGrams,
    },
    water: {
      mlPerKg,
      recommendedMl,
      formulaNote,
    },
    applicableMacroOverride,
  };
}

// ============================================================================
// 4. VITAMINS & MINERALS PERSONALIZED TARGETS (VDD 2025 — ALL 24 + 5)
// ============================================================================

export function buildVdd2025MicronutrientTargets(
  classification: Vdd2025ProfileClassification,
  options: {
    ironBioavailability: Vdd2025IronBioavailability;
    zincAbsorption: Vdd2025ZincAbsorption;
    missingVddTargetIds?: MicronutrientId[];
  },
  profileAge?: number,
  profileWeightKg?: number
): {
  tracked: Record<MicronutrientId, Vdd2025MicronutrientTarget>;
  additional: Vdd2025MicronutrientTarget[];
} {
  const { ageBracketId: b, sex, physiologicalGroup: phys, pregnancyTrimester: tri } = classification;
  const isPreg = phys === 'pregnant';
  const isLact = phys === 'breastfeeding';
  const ironHigh = options.ironBioavailability === '15';
  const exactAge = typeof profileAge === 'number' && Number.isFinite(profileAge) ? Math.floor(profileAge) : 28;
  const safeWeightKg =
    typeof profileWeightKg === 'number' && Number.isFinite(profileWeightKg) && profileWeightKg > 0
      ? profileWeightKg
      : 60;

  // Helper for sex-keyed lookup
  const pickSex = <T,>(pair: { male: T; female: T }): T => pair[sex];

  // --- VITAMIN A (µg RAE) — Bảng 26 ---
  const vitABase: Record<Vdd2025AgeBracketId, { male: number; female: number; ul: number }> = {
    '3_5': { male: 500, female: 400, ul: 700 },
    '6_7': { male: 450, female: 400, ul: 900 },
    '8_9': { male: 500, female: 500, ul: 1200 },
    '10_11': { male: 600, female: 600, ul: 1500 },
    '12_14': { male: 800, female: 700, ul: 2100 },
    '15_17': { male: 900, female: 650, ul: 2600 },
    '18_29': { male: 850, female: 650, ul: 2700 },
    '30_49': { male: 900, female: 650, ul: 2700 },
    '50_64': { male: 850, female: 700, ul: 2700 },
    '65_74': { male: 850, female: 700, ul: 2700 },
    '75_plus': { male: 800, female: 650, ul: 2700 },
  };
  const vitAVal =
    (isPreg || isLact ? vitABase[b].female : vitABase[b][sex]) +
    (isPreg ? (tri === 3 ? 80 : 0) : isLact ? 450 : 0);
  const vitAUl = isPreg || isLact ? null : vitABase[b].ul;

  // --- VITAMIN C (mg) — Bảng 39 ---
  const vitCBase: Record<Vdd2025AgeBracketId, { male: number; female: number }> = {
    '3_5': { male: 50, female: 40 },
    '6_7': { male: 60, female: 60 },
    '8_9': { male: 70, female: 70 },
    '10_11': { male: 85, female: 80 },
    '12_14': { male: 100, female: 100 },
    '15_17': { male: 100, female: 115 },
    '18_29': { male: 100, female: 100 },
    '30_49': { male: 100, female: 100 },
    '50_64': { male: 100, female: 100 },
    '65_74': { male: 100, female: 100 },
    '75_plus': { male: 100, female: 100 },
  };
  const vitCVal =
    (isPreg || isLact ? vitCBase[b].female : vitCBase[b][sex]) + (isPreg ? 10 : isLact ? 45 : 0);

  // --- VITAMIN D (µg) — Bảng 27–28 ---
  const vitDVal = b === '75_plus' && !isPreg && !isLact ? 20 : 15;
  // Bảng 27: 3–7 tuổi UL = 3.000 IU (75 µg); >= 8 tuổi UL = 4.000 IU (100 µg)
  const vitDUl = b === '3_5' || b === '6_7' ? 75 : 100;

  // --- VITAMIN E (mg α-TE) — Bảng 29 ---
  const vitEBase: Record<
    Vdd2025AgeBracketId,
    { male: number; female: number; ulMale: number; ulFemale: number }
  > = {
    '3_5': { male: 4.0, female: 4.0, ulMale: 200, ulFemale: 200 },
    '6_7': { male: 5.0, female: 5.0, ulMale: 300, ulFemale: 300 },
    '8_9': { male: 5.0, female: 5.0, ulMale: 350, ulFemale: 350 },
    '10_11': { male: 5.5, female: 5.5, ulMale: 450, ulFemale: 450 },
    '12_14': { male: 6.5, female: 6.0, ulMale: 650, ulFemale: 600 },
    '15_17': { male: 7.0, female: 5.5, ulMale: 750, ulFemale: 650 },
    '18_29': { male: 6.0, female: 5.0, ulMale: 850, ulFemale: 650 },
    '30_49': { male: 6.0, female: 5.5, ulMale: 900, ulFemale: 700 },
    '50_64': { male: 7.0, female: 6.0, ulMale: 850, ulFemale: 700 },
    '65_74': { male: 7.0, female: 6.5, ulMale: 850, ulFemale: 650 },
    '75_plus': { male: 6.5, female: 6.5, ulMale: 750, ulFemale: 650 },
  };
  const vitEVal = isPreg ? 6.5 : isLact ? 7.0 : vitEBase[b][sex];
  const vitEUl = isPreg || isLact ? null : sex === 'male' ? vitEBase[b].ulMale : vitEBase[b].ulFemale;

  // --- VITAMIN K (µg) — Bảng 30 ---
  const vitKBase: Record<Vdd2025AgeBracketId, { male: number; female: number }> = {
    '3_5': { male: 60, female: 70 },
    '6_7': { male: 80, female: 90 },
    '8_9': { male: 90, female: 110 },
    '10_11': { male: 110, female: 140 },
    '12_14': { male: 140, female: 170 },
    '15_17': { male: 160, female: 150 },
    '18_29': { male: 150, female: 150 },
    '30_49': { male: 150, female: 150 },
    '50_64': { male: 150, female: 150 },
    '65_74': { male: 150, female: 150 },
    '75_plus': { male: 150, female: 150 },
  };
  const vitKVal = isPreg || isLact ? 150 : vitKBase[b][sex];

  // --- VITAMIN B1 (mg) — Bảng 31 ---
  const vitB1Base: Record<Vdd2025AgeBracketId, { male: number; female: number }> = {
    '3_5': { male: 0.7, female: 0.7 },
    '6_7': { male: 0.8, female: 0.8 },
    '8_9': { male: 1.0, female: 0.9 },
    '10_11': { male: 1.2, female: 1.1 },
    '12_14': { male: 1.4, female: 1.3 },
    '15_17': { male: 1.5, female: 1.2 },
    '18_29': { male: 1.4, female: 1.1 },
    '30_49': { male: 1.4, female: 1.1 },
    '50_64': { male: 1.3, female: 1.1 },
    '65_74': { male: 1.3, female: 1.0 },
    '75_plus': { male: 1.2, female: 1.0 },
  };
  const vitB1Val =
    Math.round(
      ((isPreg || isLact ? vitB1Base[b].female : vitB1Base[b][sex]) + (isPreg || isLact ? 0.2 : 0)) *
        10
    ) / 10;

  // --- VITAMIN B2 (mg) — Bảng 32 ---
  const vitB2Base: Record<Vdd2025AgeBracketId, { male: number; female: number }> = {
    '3_5': { male: 0.8, female: 0.8 },
    '6_7': { male: 0.9, female: 0.9 },
    '8_9': { male: 1.1, female: 1.0 },
    '10_11': { male: 1.4, female: 1.3 },
    '12_14': { male: 1.6, female: 1.4 },
    '15_17': { male: 1.7, female: 1.4 },
    '18_29': { male: 1.6, female: 1.2 },
    '30_49': { male: 1.6, female: 1.2 },
    '50_64': { male: 1.5, female: 1.2 },
    '65_74': { male: 1.5, female: 1.2 },
    '75_plus': { male: 1.3, female: 1.0 },
  };
  const vitB2Val =
    Math.round(
      ((isPreg || isLact ? vitB2Base[b].female : vitB2Base[b][sex]) +
        (isPreg ? 0.3 : isLact ? 0.6 : 0)) *
        10
    ) / 10;

  // --- VITAMIN B3 / Niacin (mg NE) — Bảng 33 ---
  const vitB3Base: Record<Vdd2025AgeBracketId, { male: number; female: number; ul: number }> = {
    '3_5': { male: 8, female: 8, ul: 10 },
    '6_7': { male: 8, female: 8, ul: 15 },
    '8_9': { male: 12, female: 12, ul: 15 },
    '10_11': { male: 12, female: 12, ul: 20 },
    '12_14': { male: 12, female: 12, ul: 20 },
    '15_17': { male: 16, female: 14, ul: 30 },
    '18_29': { male: 16, female: 14, ul: 35 },
    '30_49': { male: 16, female: 14, ul: 35 },
    '50_64': { male: 16, female: 14, ul: 35 },
    '65_74': { male: 16, female: 14, ul: 35 },
    '75_plus': { male: 16, female: 14, ul: 35 },
  };
  const vitB3Val = isPreg ? 18 : isLact ? 17 : vitB3Base[b][sex];
  const vitB3Ul = isPreg || isLact ? 35 : vitB3Base[b].ul;

  // --- VITAMIN B5 (mg) — Bảng 34 (1–3t: 2; 4–6t: 3; 7–9t: 4; >=10t: 5) ---
  const vitB5Val = isPreg
    ? 6
    : isLact
    ? 7
    : exactAge <= 3
    ? 2
    : exactAge <= 6
    ? 3
    : exactAge <= 9
    ? 4
    : 5;

  // --- VITAMIN B6 (mg) — Bảng 35 ---
  const vitB6Base: Record<
    Vdd2025AgeBracketId,
    { male: number; female: number; ulMale: number; ulFemale: number }
  > = {
    '3_5': { male: 0.5, female: 0.5, ulMale: 40, ulFemale: 40 },
    '6_7': { male: 0.8, female: 0.8, ulMale: 40, ulFemale: 40 },
    '8_9': { male: 1.0, female: 1.0, ulMale: 50, ulFemale: 50 },
    '10_11': { male: 1.0, female: 1.0, ulMale: 60, ulFemale: 60 },
    '12_14': { male: 1.4, female: 1.1, ulMale: 60, ulFemale: 80 },
    '15_17': { male: 1.3, female: 1.2, ulMale: 80, ulFemale: 100 },
    '18_29': { male: 1.3, female: 1.3, ulMale: 100, ulFemale: 100 },
    '30_49': { male: 1.3, female: 1.3, ulMale: 100, ulFemale: 100 },
    '50_64': { male: 1.7, female: 1.5, ulMale: 100, ulFemale: 100 },
    '65_74': { male: 1.7, female: 1.5, ulMale: 100, ulFemale: 100 },
    '75_plus': { male: 1.7, female: 1.5, ulMale: 100, ulFemale: 100 },
  };
  const vitB6Val = isPreg ? 1.9 : isLact ? 2.0 : vitB6Base[b][sex];
  const vitB6Ul = isPreg ? 80 : isLact ? 100 : sex === 'male' ? vitB6Base[b].ulMale : vitB6Base[b].ulFemale;

  // --- BIOTIN / B7 (µg) — Bảng 36 ---
  const vitB7Val =
    isPreg || isLact
      ? 50
      : b === '3_5'
      ? 20
      : b === '6_7' || b === '8_9'
      ? 30
      : b === '10_11'
      ? 40
      : b === '15_17'
      ? 60
      : 50;

  // --- FOLATE / B9 (µg) — Bảng 37 ---
  const vitB9BaseVal =
    b === '3_5' ? 110 : b === '6_7' ? 140 : b === '8_9' ? 160 : b === '10_11' ? 190 : 240;
  const vitB9Val = isPreg ? vitB9BaseVal + 240 : isLact ? vitB9BaseVal + 100 : vitB9BaseVal;

  // --- VITAMIN B12 (µg) — Bảng 38 ---
  const vitB12Val = isPreg
    ? 2.8
    : isLact
    ? 3.2
    : b === '3_5'
    ? 1.1
    : b === '6_7'
    ? 1.3
    : b === '8_9'
    ? 1.9
    : 2.4;

  // --- CANXI (mg) — Bảng 13 ---
  const caBase: Record<Vdd2025AgeBracketId, { male: number; female: number; ul: number }> = {
    '3_5': { male: 600, female: 600, ul: 2500 },
    '6_7': { male: 600, female: 600, ul: 2500 },
    '8_9': { male: 700, female: 700, ul: 2500 },
    '10_11': { male: 1000, female: 800, ul: 3000 },
    '12_14': { male: 1000, female: 800, ul: 3000 },
    '15_17': { male: 1000, female: 800, ul: 3000 },
    '18_29': { male: 800, female: 800, ul: 2500 },
    '30_49': { male: 800, female: 800, ul: 2500 },
    '50_64': { male: 800, female: 750, ul: 2000 },
    '65_74': { male: 800, female: 800, ul: 2000 },
    '75_plus': { male: 1000, female: 1000, ul: 2000 },
  };
  const caVal = isPreg ? 1200 : isLact ? 1300 : caBase[b][sex];
  const caUl = isPreg || isLact ? 2500 : caBase[b].ul;

  // --- PHOSPHO (mg) — Bảng 14 ---
  const pBase: Record<Vdd2025AgeBracketId, { male: number; female: number; ul: number }> = {
    '3_5': { male: 700, female: 700, ul: 3000 },
    '6_7': { male: 900, female: 800, ul: 3000 },
    '8_9': { male: 1000, female: 1000, ul: 3000 },
    '10_11': { male: 1100, female: 1000, ul: 4000 },
    '12_14': { male: 1200, female: 1000, ul: 4000 },
    '15_17': { male: 1200, female: 900, ul: 4000 },
    '18_29': { male: 1000, female: 800, ul: 3000 },
    '30_49': { male: 1000, female: 800, ul: 3000 },
    '50_64': { male: 1000, female: 800, ul: 3000 },
    '65_74': { male: 1000, female: 800, ul: 3000 },
    '75_plus': { male: 1000, female: 800, ul: 3000 },
  };
  const pVal = isPreg || isLact ? 800 : pBase[b][sex];
  const pUl = isPreg ? 3500 : isLact ? 4000 : pBase[b].ul;

  // --- MAGIÊ (mg) — Bảng 15 ---
  const mgBase: Record<Vdd2025AgeBracketId, { male: number; female: number }> = {
    '3_5': { male: 100, female: 100 },
    '6_7': { male: 130, female: 130 },
    '8_9': { male: 170, female: 160 },
    '10_11': { male: 210, female: 220 },
    '12_14': { male: 290, female: 290 },
    '15_17': { male: 360, female: 310 },
    '18_29': { male: 340, female: 270 },
    '30_49': { male: 370, female: 290 },
    '50_64': { male: 370, female: 290 },
    '65_74': { male: 350, female: 280 },
    '75_plus': { male: 320, female: 260 },
  };
  const mgVal =
    (isPreg || isLact ? mgBase[b].female : mgBase[b][sex]) + (isPreg ? 40 : 0);

  // --- SẮT (mg) — Bảng 16 (SHK 10% trung bình / 15% cao) ---
  const feBase: Record<
    Vdd2025AgeBracketId,
    { male10: number; male15: number; female10: number; female15: number; ul: number }
  > = {
    '3_5': { male10: 5.5, male15: 3.6, female10: 5.4, female15: 3.6, ul: 40 },
    '6_7': { male10: 7.2, male15: 4.8, female10: 7.1, female15: 4.7, ul: 40 },
    '8_9': { male10: 8.9, male15: 5.9, female10: 8.9, female15: 5.9, ul: 40 },
    '10_11': { male10: 11.3, male15: 7.5, female10: 10.5, female15: 7.0, ul: 40 },
    '12_14': { male10: 15.3, male15: 10.2, female10: 14.0, female15: 9.3, ul: 40 },
    '15_17': { male10: 17.5, male15: 11.6, female10: 29.7, female15: 19.8, ul: 45 },
    '18_29': { male10: 11.9, male15: 7.9, female10: 26.1, female15: 17.4, ul: 45 },
    '30_49': { male10: 11.9, male15: 7.9, female10: 26.1, female15: 17.4, ul: 45 },
    '50_64': { male10: 11.9, male15: 7.9, female10: 10.0, female15: 6.7, ul: 45 },
    '65_74': { male10: 11.0, male15: 7.3, female10: 9.4, female15: 6.3, ul: 45 },
    '75_plus': { male10: 11.0, male15: 7.3, female10: 9.4, female15: 6.3, ul: 45 },
  };
  let feVal: number;
  if (isPreg) {
    // Nền nữ 18–49t + 15 (10%) / + 10 (15%) theo Bảng 16
    feVal = ironHigh ? 27.4 : 41.1;
  } else if (isLact) {
    // Cho con bú chưa có kinh nguyệt trở lại (13,3 / 8,9); ghi chú có kinh trở lại là 26,1 / 17,4
    feVal = ironHigh ? 8.9 : 13.3;
  } else {
    feVal =
      sex === 'male'
        ? ironHigh
          ? feBase[b].male15
          : feBase[b].male10
        : ironHigh
        ? feBase[b].female15
        : feBase[b].female10;
  }
  const feUl = isPreg || isLact ? 45 : feBase[b].ul;

  // --- KẼM (mg) — Bảng 17–18 (Hấp thu kém 15% / vừa 30% [mặc định VN] / tốt 50%) ---
  const znBase: Record<
    Vdd2025AgeBracketId,
    {
      male: { low: number; medium: number; high: number; ul: number };
      female: { low: number; medium: number; high: number; ul: number };
    }
  > = {
    '3_5': {
      male: { low: 9.6, medium: 4.8, high: 2.9, ul: 23 },
      female: { low: 9.6, medium: 4.8, high: 2.9, ul: 23 },
    },
    '6_7': {
      male: { low: 11.2, medium: 5.6, high: 3.3, ul: 28 },
      female: { low: 11.2, medium: 5.6, high: 3.3, ul: 28 },
    },
    '8_9': {
      male: { low: 12.0, medium: 6.0, high: 3.3, ul: 28 },
      female: { low: 11.2, medium: 5.6, high: 3.3, ul: 28 },
    },
    '10_11': {
      male: { low: 17.2, medium: 8.6, high: 5.2, ul: 34 },
      female: { low: 14.4, medium: 7.2, high: 4.3, ul: 32 },
    },
    '12_14': {
      male: { low: 18, medium: 9.0, high: 6.4, ul: 40 },
      female: { low: 16, medium: 8.0, high: 4.8, ul: 36 },
    },
    '15_17': {
      male: { low: 20, medium: 10.0, high: 6.0, ul: 48 },
      female: { low: 16, medium: 8.0, high: 4.8, ul: 38 },
    },
    '18_29': {
      male: { low: 20, medium: 10.0, high: 6.0, ul: 45 },
      female: { low: 16, medium: 8.0, high: 4.8, ul: 35 },
    },
    '30_49': {
      male: { low: 20, medium: 10.0, high: 6.0, ul: 45 },
      female: { low: 16, medium: 8.0, high: 4.8, ul: 35 },
    },
    '50_64': {
      male: { low: 20, medium: 10.0, high: 6.0, ul: 45 },
      female: { low: 16, medium: 8.0, high: 4.8, ul: 35 },
    },
    '65_74': {
      male: { low: 18, medium: 9.0, high: 5.4, ul: 45 },
      female: { low: 14, medium: 7.0, high: 4.2, ul: 35 },
    },
    '75_plus': {
      male: { low: 18, medium: 9.0, high: 5.4, ul: 45 },
      female: { low: 14, medium: 7.0, high: 4.2, ul: 35 },
    },
  };
  const znAbs = options.zincAbsorption;
  const znVal = isPreg
    ? znAbs === 'low'
      ? 20
      : znAbs === 'high'
      ? 6
      : 10
    : isLact
    ? znAbs === 'low'
      ? 22
      : znAbs === 'high'
      ? 6.6
      : 11
    : znBase[b][sex][znAbs];
  const znUl = isPreg || isLact ? 35 : znBase[b][sex].ul;

  // --- KALI (mg) — Bảng 44 ---
  const kBase: Record<
    Vdd2025AgeBracketId,
    { maleAi: number; maleDg: number; femaleAi: number; femaleDg: number }
  > = {
    '3_5': { maleAi: 1000, maleDg: 1400, femaleAi: 1000, femaleDg: 1400 },
    '6_7': { maleAi: 1300, maleDg: 1800, femaleAi: 1200, femaleDg: 1800 },
    '8_9': { maleAi: 1500, maleDg: 2000, femaleAi: 1500, femaleDg: 2000 },
    '10_11': { maleAi: 1800, maleDg: 2200, femaleAi: 1800, femaleDg: 2000 },
    '12_14': { maleAi: 2300, maleDg: 2400, femaleAi: 1900, femaleDg: 2400 },
    '15_17': { maleAi: 2700, maleDg: 3000, femaleAi: 2000, femaleDg: 2600 },
    '18_29': { maleAi: 2500, maleDg: 3000, femaleAi: 2000, femaleDg: 2600 },
    '30_49': { maleAi: 2500, maleDg: 3000, femaleAi: 2000, femaleDg: 2600 },
    '50_64': { maleAi: 2500, maleDg: 3000, femaleAi: 2000, femaleDg: 2600 },
    '65_74': { maleAi: 2500, maleDg: 3000, femaleAi: 2000, femaleDg: 2600 },
    '75_plus': { maleAi: 2500, maleDg: 3000, femaleAi: 2000, femaleDg: 2600 },
  };
  const kAi = isPreg || isLact ? 2000 : sex === 'male' ? kBase[b].maleAi : kBase[b].femaleAi;
  const kDg = isPreg || isLact ? 2600 : sex === 'male' ? kBase[b].maleDg : kBase[b].femaleDg;

  // --- I-ỐT (µg) — Bảng 19 ---
  const iVal = isPreg
    ? 220
    : isLact
    ? 250
    : b === '3_5' || b === '6_7'
    ? 90
    : b === '8_9' || b === '10_11' || b === '12_14'
    ? 120
    : 150;
  const iUl =
    isPreg || isLact
      ? 1100
      : b === '3_5'
      ? 350
      : b === '6_7'
      ? 500
      : b === '8_9' || b === '10_11' || b === '12_14'
      ? 600
      : b === '15_17'
      ? 900
      : 1100;

  // --- SELEN (µg) — Bảng 20 ---
  const seBase: Record<
    Vdd2025AgeBracketId,
    { male: number; female: number; ulMale: number; ulFemale: number }
  > = {
    '3_5': { male: 20, female: 20, ulMale: 100, ulFemale: 100 },
    '6_7': { male: 22, female: 22, ulMale: 150, ulFemale: 150 },
    '8_9': { male: 22, female: 22, ulMale: 200, ulFemale: 200 },
    '10_11': { male: 32, female: 26, ulMale: 250, ulFemale: 250 },
    '12_14': { male: 32, female: 26, ulMale: 350, ulFemale: 300 },
    '15_17': { male: 32, female: 26, ulMale: 400, ulFemale: 350 },
    '18_29': { male: 34, female: 26, ulMale: 450, ulFemale: 350 },
    '30_49': { male: 34, female: 26, ulMale: 450, ulFemale: 350 },
    '50_64': { male: 34, female: 26, ulMale: 450, ulFemale: 350 },
    '65_74': { male: 33, female: 25, ulMale: 450, ulFemale: 350 },
    '75_plus': { male: 33, female: 25, ulMale: 400, ulFemale: 350 },
  };
  const seVal = isPreg
    ? tri === 1
      ? 26
      : tri === 2
      ? 28
      : 30
    : isLact
    ? 35
    : seBase[b][sex];
  const seUl = isPreg || isLact ? 400 : sex === 'male' ? seBase[b].ulMale : seBase[b].ulFemale;

  // --- ĐỒNG (µg) — Bảng 21 ---
  const cuVal = isPreg
    ? 1000
    : isLact
    ? 1300
    : b === '3_5' || b === '6_7'
    ? 440
    : b === '8_9' || b === '10_11' || b === '12_14'
    ? 700
    : b === '15_17'
    ? 890
    : 900;
  const cuUl =
    isPreg || isLact
      ? 10000
      : b === '3_5' || b === '6_7' || b === '8_9'
      ? 3000
      : b === '10_11' || b === '12_14'
      ? 5000
      : b === '15_17'
      ? 8000
      : 10000;

  // --- MANGAN (mg) — Bảng 23 ---
  const mnBase: Record<Vdd2025AgeBracketId, { male: number; female: number; ul: number }> = {
    '3_5': { male: 1.5, female: 1.5, ul: 3 },
    '6_7': { male: 1.5, female: 1.5, ul: 3 },
    '8_9': { male: 1.9, female: 1.6, ul: 6 },
    '10_11': { male: 1.9, female: 1.6, ul: 6 },
    '12_14': { male: 1.9, female: 1.6, ul: 6 },
    '15_17': { male: 2.2, female: 1.6, ul: 9 },
    '18_29': { male: 2.3, female: 1.8, ul: 11 },
    '30_49': { male: 2.3, female: 1.8, ul: 11 },
    '50_64': { male: 2.3, female: 1.8, ul: 11 },
    '65_74': { male: 2.3, female: 1.8, ul: 11 },
    '75_plus': { male: 2.3, female: 1.8, ul: 11 },
  };
  const mnVal = isPreg ? 2.0 : isLact ? 2.6 : mnBase[b][sex];
  const mnUl = isPreg || isLact ? 11 : mnBase[b].ul;

  const tracked: Record<MicronutrientId, Vdd2025MicronutrientTarget> = {
    vitamin_a: {
      id: 'vitamin_a',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_a.labelVi,
      group: 'vitamin',
      unit: 'µg RAE',
      kind: 'RDA',
      targetValue: vitAVal,
      ulValue: vitAUl,
      ulScope: 'preformed_retinol_only',
      ulApplicableToTotalDiet: false,
      codexNrv: '800 µg RAE',
      tableRef: 'Bảng 26 (tr. 92)',
      note: isPreg
        ? 'Mang thai 3 tháng đầu/giữa +0, 3 tháng cuối +80 µg RAE.'
        : isLact
        ? 'Phụ nữ cho con bú cộng thêm +450 µg RAE.'
        : 'Đơn vị µg RAE; UL áp dụng cho retinol tiền chất.',
    },
    vitamin_c: {
      id: 'vitamin_c',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_c.labelVi,
      group: 'vitamin',
      unit: 'mg',
      kind: 'RDA',
      targetValue: vitCVal,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '100 mg',
      tableRef: 'Bảng 39 (tr. 139)',
      note: 'Hỗ trợ hấp thu sắt không hem từ thực phẩm thực vật.',
    },
    vitamin_d: {
      id: 'vitamin_d',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_d.labelVi,
      group: 'vitamin',
      unit: 'µg',
      kind: 'RDA',
      targetValue: vitDVal,
      ulValue: vitDUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: '5–15 µg',
      tableRef: 'Bảng 27–28 (tr. 96–97)',
      note:
        b === '3_5' || b === '6_7'
          ? '1 µg = 40 IU; UL 3–7 tuổi = 3.000 IU (75 µg/ngày).'
          : '1 µg = 40 IU; UL ≥ 8 tuổi = 4.000 IU (100 µg/ngày).',
    },
    vitamin_e: {
      id: 'vitamin_e',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_e.labelVi,
      group: 'vitamin',
      unit: 'mg',
      kind: 'AI',
      targetValue: vitEVal,
      ulValue: vitEUl,
      ulScope: 'supplements_only',
      ulApplicableToTotalDiet: false,
      codexNrv: '9,0 mg',
      tableRef: 'Bảng 29 (tr. 101)',
      note: 'Tính theo mg α-TE (AI theo Nhật Bản 2020); dưới AI không suy ra thiếu hụt.',
    },
    vitamin_k: {
      id: 'vitamin_k',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_k.labelVi,
      group: 'vitamin',
      unit: 'µg',
      kind: 'AI',
      targetValue: vitKVal,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '60 µg',
      tableRef: 'Bảng 30 (tr. 105–106)',
      note: 'Không có độc tính từ thực phẩm; VDD khuyên không bổ sung quá 160% NCKN.',
    },
    vitamin_b1: {
      id: 'vitamin_b1',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_b1.labelVi,
      group: 'vitamin',
      unit: 'mg',
      kind: 'RDA',
      targetValue: vitB1Val,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '1,2 mg',
      tableRef: 'Bảng 31 (tr. 109)',
      note: 'Tính theo thiamin chloride hydrochloride ở mức hoạt động thể lực vừa.',
    },
    vitamin_b2: {
      id: 'vitamin_b2',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_b2.labelVi,
      group: 'vitamin',
      unit: 'mg',
      kind: 'RDA',
      targetValue: vitB2Val,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '1,2 mg',
      tableRef: 'Bảng 32 (tr. 112–113)',
      note: 'Chưa xác định UL gây độc cho Vitamin B2.',
    },
    vitamin_b3: {
      id: 'vitamin_b3',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_b3.labelVi,
      group: 'vitamin',
      unit: 'mg NE',
      kind: 'RDA',
      targetValue: vitB3Val,
      ulValue: vitB3Ul,
      ulScope: 'supplements_and_fortified_only',
      ulApplicableToTotalDiet: false,
      codexNrv: '15 mg NE',
      tableRef: 'Bảng 33 (tr. 116)',
      note: 'NE = niacin + 1/60 tryptophan; UL tính theo axit nicotinic bổ sung.',
    },
    vitamin_b5: {
      id: 'vitamin_b5',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_b5.labelVi,
      group: 'vitamin',
      unit: 'mg',
      kind: 'RDA',
      targetValue: vitB5Val,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '5,0 mg',
      tableRef: 'Bảng 34 (tr. 119–120)',
      note: 'Axit pantothenic không có độc tính; chưa thiết lập UL.',
    },
    vitamin_b6: {
      id: 'vitamin_b6',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_b6.labelVi,
      group: 'vitamin',
      unit: 'mg',
      kind: 'RDA',
      targetValue: vitB6Val,
      ulValue: vitB6Ul,
      ulScope: 'supplements_only',
      ulApplicableToTotalDiet: false,
      codexNrv: '1,3 mg',
      tableRef: 'Bảng 35 (tr. 123–124)',
      note: 'Không có UL cho Vitamin B6 tự nhiên từ thực phẩm; UL chỉ áp dụng cho viên bổ sung pyridoxine.',
    },
    vitamin_b7: {
      id: 'vitamin_b7',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_b7.labelVi,
      group: 'vitamin',
      unit: 'µg',
      kind: 'AI',
      targetValue: vitB7Val,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '30 µg',
      tableRef: 'Bảng 36 (tr. 127)',
      note: 'Mức AI theo Nhật Bản 2020; USDA SR Legacy hiện chưa có dữ liệu Biotin cho thực phẩm.',
    },
    vitamin_b9: {
      id: 'vitamin_b9',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_b9.labelVi,
      group: 'vitamin',
      unit: 'µg DFE',
      kind: 'RDA',
      targetValue: vitB9Val,
      ulValue: null,
      ulScope: 'supplements_and_fortified_only',
      ulApplicableToTotalDiet: false,
      codexNrv: '400 µg DFE',
      tableRef: 'Bảng 37 (tr. 131–132)',
      note: isPreg
        ? 'Nền 240 + 240 µg/ngày (giai đoạn giữa & cuối); phụ nữ chuẩn bị mang thai / thai sớm khuyến nghị bổ sung 400 µg/ngày phòng dị tật ống thần kinh.'
        : 'Tính theo lượng folate từ thực phẩm thông thường (Bảng 37 VDD 2025).',
    },
    vitamin_b12: {
      id: 'vitamin_b12',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.vitamin_b12.labelVi,
      group: 'vitamin',
      unit: 'µg',
      kind: 'RDA',
      targetValue: vitB12Val,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '2,4 µg',
      tableRef: 'Bảng 38 (tr. 135–136)',
      note: 'Tính theo cyanocobalamin; chủ yếu có trong thực phẩm nguồn gốc động vật.',
    },
    calcium: {
      id: 'calcium',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.calcium.labelVi,
      group: 'mineral',
      unit: 'mg',
      kind: 'RDA',
      targetValue: caVal,
      ulValue: caUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: '—',
      tableRef: 'Bảng 13 (tr. 43–44)',
      note: 'Khuyến nghị tỷ số Canxi/Phospho tối ưu trong khẩu phần từ 1–1,5.',
    },
    iron: {
      id: 'iron',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.iron.labelVi,
      group: 'mineral',
      unit: 'mg',
      kind: 'RDA',
      targetValue: feVal,
      ulValue: feUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: ironHigh ? '14 mg (15%)' : '22 mg (10%)',
      tableRef: 'Bảng 16 (tr. 55–56)',
      note: isPreg
        ? `Khẩu phần sinh khả dụng sắt ${ironHigh ? 'cao 15% (+10 mg)' : 'trung bình 10% (+15 mg)'}; khuyến nghị bổ sung viên sắt suốt thai kỳ theo hướng dẫn bác sĩ.`
        : isLact
        ? `Áp dụng mức chưa có kinh nguyệt trở lại (SHK ${ironHigh ? '15%' : '10%'}); nếu đã có kinh trở lại dùng mức ${ironHigh ? '17,4' : '26,1'} mg/ngày.`
        : `Áp dụng khẩu phần có giá trị sinh học sắt ${ironHigh ? 'cao 15% (thịt/cá > 90 g hoặc Vit C > 75 mg/ngày)' : 'trung bình 10% (thịt/cá 30–90 g hoặc Vit C 25–75 mg/ngày)'}.`,
    },
    magnesium: {
      id: 'magnesium',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.magnesium.labelVi,
      group: 'mineral',
      unit: 'mg',
      kind: 'RDA',
      targetValue: mgVal,
      ulValue: exactAge < 18 ? Math.round(safeWeightKg * 5) : 350,
      ulScope: 'supplements_only',
      ulApplicableToTotalDiet: false,
      codexNrv: '310 mg',
      tableRef: 'Bảng 15 (tr. 49–50)',
      note:
        exactAge < 18
          ? `UL trẻ em = 5 mg/kg cân nặng (~${Math.round(safeWeightKg * 5)} mg/ngày), chỉ áp dụng cho nguồn bổ sung ngoài thực phẩm thông thường.`
          : 'UL 350 mg chỉ áp dụng cho nguồn bổ sung ngoài thực phẩm thông thường.',
    },
    zinc: {
      id: 'zinc',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.zinc.labelVi,
      group: 'mineral',
      unit: 'mg',
      kind: 'RDA',
      targetValue: znVal,
      ulValue: znUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: '11 mg (30%)',
      tableRef: 'Bảng 17–18 (tr. 61–64)',
      note: `Mức hấp thu ${znAbs === 'medium' ? 'vừa 30% (phù hợp khẩu phần VN)' : znAbs === 'high' ? 'tốt 50% (nhiều đạm động vật/cá)' : 'kém 15% (chủ yếu ngũ cốc/đậu giàu phytate)'}.`,
    },
    potassium: {
      id: 'potassium',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.potassium.labelVi,
      group: 'mineral',
      unit: 'mg',
      kind: 'AI',
      targetValue: kAi,
      dgValue: kDg,
      dgLabel: `Mục tiêu dự phòng (DG): ≥ ${kDg.toLocaleString('vi-VN')} mg/ngày`,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '—',
      tableRef: 'Bảng 44 (tr. 151–152)',
      note: `Mức tiêu thụ đủ AI = ${kAi.toLocaleString('vi-VN')} mg; mục tiêu chế độ ăn phòng tăng huyết áp DG ≥ ${kDg.toLocaleString('vi-VN')} mg (người có chức năng thận bình thường).`,
    },
    sodium: {
      id: 'sodium',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.sodium.labelVi,
      group: 'mineral',
      unit: 'mg',
      kind: 'GUIDELINE_LIMIT',
      targetValue: b === '3_5' ? 1400 : b === '6_7' ? 1800 : 2000,
      dgValue: b === '3_5' ? 1400 : b === '6_7' ? 1800 : 2000,
      dgLabel:
        b === '3_5'
          ? 'Mục tiêu chế độ ăn (DG): < 1.400 mg/ngày (< 3,5 g muối)'
          : b === '6_7'
          ? 'Mục tiêu chế độ ăn (DG): < 1.800 mg/ngày (< 4,5 g muối)'
          : 'Mục tiêu chế độ ăn (DG): < 2.000 mg/ngày (< 5 g muối)',
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '—',
      tableRef: 'Bảng 43 (tr. 149)',
      note:
        b === '3_5' || b === '6_7'
          ? 'Giới hạn trên phòng bệnh tim mạch/tăng huyết áp theo tuổi (KHÔNG phải mục tiêu cần ăn đủ; quy đổi từ giới hạn muối ăn Bảng 43 VDD 2025).'
          : 'Giới hạn trên phòng bệnh tim mạch/tăng huyết áp (KHÔNG phải mục tiêu cần ăn đủ). Nhu cầu tối thiểu người lớn AI = 600 mg/ngày (1,5 g muối).',
    },
    phosphorus: {
      id: 'phosphorus',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.phosphorus.labelVi,
      group: 'mineral',
      unit: 'mg',
      kind: 'AI',
      targetValue: pVal,
      ulValue: pUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: '700 mg',
      tableRef: 'Bảng 14 (tr. 46–47)',
      note: 'Tính theo AI; nên cân đối tỷ số Ca/P từ 1–1,5.',
    },
    iodine: {
      id: 'iodine',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.iodine.labelVi,
      group: 'mineral',
      unit: 'µg',
      kind: 'RDA',
      targetValue: iVal,
      ulValue: iUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: '150 µg',
      tableRef: 'Bảng 19 (tr. 67)',
      note: 'Nên dùng muối i-ốt (20–40 ppm) trong giới hạn < 5 g muối/ngày; USDA SR Legacy chưa có dữ liệu I-ốt.',
    },
    selenium: {
      id: 'selenium',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.selenium.labelVi,
      group: 'mineral',
      unit: 'µg',
      kind: 'RDA',
      targetValue: seVal,
      ulValue: seUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: '60 µg',
      tableRef: 'Bảng 20 (tr. 70–71)',
      note: isLact
        ? '0–6 tháng cho con bú: 35 µg/ngày (7–11 tháng: 42 µg/ngày).'
        : 'Chống oxy hóa và hỗ trợ chuyển hóa hormone tuyến giáp.',
    },
    copper: {
      id: 'copper',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.copper.labelVi,
      group: 'mineral',
      unit: 'µg',
      kind: 'RDA',
      targetValue: cuVal,
      ulValue: cuUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: '900 µg',
      tableRef: 'Bảng 21 (tr. 74)',
      note: 'Đơn vị µg (900 µg = 0,9 mg).',
    },
    manganese: {
      id: 'manganese',
      trackedInDiary: true,
      labelVi: MICRONUTRIENT_DEFINITION_MAP.manganese.labelVi,
      group: 'mineral',
      unit: 'mg',
      kind: 'AI',
      targetValue: mnVal,
      ulValue: mnUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: '3 mg',
      tableRef: 'Bảng 23 (tr. 79–80)',
      note: 'Áp dụng mức tiêu thụ đủ (AI) theo IOM 2006.',
    },
  };

  // --- 5 ADDITIONAL VDD 2025 MICRONUTRIENTS (not in 24 USDA-tracked set) ---
  const cholineVal = isPreg
    ? 450
    : isLact
    ? 550
    : b === '3_5' || b === '6_7' || b === '8_9'
    ? 250
    : b === '10_11'
    ? 375
    : b === '12_14'
    ? pickSex({ male: 550, female: 400 })
    : pickSex({ male: 550, female: 425 });
  const cholineUl =
    isPreg || isLact
      ? 3500
      : b === '3_5' || b === '6_7' || b === '8_9'
      ? 1000
      : b === '10_11' || b === '12_14'
      ? 2000
      : b === '15_17'
      ? 3000
      : 3500;

  const crVal = isPreg
    ? 29
    : isLact
    ? 45
    : b === '3_5' || b === '6_7'
    ? 15
    : b === '8_9' || b === '10_11' || b === '12_14'
    ? pickSex({ male: 25, female: 21 })
    : b === '15_17'
    ? pickSex({ male: 35, female: 24 })
    : b === '18_29' || b === '30_49'
    ? pickSex({ male: 35, female: 25 })
    : pickSex({ male: 30, female: 20 });

  const flVal =
    isPreg || isLact
      ? 3
      : b === '3_5' || b === '6_7'
      ? 1
      : b === '8_9' || b === '10_11' || b === '12_14'
      ? 2
      : b === '15_17'
      ? 3
      : pickSex({ male: 4, female: 3 });
  const flUl = isPreg || isLact ? 10 : b === '3_5' || b === '6_7' ? 2.2 : 10;

  const moVal = isPreg
    ? 25
    : isLact
    ? 28
    : b === '3_5'
    ? 10
    : b === '6_7'
    ? 15
    : b === '8_9'
    ? pickSex({ male: 20, female: 15 })
    : b === '10_11'
    ? 20
    : b === '12_14'
    ? 25
    : b === '75_plus'
    ? 25
    : pickSex({ male: 30, female: 25 });
  const moUl =
    isPreg || isLact
      ? 600
      : b === '3_5'
      ? 100
      : b === '6_7'
      ? 200
      : b === '8_9' || b === '10_11'
      ? 250
      : b === '12_14'
      ? 400
      : b === '15_17'
      ? 500
      : pickSex({ male: 600, female: 500 });

  const clDg =
    b === '3_5'
      ? 1600
      : b === '6_7'
      ? 1900
      : b === '8_9'
      ? 2300
      : b === '10_11'
      ? 2800
      : 2900;

  const additional: Vdd2025MicronutrientTarget[] = [
    {
      id: 'choline',
      trackedInDiary: false,
      labelVi: 'Choline',
      group: 'vitamin',
      unit: 'mg',
      kind: 'AI',
      targetValue: cholineVal,
      ulValue: cholineUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: 'Chưa có',
      tableRef: 'Bảng 40 (tr. 143)',
      note: 'Hỗ trợ trí nhớ, màng tế bào và chức năng gan (nhiều trong trứng, gan, sữa, hạt).',
    },
    {
      id: 'chromium',
      trackedInDiary: false,
      labelVi: 'Crom (Cr)',
      group: 'mineral',
      unit: 'µg',
      kind: 'AI',
      targetValue: crVal,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: 'Chưa có',
      tableRef: 'Bảng 22 (tr. 77)',
      note: 'Hỗ trợ hoạt động insulin và dung nạp glucose.',
    },
    {
      id: 'fluoride',
      trackedInDiary: false,
      labelVi: 'Fluo (F)',
      group: 'mineral',
      unit: 'mg',
      kind: 'AI',
      targetValue: flVal,
      ulValue: flUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: 'Chưa có',
      tableRef: 'Bảng 24 (tr. 83–84)',
      note: 'Hỗ trợ bảo vệ men răng và xương.',
    },
    {
      id: 'molybdenum',
      trackedInDiary: false,
      labelVi: 'Molypden (Mo)',
      group: 'mineral',
      unit: 'µg',
      kind: 'RDA',
      targetValue: moVal,
      ulValue: moUl,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: true,
      codexNrv: '45 µg',
      tableRef: 'Bảng 25 (tr. 86–87)',
      note: 'Đồng yếu tố enzyme chuyển hóa axit amin lưu huỳnh.',
    },
    {
      id: 'chloride',
      trackedInDiary: false,
      labelVi: 'Clo (Cl)',
      group: 'mineral',
      unit: 'mg',
      kind: 'GUIDELINE_LIMIT',
      targetValue: clDg,
      dgValue: clDg,
      dgLabel: `Mục tiêu chế độ ăn (DG): < ${clDg.toLocaleString('vi-VN')} mg/ngày`,
      ulValue: null,
      ulScope: 'total_diet',
      ulApplicableToTotalDiet: false,
      codexNrv: '—',
      tableRef: 'Bảng 45 (tr. 153)',
      note:
        b === '3_5' ||
        b === '6_7' ||
        b === '8_9' ||
        b === '10_11' ||
        b === '12_14' ||
        b === '15_17'
          ? 'Giới hạn DG theo tuổi (tránh thừa muối/gia vị mặn).'
          : 'AI người lớn = 900 mg/ngày; mục tiêu chế độ ăn DG < 2.900 mg/ngày.',
    },
  ];

  const vddSourceRecord = DATA_SOURCE_MAP_V3['vdd_2025_book'];
  const vddSourceLabel = 'Viện Dinh dưỡng Quốc gia VN (VDD 2025)';
  const vddSourceVersion = vddSourceRecord?.version ?? 'Phiên bản năm 2025';
  const baseScope =
    phys === 'general'
      ? `${classification.ageBracketLabel} · ${classification.sexLabel}`
      : `${classification.physiologicalLabel} (nền ${classification.ageBracketLabel})`;
  const missingSet = new Set<MicronutrientId>(options.missingVddTargetIds ?? []);

  const formatUlScopeLabel = (scope: IntakeScope): string => {
    switch (scope) {
      case 'total_diet':
        return 'tổng khẩu phần';
      case 'preformed_retinol_only':
        return 'chỉ retinol tiền chất';
      case 'supplements_only':
        return 'chỉ nguồn bổ sung ngoài thực phẩm';
      case 'supplements_and_fortified_only':
        return 'chỉ dạng bổ sung / tăng cường';
      default:
        return 'tổng lượng nạp';
    }
  };

  for (const def of MICRONUTRIENT_DEFINITIONS) {
    const t = tracked[def.id];
    const extraScope =
      def.id === 'iron'
        ? ` · SHK sắt ${ironHigh ? '15%' : '10%'}`
        : def.id === 'zinc'
        ? ` · Hấp thu kẽm ${znAbs === 'high' ? '50%' : znAbs === 'low' ? '15%' : '30%'}`
        : '';

    t.sourceId = 'vdd_2025_book';
    t.sourceLabel = vddSourceLabel;
    t.sourceVersion = vddSourceVersion;
    t.sourceScope = `${baseScope}${extraScope}`;
    t.isFallbackSource = false;

    if (t.ulValue !== null) {
      t.ulSourceId = 'vdd_2025_book';
      t.ulSourceLabel = vddSourceLabel;
      t.ulSourceVersion = vddSourceVersion;
      t.ulSourceScope = `${baseScope} (${formatUlScopeLabel(t.ulScope)})`;
      t.isUlFallbackSource = false;
    } else if (exactAge >= 19) {
      // VDD 2025 does not define a numeric UL for this nutrient/condition (e.g. Vitamin C, Folate, maternal Vit A/E):
      // transparently attach NASEM DRI fallback UL with explicit source, version, and scope!
      const fallbackUl = resolveNutrientReferenceForProfile(def.id, exactAge, sex, 'ul');
      if (fallbackUl) {
        const fbSrc = DATA_SOURCE_MAP_V3[fallbackUl.sourceId];
        t.ulValue = fallbackUl.value;
        t.ulScope = fallbackUl.intakeScope;
        t.ulApplicableToTotalDiet = fallbackUl.intakeScope === 'total_diet';
        t.ulSourceId = fallbackUl.sourceId;
        t.ulSourceLabel = `${fbSrc?.organization ?? 'NASEM / IOM DRI'} (nguồn thay thế do VDD 2025 không đặt UL)`;
        t.ulSourceVersion = fbSrc?.version ?? 'DRI Summary Tables (1997–2019)';
        t.ulSourceScope = `Người trưởng thành ≥ 19 tuổi (${formatUlScopeLabel(fallbackUl.intakeScope)}) · ${fallbackUl.locator}`;
        t.isUlFallbackSource = true;
      }
    }

    // If a primary target is missing in VDD 2025 for a metric, resolve explicitly from NASEM/WHO fallback
    if (missingSet.has(def.id) && exactAge >= 19) {
      const fbPrimary = resolveNutrientReferenceForProfile(def.id, exactAge, sex, 'primary');
      if (fbPrimary) {
        const fbSrc = DATA_SOURCE_MAP_V3[fbPrimary.sourceId];
        t.targetValue = fbPrimary.value;
        t.kind = fbPrimary.kind;
        t.unit = fbPrimary.unit;
        t.tableRef = fbPrimary.locator;
        t.sourceId = fbPrimary.sourceId;
        t.sourceLabel = `${fbSrc?.title ?? 'NASEM DRI / WHO'} (nguồn thay thế)`;
        t.sourceVersion = fbSrc?.version ?? 'DRI Summary Tables (1997–2019)';
        t.sourceScope = `Nguồn thay thế do VDD 2025 thiếu dữ liệu chỉ số này · ${fbPrimary.assumptions}`;
        t.isFallbackSource = true;
        t.note = `VDD 2025 chưa có mốc phù hợp cho chỉ số này; đối chiếu tạm theo nguồn thay thế ${fbSrc?.organization ?? 'NASEM/WHO'} (${fbSrc?.version ?? ''}, ${fbPrimary.locator}).`;
      }
    }
  }

  for (const t of additional) {
    t.sourceId = 'vdd_2025_book';
    t.sourceLabel = vddSourceLabel;
    t.sourceVersion = vddSourceVersion;
    t.sourceScope = baseScope;
    t.isFallbackSource = false;
    if (t.ulValue !== null) {
      t.ulSourceId = 'vdd_2025_book';
      t.ulSourceLabel = vddSourceLabel;
      t.ulSourceVersion = vddSourceVersion;
      t.ulSourceScope = `${baseScope} (${formatUlScopeLabel(t.ulScope)})`;
      t.isUlFallbackSource = false;
    }
  }

  return { tracked, additional };
}

export function buildVdd2025ProfileRecommendations(
  profile: UserProfile,
  targetKcalOverride?: number | null,
  options?: Vdd2025ResolutionOptions
): Vdd2025ProfileRecommendations {
  const resolvedOptions = {
    ironBioavailability: options?.ironBioavailability ?? ('10' as Vdd2025IronBioavailability),
    zincAbsorption: options?.zincAbsorption ?? ('medium' as Vdd2025ZincAbsorption),
    ...(options?.missingVddTargetIds ? { missingVddTargetIds: options.missingVddTargetIds } : {}),
  };
  const classification = classifyProfileForVdd2025(profile);
  const macros = buildVdd2025MacroProposal(profile, classification, targetKcalOverride);
  const { tracked, additional } = buildVdd2025MicronutrientTargets(
    classification,
    resolvedOptions,
    profile.age,
    profile.weightKg
  );

  const essentialFattyAcids = buildVdd2025EssentialFattyAcidTargets(classification, profile.age);

  return {
    classification,
    options: resolvedOptions,
    macros,
    trackedMicronutrients: tracked,
    additionalMicronutrients: additional,
    essentialFattyAcids,
  };
}

/**
 * Converts personalized VDD 2025 targets (including transparent NASEM/WHO fallbacks where VDD 2025 lacks a value)
 * into a `DailyMicronutrientReferenceSnapshot` so Daily view, 7/30-day Period Report, Overview, and CSV
 * share the EXACT same reference engine and options (Iron bioavailability & Zinc absorption).
 */
export function buildVdd2025ReferenceSnapshotForProfile(
  profile: UserProfile,
  options?: Vdd2025ResolutionOptions
): DailyMicronutrientReferenceSnapshot {
  const safeAge = Number.isFinite(profile.age) ? profile.age : 28;
  const sex = profile.biologicalSex;
  const rec = buildVdd2025ProfileRecommendations(profile, null, options);
  const ironLabel = `Sắt SHK ${rec.options.ironBioavailability}%`;
  const zincLabel =
    rec.options.zincAbsorption === 'high'
      ? 'Kẽm hấp thu tốt 50%'
      : rec.options.zincAbsorption === 'low'
      ? 'Kẽm hấp thu kém 15%'
      : 'Kẽm hấp thu vừa 30%';

  if (profile.fluidOrElectrolyteRestriction) {
    const emptyRefs = {} as Record<MicronutrientId, MicronutrientTargetSnapshotEntry>;
    for (const def of MICRONUTRIENT_DEFINITIONS) {
      emptyRefs[def.id] = {
        nutrientId: def.id,
        target: null,
        ul: null,
        ulApplicableToTotalDiet: false,
      };
    }
    return {
      eligible: false,
      ineligibleReason:
        'Hồ sơ có chỉ định y tế hạn chế nước hoặc điện giải (natri/kali): tắt mốc tự động để tuân thủ chỉ định bác sĩ.',
      ageSnapshot: safeAge,
      sexSnapshot: sex,
      referenceSetVersion: `vdd-2025 (${ironLabel}, ${zincLabel}) · hạn chế dịch/điện giải`,
      references: emptyRefs,
      waterReference: null,
    };
  }

  const references = {} as Record<MicronutrientId, MicronutrientTargetSnapshotEntry>;
  for (const def of MICRONUTRIENT_DEFINITIONS) {
    const t = rec.trackedMicronutrients[def.id];
    const targetRef: NutrientReference = {
      nutrientId: def.id,
      ageMin: safeAge,
      ageMax: safeAge,
      referenceSex: sex,
      lifeStage: 'adult_healthy',
      value: t.targetValue,
      unit: t.unit,
      kind: t.kind,
      intakeScope: 'total_diet',
      sourceId: t.sourceId ?? 'vdd_2025_book',
      locator: t.tableRef,
      assumptions: `${t.sourceLabel ?? 'VDD 2025'} · ${t.sourceVersion ?? '2025'} · ${t.sourceScope ?? rec.classification.summaryLabel}`,
      isBioavailabilityDependent: def.id === 'iron' || def.id === 'zinc',
    };
    const ulRef: NutrientReference | null =
      t.ulValue !== null
        ? {
            nutrientId: def.id,
            ageMin: safeAge,
            ageMax: safeAge,
            referenceSex: sex,
            lifeStage: 'adult_healthy',
            value: t.ulValue,
            unit: t.unit,
            kind: 'UL',
            intakeScope: t.ulScope,
            sourceId: t.ulSourceId ?? 'vdd_2025_book',
            locator: t.isUlFallbackSource ? t.ulSourceScope ?? 'NASEM DRI' : t.tableRef,
            assumptions: `${t.ulSourceLabel ?? 'VDD 2025'} · ${t.ulSourceVersion ?? '2025'} · ${t.ulSourceScope ?? ''}`,
          }
        : null;

    references[def.id] = {
      nutrientId: def.id,
      target: targetRef,
      ul: ulRef,
      ulApplicableToTotalDiet: Boolean(t.ulApplicableToTotalDiet && ulRef),
    };
  }

  const waterReference: NutrientReference = {
    nutrientId: 'total_water',
    ageMin: safeAge,
    ageMax: safeAge,
    referenceSex: sex,
    lifeStage: 'adult_healthy',
    value: rec.macros.water.recommendedMl,
    unit: 'mL',
    kind: 'AI',
    intakeScope: 'total_water_beverages_and_food',
    sourceId: 'vdd_2025_book',
    locator: 'Bảng 42 (tr. 146, VDD 2025)',
    assumptions: rec.macros.water.formulaNote,
  };

  return {
    eligible: true,
    ineligibleReason: null,
    ageSnapshot: safeAge,
    sexSnapshot: sex,
    referenceSetVersion: `vdd-2025 (${ironLabel}, ${zincLabel})`,
    references,
    waterReference,
  };
}

// ============================================================================
// 5. DIRECT COMPARISON OF MEAL-LOGGED INTAKE VS VDD 2025 REFERENCE
// ============================================================================

export function compareDailyIntakeWithVdd2025(
  diary: DailyDiary,
  dailySummary: DailyMicronutrientSummary,
  profile: UserProfile,
  _allFoods: Food[],
  options?: Vdd2025ResolutionOptions
): Vdd2025DailyComparisonReport {
  const rec = buildVdd2025ProfileRecommendations(
    profile,
    diary.nutritionTargetSnapshot.targetEnergy,
    options
  );
  const refSnapshot = buildVdd2025ReferenceSnapshotForProfile(profile, options);
  const eligibleForReferences = refSnapshot.eligible;
  const ineligibleReason = refSnapshot.ineligibleReason;
  const retroMap = diary.retrospectiveMicronutrientEstimates ?? {};

  // Compute per-meal amounts using the EXACT SAME `resolveLoggedItemMicronutrientEntry` source of truth
  // as `summarizeDailyMicronutrients` — NEVER fabricating live values when retrospective estimate is off!
  interface MealNutrientBucket {
    amount: number;
    coveredItemCount: number;
    totalItemCount: number;
    hasEstimatedData: boolean;
    hasRetrospectiveData: boolean;
    hasOriginalData: boolean;
  }
  const mealBucketsByNutrient = new Map<MicronutrientId, Map<MealTypeId, MealNutrientBucket>>();
  for (const def of MICRONUTRIENT_DEFINITIONS) {
    mealBucketsByNutrient.set(def.id, new Map());
  }

  for (const meal of diary.meals) {
    if (meal.items.length === 0) continue;
    for (const def of MICRONUTRIENT_DEFINITIONS) {
      const perMeal = mealBucketsByNutrient.get(def.id)!;
      let bucket = perMeal.get(meal.mealType);
      if (!bucket) {
        bucket = {
          amount: 0,
          coveredItemCount: 0,
          totalItemCount: 0,
          hasEstimatedData: false,
          hasRetrospectiveData: false,
          hasOriginalData: false,
        };
        perMeal.set(meal.mealType, bucket);
      }

      for (const item of meal.items) {
        bucket.totalItemCount += 1;
        const resolved = resolveLoggedItemMicronutrientEntry(item, def.id, retroMap);
        if (!resolved) continue;
        const { entry, isRetrospective } = resolved;
        if (!entry || entry.status === 'missing') continue;
        if (entry.status === 'below_loq') {
          bucket.coveredItemCount += 1;
          if (isRetrospective) bucket.hasRetrospectiveData = true;
          else bucket.hasOriginalData = true;
          continue;
        }
        if (entry.amount !== null && Number.isFinite(entry.amount)) {
          bucket.amount += entry.amount;
          bucket.coveredItemCount += 1;
          if (entry.status === 'estimated') bucket.hasEstimatedData = true;
          if (isRetrospective) {
            bucket.hasRetrospectiveData = true;
            bucket.hasEstimatedData = true;
          } else {
            bucket.hasOriginalData = true;
          }
        }
      }
    }
  }

  let metCount = 0;
  let belowCount = 0;
  let limitOrUlExceededCount = 0;
  let partialOrInsufficientCount = 0;

  const items: Vdd2025NutrientIntakeComparison[] = dailySummary.items.map((base) => {
    const vddTarget = rec.trackedMicronutrients[base.nutrient.id];
    const totalKnown = base.totalKnown;
    const isSodium = base.nutrient.id === 'sodium';
    const fullCoverage =
      base.totalItemCount > 0 && base.coveredItemCount === base.totalItemCount;

    const perMealMap = mealBucketsByNutrient.get(base.nutrient.id)!;
    const mealContributions: Vdd2025MealContribution[] = [];
    for (const meal of diary.meals) {
      const bucket = perMealMap.get(meal.mealType);
      if (bucket && bucket.coveredItemCount > 0 && bucket.amount > 0) {
        mealContributions.push({
          mealType: meal.mealType,
          mealLabel: MEAL_TYPE_LABELS[meal.mealType] ?? meal.label,
          amount: bucket.amount,
          sharePct: totalKnown && totalKnown > 0 ? Math.round((bucket.amount / totalKnown) * 100) : 0,
          coveredItemCount: bucket.coveredItemCount,
          totalItemCount: bucket.totalItemCount,
          missingItemCount: Math.max(0, bucket.totalItemCount - bucket.coveredItemCount),
          hasEstimatedData: bucket.hasEstimatedData,
          hasRetrospectiveData: bucket.hasRetrospectiveData,
          hasOriginalData: bucket.hasOriginalData,
        });
      }
    }

    let percentOfVdd: number | null = null;
    let exactPercentOfVdd: number | null = null;
    let deltaToTarget: number | null = null;
    let status: MicronutrientDayStatus = 'no_entries';
    let statusLabel = 'Chưa có ghi chép';
    let statusDetail = 'Chưa có món ăn nào được ghi nhận trong ngày.';

    if (base.totalItemCount === 0) {
      status = 'no_entries';
    } else if (base.coveredItemCount === 0 || totalKnown === null) {
      status = 'insufficient_data';
      statusLabel = 'Chưa đủ dữ liệu';
      statusDetail = base.nutrient.lowDatabaseCoverage
        ? `Cơ sở dữ liệu thực phẩm hiện chưa phủ ${base.nutrient.labelVi}; bạn có thể tự nhập khi tạo món.`
        : `0/${base.totalItemCount} món đã ghi có dữ liệu ${base.nutrient.labelVi}.`;
      partialOrInsufficientCount++;
    } else if (!eligibleForReferences) {
      percentOfVdd = null;
      deltaToTarget = null;
      status = 'reference_disabled';
      statusLabel = !fullCoverage
        ? `Tổng đã biết · ${base.coveredItemCount}/${base.totalItemCount} món (tắt mốc tự động)`
        : 'Đã ghi nhận (tắt mốc tự động)';
      statusDetail =
        ineligibleReason ??
        'Mốc tham chiếu tự động đang tạm tắt theo chỉ định y tế hạn chế dịch hoặc điện giải; chỉ hiển thị lượng thực tế đã ghi.';
    } else {
      exactPercentOfVdd =
        vddTarget.targetValue > 0 ? (totalKnown / vddTarget.targetValue) * 100 : null;
      percentOfVdd =
        exactPercentOfVdd !== null
          ? exactPercentOfVdd < 100 && Math.round(exactPercentOfVdd) >= 100
            ? Math.min(99.9, Math.floor(exactPercentOfVdd * 10) / 10)
            : exactPercentOfVdd > 200 && Math.round(exactPercentOfVdd) <= 200
            ? Math.max(200.1, Math.ceil(exactPercentOfVdd * 10) / 10)
            : Math.round(exactPercentOfVdd)
          : null;
      deltaToTarget = Math.round((totalKnown - vddTarget.targetValue) * 100) / 100;

      if (isSodium) {
        const naLimitStr = vddTarget.targetValue.toLocaleString('vi-VN');
        const saltLimitText =
          vddTarget.targetValue <= 1400
            ? '< 3,5 g muối'
            : vddTarget.targetValue <= 1800
            ? '< 4,5 g muối'
            : '< 5 g muối';
        if (totalKnown > vddTarget.targetValue) {
          status = 'above_guideline_limit';
          statusLabel = `Vượt giới hạn VDD 2025 (< ${naLimitStr} mg)`;
          statusDetail = `Lượng natri đã ghi (${Math.round(totalKnown).toLocaleString('vi-VN')} mg) vượt mục tiêu chế độ ăn < ${naLimitStr} mg/ngày (tương đương ${saltLimitText}) của Viện Dinh dưỡng 2025.`;
          limitOrUlExceededCount++;
        } else if (Math.abs(totalKnown - vddTarget.targetValue) < 0.05) {
          status = 'at_guideline_limit';
          statusLabel = `Đã chạm mốc giới hạn ${naLimitStr} mg`;
          statusDetail = `Tổng natri đã ghi chạm đúng ngưỡng giới hạn ${naLimitStr} mg/ngày (${saltLimitText}) theo Bảng 43 VDD 2025.`;
          limitOrUlExceededCount++;
        } else if (!fullCoverage) {
          status = 'partial_data';
          statusLabel = `Tổng đã biết · ${base.coveredItemCount}/${base.totalItemCount} món`;
          statusDetail = `Lượng natri hiện biết nằm dưới giới hạn ${naLimitStr} mg/ngày, nhưng còn ${base.missingItemCount} món thiếu dữ liệu natri.`;
          partialOrInsufficientCount++;
        } else {
          status = 'meets_reference_logged';
          statusLabel = `Trong giới hạn VDD 2025 (< ${naLimitStr} mg)`;
          statusDetail = `Lượng natri từ các bữa ăn nằm trong mục tiêu chế độ ăn (< ${naLimitStr} mg/ngày, ${saltLimitText}) theo Bảng 43 VDD 2025.`;
          metCount++;
        }
      } else if (
        vddTarget.ulApplicableToTotalDiet &&
        vddTarget.ulValue !== null &&
        totalKnown > vddTarget.ulValue
      ) {
        status = 'above_ul_logged';
        statusLabel = 'Vượt ngưỡng tối đa (UL) VDD 2025';
        statusDetail = `Tổng lượng đã ghi vượt ngưỡng tiêu thụ tối đa UL (${vddTarget.ulValue.toLocaleString('vi-VN')} ${vddTarget.unit}) theo ${vddTarget.tableRef}.`;
        limitOrUlExceededCount++;
      } else if (!fullCoverage) {
        status = 'partial_data';
        statusLabel = `Tổng đã biết · ${base.coveredItemCount}/${base.totalItemCount} món`;
        statusDetail = `Tổng hiện biết đạt khoảng ${percentOfVdd ?? 0}% mốc VDD 2025 (${vddTarget.targetValue.toLocaleString('vi-VN')} ${vddTarget.unit}), nhưng còn ${base.missingItemCount} món thiếu dữ liệu nên chưa kết luận thiếu hụt.`;
        partialOrInsufficientCount++;
      } else if (totalKnown >= vddTarget.targetValue) {
        status = 'meets_reference_logged';
        statusLabel = 'Đạt mốc VDD 2025';
        statusDetail = `Lượng hấp thu qua các bữa ăn đã đạt ${percentOfVdd}% mốc ${vddTarget.kind} (${vddTarget.targetValue.toLocaleString('vi-VN')} ${vddTarget.unit}) theo ${vddTarget.tableRef}.`;
        metCount++;
      } else if (!diary.isComplete) {
        status = 'tracking_today';
        statusLabel = `Đang ghi nhận · ${percentOfVdd ?? 0}% mốc VDD`;
        statusDetail = `Ngày chưa đánh dấu hoàn thành; lượng hiện ghi đạt ${percentOfVdd ?? 0}% so với mốc ${vddTarget.kind} VDD 2025 (${vddTarget.targetValue.toLocaleString('vi-VN')} ${vddTarget.unit}).`;
        belowCount++;
      } else if (vddTarget.kind === 'AI') {
        status = 'below_ai_logged';
        statusLabel = 'Thấp hơn mức đủ (AI) VDD 2025';
        statusDetail = `Tổng đã ghi thấp hơn mức tiêu thụ đủ (AI: ${vddTarget.targetValue.toLocaleString('vi-VN')} ${vddTarget.unit}) theo ${vddTarget.tableRef}. Theo VDD 2025, dưới AI không đồng nghĩa kết luận thiếu chất.`;
        belowCount++;
      } else {
        status = 'below_rda_logged';
        statusLabel = 'Thấp hơn mốc RDA VDD 2025';
        statusDetail = `Tổng đã ghi đạt ${percentOfVdd ?? 0}% so với nhu cầu khuyến nghị RDA (${vddTarget.targetValue.toLocaleString('vi-VN')} ${vddTarget.unit}) theo ${vddTarget.tableRef}.`;
        belowCount++;
      }
    }

    return {
      nutrientId: base.nutrient.id,
      baseSummary: base,
      vddTarget,
      totalKnown,
      coveredItemCount: base.coveredItemCount,
      totalItemCount: base.totalItemCount,
      percentOfVdd,
      exactPercentOfVdd,
      deltaToTarget,
      status,
      statusLabel,
      statusDetail,
      mealContributions,
    };
  });

  return {
    date: dailySummary.date,
    isComplete: dailySummary.isComplete,
    eligibleForReferences,
    ineligibleReason,
    classification: rec.classification,
    options: rec.options,
    items,
    essentialFattyAcids: rec.essentialFattyAcids,
    stats: {
      metCount,
      belowCount,
      limitOrUlExceededCount,
      partialOrInsufficientCount,
    },
  };
}
